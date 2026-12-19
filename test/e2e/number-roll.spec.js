// [PL] Oficjalny NumberFlow (js/vendor/number-flow.js + js/nf-bridge.js):
//      kalkulator główny, sąsiedzi (Kroki, ≈), chipy Notatnika, pasek Łącznie i rozpisanie pensji.
//      textContent zostaje dokładnie wynikiem; dopisana linia i historia nie toczą cudzej liczby.
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const NP = require('./notepad-caret.helpers.js');
const H = require('./calc-ui.helpers.js');

// Czy w ciągu ~500 ms po zmianie w selektorze odpalił oficjalny <number-flow> (event animationsstart).
async function nfAnimatedAfter(page, sel, change) {
  await page.evaluate((s) => {
    window.__nfStarts = [];
    window.__nfHandler = (e) => {
      if (e.target && e.target.tagName === 'NUMBER-FLOW' && e.target.closest && e.target.closest(s)) {
        window.__nfStarts.push(performance.now());
      }
    };
    document.addEventListener('animationsstart', window.__nfHandler, true);
  }, sel);
  await change();
  // pauza celowa: okno zbierania startów animacji (animationsstart) — liczymy, ile ich było, więc czas jest przedmiotem
  await page.waitForTimeout(450);
  return page.evaluate(() => {
    document.removeEventListener('animationsstart', window.__nfHandler, true);
    return window.__nfStarts;
  });
}

test('Notatnik: zmieniona cena toczy się w miejscu, dopisana linia nie', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'chleb: 12\nmleko: 4');
  const chip = page.locator('.np-gutter-row.np-has .np-res').first();
  await expect(chip).toHaveText('12');

  const starts = await nfAnimatedAfter(page, '.np-gutter', () => NP.setNotepadText(page, 'chleb: 19\nmleko: 4'));
  expect(starts.length).toBeGreaterThan(0);
  await expect(chip).toHaveText('19'); // textContent = dokładnie wynik
  await settle(page);

  const afterInsert = await nfAnimatedAfter(page, '.np-gutter', () => NP.setNotepadText(page, 'ser: 7\nchleb: 19\nmleko: 4'));
  expect(afterInsert.length).toBe(0);
});

test('Rozpisanie pensji: kwoty toczą się w miejscu przez oficjalny NumberFlow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wiersze rozpisania widać na szerokim ekranie');
  await H.waitAppReady(page);
  await H.setExpression(page, 'pensja 7000');
  const rows = page.locator('#calcExplain .calc-explain-rows dd');
  await expect(rows.first()).toBeVisible();
  const starts = await nfAnimatedAfter(page, '#calcExplain', () => H.setExpression(page, 'pensja 7500'));
  expect(starts.length).toBeGreaterThan(0);
  await expect(rows.first()).toHaveText(/^7\s500,00 zł$/);
  // inne etykiety (VAT) = przebudowa bez toczenia
  const vatStarts = await nfAnimatedAfter(page, '#calcExplain', () => H.setExpression(page, '100 zł netto'));
  expect(vatStarts.length).toBe(0);
});

test('płynna szerokość: chip „razem” rośnie płynnie i sprząta inline width', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'a: 9\nb: 4\nrazem');
  const sumChip = page.locator('.np-gutter-row.np-total .np-res');
  await expect(sumChip).toHaveText('13');
  const wBefore = await sumChip.evaluate((el) => el.getBoundingClientRect().width);
  await NP.setNotepadText(page, 'a: 9999\nb: 4\nrazem');
  await expect(sumChip).toHaveText(/10\s*003/);
  await settle(page);
  const after = await sumChip.evaluate((el) => ({ w: el.getBoundingClientRect().width, inlineW: el.style.width }));
  expect(after.w).toBeGreaterThan(wBefore + 10);
  expect(after.inlineW).toBe(''); // po animacji bez stylu
});

test('Notatnik Łącznie: brak podwójnego toczenia, „!” z lewej bez ucinania i zsynchronizowane wiersze (nagranie 2026-12-01)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Przychód: 124 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł');
  const total = page.locator('#npTotalVal');
  await expect(total).toHaveText(/154\s*000,00\s*zł/);

  const starts = await nfAnimatedAfter(page, '#npTotalVal', () =>
    NP.setNotepadText(page, 'Przychód: 14 000 zł\nKoszty: 20 000 zł\nSkładki: 10 000 zł')
  );
  await expect(total).toHaveText(/44\s*000,00\s*zł/);
  // pauza celowa: zero powtórki animacji po 340 ms — sprawdzamy brak zdarzenia po czasie
  await page.waitForTimeout(400);
  // Dokładnie jeden start animacji — ZERO powtórki po 340 ms
  expect(starts.length).toBe(1);

  // Pominięta linia (?): „!” po lewej (ltr), bez .nf-w-in i bez ucięcia cyfry „3”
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

test('Kalkulator: oficjalny NumberFlow na 520 → 520,5 → -479,5 → 520 zł oraz uprość √89 → √898 → √8985 z płynnym „Kroki”', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' && testInfo.project.name !== 'mobile', 'desktop + telefon wystarczą');
  await H.waitAppReady(page);
  // 1. Pierwsza cyfra z pustego ekranu nie toczy się od 0, a przejście tekst → <number-flow> przy odejmowaniu ma 0 px skoku wysokości
  const firstStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, '500'));
  await expect(page.locator('#calcResult')).toHaveText('500');
  expect(firstStarts.length).toBe(0);
  const plainBox = await page.locator('#calcResult').boundingBox();
  const plainRow = await page.locator('.calc-result-row').boundingBox();
  await H.setExpression(page, '500-2');
  await expect(page.locator('#calcResult')).toHaveText('498');
  await expect(page.locator('#calcResult number-flow')).toBeAttached();
  const nfBox = await page.locator('#calcResult').boundingBox();
  const nfRow = await page.locator('.calc-result-row').boundingBox();
  expect(Math.abs(nfBox.height - plainBox.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(nfBox.y - plainBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(nfRow.height - plainRow.height)).toBeLessThanOrEqual(1);

  // 2. Złożone obliczenia używają <number-flow> i zachowują dokładny textContent
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  await expect(page.locator('#calcResult number-flow')).toBeAttached();
  await settle(page); // poczekaj na koniec pierwszego toczenia (animationsfinish), by złapać nowy animationsstart
  const decStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, '65*8+0.5'));
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  expect(decStarts.length).toBe(1);
  await H.setExpression(page, '65*8+0.5-1000');
  await expect(page.locator('#calcResult')).toHaveText('-479,5');
  await H.setExpression(page, '65*8 zł');
  await expect(page.locator('#calcResult')).toHaveText(/^520,00\s*zł$/);

  // 3. Regresja nagrania 2026-12-02: uprość √89 → √898 → √8985 zachowuje „√”, toczy cyfry, a „Kroki” stoi stabilnie pod wynikiem po prawej
  await H.setExpression(page, 'uprość √89');
  await expect(page.locator('#calcResult')).toHaveText('√89');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await settle(page);
  const tipBefore = await page.locator('#calcExplainTip').boundingBox();
  const radStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, 'uprość √898'));
  await expect(page.locator('#calcResult')).toHaveText('√898');
  expect(radStarts.length).toBe(1);
  const [tipAfter, resAfter] = await Promise.all([
    page.locator('#calcExplainTip').boundingBox(),
    page.locator('#calcResult').boundingBox(),
  ]);
  expect(Math.abs((tipAfter.x + tipAfter.width) - (tipBefore.x + tipBefore.width))).toBeLessThanOrEqual(1);
  expect(tipAfter.y).toBeGreaterThanOrEqual(resAfter.y + resAfter.height - 2);
  await H.setExpression(page, 'uprość √8985');
  await expect(page.locator('#calcResult')).toHaveText('√8985'); // znak √ NIE znika!

  // 4. Regresja nagrania 2026-12-02 01:33: 2√2 → 2√22 → 2√222 → 2√22 → 2√2 ↔ √85 bez kurczenia fontu i z oficjalnym NumberFlow
  await H.setExpression(page, 'uprosc sqrt(8)');
  await expect(page.locator('#calcResult')).toHaveText('2√2');
  const fsStart = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize));
  await H.setExpression(page, 'uprosc sqrt(88)');
  await expect(page.locator('#calcResult')).toHaveText('2√22');
  await H.setExpression(page, 'uprosc sqrt(888)');
  await expect(page.locator('#calcResult')).toHaveText('2√222');
  await H.setExpression(page, 'uprosc sqrt(88)');
  await expect(page.locator('#calcResult')).toHaveText('2√22');
  await settle(page);
  const fsBack = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize));
  expect(fsBack).toBeGreaterThanOrEqual(fsStart - 1); // font NIE kurczy się po kasowaniu 2√222 → 2√22!
  const swapStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, 'uprosc sqrt(85)'));
  await expect(page.locator('#calcResult')).toHaveText('√85');
  expect(swapStarts.length).toBe(1); // 2√22 → √85 płynnie toczy się w oficjalnym NumberFlow!

  // 5. Regresja nagrania 2026-12-02 10:43: 2 linie (2× <number-flow>), notacja naukowa i brak mikro-wzoru przy „Liczba za duża”
  await H.setExpression(page, '65*54^12');
  await settle(page);
  const twoLineState = await page.evaluate(() => {
    const r = document.getElementById('calcResult');
    return { text: r.textContent, nfCount: r.querySelectorAll('number-flow').length };
  });
  expect(twoLineState.text).toContain('39');
  if (twoLineState.text.includes('\n')) expect(twoLineState.nfCount).toBe(2);
  else expect(twoLineState.nfCount).toBe(1);

  await H.setExpression(page, '65*54^120');
  await expect(page.locator('#calcResult')).toContainText('10²⁰⁹');
  await expect(page.locator('#calcResult number-flow')).toHaveCount(1);
  await settle(page);
  const sciStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, '65*54^1200'));
  await expect(page.locator('#calcResult')).toContainText('10²⁰⁸⁰');
  expect(sciStarts.length).toBe(1);

  await H.setExpression(page, '65*54^12002');
  await expect(page.locator('#calcResult')).toHaveText('Liczba za duża');
  await expect(page.locator('#calcFormula')).toBeHidden();

  // 6. Regresja nagrania 2026-12-09 19:54: 52^5 ↔ 52^55 (zwykła ↔ notacja naukowa) bez ucinania 10⁹⁴, bez skoku fontu i z płynną wymianą
  await H.setExpression(page, '654*65-52^5');
  await expect(page.locator('#calcResult')).toContainText('380');
  await settle(page);
  const toSciStarts = await nfAnimatedAfter(page, '#calcResult', async () => {
    await H.setExpression(page, '654*65-52^55');
    // pauza celowa: próbkujemy stan W TRAKCIE animacji (30 ms po zmianie) — settle zepsułby pomiar
    await page.waitForTimeout(30);
    const early = await page.evaluate(() => {
      const r = document.getElementById('calcResult'), row = r.closest('.calc-result-row'), nf = r.querySelector('number-flow');
      return { fs: parseFloat(getComputedStyle(r).fontSize), nfW: nf ? nf.getBoundingClientRect().width : 0, rowW: row.getBoundingClientRect().width };
    });
    expect(early.nfW).toBeLessThanOrEqual(early.rowW + 1); // ⁴ w 10⁹⁴ nigdy nie jest ucięte w trakcie animacji
    await settle(page);
    const settledFs = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize));
    expect(Math.abs(early.fs - settledFs)).toBeLessThanOrEqual(0.6); // brak przeskoku fontu po animacji
  });
  await expect(page.locator('#calcResult')).toContainText('10⁹⁴');
  expect(toSciStarts.length).toBe(1);
  // Powrót 52^55 → 52^5: wjazd z lewej i wyjazd · 10⁹⁴ w prawo bez rozpychania strony i bez śladu po zakończeniu
  const backPlainStarts = await nfAnimatedAfter(page, '#calcResult', async () => {
    await H.setExpression(page, '654*65-52^5');
    // pauza celowa: próbkujemy stan W TRAKCIE animacji (30 ms po zmianie) — settle zepsułby pomiar
    await page.waitForTimeout(30);
    const mid = await page.evaluate(() => {
      const r = document.getElementById('calcResult'), row = r.closest('.calc-result-row'), nf = r.querySelector('number-flow');
      return { docOv: document.documentElement.scrollWidth - window.innerWidth, nfW: nf ? nf.getBoundingClientRect().width : 0, rowW: row.getBoundingClientRect().width };
    });
    expect(mid.docOv).toBeLessThanOrEqual(0);
    expect(mid.nfW).toBeLessThanOrEqual(mid.rowW + 1);
  });
  await expect(page.locator('#calcResult')).toContainText('380');
  expect(backPlainStarts.length).toBe(1);
  await settle(page);
  const settledOv = await page.evaluate(() => { const r = document.getElementById('calcResult'); return r.scrollWidth - r.clientWidth; });
  expect(settledOv).toBeLessThanOrEqual(2);
  // Szybkie przerywanie 52^55 → 52^5 → 52^55 zostawia dokładnie właściwy tekst bez wiszących duchów
  await H.setExpression(page, '654*65-52^55');
  // pauza celowa: szybkie przerywanie 52^55 → 52^5 → 52^55: odstęp 70 ms jest scenariuszem
  await page.waitForTimeout(70);
  await H.setExpression(page, '654*65-52^5');
  // pauza celowa: szybkie przerywanie: odstęp 70 ms jest scenariuszem
  await page.waitForTimeout(70);
  await H.setExpression(page, '654*65-52^55');
  await settle(page);
  await expect(page.locator('#calcResult')).toContainText('10⁹⁴');
});

test('Kalkulator: --nf-speed proporcjonalnie skaluje czas oficjalnego NumberFlow, a reduced-motion wyłącza animację', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wystarczy raz na desktop');
  await H.waitAppReady(page);
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');

  // Sekcja „Licz” ma własne, szybsze tempo (--nf-base-ms: 320ms), Notatki zostają na :root (520ms)
  const scopedBase = await page.evaluate(() => ({
    calcMs: parseFloat(getComputedStyle(document.querySelector('#calcResult')).getPropertyValue('--nf-base-ms')),
    rootMs: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nf-base-ms')),
  }));
  expect(scopedBase.calcMs).toBe(320);
  expect(scopedBase.rootMs).toBe(520);

  // 2x szybciej (--nf-speed: 2) → 320 / 2 = 160 ms
  await page.evaluate(() => { document.documentElement.style.setProperty('--nf-speed', '2'); });
  await H.setExpression(page, '65*8+0.5');
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  const fastDur = await page.evaluate(() => {
    const nf = document.querySelector('#calcResult number-flow');
    return nf && nf.transformTiming ? nf.transformTiming.duration : 0;
  });
  expect(fastDur).toBeGreaterThan(130);
  expect(fastDur).toBeLessThan(190);

  // 2x wolniej (--nf-speed: 0.5) → 320 / 0.5 = 640 ms
  await page.evaluate(() => { document.documentElement.style.setProperty('--nf-speed', '0.5'); });
  await H.setExpression(page, '65*8');
  await expect(page.locator('#calcResult')).toHaveText('520');
  const slowDur = await page.evaluate(() => {
    const nf = document.querySelector('#calcResult number-flow');
    return nf && nf.transformTiming ? nf.transformTiming.duration : 0;
  });
  expect(slowDur).toBeGreaterThan(590);
  expect(slowDur).toBeLessThan(690);

  // reduced-motion: zero animationsstart
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rmStarts = await nfAnimatedAfter(page, '#calcResult', () => H.setExpression(page, '65*8+0.5'));
  await expect(page.locator('#calcResult')).toHaveText('520,5');
  expect(rmStarts.length).toBe(0);
});
