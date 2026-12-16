// Traduzione in italiano degli errori del database e della rete (cap. 7).

interface ErroreDb {
  code?: string;
  message?: string;
}

// Messaggi scritti in italiano dalle funzioni del database: si mostrano così come sono.
const MESSAGGI_DB =
  /esce dal ripiano|uscirebbero|Serve almeno|pezzi deve|Specie legnosa e scelta|Solo un amministratore|Puoi solo rinominare|già stati caricati/;

export function messaggioErrore(e: unknown): string {
  const err = (e ?? {}) as ErroreDb;
  const code = err.code ?? '';
  const msg = err.message ?? (typeof e === 'string' ? e : '');
  if (MESSAGGI_DB.test(msg)) return msg;
  switch (code) {
    case '23P01':
      return 'Lo spazio è già occupato';
    case '23505':
      return 'Esiste già';
    case '42501':
      return 'Non hai i permessi per questa operazione';
    case '23503':
      return 'È ancora usato altrove: non si può eliminare';
    case '23502':
      return 'Manca un dato obbligatorio';
    case '23514':
      return 'Dati non validi';
    case 'P0002':
      return 'Elemento non trovato: forse un collega l’ha appena cambiato';
    case 'PGRST301':
    case 'PGRST303':
      return 'Sessione scaduta: accedi di nuovo';
  }
  if (/row-level security|permission denied/i.test(msg)) return 'Non hai i permessi per questa operazione';
  if (/Invalid login credentials/i.test(msg)) return 'Email o password errate';
  if (/Email not confirmed/i.test(msg)) return 'Email non ancora confermata';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Connessione assente: riprova tra poco';
  return 'Operazione non riuscita. Riprova.';
}
