import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
export const PW = process.env.TEST_USERS_PASSWORD ?? '';
export const configurato = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY && PW);

export async function accedi(page: Page, ruolo: 'admin' | 'ufficio' | 'magazzino' | 'lettura' = 'admin') {
  await page.goto('/');
  await page.getByLabel('Email').fill(`${ruolo}@prova.test`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato')).toBeVisible();
}

export async function sezione(page: Page, nome: 'Controcampioni' | 'Campioni') {
  await page.getByRole('group', { name: 'Sezione' }).getByRole('button', { name: nome }).click();
  await expect(page.getByTestId('stato')).toContainText(nome);
}

let admin: SupabaseClient | null = null;
/** Client admin per preparare e ripulire i dati dei test. */
export async function dbAdmin(): Promise<SupabaseClient> {
  if (admin) return admin;
  const c = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await c.auth.signInWithPassword({ email: 'admin@prova.test', password: PW });
  if (error) throw error;
  admin = c;
  return c;
}

/** Elimina gli elementi e i ripiani creati dopo un certo istante (pulizia dei test). */
export async function pulisciDopo(istante: string) {
  const c = await dbAdmin();
  await c.from('pacchetti').delete().gte('created_at', istante);
  await c.from('giacenze').delete().gte('created_at', istante);
  await c.from('ripiani').delete().gte('created_at', istante);
  const cl = await c.from('clienti').select('id').gte('created_at', istante);
  for (const x of cl.data ?? []) {
    await c.from('quotazioni').delete().eq('cliente_id', x.id);
    await c.from('cantieri').delete().eq('cliente_id', x.id);
    await c.from('clienti').delete().eq('id', x.id);
  }
}
