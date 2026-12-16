import { describe, expect, it } from 'vitest';
import {
  fits,
  occupancy,
  overlap,
  rotate,
  suggest,
  suggestFailure,
  wallSlide,
  type PlacedItem,
  type Rect,
  type Shelf,
} from '../../src/lib/geometry';

const S1: Shelf = { id: 's1', W: 42, D: 122 };
const S2: Shelf = { id: 's2', W: 42, D: 122 };

function item(
  id: string,
  shelfId: string,
  x: number,
  y: number,
  w: number,
  d: number,
  cliente?: string,
): PlacedItem {
  return { id, shelfId, x, y, w, d, related: { cliente: cliente ?? null, cantiere: null } };
}

describe('overlap e fits', () => {
  it('due elementi che si toccano non si sovrappongono', () => {
    const a = { x: 0, y: 0, w: 20, d: 15 };
    expect(overlap(a, { x: 20, y: 0, w: 10, d: 10 })).toBe(false);
    expect(overlap(a, { x: 0, y: 15, w: 10, d: 10 })).toBe(false);
    expect(overlap(a, { x: 20, y: 15, w: 5, d: 5 })).toBe(false);
  });
  it('rileva la sovrapposizione anche di 1 mm', () => {
    expect(overlap({ x: 0, y: 0, w: 20, d: 15 }, { x: 19.9, y: 0, w: 10, d: 10 })).toBe(true);
  });
  it('fits rispetta i bordi del ripiano', () => {
    expect(fits(S1, { x: 22, y: 0, w: 20, d: 10 }, [])).toBe(true);
    expect(fits(S1, { x: 23, y: 0, w: 20, d: 10 }, [])).toBe(false);
    expect(fits(S1, { x: 0, y: 113, w: 10, d: 10 }, [])).toBe(false);
    expect(fits(S1, { x: -1, y: 0, w: 10, d: 10 }, [])).toBe(false);
  });
});

describe('suggest', () => {
  it('su ripiani vuoti riempie dal fronte, da sinistra, dal primo ripiano', () => {
    const s = suggest({ w: 20, d: 15 }, [S1, S2], []);
    expect(s).toMatchObject({ shelf: S1, x: 0, y: 0, w: 20, d: 15, ruotato: false, vicino: false });
  });
  it('senza correlati riempie prima la riga del fronte', () => {
    const items = [item('a', 's1', 0, 0, 20, 15, 'Altri')];
    const s = suggest({ w: 20, d: 15, related: { cliente: 'Nuovo' } }, [S1, S2], items)!;
    expect(s).toMatchObject({ x: 20, y: 0, vicino: false });
  });
  it('mette un pacchetto dello stesso cliente accanto agli altri, anche su un altro ripiano', () => {
    const items = [item('a', 's1', 0, 0, 20, 15, 'Altro'), item('b', 's2', 0, 60, 20, 15, 'Rossi')];
    const s = suggest({ w: 20, d: 15, related: { cliente: 'rossi ' } }, [S1, S2], items)!;
    expect(s.shelf.id).toBe('s2');
    expect(s.vicino).toBe(true);
    // a contatto con il pacchetto di Rossi
    const dist = Math.hypot(s.x + 10 - 10, s.y + 7.5 - 67.5);
    expect(dist).toBeLessThanOrEqual(20);
  });
  it('lo stesso cantiere conta come correlato', () => {
    const items: PlacedItem[] = [
      { id: 'a', shelfId: 's2', x: 0, y: 100, w: 10, d: 10, related: { cliente: null, cantiere: 'Villa' } },
    ];
    const s = suggest({ w: 10, d: 10, related: { cliente: 'X', cantiere: 'VILLA' } }, [S1, S2], items)!;
    expect(s.shelf.id).toBe('s2');
    expect(s.vicino).toBe(true);
  });
  it('lo ruota quando serve', () => {
    const s = suggest({ w: 100, d: 30 }, [S1], [])!;
    expect(s).toMatchObject({ w: 30, d: 100, ruotato: true });
  });
  it('restituisce null se non c’è spazio', () => {
    const full = [item('a', 's1', 0, 0, 42, 122)];
    expect(suggest({ w: 10, d: 10 }, [S1], full)).toBeNull();
    expect(suggestFailure({ w: 10, d: 10 }, [S1])).toBe('nessuno_spazio');
  });
  it('troppo grande per qualsiasi ripiano', () => {
    expect(suggest({ w: 50, d: 130 }, [S1], [])).toBeNull();
    expect(suggestFailure({ w: 50, d: 130 }, [S1])).toBe('troppo_grande');
  });
  it('rispetta onlyShelf', () => {
    const s = suggest({ w: 10, d: 10 }, [S1, S2], [], 's2')!;
    expect(s.shelf.id).toBe('s2');
  });
  it('campioni: accanto allo stesso articolo, altrimenti alla stessa specie', () => {
    const items: PlacedItem[] = [
      { id: 'a', shelfId: 's1', x: 0, y: 0, w: 10, d: 10, related: { articolo: 'A1', specie: 'rovere' } },
      { id: 'b', shelfId: 's2', x: 0, y: 50, w: 10, d: 10, related: { articolo: 'A2', specie: 'noce' } },
    ];
    const sameArt = suggest({ w: 10, d: 10, related: { articolo: 'A2', specie: 'noce' } }, [S1, S2], items)!;
    expect(sameArt.shelf.id).toBe('s2');
    const sameSp = suggest({ w: 10, d: 10, related: { articolo: 'A3', specie: 'noce' } }, [S1, S2], items)!;
    expect(sameSp.shelf.id).toBe('s2');
    expect(sameSp.vicino).toBe(true);
  });
  it('il risultato non si sovrappone mai agli elementi esistenti', () => {
    const items = [
      item('a', 's1', 5, 5, 20, 20),
      item('b', 's1', 25, 0, 17, 40),
      item('c', 's1', 0, 30, 30, 30),
    ];
    for (let w = 5; w <= 40; w += 7) {
      for (let d = 5; d <= 60; d += 11) {
        const s = suggest({ w, d }, [S1], items);
        if (s) expect(fits(S1, s, items)).toBe(true);
      }
    }
  });
});

describe('wallSlide', () => {
  const ostacolo: Rect = { x: 20, y: 0, w: 10, d: 20 };
  const el: Rect = { x: 0, y: 0, w: 10, d: 10 };

  it('si ferma a contatto con un ostacolo', () => {
    const r = wallSlide(el, { x: 25, y: 0 }, [ostacolo], S1);
    expect(r).toEqual({ x: 10, y: 0, w: 10, d: 10 });
  });
  it('scorre lungo il lato dell’ostacolo', () => {
    // tira a destra e in avanti: x si ferma a 10, y prosegue
    const r = wallSlide(el, { x: 25, y: 15 }, [ostacolo], S1);
    expect(r).toEqual({ x: 10, y: 15, w: 10, d: 10 });
  });
  it('non attraversa mai un ostacolo', () => {
    const others: Rect[] = [ostacolo, { x: 0, y: 40, w: 42, d: 5 }];
    let cur: Rect = { ...el };
    for (let i = 0; i < 500; i++) {
      const target = { x: (Math.sin(i) * 0.5 + 0.5) * 42, y: (Math.cos(i * 1.3) * 0.5 + 0.5) * 122 };
      cur = wallSlide(cur, target, others, S1);
      expect(fits(S1, cur, others)).toBe(true);
      // resta sempre sotto la barriera a y=40 partendo da sotto
      expect(cur.y + cur.d).toBeLessThanOrEqual(40);
    }
  });
  it('arrotonda al cm e resta dentro il ripiano', () => {
    const r = wallSlide(el, { x: 100.4, y: -5 }, [], S1);
    expect(r).toEqual({ x: 32, y: 0, w: 10, d: 10 });
    const r2 = wallSlide(el, { x: 3.6, y: 7.2 }, [], S1);
    expect(r2).toEqual({ x: 4, y: 7, w: 10, d: 10 });
  });
  it('se la destinazione non è valida resta all’ultima posizione valida', () => {
    const prev = { x: 0, y: 30, w: 10, d: 10 };
    // ostacolo che copre tutta la riga sotto: tirando giù ci si ferma a contatto
    const r = wallSlide(prev, { x: 0, y: 0 }, [{ x: 0, y: 10, w: 42, d: 5 }], S1);
    expect(r.y).toBe(15);
  });
});

describe('rotate e occupancy', () => {
  it('ruota sul posto se c’è spazio', () => {
    const it1 = item('a', 's1', 0, 0, 20, 10);
    expect(rotate(it1, S1, [it1])).toEqual({ x: 0, y: 0, w: 10, d: 20 });
  });
  it('se ruotato non entra, lo sposta nel punto libero più vicino', () => {
    const it1 = item('a', 's1', 0, 0, 20, 10);
    const blocco = item('b', 's1', 0, 10, 42, 10);
    const r = rotate(it1, S1, [it1, blocco])!;
    expect(r.w).toBe(10);
    expect(r.d).toBe(20);
    expect(fits(S1, r, [blocco])).toBe(true);
  });
  it('null se non entra in nessun modo', () => {
    const it1 = item('a', 's1', 0, 0, 42, 10);
    const pieno = item('b', 's1', 0, 10, 42, 112);
    expect(rotate(it1, S1, [it1, pieno])).toBeNull();
  });
  it('percentuale di occupazione', () => {
    expect(occupancy(S1, [{ x: 0, y: 0, w: 21, d: 122 }])).toBeCloseTo(50);
  });
});
