import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configurato = Boolean(url && key);

// Solo la chiave pubblica (anon): la service_role non deve mai arrivare nel frontend.
export const supabase = createClient(url || 'http://localhost', key || 'manca-la-chiave', {
  auth: { persistSession: true, autoRefreshToken: true },
});
