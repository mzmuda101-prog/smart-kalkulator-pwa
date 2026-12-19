// @ts-check
// ============================================================
//  Audyt Paczka 1 (v1.08.53): regresje #1, #2, #3, #4, #5, #6, #7, #8, #11, #13
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

test('#1: tryb zdania na desktopie i w poziomie ma widoczne pole #calcExpr', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 844, height: 390 });
  }
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.calc-layout-toggle:visible').first().click();
  await expect(page.locator('body')).toHaveClass(/calc-sentence/);
  const expr = page.locator('#calcExpr');
  const box = await expr.boundingBox();
  expect(box).not.toBeNull();
  expect(box.height).toBeGreaterThanOrEqual(36);
  expect(box.width).toBeGreaterThanOrEqual(200);
  await expr.fill('255 na hex');
  await expect(page.locator('#calcResult')).toHaveText('0xFF');
});

test('#2: = i Enter zachowują format hex oraz dni (i pozwalają liczyć dalej)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  const expr = page.locator('#calcExpr');
  await expr.fill('255 na hex');
  await expect(page.locator('#calcResult')).toHaveText('0xFF');
  await expr.press('Enter');
  await expect(expr).toHaveValue('0xFF');
  await expect(page.locator('#calcResult')).toHaveText('0xFF');
  // Dalsze liczenie na wyniku w hex
  await expr.press('+');
  await expr.type('1');
  await expect(page.locator('#calcResult')).toHaveText('256');

  // Różnica dat zachowuje „dni” / „dzień”
  await expr.fill('ile dni od 1.01.2026 do 16.01.2026');
  await expect(page.locator('#calcResult')).toHaveText('15 dni');
  await page.locator('.calc-btn--equals').click();
  await expect(expr).toHaveValue('15 dni');
  await expect(page.locator('#calcResult')).toHaveText('15 dni');
});

test('#3 i #4: Komenda resetuje zakres z geometrii na funkcję i poprawnie wchodzi w pełny ekran', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Komenda');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#tab-komenda').click();
  const cmd = page.locator('#graphCommand');
  if (!(await cmd.isVisible())) await page.locator('#komendaInputCard > summary').click();
  await cmd.fill('siatka=400x300 ,, co=100x75');
  await page.locator('#graphDrawBtn').click();
  const xMaxGeo = Number(await page.locator('#graphXMax').inputValue());
  expect(xMaxGeo).toBeGreaterThan(200);

  // Przejście na czystą funkcję resetuje zakres do domyślnego -10..10
  await cmd.fill('f(x)=x^2-4');
  await page.locator('#graphDrawBtn').click();
  expect(await page.locator('#graphXMin').inputValue()).toBe('-10');
  expect(await page.locator('#graphXMax').inputValue()).toBe('10');
  expect(await page.locator('#graphYMin').inputValue()).toBe('-10');
  expect(await page.locator('#graphYMax').inputValue()).toBe('10');

  // Pełny ekran: kontener przyklejony na cały viewport, przycisk wyjścia widoczny
  const vp = page.viewportSize();
  await page.locator('#graphFsBtn').click();
  const gc = page.locator('#graphContainer');
  await expect(gc).toHaveClass(/fs-mode/);
  const fsStyle = await gc.evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { pos: cs.position, top: r.top, left: r.left, w: r.width, h: r.height };
  });
  expect(fsStyle.pos).toBe('fixed');
  expect(Math.abs(fsStyle.top)).toBeLessThanOrEqual(2);
  expect(fsStyle.w).toBeGreaterThanOrEqual((vp ? vp.width : 800) - 4);
  expect(fsStyle.h).toBeGreaterThanOrEqual((vp ? vp.height : 600) - 4);
  await expect(page.locator('#graphFsExitBtn')).toBeVisible();

  await page.locator('#graphFsExitBtn').click();
  await expect(gc).not.toHaveClass(/fs-mode/);
  await expect(page.locator('#graphFsBtn')).toBeVisible();
});

test('#5: 450 eur na pln nie uruchamia rysunku MathLive', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('matm0_fx', JSON.stringify({ rates: { PLN: 1, EUR: 4.3, USD: 4.0 }, ts: Date.now() }));
  });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('450 eur na pln');
  // pauza celowa: asercja negatywna: rysunek MathLive nie może się pojawić po chwili
  await page.waitForTimeout(200);
  const formulaVisible = await page.locator('#calcFormula').evaluate((el) => !el.hidden && el.innerHTML.trim().length > 0);
  expect(formulaVisible).toBe(false);
  await expect(page.locator('#calcResult')).toContainText('zł');
});

test('#6: zmienna globalna @stawka zachowuje walutę zł w drugiej notatce i w panelu {}', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Notatnik');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#notepadBtn').click();
  await expect(page.locator('body')).toHaveClass(/notepad-open/);
  const body = page.locator('.np-text');
  await body.fill('@stawka: 180 zł');
  await expect(page.locator('.np-gutter')).toContainText('180,00');

  await page.locator('#npNewBtn').click();
  await body.fill('Praca: @stawka * 16');
  await expect(page.locator('.np-gutter')).toContainText('2');
  await expect(page.locator('.np-gutter')).toContainText('880,00');
  await expect(page.locator('.np-gutter')).toContainText('zł');

  await page.locator('#npVarsBtn').click();
  await expect(page.locator('#npVarsPanel')).toHaveClass(/open/);
  await expect(page.locator('#npVarsGlobalChips')).toContainText('zł');
});

test('#7: klik AC na desktopie przywraca fokus polu #calcExpr', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop keyboard focus');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('123+456');
  await expect(page.locator('#calcResult')).toHaveText('579');
  // Przenieś fokus na inny przycisk, potem kliknij AC
  await page.locator('.calc-layout-toggle:visible').first().focus();
  await page.locator('.calc-btn[data-action="AC"]').click();
  const activeId = await page.evaluate(() => document.activeElement && document.activeElement.id);
  expect(activeId).toBe('calcExpr');
  await page.keyboard.type('0xff + 16');
  await expect(page.locator('#calcExpr')).toHaveValue('0xff + 16');
  await expect(page.locator('#calcResult')).toHaveText('271');
});

test('#8: Kroki otwierają nowe zadanie od góry (scrollTop = 0)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('lim n→∞ ((5n+7)/(5n-8))^n');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('body')).toHaveClass(/help-open/);
  const scroller = page.locator('.command-help-content');
  // Ustaw scrollTop (wymuś wystarczającą wysokość jeśli trzeba) i sprawdź czy faktycznie zescrollowane
  const scrolled = await scroller.evaluate((el) => {
    el.scrollTop = 300;
    return el.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(20);
  await page.locator('#commandHelpClose').click();
  await expect(page.locator('body')).not.toHaveClass(/help-open/);

  // Nowe zadanie → otwieramy Kroki → scrollTop musi wrócić na 0
  await page.locator('#calcExpr').fill('rozwiąż x^2 - 5x + 6 = 0');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('body')).toHaveClass(/help-open/);
  const afterScroll = await scroller.evaluate((el) => el.scrollTop);
  expect(afterScroll).toBe(0);
});

test('#13: popovery {} i ⋯ w Notatniku wzajemnie się zamykają', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Notatnik');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#notepadBtn').click();
  await page.locator('.np-text').fill('Cena: 100 zł');
  await expect(page.locator('#npVarsBtn')).toBeVisible();

  await page.locator('#npVarsBtn').click();
  await expect(page.locator('#npVarsPanel')).toHaveClass(/open/);
  await expect(page.locator('#npExportMenu')).toBeHidden();

  // Otwarcie ⋯ zamyka {}
  await page.locator('#npExportBtn').click();
  await expect(page.locator('#npExportMenu')).toBeVisible();
  await expect(page.locator('#npVarsPanel')).not.toHaveClass(/open/);

  // Otwarcie {} zamyka ⋯
  await page.locator('#npVarsBtn').click();
  await expect(page.locator('#npVarsPanel')).toHaveClass(/open/);
  await expect(page.locator('#npExportMenu')).toBeHidden();
});
