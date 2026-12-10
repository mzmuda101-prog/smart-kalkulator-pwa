// @ts-check
// ============================================================
//  Safari / WebKit (iPhone): domknięcie nawiasu-ducha przez (□) → () musi
//  przesunąć niebieski kursor .calc-caret ZA „)” (nagranie Mateusza 2026-12-10).
// ============================================================
const { test, expect, devices } = require('playwright/test');

test.use({ ...devices['iPhone 13'], browserName: 'webkit', serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'jeden przebieg WebKit wystarczy'));

test('Safari: domknięcie nawiasu-ducha (□) → () przesuwa kursor za prawą krawędź „)”', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForTimeout(150);

  async function holdParenAlt() {
    const btn = page.locator('.calc-btn').filter({ hasText: '(□)' }).first();
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(480);
    const opt = page.locator('.calc-alt-opt').filter({ hasText: '()' }).first();
    await expect(opt).toBeVisible();
    const ob = await opt.boundingBox();
    expect(ob).not.toBeNull();
    await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  }

  await holdParenAlt();
  for (const label of ['5', '6', '×', '6', '5']) {
    await page.locator('.calc-btn').filter({ hasText: label }).first().click();
  }
  await expect(page.locator('#calcExpr')).toHaveValue('(56×65');

  await holdParenAlt();
  await expect(page.locator('#calcExpr')).toHaveValue('(56×65)');
  const pos = await page.evaluate(() => {
    const caret = document.querySelector('.calc-caret');
    const closeEl = document.querySelector('#calcFormula .ML__close');
    return {
      caretHidden: !caret || caret.hidden,
      caretX: caret ? caret.getBoundingClientRect().left : -1,
      closeRight: closeEl ? closeEl.getBoundingClientRect().right : -1,
      closeGhost: closeEl ? closeEl.classList.contains('calc-ghost-close') : true,
    };
  });
  expect(pos.closeGhost).toBe(false);
  expect(pos.caretHidden).toBe(false);
  expect(pos.caretX).toBeGreaterThanOrEqual(pos.closeRight - 1);
});
