// ============================================================
//  Szuflady zamykane przeciągnięciem w dół (audyt 2026-11-29, D01).
//  Długie przeciągnięcie za nagłówek zamyka, krótkie wraca, przycisk w nagłówku działa jak dawniej.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function drag(page, sel, dy, steps = 8) {
  const box = await page.locator(sel).boundingBox();
  const x = box.x + box.width / 3, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(x, y + (dy * i) / steps);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

test('historia: krótkie przeciągnięcie wraca, długie zamyka', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  if (await page.evaluate(() => innerWidth >= 1024)) test.skip(); // szeroki ekran: historia to stały panel
  await page.locator('#calcExpr').fill('2+2');
  await page.keyboard.press('Enter');
  await page.locator('#openHistory').click();
  await expect(page.locator('body')).toHaveClass(/history-open/);
  await page.waitForTimeout(400);
  await drag(page, '#historyDrawer .history-header h3', 20); // poniżej 24 px nawet szybki ruch nie zamyka
  await expect(page.locator('body')).toHaveClass(/history-open/);
  expect(await page.locator('#historyDrawer').evaluate(el => el.style.transform)).toBe('');
  await drag(page, '#historyDrawer .history-header h3', 400);
  await expect(page.locator('body')).not.toHaveClass(/history-open/);
});

test('historia: przycisk zamknięcia w nagłówku działa mimo przeciągania za nagłówek', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  if (await page.evaluate(() => innerWidth >= 1024)) test.skip();
  await page.locator('#openHistory').click();
  await page.waitForTimeout(400);
  await page.locator('#closeHistory').click();
  await expect(page.locator('body')).not.toHaveClass(/history-open/);
});

// Uwaga Mateusza 2026-11-29: za cienką belkę (uchwyt) nie dało się chwycić — działało dopiero pod nią.
test('historia: chwyt za uchwyt i tuż nad krawędzią szuflady też zamyka', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  if (await page.evaluate(() => innerWidth >= 1024)) test.skip();
  for (const above of [0, 8]) {
    await page.locator('#openHistory').click();
    await expect(page.locator('body')).toHaveClass(/history-open/);
    await page.waitForTimeout(400);
    const h = await page.locator('#historyDrawer .drawer-handle').boundingBox();
    const d = await page.locator('#historyDrawer').boundingBox();
    const x = h.x + h.width / 2 + 50, y = above ? d.y - above : h.y + h.height / 2; // 50 px obok belki, 8 px nad krawędzią
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x, y + 50 * i);
    await page.mouse.up(); await page.waitForTimeout(400);
    await expect(page.locator('body')).not.toHaveClass(/history-open/);
  }
});

// Szybkie machnięcie (Mateusz 2026-11-30): szuflada zjeżdżała pusta, bo treść znikała w chwili zamknięcia.
// Każda droga zamykania: w trakcie jazdy treść ma się rysować, po dojechaniu — nie.
for (const [name, open, openCls, drawer, closeFn] of [
  ['historia', '#openHistory', /history-open/, '#historyDrawer', () => document.body.classList.remove('history-open')],
  ['ściąga', '#calcHelpOpen', /help-open/, '#commandHelpDrawer', () => document.body.classList.remove('help-open')],
]) test(`${name}: treść widoczna w trakcie zamykania, schowana po dojechaniu`, async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  if (await page.evaluate(() => innerWidth >= 1024)) test.skip();
  await page.locator(open).click();
  await expect(page.locator('body')).toHaveClass(openCls);
  await page.waitForTimeout(400);
  const cv = () => page.locator(drawer).evaluate((el) => getComputedStyle(el).contentVisibility);
  expect(await cv()).not.toBe('hidden');
  await page.evaluate(closeFn);
  expect(await cv()).not.toBe('hidden'); // w trakcie jazdy
  await expect.poll(cv).toBe('hidden'); // po dojechaniu
});
