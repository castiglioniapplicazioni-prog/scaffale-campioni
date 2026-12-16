import type { Ruolo } from '../../lib/types';

/** Cosa può fare ogni ruolo nell'interfaccia. Le stesse regole sono imposte dal database (RLS). */
export function permessi(ruolo: Ruolo | null | undefined) {
  const r = ruolo ?? 'lettura';
  return {
    ruolo: r,
    scriviPacchetti: r === 'admin' || r === 'ufficio',
    spostaPacchetti: r === 'admin' || r === 'ufficio' || r === 'magazzino',
    scriviGiacenze: r === 'admin' || r === 'magazzino',
    creaRipiani: r === 'admin' || r === 'ufficio' || r === 'magazzino',
    elimina: r === 'admin',
    aggiungiVoci: r === 'admin' || r === 'ufficio' || r === 'magazzino',
    disattivaVoci: r === 'admin',
    storico: r === 'admin' || r === 'ufficio',
    utenti: r === 'admin',
  };
}
export type Permessi = ReturnType<typeof permessi>;

export const NOMI_RUOLO: Record<Ruolo, string> = {
  admin: 'Amministratore',
  ufficio: 'Ufficio',
  magazzino: 'Magazzino',
  lettura: 'Sola lettura',
};
