import { norm } from '../../lib/format';
import type { Elemento } from '../../lib/types';

/**
 * Elementi che corrispondono alla ricerca (cap. 5.6). Il testo concatenato arriva dalle viste
 * v_pacchetti (cliente, cantiere, quotazione, codice, note, campioni contenuti) e v_giacenze
 * (codice, specie, scelta, finiture, note). Tutte le parole devono essere presenti.
 */
export function cerca(elementi: readonly Elemento[], q: string): Elemento[] {
  const parole = norm(q).split(/\s+/).filter(Boolean);
  if (!parole.length) return [];
  return elementi.filter((e) => {
    const t = e.testo_ricerca ?? '';
    return parole.every((p) => t.includes(p));
  });
}

/** Risultati da mostrare: prima quelli a scaffale, poi i ritirati; al massimo 40. */
export function risultati(trovati: readonly Elemento[]): Elemento[] {
  return [...trovati]
    .sort(
      (a, b) =>
        Number(a.stato !== 'a_scaffale') - Number(b.stato !== 'a_scaffale') ||
        a.codice.localeCompare(b.codice),
    )
    .slice(0, 40);
}
