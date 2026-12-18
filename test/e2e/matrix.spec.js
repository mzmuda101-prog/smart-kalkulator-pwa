// ============================================================
//  E2E — Macierze i wyznaczniki (Etap C4b):
//  - wstawienie szablonu macierzy 2×2 z klawiatury Wzorów (karta lim ∫),
//    wpisanie elementów z nawigacją między slotami, render pmatrix,
//  - det([[1,2],[3,4]]), det 3×3 (Sarrus + Laplace), odwrotna [[1,2],[3,4]]
//    (Wzór 2×2 + Gauss-Jordan + sprawdzenie), gauss i brak regresji,
//  - weryfikacja na desktop (1280×800) i mobile (390×844).
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_MATRIX && !!window.MATM0_FTREE && !!window.MATM0_STEPS_VIEW);
}

/** @param {any} page @param {string} expr */
async function enterExpr(page, expr) {
  const el = page.locator('#calcExpr');
  await el.fill(expr);
  await el.dispatchEvent('input');
}

const key = (page, label) => page.locator('#calcGrid .calc-kb-keys .calc-btn', {
  has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + label.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }),
}).first();
const keyByAria = (page, ariaPrefix) => page.locator(`#calcGrid .calc-kb-keys .calc-btn[aria-label^="${ariaPrefix}"]:visible`).first();
const tab = (page, id) => page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]');
const util = (page, id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');
const toggle = (page) => page.locator('.calc-keys-toggle:visible').first();

for (const vp of [
  { name: 'mobile 390×844', width: 390, height: 844 },
  { name: 'desktop 1280×800', width: 1280, height: 800 },
]) {
  test(`macierze i wyznaczniki (${vp.name}): klawiatura Wzorów, wynik LaTeX i Kroki`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await boot(page);

    // 1. Wstawienie macierzy 2×2 z klawiatury Wzorów (karta lim ∫ → [2×2])
    await toggle(page).click();
    await expect(tab(page, 'basic')).toHaveAttribute('aria-selected', 'true');
    await tab(page, 'calc').click();
    await keyByAria(page, 'macierz 2 na 2').click();

    await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
    await expect(page.locator('#calcExpr')).toHaveValue('[[□, □], [□, □]]');
    await expect(page.locator('#calcFormula .calc-slot')).toHaveCount(4);

    // Wypełnij 4 komórki z nawigacją →
    await key(page, '1').click();
    await util(page, 'right').click();
    await key(page, '2').click();
    await util(page, 'right').click();
    await key(page, '3').click();
    await util(page, 'right').click();
    await key(page, '4').click();
    await expect(page.locator('#calcExpr')).toHaveValue('[[1, 2], [3, 4]]');
    await expect(page.locator('#calcResult')).toContainText('[[1, 2], [3, 4]]');

    // 2. Wyznacznik 2×2: det([[1,2],[3,4]]) = −2 + otwarcie Kroków
    await enterExpr(page, 'det([[1,2],[3,4]])');
    await expect(page.locator('#calcResult')).toContainText('−2');
    await expect(page.locator('#calcExplainTip')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
    await expect(page.locator('#stepsView')).toContainText('Mnożę na krzyż');
    await page.keyboard.press('Escape');
    await expect(page.locator('#commandHelpDrawer')).not.toHaveAttribute('aria-hidden', 'false');

    // 3. Macierz odwrotna 2×2: wynik LaTeX + 2 sposoby w Krokach
    await enterExpr(page, 'odwrotna [[1,2],[3,4]]');
    await expect(page.locator('#calcResult')).toContainText('3/2');
    await expect(page.locator('#calcResultDraw')).toBeVisible();
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
    const invWays = page.locator('#stepsView .steps-way');
    await expect(invWays).toHaveCount(2);
    await expect(invWays.locator('b')).toHaveText(['Wzór dla macierzy 2×2', 'Metoda Gaussa-Jordana [A | I]']);
    await page.keyboard.press('Escape');

    // 4. Wyznacznik 3×3 (Sarrus + Laplace) oraz Gauss
    await enterExpr(page, 'det([[1,2,3],[0,4,5],[1,0,6]])');
    await expect(page.locator('#calcResult')).toContainText('22');
    await enterExpr(page, 'gauss 2x + y = 5; x - y = 1');
    await expect(page.locator('#calcResult')).toContainText('x = 2, y = 1');

    // 5. Brak regresji: funkcja odwrotna i zwykła arytmetyka
    await enterExpr(page, 'odwrotna 2x+3');
    await expect(page.locator('#calcResult')).toContainText('(x − 3)/2');
    await enterExpr(page, '2 + 3 * 4');
    await expect(page.locator('#calcResult')).toContainText('14');
  });
}
