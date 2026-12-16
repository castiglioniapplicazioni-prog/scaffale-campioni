// Logica geometrica dei ripiani (cap. 6). Tutte le misure in cm.
// x = distanza dal bordo sinistro, y = distanza dal fronte; w lungo x, d lungo y.

export const EPS = 0.01;

export interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface Shelf {
  id: string;
  W: number;
  D: number;
}

/** Elemento posizionato su un ripiano, con i dati usati per trovare gli elementi "correlati". */
export interface PlacedItem extends Rect {
  id: string;
  shelfId: string;
  /** Controcampioni: cliente e cantiere. Campioni: articolo e specie. */
  related?: RelationKeys;
}

export interface RelationKeys {
  cliente?: string | null;
  cantiere?: string | null;
  articolo?: string | null;
  specie?: string | null;
}

export interface NewItem {
  /** Id dell'elemento che si sta spostando (escluso dagli ostacoli). */
  id?: string;
  w: number;
  d: number;
  related?: RelationKeys;
}

export interface Suggestion {
  shelf: Shelf;
  x: number;
  y: number;
  w: number;
  d: number;
  ruotato: boolean;
  /** true se la posizione è stata scelta vicino a elementi correlati */
  vicino: boolean;
}

export type SuggestFailure = 'troppo_grande' | 'nessuno_spazio';

/** Due rettangoli si sovrappongono (toccarsi non è sovrapporsi). */
export function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS && a.y < b.y + b.d - EPS && a.y + a.d > b.y + EPS;
}

/** Il rettangolo sta dentro il ripiano e non si sovrappone a nessuno degli altri. */
export function fits(shelf: Pick<Shelf, 'W' | 'D'>, r: Rect, others: readonly Rect[]): boolean {
  return (
    r.x >= -EPS &&
    r.y >= -EPS &&
    r.x + r.w <= shelf.W + EPS &&
    r.y + r.d <= shelf.D + EPS &&
    !others.some((o) => overlap(r, o))
  );
}

const center = (r: Rect) => ({ cx: r.x + r.w / 2, cy: r.y + r.d / 2 });

function norm(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

/** Elementi correlati all'elemento nuovo (cap. 6.2 punto 3). */
export function relatedItems(item: NewItem, items: readonly PlacedItem[]): PlacedItem[] {
  const k = item.related;
  if (!k) return [];
  const others = items.filter((o) => o.id !== item.id);
  if (k.articolo !== undefined || k.specie !== undefined) {
    // Campioni: stesso articolo, altrimenti stessa specie
    const art = norm(k.articolo);
    if (art) {
      const same = others.filter((o) => norm(o.related?.articolo) === art);
      if (same.length) return same;
    }
    const sp = norm(k.specie);
    return sp ? others.filter((o) => norm(o.related?.specie) === sp) : [];
  }
  // Controcampioni: stesso cliente o stesso cantiere
  const cl = norm(k.cliente);
  const ca = norm(k.cantiere);
  if (!cl && !ca) return [];
  return others.filter(
    (o) => (cl && norm(o.related?.cliente) === cl) || (ca && norm(o.related?.cantiere) === ca),
  );
}

/**
 * Posizione consigliata (cap. 6.2). `shelves` è nell'ordine dei ripiani (indice = posizione nell'array).
 * Restituisce null se non c'è posto; usare `suggestFailure` per sapere il motivo.
 */
export function suggest(
  item: NewItem,
  shelves: readonly Shelf[],
  items: readonly PlacedItem[],
  onlyShelf?: string,
  opts: { onlyRotated?: boolean } = {},
): Suggestion | null {
  const active = items.filter((o) => o.id !== item.id);
  const related = relatedItems(item, active);
  const shelfIndex = new Map(shelves.map((s, i) => [s.id, i]));

  let best: { s: Suggestion; score: number } | null = null;

  shelves.forEach((shelf, si) => {
    if (onlyShelf && shelf.id !== onlyShelf) return;
    const onShelf = active.filter((o) => o.shelfId === shelf.id);
    const orientations: { w: number; d: number; ruotato: boolean }[] = [];
    if (!opts.onlyRotated) orientations.push({ w: item.w, d: item.d, ruotato: false });
    if (item.w !== item.d) orientations.push({ w: item.d, d: item.w, ruotato: true });

    for (const o of orientations) {
      if (o.w > shelf.W + EPS || o.d > shelf.D + EPS) continue;
      const xs = new Set<number>([0, shelf.W - o.w]);
      const ys = new Set<number>([0, shelf.D - o.d]);
      for (const e of onShelf) {
        xs.add(e.x + e.w);
        xs.add(e.x - o.w);
        ys.add(e.y + e.d);
        ys.add(e.y - o.d);
      }
      for (const x of xs) {
        for (const y of ys) {
          const r = { x: round1(x), y: round1(y), w: o.w, d: o.d };
          if (!fits(shelf, r, onShelf)) continue;
          let score: number;
          if (related.length) {
            const c = center(r);
            let min = Infinity;
            for (const rel of related) {
              const rc = center(rel);
              const dist = Math.hypot(c.cx - rc.cx, c.cy - rc.cy);
              const shelfGap = Math.abs(si - (shelfIndex.get(rel.shelfId) ?? si)) * 90;
              min = Math.min(min, dist + shelfGap);
            }
            score = min * 1000 + r.x;
          } else {
            score = si * 1e7 + r.y * 1000 + r.x;
          }
          if (!best || score < best.score - 1e-9) {
            best = { score, s: { shelf, ...r, ruotato: o.ruotato, vicino: related.length > 0 } };
          }
        }
      }
    }
  });
  return best ? (best as { s: Suggestion }).s : null;
}

/** Motivo per cui `suggest` non ha trovato posto (cap. 6.2 punto 5). */
export function suggestFailure(item: Pick<NewItem, 'w' | 'd'>, shelves: readonly Shelf[]): SuggestFailure {
  const entra = shelves.some(
    (s) => (item.w <= s.W + EPS && item.d <= s.D + EPS) || (item.d <= s.W + EPS && item.w <= s.D + EPS),
  );
  // Se non ci sono ripiani si propone comunque di crearne uno nuovo (standard 42 × 122)
  if (!shelves.length) {
    const std = { W: 42, D: 122 };
    const ok = (item.w <= std.W && item.d <= std.D) || (item.d <= std.W && item.w <= std.D);
    return ok ? 'nessuno_spazio' : 'troppo_grande';
  }
  return entra ? 'nessuno_spazio' : 'troppo_grande';
}

export function failureMessage(f: SuggestFailure): string {
  return f === 'troppo_grande' ? 'Troppo grande per il ripiano' : 'Non c’è spazio libero';
}

/** Limita un valore all'intervallo [min, max]. */
export function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Trascinamento "a muro" (cap. 6.3). `prev` è l'ultima posizione valida (con w, d),
 * `target` la posizione desiderata (verrà arrotondata al cm e limitata ai bordi).
 */
export function wallSlide(
  prev: Rect,
  target: { x: number; y: number },
  others: readonly Rect[],
  shelf: Pick<Shelf, 'W' | 'D'>,
): Rect {
  const { w, d } = prev;
  let x = prev.x;
  let y = prev.y;
  let tx = clamp(Math.round(target.x), 0, Math.max(0, shelf.W - w));
  let ty = clamp(Math.round(target.y), 0, Math.max(0, shelf.D - d));
  // Se il bordo non è a cm intero (es. ripiano 42.5) si resta comunque dentro
  tx = Math.min(tx, shelf.W - w);
  ty = Math.min(ty, shelf.D - d);

  // 1. Asse x, alla y attuale: ostacoli che si sovrappongono in y
  const overlapY = (o: Rect) => y < o.y + o.d - EPS && y + d > o.y + EPS;
  for (const o of others) {
    if (!overlapY(o)) continue;
    if (tx > x && o.x >= x + w - EPS) tx = Math.min(tx, o.x - w);
    if (tx < x && o.x + o.w <= x + EPS) tx = Math.max(tx, o.x + o.w);
  }
  x = tx;

  // 2. Asse y, con la nuova x
  const overlapX = (o: Rect) => x < o.x + o.w - EPS && x + w > o.x + EPS;
  for (const o of others) {
    if (!overlapX(o)) continue;
    if (ty > y && o.y >= y + d - EPS) ty = Math.min(ty, o.y - d);
    if (ty < y && o.y + o.d <= y + EPS) ty = Math.max(ty, o.y + o.d);
  }
  y = ty;

  const r = { x, y, w, d };
  // 3. Se non va bene si resta all'ultima posizione valida
  return fits(shelf, r, others) ? r : { ...prev };
}

/**
 * Rotazione di 90° (cap. 6.4): scambia w e d sul posto se c'è spazio,
 * altrimenti cerca la posizione ruotata migliore sullo stesso ripiano. null se impossibile.
 */
export function rotate(
  item: PlacedItem,
  shelf: Shelf,
  items: readonly PlacedItem[],
): { x: number; y: number; w: number; d: number } | null {
  const others = items.filter((o) => o.id !== item.id && o.shelfId === shelf.id);
  const inPlace = { x: item.x, y: item.y, w: item.d, d: item.w };
  if (fits(shelf, inPlace, others)) return inPlace;
  // punto libero ruotato più vicino alla posizione attuale
  let best: { r: Rect; dist: number } | null = null;
  const w = item.d;
  const d = item.w;
  if (w > shelf.W + EPS || d > shelf.D + EPS) return null;
  const xs = new Set<number>([0, shelf.W - w, item.x]);
  const ys = new Set<number>([0, shelf.D - d, item.y]);
  for (const o of others) {
    xs.add(o.x + o.w);
    xs.add(o.x - w);
    ys.add(o.y + o.d);
    ys.add(o.y - d);
  }
  for (const x of xs)
    for (const y of ys) {
      const r = { x: round1(x), y: round1(y), w, d };
      if (!fits(shelf, r, others)) continue;
      const dist = Math.hypot(r.x - item.x, r.y - item.y);
      if (!best || dist < best.dist) best = { r, dist };
    }
  if (best) return (best as { r: Rect }).r;
  const s = suggest({ id: item.id, w: item.w, d: item.d }, [shelf], items, shelf.id, { onlyRotated: true });
  return s ? { x: s.x, y: s.y, w: s.w, d: s.d } : null;
}

/** Percentuale di superficie occupata del ripiano (0–100). */
export function occupancy(shelf: Pick<Shelf, 'W' | 'D'>, items: readonly Rect[]): number {
  const area = items.reduce((s, r) => s + r.w * r.d, 0);
  return shelf.W * shelf.D > 0 ? Math.min(100, (area / (shelf.W * shelf.D)) * 100) : 0;
}
