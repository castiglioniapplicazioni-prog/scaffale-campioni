import { describe, expect, it } from 'vitest';
import { campioniTesto, csv, finiture, misureMm, posizione, righeCampione } from '../../src/lib/format';

describe('formattazione campioni', () => {
  it('le finiture non lasciano buchi', () => {
    expect(finiture({ finitura1: 'Spazzolato', finitura2: '', finitura3: 'Olio', finitura4: null })).toBe(
      'Spazzolato, Olio',
    );
    expect(finiture({ finitura2: 'Olio', finitura4: 'Bisellato' })).toBe('Olio, Bisellato');
  });
  it('la riga Finitura non compare se non ce ne sono', () => {
    const righe = righeCampione({ specie: 'ROVERE', scelta: 'Natura', finitura1: ' ' });
    expect(righe.map((r) => r.etichetta)).toEqual(['Specie legnosa', 'Scelta']);
  });
  it('testo dei campioni per il CSV', () => {
    expect(
      campioniTesto([
        { quantita: 3, specie: 'Rovere', scelta: 'Natura', finitura1: 'Spazzolato' },
        { quantita: 1, specie: 'Noce', scelta: 'Natura', finitura2: '' },
      ]),
    ).toBe('3× Rovere · Natura · Spazzolato | 1× Noce · Natura');
  });
  it('misure dei campioni in mm', () => {
    expect(misureMm(20, 15.5)).toBe('200 × 155 mm');
    expect(misureMm(120, 0.3)).toBe('1200 × 3 mm');
  });

  it('posizione leggibile', () => {
    expect(posizione('R01', 12, 30.5)).toBe('R01 · 12 cm da sx · 30,5 cm dal fronte');
  });
  it('CSV con BOM, punto e virgola e virgolette', () => {
    const t = csv(['A', 'B'], [['x;y', 'di "lui"']]);
    expect(t.startsWith('﻿')).toBe(true);
    expect(t).toBe('﻿A;B\r\n"x;y";"di ""lui"""\r\n');
  });
});

import { cellulare, cellulareLeggibile, emailDaCellulare } from '../../src/lib/format';

describe('cellulare', () => {
  it('normalizza il numero', () => {
    expect(cellulare('+39 392 088 6055')).toBe('3920886055');
    expect(cellulare('0039-392-0886055')).toBe('3920886055');
    expect(cellulare('392 088 6055')).toBe('3920886055');
  });
  it('email tecnica', () => {
    expect(emailDaCellulare('392 0886055')).toBe('3920886055@utenti.invalid');
    expect(emailDaCellulare('admin@prova.test')).toBe('admin@prova.test');
  });
  it('formato leggibile', () => {
    expect(cellulareLeggibile('3920886055')).toBe('392 088 6055');
  });
});
