import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../components/Toast';
import { messaggioErrore } from '../../lib/errors';
import { norm } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Voce } from '../../lib/types';
import { chiavi } from '../data/api';
import { useApp } from '../data/contesto';

interface Sezione {
  titolo: string;
  tabella: 'specie' | 'scelte' | 'finiture';
  livello?: number;
}

const SEZIONI: Sezione[] = [
  { titolo: 'Specie legnosa', tabella: 'specie' },
  { titolo: 'Scelta', tabella: 'scelte' },
  { titolo: 'Finitura 1', tabella: 'finiture', livello: 1 },
  { titolo: 'Finitura 2', tabella: 'finiture', livello: 2 },
  { titolo: 'Finitura 3', tabella: 'finiture', livello: 3 },
  { titolo: 'Finitura 4', tabella: 'finiture', livello: 4 },
];

/** Elenchi (cap. 5.7): voci come pillole, aggiunta con Invio, disattivazione con × e conferma. */
export function Elenchi() {
  const { specie, scelte, finiture } = useApp();
  const voci = { specie, scelte, finiture };
  return (
    <div className="stack" style={{ gap: 20 }}>
      {SEZIONI.map((s) => (
        <ElencoVoci
          key={s.titolo}
          sezione={s}
          voci={voci[s.tabella].filter((v) => s.livello === undefined || v.livello === s.livello)}
        />
      ))}
    </div>
  );
}

function ElencoVoci({ sezione, voci }: { sezione: Sezione; voci: Voce[] }) {
  const { permessi } = useApp();
  const toast = useToast();
  const qc = useQueryClient();
  const [nuova, setNuova] = useState('');
  const [errore, setErrore] = useState('');
  const [daConfermare, setDaConfermare] = useState<string | null>(null);
  const attive = voci.filter((v) => v.attivo).sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  const chiave = chiavi[sezione.tabella];

  async function aggiungi() {
    const nome = nuova.trim();
    setErrore('');
    if (!nome) return;
    const esistente = voci.find((v) => norm(v.nome) === norm(nome));
    if (esistente?.attivo) return setErrore(`«${nome}» esiste già`);
    if (esistente && !esistente.attivo) {
      // una voce disattivata con lo stesso nome: l'admin la riattiva, gli altri vengono avvisati
      if (!permessi.disattivaVoci) return setErrore(`«${nome}» esiste già (disattivata)`);
      const { error } = await supabase.from(sezione.tabella).update({ attivo: true }).eq('id', esistente.id);
      if (error) return setErrore(messaggioErrore(error));
    } else {
      const riga: Record<string, unknown> = { nome };
      if (sezione.livello) riga.livello = sezione.livello;
      const { error } = await supabase.from(sezione.tabella).insert(riga);
      if (error) return setErrore(error.code === '23505' ? `«${nome}» esiste già` : messaggioErrore(error));
    }
    setNuova('');
    qc.invalidateQueries({ queryKey: chiave });
  }

  async function disattiva(v: Voce) {
    const { error } = await supabase.from(sezione.tabella).update({ attivo: false }).eq('id', v.id);
    setDaConfermare(null);
    if (error) return toast.errore(error);
    toast.mostra(`«${v.nome}» disattivata`);
    qc.invalidateQueries({ queryKey: chiave });
  }

  return (
    <section className="stack" style={{ gap: 8 }} aria-label={sezione.titolo}>
      <h3>{sezione.titolo}</h3>
      <div className="chips">
        {attive.map((v) => (
          <span key={v.id} className={'chip' + (permessi.disattivaVoci ? '' : ' solo')}>
            {v.nome}
            {permessi.disattivaVoci &&
              (daConfermare === v.id ? (
                <>
                  <button
                    type="button"
                    style={{ width: 'auto', padding: '0 8px', borderRadius: 999, color: 'var(--bad)' }}
                    onClick={() => void disattiva(v)}
                  >
                    Disattiva?
                  </button>
                  <button type="button" aria-label="Annulla" onClick={() => setDaConfermare(null)}>
                    ↺
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label={`Disattiva ${v.nome}`}
                  onClick={() => setDaConfermare(v.id)}
                >
                  ×
                </button>
              ))}
          </span>
        ))}
        {!attive.length && <span className="muted small">Nessuna voce.</span>}
      </div>
      {permessi.aggiungiVoci && (
        <input
          className="input"
          aria-label={`Nuova voce: ${sezione.titolo}`}
          placeholder="Nuova voce (Invio per aggiungere)"
          value={nuova}
          onChange={(e) => {
            setNuova(e.target.value);
            setErrore('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void aggiungi();
            }
          }}
        />
      )}
      {errore && (
        <div className="notice errore" role="alert">
          {errore}
        </div>
      )}
    </section>
  );
}
