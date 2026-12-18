import { globalIndex, packageColorKey, shelfColors, stockColorKey, type ColorKey } from '../../lib/colors';
import { data, posizione } from '../../lib/format';
import type { PlacedItem, Shelf } from '../../lib/geometry';
import type { ArticoloIds, Elemento, Giacenza, Pacchetto, Ripiano } from '../../lib/types';

export const toShelf = (r: Ripiano): Shelf => ({ id: r.id, W: r.larghezza_cm, D: r.profondita_cm });

/** Chiave dell'articolo a partire dagli id (usata per i doppioni e per i "correlati"). */
export function chiaveArticolo(a: Partial<ArticoloIds>): string {
  return [a.specie_id, a.scelta_id, a.finitura1_id, a.finitura2_id, a.finitura3_id, a.finitura4_id]
    .map((v) => v ?? '')
    .join('|');
}

export function elementiPacchetti(p: readonly Pacchetto[]): Elemento[] {
  return p.map((x) => ({ ...x, tipo: 'pacchetto' as const }));
}
export function elementiGiacenze(g: readonly Giacenza[]): Elemento[] {
  return g.map((x) => ({ ...x, tipo: 'giacenza' as const }));
}

export function aScaffale(e: Elemento): boolean {
  return e.stato === 'a_scaffale' && e.ripiano_id !== null && e.x_cm !== null && e.y_cm !== null;
}

/** Elemento → rettangolo posizionato con le chiavi per gli elementi correlati. */
export function toPlaced(e: Elemento): PlacedItem {
  return {
    id: e.id,
    shelfId: e.ripiano_id ?? '',
    x: e.x_cm ?? 0,
    y: e.y_cm ?? 0,
    w: e.larghezza_cm,
    d: e.profondita_cm,
    related:
      e.tipo === 'pacchetto'
        ? { cliente: e.cliente, cantiere: e.cantiere }
        : { articolo: chiaveArticolo(e), specie: e.specie_id },
  };
}

export function chiaveColore(e: Elemento): string {
  return e.tipo === 'pacchetto' ? packageColorKey(e) : stockColorKey(e);
}

/** Nome della chiave di colore, per la legenda. */
export function nomeChiave(e: Elemento): string {
  if (e.tipo === 'giacenza') return e.specie;
  return e.cliente || e.cantiere || e.quotazione || '—';
}

function dataChiave(e: Elemento): string {
  if (e.tipo === 'giacenza') return e.specie_created_at;
  if (e.cliente) return e.cliente_created_at ?? e.created_at;
  if (e.cantiere) return e.cantiere_created_at ?? e.created_at;
  return e.quotazione_created_at ?? e.created_at;
}

export function indiceColori(elementi: readonly Elemento[]): Map<string, number> {
  const keys: ColorKey[] = elementi.map((e) => ({ key: chiaveColore(e), createdAt: dataChiave(e) }));
  return globalIndex(keys);
}

/** Colore di ogni elemento del ripiano (mai due chiavi uguali con lo stesso colore sullo stesso ripiano). */
export function coloriRipiano(sulRipiano: readonly Elemento[], indice: ReadonlyMap<string, number>) {
  const perChiave = shelfColors(
    sulRipiano.map((e) => chiaveColore(e)),
    indice,
  );
  return perChiave;
}

export interface VoceLegenda {
  chiave: string;
  nome: string;
  colore: string;
  n: number;
}

export function legenda(sulRipiano: readonly Elemento[], colori: ReadonlyMap<string, string>): VoceLegenda[] {
  const m = new Map<string, VoceLegenda>();
  for (const e of sulRipiano) {
    const k = chiaveColore(e);
    const v = m.get(k) ?? { chiave: k, nome: nomeChiave(e), colore: colori.get(k) ?? '#ccc', n: 0 };
    v.n++;
    m.set(k, v);
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome));
}

/** Etichetta breve di un elemento (risultati di ricerca, avvisi). */
export function etichetta(e: Elemento): string {
  if (e.tipo === 'pacchetto')
    return [e.cliente, e.cantiere, e.quotazione].filter(Boolean).join(' · ') || e.codice;
  return [e.specie, e.scelta].filter(Boolean).join(' · ');
}

/** Dove si trova un elemento, in breve: posizione, "da ordinare" oppure data di ritiro. */
export function doveSta(e: Elemento): string {
  if (e.stato === 'a_scaffale' && e.ripiano_codice && e.x_cm !== null && e.y_cm !== null)
    return posizione(e.ripiano_codice, e.x_cm, e.y_cm);
  if (e.stato === 'da_ordinare')
    return e.tipo === 'pacchetto' && e.prelevato_at
      ? `Da ordinare · prelevato il ${data(e.prelevato_at)}`
      : 'Da ordinare · non ancora posizionato';
  return `${e.tipo === 'pacchetto' ? 'Ritirato' : 'Tolto'} il ${data(e.ritirato_at)}`;
}

/** Pacchetti "da ordinare": prima quelli prelevati (dal più recente), poi i nuovi mai posizionati. */
export function daOrdinare(elementi: readonly Elemento[]): (Elemento & { tipo: 'pacchetto' })[] {
  return elementi
    .filter((e): e is Elemento & { tipo: 'pacchetto' } => e.tipo === 'pacchetto' && e.stato === 'da_ordinare')
    .sort(
      (a, b) =>
        (b.prelevato_at ?? '').localeCompare(a.prelevato_at ?? '') || a.codice.localeCompare(b.codice),
    );
}
