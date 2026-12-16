import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import type { Profilo } from '../../lib/types';

export function useSessione() {
  const [sessione, setSessione] = useState<Session | null>(null);
  const [pronto, setPronto] = useState(false);
  const [letto, setLetto] = useState<{ uid: string; profilo: Profilo | null } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessione(data.session);
      setPronto(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessione(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = sessione?.user.id;
  useEffect(() => {
    if (!uid) return;
    let attivo = true;
    supabase
      .from('profili')
      .select('*')
      .eq('id', uid)
      .maybeSingle()
      .then(({ data }) => {
        if (attivo) setLetto({ uid, profilo: (data as Profilo) ?? null });
      });
    return () => {
      attivo = false;
    };
  }, [uid]);

  const profilo = uid && letto?.uid === uid ? letto.profilo : null;
  const caricamentoProfilo = !!uid && letto?.uid !== uid;
  return { sessione, profilo, pronto: pronto && !caricamentoProfilo };
}
