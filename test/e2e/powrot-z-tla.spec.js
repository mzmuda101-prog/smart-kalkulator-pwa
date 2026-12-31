// Powrót z tła — Chromium (Android, komputer). Lista zagrożeń i testów: powrot-z-tla.helpers.js.
const { test, expect } = require('playwright/test');
const { defineReturnTests, go, seed, session, copies, ls, setHidden, workers } = require('./powrot-z-tla.helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy: ekrany ustawia sam test'); });
defineReturnTests(test);

test('manifest: ikona otwiera już działające okno', async ({ request }) => {
  expect((await (await request.get('manifest.json')).json()).launch_handler).toEqual({ client_mode: 'focus-existing' });
});

test('stan: padająca karta: dwa prawdziwe zderzenia przy starcie, trzeci start czysty', async ({ context }) => {
  const zapis = session({ expr: '125+37' });
  const first = await context.newPage();
  await seed(first, { matm0_session: zapis });
  await first.close();
  for (let i = 1; i <= 2; i++) { // karta ginie bez pagehide, jak po ubiciu przez system
    const page = await context.newPage();
    await page.goto('index.html', { waitUntil: 'load' });
    await expect(page.locator('#calcExpr')).toHaveValue('125+37');
    expect(await ls(page, 'matm0_session_try')).toBe(String(i));
    const crashed = page.waitForEvent('crash');
    (await context.newCDPSession(page)).send('Page.crash').catch(() => {});
    await crashed;
    await page.close();
  }
  const page = await context.newPage();
  await go(page);
  await expect(page.locator('#calcExpr')).toHaveValue('');
  expect(await copies(page)).toEqual([zapis]);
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
