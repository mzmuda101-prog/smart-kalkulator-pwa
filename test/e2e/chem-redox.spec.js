// ============================================================
//  CHEMIA K2b i K2c (plan docs/superpowers/plans/2026-12-13-chemia-k2.md):
//  - Bilans elektronowy (polecany) + Jonowo-elektronowo + Algebraicznie
//  - Wpis jonowy bez środowiska → „Podaj środowisko” + przyciski kwaśne/zasadowe/obojętne (decyzja 2)
//  - Dopisywanie H₂O/H⁺/OH⁻ w środowisku zasadowym i obojętnym
//  - KMnO₄ + H₂O₂ (wiele rozwiązań — decyzja 3)
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_STEPS_VIEW && !!window.MATM0_CHEM_STEPS && !!window.MATM0_CHEM_REDOX);
}

test('redoks jonowy: wynik, Kroki z Bilans elektronowy (polecany) i Jonowo-elektronowo, 390×844 bez przewijania w bok', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').fill('MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O');
  await expect(page.locator('#calcResult')).toHaveText('MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O');

  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Bilans elektronowy', 'Jonowo-elektronowo', 'Algebraicznie']);
  await expect(ways.nth(0).locator('i')).toContainText('polecany');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Zapisujemy bilans elektronowy' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-elektrony"]').first()).toBeAttached();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-nww"]').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // Przełączenie na Jonowo-elektronowo
  await ways.nth(1).click();
  await expect(ways.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Dzielimy reakcję na dwie połówki' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Uzgadniamy połówkę redukcji' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-polowka"]').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('decyzja 2: wpis jonowy bez środowiska pyta o środowisko, a kliknięcie przycisku „kwaśne” dopisuje i bilansuje', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').fill('MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+');
  await expect(page.locator('#calcResult')).toHaveText('Podaj środowisko');
  const acidBtn = page.locator('.calc-hint-chip', { hasText: 'kwaśne' }).first();
  const basicBtn = page.locator('.calc-hint-chip', { hasText: 'zasadowe' }).first();
  await expect(acidBtn).toBeVisible();
  await expect(basicBtn).toBeVisible();

  await acidBtn.click();
  await expect(page.locator('#calcExpr')).toHaveValue('MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+ w środowisku kwaśnym');
  await expect(page.locator('#calcResult')).toHaveText('MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O');

  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await expect(page.locator('#stepsView .steps-way b')).toHaveText(['Bilans elektronowy', 'Jonowo-elektronowo', 'Algebraicznie']);
  await expect(page.locator('#stepsView .steps-why').first()).toContainText('Dopisujemy brakujące');
});

test('dysproporcjonowanie w środowisku zasadowym i wiele rozwiązań (KMnO4 + H2O2 — decyzja 3)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').fill('Cl2 -> Cl^- + ClO3^- w środowisku zasadowym');
  await expect(page.locator('#calcResult')).toHaveText('3Cl₂ + 6OH⁻ → 5Cl⁻ + ClO₃⁻ + 3H₂O');
  await page.locator('#calcExplainTip').click();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Bilans elektronowy', 'Jonowo-elektronowo', 'Algebraicznie']);
  await ways.nth(1).click();
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Zobojętniamy H⁺' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.locator('#calcExpr').fill('KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O');
  await expect(page.locator('#calcResult')).toHaveText('2KMnO₄ + 5H₂O₂ + 3H₂SO₄ → K₂SO₄ + 2MnSO₄ + 5O₂ + 8H₂O');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-way b')).toHaveText(['Bilans elektronowy', 'Algebraicznie']);
  await expect(page.locator('#stepsView .steps-why').first()).toContainText('więcej niż jedno rozwiązanie');
});
