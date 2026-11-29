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
  await drag(page, '#historyDrawer .history-header h3', 30);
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
