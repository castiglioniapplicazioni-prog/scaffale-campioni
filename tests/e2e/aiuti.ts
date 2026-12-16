import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, type Page } from '@playwright/test';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
export const PW = process.env.TEST_USERS_PASSWORD ?? '';
export const configurato = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY && PW);

export async function accedi(page: Page, ruolo: 'admin' | 'ufficio' | 'magazzino' | 'lettura' = 'admin') {
  await page.goto('/');
  await page.getByLabel('Cellulare').fill(`${ruolo}@prova.test`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByTestId('stato')).toBeVisible();
}

export async function sezione(page: Page, nome: 'Controcampioni' | 'Campioni') {
  await page.getByRole('group', { name: 'Sezione' }).getByRole('button', { name: nome, exact: true }).click();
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

const TABELLE = ['pacchetti', 'giacenze', 'ripiani', 'quotazioni', 'cantieri', 'clienti'] as const;
export type Foto = Record<(typeof TABELLE)[number], Set<string>>;

/** Fotografa gli id presenti: alla fine dei test si eliminano solo le righe nuove (mai in base all'orario). */
export async function fotografa(): Promise<Foto> {
  const c = await dbAdmin();
  const foto = {} as Foto;
  for (const t of TABELLE) {
    const { data, error } = await c.from(t).select('id');
    if (error) throw error;
    foto[t] = new Set((data ?? []).map((r) => r.id as string));
  }
  return foto;
}

/** Elimina le righe create dopo la fotografia, nell'ordine giusto per le chiavi esterne. */
export async function pulisci(foto: Foto) {
  const c = await dbAdmin();
  for (const t of TABELLE) {
    const { data } = await c.from(t).select('id');
    const nuovi = (data ?? []).map((r) => r.id as string).filter((id) => !foto[t].has(id));
    if (nuovi.length) await c.from(t).delete().in('id', nuovi);
  }
}

/** Apre una voce del menu di servizio (icona in alto a sinistra). */
export async function menu(page: Page, voce: 'Elenchi' | 'Dati' | 'Utenti') {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: voce }).click();
}
