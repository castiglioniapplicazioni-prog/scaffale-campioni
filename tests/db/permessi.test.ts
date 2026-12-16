// Test dei vincoli e dei permessi (RLS) sul database collegato, con un utente per ruolo (cap. 4.3 e 11).
// Richiedono .env.local con VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, TEST_USERS_PASSWORD
// e i dati di prova caricati con `npm run db:seed`. Ogni test pulisce ciò che crea.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

config({ path: '.env.local', quiet: true });
const URL = process.env.VITE_SUPABASE_URL ?? '';
const KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const PW = process.env.TEST_USERS_PASSWORD ?? '';
const configurato = Boolean(URL && KEY && PW);

type Ruolo = 'admin' | 'ufficio' | 'magazzino' | 'lettura';
const db: Partial<Record<Ruolo | 'anon', SupabaseClient>> = {};

function client(): SupabaseClient {
  return createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function accedi(r: Ruolo) {
  const c = client();
  const { error } = await c.auth.signInWithPassword({ email: `${r}@prova.test`, password: PW });
  if (error) throw new Error(`Accesso ${r}: ${error.message}`);
  db[r] = c;
}
const A = () => db.admin!;
const U = () => db.ufficio!;
const M = () => db.magazzino!;
const L = () => db.lettura!;

let ripianoC = ''; // ripiano di prova, controcampioni
let ripianoM = ''; // ripiano di prova, campioni
let specieId = '';
let sceltaId = '';
const daEliminare: { tabella: string; id: string }[] = [];

async function pacchettoDiProva(
  c: SupabaseClient,
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
) {
  const { data, error } = await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: ripianoC,
      x_cm: x,
      y_cm: y,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente Test Permessi',
      ...extra,
    },
  });
  if (!error) daEliminare.push({ tabella: 'pacchetti', id: data.id });
  return { data, error };
}
async function giacenzaDiProva(c: SupabaseClient, x: number, y: number) {
  const { data, error } = await c.rpc('salva_giacenza', {
    p_id: null,
    p: {
      ripiano_id: ripianoM,
      x_cm: x,
      y_cm: y,
      larghezza_cm: 10,
      profondita_cm: 10,
      pezzi: 3,
      specie_id: specieId,
      scelta_id: sceltaId,
    },
  });
  if (!error) daEliminare.push({ tabella: 'giacenze', id: data.id });
  return { data, error };
}

describe.skipIf(!configurato)('database: vincoli e permessi per ruolo', () => {
  beforeAll(async () => {
    db.anon = client();
    await Promise.all((['admin', 'ufficio', 'magazzino', 'lettura'] as Ruolo[]).map(accedi));
    const rc = await A().rpc('crea_ripiano', { p_sezione: 'controcampioni', p_nome: 'Test permessi' });
    const rm = await A().rpc('crea_ripiano', { p_sezione: 'campioni', p_nome: 'Test permessi' });
    expect(rc.error).toBeNull();
    expect(rm.error).toBeNull();
    ripianoC = rc.data.id;
    ripianoM = rm.data.id;
    specieId = (await A().from('specie').select('id').eq('attivo', true).limit(1).single()).data!.id;
    sceltaId = (await A().from('scelte').select('id').eq('attivo', true).limit(1).single()).data!.id;
  });

  afterAll(async () => {
    if (!db.admin) return;
    for (const e of daEliminare.reverse()) await A().from(e.tabella).delete().eq('id', e.id);
    await A().from('pacchetti').delete().eq('ripiano_id', ripianoC);
    await A().from('giacenze').delete().eq('ripiano_id', ripianoM);
    await A().from('ripiani').delete().in('id', [ripianoC, ripianoM]);
    const cl = await A().from('clienti').select('id').ilike('nome', '%test permessi%');
    for (const c of cl.data ?? []) {
      await A().from('quotazioni').delete().eq('cliente_id', c.id);
      await A().from('cantieri').delete().eq('cliente_id', c.id);
      await A().from('clienti').delete().eq('id', c.id);
    }
    await A().from('specie').delete().ilike('nome', 'SPECIE TEST%');
  });

  // ---------------- vincoli ----------------
  describe('vincoli del database', () => {
    it('due elementi che si toccano sono permessi, sovrapposti no (23P01)', async () => {
      expect((await pacchettoDiProva(A(), 0, 0)).error).toBeNull();
      expect((await pacchettoDiProva(A(), 10, 0)).error).toBeNull(); // tocca a destra
      expect((await pacchettoDiProva(A(), 0, 10)).error).toBeNull(); // tocca davanti
      const { error } = await pacchettoDiProva(A(), 5, 5);
      expect(error?.code).toBe('23P01');
    });
    it('un elemento non può uscire dal ripiano', async () => {
      const { error } = await pacchettoDiProva(A(), 35, 0);
      expect(error?.code).toBe('23514');
      expect(error?.message).toMatch(/esce dal ripiano/);
    });
    it('serve almeno uno tra cliente, cantiere e quotazione', async () => {
      const { error } = await pacchettoDiProva(A(), 30, 100, { cliente: '' });
      expect(error).not.toBeNull();
    });
    it('gli articoli sono unici: articolo_per restituisce sempre lo stesso', async () => {
      const a1 = await A().rpc('articolo_per', { p_specie: specieId, p_scelta: sceltaId });
      const a2 = await A().rpc('articolo_per', { p_specie: specieId, p_scelta: sceltaId });
      expect(a1.error).toBeNull();
      expect(a1.data).toBe(a2.data);
      const dup = await A().from('articoli_campione').insert({ specie_id: specieId, scelta_id: sceltaId });
      expect(dup.error?.code).toBe('23505');
    });
    it('i codici sono generati dal database', async () => {
      const { data } = await pacchettoDiProva(A(), 30, 30);
      expect(data.codice).toMatch(/^P-\d{4,}$/);
    });
    it('i nomi doppi negli elenchi sono rifiutati senza distinguere maiuscole', async () => {
      const { data } = await A().from('specie').select('nome').limit(1).single();
      const { error } = await M()
        .from('specie')
        .insert({ nome: ` ${data!.nome.toLowerCase()} ` });
      expect(error?.code).toBe('23505');
    });
  });

  // ---------------- utenti non collegati ----------------
  describe('utente non collegato', () => {
    it('non legge e non scrive niente', async () => {
      for (const t of [
        'ripiani',
        'pacchetti',
        'giacenze',
        'specie',
        'clienti',
        'profili',
        'registro_modifiche',
      ]) {
        const { data } = await db.anon!.from(t).select('*').limit(1);
        expect(data ?? [], t).toHaveLength(0);
      }
      const r = await db.anon!.rpc('crea_ripiano', { p_sezione: 'campioni' });
      expect(r.error).not.toBeNull();
      const s = await db.anon!.from('specie').insert({ nome: 'SPECIE TEST ANON' });
      expect(s.error).not.toBeNull();
    });
  });

  // ---------------- lettura ----------------
  describe('ruolo lettura', () => {
    it('legge ripiani, pacchetti, giacenze ed elenchi', async () => {
      for (const t of ['ripiani', 'pacchetti', 'giacenze', 'specie', 'clienti']) {
        const { data, error } = await L().from(t).select('*').limit(1);
        expect(error, t).toBeNull();
        expect((data ?? []).length, t).toBeGreaterThan(0);
      }
    });
    it('non crea ripiani, pacchetti, giacenze, voci, clienti', async () => {
      expect((await L().rpc('crea_ripiano', { p_sezione: 'campioni' })).error?.code).toBe('42501');
      expect((await pacchettoDiProva(L(), 30, 60)).error).not.toBeNull();
      expect((await giacenzaDiProva(L(), 30, 60)).error).not.toBeNull();
      expect((await L().from('specie').insert({ nome: 'SPECIE TEST L' })).error?.code).toBe('42501');
      expect((await L().from('clienti').insert({ nome: 'Cliente Test Permessi L' })).error?.code).toBe(
        '42501',
      );
    });
    it('non sposta né modifica', async () => {
      const p = (await pacchettoDiProva(A(), 0, 40)).data;
      const s = await L().rpc('sposta_elemento', {
        p_tabella: 'pacchetti',
        p_id: p.id,
        p_ripiano: ripianoC,
        p_x: 20,
        p_y: 40,
        p_w: 10,
        p_d: 10,
      });
      expect(s.error?.code).toBe('42501');
      await L().from('pacchetti').update({ note: 'hack' }).eq('id', p.id);
      await L().from('ripiani').update({ nome: 'hack' }).eq('id', ripianoC);
      const dopo = await A().from('pacchetti').select('note, x_cm').eq('id', p.id).single();
      expect(dopo.data).toMatchObject({ note: '', x_cm: 0 });
      expect((await A().from('ripiani').select('nome').eq('id', ripianoC).single()).data!.nome).toBe(
        'Test permessi',
      );
    });
    it('non vede lo storico e vede solo il proprio profilo', async () => {
      expect((await L().from('registro_modifiche').select('id').limit(5)).data).toHaveLength(0);
      const prof = await L().from('profili').select('id');
      expect(prof.data).toHaveLength(1);
    });
  });

  // ---------------- magazzino ----------------
  describe('ruolo magazzino', () => {
    it('crea e rinomina ripiani, ma non ne cambia le misure né li elimina', async () => {
      const r = await M().rpc('crea_ripiano', { p_sezione: 'campioni', p_nome: 'Test permessi M' });
      expect(r.error).toBeNull();
      daEliminare.push({ tabella: 'ripiani', id: r.data.id });
      expect((await M().from('ripiani').update({ nome: 'Rinominato' }).eq('id', r.data.id)).error).toBeNull();
      expect((await M().from('ripiani').update({ larghezza_cm: 50 }).eq('id', r.data.id)).error?.code).toBe(
        '42501',
      );
      await M().from('ripiani').delete().eq('id', r.data.id);
      expect((await A().from('ripiani').select('id').eq('id', r.data.id)).data).toHaveLength(1);
    });
    it('sposta i pacchetti solo con sposta_elemento, senza modificarne altro', async () => {
      const p = (await pacchettoDiProva(A(), 0, 60)).data;
      const s = await M().rpc('sposta_elemento', {
        p_tabella: 'pacchetti',
        p_id: p.id,
        p_ripiano: ripianoC,
        p_x: 20,
        p_y: 60,
        p_w: 10,
        p_d: 10,
      });
      expect(s.error).toBeNull();
      await M().from('pacchetti').update({ note: 'hack', stato: 'ritirato' }).eq('id', p.id);
      const dopo = (await A().from('pacchetti').select('x_cm, note, stato').eq('id', p.id).single()).data;
      expect(dopo).toMatchObject({ x_cm: 20, note: '', stato: 'a_scaffale' });
      expect((await pacchettoDiProva(M(), 30, 80)).error).not.toBeNull();
    });
    it('crea, modifica, sposta e toglie le giacenze, ma non le elimina', async () => {
      const g = await giacenzaDiProva(M(), 0, 0);
      expect(g.error).toBeNull();
      expect((await M().rpc('aggiungi_pezzi', { p_id: g.data.id, p_pezzi: 2 })).data.pezzi).toBe(5);
      const s = await M().rpc('sposta_elemento', {
        p_tabella: 'giacenze',
        p_id: g.data.id,
        p_ripiano: ripianoM,
        p_x: 5,
        p_y: 5,
        p_w: 10,
        p_d: 10,
      });
      expect(s.error).toBeNull();
      const t = await M()
        .from('giacenze')
        .update({ stato: 'ritirato', ripiano_id: null, x_cm: null, y_cm: null })
        .eq('id', g.data.id)
        .select();
      expect(t.error).toBeNull();
      expect(t.data![0].ritirato_at).not.toBeNull();
      await M().from('giacenze').delete().eq('id', g.data.id);
      expect((await A().from('giacenze').select('id').eq('id', g.data.id)).data).toHaveLength(1);
    });
    it('aggiunge voci agli elenchi ma non le disattiva; non crea clienti', async () => {
      const s = await M().from('specie').insert({ nome: 'SPECIE TEST M' }).select().single();
      expect(s.error).toBeNull();
      await M().from('specie').update({ attivo: false }).eq('id', s.data!.id);
      expect((await A().from('specie').select('attivo').eq('id', s.data!.id).single()).data!.attivo).toBe(
        true,
      );
      expect((await M().from('clienti').insert({ nome: 'Cliente Test Permessi M' })).error?.code).toBe(
        '42501',
      );
    });
    it('non vede lo storico', async () => {
      expect((await M().from('registro_modifiche').select('id').limit(5)).data).toHaveLength(0);
    });
  });

  // ---------------- ufficio ----------------
  describe('ruolo ufficio', () => {
    it('crea, modifica, sposta e ritira pacchetti, ma non li elimina', async () => {
      const p = await pacchettoDiProva(U(), 0, 80, {
        cantiere: 'Cantiere Test Permessi',
        quotazione: 'Q-TEST-PERMESSI',
      });
      expect(p.error).toBeNull();
      const m = await U().rpc('salva_pacchetto', {
        p_id: p.data.id,
        p: { cliente: 'Cliente Test Permessi', note: 'ok' },
      });
      expect(m.error).toBeNull();
      expect(
        (
          await U().rpc('sposta_elemento', {
            p_tabella: 'pacchetti',
            p_id: p.data.id,
            p_ripiano: ripianoC,
            p_x: 0,
            p_y: 90,
            p_w: 10,
            p_d: 10,
          })
        ).error,
      ).toBeNull();
      const r = await U()
        .from('pacchetti')
        .update({ stato: 'ritirato', ripiano_id: null, x_cm: null, y_cm: null })
        .eq('id', p.data.id);
      expect(r.error).toBeNull();
      await U().from('pacchetti').delete().eq('id', p.data.id);
      expect((await A().from('pacchetti').select('stato').eq('id', p.data.id).single()).data!.stato).toBe(
        'ritirato',
      );
    });
    it('legge le giacenze ma non le crea, non le modifica e non le sposta', async () => {
      expect((await giacenzaDiProva(U(), 20, 20)).error).not.toBeNull();
      const g = (await giacenzaDiProva(A(), 20, 20)).data;
      expect((await U().rpc('aggiungi_pezzi', { p_id: g.id, p_pezzi: 1 })).error?.code).toBe('42501');
      expect(
        (
          await U().rpc('sposta_elemento', {
            p_tabella: 'giacenze',
            p_id: g.id,
            p_ripiano: ripianoM,
            p_x: 30,
            p_y: 20,
            p_w: 10,
            p_d: 10,
          })
        ).error?.code,
      ).toBe('42501');
    });
    it('legge solo il proprio storico e non cambia i ruoli', async () => {
      const io = (await U().auth.getUser()).data.user!.id;
      const s = await U().from('registro_modifiche').select('utente').limit(50);
      expect(s.error).toBeNull();
      expect((s.data ?? []).length).toBeGreaterThan(0);
      expect(s.data!.every((x) => x.utente === io)).toBe(true);
      await U().from('profili').update({ ruolo: 'admin' }).eq('id', io);
      expect((await A().from('profili').select('ruolo').eq('id', io).single()).data!.ruolo).toBe('ufficio');
    });
  });

  // ---------------- admin ----------------
  describe('ruolo admin', () => {
    it('elimina definitivamente, ma un ripiano solo se vuoto', async () => {
      const p = (await pacchettoDiProva(A(), 30, 110)).data;
      expect((await A().from('ripiani').delete().eq('id', ripianoC)).error?.code).toBe('23503');
      expect((await A().from('pacchetti').delete().eq('id', p.id)).error).toBeNull();
      expect((await A().from('pacchetti').select('id').eq('id', p.id)).data).toHaveLength(0);
    });
    it('legge tutto lo storico e tutti i profili, e gestisce i ruoli', async () => {
      const s = await A().from('registro_modifiche').select('utente').limit(200);
      expect(new Set(s.data!.map((x) => x.utente)).size).toBeGreaterThan(1);
      const prof = await A().from('profili').select('id, ruolo');
      expect(prof.data!.length).toBeGreaterThanOrEqual(4);
      const lettura = (await L().auth.getUser()).data.user!.id;
      expect((await A().from('profili').update({ ruolo: 'lettura' }).eq('id', lettura)).error).toBeNull();
    });
    it('disattiva le voci degli elenchi', async () => {
      const s = await A().from('specie').insert({ nome: 'SPECIE TEST A' }).select().single();
      const u = await A().from('specie').update({ attivo: false }).eq('id', s.data!.id).select().single();
      expect(u.data!.attivo).toBe(false);
    });
  });
});
