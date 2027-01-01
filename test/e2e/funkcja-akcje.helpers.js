// Wzór funkcji w polu (zrzut Mateusza z iPhone'a, 2027-01): stuknięcie w polecenie pod polem naprawdę działa.
// @ts-check
const { expect } = require('playwright/test');
const { waitAppReady } = require('./calc-ui.helpers');

const MATEUSZ = 'f(x) = sin(3x) / (x^2 + sin(5x)cos(4x))';
const F = (/** @type {number} */ x) => Math.sin(3 * x) / (x * x + Math.sin(5 * x) * Math.cos(4 * x));

/** @param {import('playwright/test').Page} page @param {string} v */
async function type(page, v) {
  await page.evaluate((val) => {
    const el = /** @type {HTMLTextAreaElement} */ (document.getElementById('calcExpr'));
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}
/** @param {import('playwright/test').Page} page */
const chips = (page) => page.locator('#calcLiveHint:visible .calc-hint-chip');
/** @param {import('playwright/test').Page} page @param {string} t */
const chip = (page, t) => chips(page).filter({ hasText: t });
/** @param {import('playwright/test').Page} page */
const resultNumber = (page) => page.locator('#calcResult').textContent().then((t) => Number(String(t).replace(/[\s\u00a0\u202f]/g, '').replace('−', '-').replace(',', '.')));

/** @param {typeof import('playwright/test').test} test */
function functionActionsSuite(test) {
  for (const width of [390, 320]) {
    test(`${width} px: pochodna, wykres i zapis mieszczą się bez przewijania i bez „nie rozwiążę”`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 568 });
      await waitAppReady(page);
      await type(page, MATEUSZ);
      await expect(chips(page)).toHaveText(['Pochodna', 'Wykres', 'Zapisz f(x)']);
      await page.waitForTimeout(1700); // komunikat „Zapis jest dobry…” przychodził z opóźnieniem
      await expect(page.locator('.is-unknown')).toHaveCount(0);
      const box = await page.evaluate(() => {
        const d = /** @type {Element} */ (document.querySelector('.calc-display')).getBoundingClientRect();
        return [...document.querySelectorAll('#calcLiveHint .calc-hint-chip')].map((c) => { const r = c.getBoundingClientRect(); return { in: r.left >= d.left && r.right <= d.right && r.bottom <= d.bottom, h: r.height }; });
      });
      for (const b of box) { expect(b.in).toBe(true); expect(b.h).toBeGreaterThanOrEqual(34); }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }

  test('Pochodna liczy się z krokami', async ({ page }) => {
    await waitAppReady(page);
    await type(page, MATEUSZ);
    await chip(page, 'Pochodna').tap();
    await expect(page.locator('#calcExpr')).toHaveValue('pochodna ' + MATEUSZ);
    await expect(page.locator('#calcResult')).toContainText('f′');
    await expect(page.locator('#calcResult')).not.toContainText('nie rozwiążę');
    expect(await page.evaluate(() => /** @type {any} */ (window).__matm0.evalCalcExpression(/** @type {HTMLTextAreaElement} */ (document.getElementById('calcExpr')).value).explain.steps.length)).toBeGreaterThan(2);
  });

  test('Wykres się rysuje, także gdy f jest już zapisana i dla h(t)', async ({ page }) => {
    await waitAppReady(page);
    await type(page, MATEUSZ);
    await chip(page, 'Zapisz f(x)').tap();
    for (const [q, cmd, js] of /** @type {[string, string, (x: number) => number][]} */ ([[MATEUSZ, MATEUSZ, F], ['h(t)=e^(-t)*cos(t)', 'f(x)=e^(-x)*cos(x)', (x) => Math.exp(-x) * Math.cos(x)]])) {
      await type(page, q);
      await chip(page, 'Wykres').tap();
      await expect(page.locator('#panel-komenda')).toHaveClass(/active/);
      await expect(page.locator('#graphCommand')).toHaveValue(cmd);
      const drawn = await page.evaluate(() => {
        const w = /** @type {any} */ (window);
        const s = w.__matm0.parseCommandSeries(/** @type {HTMLTextAreaElement} */ (document.getElementById('graphCommand')).value)[0];
        const c = /** @type {HTMLCanvasElement} */ (document.getElementById('graphCanvas'));
        const px = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).getImageData(0, 0, c.width, c.height).data;
        let line = 0; // niebieska linia wykresu na płótnie
        for (let i = 0; i < px.length; i += 4) if (px[i + 2] > 180 && px[i] < 90 && px[i + 3] > 200) line++;
        return { type: s.type, y: w.MATM0_NUMERIC.compileGraphExpression(s.spec.expr)(1), line };
      });
      expect(drawn.type).toBe('function');
      expect(drawn.y).toBeCloseTo(js(1), 9);
      expect(drawn.line).toBeGreaterThan(100);
      await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('[data-tab="calculator"]')).click());
    }
  });

  test('Zapisz f(x): f(1) liczy, ponowny zapis podmienia, Cofnij oddaje, zapis przeżywa odświeżenie', async ({ page }) => {
    await waitAppReady(page);
    await type(page, MATEUSZ);
    await chip(page, 'Zapisz f(x)').tap();
    await expect(page.locator('#toast')).toContainText('Zapisano f(x)');
    await expect(chip(page, 'Zapisz')).toHaveCount(0); // już zapisana: nie ma czego powtarzać
    await expect(page.locator('#calcExpr')).toHaveValue(MATEUSZ);
    await type(page, 'f(1)');
    await expect.poll(() => resultNumber(page)).toBeCloseTo(F(1), 5);

    await type(page, 'f(x)=x^2+1');
    await chip(page, 'Zapisz f(x)').tap();
    await expect(page.locator('#toast')).toContainText('Zmieniono f(x)');
    await type(page, 'f(1)');
    await expect.poll(() => resultNumber(page)).toBe(2);
    await page.locator('#toast .toast-action').tap();
    await type(page, 'f(1)');
    await expect.poll(() => resultNumber(page)).toBeCloseTo(F(1), 5);

    await page.reload();
    await waitAppReady(page);
    await type(page, 'f(2)');
    await expect.poll(() => resultNumber(page)).toBeCloseTo(F(2), 5);
    await type(page, 'f(2)=5'); // zapisana f: nie „f = 5/2”
    await expect(chips(page)).toContainText(['Rozumiem to jako: f(2) =']);
  });

  test('zapisana g nie zamienia gramów na g(300)', async ({ page }) => {
    await waitAppReady(page);
    await type(page, 'g(x)=x^2-3');
    await chip(page, 'Zapisz g(x)').tap();
    await type(page, '2 kg + 300 g');
    await expect(page.locator('#calcResult')).toContainText('2,3');
    await type(page, 'g(5)');
    await expect.poll(() => resultNumber(page)).toBe(22);
  });

  test('zwykłe równania bez zmian', async ({ page }) => {
    await waitAppReady(page);
    for (const [q, r] of [['2x+1=5', 'x = 2'], ['x^2-4=0', '2'], ['z^2+2z+5=0', 'Brak rozwiązań']]) {
      await type(page, q);
      await expect(page.locator('#calcResult')).toContainText(r);
      await expect(chip(page, 'Zapisz')).toHaveCount(0);
    }
  });
}
module.exports = { functionActionsSuite };
