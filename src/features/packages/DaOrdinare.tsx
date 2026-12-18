import { etichettaCampione, misure } from '../../lib/format';
import type { Elemento } from '../../lib/types';
import { useApp } from '../data/contesto';
import { doveSta } from '../shelves/model';

/**
 * Sezione "Campioni da ordinare": pacchetti salvati senza posizione o prelevati dallo scaffale.
 * Un clic apre il dettaglio, da cui si mette il pacchetto sullo scaffale.
 */
export function DaOrdinare({ elenco }: { elenco: readonly (Elemento & { tipo: 'pacchetto' })[] }) {
  const { contenuto, apriDettaglio } = useApp();
  if (!elenco.length) return <p className="muted">Nessun pacchetto da ordinare.</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="muted small" style={{ margin: 0 }}>
        {elenco.length === 1 ? '1 pacchetto' : `${elenco.length} pacchetti`} in attesa di essere messi sullo
        scaffale. Apri un pacchetto per metterlo a posto.
      </p>
      <ul className="results" data-testid="da-ordinare">
        {elenco.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => apriDettaglio(e)}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600 }}>
                  {[e.cliente, e.cantiere, e.quotazione].filter(Boolean).join(' · ') || e.codice}
                </span>
                {(contenuto.get(e.id) ?? []).map((c) => (
                  <span key={c.articolo_id} className="muted small" style={{ display: 'block' }}>
                    {c.quantita}× {etichettaCampione(c)}
                  </span>
                ))}
                <span className="muted small" style={{ display: 'block' }}>
                  {doveSta(e)} · {misure(e.larghezza_cm, e.profondita_cm)}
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
