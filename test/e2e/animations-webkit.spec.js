// ============================================================
//  ANIMACJE NA SAFARI / WEBKIT: strażnik zgodności z Chromium
//  - <details class="command-panel|section-panel"> płynnie otwiera się i zamyka mimo braku interpolate-size
//  - .panel.active bez content-visibility:auto (brak znikania treści przy scrollu na iOS)
//  - .toast przy prefers-reduced-motion nie trzyma 200 ms opóźnienia visibility
//  - cursor-hint przy chowaniu nie odlatuje w lewy górny róg (-999, -999)
//  - .calc-loupe-box / .history-item / .np-note-item mają isolation:isolate (clip zaokrągleń w WebKit)
// ============================================================
const { test, expect, devices } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ ...devices['iPhone 13'], browserName: 'webkit', serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'jeden przebieg WebKit wystarczy'));

test('WebKit: akordeon <details> płynnie rośnie i zwija się mimo braku interpolate-size', async ({ page }) => {
  test.skip(process.platform === 'linux', 'WebKit na Linuksie (build Playwrighta) to nie Safari: ten test sprawdza zachowanie Safari (macOS/iOS), więc leci na macOS (job `webkit` w CI), a nie na ubuntu');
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
  // Wysokość próbkowana co klatkę (nie po stałych 60 ms): pod obciążeniem timery spóźniają się i stały odstęp łapał już koniec animacji.
  const frames = (toggle) => det.evaluate((el, doToggle) => new Promise((resolve) => {
    const hs = [];
    const h = () => Math.round(el.getBoundingClientRect().height);
    if (doToggle) el.querySelector('summary').click();
    const t0 = performance.now();
    const tick = () => {
      hs.push(h());
      if (performance.now() - t0 < 700) requestAnimationFrame(tick); else resolve(hs);
    };
    requestAnimationFrame(tick);
  }), toggle);
  const opening = await frames(true);
  const hOpen = opening[opening.length - 1];
  expect(hOpen).toBeGreaterThan(hClosed + 30);
  expect(opening.some((x) => x > hClosed + 5 && x < hOpen - 5), 'otwieranie: brak klatek pośrednich ' + opening.join(',')).toBe(true);

  const closing = await frames(true);
  const hClosed2 = closing[closing.length - 1];
  expect(closing.some((x) => x < hOpen - 5 && x > hClosed2 + 5), 'zamykanie: brak klatek pośrednich ' + closing.join(',')).toBe(true);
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

test('WebKit: zakładki Wzory — clip-path bez znikającego tekstu, 0 przebudowy DOM i 0 reflow w locie', async ({ page }) => {
  test.skip(process.platform === 'linux', 'WebKit na Linuksie (build Playwrighta) to nie Safari: ten test sprawdza zachowanie Safari (macOS/iOS), więc leci na macOS (job `webkit` w CI), a nie na ubuntu');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
  await page.locator('.calc-keys-toggle:visible').first().tap();
  await page.waitForSelector('#calcGrid .calc-kb-tabs-active');
  await settle(page);

  await page.evaluate(() => {
    window.__wzAdded = 0;
    window.__wzRemoved = 0;
    window.__wzCardMut = 0;
    new MutationObserver((list) => {
      for (const m of list) { window.__wzAdded += m.addedNodes.length; window.__wzRemoved += m.removedNodes.length; }
    }).observe(document.getElementById('calcGrid'), { childList: true, subtree: true });
    const card = document.querySelector('#panel-calculator .card');
    if (card) new MutationObserver((list) => { window.__wzCardMut += list.length; })
      .observe(card, { attributes: true, attributeFilter: ['style'] });
  });

  const clipStart = await page.evaluate(() => getComputedStyle(document.querySelector('.calc-kb-tabs-active')).clipPath);
  // Środek ruchu łapiemy deterministycznie, nie próbkowaniem klatek: na obciążonym runnerze macOS rAF potrafi nie odpalić ani razu
  // w ciągu całego przejścia 260 ms i „klatki pośredniej” nie było (porażki w CI). Gdy tylko startuje przejście clip-path, zatrzymujemy je
  // w połowie czasu, robimy migawkę stanu DOM i dopiero wtedy kończymy — wynik nie zależy od szybkości maszyny.
  await page.evaluate(() => {
    window.__wzMid = null;
    document.addEventListener('transitionrun', (e) => {
      if (window.__wzMid || e.propertyName !== 'clip-path' || !e.target.classList.contains('calc-kb-tabs-active')) return;
      const tr = e.target.getAnimations().find((a) => a.transitionProperty === 'clip-path');
      if (!tr) return;
      tr.pause();
      tr.currentTime = tr.effect.getComputedTiming().duration / 2;
      const pages = Array.from(document.querySelectorAll('.calc-kb-page'));
      window.__wzMid = {
        clipPath: getComputedStyle(e.target).clipPath,
        leaving: pages.filter((p) => p.classList.contains('is-leaving')).length,
        active: pages.filter((p) => p.classList.contains('calc-kb-keys')).length,
        added: window.__wzAdded, removed: window.__wzRemoved, cardMut: window.__wzCardMut,
      };
      tr.finish();
    }, true);
  });
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="trig"]').tap();
  await page.waitForFunction(() => window.__wzMid !== null);
  await settle(page);
  const clipEnd = await page.evaluate(() => getComputedStyle(document.querySelector('.calc-kb-tabs-active')).clipPath);
  const mid = await page.evaluate(() => window.__wzMid);
  expect(mid.clipPath !== clipStart && mid.clipPath !== clipEnd, 'brak klatki pośredniej clip-path: ' + JSON.stringify({ clipStart, mid: mid.clipPath, clipEnd })).toBe(true);
  expect(mid.leaving).toBe(1);
  expect(mid.active).toBe(1);
  expect(mid.added).toBe(0);
  expect(mid.removed).toBe(0);
  expect(mid.cardMut).toBe(0);

  // Szybkie przerywanie w locie nie zostawia przyklejonych warstw ani is-leaving
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="calc"]').tap();
  // pauza celowa: przerywanie w locie: 50 ms między stuknięciami jest scenariuszem
  await page.waitForTimeout(50);
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="fn"]').tap();
  // pauza celowa: przerywanie w locie: 50 ms między stuknięciami jest scenariuszem
  await page.waitForTimeout(50);
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="basic"]').tap();
  await settle(page);
  const after = await page.evaluate(() => {
    const pages = Array.from(document.querySelectorAll('.calc-kb-page'));
    return {
      activePage: pages.find((p) => p.classList.contains('calc-kb-keys'))?.dataset.kbPage,
      leaving: pages.filter((p) => p.classList.contains('is-leaving')).length,
      willChangeStuck: pages.filter((p) => p.style.willChange !== '').length,
      overflow: document.documentElement.scrollWidth > innerWidth,
      added: window.__wzAdded,
      removed: window.__wzRemoved,
    };
  });
  expect(after).toEqual({ activePage: 'basic', leaving: 0, willChangeStuck: 0, overflow: false, added: 0, removed: 0 });

  // Tryb ciemny: napis pod spodem pozostaje czytelny (nie ciemnieje przed dojazdem pigułki)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const darkColors = await page.evaluate(() => ({
    tab: getComputedStyle(document.querySelector('.calc-kb-tab.is-active')).color,
    pill: getComputedStyle(document.querySelector('.calc-kb-tabs-active')).color,
  }));
  expect(darkColors.tab).not.toBe(darkColors.pill);
});

test('WebKit: podświetlenie klocka nie miga, nowe cyfry wchodzą miękko (.ff-ch), a kreski i ograniczniki (√, (), |…|, {) płynnie się rozciągają', async ({ page }) => {
  test.skip(process.platform === 'linux', 'WebKit na Linuksie (build Playwrighta) to nie Safari: ten test sprawdza zachowanie Safari (macOS/iOS), więc leci na macOS (job `webkit` w CI), a nie na ubuntu');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_TEX && !!document.querySelector('.calc-keys-toggle'));
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForSelector('#calcGrid .calc-kb-keys');

  const btn = (txt) => page.locator('#calcGrid .calc-kb-keys .calc-btn', {
    has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + txt.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }),
  }).first();
  const util = (id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');

  await btn('√□').tap();
  await btn('6').tap();
  await page.waitForSelector('#calcFormula [data-scope="rad"].is-active-scope');

  // Szybka seria cyfr: brak migania podświetlenia, stały kursor, miękkie wejście nowej cyfry (.ff-ch) i czas 240–340 ms na kresce √
  for (const d of ['4', '4', '6', '4', '6']) {
    // animacje .ff-ch i kreski √ trwają ułamek sekundy: stan łapiemy w chwili wstawienia węzła (MutationObserver), a nie po stuknięciu,
    // bo na wolnym runnerze odczyt po tap() przychodzi, gdy animacja już się skończyła
    await page.evaluate(() => {
      window.__ffRec = [];
      if (window.__ffObs) window.__ffObs.disconnect();
      window.__ffObs = new MutationObserver(() => {
        const ffCh = document.querySelector('#calcFormula .ff-ch');
        const line = document.querySelector('#calcFormula .ML__sqrt-line');
        const la = line ? line.getAnimations() : [];
        const caret = document.querySelector('#calcFormula .calc-caret');
        window.__ffRec.push({
          typing: !!(caret && caret.classList.contains('is-typing')),
          ffChAnim: !!(ffCh && ffCh.getAnimations().length > 0),
          dur: la.length && la[0].effect ? Number(la[0].effect.getTiming().duration) : 0,
        });
      });
      window.__ffObs.observe(document.getElementById('calcFormula'), { childList: true, subtree: true, attributes: true });
    });
    await btn(d).tap();
    const rec = await page.evaluate(() => window.__ffRec);
    expect(rec.some((r) => r.ffChAnim), 'cyfra ' + d + ': brak animacji .ff-ch ' + JSON.stringify(rec)).toBe(true);
    expect(rec.some((r) => r.dur >= 240 && r.dur <= 340), 'cyfra ' + d + ': czas kreski √ poza 240–340 ms ' + JSON.stringify(rec)).toBe(true);
    // is-typing trwa 550 ms od wpisania cyfry, więc też z chwili zmiany (na wolnym macOS w CI odczyt po tap() przychodził już po niej)
    expect(rec.some((r) => r.typing), 'cyfra ' + d + ': kursor nie świeci stale podczas wpisywania ' + JSON.stringify(rec)).toBe(true);
    const st = await page.evaluate(() => {
      const sc = document.querySelector('#calcFormula [data-scope="rad"].is-active-scope');
      const line = document.querySelector('#calcFormula .ML__sqrt-line');
      const caret = document.querySelector('#calcFormula .calc-caret');
      const ffCh = document.querySelector('#calcFormula .ff-ch');
      const lineAnims = line ? line.getAnimations() : [];
      const dur = lineAnims.length && lineAnims[0].effect ? Number(lineAnims[0].effect.getTiming().duration) : 0;
      const bg = sc ? getComputedStyle(sc).backgroundColor : '';
      return {
        hasScope: !!sc,
        scopeAnims: sc ? sc.getAnimations().length : -1,
        bgNonZero: !!(bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent'),
        caretVisible: !!(caret && !caret.hidden && getComputedStyle(caret).opacity === '1'),
        ffChAnim: !!(ffCh && ffCh.getAnimations().length > 0),
        lineDuration: dur,
      };
    });
    expect(st.hasScope).toBe(true);
    expect(st.scopeAnims).toBe(0);
    expect(st.bgNonZero).toBe(true);
    expect(st.caretVisible).toBe(true);
  }

  // Po zakończeniu wejścia tymczasowy span .ff-ch sam znika (czysty DOM MathLive)
  await expect(page.locator('#calcFormula .ff-ch')).toHaveCount(0);

  // Wyjście strzałką → poza pierwiastek zdejmuje podświetlenie
  await util('right').tap();
  await expect(page.locator('#calcFormula [data-scope].is-active-scope')).toHaveCount(0);

  // Rozciąganie pionowe znaków strukturalnych: (□) → ((□)/(□)) rozciąga oba nawiasy, √(□) → √((□)/(□)) rozciąga znak √
  await util('ac').tap();
  await btn('(□)').tap();
  await btn('2').tap();
  await settle(page);
  // rozciąganie trwa ułamek sekundy: flagi animacji łapiemy w chwili zmiany DOM (MutationObserver), nie po stuknięciu
  const watch = () => page.evaluate(() => {
    window.__stretch = { open: false, close: false, sign: false };
    if (window.__stretchObs) window.__stretchObs.disconnect();
    window.__stretchObs = new MutationObserver(() => {
      const f = document.getElementById('calcFormula');
      const anim = (sel) => [...f.querySelectorAll(sel)].some((e) => e.getAnimations().length > 0);
      if (anim('.ML__open:not(.ML__nulldelimiter)')) window.__stretch.open = true;
      if (anim('.ML__close:not(.ML__nulldelimiter)')) window.__stretch.close = true;
      if (anim('.ML__sqrt-sign')) window.__stretch.sign = true;
    });
    window.__stretchObs.observe(document.getElementById('calcFormula'), { childList: true, subtree: true, attributes: true });
  });
  await watch();
  await btn('□/□').tap();
  const parenAnim = await page.evaluate(() => ({ open: window.__stretch.open, close: window.__stretch.close }));
  expect(parenAnim).toEqual({ open: true, close: true });

  await util('ac').tap();
  await btn('√□').tap();
  await btn('2').tap();
  await settle(page);
  await watch();
  await btn('□/□').tap();
  const sqrtSignAnim = await page.evaluate(() => window.__stretch.sign);
  expect(sqrtSignAnim).toBe(true);
});
