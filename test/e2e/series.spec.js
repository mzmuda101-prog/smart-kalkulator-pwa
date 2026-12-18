// ============================================================
//  E2E — Szeregi liczbowe i wzór Taylora (Etap C4c):
//  - zbieżność n!/n^n (d'Alembert) z otwartymi Krokami,
//  - dokładna suma geometryczna i teleskopowa, Leibniz, Taylor sin(x),
//  - suma skończona sum(n=1..10, n^2) bez zmian,
//  - mobile (390×844) i desktop (1280×800).
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_SERIES && !!window.MATM0_STEPS_VIEW);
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
  test(`szeregi i Taylor (${vp.name}): wynik i Kroki`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await boot(page);

    // 1. Zbieżność n!/n^n — kryterium d'Alemberta w Krokach
    await enterExpr(page, 'zbieżność szeregu n!/n^n');
    await expect(page.locator('#calcResult')).toContainText('zbieżny');
    await expect(page.locator('#calcExplainTip')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
    await expect(page.locator('#stepsView')).toContainText('Liczę iloraz kolejnych wyrazów');
    await expect(page.locator('#stepsView')).toContainText('Porównuję granicę z 1');
    await page.keyboard.press('Escape');

    // 2. Dokładne sumy: geometryczna i teleskopowa
    await enterExpr(page, 'sum(n=0..inf, (1/2)^n)');
    await expect(page.locator('#calcResult')).toContainText('2');
    await enterExpr(page, 'Σ(n=1..∞) 1/(n(n+1))');
    await expect(page.locator('#calcResult')).toContainText('1');
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView')).toContainText('Rozkładam wyraz na ułamki proste');
    await expect(page.locator('#stepsView')).toContainText('Sprawdzam sumą częściową');
    await page.keyboard.press('Escape');

    // 3. Leibniz i Taylor
    await enterExpr(page, 'zbieżność szeregu (-1)^n/n');
    await expect(page.locator('#calcResult')).toContainText('zbieżny warunkowo');
    await enterExpr(page, 'szereg Taylora sin(x) do rzędu 5');
    await expect(page.locator('#calcResult')).toContainText('120');

    // 4. Suma skończona bez zmian
    await enterExpr(page, 'sum(n=1..10, n^2)');
    await expect(page.locator('#calcResult')).toContainText('385');
  });
}
