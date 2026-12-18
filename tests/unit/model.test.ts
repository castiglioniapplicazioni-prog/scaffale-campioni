import { describe, expect, it } from 'vitest';
import type { Elemento } from '../../src/lib/types';
import { daOrdinare, doveSta } from '../../src/features/shelves/model';

const pacchetto = (o: Partial<Elemento & { tipo: 'pacchetto' }>) =>
  ({
    tipo: 'pacchetto',
    id: o.codice ?? 'x',
    codice: 'P-0001',
    stato: 'a_scaffale',
    ripiano_id: 'r1',
    ripiano_codice: 'R01',
    x_cm: 12,
    y_cm: 30,
    larghezza_cm: 20,
    profondita_cm: 10,
    ritirato_at: null,
    prelevato_at: null,
    ...o,
  }) as Elemento & { tipo: 'pacchetto' };

const fuori = { ripiano_id: null, ripiano_codice: null, x_cm: null, y_cm: null };

describe('pacchetti da ordinare', () => {
  it('descrive dove sta un pacchetto', () => {
    expect(doveSta(pacchetto({}))).toBe('R01 · 12 cm da sx · 30 cm dal fronte');
    expect(doveSta(pacchetto({ ...fuori, stato: 'da_ordinare' }))).toBe(
      'Da ordinare · non ancora posizionato',
    );
    expect(
      doveSta(pacchetto({ ...fuori, stato: 'da_ordinare', prelevato_at: '2026-12-18T10:00:00Z' })),
    ).toMatch(/^Da ordinare · prelevato il /);
    expect(doveSta(pacchetto({ ...fuori, stato: 'ritirato', ritirato_at: '2026-12-18T10:00:00Z' }))).toMatch(
      /^Ritirato il /,
    );
  });

  it('elenca solo i pacchetti da ordinare, prima i prelevati più recenti', () => {
    const elenco = daOrdinare([
      pacchetto({ codice: 'P-0001' }),
      pacchetto({ ...fuori, codice: 'P-0003', stato: 'da_ordinare' }),
      pacchetto({ ...fuori, codice: 'P-0002', stato: 'da_ordinare', prelevato_at: '2026-12-17T10:00:00Z' }),
      pacchetto({ ...fuori, codice: 'P-0004', stato: 'da_ordinare', prelevato_at: '2026-12-18T10:00:00Z' }),
      pacchetto({ ...fuori, codice: 'P-0005', stato: 'ritirato' }),
    ]);
    expect(elenco.map((e) => e.codice)).toEqual(['P-0004', 'P-0002', 'P-0003']);
  });
});
