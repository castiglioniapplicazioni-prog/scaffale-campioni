import { useMemo, useState, type ReactNode } from 'react';
import { Button, ConfirmButton } from '../../components/Button';
import { occupancy, type Rect } from '../../lib/geometry';
import type { Elemento, Ripiano, Sezione } from '../../lib/types';
import type { Permessi } from '../auth/permessi';
import { coloriRipiano, legenda } from './model';
import { ShelfView } from './ShelfView';

interface Props {
  sezione: Sezione;
  ripiani: readonly Ripiano[];
  attivo: Ripiano | null;
  onScegli: (id: string) => void;
  /** elementi a scaffale della sezione, per ripiano */
  perRipiano: ReadonlyMap<string, Elemento[]>;
  indiceColori: ReadonlyMap<string, number>;
  trovati: ReadonlySet<string> | null;
  ghost: (Rect & { shelfId: string }) | null;
  lampeggio: { id: string; n: number } | null;
  selezionato: string | null;
  permessi: Permessi;
  onApri: (e: Elemento) => void;
  onSposta: (e: Elemento, r: Rect) => void;
  onTrascina: (attivo: boolean) => void;
  onNuovoRipiano: () => void;
  onRinomina: (r: Ripiano, nome: string) => void;
  onElimina: (r: Ripiano) => void;
  descrivi: (e: Elemento) => ReactNode;
}

export function ShelfCard(p: Props) {
  const { ripiani, attivo, perRipiano, sezione, permessi } = p;
  const [evidenzia, setEvidenzia] = useState<{ ripiano: string; chiave: string } | null>(null);
  const [rinomina, setRinomina] = useState<string | null>(null);

  const elementi = useMemo(() => (attivo ? (perRipiano.get(attivo.id) ?? []) : []), [attivo, perRipiano]);
  const colori = useMemo(() => coloriRipiano(elementi, p.indiceColori), [elementi, p.indiceColori]);
  const voci = useMemo(() => legenda(elementi, colori), [elementi, colori]);
  const occ = useMemo(
    () =>
      attivo
        ? occupancy(
            { W: attivo.larghezza_cm, D: attivo.profondita_cm },
            elementi.map((e) => ({ x: 0, y: 0, w: e.larghezza_cm, d: e.profondita_cm })),
          )
        : 0,
    [attivo, elementi],
  );
  const pezzi = elementi.reduce((s, e) => s + (e.tipo === 'giacenza' ? e.pezzi : 0), 0);
  const idx = attivo ? ripiani.findIndex((r) => r.id === attivo.id) : -1;
  const ev = evidenzia && attivo && evidenzia.ripiano === attivo.id ? evidenzia.chiave : null;

  if (!ripiani.length) {
    return (
      <section className="card">
        <div className="empty">
          <p>Non ci sono ancora ripiani in questa sezione.</p>
          {permessi.creaRipiani && (
            <Button variante="primary" onClick={p.onNuovoRipiano}>
              + Ripiano
            </Button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="card" aria-label="Scaffale">
      <div className="tabs">
        <Button
          className="btn-icon"
          aria-label="Ripiano precedente"
          disabled={idx <= 0}
          onClick={() => idx > 0 && p.onScegli(ripiani[idx - 1].id)}
        >
          ◀
        </Button>
        <div className="tabs-scroll" role="tablist" aria-label="Ripiani">
          {ripiani.map((r) => {
            const n = perRipiano.get(r.id)?.length ?? 0;
            const trovato =
              p.trovati !== null && (perRipiano.get(r.id) ?? []).some((e) => p.trovati!.has(e.id));
            return (
              <button
                key={r.id}
                role="tab"
                type="button"
                aria-selected={attivo?.id === r.id}
                className={'pill' + (trovato ? ' trovato' : '')}
                title={r.nome || undefined}
                onClick={() => p.onScegli(r.id)}
              >
                {r.codice}
                <span className="n">{n}</span>
              </button>
            );
          })}
        </div>
        <Button
          className="btn-icon"
          aria-label="Ripiano successivo"
          disabled={idx < 0 || idx >= ripiani.length - 1}
          onClick={() => idx < ripiani.length - 1 && p.onScegli(ripiani[idx + 1].id)}
        >
          ▶
        </Button>
      </div>

      {attivo && (
        <div className="shelf-wrap">
          <ShelfView
            ripiano={attivo}
            elementi={elementi}
            colori={colori}
            trovati={p.trovati}
            evidenzia={ev}
            ghost={p.ghost && p.ghost.shelfId === attivo.id ? p.ghost : null}
            lampeggio={p.lampeggio}
            selezionato={p.selezionato}
            puoSpostare={(e) => (e.tipo === 'pacchetto' ? permessi.spostaPacchetti : permessi.scriviGiacenze)}
            onApri={p.onApri}
            onSposta={p.onSposta}
            onTrascina={p.onTrascina}
            descrivi={p.descrivi}
          />
          <div className="side">
            <div>
              <h2>
                {attivo.codice}
                {attivo.nome && <span className="muted"> · {attivo.nome}</span>}
              </h2>
            </div>
            <div>
              <div className="occ" data-testid="occupazione">
                {Math.round(occ)}%
              </div>
              <div className="bar" aria-hidden="true">
                <div style={{ width: `${occ}%` }} />
              </div>
              <p className="muted small" style={{ margin: '8px 0 0' }}>
                {elementi.length}{' '}
                {sezione === 'controcampioni'
                  ? elementi.length === 1
                    ? 'pacchetto'
                    : 'pacchetti'
                  : elementi.length === 1
                    ? 'posizione'
                    : 'posizioni'}
                {sezione === 'campioni' && ` · ${pezzi} pezzi`}
              </p>
            </div>
            {voci.length > 0 && (
              <div>
                <h3 style={{ marginBottom: 6 }}>{sezione === 'controcampioni' ? 'Clienti' : 'Specie'}</h3>
                <ul className="legend">
                  {voci.map((v) => (
                    <li key={v.chiave}>
                      <button
                        type="button"
                        aria-pressed={ev === v.chiave}
                        onClick={() =>
                          setEvidenzia(ev === v.chiave ? null : { ripiano: attivo.id, chiave: v.chiave })
                        }
                      >
                        <span className="sw" style={{ background: v.colore }} />
                        <span className="nome">{v.nome}</span>
                        <span className="n">{v.n}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(permessi.creaRipiani || permessi.elimina) && (
              <div className="stack" style={{ gap: 8 }}>
                {rinomina !== null ? (
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      p.onRinomina(attivo, rinomina);
                      setRinomina(null);
                    }}
                  >
                    <input
                      className="input"
                      aria-label="Nuovo nome del ripiano"
                      autoFocus
                      value={rinomina}
                      onChange={(e) => setRinomina(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setRinomina(null))}
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <Button type="submit" variante="primary">
                      Salva
                    </Button>
                  </form>
                ) : (
                  <div className="row">
                    {permessi.creaRipiani && (
                      <Button onClick={() => setRinomina(attivo.nome)}>Rinomina</Button>
                    )}
                    {permessi.elimina && (
                      <ConfirmButton
                        disabled={elementi.length > 0}
                        conferma="Conferma eliminazione"
                        onConfirm={() => p.onElimina(attivo)}
                      >
                        Elimina ripiano
                      </ConfirmButton>
                    )}
                  </div>
                )}
                {permessi.elimina && elementi.length > 0 && (
                  <p className="muted small" style={{ margin: 0 }}>
                    Si può eliminare solo un ripiano vuoto.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
