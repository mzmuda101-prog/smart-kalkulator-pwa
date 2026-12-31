// Powrót z tła — Chromium (Android, komputer). Lista zagrożeń i testów: powrot-z-tla.helpers.js.
const { test, expect } = require('playwright/test');
const { defineReturnTests, go, setHidden, workers } = require('./powrot-z-tla.helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy: ekrany ustawia sam test'); });
defineReturnTests(test);

test('manifest: ikona otwiera już działające okno', async ({ request }) => {
  expect((await (await request.get('manifest.json')).json()).launch_handler).toEqual({ client_mode: 'focus-existing' });
});

test('OCR: prawdziwy model czyta tak samo po powrocie z tła, bez ponownej zgody', async ({ page }) => {
  test.setTimeout(180_000);
  await go(page);
  const read = () => page.evaluate(async () => {
    const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
    return MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }).then((r) => r.expr, (e) => 'błąd: ' + e.message);
  });
  const first = read();
  await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
  const expr = await first;
  expect(expr).not.toContain('błąd');
  await setHidden(page, true);
  expect(await workers(page)).toBe(0);
  await setHidden(page, false);
  expect(await read()).toBe(expr);
  expect(await workers(page)).toBe(1);
});
