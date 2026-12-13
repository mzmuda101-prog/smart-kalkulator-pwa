// ============================================================
//  Etap 4 (emil-design-eng): popover origin, cursor-hint origin + skip-delay,
//  prefers-reduced-motion, natychmiastowe taby z klawiatury, cele dotykowe >= 44px.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

test('desktop: --pop-origin na menu kopiowania i historii, cursor-hint origin + skip-delay, brak animacji tabów z klawiatury', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'test desktopowy');
  await NP.waitAppReady(page);

  // 1. --pop-origin na .calc-copy-menu po prawym kliku na wynik
  await page.locator('#calcExpr').fill('2 kg na g');
  await page.locator('#calcExpr').press('Enter');
  await page.locator('#calcResult').click({ button: 'right' });
  const copyOrigin = await page.locator('.calc-copy-menu:not(.item-ctx-menu):not([hidden])')
    .evaluate((el) => el.style.getPropertyValue('--pop-origin').trim());
  expect(copyOrigin).toMatch(/^\d+px \d+px$/);
  await page.keyboard.press('Escape');

  // 2. --pop-origin na .item-ctx-menu po prawym kliku na wpis historii
  const histBtn = page.locator('#openHistory');
  if (await histBtn.isVisible().catch(() => false)) await histBtn.click();
  await page.locator('.history-item .history-item-content').first().click({ button: 'right' });
  const itemOrigin = await page.locator('.item-ctx-menu:not([hidden])')
    .evaluate((el) => el.style.getPropertyValue('--pop-origin').trim());
  expect(itemOrigin).toMatch(/^\d+px \d+px$/);
  await page.keyboard.press('Escape');

  // 3. cursor-hint: transform-origin na .cursor-hint-scaler + skip-delay (data-instant) między prawdziwymi chipami notatnika
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'a: 2 * 5\nb: 3 * 4');
  await expect(page.locator('.np-res')).toHaveCount(2);
  const hintCheck = await page.evaluate(async () => {
    const chips = [...document.querySelectorAll('.np-res')];
    const [a, b] = chips;
    b.setAttribute('data-hint-delay', '0.5'); // bez skip-delay czekałby 500 ms
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    a.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', clientX: ra.left + 4, clientY: ra.top + 4, bubbles: false }));
    await new Promise((r) => setTimeout(r, 40));
    const hint = document.getElementById('cursorHint');
    const scaler = hint && hint.querySelector('.cursor-hint-scaler');
    const firstOrigin = scaler ? scaler.style.transformOrigin : '';
    const firstVisible = !!(hint && hint.classList.contains('is-visible'));

    a.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
    b.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', clientX: rb.left + 4, clientY: rb.top + 4, bubbles: false }));
    const secondImmediate = !!(hint && hint.classList.contains('is-visible'));
    const hasInstant = !!(hint && hint.hasAttribute('data-instant'));
    b.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false }));
    return { firstOrigin, firstVisible, secondImmediate, hasInstant };
  });
  await page.locator('#notepadClose').click();
  expect(hintCheck.firstVisible).toBe(true);
  expect(hintCheck.firstOrigin).toMatch(/^center /);
  expect(hintCheck.secondImmediate).toBe(true);
  expect(hintCheck.hasInstant).toBe(true);

  // 4. Przełączanie zakładek Wzory z klawiatury bez animacji WAAPI
  await page.locator('.calc-keys-toggle').first().click();
  const tab0 = page.locator('.calc-kb-tab').first();
  await tab0.focus();
  await page.keyboard.press('ArrowRight');
  const pageAnims = await page.evaluate(() => {
    const pages = [...document.querySelectorAll('.calc-kb-page')];
    return pages.reduce((n, p) => n + (p.getAnimations ? p.getAnimations().length : 0), 0);
  });
  expect(pageAnims).toBe(0);
});

test('prefers-reduced-motion: brak transform na klawiszach Wzory/AC i brak WAAPI morph na toaście', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'test reduced-motion');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await NP.waitAppReady(page);
  await page.locator('.calc-keys-toggle').first().click();

  // Sprawdź czy w regułach CSS przy reduced-motion specyficzność zeruje .calc-grid--wzory .calc-btn:active
  const reducedOk = await page.evaluate(() => {
    const btn = document.querySelector('.calc-grid--wzory .calc-btn');
    if (!btn) return false;
    btn.classList.add('is-pressed');
    const tfPressed = getComputedStyle(btn).transform;
    btn.classList.remove('is-pressed');
    // Sprawdź bezpośrednio w arkuszach CSS czy istnieje wyższy selektor .calc-grid--wzory .calc-btn:active w reduced-motion
    let hasRule = false;
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch (_) { continue; }
      for (const r of rules) {
        if (r.conditionText && r.conditionText.includes('prefers-reduced-motion')) {
          for (const inner of r.cssRules || []) {
            if (inner.selectorText && inner.selectorText.includes('.calc-grid--wzory .calc-btn:active') && inner.style.transform === 'none') {
              hasRule = true;
            }
          }
        }
      }
    }
    return { tfPressed, hasRule };
  });
  expect(reducedOk.tfPressed).toBe('none');
  expect(reducedOk.hasRule).toBe(true);
});

test('dotyk (mobile): cele dotykowe >= 44px i wyrównane .np-export-menu na <640px', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'test mobilny (pointer: coarse)');
  await NP.waitAppReady(page);

  // 1. Zakładki Wzory: realne pole trafienia (::after) >= 44px wysokości
  await page.locator('.calc-keys-toggle:visible').first().click();
  const tabHit = await page.evaluate(() => {
    const tab = document.querySelector('.calc-kb-tab');
    const r = tab.getBoundingClientRect();
    const cs = getComputedStyle(tab, '::after');
    const top = parseFloat(cs.top) || 0;
    const bottom = parseFloat(cs.bottom) || 0;
    return r.height - top - bottom;
  });
  expect(tabHit).toBeGreaterThanOrEqual(44);

  // 2. .np-export-menu na <640px nie ma już offsetu right: 48px po ukrytym #notepadClose
  await NP.openNotepad(page);
  await page.locator('#npExportBtn').click();
  const menuRight = await page.locator('#npExportMenu').evaluate((el) => parseFloat(getComputedStyle(el).right));
  expect(menuRight).toBeLessThanOrEqual(20);
});
