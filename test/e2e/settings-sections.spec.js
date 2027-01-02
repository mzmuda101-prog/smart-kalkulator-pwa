// @ts-check
// ============================================================
//  DZIAŁY USTAWIEŃ — rząd skrótów: te same nazwy co nagłówki, podświetlenie bez skoków, nagłówek nad treścią.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

const now = (page) => page.locator('.settings-nav-btn[aria-current]').textContent();

test.beforeEach(async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('body')).toHaveClass(/settings-open/);
});

test('stuknięcie działu: podświetlenie nie skacze, nagłówek nie chowa się pod rzędem', async ({ page }) => {
  const names = await page.locator('.settings-section').allTextContents();
  await expect(page.locator('.settings-nav-btn')).toHaveText(names);
  for (const i of [5, 1, names.length - 1]) {
    await page.locator('.settings-nav-btn').nth(i).click();
    for (let k = 0; k < 10; k++) { expect(await now(page)).toBe(names[i]); await page.waitForTimeout(60); }
    await expect.poll(() => page.evaluate((n) => {
      const h = document.querySelectorAll('.settings-section')[n].getBoundingClientRect();
      const m = /** @type {Element} */ (document.querySelector('#settingsModal')).getBoundingClientRect();
      return h.top >= /** @type {Element} */ (document.querySelector('.settings-head')).getBoundingClientRect().bottom && h.bottom <= m.bottom;
    }, i)).toBe(true);
    await expect(page.locator('.settings-nav-btn').nth(i)).toBeInViewport({ ratio: 0.99 });
  }
});

test('ręczne przewijanie podświetla każdy dział po kolei, także ostatni', async ({ page }) => {
  const names = await page.locator('.settings-section').allTextContents();
  const seen = await page.locator('#settingsModal').evaluate(async (m) => {
    /** @type {(string | null)[]} */ const out = [];
    for (let t = 0; t <= m.scrollHeight - m.clientHeight + 60; t += 60) {
      m.scrollTop = t;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const on = /** @type {Element} */ (m.querySelector('.settings-nav-btn[aria-current]')).textContent;
      if (out[out.length - 1] !== on) out.push(on);
    }
    return out;
  });
  expect(seen).toEqual(names);
});

test('Tab: skrót z fokusem jest widoczny w całości', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const btns = page.locator('.settings-nav-btn');
  await page.locator('#settingsClose').focus();
  for (let i = 0; i < await btns.count(); i++) {
    await page.keyboard.press('Tab');
    await expect(btns.nth(i)).toBeFocused();
    await expect(btns.nth(i)).toBeInViewport({ ratio: 1 });
  }
});
