import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import type {
  Cantiere,
  Cliente,
  Contenuto,
  Giacenza,
  Modifica,
  Pacchetto,
  Profilo,
  Quotazione,
  Ripiano,
  Voce,
} from '../../lib/types';

const PAGINA = 1000;

/** Legge tutte le righe, a pagine (l'API restituisce al massimo 1000 righe per volta). */
export async function leggiTutto<T>(tabella: string, ordine = 'id'): Promise<T[]> {
  const out: T[] = [];
  for (let da = 0; ; da += PAGINA) {
    const { data, error } = await supabase
      .from(tabella)
      .select('*')
      .order(ordine)
      .range(da, da + PAGINA - 1);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGINA) break;
  }
  return out;
}

const numeri = <T extends object>(r: T, campi: string[]): T => {
  const o = { ...r } as Record<string, unknown>;
  for (const c of campi) if (o[c] !== null && o[c] !== undefined) o[c] = Number(o[c]);
  return o as T;
};
const POS = ['x_cm', 'y_cm', 'larghezza_cm', 'profondita_cm'];

export const chiavi = {
  ripiani: ['ripiani'] as const,
  pacchetti: ['pacchetti'] as const,
  giacenze: ['giacenze'] as const,
  contenuto: ['contenuto'] as const,
  specie: ['specie'] as const,
  scelte: ['scelte'] as const,
  finiture: ['finiture'] as const,
  clienti: ['clienti'] as const,
  cantieri: ['cantieri'] as const,
  quotazioni: ['quotazioni'] as const,
  profili: ['profili'] as const,
  storico: ['storico'] as const,
};

/** Tabelle del database → chiavi della cache da aggiornare (usato dal tempo reale). */
export const invalidaPerTabella: Record<string, readonly (readonly string[])[]> = {
  ripiani: [chiavi.ripiani, chiavi.pacchetti, chiavi.giacenze],
  pacchetti: [chiavi.pacchetti, chiavi.clienti, chiavi.cantieri, chiavi.quotazioni],
  pacchetto_contenuto: [chiavi.contenuto, chiavi.pacchetti],
  giacenze: [chiavi.giacenze],
  articoli_campione: [chiavi.giacenze, chiavi.contenuto],
  specie: [chiavi.specie, chiavi.giacenze, chiavi.contenuto, chiavi.pacchetti],
  scelte: [chiavi.scelte, chiavi.giacenze, chiavi.contenuto, chiavi.pacchetti],
  finiture: [chiavi.finiture, chiavi.giacenze, chiavi.contenuto, chiavi.pacchetti],
  clienti: [chiavi.clienti, chiavi.pacchetti],
  cantieri: [chiavi.cantieri, chiavi.pacchetti],
  quotazioni: [chiavi.quotazioni, chiavi.pacchetti],
};

export function useRipiani() {
  return useQuery({
    queryKey: chiavi.ripiani,
    queryFn: async () =>
      (await leggiTutto<Ripiano>('ripiani', 'numero')).map((r) =>
        numeri(r, ['larghezza_cm', 'profondita_cm']),
      ),
  });
}

export function usePacchetti() {
  return useQuery({
    queryKey: chiavi.pacchetti,
    queryFn: async () => (await leggiTutto<Pacchetto>('v_pacchetti', 'codice')).map((r) => numeri(r, POS)),
  });
}

export function useGiacenze() {
  return useQuery({
    queryKey: chiavi.giacenze,
    queryFn: async () => (await leggiTutto<Giacenza>('v_giacenze', 'codice')).map((r) => numeri(r, POS)),
  });
}

export function useContenuto() {
  return useQuery({
    queryKey: chiavi.contenuto,
    queryFn: () => leggiTutto<Contenuto>('v_contenuto', 'pacchetto_id'),
  });
}

export function useSpecie() {
  return useQuery({ queryKey: chiavi.specie, queryFn: () => leggiTutto<Voce>('specie', 'nome') });
}
export function useScelte() {
  return useQuery({ queryKey: chiavi.scelte, queryFn: () => leggiTutto<Voce>('scelte', 'nome') });
}
export function useFiniture() {
  return useQuery({ queryKey: chiavi.finiture, queryFn: () => leggiTutto<Voce>('finiture', 'nome') });
}
export function useClienti() {
  return useQuery({ queryKey: chiavi.clienti, queryFn: () => leggiTutto<Cliente>('v_clienti', 'nome') });
}
export function useCantieri() {
  return useQuery({ queryKey: chiavi.cantieri, queryFn: () => leggiTutto<Cantiere>('v_cantieri', 'nome') });
}
export function useQuotazioni() {
  return useQuery({
    queryKey: chiavi.quotazioni,
    queryFn: () => leggiTutto<Quotazione>('v_quotazioni', 'numero'),
  });
}

/** Profili visibili: il proprio, oppure tutti per l'admin. */
export function useProfili(abilitato: boolean) {
  return useQuery({
    queryKey: chiavi.profili,
    enabled: abilitato,
    queryFn: () => leggiTutto<Profilo>('profili', 'nome'),
  });
}

export function useStorico(abilitato: boolean) {
  return useQuery({
    queryKey: chiavi.storico,
    enabled: abilitato,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registro_modifiche')
        .select('*')
        .order('quando', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Modifica[];
    },
  });
}

/** Chiama una funzione del database e restituisce il risultato o lancia l'errore. */
export async function rpc<T = unknown>(nome: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) throw error;
  return data as T;
}
