import { Button } from '../../components/Button';
import { useToast } from '../../components/Toast';
import { useMemo, useState } from 'react';
import { campioniTesto, cm, csv, data, etichettaCampione, norm, posizione } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useQuery } from '@tanstack/react-query';
import type { Contenuto, Elemento } from '../../lib/types';
import { useContenuto, useGiacenze, usePacchetti } from './api';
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
  const { sezione, elementi, contenuto } = useApp();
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
      <Elenco />
    </div>
  );
}

interface Riga {
  id: string;
  codice: string;
  tipo: 'Controcampione' | 'Campione';
  campione: string;
  posizione: string;
  cliente: string;
  cantiere: string;
  quotazione: string;
  autore: string;
  inserito: string;
  creato: string;
  attivo: boolean;
}

/** Nomi di chi ha inserito gli elementi (la funzione espone solo id e nome). */
function useNomiUtenti() {
  return useQuery({
    queryKey: ['nomi_utenti'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('nomi_utenti');
      if (error) throw error;
      return new Map(((data ?? []) as { id: string; nome: string }[]).map((u) => [u.id, u.nome]));
    },
  });
}

function dove(e: Elemento, tipo: Riga['tipo']): string {
  if (e.stato === 'a_scaffale' && e.ripiano_codice && e.x_cm !== null && e.y_cm !== null)
    return posizione(e.ripiano_codice, e.x_cm, e.y_cm);
  return `${tipo === 'Controcampione' ? 'Ritirato' : 'Tolto'} il ${data(e.ritirato_at)}`;
}

function Voce({ nome, valore }: { nome: string; valore: string }) {
  return (
    <span>
      <span className="muted">{nome}:</span> {valore || '—'}
    </span>
  );
}

/** Elenco di tutti i controcampioni e campioni, con chi li ha inseriti. */
function Elenco() {
  const pacchetti = usePacchetti();
  const giacenze = useGiacenze();
  const contenuto = useContenuto();
  const nomi = useNomiUtenti();
  const [filtro, setFiltro] = useState<'tutti' | 'controcampioni' | 'campioni'>('tutti');
  const [testo, setTesto] = useState('');
  const [ritirati, setRitirati] = useState(false);

  const righe = useMemo<Riga[]>(() => {
    const autore = (id: string | null) =>
      id ? (nomi.data?.get(id) ?? 'utente eliminato') : 'non registrato';
    const perPacchetto = new Map<string, Contenuto[]>();
    for (const c of contenuto.data ?? []) {
      const l = perPacchetto.get(c.pacchetto_id) ?? [];
      l.push(c);
      perPacchetto.set(c.pacchetto_id, l);
    }
    const out: Riga[] = [];
    for (const p of pacchetti.data ?? []) {
      const lista = [...(perPacchetto.get(p.id) ?? [])].sort((a, b) =>
        etichettaCampione(a).localeCompare(etichettaCampione(b), 'it'),
      );
      out.push({
        id: p.id,
        codice: p.codice,
        tipo: 'Controcampione',
        campione: campioniTesto(lista) || 'Nessun campione indicato',
        posizione: dove({ tipo: 'pacchetto', ...p }, 'Controcampione'),
        cliente: p.cliente ?? '',
        cantiere: p.cantiere ?? '',
        quotazione: p.quotazione ?? '',
        autore: autore(p.created_by),
        inserito: data(p.created_at),
        creato: p.created_at,
        attivo: p.stato === 'a_scaffale',
      });
    }
    for (const g of giacenze.data ?? []) {
      out.push({
        id: g.id,
        codice: g.codice,
        tipo: 'Campione',
        campione: `${g.pezzi}× ${etichettaCampione(g)}`,
        posizione: dove({ tipo: 'giacenza', ...g }, 'Campione'),
        cliente: '',
        cantiere: '',
        quotazione: '',
        autore: autore(g.created_by),
        inserito: data(g.created_at),
        creato: g.created_at,
        attivo: g.stato === 'a_scaffale',
      });
    }
    return out.sort((a, b) => b.creato.localeCompare(a.creato) || b.codice.localeCompare(a.codice));
  }, [pacchetti.data, giacenze.data, contenuto.data, nomi.data]);

  const q = norm(testo);
  const visibili = righe.filter(
    (r) =>
      (ritirati || r.attivo) &&
      (filtro === 'tutti' || (filtro === 'controcampioni') === (r.tipo === 'Controcampione')) &&
      (!q ||
        norm(
          [r.codice, r.campione, r.posizione, r.cliente, r.cantiere, r.quotazione, r.autore].join(' '),
        ).includes(q)),
  );
  const caricamento = pacchetti.isLoading || giacenze.isLoading || contenuto.isLoading;

  return (
    <section className="stack" style={{ gap: 8 }}>
      <h3>Elenco campioni e controcampioni</h3>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <select
          className="select"
          style={{ width: 'auto' }}
          aria-label="Mostra"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value as typeof filtro)}
        >
          <option value="tutti">Tutti</option>
          <option value="controcampioni">Controcampioni</option>
          <option value="campioni">Campioni</option>
        </select>
        <input
          className="input"
          style={{ flex: '1 1 180px', width: 'auto' }}
          type="search"
          aria-label="Filtra l’elenco"
          placeholder="Filtra: cliente, campione, chi l’ha inserito…"
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
        />
        <label className="row small" style={{ gap: 6, minHeight: 44 }}>
          <input type="checkbox" checked={ritirati} onChange={(e) => setRitirati(e.target.checked)} />
          Anche ritirati e tolti
        </label>
      </div>
      {caricamento ? (
        <p className="muted">Caricamento…</p>
      ) : (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            {visibili.length} {visibili.length === 1 ? 'elemento' : 'elementi'}
          </p>
          <ul className="results elenco" data-testid="elenco">
            {visibili.map((r) => (
              <li key={r.id} className={'stack' + (r.attivo ? '' : ' muted')} style={{ gap: 2 }}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    <strong>{r.codice}</strong> <span className="muted small">· {r.tipo}</span>
                  </span>
                  <span className="muted small">{r.inserito}</span>
                </div>
                <div>{r.campione}</div>
                <div className="small">{r.posizione}</div>
                {r.tipo === 'Controcampione' && (
                  <div className="small">
                    <Voce nome="Cliente" valore={r.cliente} /> · <Voce nome="Cantiere" valore={r.cantiere} />{' '}
                    · <Voce nome="Quotazione" valore={r.quotazione} />
                  </div>
                )}
                <div className="small muted">Inserito da {r.autore}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
