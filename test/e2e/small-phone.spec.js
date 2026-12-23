// @ts-check
// ============================================================
//  MAŁY TELEFON 320×568 — wszystko widać bez przewijania, a cele mają ≥ 40 px.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy telefonu');
  await page.setViewportSize({ width: 320, height: 568 });
  await NP.waitAppReady(page);
});

test('klawisze i narzędzia mieszczą się nad dolnym paskiem (Liczby i Wzory)', async ({ page }) => {
  const bad = () => page.evaluate(() => {
    // [EN] druga strona karty „sin cos” leży za prawą krawędzią celowo (przewija się w bok)
    const nav = /** @type {HTMLElement} */ (document.getElementById('bottomNav')).getBoundingClientRect();
    return [...document.querySelectorAll('#calcGrid .calc-btn, .calc-tools > *')]
      .map((e) => ({ e, name: e.getAttribute('aria-label') || e.textContent, b: e.getBoundingClientRect(), inScroller: !!e.closest('.calc-kb-scroll-grid') }))
      .filter(({ e, b, inScroller }) => b.width && (b.bottom > nav.top || b.height < (e.closest('.calc-tools') ? 44 : 40) || b.left < 0 || (b.right > 320 && !inScroller)))
      .map(({ name, b }) => `${name}: ${b.width}x${b.height}, dół ${b.bottom}`);
  });
  await expect.poll(bad).toEqual([]);
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForSelector('.calc-grid--wzory');
  await expect.poll(bad).toEqual([]);
});

test('podpisy narzędzi mieszczą się, a licznik 99+ nie zasłania zegara', async ({ page }) => {
  await page.locator('#calcExpr').fill('2+3');
  await page.locator('#calcExpr').press('Enter');
  await expect(page.locator('#historyCount')).toHaveText('1');
  await page.evaluate(() => {
    const one = JSON.parse(localStorage.matm0_calc_history)[0];
    localStorage.matm0_calc_history = JSON.stringify(Array.from({ length: 120 }, (_, i) => ({ ...one, id: `t${i}` })));
  });
  await page.reload();
  await expect(page.locator('#historyCount')).toHaveText('99+');
  await expect(page.locator('.calc-tools > *:visible')).toHaveText([/Historia/, 'Skanuj', 'Wzory', 'Zdanie', '']);
  const r = await page.evaluate(() => {
    const box = (/** @type {string} */ q) => /** @type {Element} */ (document.querySelector(q)).getBoundingClientRect();
    const out = [...document.querySelectorAll('.calc-tools > *')].filter((b) => [...b.querySelectorAll('span, svg')].some((k) => {
      const a = b.getBoundingClientRect(), c = k.getBoundingClientRect();
      return c.width && (c.left < a.left || c.right > a.right || c.top < a.top || c.bottom > a.bottom);
    })).map((b) => b.className);
    return { out, gap: box('#historyCount').left - box('#openHistory svg').right };
  });
  expect(r.out).toEqual([]);
  expect(r.gap).toBeGreaterThanOrEqual(0);
});

test('Ustawienia nie przewijają się w bok', async ({ page }) => {
  await page.locator('#settingsBtn').click();
  await expect.poll(() => page.locator('#settingsModal').evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
});
