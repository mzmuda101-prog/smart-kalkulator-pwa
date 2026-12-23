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
      .map((e) => ({ name: e.getAttribute('aria-label') || e.textContent, b: e.getBoundingClientRect(), inScroller: !!e.closest('.calc-kb-scroll-grid') }))
      .filter(({ b, inScroller }) => b.width && (b.bottom > nav.top || b.height < 40 || b.left < 0 || (b.right > 320 && !inScroller)))
      .map(({ name, b }) => `${name}: ${b.width}x${b.height}, dół ${b.bottom}`);
  });
  await expect.poll(bad).toEqual([]);
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForSelector('.calc-grid--wzory');
  await expect.poll(bad).toEqual([]);
});

test('Ustawienia nie przewijają się w bok', async ({ page }) => {
  await page.locator('#settingsBtn').click();
  await expect.poll(() => page.locator('#settingsModal').evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
});
