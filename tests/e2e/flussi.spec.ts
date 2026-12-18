import { expect, test } from '@playwright/test';
import { accedi, configurato, dbAdmin, fotografa, menu, pulisci, sezione, type Foto } from './aiuti';

test.skip(!configurato, 'Manca .env.local con URL, chiave anon e password degli utenti di prova');

let foto: Foto;
test.beforeAll(async () => {
  foto = await fotografa();
});
test.afterAll(async () => {
  await pulisci(foto);
});

test('login, nome e ruolo nell’intestazione, uscita', async ({ page }) => {
  await accedi(page, 'ufficio');
  await expect(page.getByText('Ugo Ufficio')).toBeVisible();
  await expect(page.getByText('· Ufficio')).toBeVisible();
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByRole('button', { name: 'Accedi' })).toBeVisible();
});

test('password errata: messaggio in italiano', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Cellulare').fill('admin@prova.test');
  await page.getByLabel('Password').fill('sbagliata-di-sicuro');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('alert')).toHaveText('Cellulare o password errati');
});

test('nuovo ripiano e nuovo pacchetto con suggerimento', async ({ page }) => {
  await accedi(page, 'admin');
  await sezione(page, 'Controcampioni');
  const schede = page.getByRole('tablist', { name: 'Ripiani' }).getByRole('tab');
  await expect(schede.first()).toBeVisible();
  const prima = await schede.count();
  await page.getByRole('button', { name: '+ Ripiano' }).click();
  await expect(schede).toHaveCount(prima + 1);

  await page.getByRole('button', { name: '+ Pacchetto' }).click();
  await page.getByLabel('Larghezza (cm)*').fill('15');
  await page.getByLabel('Profondità (cm)*').fill('10');
  const cliente = page.getByRole('combobox', { name: 'Cliente' });
  await cliente.click();
  await expect(page.getByRole('listbox', { name: 'Cliente' })).toBeVisible();
  await cliente.fill('arredi bel');
  await page.getByRole('option', { name: /Arredi Bellavista/ }).click();
  // il cursore passa al cantiere, che mostra solo quelli del cliente
  await expect(page.getByRole('combobox', { name: 'Cantiere' })).toBeFocused();
  await expect(page.getByText('Di Arredi Bellavista')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('consigliato')).toContainText('Consigliato: R01');
  await expect(page.getByTestId('consigliato')).toContainText('Vicino agli altri pacchetti');
  await expect(page.getByTestId('suggerimento')).toBeVisible();
  await page.getByRole('button', { name: 'Salva nella posizione consigliata' }).click();
  await expect(page.getByRole('heading', { name: /Pacchetto P-\d+/ })).toBeVisible();
  await expect(page.locator('.el.lampeggia')).toHaveCount(1);
});

test('trascinamento a muro: si ferma a contatto e non si sovrappone', async ({ page }) => {
  const c = await dbAdmin();
  const r = await c.rpc('crea_ripiano', { p_sezione: 'controcampioni', p_nome: 'Trascinamento' });
  const rip = r.data.id as string;
  const a = await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: rip,
      x_cm: 0,
      y_cm: 0,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Muro',
    },
  });
  await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: rip,
      x_cm: 25,
      y_cm: 0,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Muro',
    },
  });
  await accedi(page, 'admin');
  await sezione(page, 'Controcampioni');
  await page.getByRole('tab', { name: new RegExp(r.data.codice) }).click();
  const el = page.locator(`[data-codice="${a.data.codice}"]`);
  const box = (await el.boundingBox())!;
  const shelf = (await page.getByTestId('ripiano').boundingBox())!;
  const pxPerCm = shelf.height / 122;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // trascina 30 cm a destra: deve fermarsi a 15 (contatto con l'altro a 25)
  for (let i = 1; i <= 10; i++)
    await page.mouse.move(box.x + box.width / 2 + (30 * pxPerCm * i) / 10, box.y + box.height / 2);
  await page.mouse.up();
  await expect(el).toHaveAttribute('data-x', '15');
  await expect
    .poll(async () => (await c.from('pacchetti').select('x_cm').eq('id', a.data.id).single()).data!.x_cm)
    .toBe(15);
  // un clic breve apre il dettaglio, il trascinamento no
  await expect(page.getByRole('heading', { name: /Pacchetto/ })).toHaveCount(0);
  await el.click();
  await expect(page.getByRole('heading', { name: `Pacchetto ${a.data.codice}` })).toBeVisible();
});

test('ricerca: attenua, mostra risultati e fa lampeggiare', async ({ page }) => {
  await accedi(page, 'lettura');
  await sezione(page, 'Controcampioni');
  await page.getByLabel('Cerca').fill('tarassaco');
  const risultati = page.getByTestId('risultati').getByRole('listitem');
  await expect(risultati).toHaveCount(2);
  await expect(page.locator('.el.attenuato').first()).toBeVisible();
  await expect(page.locator('.pill.trovato').first()).toBeVisible();
  await page.getByLabel('Cerca').press('Enter');
  await expect(page.getByRole('heading', { name: /Pacchetto P-/ })).toBeVisible();
  await expect(page.locator('.el.lampeggia')).toHaveCount(1);
  // anche i campioni contenuti
  await page.getByLabel('Cerca').fill('sbiancato');
  await expect(risultati).toHaveCount(1);
});

test('campioni presi dal magazzino: la giacenza non cambia', async ({ page }) => {
  const c = await dbAdmin();
  const prima = (await c.from('giacenze').select('id, pezzi').order('codice')).data!;
  await accedi(page, 'ufficio');
  await sezione(page, 'Controcampioni');
  await page.getByRole('button', { name: '+ Pacchetto' }).click();
  await page.getByLabel('Larghezza (cm)*').fill('10');
  await page.getByLabel('Profondità (cm)*').fill('10');
  await page.getByRole('combobox', { name: 'Cliente' }).fill('Cliente E2E Magazzino');
  await page.getByRole('button', { name: 'Prendi dal magazzino campioni' }).click();
  const box = page.getByTestId('prendi-magazzino');
  await box.getByLabel(/Cerca nel magazzino/).fill('teak');
  await box.getByRole('button', { name: /TEAK/ }).click();
  await box.getByRole('button', { name: /TEAK/ }).click();
  await expect(page.getByTestId('scheda-campione')).toHaveCount(1);
  await expect(page.getByTestId('scheda-campione').getByLabel('Quantità')).toHaveValue('2');
  await page.getByRole('button', { name: 'Salva nella posizione consigliata' }).click();
  await expect(page.getByTestId('campione-lettura')).toContainText('TEAK');
  await expect(page.getByTestId('campione-lettura')).toContainText('2 pz');
  const dopo = (await c.from('giacenze').select('id, pezzi').order('codice')).data!;
  expect(dopo).toEqual(prima);
});

test('avviso doppione e "Aggiungi i pezzi qui"', async ({ page }) => {
  const c = await dbAdmin();
  const g = (await c.from('v_giacenze').select('id, codice, pezzi').eq('specie', 'OLMO (ULMUS)').single())
    .data!;
  await accedi(page, 'magazzino');
  await sezione(page, 'Campioni');
  await page.getByRole('button', { name: '+ Campioni' }).click();
  await page.getByLabel('Specie legnosa*').selectOption({ label: 'OLMO (ULMUS)' });
  await page.getByLabel('Scelta*').selectOption({ label: 'Rustica' });
  await page.getByLabel('Finitura 1').selectOption({ label: 'Piallato a mano' });
  await page.getByLabel('Finitura 2').selectOption({ label: 'Cera' });
  await page.getByLabel('N. di pezzi*').fill('4');
  const avviso = page.getByTestId('avviso-doppione');
  await expect(avviso).toContainText('Questo campione è già in magazzino');
  await expect(avviso).toContainText(`${g.pezzi} pz · ${g.codice}`);
  await avviso.getByRole('button', { name: 'Mostra' }).click();
  await expect(page.locator(`[data-codice="${g.codice}"].lampeggia`)).toBeVisible();
  await avviso.getByRole('button', { name: 'Aggiungi i pezzi qui' }).click();
  await expect(page.getByRole('heading', { name: 'Nuovi campioni' })).toHaveCount(0);
  await expect
    .poll(async () => (await c.from('giacenze').select('pezzi').eq('id', g.id).single()).data!.pezzi)
    .toBe(g.pezzi + 4);
  await c.from('giacenze').update({ pezzi: g.pezzi }).eq('id', g.id);
});

test('ritiro e ripristino di un pacchetto', async ({ page }) => {
  const c = await dbAdmin();
  const rip = (await c.from('ripiani').select('id').eq('codice', 'R03').single()).data!.id;
  const p = await c.rpc('salva_pacchetto', {
    p_id: null,
    p: {
      ripiano_id: rip,
      x_cm: 0,
      y_cm: 100,
      larghezza_cm: 10,
      profondita_cm: 10,
      cliente: 'Cliente E2E Ritiro',
    },
  });
  await accedi(page, 'ufficio');
  await sezione(page, 'Controcampioni');
  await page.getByLabel('Cerca').fill('e2e ritiro');
  // si preme Invio solo quando il risultato è arrivato (con rete lenta i dati arrivano dopo)
  await expect(page.getByTestId('risultati').locator('li')).toHaveCount(1);
  await page.getByLabel('Cerca').press('Enter');
  await page.getByRole('button', { name: 'Ritira (consegnato)' }).click();
  await expect(page.getByText(/Ritirato il/)).toBeVisible();
  await expect(page.locator(`[data-codice="${p.data.codice}"]`)).toHaveCount(0);
  // si trova ancora con la ricerca
  await page.getByLabel('Cerca').fill('');
  await page.getByLabel('Cerca').fill('e2e ritiro');
  await expect(page.getByTestId('risultati')).toContainText('Ritirato il');
  await page.getByTestId('risultati').getByRole('button').first().click();
  await page.getByRole('button', { name: 'Rimetti sullo scaffale' }).click();
  await expect(page.locator(`[data-codice="${p.data.codice}"]`)).toHaveCount(1);
});

test('pacchetto salvato senza posizione, prelevato e rimesso a posto', async ({ page }) => {
  await accedi(page, 'ufficio');
  await sezione(page, 'Controcampioni');
  await page.getByRole('button', { name: '+ Pacchetto' }).click();
  await page.getByLabel('Larghezza (cm)*').fill('10');
  await page.getByLabel('Profondità (cm)*').fill('10');
  await page.getByRole('combobox', { name: 'Cliente' }).fill('Cliente E2E Da ordinare');
  await page.getByRole('button', { name: 'Salva senza posizionare (da ordinare)' }).click();
  await expect(page.getByText('Da ordinare · non ancora posizionato')).toBeVisible();
  await page.getByRole('button', { name: /^Da ordinare \(/ }).click();
  await expect(page.getByTestId('da-ordinare')).toContainText('Cliente E2E Da ordinare');
  await page
    .getByTestId('da-ordinare')
    .getByRole('button', { name: /Cliente E2E Da ordinare/ })
    .click();
  await page.getByRole('button', { name: 'Metti sullo scaffale' }).click();
  await expect(page.getByRole('button', { name: 'Preleva (da ordinare)' })).toBeVisible();
  await page.getByRole('button', { name: 'Preleva (da ordinare)' }).click();
  await expect(page.getByText(/Da ordinare · prelevato il/)).toBeVisible();
  await page.getByRole('button', { name: /^Da ordinare \(/ }).click();
  await expect(page.getByTestId('da-ordinare')).toContainText('prelevato il');
});

test('il ruolo lettura non vede i pulsanti di modifica', async ({ page }) => {
  await accedi(page, 'lettura');
  await expect(page.getByRole('button', { name: '+ Pacchetto' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Ripiano' })).toHaveCount(0);
  await page.locator('.el').first().click();
  await expect(page.getByRole('button', { name: 'Salva modifiche' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ruota 90°' })).toHaveCount(0);
});

test('elenchi: nomi doppi rifiutati', async ({ page }) => {
  await accedi(page, 'magazzino');
  await menu(page, 'Elenchi');
  const scelta = page.getByRole('region', { name: 'Scelta' });
  await scelta.getByRole('textbox').fill('natura');
  await scelta.getByRole('textbox').press('Enter');
  await expect(scelta.getByRole('alert')).toContainText('esiste già');
});

test('export CSV con BOM e punto e virgola', async ({ page }) => {
  await accedi(page, 'admin');
  await sezione(page, 'Controcampioni');
  await menu(page, 'Dati');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Esporta Excel (CSV)' }).click(),
  ]);
  const path = await download.path();
  const { readFileSync } = await import('node:fs');
  const testo = readFileSync(path!, 'utf8');
  expect(testo.charCodeAt(0)).toBe(0xfeff);
  expect(testo).toContain('Codice;Stato;Ripiano');
  expect(testo).toMatch(
    /1× NOCE AMERICANO \(JUGLANS NIGRA\) · Natura \| 3× ROVERE EUROPEO \(QUERCUS\) · Natura · Spazzolato · Olio/,
  );
  const elenco = page.getByTestId('elenco');
  await expect(elenco).toContainText('Arredi Bellavista');
  await expect(elenco).toContainText('Controcampione');
  await expect(elenco).toContainText('Campione');
  await page.getByLabel('Filtra l’elenco').fill('teak');
  const righe = elenco.locator('li');
  await expect(righe.first()).toContainText('TEAK');
  for (const t of await righe.allInnerTexts()) expect(t).toContain('TEAK');
});
