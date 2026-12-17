// ============================================================
//  E2E — Liczby zespolone (Etap C4a): wynik na ekraniku, Kroki w solution-model.js,
//  przełączanie sposobów (de Moivre / Algebraicznie) oraz brak regresji na zwykłych wyrażeniach.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_COMPLEX && !!window.MATM0_STEPS_VIEW);
}

/** @param {any} page @param {string} expr */
async function enterExpr(page, expr) {
  await page.locator('#calcExpr').fill(expr);
}

test('liczby zespolone: wynik na ekraniku, Kroki z nowym modelem i brak regresji', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);

  // 1. Dzielenie zespolone: wynik + otwarcie Kroków
  await enterExpr(page, '(3+2i)/(1-i)');
  await expect(page.locator('#calcResult')).toContainText('1/2');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await expect(page.locator('#stepsView')).toContainText('Mnożę licznik i mianownik przez sprzężenie mianownika');
  await page.keyboard.press('Escape');
  await expect(page.locator('#commandHelpDrawer')).not.toHaveAttribute('aria-hidden', 'false');

  // 2. Potęgowanie (1+i)^4: wynik −4 i 2 sposoby w Krokach (Wzór de Moivre’a + Algebraicznie)
  await enterExpr(page, '(1+i)^4');
  await expect(page.locator('#calcResult')).toContainText('4');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways).toHaveCount(2);
  await expect(ways.locator('b')).toHaveText(['Wzór de Moivre’a', 'Algebraicznie']);
  await page.keyboard.press('Escape');

  // 3. Pierwiastki 3 stopnia z -8 i równanie w ℂ
  await enterExpr(page, 'pierwiastki 3 stopnia z -8');
  await expect(page.locator('#calcResult')).toContainText('w₀');
  await enterExpr(page, 'x^2 + 2x + 5 = 0 w C');
  await expect(page.locator('#calcResult')).toContainText('−1 − 2i');

  // 4. Brak regresji: zwykłe działanie i równanie w ℝ
  await enterExpr(page, '2 + 3 * 4');
  await expect(page.locator('#calcResult')).toContainText('14');
  await enterExpr(page, 'rozwiąż x^2 + 1 = 0');
  await expect(page.locator('#calcResult')).toContainText('Brak rozwiązań rzeczywistych');
});
