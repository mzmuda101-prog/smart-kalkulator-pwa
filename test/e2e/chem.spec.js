// ============================================================
//  CHEMIA K1 (plan docs/superpowers/plans/2026-12-13-chemia-k1.md): wpis reakcji → zbilansowany wynik, rysunek mhchem
//  w polu („Kartka”), Kroki dwoma sposobami z kolorowym współczynnikiem i dymkiem reguły; matematyka z „=” zostaje matematyką.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_STEPS_VIEW && !!window.MATM0_CHEM_STEPS);
}

test('reakcja: wynik, rysunek, kroki „Po kolei” i „Algebraicznie”, dymek reguły, 360 px bez przewijania w bok', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await boot(page);
  await page.locator('#calcExpr').fill('C3H8 + O2 -> CO2 + H2O');
  await expect(page.locator('#calcResult')).toHaveText('C₃H₈ + 5O₂ → 3CO₂ + 4H₂O');
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached(); // mhchem w MathLive, nie tekst
  expect(await page.locator('#calcFormula').textContent()).not.toMatch(/->/);

  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Po kolei', 'Algebraicznie']);
  await expect(ways.nth(0).locator('i')).toContainText('polecany');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Uzgadniamy atomy H (wodór)' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-bilans"]').first()).toBeAttached(); // kolorowy współczynnik
  await expect(page.locator('#stepsView .steps-formula-sr[data-formula="chem-bilans"]').first()).toBeAttached(); // dymek z klawiatury
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await ways.nth(1).click();
  await expect(ways.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Układamy równanie dla każdego pierwiastka' })).toBeVisible();
});

test('komunikat zamiast zgadywania; „=” z literami dalej jest równaniem', async ({ page }) => {
  await boot(page);
  await page.locator('#calcExpr').fill('Na + Cl2 -> NaBr');
  await expect(page.locator('#calcResult')).toHaveText('Nie da się zbilansować: Cl jest tylko po lewej stronie');
  await page.locator('#calcExpr').fill('x + 2 = 5');
  await expect(page.locator('#calcResult')).toHaveText('x = 3');
});

test('pisanie reakcji znak po znaku: rysunek zostaje także przy komunikacie „nie da się” w połowie prawej strony', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').click();
  await page.keyboard.type('C3H8 + O2 -> CO2', { delay: 15 });
  await expect(page.locator('#calcResult')).toContainText('Nie da się zbilansować'); // H jeszcze tylko po lewej
  await expect(page.locator('#calcFormula')).toBeVisible();
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached();
  await page.keyboard.type(' + H2O', { delay: 15 });
  await expect(page.locator('#calcResult')).toHaveText('C₃H₈ + 5O₂ → 3CO₂ + 4H₂O');
  await expect(page.locator('#calcFormula')).toBeVisible();
});
