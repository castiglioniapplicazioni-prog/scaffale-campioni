import { describe, expect, it } from 'vitest';
import { PALETTE, globalIndex, packageColorKey, shelfColors } from '../../src/lib/colors';

describe('colori', () => {
  it('palette di 20 pastelli nell’ordine delle specifiche', () => {
    expect(PALETTE).toHaveLength(20);
    expect(PALETTE[0]).toBe('#ffbcb5');
    expect(PALETTE[19]).toBe('#afbc7d');
  });
  it('indice globale in ordine di primo inserimento', () => {
    const idx = globalIndex([
      { key: 'b', createdAt: '2026-01-02' },
      { key: 'a', createdAt: '2026-01-03' },
      { key: 'b', createdAt: '2026-01-01' },
    ]);
    expect(idx.get('b')).toBe(0);
    expect(idx.get('a')).toBe(1);
  });
  it('sullo stesso ripiano non compaiono mai due colori uguali, fino a 20 chiavi', () => {
    // 40 chiavi globali: k0..k39; i colori base di kN e kN+20 coincidono
    const idx = new Map(Array.from({ length: 40 }, (_, i) => [`k${i}`, i]));
    for (let n = 1; n <= 20; n++) {
      // ripiano con chiavi che collidono (kN e kN+20) mescolate
      const keys = Array.from({ length: n }, (_, i) => (i % 2 ? `k${i + 20}` : `k${i}`));
      const colors = shelfColors(keys, idx);
      expect(new Set(colors.values()).size).toBe(n);
    }
  });
  it('il colore base è palette[indice mod 20] quando è libero', () => {
    const idx = new Map([['x', 23]]);
    expect(shelfColors(['x'], idx).get('x')).toBe(PALETTE[3]);
  });
  it('chiave di colore dei pacchetti: cliente, poi cantiere, poi quotazione', () => {
    expect(packageColorKey({ cliente: ' Rossi ', cantiere: 'Villa' })).toBe('cliente:rossi');
    expect(packageColorKey({ cliente: '', cantiere: 'Villa' })).toBe('cantiere:villa');
    expect(packageColorKey({ quotazione: 'Q-1' })).toBe('quotazione:q-1');
  });
});
