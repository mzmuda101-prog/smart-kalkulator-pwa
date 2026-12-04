// ============================================================
//  ANIMACJE NA SAFARI / WEBKIT: strażnik zgodności z Chromium
//  - <details class="command-panel|section-panel"> płynnie otwiera się i zamyka mimo braku interpolate-size
//  - .panel.active bez content-visibility:auto (brak znikania treści przy scrollu na iOS)
//  - .toast przy prefers-reduced-motion nie trzyma 200 ms opóźnienia visibility
//  - cursor-hint przy chowaniu nie odlatuje w lewy górny róg (-999, -999)
//  - .calc-loupe-box / .history-item / .np-note-item mają isolation:isolate (clip zaokrągleń w WebKit)
// ============================================================
const { test, expect, devices } = require('playwright/test');

test.use({ ...devices['iPhone 13'], browserName: 'webkit', serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'jeden przebieg WebKit wystarczy'));

test('WebKit: akordeon <details> płynnie rośnie i zwija się mimo braku interpolate-size', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#panel-calculator.active');
  // Przejdź do Komendy, gdzie żyje <details class="command-panel">
  await page.locator('#bottomNav [data-nav="tools"]').tap();
  await page.locator('#toolsSheet [data-tab="komenda"]').tap();
  const det = page.locator('#komendaInputCard');
  await expect(det).toBeVisible();
  // Upewnij się, że startujemy ze stanu zamkniętego
  await det.evaluate((el) => { el.open = false; });
  const hClosed = await det.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await det.locator('summary').click();
  await page.waitForTimeout(60);
  const hMidOpen = await det.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await page.waitForTimeout(260);
  const hOpen = await det.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(hOpen).toBeGreaterThan(hClosed + 30);
  expect(hMidOpen).toBeGreaterThan(hClosed + 5);
  expect(hMidOpen).toBeLessThan(hOpen - 5);

  await det.locator('summary').click();
  await page.waitForTimeout(60);
  const hMidClose = await det.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  await page.waitForTimeout(260);
  const hClosed2 = await det.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(hMidClose).toBeLessThan(hOpen - 5);
  expect(hMidClose).toBeGreaterThan(hClosed2 + 5);
  expect(await det.evaluate((el) => el.open)).toBe(false);
});

test('WebKit: panele, isolation:isolate, reduced-motion toast i brak odlotu cursor-hint', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#panel-calculator.active');

  const checks = await page.evaluate(() => {
    const panelCV = getComputedStyle(document.getElementById('panel-calculator')).contentVisibility;
    const lp = document.createElement('div');
    lp.className = 'calc-loupe-box';
    document.body.appendChild(lp);
    const loupeIso = getComputedStyle(lp).isolation;
    lp.remove();
    const cr = document.createElement('span');
    cr.className = 'calc-result-new calc-roll';
    document.body.appendChild(cr);
    const maskRepeat = getComputedStyle(cr).maskRepeat || getComputedStyle(cr).webkitMaskRepeat;
    cr.remove();
    return { panelCV, loupeIso, maskRepeat };
  });
  expect(checks.panelCV).not.toBe('auto');
  expect(checks.panelCV).not.toBe('hidden');
  expect(checks.loupeIso).toBe('isolate');
  expect(checks.maskRepeat).toBe('no-repeat');

  // prefers-reduced-motion: toast bez 200 ms opóźnienia visibility
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const toastTransition = await page.evaluate(() => getComputedStyle(document.getElementById('toast')).transition);
  expect(toastTransition).not.toContain('0.2s');

  // cursor-hint: przy ukryciu nie ucieka do (-999, -999)
  const hintAfterHide = await page.evaluate(async () => {
    const ch = document.getElementById('cursorHint');
    if (!ch || !window.MateuszCursorHint) return null;
    const btn = document.getElementById('calcExpr');
    const ctrl = window.MateuszCursorHint.createCursorHintController({ cursorHint: ch });
    ctrl.showProgrammatic({ anchorEl: btn, text: 'Test WebKit', autoHide: false });
    await new Promise((r) => requestAnimationFrame(r));
    const shownTr = ch.style.transform;
    ctrl.hideHint();
    await new Promise((r) => setTimeout(r, 80));
    return { shownTr, afterHideTr: ch.style.transform };
  });
  expect(hintAfterHide).not.toBeNull();
  expect(hintAfterHide.afterHideTr).toBe(hintAfterHide.shownTr);
  expect(hintAfterHide.afterHideTr).not.toContain('-999');
});
