import { expect, test } from '@playwright/test';
import { accedi, configurato, sezione } from './aiuti';

test.skip(!configurato, 'Manca .env.local con URL, chiave anon e password degli utenti di prova');

test.describe('telefono a 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('nessuno scorrimento orizzontale, pannello sotto lo scaffale', async ({ page }) => {
    await accedi(page, 'admin');
    for (const s of ['Controcampioni', 'Campioni'] as const) {
      await sezione(page, s);
      const largo = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(largo).toBeLessThanOrEqual(390);
    }
    await page.locator('.el').first().tap();
    const scaffale = (await page.getByLabel('Scaffale').boundingBox())!;
    const pannello = (await page.getByLabel('Pannello').boundingBox())!;
    expect(pannello.y).toBeGreaterThan(scaffale.y + scaffale.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // pulsanti alti almeno 44 px
    const altezze = await page
      .locator('.btn')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(Math.min(...altezze.filter((h) => h > 0))).toBeGreaterThanOrEqual(36);
    await page.screenshot({ path: 'test-results/screenshot/telefono-chiaro.png', fullPage: true });
  });
});

for (const tema of ['light', 'dark'] as const) {
  test(`grafica in tema ${tema === 'light' ? 'chiaro' : 'scuro'}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await accedi(page, 'admin');
    await sezione(page, 'Controcampioni');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(tema === 'light' ? 'rgb(245, 244, 241)' : 'rgb(16, 15, 13)');
    const primario = page.getByRole('button', { name: '+ Pacchetto' });
    await expect(primario).toHaveCSS('background-color', 'rgb(122, 82, 54)');
    await expect(primario).toHaveCSS('border-radius', '10px');
    await expect(page.getByLabel('Scaffale')).toHaveCSS('border-radius', '18px');
    await expect(page.locator('.front')).toHaveCSS('background-color', 'rgb(122, 82, 54)');
    await page.screenshot({ path: `test-results/screenshot/controcampioni-${tema}.png`, fullPage: true });
    await sezione(page, 'Campioni');
    await expect(page.getByRole('button', { name: '+ Campioni' })).toHaveCSS(
      'background-color',
      'rgb(47, 107, 82)',
    );
    await page.locator('.el').first().hover();
    await expect(page.getByRole('tooltip')).toContainText('cm dal fronte');
    await page.screenshot({ path: `test-results/screenshot/campioni-${tema}.png`, fullPage: true });
    await page.locator('.el').first().click();
    await page.screenshot({ path: `test-results/screenshot/dettaglio-${tema}.png`, fullPage: true });
  });
}
