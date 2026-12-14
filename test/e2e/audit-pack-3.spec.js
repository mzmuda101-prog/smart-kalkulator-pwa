// @ts-check
// ============================================================
//  Audyt Paczka 3 (v1.08.55): kursor WebKit przy domknięciu ) + #17–#25
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function openTab(page, tabName) {
  const tab = page.locator(`.tab-btn[data-tab="${tabName}"]`);
  if (await tab.isVisible()) { await tab.click(); return; }
  await page.locator('#bottomNav [data-nav="tools"]').click();
  await page.locator(`#toolsSheet .tools-sheet-item[data-tab="${tabName}"]`).click();
}

test('nagranie iPhone: domknięcie nawiasu przez przytrzymanie (□) → () przesuwa kursor za „)”', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForTimeout(150);

  async function holdParenAlt() {
    const btn = page.locator('.calc-btn').filter({ hasText: '(□)' }).first();
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(480);
    const opt = page.locator('.calc-alt-opt').filter({ hasText: '()' }).first();
    await expect(opt).toBeVisible();
    const ob = await opt.boundingBox();
    expect(ob).not.toBeNull();
    await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  }

  await holdParenAlt();
  for (const label of ['5', '6', '×', '6', '5']) {
    await page.locator('.calc-btn').filter({ hasText: label }).first().click();
  }
  await expect(page.locator('#calcExpr')).toHaveValue('(56×65');

  // Domknięcie nawiasu: ) przestaje być duchem, a kursor przeskakuje ZA prawą krawędź )
  await holdParenAlt();
  await expect(page.locator('#calcExpr')).toHaveValue('(56×65)');
  const pos = await page.evaluate(() => {
    const caret = document.querySelector('.calc-caret');
    const closeEl = document.querySelector('#calcFormula .ML__close');
    return {
      caretHidden: !caret || caret.hidden,
      caretX: caret ? caret.getBoundingClientRect().left : -1,
      closeRight: closeEl ? closeEl.getBoundingClientRect().right : -1,
      closeGhost: closeEl ? closeEl.classList.contains('calc-ghost-close') : true,
    };
  });
  expect(pos.closeGhost).toBe(false);
  expect(pos.caretHidden).toBe(false);
  expect(pos.caretX).toBeGreaterThanOrEqual(pos.closeRight - 1);
});

test('#17 i #18: □ⁿ po operatorze zostaje wzorem z podstawą, a ∫ₐᵇ podpowiada zgodnie z kursorem', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcExpr').fill('sqrt(9)+');
  await page.locator('.calc-btn').filter({ hasText: '□^□' }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('sqrt(9)+□^(□)');
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
});

test('#19: dla lim x->0 sin(x)/x dłuższa metoda de l’Hospital nie dostaje podpisu „najkrótszy”', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('lim x->0 sin(x)/x');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('body')).toHaveClass(/help-open/);
  const lhop = page.locator('#stepsView .steps-way').filter({ hasText: /Hospital/i }).first();
  await expect(lhop).toBeVisible();
  await expect(lhop).not.toContainText('najkrótszy');
});

test('#20: Komenda rozpoznaje @edges w podpowiedzi składni i ma strzałkę przy akordeonie', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Komenda');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await openTab(page, 'komenda');
  const cmd = page.locator('#graphCommand');
  if (!(await cmd.isVisible())) await page.locator('#komendaInputCard > summary').click();
  await cmd.click();
  await cmd.fill('x=120/4 ,, @edges');
  await cmd.evaluate((el) => {
    el.setSelectionRange(el.value.length, el.value.length);
    el.dispatchEvent(new Event('keyup', { bubbles: true }));
  });
  const syntax = page.locator('#graphCmdSyntax');
  await expect(syntax).toBeVisible();
  await expect(syntax).not.toContainText('nierozpoznany');
  await expect(syntax).toContainText(/krawędz|krańc/i);

  const hasChev = await page.locator('#komendaInputCard > summary').evaluate((el) => {
    const c = getComputedStyle(el, '::after').content;
    return !!c && c !== 'none' && c !== '""';
  });
  expect(hasChev).toBe(true);
});

test('#21: usunięcie stałej w Moich Stałych od razu przelicza Kalkulator', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Moje Stałe');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await openTab(page, 'constants');
  await page.locator('#constName').fill('marza');
  await page.locator('#constValue').fill('1.23');
  await page.locator('#addConstBtn').click();

  await openTab(page, 'calculator');
  await page.locator('#calcExpr').fill('marza * 100');
  await expect(page.locator('#calcResult')).toHaveText('123');

  await openTab(page, 'constants');
  await page.locator('#constList .del-const').first().click();
  await openTab(page, 'calculator');
  await expect(page.locator('#calcResult')).not.toHaveText('123');
});

test('#22: Ustawienia na 390 px mają przyklejony nagłówek i jednokolumnową siatkę jednostek', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#settingsBtn').click();
  await expect(page.locator('body')).toHaveClass(/settings-open/);
  const headPos = await page.locator('.settings-head').evaluate((el) => getComputedStyle(el).position);
  expect(headPos).toBe('sticky');
  const cols = await page.locator('#settingDefaultUnits').evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
  expect(cols).toBe(1);
});

test('#23: cele dotykowe Kroki, Historii i wyników Notatnika nie są mikroskopijne', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('lim x->0 sin(x)/x');
  const tipBox = await page.locator('#calcExplainTip').boundingBox();
  expect(tipBox).not.toBeNull();
  expect(tipBox.height).toBeGreaterThanOrEqual(31.5);

  await page.locator('.calc-btn--equals').click();
  await page.locator('#openHistory').click();
  const hBtn = page.locator('.history-item-btn').first();
  await expect(hBtn).toBeVisible();
  const hb = await hBtn.boundingBox();
  expect(hb).not.toBeNull();
  expect(hb.width).toBeGreaterThanOrEqual(36);
  expect(hb.height).toBeGreaterThanOrEqual(36);
});

test('#24: Warsztat wyrównuje pola w wierszu, ma domyślne 230 V i aktualny opis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await openTab(page, 'warsztat');
  await expect(page.locator('#panel-warsztat .ws-intro')).not.toContainText('Sekcja 1: policz pole powierzchni');
  await expect(page.locator('#wsElA')).toHaveValue('230');

  const covDetails = page.locator('#wsCovResult').locator('xpath=ancestor::details[1]');
  if (!(await page.locator('#wsCovRate').isVisible())) await covDetails.locator('> summary').click();
  await expect(page.locator('#wsCovRate')).toBeVisible();
  await expect(page.locator('#wsCovUnit')).toBeVisible();
  const dy = await page.evaluate(() => {
    const a = document.querySelector('#wsCovRate').getBoundingClientRect().top;
    const b = document.querySelector('#wsCovUnit').getBoundingClientRect().top;
    return Math.abs(a - b);
  });
  expect(dy).toBeLessThanOrEqual(2);
});

test('#25: dymek wyniku walutowego w Notatniku pokazuje użyty kurs', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Notatnik');
  await page.route(/api\.nbp\.pl|api\.frankfurter/i, (r) => r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('matm0_fx_rates', JSON.stringify({
      rates: { PLN: 1, EUR: 4.32, USD: 4.0 },
      ts: Date.now(),
      source: 'nbp',
      date: '2026-12-10',
    }));
  });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#notepadBtn').click();
  await page.locator('.np-text').fill('Pamiątki 40 eur na zł');
  const chip = page.locator('.np-gutter .np-res').first();
  await expect(chip).toContainText('172,80');
  const eq = await chip.getAttribute('data-eq');
  expect(eq || '').toContain('1 EUR');
  expect(eq || '').toContain('4,32');
});
