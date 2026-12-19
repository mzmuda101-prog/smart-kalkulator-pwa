// ============================================================
//  STRAŻNIK: dolny pasek w Notatniku na telefonie po schowaniu klawiatury.
//
//  Było (iPhone): otwarcie klawiatury w notatce chowało #bottomNav (body.kb-open),
//  ale po schowaniu klawiatury pasek nie wracał — bo:
//  1) SwiftKey / iOS potrafi schować klawiaturę bez focusout, wysyłając vv.resize
//     tylko w połowie animacji (bez końcowego resize po jej zakończeniu),
//  2) przy „Gotowe” (focusout) jedyny timer po 50 ms trafiał jeszcze w animację,
//  3) na Androidzie schowanie klawiatury nie zdejmuje fokusu z textarea, a fallback
//     trzymał kb-open tak długo, jak pole miało fokus,
//  4) wysokość .notepad-modal nie przeliczała się nad górną krawędzią #bottomNav.
//
//  Uruchom:  npx playwright test notepad-kb-bottom-nav --project=mobile
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

// Każdy scenariusz korzysta ze świeżej strony, więc mogą iść niezależnie.

// Instaluje sterowalny mock window.visualViewport na stronie, żeby wiernie odtworzyć
// animację klawiatury iOS/SwiftKey i Android (bez realnego sprzętu w CI).
async function installViewportHarness(page, opts = {}) {
  const vp = page.viewportSize() || { width: 390, height: 664 };
  await page.addInitScript(({ android, baseW, baseH }) => {
    if (android) {
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        configurable: true,
      });
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Linux armv8l',
        configurable: true,
      });
    }
    const state = {
      innerH: baseH,
      vvH: baseH,
      vvW: baseW,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
    };
    const listeners = { resize: new Set(), scroll: new Set() };
    const fakeVV = {
      get height() { return state.vvH; },
      get width() { return state.vvW; },
      get offsetTop() { return state.offsetTop; },
      get offsetLeft() { return state.offsetLeft; },
      get scale() { return state.scale; },
      get pageTop() { return state.offsetTop; },
      get pageLeft() { return state.offsetLeft; },
      addEventListener(type, fn) { if (listeners[type]) listeners[type].add(fn); },
      removeEventListener(type, fn) { if (listeners[type]) listeners[type].delete(fn); },
      dispatchEvent(ev) {
        const set = listeners[ev && ev.type];
        if (set) set.forEach((fn) => fn.call(fakeVV, ev));
        return true;
      },
    };
    Object.defineProperty(window, 'visualViewport', {
      get: () => fakeVV,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      get: () => state.innerH,
      configurable: true,
    });
    window.__kbHarness = {
      state,
      set(next, emit) {
        if (typeof next.vvH === 'number') state.vvH = next.vvH;
        if (typeof next.innerH === 'number') state.innerH = next.innerH;
        if (typeof next.offsetTop === 'number') state.offsetTop = next.offsetTop;
        if (typeof next.scale === 'number') state.scale = next.scale;
        for (const ev of emit || []) {
          if (ev === 'vv-resize') fakeVV.dispatchEvent(new Event('resize'));
          if (ev === 'vv-scroll') fakeVV.dispatchEvent(new Event('scroll'));
          if (ev === 'win-resize') window.dispatchEvent(new Event('resize'));
        }
      },
    };
  }, { android: !!opts.android, baseW: vp.width, baseH: vp.height });
  return { baseW: vp.width, baseH: vp.height, kbH: vp.height - 300, midH: vp.height - 180 };
}

async function expectBottomNavVisibleAndClickable(page) {
  await expect(page.locator('body')).not.toHaveClass(/\bkb-open\b/);
  const nav = page.locator('#bottomNav');
  await expect(nav).toBeVisible();
  const geom = await page.evaluate(() => {
    const modal = document.getElementById('notepadModal').getBoundingClientRect();
    const navEl = document.getElementById('bottomNav');
    const navRect = navEl.getBoundingClientRect();
    const calcBtn = navEl.querySelector('[data-nav="calc"]');
    const btnRect = calcBtn.getBoundingClientRect();
    const hit = document.elementFromPoint(btnRect.left + btnRect.width / 2, btnRect.top + btnRect.height / 2);
    return {
      modalBottom: Math.round(modal.bottom),
      navTop: Math.round(navRect.top),
      navHeight: Math.round(navRect.height),
      hitInsideNav: !!(hit && navEl.contains(hit)),
    };
  });
  expect(geom.navHeight, 'dolny pasek ma niezerową wysokość').toBeGreaterThan(40);
  expect(geom.modalBottom, 'notatnik nie może zasłaniać dolnego paska').toBeLessThanOrEqual(geom.navTop + 1);
  expect(geom.hitInsideNav, 'przycisk Licz na dolnym pasku musi być klikalny (nie zasłonięty)').toBe(true);
}

test('iPhone / SwiftKey: po schowaniu klawiatury bez focusout i bez końcowego vv.resize dolny pasek wraca', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'dolny pasek jest tylko na telefonie');
  const { baseH, kbH, midH } = await installViewportHarness(page, { android: false });
  await NP.waitAppReady(page);

  await page.locator('#bottomNav [data-nav="notes"]').click();
  const ta = page.locator('body.notepad-open textarea.np-text');
  await expect(ta).toBeVisible();

  // Otwieramy klawiaturę: fokus w polu + skurczenie visualViewport (jak na iPhonie).
  await ta.click();
  await page.evaluate((h) => {
    window.__kbHarness.set({ vvH: h }, ['vv-resize']);
  }, kbH);
  await expect(page.locator('body')).toHaveClass(/\bkb-open\b/);
  await expect(page.locator('#bottomNav')).toBeHidden();

  // Chowamy klawiaturę jak SwiftKey/iOS: bez focusout; vv.resize wpada tylko w połowie animacji,
  // a końcowy powrót vvH do pełnej wysokości następuje 120 ms później bez kolejnego zdarzenia.
  await page.evaluate(({ mid, full }) => {
    window.__kbHarness.set({ vvH: mid }, ['vv-resize']);
    setTimeout(() => {
      window.__kbHarness.set({ vvH: full, offsetTop: 0 }, []);
    }, 120);
  }, { mid: midH, full: baseH });

  await expect.poll(
    () => page.evaluate(() => document.body.classList.contains('kb-open')),
    { timeout: 1500, message: 'kb-open powinno zejść po zakończeniu animacji chowania klawiatury' },
  ).toBe(false);

  await expectBottomNavVisibleAndClickable(page);

  // Kliknięcie „Licz” naprawdę wyprowadza z notatki.
  await page.locator('#bottomNav [data-nav="calc"]').click();
  await page.waitForFunction(() => !document.body.classList.contains('notepad-open'));
});

test('iPhone: po „Gotowe” (focusout), gdy visualViewport wraca dopiero po 220 ms bez końcowego resize, pasek wraca bez zasłaniania', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'dolny pasek jest tylko na telefonie');
  const { baseH, kbH } = await installViewportHarness(page, { android: false });
  await NP.waitAppReady(page);

  await page.locator('#bottomNav [data-nav="notes"]').click();
  const ta = page.locator('body.notepad-open textarea.np-text');
  await expect(ta).toBeVisible();

  await ta.click();
  await page.evaluate((h) => {
    window.__kbHarness.set({ vvH: h }, ['vv-resize']);
  }, kbH);
  await expect(page.locator('body')).toHaveClass(/\bkb-open\b/);

  // Użytkownik stuka „Gotowe”: blur natychmiast, ale animacja zjeżdżania klawiatury trwa 220 ms
  // i nie wysyła końcowego vv.resize.
  await page.evaluate((full) => {
    document.querySelector('textarea.np-text').blur();
    setTimeout(() => {
      window.__kbHarness.set({ vvH: full, offsetTop: 0 }, []);
    }, 220);
  }, baseH);

  // klawiatura zjeżdża timerem 220 ms — ponawiamy sprawdzenie do skutku zamiast stałej pauzy
  await expect(async () => { await expectBottomNavVisibleAndClickable(page); }).toPass();
});

test('Android (resizes-content): schowanie klawiatury bez blur przywraca dolny pasek', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'dolny pasek jest tylko na telefonie');
  const { baseH, kbH } = await installViewportHarness(page, { android: true });
  await NP.waitAppReady(page);

  await page.locator('#bottomNav [data-nav="notes"]').click();
  const ta = page.locator('body.notepad-open textarea.np-text');
  await expect(ta).toBeVisible();

  // Otwarcie klawiatury na Androidzie w trybie resizes-content: maleją razem innerHeight i vv.height.
  await ta.click();
  await page.evaluate((h) => {
    window.__kbHarness.set({ innerH: h, vvH: h }, ['win-resize', 'vv-resize']);
  }, kbH);
  await expect(page.locator('body')).toHaveClass(/\bkb-open\b/);
  await expect(page.locator('#bottomNav')).toBeHidden();

  // Schowanie klawiatury przyciskiem Wstecz: fokus ZOSTAJE w textarea, ale ekran wraca do pełnej wysokości.
  await page.evaluate((full) => {
    window.__kbHarness.set({ innerH: full, vvH: full, offsetTop: 0 }, ['win-resize', 'vv-resize']);
  }, baseH);

  await expect.poll(
    () => page.evaluate(() => ({
      focused: document.activeElement === document.querySelector('textarea.np-text'),
      kbOpen: document.body.classList.contains('kb-open'),
    })),
    { timeout: 1500 },
  ).toEqual({ focused: true, kbOpen: false });

  await expectBottomNavVisibleAndClickable(page);
});
