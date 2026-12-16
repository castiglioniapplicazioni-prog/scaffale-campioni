import { useEffect, useMemo, useRef } from 'react';
import { Button } from '../../components/Button';
import { failureMessage, suggest, suggestFailure, type NewItem, type Suggestion } from '../../lib/geometry';
import { cm } from '../../lib/format';
import { useApp } from '../data/contesto';

/**
 * Posizione consigliata in tempo reale (cap. 5.4): aggiorna il rettangolo "qui" sul ripiano
 * e porta la vista sul ripiano consigliato. Si ricalcola quando cambiano i dati (anche da un collega).
 */
export function useSuggerimento(item: NewItem | null, soloRipiano: string | null, attivo = true) {
  const { shelves, placed, setGhost, mostraRipiano } = useApp();
  const s = useMemo(
    () => (item && attivo ? suggest(item, shelves, placed, soloRipiano || undefined) : null),
    [item, shelves, placed, soloRipiano, attivo],
  );
  const ultimo = useRef<string | null>(null);
  useEffect(() => {
    if (!attivo) return;
    setGhost(s ? { shelfId: s.shelf.id, x: s.x, y: s.y, w: s.w, d: s.d } : null);
    if (s && ultimo.current !== s.shelf.id) {
      ultimo.current = s.shelf.id;
      mostraRipiano(s.shelf.id);
    }
  }, [s, setGhost, mostraRipiano, attivo]);
  useEffect(() => () => setGhost(null), [setGhost]);
  return s;
}

export function testoSuggerimento(s: Suggestion, codice: string): string {
  return `Consigliato: ${codice}, ${cm(s.x)} cm da sinistra, ${cm(s.y)} cm dal fronte${s.ruotato ? ' (ruotato)' : ''}`;
}

export function BoxSuggerimento({
  item,
  s,
  notaVicino,
}: {
  item: NewItem | null;
  s: Suggestion | null;
  notaVicino: string;
}) {
  const { ripiani, shelves, creaRipiano, permessi } = useApp();
  if (!item) return null;
  if (s) {
    const codice = ripiani.find((r) => r.id === s.shelf.id)?.codice ?? '';
    return (
      <div className="notice" data-testid="consigliato">
        {testoSuggerimento(s, codice)}
        {s.vicino && <div className="muted small">{notaVicino}</div>}
      </div>
    );
  }
  const f = suggestFailure(item, shelves);
  return (
    <div className="notice errore stack" style={{ gap: 8 }}>
      <span>{failureMessage(f)}</span>
      {f === 'nessuno_spazio' && permessi.creaRipiani && (
        <div>
          <Button piccolo variante="primary" onClick={() => void creaRipiano()}>
            + Nuovo ripiano
          </Button>
        </div>
      )}
    </div>
  );
}
