// Colori degli elementi (cap. 6.6).

// prettier-ignore
export const PALETTE = [
  '#ffbcb5', '#81c6a4', '#d9c5ff', '#d3ae75', '#8de0f4',
  '#df9eb9', '#bfdda2', '#9cb3eb', '#ffc0a3', '#72c6b9',
  '#eabff4', '#c3b575', '#99dbff', '#e59ea5', '#a9e1b4',
  '#b1ace8', '#f8c696', '#6dc5cc', '#f8bce2', '#afbc7d',
] as const;

export interface ColorKey {
  /** Chiave normalizzata (es. "cliente:rossi" o "specie:<id>") */
  key: string;
  /** Data di primo inserimento della chiave, per l'indice globale */
  createdAt: string | number;
}

/**
 * Indice globale di ogni chiave, in ordine di primo inserimento (a parità, ordine alfabetico della chiave).
 */
export function globalIndex(keys: readonly ColorKey[]): Map<string, number> {
  const first = new Map<string, number>();
  for (const k of keys) {
    const t = typeof k.createdAt === 'number' ? k.createdAt : Date.parse(k.createdAt);
    const prev = first.get(k.key);
    if (prev === undefined || t < prev) first.set(k.key, t);
  }
  const ordered = [...first.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  return new Map(ordered.map(([k], i) => [k, i]));
}

/**
 * Colori per le chiavi presenti su un ripiano: colore base palette[indice mod 20];
 * se già usato sul ripiano si prende il successivo libero. Con più di 20 chiavi i colori si ripetono.
 */
export function shelfColors(
  shelfKeys: Iterable<string>,
  index: ReadonlyMap<string, number>,
): Map<string, string> {
  const unique = [...new Set(shelfKeys)];
  unique.sort((a, b) => (index.get(a) ?? Infinity) - (index.get(b) ?? Infinity) || a.localeCompare(b));
  const used = new Set<number>();
  const out = new Map<string, string>();
  unique.forEach((k, i) => {
    let c = (index.get(k) ?? i) % PALETTE.length;
    if (used.size < PALETTE.length) {
      while (used.has(c)) c = (c + 1) % PALETTE.length;
    }
    used.add(c);
    out.set(k, PALETTE[c]);
  });
  return out;
}

/** Chiave di colore di un pacchetto: cliente, altrimenti cantiere, altrimenti quotazione. */
export function packageColorKey(p: {
  cliente?: string | null;
  cantiere?: string | null;
  quotazione?: string | null;
}): string {
  const n = (s?: string | null) => (s ?? '').trim().toLowerCase();
  if (n(p.cliente)) return 'cliente:' + n(p.cliente);
  if (n(p.cantiere)) return 'cantiere:' + n(p.cantiere);
  if (n(p.quotazione)) return 'quotazione:' + n(p.quotazione);
  return 'nessuno';
}

/** Chiave di colore di una giacenza: la specie. */
export function stockColorKey(g: { specie_id?: string | null }): string {
  return 'specie:' + (g.specie_id ?? '');
}
