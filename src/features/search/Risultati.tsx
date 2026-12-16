import { data, posizione } from '../../lib/format';
import type { Elemento } from '../../lib/types';
import { etichetta } from '../shelves/model';

export function Risultati({
  elenco,
  totale,
  onApri,
}: {
  elenco: readonly Elemento[];
  totale: number;
  onApri: (e: Elemento) => void;
}) {
  if (!elenco.length) return <p className="muted">Nessun risultato.</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="muted small" style={{ margin: 0 }}>
        {totale > elenco.length ? `Primi ${elenco.length} di ${totale} risultati` : `${totale} risultati`}
      </p>
      <ul className="results" data-testid="risultati">
        {elenco.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onApri(e)}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600 }}>{etichetta(e)}</span>
                <span className="muted small">
                  {e.stato === 'a_scaffale' && e.ripiano_codice
                    ? posizione(e.ripiano_codice, e.x_cm ?? 0, e.y_cm ?? 0)
                    : `${e.tipo === 'pacchetto' ? 'Ritirato' : 'Tolto'} il ${data(e.ritirato_at)}`}
                </span>
              </span>
              <span className="muted small">{e.codice}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
