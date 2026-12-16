import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { campioniTesto, cm, csv, data, dataOra } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Elemento, Modifica, Profilo, Ruolo } from '../../lib/types';
import { NOMI_RUOLO } from '../auth/permessi';
import { chiavi, useProfili, useStorico } from './api';
import { useApp } from './contesto';

/** Righe del CSV della sezione aperta (una riga per elemento). */
export function righeCsv(
  sezione: 'controcampioni' | 'campioni',
  elementi: readonly Elemento[],
  contenuto: ReadonlyMap<string, readonly Parameters<typeof campioniTesto>[0][number][]>,
): { intestazioni: string[]; righe: (string | number)[][] } {
  const base = (e: Elemento) => [
    e.codice,
    e.stato === 'a_scaffale' ? 'A scaffale' : sezione === 'controcampioni' ? 'Ritirato' : 'Tolto',
    e.ripiano_codice ?? '',
    e.x_cm === null ? '' : cm(e.x_cm),
    e.y_cm === null ? '' : cm(e.y_cm),
    cm(e.larghezza_cm),
    cm(e.profondita_cm),
  ];
  const testaBase = [
    'Codice',
    'Stato',
    'Ripiano',
    'Cm da sinistra',
    'Cm dal fronte',
    'Larghezza (cm)',
    'Profondità (cm)',
  ];
  const ordinati = [...elementi].sort((a, b) => a.codice.localeCompare(b.codice));
  if (sezione === 'controcampioni') {
    return {
      intestazioni: [
        ...testaBase,
        'Cliente',
        'Cantiere',
        'Quotazione',
        'Campioni',
        'Note',
        'Inserito il',
        'Ritirato il',
      ],
      righe: ordinati.map((e) =>
        e.tipo === 'pacchetto'
          ? [
              ...base(e),
              e.cliente ?? '',
              e.cantiere ?? '',
              e.quotazione ?? '',
              campioniTesto(contenuto.get(e.id) ?? []),
              e.note,
              data(e.created_at),
              data(e.ritirato_at),
            ]
          : base(e),
      ),
    };
  }
  return {
    intestazioni: [
      ...testaBase,
      'Specie legnosa',
      'Scelta',
      'Finitura 1',
      'Finitura 2',
      'Finitura 3',
      'Finitura 4',
      'Pezzi',
      'Note',
      'Inserito il',
      'Tolto il',
    ],
    righe: ordinati.map((e) =>
      e.tipo === 'giacenza'
        ? [
            ...base(e),
            e.specie,
            e.scelta,
            e.finitura1 ?? '',
            e.finitura2 ?? '',
            e.finitura3 ?? '',
            e.finitura4 ?? '',
            e.pezzi,
            e.note,
            data(e.created_at),
            data(e.ritirato_at),
          ]
        : base(e),
    ),
  };
}

function scarica(nome: string, testo: string) {
  const blob = new Blob([testo], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Dati() {
  const { sezione, elementi, contenuto, permessi } = useApp();
  const toast = useToast();

  function esporta() {
    const { intestazioni, righe } = righeCsv(sezione, elementi, contenuto);
    const oggi = new Date().toISOString().slice(0, 10);
    scarica(`${sezione}-${oggi}.csv`, csv(intestazioni, righe));
    toast.mostra(`Esportate ${righe.length} righe`);
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <section className="stack" style={{ gap: 8 }}>
        <h3>Esporta</h3>
        <p className="muted small" style={{ margin: 0 }}>
          File CSV per Excel della sezione {sezione === 'controcampioni' ? 'Controcampioni' : 'Campioni'}, una
          riga per elemento (anche quelli ritirati).
        </p>
        <div>
          <Button variante="primary" onClick={esporta}>
            Esporta Excel (CSV)
          </Button>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Il backup del database è fatto ogni giorno da Supabase.
        </p>
      </section>
      {permessi.storico && <Storico />}
      {permessi.utenti && <Utenti />}
    </div>
  );
}

const NOMI_TABELLA: Record<string, string> = {
  ripiani: 'Ripiano',
  pacchetti: 'Pacchetto',
  pacchetto_contenuto: 'Campioni del pacchetto',
  giacenze: 'Giacenza',
  specie: 'Specie legnosa',
  scelte: 'Scelta',
  finiture: 'Finitura',
  clienti: 'Cliente',
  cantieri: 'Cantiere',
  quotazioni: 'Quotazione',
  profili: 'Utente',
};
const NOMI_CAMPO: Record<string, string> = {
  x_cm: 'cm da sx',
  y_cm: 'cm dal fronte',
  larghezza_cm: 'larghezza',
  profondita_cm: 'profondità',
  ripiano_id: 'ripiano',
  stato: 'stato',
  note: 'note',
  pezzi: 'pezzi',
  quantita: 'quantità',
  nome: 'nome',
  numero: 'numero',
  attivo: 'attivo',
  ruolo: 'ruolo',
  cliente_id: 'cliente',
  cantiere_id: 'cantiere',
  quotazione_id: 'quotazione',
  articolo_id: 'campione',
};
const IGNORA = new Set(['updated_at', 'updated_by', 'ritirato_at', 'created_at', 'created_by']);

function valore(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'string' && /^[0-9a-f-]{36}$/.test(v)) return '…';
  if (v === 'a_scaffale') return 'a scaffale';
  if (typeof v === 'boolean') return v ? 'sì' : 'no';
  return String(v);
}

/** Descrizione leggibile di una modifica. */
export function descriviModifica(m: Pick<Modifica, 'azione' | 'prima' | 'dopo'>): string {
  if (m.azione === 'INSERT') return 'Creato';
  if (m.azione === 'DELETE') return 'Eliminato';
  const p = m.prima ?? {};
  const d = m.dopo ?? {};
  const cambi = Object.keys(d)
    .filter((k) => !IGNORA.has(k) && JSON.stringify(p[k]) !== JSON.stringify(d[k]))
    .map((k) => {
      const nome = NOMI_CAMPO[k] ?? k;
      const prima = valore(p[k]);
      const dopo = valore(d[k]);
      return prima === '…' && dopo === '…' ? `${nome} cambiato` : `${nome}: ${prima} → ${dopo}`;
    });
  return cambi.join('; ') || 'Nessun cambiamento';
}

function nomeElemento(m: Modifica): string {
  const r = (m.dopo ?? m.prima ?? {}) as Record<string, unknown>;
  const id = r.codice ?? r.nome ?? r.numero ?? '';
  return `${NOMI_TABELLA[m.tabella] ?? m.tabella}${id ? ' ' + String(id) : ''}`;
}

function Storico() {
  const { permessi, profilo } = useApp();
  const storico = useStorico(true);
  const profili = useProfili(true);
  const nomi = new Map((profili.data ?? []).map((p) => [p.id, p.nome]));
  return (
    <section className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>Storico</h3>
        <Button piccolo onClick={() => void storico.refetch()}>
          Aggiorna
        </Button>
      </div>
      {!permessi.utenti && (
        <p className="muted small" style={{ margin: 0 }}>
          Le tue ultime modifiche.
        </p>
      )}
      {storico.isLoading && <p className="muted">Caricamento…</p>}
      {storico.data && storico.data.length === 0 && <p className="muted">Nessuna modifica.</p>}
      {storico.data && storico.data.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="table" data-testid="storico">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Chi</th>
                <th>Elemento</th>
                <th>Cosa</th>
              </tr>
            </thead>
            <tbody>
              {storico.data.map((m) => (
                <tr key={m.id}>
                  <td>{dataOra(m.quando)}</td>
                  <td>
                    {m.utente
                      ? (nomi.get(m.utente) ?? (m.utente === profilo.id ? profilo.nome : '—'))
                      : 'Sistema'}
                  </td>
                  <td>{nomeElemento(m)}</td>
                  <td>{descriviModifica(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Utenti() {
  const profili = useProfili(true);
  const { profilo } = useApp();
  const qc = useQueryClient();
  const toast = useToast();

  async function cambia(p: Profilo, ruolo: Ruolo) {
    const { error } = await supabase.from('profili').update({ ruolo }).eq('id', p.id);
    if (error) return toast.errore(error);
    toast.mostra(`${p.nome}: ${NOMI_RUOLO[ruolo]}`);
    qc.invalidateQueries({ queryKey: chiavi.profili });
  }

  return (
    <section className="stack" style={{ gap: 8 }}>
      <h3>Utenti</h3>
      <p className="muted small" style={{ margin: 0 }}>
        I nuovi utenti si creano dal pannello di Supabase (Authentication → Users); qui si assegna il ruolo.
      </p>
      <ul className="results">
        {(profili.data ?? []).map((p) => (
          <li key={p.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span>{p.nome}</span>
            <select
              className="select"
              style={{ width: 'auto' }}
              aria-label={`Ruolo di ${p.nome}`}
              value={p.ruolo}
              disabled={p.id === profilo.id}
              onChange={(e) => void cambia(p, e.target.value as Ruolo)}
            >
              {(Object.keys(NOMI_RUOLO) as Ruolo[]).map((r) => (
                <option key={r} value={r}>
                  {NOMI_RUOLO[r]}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}
