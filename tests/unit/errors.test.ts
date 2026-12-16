import { describe, expect, it } from 'vitest';
import { messaggioErrore } from '../../src/lib/errors';

describe('messaggi di errore in italiano', () => {
  it('traduce i codici Postgres', () => {
    expect(
      messaggioErrore({ code: '23P01', message: 'conflicting key value violates exclusion constraint' }),
    ).toBe('Lo spazio è già occupato');
    expect(messaggioErrore({ code: '23505', message: 'duplicate key' })).toBe('Esiste già');
    expect(messaggioErrore({ code: '42501', message: 'Permesso negato' })).toBe(
      'Non hai i permessi per questa operazione',
    );
    expect(messaggioErrore({ code: '', message: 'new row violates row-level security policy' })).toBe(
      'Non hai i permessi per questa operazione',
    );
  });
  it('mostra i messaggi italiani del database', () => {
    expect(messaggioErrore({ code: '23514', message: "L'elemento esce dal ripiano R01" })).toBe(
      "L'elemento esce dal ripiano R01",
    );
  });
  it('messaggio generico per il resto', () => {
    expect(messaggioErrore(new Error('boom'))).toBe('Operazione non riuscita. Riprova.');
  });
});
