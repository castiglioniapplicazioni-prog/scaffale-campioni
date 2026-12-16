import { expect, test } from '@playwright/test';
import { accedi, configurato, dbAdmin, fotografa, pulisci, sezione, type Foto } from './aiuti';

test.skip(!configurato, 'Manca .env.local con URL, chiave anon e password degli utenti di prova');

let foto: Foto;
test.beforeAll(async () => {
  foto = await fotografa();
});
test.afterAll(async () => {
  await pulisci(foto);
});

test('due utenti: lo spostamento di un collega arriva senza ricaricare e non tocca il modulo aperto', async ({
  page,
}) => {
  const c = await dbAdmin();
  const r = await c.rpc('crea_ripiano', { p_sezione: 'controcampioni', p_nome: 'Tempo reale' });
  const p = await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: r.data.id,
      x_cm: 0,
      y_cm: 0,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Realtime',
    },
  });
  await accedi(page, 'ufficio');
  await sezione(page, 'Controcampioni');
  await page.getByRole('tab', { name: new RegExp(r.data.codice) }).click();
  const el = page.locator(`[data-codice="${p.data.codice}"]`);
  await el.click();
  // modifica non salvata nel modulo
  const note = page.getByLabel('Note');
  await note.fill('nota non ancora salvata');
  // un collega sposta il pacchetto e cambia le note dal suo computer
  await c.rpc('sposta_elemento', {
    p_tabella: 'pacchetti',
    p_id: p.data.id,
    p_ripiano: r.data.id,
    p_x: 20,
    p_y: 30,
    p_w: 10,
    p_d: 10,
  });
  await c.from('pacchetti').update({ note: 'nota del collega' }).eq('id', p.data.id);
  await expect(el).toHaveAttribute('data-x', '20', { timeout: 15_000 });
  await expect(page.getByText(/20 cm da sx · 30 cm dal fronte/)).toBeVisible();
  await expect(note).toHaveValue('nota non ancora salvata');
});

test('se il database rifiuta lo spostamento, l’elemento torna indietro con un messaggio', async ({
  page,
}) => {
  const c = await dbAdmin();
  const r = await c.rpc('crea_ripiano', { p_sezione: 'controcampioni', p_nome: 'Rifiuto' });
  const a = await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: r.data.id,
      x_cm: 0,
      y_cm: 0,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Rifiuto',
    },
  });
  // un collega occupa il posto subito prima del rilascio: si blocca il tempo reale per simularlo
  await page.routeWebSocket(/realtime/, (ws) => ws.close());
  await accedi(page, 'admin');
  await sezione(page, 'Controcampioni');
  await page.getByRole('tab', { name: new RegExp(r.data.codice) }).click();
  await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: r.data.id,
      x_cm: 20,
      y_cm: 0,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Rifiuto',
    },
  });
  const el = page.locator(`[data-codice="${a.data.codice}"]`);
  const box = (await el.boundingBox())!;
  const shelf = (await page.getByTestId('ripiano').boundingBox())!;
  const px = shelf.height / 122;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(box.x + box.width / 2 + (22 * px * i) / 10, box.y + box.height / 2);
  await page.mouse.up();
  await expect(page.getByText('Lo spazio è già occupato')).toBeVisible();
  await expect(el).toHaveAttribute('data-x', '0');
});
