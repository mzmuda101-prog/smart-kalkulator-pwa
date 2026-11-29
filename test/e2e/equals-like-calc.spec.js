// ============================================================
//  „=” jak w kalkulatorze (pomysł Mateusza 2026-11-28, v1.06.08):
//  przy zadaniu z krokami „=” daje wynik do pola, kroki pod „Kroki”; przełącznik w Ustawieniach przywraca „od razu kroki”.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function typeAndEquals(page, q) {
  await page.locator('#calcExpr').fill(q);
  await page.waitForTimeout(400);
  await page.locator('.calc-btn--equals').click();
  await page.waitForTimeout(400);
}

test('granica: „=” wstawia 1/e⁶ do pola, „Kroki” otwiera rozwiązanie', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await typeAndEquals(page, 'lim n→∞ (n/(n+3))^(2n)');
  await expect(page.locator('#calcExpr')).toHaveValue('1/e⁶');
  await expect(page.locator('body')).not.toHaveClass(/help-open/);
  const tip = page.locator('#calcExplainTip');
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText('Kroki');
  await tip.click();
  await expect(page.locator('body')).toHaveClass(/help-open/);
  await expect(page.locator('#commandHelpTitle')).toContainText(/Granica/);
});

test('równanie: „=” zapisuje wynik, zadanie zostaje w polu, szuflada zamknięta', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await typeAndEquals(page, 'rozwiąż 2x + 3y = 7, x - y = 1');
  await expect(page.locator('#calcExpr')).toHaveValue('rozwiąż 2x + 3y = 7, x - y = 1');
  await expect(page.locator('body')).not.toHaveClass(/help-open/);
});

test('ustawienie „„=” od razu otwiera kroki”: dawne zachowanie', async ({ page }) => {
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('matm0_settings') || '{}');
    s.equalsOpensSteps = true; localStorage.setItem('matm0_settings', JSON.stringify(s));
  });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await typeAndEquals(page, 'lim n→∞ (n/(n+3))^(2n)');
  await expect(page.locator('body')).toHaveClass(/help-open/);
});
