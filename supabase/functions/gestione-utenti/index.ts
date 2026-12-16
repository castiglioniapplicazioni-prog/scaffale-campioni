// Edge Function "gestione-utenti": solo un amministratore collegato può
//  - creare un utente (cellulare, nome, ruolo, password iniziale)
//  - reimpostare la password di un utente.
// La chiave service_role è disponibile solo qui, sul server di Supabase: mai nel frontend.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const RUOLI = ['admin', 'ufficio', 'magazzino', 'lettura'];

function risposta(status: number, corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/** Solo cifre; toglie il prefisso internazionale italiano. */
function normalizzaCellulare(v: unknown): string {
  let t = String(v ?? '').replace(/\D/g, '');
  if (t.startsWith('0039')) t = t.slice(4);
  else if (t.startsWith('39') && t.length === 12) t = t.slice(2);
  return t;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return risposta(405, { errore: 'Metodo non permesso' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth = req.headers.get('Authorization') ?? '';

  // Chi chiama deve essere un admin collegato
  const chiamante = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: ruolo, error: errRuolo } = await chiamante.rpc('mio_ruolo');
  if (errRuolo || ruolo !== 'admin')
    return risposta(403, { errore: 'Non hai i permessi per questa operazione' });

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return risposta(400, { errore: 'Richiesta non valida' });
  }
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  if (corpo.azione === 'crea') {
    const telefono = normalizzaCellulare(corpo.telefono);
    const nome = String(corpo.nome ?? '').trim();
    const password = String(corpo.password ?? '');
    const r = String(corpo.ruolo ?? 'lettura');
    if (!/^[0-9]{6,15}$/.test(telefono)) return risposta(400, { errore: 'Numero di cellulare non valido' });
    if (!nome) return risposta(400, { errore: 'Il nome è obbligatorio' });
    if (!RUOLI.includes(r)) return risposta(400, { errore: 'Ruolo non valido' });
    if (password.length < 10) return risposta(400, { errore: 'La password deve avere almeno 10 caratteri' });

    const { data: esiste } = await admin.from('profili').select('id').eq('telefono', telefono).maybeSingle();
    if (esiste) return risposta(409, { errore: 'Esiste già un utente con questo cellulare' });

    const { data, error } = await admin.auth.admin.createUser({
      email: `${telefono}@utenti.invalid`,
      password,
      email_confirm: true,
      user_metadata: { nome, telefono },
    });
    if (error || !data.user) {
      const doppio = /already|registered|exists/i.test(error?.message ?? '');
      return risposta(doppio ? 409 : 400, {
        errore: doppio ? 'Esiste già un utente con questo cellulare' : 'Impossibile creare l’utente',
      });
    }
    const { error: errProf } = await admin
      .from('profili')
      .update({ nome, telefono, ruolo: r })
      .eq('id', data.user.id);
    if (errProf) return risposta(500, { errore: 'Utente creato, ma il ruolo non è stato salvato' });
    return risposta(200, { id: data.user.id, telefono, nome, ruolo: r });
  }

  if (corpo.azione === 'password') {
    const id = String(corpo.id ?? '');
    const password = String(corpo.password ?? '');
    if (password.length < 10) return risposta(400, { errore: 'La password deve avere almeno 10 caratteri' });
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) return risposta(400, { errore: 'Impossibile cambiare la password' });
    return risposta(200, { ok: true });
  }

  return risposta(400, { errore: 'Azione sconosciuta' });
});
