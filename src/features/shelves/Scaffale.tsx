import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { useToast } from '../../components/Toast';
import { etichettaCampione, finiture, misure, misureMm, posizione } from '../../lib/format';
import type { Rect } from '../../lib/geometry';
import { supabase } from '../../lib/supabase';
import type { Contenuto, Elemento, Giacenza, Pacchetto, Profilo, Ripiano, Sezione } from '../../lib/types';
import { NOMI_RUOLO, permessi as calcolaPermessi } from '../auth/permessi';
import {
  chiavi,
  rpc,
  useCantieri,
  useClienti,
  useContenuto,
  useFiniture,
  useGiacenze,
  usePacchetti,
  useQuotazioni,
  useRipiani,
  useScelte,
  useSpecie,
} from '../data/api';
import { Contesto, type AppCtx } from '../data/contesto';
import { Utenti } from '../auth/Utenti';
import { MenuServizio } from './MenuServizio';
import { Dati } from '../data/Dati';
import { useTempoReale } from '../data/realtime';
import { Elenchi } from '../lookups/Elenchi';
import { DaOrdinare } from '../packages/DaOrdinare';
import { DettaglioPacchetto, NuovoPacchetto } from '../packages/PacchettoForm';
import { cerca, risultati } from '../search/ricerca';
import { Risultati } from '../search/Risultati';
import { DettaglioGiacenza, NuovaGiacenza } from '../stock/GiacenzaForm';
import {
  aScaffale,
  daOrdinare,
  elementiGiacenze,
  elementiPacchetti,
  indiceColori,
  toPlaced,
  toShelf,
} from './model';
import { ShelfCard } from './ShelfCard';

type Pannello =
  | { tipo: 'nuovo' }
  | { tipo: 'dettaglio'; id: string }
  | { tipo: 'ricerca' }
  | { tipo: 'da_ordinare' }
  | { tipo: 'elenchi' }
  | { tipo: 'dati' }
  | { tipo: 'utenti' };

const vuoto: never[] = [];

function inUnCampo(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return !!el.closest('input, textarea, select, [contenteditable="true"]');
}

export function Scaffale({ profilo }: { profilo: Profilo }) {
  const qc = useQueryClient();
  const toast = useToast();
  const permessi = useMemo(() => calcolaPermessi(profilo.ruolo), [profilo.ruolo]);
  const [sezione, setSezione] = useState<Sezione>(
    () => (localStorage.getItem('sezione') as Sezione | null) ?? 'controcampioni',
  );
  const [attivi, setAttivi] = useState<Record<Sezione, string | null>>({
    controcampioni: null,
    campioni: null,
  });
  const [pannello, setPannello] = useState<Pannello | null>(null);
  const [q, setQ] = useState('');
  const [ghost, setGhost] = useState<(Rect & { shelfId: string }) | null>(null);
  const [lamp, setLamp] = useState<{ id: string; n: number } | null>(null);
  const pannelloRef = useRef<HTMLDivElement>(null);
  const { setTrascinamento } = useTempoReale(true);

  const qRipiani = useRipiani();
  const qPacchetti = usePacchetti();
  const qGiacenze = useGiacenze();
  const qContenuto = useContenuto();
  const qSpecie = useSpecie();
  const qScelte = useScelte();
  const qFiniture = useFiniture();
  const qClienti = useClienti();
  const qCantieri = useCantieri();
  const qQuot = useQuotazioni();

  const errore = qRipiani.error ?? qPacchetti.error ?? qGiacenze.error;

  useEffect(() => localStorage.setItem('sezione', sezione), [sezione]);

  const tuttiRipiani = qRipiani.data ?? vuoto;
  const ripiani = useMemo(
    () => tuttiRipiani.filter((r) => r.sezione === sezione).sort((a, b) => a.numero - b.numero),
    [tuttiRipiani, sezione],
  );
  const pacchetti = useMemo(() => elementiPacchetti(qPacchetti.data ?? vuoto), [qPacchetti.data]);
  const giacenze = useMemo(() => elementiGiacenze(qGiacenze.data ?? vuoto), [qGiacenze.data]);
  const elementi = sezione === 'controcampioni' ? pacchetti : giacenze;
  const attiviEl = useMemo(() => elementi.filter(aScaffale), [elementi]);
  const pacchettiDaOrdinare = useMemo(() => daOrdinare(pacchetti), [pacchetti]);
  const giacenzeAttive = useMemo(() => giacenze.filter(aScaffale), [giacenze]);
  const placed = useMemo(() => attiviEl.map(toPlaced), [attiviEl]);
  const shelves = useMemo(() => ripiani.map(toShelf), [ripiani]);
  const indice = useMemo(() => indiceColori(elementi), [elementi]);
  const perRipiano = useMemo(() => {
    const m = new Map<string, Elemento[]>();
    for (const e of attiviEl) {
      const l = m.get(e.ripiano_id!) ?? [];
      l.push(e);
      m.set(e.ripiano_id!, l);
    }
    return m;
  }, [attiviEl]);
  const contenuto = useMemo(() => {
    const m = new Map<string, Contenuto[]>();
    for (const c of qContenuto.data ?? vuoto) {
      const l = m.get(c.pacchetto_id) ?? [];
      l.push(c);
      m.set(c.pacchetto_id, l);
    }
    // ordine stabile dei campioni: specie, scelta, finiture
    for (const l of m.values())
      l.sort((a, b) => etichettaCampione(a).localeCompare(etichettaCampione(b), 'it'));
    return m;
  }, [qContenuto.data]);

  const trovatiElenco = useMemo(() => (q.trim() ? cerca(elementi, q) : null), [elementi, q]);
  const trovati = useMemo(
    () => (trovatiElenco ? new Set(trovatiElenco.map((e) => e.id)) : null),
    [trovatiElenco],
  );

  const ripianoAttivo: Ripiano | null = ripiani.find((r) => r.id === attivi[sezione]) ?? ripiani[0] ?? null;

  // ---------- azioni ----------
  const mostraRipiano = useCallback(
    (id: string) => {
      const r = (qc.getQueryData<Ripiano[]>(chiavi.ripiani) ?? []).find((x) => x.id === id);
      if (r) setAttivi((a) => (a[r.sezione] === id ? a : { ...a, [r.sezione]: id }));
    },
    [qc],
  );

  const lampeggia = useCallback((id: string) => {
    setLamp({ id, n: Date.now() });
  }, []);
  useEffect(() => {
    if (!lamp) return;
    const t = window.setTimeout(() => setLamp(null), 1700);
    return () => window.clearTimeout(t);
  }, [lamp]);

  const trovaElemento = useCallback(
    (id: string): Elemento | null => {
      const p = (qc.getQueryData<Pacchetto[]>(chiavi.pacchetti) ?? []).find((x) => x.id === id);
      if (p) return { ...p, tipo: 'pacchetto' };
      const g = (qc.getQueryData<Giacenza[]>(chiavi.giacenze) ?? []).find((x) => x.id === id);
      return g ? { ...g, tipo: 'giacenza' } : null;
    },
    [qc],
  );

  const apriDettaglio = useCallback(
    (e: Elemento | string, opts?: { lampeggia?: boolean }) => {
      const el = typeof e === 'string' ? trovaElemento(e) : e;
      if (!el) return;
      setGhost(null);
      setPannello({ tipo: 'dettaglio', id: el.id });
      if (el.ripiano_id && el.stato === 'a_scaffale') {
        mostraRipiano(el.ripiano_id);
        if (opts?.lampeggia) lampeggia(el.id);
      }
    },
    [trovaElemento, mostraRipiano, lampeggia],
  );

  // Chiudere il pannello (Chiudi o Esc) azzera anche la ricerca: si torna alla vista normale dello scaffale
  const chiudiPannello = useCallback(() => {
    setPannello(null);
    setGhost(null);
    setQ('');
  }, []);

  const aggiorna = useCallback(async () => {
    await Promise.all(
      [
        chiavi.ripiani,
        chiavi.pacchetti,
        chiavi.giacenze,
        chiavi.contenuto,
        chiavi.clienti,
        chiavi.cantieri,
        chiavi.quotazioni,
      ].map((k) => qc.invalidateQueries({ queryKey: k })),
    );
  }, [qc]);

  const creaRipiano = useCallback(async () => {
    try {
      const r = await rpc<Ripiano>('crea_ripiano', { p_sezione: sezione, p_nome: '' });
      await qc.invalidateQueries({ queryKey: chiavi.ripiani });
      setAttivi((a) => ({ ...a, [r.sezione]: r.id }));
      toast.mostra(`Ripiano ${r.codice} creato`);
      return r;
    } catch (e) {
      toast.errore(e);
      return null;
    }
  }, [sezione, qc, toast]);

  const sposta = useCallback(
    async (el: Elemento, r: Rect, ripianoId?: string) => {
      const chiave = el.tipo === 'pacchetto' ? chiavi.pacchetti : chiavi.giacenze;
      const prima = qc.getQueryData<(Pacchetto | Giacenza)[]>(chiave);
      const dest = ripianoId ?? el.ripiano_id;
      const codice = tuttiRipiani.find((x) => x.id === dest)?.codice ?? el.ripiano_codice;
      // salvataggio ottimistico: si annulla se il database rifiuta
      qc.setQueryData<(Pacchetto | Giacenza)[]>(chiave, (old) =>
        (old ?? []).map((x) =>
          x.id === el.id
            ? {
                ...x,
                ripiano_id: dest,
                ripiano_codice: codice,
                x_cm: r.x,
                y_cm: r.y,
                larghezza_cm: r.w,
                profondita_cm: r.d,
              }
            : x,
        ),
      );
      try {
        await rpc('sposta_elemento', {
          p_tabella: el.tipo === 'pacchetto' ? 'pacchetti' : 'giacenze',
          p_id: el.id,
          p_ripiano: dest,
          p_x: r.x,
          p_y: r.y,
          p_w: r.w,
          p_d: r.d,
        });
        void qc.invalidateQueries({ queryKey: chiave });
        return true;
      } catch (e) {
        qc.setQueryData(chiave, prima);
        toast.errore(e);
        void qc.invalidateQueries({ queryKey: chiave });
        return false;
      }
    },
    [qc, toast, tuttiRipiani],
  );

  const rinomina = useCallback(
    async (r: Ripiano, nome: string) => {
      const { error } = await supabase.from('ripiani').update({ nome: nome.trim() }).eq('id', r.id);
      if (error) return toast.errore(error);
      await qc.invalidateQueries({ queryKey: chiavi.ripiani });
      toast.mostra('Ripiano rinominato');
    },
    [qc, toast],
  );

  const eliminaRipiano = useCallback(
    async (r: Ripiano) => {
      const { error } = await supabase.from('ripiani').delete().eq('id', r.id);
      if (error) return toast.errore(error);
      await qc.invalidateQueries({ queryKey: chiavi.ripiani });
      toast.mostra(`Ripiano ${r.codice} eliminato`);
    },
    [qc, toast],
  );

  function cambiaSezione(s: Sezione) {
    if (s === sezione) return;
    setSezione(s);
    setQ('');
    chiudiPannello();
  }

  function cambiaRicerca(v: string) {
    setQ(v);
    if (v.trim()) setPannello({ tipo: 'ricerca' });
    else if (pannello?.tipo === 'ricerca') setPannello(null);
  }

  // ---------- tastiera: Esc chiude il pannello, frecce cambiano ripiano ----------
  const idxAttivo = ripianoAttivo ? ripiani.findIndex((r) => r.id === ripianoAttivo.id) : -1;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && pannello) {
        chiudiPannello();
        return;
      }
      if (inUnCampo(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' && idxAttivo > 0) {
        setAttivi((a) => ({ ...a, [sezione]: ripiani[idxAttivo - 1].id }));
      } else if (e.key === 'ArrowRight' && idxAttivo >= 0 && idxAttivo < ripiani.length - 1) {
        setAttivi((a) => ({ ...a, [sezione]: ripiani[idxAttivo + 1].id }));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pannello, chiudiPannello, idxAttivo, ripiani, sezione]);

  // Su telefono il pannello sta sotto lo scaffale: lo si porta in vista quando si apre
  const tipoPannello = pannello ? pannello.tipo + ('id' in pannello ? pannello.id : '') : '';
  useEffect(() => {
    if (tipoPannello && window.innerWidth < 900 && tipoPannello !== 'ricerca') {
      pannelloRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [tipoPannello]);

  const descrivi = useCallback(
    (e: Elemento): ReactNode => (
      <div className="stack" style={{ gap: 2 }}>
        <b>{e.codice}</b>
        {e.tipo === 'pacchetto' ? (
          <>
            {e.cliente && <span>Cliente: {e.cliente}</span>}
            {e.cantiere && <span>Cantiere: {e.cantiere}</span>}
            {e.quotazione && <span>Quotazione: {e.quotazione}</span>}
            {(contenuto.get(e.id) ?? []).map((c) => (
              <span key={c.articolo_id} className="muted">
                {c.quantita}× {etichettaCampione(c)}
              </span>
            ))}
          </>
        ) : (
          <>
            <span>
              {e.specie} · {e.scelta}
            </span>
            {finiture(e) && <span>Finitura: {finiture(e)}</span>}
            <span>{e.pezzi} pz</span>
          </>
        )}
        <span className="muted">
          {e.tipo === 'giacenza'
            ? misureMm(e.larghezza_cm, e.profondita_cm)
            : misure(e.larghezza_cm, e.profondita_cm)}
        </span>
        <span className="muted">{posizione(e.ripiano_codice ?? '', e.x_cm ?? 0, e.y_cm ?? 0)}</span>
        {e.note && <span className="muted">{e.note}</span>}
      </div>
    ),
    [contenuto],
  );

  const ctx: AppCtx = {
    sezione,
    profilo,
    permessi,
    ripiani,
    shelves,
    elementi,
    placed,
    contenuto,
    giacenzeAttive,
    specie: qSpecie.data ?? vuoto,
    scelte: qScelte.data ?? vuoto,
    finiture: qFiniture.data ?? vuoto,
    clienti: qClienti.data ?? vuoto,
    cantieri: qCantieri.data ?? vuoto,
    quotazioni: qQuot.data ?? vuoto,
    mostraRipiano,
    apriDettaglio,
    lampeggia,
    setGhost,
    chiudiPannello,
    creaRipiano,
    sposta,
    aggiorna,
  };

  // ---------- intestazione ----------
  const nAttivi = attiviEl.length;
  const pezzi = attiviEl.reduce((s, e) => s + (e.tipo === 'giacenza' ? e.pezzi : 0), 0);
  const stato =
    sezione === 'controcampioni'
      ? `Controcampioni · ${ripiani.length} ripiani · ${nAttivi} pacchetti · ${pacchettiDaOrdinare.length} da ordinare`
      : `Campioni · ${ripiani.length} ripiani · ${nAttivi} posizioni · ${pezzi} pezzi`;

  const dettaglio = pannello?.tipo === 'dettaglio' ? elementi.find((e) => e.id === pannello.id) : undefined;
  const risultatiRicerca = trovatiElenco ? risultati(trovatiElenco) : [];

  function apriRisultato(e: Elemento) {
    apriDettaglio(e, { lampeggia: true });
  }

  let titolo = '';
  let corpo: ReactNode = null;
  if (pannello) {
    switch (pannello.tipo) {
      case 'nuovo':
        titolo = sezione === 'controcampioni' ? 'Nuovo pacchetto' : 'Nuovi campioni';
        corpo = sezione === 'controcampioni' ? <NuovoPacchetto key="np" /> : <NuovaGiacenza key="ng" />;
        break;
      case 'dettaglio':
        titolo = dettaglio
          ? `${dettaglio.tipo === 'pacchetto' ? 'Pacchetto' : 'Giacenza'} ${dettaglio.codice}`
          : 'Dettaglio';
        corpo = !dettaglio ? (
          <p className="muted">Questo elemento non c’è più: forse un collega l’ha eliminato.</p>
        ) : dettaglio.tipo === 'pacchetto' ? (
          <DettaglioPacchetto key={dettaglio.id} el={dettaglio} />
        ) : (
          <DettaglioGiacenza key={dettaglio.id} el={dettaglio} />
        );
        break;
      case 'ricerca':
        titolo = 'Risultati';
        corpo = (
          <Risultati elenco={risultatiRicerca} totale={trovatiElenco?.length ?? 0} onApri={apriRisultato} />
        );
        break;
      case 'da_ordinare':
        titolo = 'Campioni da ordinare';
        corpo = <DaOrdinare elenco={pacchettiDaOrdinare} />;
        break;
      case 'elenchi':
        titolo = 'Elenchi';
        corpo = <Elenchi />;
        break;
      case 'dati':
        titolo = 'Dati';
        corpo = <Dati />;
        break;
      case 'utenti':
        titolo = 'Utenti';
        corpo = <Utenti />;
        break;
    }
  }

  const puoNuovo = sezione === 'controcampioni' ? permessi.scriviPacchetti : permessi.scriviGiacenze;

  return (
    <Contesto.Provider value={ctx}>
      <div className={'app' + (sezione === 'campioni' ? ' sezione-campioni' : '')}>
        <header className="header">
          <div className="header-top">
            <div className="brand">
              <MenuServizio
                voci={[
                  { nome: 'Elenchi', azione: () => setPannello({ tipo: 'elenchi' }) },
                  { nome: 'Dati', azione: () => setPannello({ tipo: 'dati' }) },
                  ...(permessi.utenti
                    ? [{ nome: 'Utenti', azione: () => setPannello({ tipo: 'utenti' }) }]
                    : []),
                ]}
              />
              <div style={{ minWidth: 0 }}>
                <h1>Scaffale campioni</h1>
                <div className="status" data-testid="stato">
                  {stato}
                </div>
              </div>
            </div>
            <div className="user">
              <span>
                <b>{profilo.nome}</b> <span className="ruolo">· {NOMI_RUOLO[profilo.ruolo]}</span>
              </span>
              <Button piccolo onClick={() => void supabase.auth.signOut()}>
                Esci
              </Button>
            </div>
          </div>
          <div className="toolbar">
            <div className="segmented" role="group" aria-label="Sezione">
              <button
                type="button"
                aria-pressed={sezione === 'controcampioni'}
                onClick={() => cambiaSezione('controcampioni')}
              >
                {sezione === 'controcampioni' && <span className="dot dot-cc" />}
                Controcampioni
              </button>
              <button
                type="button"
                aria-pressed={sezione === 'campioni'}
                onClick={() => cambiaSezione('campioni')}
              >
                {sezione === 'campioni' && <span className="dot dot-ca" />}
                Campioni
              </button>
            </div>
            <input
              className="input search"
              type="search"
              aria-label="Cerca"
              placeholder={
                sezione === 'controcampioni'
                  ? 'Cerca cliente, cantiere, quotazione, codice, campione…'
                  : 'Cerca specie, scelta, finitura, codice…'
              }
              value={q}
              onChange={(e) => cambiaRicerca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && risultatiRicerca[0]) {
                  e.preventDefault();
                  apriRisultato(risultatiRicerca[0]);
                }
              }}
            />
            {puoNuovo && (
              <Button variante="primary" onClick={() => setPannello({ tipo: 'nuovo' })}>
                {sezione === 'controcampioni' ? '+ Pacchetto' : '+ Campioni'}
              </Button>
            )}
            {sezione === 'controcampioni' && (
              <Button
                aria-pressed={pannello?.tipo === 'da_ordinare'}
                onClick={() => setPannello({ tipo: 'da_ordinare' })}
              >
                Da ordinare ({pacchettiDaOrdinare.length})
              </Button>
            )}
            {permessi.creaRipiani && <Button onClick={() => void creaRipiano()}>+ Ripiano</Button>}
          </div>
        </header>

        <main className={'main' + (pannello ? ' con-pannello' : '')}>
          {errore ? (
            <div className="card notice errore">
              Impossibile caricare i dati. Controlla la connessione e ricarica la pagina.
            </div>
          ) : qRipiani.isLoading || qPacchetti.isLoading || qGiacenze.isLoading ? (
            <div className="card empty">Caricamento…</div>
          ) : (
            <ShelfCard
              sezione={sezione}
              ripiani={ripiani}
              attivo={ripianoAttivo}
              onScegli={(id) => setAttivi((a) => ({ ...a, [sezione]: id }))}
              perRipiano={perRipiano}
              indiceColori={indice}
              trovati={trovati}
              ghost={pannello?.tipo === 'nuovo' ? ghost : null}
              lampeggio={lamp}
              selezionato={pannello?.tipo === 'dettaglio' ? pannello.id : null}
              permessi={permessi}
              onApri={(e) => apriDettaglio(e)}
              onSposta={(e, r) => void sposta(e, r)}
              onTrascina={setTrascinamento}
              onNuovoRipiano={() => void creaRipiano()}
              onRinomina={(r, n) => void rinomina(r, n)}
              onElimina={(r) => void eliminaRipiano(r)}
              descrivi={descrivi}
            />
          )}
          {pannello && (
            <div ref={pannelloRef} className="panel-wrap">
              <Panel titolo={titolo} onClose={chiudiPannello}>
                {corpo}
              </Panel>
            </div>
          )}
        </main>
      </div>
    </Contesto.Provider>
  );
}
