import { createContext, useContext } from 'react';
import type { PlacedItem, Rect, Shelf } from '../../lib/geometry';
import type {
  Cantiere,
  Cliente,
  Contenuto,
  Elemento,
  Profilo,
  Quotazione,
  Ripiano,
  Sezione,
  Voce,
} from '../../lib/types';
import type { Permessi } from '../auth/permessi';

export interface AppCtx {
  sezione: Sezione;
  profilo: Profilo;
  permessi: Permessi;
  /** ripiani della sezione aperta, in ordine */
  ripiani: Ripiano[];
  shelves: Shelf[];
  /** tutti gli elementi della sezione aperta, anche ritirati */
  elementi: Elemento[];
  /** elementi a scaffale della sezione, come rettangoli */
  placed: PlacedItem[];
  contenuto: ReadonlyMap<string, Contenuto[]>;
  giacenzeAttive: Elemento[];
  specie: Voce[];
  scelte: Voce[];
  finiture: Voce[];
  clienti: Cliente[];
  cantieri: Cantiere[];
  quotazioni: Quotazione[];
  mostraRipiano: (id: string) => void;
  apriDettaglio: (e: Elemento | string, opts?: { lampeggia?: boolean }) => void;
  lampeggia: (id: string) => void;
  setGhost: (g: (Rect & { shelfId: string }) | null) => void;
  chiudiPannello: () => void;
  creaRipiano: () => Promise<Ripiano | null>;
  /** Sposta (o ruota) un elemento; restituisce true se il database ha accettato */
  sposta: (e: Elemento, r: Rect, ripianoId?: string) => Promise<boolean>;
  aggiorna: () => Promise<void>;
}

export const Contesto = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Contesto);
  if (!c) throw new Error('useApp fuori dal contesto');
  return c;
}
