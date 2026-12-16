import { expect, test } from '@playwright/test';
import { eseguiSql } from '../../scripts/sql-remoto';
import { accedi, configurato, menu } from './aiuti';

test.skip(!configurato, 'Manca .env.local con URL, chiave anon e password degli utenti di prova');

// numero inventato (prefisso 399 non assegnato), diverso a ogni esecuzione
const tel = `399${Date.now().toString().slice(-7)}`;
const pw = `Prova-${Math.random().toString(36).slice(2, 12)}`;

test.afterAll(() => {
  // si elimina solo l'utente creato da questo test (il profilo segue per cascata)
  eseguiSql(`delete from auth.users where email = '${tel}@utenti.invalid';`);
});

test('l’admin crea un utente dal menu Utenti e il nuovo utente entra con il cellulare', async ({
  page,
  browser,
}) => {
  await accedi(page, 'admin');
  await menu(page, 'Utenti');
  await page.getByLabel('Cellulare*').fill(`+39 ${tel.slice(0, 3)} ${tel.slice(3)}`);
  await page.getByLabel('Nome*').fill('Utente E2E');
  await page.getByLabel('Ruolo*').selectOption('magazzino');
  await page.getByLabel(/Password iniziale/).fill(pw);
  await page.getByRole('button', { name: 'Crea utente' }).click();
  await expect(page.getByText('Utente creato: Utente E2E')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel('Ruolo di Utente E2E')).toHaveValue('magazzino');

  // stesso cellulare: rifiutato
  await page.getByLabel('Cellulare*').fill(tel);
  await page.getByLabel('Nome*').fill('Doppione');
  await page.getByLabel(/Password iniziale/).fill(pw);
  await page.getByRole('button', { name: 'Crea utente' }).click();
  await expect(page.getByText('Esiste già un utente con questo cellulare')).toBeVisible({ timeout: 20_000 });

  // il nuovo utente entra con cellulare e password
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.goto('/');
  await p2.getByLabel('Cellulare').fill(tel);
  await p2.getByLabel('Password').fill(pw);
  await p2.getByRole('button', { name: 'Accedi' }).click();
  await expect(p2.getByText('Utente E2E')).toBeVisible();
  await expect(p2.locator('.user')).toContainText('Magazzino');
  await p2.getByRole('button', { name: 'Menu' }).click();
  await expect(p2.getByRole('menuitem', { name: 'Dati' })).toBeVisible();
  await expect(p2.getByRole('menuitem', { name: 'Utenti' })).toHaveCount(0);
  await ctx.close();
});

test('chi non è admin non può creare utenti nemmeno chiamando direttamente la funzione', async ({ page }) => {
  await accedi(page, 'ufficio');
  const esito = await page.evaluate(() => {
    const chiave = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!;
    return JSON.parse(localStorage.getItem(chiave)!).access_token as string;
  });
  const url = process.env.VITE_SUPABASE_URL!;
  const res = await fetch(`${url}/functions/v1/gestione-utenti`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${esito}`,
      apikey: process.env.VITE_SUPABASE_ANON_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      azione: 'crea',
      telefono: '3990000000',
      nome: 'Intruso',
      ruolo: 'admin',
      password: 'abcdefghijk',
    }),
  });
  expect(res.status).toBe(403);
});
