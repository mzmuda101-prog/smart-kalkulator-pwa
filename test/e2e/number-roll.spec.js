// [PL] Toczenie cyfr poza głównym wynikiem: chipy Notatnika i kwoty rozpisania (pensja, VAT).
// textContent zostaje dokładnie wynikiem; dopisana linia i inna notatka nie toczą (cudza liczba).
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');
const H = require('./calc-ui.helpers.js');

// Czy w ciągu ~1 s po zmianie w selektorze pojawiła się kolumna toczenia (obserwator od razu).
async function rolledAfter(page, sel, change) {
  await page.evaluate((s) => {
    window.__rolled = false;
    // tylko NOWO dodane kolumny toczenia (stare, zakończone mogą zostać w chipie po ostatnim ułożeniu)
    window.__rollObs = new MutationObserver((recs) => {
      for (const r of recs) for (const n of r.addedNodes) {
        if (n.nodeType === 1 && n.closest(s) && (n.matches('.calc-roll-col') || n.querySelector('.calc-roll-col'))) window.__rolled = true;
      }
    });
    window.__rollObs.observe(document.body, { childList: true, subtree: true });
  }, sel);
  await change();
  await page.waitForTimeout(400);
  return page.evaluate(() => { window.__rollObs.disconnect(); return window.__rolled; });
}

test('Notatnik: zmieniona cena toczy się, dopisana linia nie', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'chleb: 12\nmleko: 4');
  const chip = page.locator('.np-gutter-row.np-has .np-res').first();
  await expect(chip).toHaveText('12');

  expect(await rolledAfter(page, '.np-gutter', () => NP.setNotepadText(page, 'chleb: 19\nmleko: 4'))).toBe(true);
  await expect(chip).toHaveText('19'); // textContent = dokładnie wynik
  await page.waitForTimeout(500); // poprzednie toczenie i jego kontynuacje przy ułożeniach kolumny się kończą

  expect(await rolledAfter(page, '.np-gutter', () => NP.setNotepadText(page, 'ser: 7\nchleb: 19\nmleko: 4'))).toBe(false);
});

test('Rozpisanie pensji: kwoty toczą się w miejscu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wiersze rozpisania widać na szerokim ekranie');
  await H.waitAppReady(page);
  await H.setExpression(page, 'pensja 7000');
  const rows = page.locator('#calcExplain .calc-explain-rows dd');
  await expect(rows.first()).toBeVisible();
  expect(await rolledAfter(page, '#calcExplain', () => H.setExpression(page, 'pensja 7500'))).toBe(true);
  await expect(rows.first()).toHaveText(/^7\s500,00 zł$/);
  // inne etykiety (VAT) = przebudowa bez toczenia
  expect(await rolledAfter(page, '#calcExplain', () => H.setExpression(page, '100 zł netto'))).toBe(false);
});

test('płynna szerokość: chip „razem” rośnie od starej szerokości, potem bez stylu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'a: 9\nb: 4\nrazem');
  await page.evaluate(() => {
    window.__widths = [];
    window.__wObs = new MutationObserver(() => {
      document.querySelectorAll('.np-gutter .np-res').forEach((c) => { if (c.style.width) window.__widths.push(parseFloat(c.style.width)); });
    });
    window.__wObs.observe(document.querySelector('.np-gutter'), { attributes: true, attributeFilter: ['style'], subtree: true, childList: true });
  });
  await NP.setNotepadText(page, 'a: 9999\nb: 4\nrazem');
  await page.waitForTimeout(500);
  const ws = await page.evaluate(() => { window.__wObs.disconnect(); return window.__widths; });
  expect(ws.length).toBeGreaterThan(1);
  expect(Math.max(...ws)).toBeGreaterThan(Math.min(...ws) + 5); // od wąskiej do szerokiej
  const left = await page.evaluate(() => [...document.querySelectorAll('.np-gutter .np-res')].map((c) => c.style.width).join(''));
  expect(left).toBe(''); // po animacji bez stylu
});

test('kolejne ułożenie kolumny w trakcie toczenia nie zaczyna animacji od nowa (nagranie 2026-11-30)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'a: 150 000\nb: 4');
  // zapisuj czas startu każdej animacji toczenia w kolumnie wyników
  await page.evaluate(() => {
    window.__starts = [];
    document.addEventListener('animationstart', (e) => {
      if (e.target.closest && e.target.closest('.np-gutter') && e.target.classList.contains('calc-roll-col')) {
        window.__starts.push({ t: performance.now(), d: getComputedStyle(e.target).animationDelay });
      }
    }, true);
  });
  await NP.setNotepadText(page, 'a: 120 000\nb: 4');
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => window.__starts);
  expect(st.length).toBeGreaterThan(0);
  // każde ponowne ułożenie (po pierwszym) startuje z ujemnym opóźnieniem — kontynuacja, nie restart
  expect(st.slice(1).every((x) => parseFloat(x.d) < 0)).toBe(true);
});

test('wynik główny: zmiana szerokości (520 → 520,5 → −479,5 → 520 zł) uruchamia poziomy FLIP cyfr i zachowuje textContent', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await H.waitAppReady(page);
  // 1. pierwsze obliczenie buduje klucze data-nf-k (i2, i1, i0)
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  await expect(page.locator('#calcResult [data-nf-k="i0"]')).toBeAttached();
  // 2. dodanie części ułamkowej przesuwa cyfry całkowite w lewo przez WAAPI FLIP
  await page.evaluate(() => {
    window.__flips = [];
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (kf, opt) {
      if (this.dataset && this.dataset.nfK) window.__flips.push({ k: this.dataset.nfK, kf, dur: opt && opt.duration, comp: opt && opt.composite });
      return orig.call(this, kf, opt);
    };
  });
  await H.setExpression(page, '65*8+0.5');
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  const flips = await page.evaluate(() => window.__flips);
  const i0 = flips.find((x) => x.k === 'i0');
  expect(i0).toBeTruthy();
  expect(i0.comp).toBe('accumulate');
  expect(i0.dur).toBeGreaterThanOrEqual(250);
  // 3. zmiana znaku i dodanie jednostki działają płynnie i zostawiają dokładny textContent
  await H.setExpression(page, '65*8+0.5-1000');
  await expect(page.locator('#calcResult')).toHaveText('-479,5');
  await expect(page.locator('#calcResult [data-nf-k="sign"]')).toHaveText('-');
  await H.setExpression(page, '65*8 zł');
  await expect(page.locator('#calcResult')).toHaveText(/^520,00\s*zł$/);
  await expect(page.locator('#calcResult [data-nf-k="suf0"]')).toBeAttached();
});

test('wynik główny: zmiana --nf-speed proporcjonalnie skaluje CSS i WAAPI FLIP, a reduced-motion wyłącza FLIP', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wystarczy raz na desktop');
  await H.waitAppReady(page);
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  await page.evaluate(() => {
    window.__flips = [];
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (kf, opt) {
      if (this.dataset && this.dataset.nfK) window.__flips.push({ k: this.dataset.nfK, dur: opt && opt.duration });
      return orig.call(this, kf, opt);
    };
    document.documentElement.style.setProperty('--nf-speed', '2'); // 2x szybciej → ~170 ms baza, ~162 ms FLIP
  });
  await H.setExpression(page, '65*8+0.5');
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  const fast = await page.evaluate(() => {
    const enter = document.querySelector('#calcResult .nf-enter');
    return {
      flipDur: (window.__flips.find((x) => x.k === 'i0') || {}).dur || 0,
      enterCss: enter ? parseFloat(getComputedStyle(enter).animationDuration) * 1000 : 0,
    };
  });
  expect(fast.flipDur).toBeGreaterThan(130); expect(fast.flipDur).toBeLessThan(190);
  expect(fast.enterCss).toBeGreaterThan(100); expect(fast.enterCss).toBeLessThan(160);
  // 2x wolniej (--nf-speed: 0.5) → ~680 ms baza, ~646 ms FLIP
  await page.evaluate(() => { window.__flips = []; document.documentElement.style.setProperty('--nf-speed', '0.5'); });
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  const slowDur = await page.evaluate(() => (window.__flips.find((x) => x.k === 'i0') || {}).dur || 0);
  expect(slowDur).toBeGreaterThan(580); expect(slowDur).toBeLessThan(700);
  // reduced-motion: zero WAAPI FLIP
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { window.__flips = []; });
  await H.setExpression(page, '65*8+0.5');
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  expect(await page.evaluate(() => window.__flips.length)).toBe(0);
});

test('Notatnik Łącznie: brak podwójnego toczenia po flowWidth i „!” zawsze z lewej bez ucinania cyfry (nagranie 2026-12-01)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Przychód: 124 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł');
  const total = page.locator('#npTotalVal');
  await expect(total).toHaveText(/154\s*000,00\s*zł/);
  // Zliczaj starty toczenia na #npTotalVal — zmiana szerokości (154 000 → 44 000) NIE może odpalić toczenia drugi raz po ~340 ms
  await page.evaluate(() => {
    window.__totStarts = [];
    document.addEventListener('animationstart', (e) => {
      if (e.target.closest && e.target.closest('#npTotalVal') && e.target.classList.contains('calc-roll-col')) {
        window.__totStarts.push(performance.now());
      }
    }, true);
  });
  await NP.setNotepadText(page, 'Przychód: 14 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł');
  await expect(total).toHaveText(/44\s*000,00\s*zł/);
  await page.waitForTimeout(650);
  const starts = await page.evaluate(() => window.__totStarts);
  expect(starts.length).toBeGreaterThan(0);
  // Wszystkie starty z jednego przejścia mieszczą się w 120 ms — brak powtórki po zakończeniu flowWidth (~340 ms)
  expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(120);
  // Wszystkie cyfry w „Łącznie” i chipach Notatnika stoją na tej samej linii bazowej (bez przesunięcia z overflow:clip)
  const npSpread = await page.evaluate(() => {
    const check = (root) => {
      const tops = [];
      root.querySelectorAll('.nf-ch, .nf-enter, .calc-roll-col').forEach((el) => {
        if (!/\d/.test(el.textContent || '')) return;
        const rng = document.createRange();
        rng.selectNodeContents(el);
        tops.push(rng.getBoundingClientRect().top);
      });
      return tops.length > 1 ? Math.max(...tops) - Math.min(...tops) : 0;
    };
    const tot = check(document.getElementById('npTotalVal'));
    const chip = document.querySelector('.np-gutter .np-res');
    return Math.max(tot, chip ? check(chip) : 0);
  });
  expect(npSpread).toBeLessThanOrEqual(0.5);

  // Pominięta linia (?): „!” z lewej (bez direction:rtl), bez .nf-w-in i bez ucięcia pierwszej cyfry „3” z 30 000,00 zł
  await NP.setNotepadText(page, 'Przychód: @brak + 5 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł');
  await expect(total).toHaveText(/30\s*000,00\s*zł/);
  const partialState = await page.evaluate(() => {
    const el = document.getElementById('npTotalVal');
    const cs = getComputedStyle(el);
    return {
      partial: el.classList.contains('np-res-partial'),
      dir: cs.direction,
      hasInnerWrap: !!el.querySelector('.nf-w-in'),
      overflow: el.scrollWidth - el.clientWidth,
    };
  });
  expect(partialState.partial).toBe(true);
  expect(partialState.dir).toBe('ltr');
  expect(partialState.hasInnerWrap).toBe(false);
  expect(partialState.overflow).toBeLessThanOrEqual(2);
});

test('Kalkulator: pierwsza cyfra nie toczy od 0, ułamek czeka aż całkowite odjadą, a 1-liniowy wynik nie ma lewej ściany', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await H.waitAppReady(page);
  // 1. Pierwsza cyfra z pustego ekranu (np. „6”) bez toczenia 0→6
  await page.evaluate(() => {
    window.__calcRolls = 0;
    document.addEventListener('animationstart', (e) => {
      if (e.target.closest && e.target.closest('#calcResult') && e.target.classList.contains('calc-roll-col')) window.__calcRolls++;
    }, true);
  });
  await H.setExpression(page, '6');
  await expect(page.locator('#calcResult')).toHaveText('6');
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => window.__calcRolls)).toBe(0);

  // 2. Całkowita → długi ułamek: nowe cyfry po przecinku dostają .nf-enter--delay (zero kolizji z przesuwającymi się całkowitymi)
  await H.setExpression(page, '65*9866');
  await expect(page.locator('#calcResult')).toHaveText(/641\s*290/);
  await H.setExpression(page, '65*9866/6');
  await expect(page.locator('#calcResult')).toHaveText(/106\s*881,666667/);
  const state = await page.evaluate(() => {
    const r = document.getElementById('calcResult');
    const delayed = r.querySelectorAll('.nf-enter--trail.nf-enter--delay').length;
    return { delayed, ox: getComputedStyle(r).overflowX };
  });
  expect(state.delayed).toBeGreaterThan(0);
  expect(state.ox).toBe('visible');

  // 3. Wszystkie cyfry (.nf-ch, .nf-enter, .calc-roll-col) po skończeniu animacji siedzą na TEJ SAMEJ linii bazowej (≤ 0.5 px)
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  await H.setExpression(page, '65*89');
  await expect(page.locator('#calcResult')).toHaveText(/5\s*785/);
  await page.waitForTimeout(450);
  const spread = await page.evaluate(() => {
    const r = document.getElementById('calcResult');
    const tops = [];
    r.querySelectorAll('.nf-ch, .nf-enter, .calc-roll-col').forEach((el) => {
      if (!/\d/.test(el.textContent || '')) return;
      const rng = document.createRange();
      rng.selectNodeContents(el);
      tops.push(rng.getBoundingClientRect().top);
    });
    return tops.length > 1 ? Math.max(...tops) - Math.min(...tops) : -1;
  });
  expect(spread).toBeGreaterThanOrEqual(0);
  expect(spread).toBeLessThanOrEqual(0.5);
});
