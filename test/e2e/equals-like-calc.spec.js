// ============================================================
//  „=” jak w kalkulatorze (pomysł Mateusza 2026-11-28, v1.06.08):
//  przy zadaniu z krokami „=” daje wynik do pola, kroki pod „Kroki”; przełącznik w Ustawieniach przywraca „od razu kroki”.
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });

async function typeAndEquals(page, q) {
  await page.locator('#calcExpr').fill(q);
  await settle(page);
  await page.locator('.calc-btn--equals').click();
  await settle(page);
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

// Pomysł Mateusza 2026-11-29: przytrzymanie „=” i puszczenie na klawiszu (bez przesunięcia na znak „=”) — kroki od razu.
async function holdEquals(page, slideUp = 0) {
  await settle(page); // okienko wzoru rośnie i klawisze zjeżdżają — mierzymy klawisz dopiero po ułożeniu
  const b = await page.locator('.calc-btn--equals').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  // pauza celowa: przytrzymanie dłuższe niż FK_HOLD_MS (380 ms) — czas jest przedmiotem testu
  await page.waitForTimeout(550); // dłużej niż FK_HOLD_MS (380 ms)
  if (slideUp) {
    const opt = await page.locator('.calc-alt-opt').first().boundingBox();
    await page.mouse.move(opt.x + opt.width / 2, opt.y + opt.height / 2, { steps: 4 });
  }
  await page.mouse.up(); await settle(page);
}

test('przytrzymane „=” puszczone na klawiszu otwiera kroki', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('lim n→∞ (n/(n+3))^(2n)');
  await settle(page);
  await holdEquals(page);
  await expect(page.locator('body')).toHaveClass(/help-open/);
});

test('przytrzymane „=” z przesunięciem w górę wstawia znak „=”, a przy 2+2 przytrzymanie liczy jak zwykle', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('x + 1');
  await settle(page);
  await holdEquals(page, 1);
  await expect(page.locator('#calcExpr')).toHaveValue(/x \+ 1\s*=$/);
  await page.locator('#calcExpr').fill('2+2');
  await settle(page);
  await holdEquals(page);
  await expect(page.locator('#calcExpr')).toHaveValue('4');
  await expect(page.locator('body')).not.toHaveClass(/help-open/);
});
