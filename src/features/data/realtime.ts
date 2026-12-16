import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { invalidaPerTabella } from './api';

/**
 * Tempo reale (cap. 7): a ogni modifica di un collega si aggiorna la cache di TanStack Query.
 * Durante un trascinamento gli aggiornamenti si accodano e si applicano al rilascio.
 * I moduli aperti non vengono toccati: tengono il proprio stato locale.
 */
export function useTempoReale(attivo: boolean) {
  const qc = useQueryClient();
  const inTrascinamento = useRef(false);
  const inAttesa = useRef(new Set<string>());

  const applica = useCallback(
    (tabella: string) => {
      for (const k of invalidaPerTabella[tabella] ?? []) qc.invalidateQueries({ queryKey: k });
    },
    [qc],
  );

  useEffect(() => {
    if (!attivo) return;
    const canale = supabase
      .channel(`scaffale-db-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        if (inTrascinamento.current) inAttesa.current.add(payload.table);
        else applica(payload.table);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(canale);
    };
  }, [attivo, applica]);

  const setTrascinamento = useCallback(
    (v: boolean) => {
      inTrascinamento.current = v;
      if (!v) {
        const tabelle = [...inAttesa.current];
        inAttesa.current.clear();
        tabelle.forEach(applica);
      }
    },
    [applica],
  );

  return { setTrascinamento };
}
