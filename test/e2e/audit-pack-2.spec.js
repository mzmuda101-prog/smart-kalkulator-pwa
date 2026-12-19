// @ts-check
// ============================================================
//  Audyt Paczka 2 (v1.08.54): regresje #9, #10, #12, #14, #15, #16
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function openTab(page, tabName) {
  const tab = page.locator(`.tab-btn[data-tab="${tabName}"]`);
  if (await tab.isVisible()) { await tab.click(); return; }
  await page.locator('#bottomNav [data-nav="tools"]').click();
  await page.locator(`#toolsSheet .tools-sheet-item[data-tab="${tabName}"]`).click();
}

test('#9: dymek Symbol nieoznaczony zawija się bez ucinania na 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#calcExpr').fill('lim x->0 sin(x)/x');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('body')).toHaveClass(/help-open/);
  await page.locator('#stepsView [data-formula="nieoznaczone"]').first().click();
  const pop = page.locator('#stepsView .steps-pop');
  await expect(pop).toBeVisible();
  const tex = pop.locator('.steps-pop-tex');
  await expect(tex).toBeVisible();
  const metrics = await tex.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const parts = [...el.querySelectorAll('.steps-tex-part')];
    const maxRight = parts.length ? Math.max(...parts.map((p) => p.getBoundingClientRect().right)) : el.scrollWidth + r.left;
    return { scrollW: el.scrollWidth, clientW: el.clientWidth, parts: parts.length, overflowRight: maxRight - r.right };
  });
  expect(metrics.parts).toBeGreaterThanOrEqual(7);
  expect(metrics.scrollW).toBeLessThanOrEqual(metrics.clientW + 2);
  expect(metrics.overflowRight).toBeLessThanOrEqual(2);
});

test('#10: pusty szablon ułamka □/□ rysuje widoczną kreskę ułamkową nad tłem licznika', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('.calc-btn').filter({ hasText: '□/□' }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('(□)/(□)');
  await expect(page.locator('#calcFormula .ML__frac-line')).toBeVisible();
  // [EN] na szerokim ekranie skala rysunku dojeżdża ~260 ms (_fitCalcFormula); po rozgrzewce MathLive (v1.08.65)
  //      pomiar trafiał w środek ruchu — sprawdzamy rysunek po dojechaniu
  await page.waitForFunction(() => !document.querySelector('#calcFormula .calc-formula-ink').getAnimations({ subtree: true }).length, null, { timeout: 3000 });
  const info = await page.evaluate(() => {
    const line = document.querySelector('#calcFormula .ML__frac-line');
    const lineWrap = line && line.parentElement;
    const slot = document.querySelector('#calcFormula .calc-slot--active');
    const lr = line ? line.getBoundingClientRect() : null;
    return {
      w: lr ? lr.width : 0,
      h: lr ? lr.height : 0,
      wrapZ: lineWrap ? parseInt(getComputedStyle(lineWrap).zIndex, 10) || 0 : 0,
      slotBg: slot ? getComputedStyle(slot).backgroundColor : '',
    };
  });
  expect(info.w).toBeGreaterThanOrEqual(12);
  expect(info.h).toBeGreaterThanOrEqual(0.8);
  expect(info.wrapZ).toBeGreaterThanOrEqual(2);
});

test('#12: powrót z hasła wybranego z wyszukiwarki Podręcznika przywraca wyniki wyszukiwania', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_HANDBOOK && !!window.MATM0_FORMULAS);
  await openTab(page, 'podrecznik');
  const view = page.locator('#hbView');
  // Najpierw wejdź w hasło z innego działu
  await view.getByRole('button', { name: /Równania i nierówności/ }).click();
  await view.getByRole('button', { name: /Delta \(wyróżnik\)/ }).click();
  await expect(view.locator('h2')).toHaveText('Delta (wyróżnik)');

  // Teraz wyszukaj „pochodna” i otwórz wynik
  await page.locator('#hbSearch').fill('pochodna');
  await view.getByRole('button', { name: /Pochodna iloczynu/ }).click();
  await expect(view.locator('h2')).toHaveText('Pochodna iloczynu');
  await expect(view.locator('.hb-back')).toContainText('pochodna');

  // Powrót przywraca zapytanie i listę wyników (nie cofa do Delty)
  await view.locator('.hb-back').click();
  await expect(page.locator('#hbSearch')).toHaveValue('pochodna');
  await expect(view.getByRole('button', { name: /Pochodna iloczynu/ })).toBeVisible();
  await expect(view.getByRole('button', { name: /Pochodna ilorazu/ })).toBeVisible();
});

test('#14: Notatnik Same wyniki zachowuje wyróżnienie nagłówków i zwija linie bez etykiety', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Notatnik');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#notepadBtn').click();
  await page.locator('.np-text').fill([
    '# Nocleg',
    'Nocleg: 3 * 180 zł',
    'Jedzenie 4 osoby po 65 zł',
    '@stawka: 180 zł',
    '@stawka * 16',
  ].join('\n'));
  await expect(page.locator('.np-gutter')).toContainText('2');

  // Włącz tryb Same wyniki
  await page.locator('#npExportBtn').click();
  await page.locator('#npFoldBtn').click();
  await expect(page.locator('#npEditor')).toHaveClass(/np-fold/);

  const rows = page.locator('.np-fold-row');
  await expect(rows).toHaveCount(5);
  // Nagłówek # Nocleg wyróżniony klasą i innym kolorem niż pozycja Nocleg
  await expect(rows.nth(0)).toHaveClass(/np-fold-heading/);
  await expect(rows.nth(1)).not.toHaveClass(/np-fold-heading/);
  const colors = await page.evaluate(() => {
    const r = document.querySelectorAll('.np-fold-row');
    return [getComputedStyle(r[0]).color, getComputedStyle(r[1]).color];
  });
  expect(colors[0]).not.toBe(colors[1]);
  // Linia smart bez dwukropka zwija się do etykiety
  await expect(rows.nth(2)).toHaveText('Jedzenie');
  // Linia czystego działania bez etykiety zwija się do „⋯”
  await expect(rows.nth(4)).toHaveClass(/np-fold-expr/);
  await expect(rows.nth(4)).toHaveText('⋯');
});

test('#15: etykieta długości całkowitej listwy nie koliduje ze środkowym punktem (900 mm)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'desktop/tablet Komenda');
  await page.addInitScript(() => {
    const orig = CanvasRenderingContext2D.prototype.fillText;
    window.__canvasTexts = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (this.canvas && this.canvas.id === 'graphCanvas') {
        window.__canvasTexts.push({ text: String(text), x: Number(x), y: Number(y) });
      }
      return orig.call(this, text, x, y, ...rest);
    };
  });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await openTab(page, 'komenda');
  const cmd = page.locator('#graphCommand');
  if (!(await cmd.isVisible())) await page.locator('#komendaInputCard > summary').click();
  await page.evaluate(() => { window.__canvasTexts = []; });
  await cmd.fill('x=1800/5 ,, m=50/50 ,, @edges ,, u=mm');
  await page.locator('#graphDrawBtn').click();
  await expect.poll(() => page.evaluate(() => (window.__canvasTexts || []).length)).toBeGreaterThan(0);
  const labels = await page.evaluate(() => window.__canvasTexts || []);
  const norm = (s) => s.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  const totalLbl = labels.find((l) => norm(l.text) === '1 800 mm');
  const midLbl = labels.find((l) => norm(l.text) === '900 mm');
  expect(totalLbl).toBeTruthy();
  expect(midLbl).toBeTruthy();
  // Pionowa separacja między etykietą długości całkowitej a środkowym punktem
  expect(Math.abs(totalLbl.y - midLbl.y)).toBeGreaterThanOrEqual(24);
});

test('#16: Warsztat zaokrągla wyniki do 2 miejsc, odmienia 1 warstwa i ma przyciski Kopiuj / Do notatki', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await openTab(page, 'warsztat');

  // Pokrycie: 11 / 3 * 1.1 = 4,033333... → 4,03; 1 warstwa (nie 1 warstw)
  const covDetails = page.locator('#wsCovResult').locator('xpath=ancestor::details[1]');
  if (!(await page.locator('#wsCovArea').isVisible())) await covDetails.locator('> summary').click();
  await page.locator('#wsCovArea').fill('11');
  await page.locator('#wsCovRate').fill('3');
  await page.locator('#wsCovLayers').fill('1');
  await page.locator('#wsCovWaste').fill('10');
  const covRes = page.locator('#wsCovResult');
  await expect(covRes).toContainText('4,03');
  await expect(covRes).not.toContainText('4,033');
  await expect(covRes).toContainText('1 warstwa');
  await expect(covRes).not.toContainText(/\b1 warstw\b/);

  // Przyciski Kopiuj i Do notatki widoczne i działają
  const actions = covDetails.locator('.ws-result-actions');
  await expect(actions).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Kopiuj' })).toBeVisible();
  const toNoteBtn = actions.getByRole('button', { name: 'Do notatki' });
  await expect(toNoteBtn).toBeVisible();
  await toNoteBtn.click();
  const saved = await page.evaluate(() => localStorage.getItem('matm0_notepads') || '');
  expect(saved).toContain('Pokrycie:');

  // Spadek: 2 / 100 → atan(0.02) = 1,145763... → 1,15 °
  const slDetails = page.locator('#wsSlResult').locator('xpath=ancestor::details[1]');
  if (!(await page.locator('#wsSlLength').isVisible())) await slDetails.locator('> summary').click();
  await page.locator('#wsSlLength').fill('100');
  await page.locator('#wsSlVar').fill('2');
  await expect(page.locator('#wsSlResult')).toContainText('1,15 °');
  await expect(page.locator('#wsSlResult')).not.toContainText('1,145');
});
