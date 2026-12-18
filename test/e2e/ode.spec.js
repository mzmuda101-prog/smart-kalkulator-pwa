// ============================================================
//  E2E — Równania różniczkowe zwyczajne (Etap C4d):
//  - y' = 2y (rozdzielone zmienne) z otwartymi Krokami,
//  - y'' + 3y' + 2y = 0 (równanie charakterystyczne),
//  - y' + y = x, y(0) = 1 (czynnik całkujący i warunek początkowy),
//  - pochodna z apostrofem (x^2)' bez zmian,
//  - mobile (390×844) i desktop (1280×800).
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_ODE && !!window.MATM0_STEPS_VIEW);
}

/** @param {any} page @param {string} expr */
async function enterExpr(page, expr) {
  const el = page.locator('#calcExpr');
  await el.fill(expr);
  await el.dispatchEvent('input');
}

for (const vp of [
  { name: 'mobile 390×844', width: 390, height: 844 },
  { name: 'desktop 1280×800', width: 1280, height: 800 },
]) {
  test(`równania różniczkowe (${vp.name}): wynik i Kroki`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await boot(page);

    // 1. Rozdzielone zmienne
    await enterExpr(page, "y' = 2y");
    await expect(page.locator('#calcResult')).toContainText('C');
    await expect(page.locator('#calcExplainTip')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
    await expect(page.locator('#stepsView')).toContainText('Rozdzielam zmienne');
    await expect(page.locator('#stepsView')).toContainText('Sprawdzam, wstawiając do równania');
    await page.keyboard.press('Escape');

    // 2. Równanie charakterystyczne
    await enterExpr(page, "y'' + 3y' + 2y = 0");
    await expect(page.locator('#calcExplainTip')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView')).toContainText('Zapisuję równanie charakterystyczne');
    await expect(page.locator('#stepsView')).toContainText('Zapisuję rozwiązanie równania jednorodnego');
    await page.keyboard.press('Escape');

    // 3. Czynnik całkujący i warunek początkowy
    await enterExpr(page, "y' + y = x, y(0) = 1");
    await expect(page.locator('#calcExplainTip')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView')).toContainText('Liczę czynnik całkujący');
    await expect(page.locator('#stepsView')).toContainText('Wyznaczam stałą z warunku początkowego');
    await page.keyboard.press('Escape');

    // 4. Pochodna z apostrofem bez zmian
    await enterExpr(page, "(x^2)'");
    await expect(page.locator('#calcResult')).toContainText('2x');
  });
}
