// ============================================================
//  PŁYNNOŚĆ (etap 2026-12-11, pomiar scripts/perf): mechanizmy, które usuwają zacięcia, i to, że nic nie psują.
//  - rozgrzewka po starcie: MathLive wczytany przed pierwszym klawiszem, po niej nie zostaje żaden ślad
//  - przełącznik Liczby/Wzory: stała szerokość (bez animacji width), klawiatury trzymane w pamięci (te same węzły) i działające
//  - Kroki: treść przełącza się na ściągę dopiero po zjeździe szuflady; ściąga i ponowne kroki pokazują właściwą treść
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'mechanizmy niezależne od szerokości — jeden przebieg'));

const toggle = (page) => page.locator('.calc-keys-toggle:visible').first();
const boot = async (page) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_TEX && !!document.querySelector('.calc-keys-toggle'));
};

test('rozgrzewka: MathLive gotowy przed pierwszym dotykiem, bez śladu na ekranie i bez ruszania ans', async ({ page }) => {
  await boot(page);
  await expect.poll(() => page.evaluate(() => !!document.querySelector('link[href*="mathlive-static.css"]')), { timeout: 10000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.calc-formula').length), { timeout: 10000 }).toBe(1); // kopia sprzątnięta
  const st = await page.evaluate(() => ({
    hidden: document.getElementById('calcFormula').hidden,
    expr: document.getElementById('calcExpr').value,
    lastResult: window.__matm0.state.calc.lastResult, // rachunki „na podgląd” nie ruszają ans
  }));
  expect(st).toEqual({ hidden: true, expr: '', lastResult: null });
  await page.locator('#calcGrid .calc-btn[data-action="7"]').click();
  await expect(page.locator('#calcFormula')).not.toHaveAttribute('hidden', '');
  await expect(page.locator('#calcResult')).toHaveText('7');
});

test('przełącznik Liczby/Wzory: stała szerokość, te same przyciski po powrocie i działają', async ({ page }) => {
  await boot(page);
  // pauza celowa: rozgrzewka w wolnej chwili (requestIdleCallback) — upływ czasu jest przedmiotem
  await page.waitForTimeout(600); // rozgrzewka w wolnej chwili
  const width = () => toggle(page).evaluate((b) => Math.round(b.getBoundingClientRect().width * 10) / 10);
  const w0 = await width();
  await page.evaluate(() => { window.__seven = document.querySelector('#calcGrid .calc-btn[data-action="7"]'); });
  await toggle(page).click();
  await expect(toggle(page)).toHaveText('Liczby');
  expect(await width()).toBe(w0);
  await page.evaluate(() => { window.__frac = document.querySelector('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-fk="6"]'); });
  // klawisz zmiennej w odłożonej klawiaturze odświeża się po powrocie (lim n→ … → n)
  await toggle(page).click();
  await expect(toggle(page)).toHaveText('Wzory');
  expect(await width()).toBe(w0);
  expect(await page.evaluate(() => document.querySelector('#calcGrid .calc-btn[data-action="7"]') === window.__seven)).toBe(true);
  await page.locator('#calcGrid .calc-btn[data-action="7"]').click();
  await expect(page.locator('#calcExpr')).toHaveValue('7');
  await page.locator('#calcExpr').fill('lim n→');
  await toggle(page).click();
  expect(await page.evaluate(() => document.querySelector('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-fk="6"]') === window.__frac)).toBe(true);
  await expect(page.locator('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-var]')).toHaveAttribute('data-var', 'n');
});

test('Kroki: po zamknięciu treść zostaje do końca zjazdu; potem ściąga albo znowu kroki', async ({ page }) => {
  await boot(page);
  await page.locator('#calcExpr').fill('lim x->0 sin(3x)/x');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await page.keyboard.press('Escape');
  const mid = await page.evaluate(() => ({ steps: !document.getElementById('stepsView').hidden, cls: document.getElementById('commandHelpDrawer').classList.contains('is-steps') }));
  expect(mid).toEqual({ steps: true, cls: true }); // zjeżdża z krokami, nie ze ściągą
  await expect.poll(() => page.evaluate(() => document.getElementById('stepsView').hidden), { timeout: 3000 }).toBe(true);
  // ponowne kroki w trakcie zjazdu — odłożone przełączenie nie chowa ich
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#calcExplainTip').click();
  await settle(page);
  await expect(page.locator('#stepsView')).toBeVisible();
  await expect(page.locator('#commandHelpDrawer')).toHaveClass(/is-steps/);
  // ściąga zaraz po zamknięciu kroków: od razu ściąga, bez kroków
  await page.keyboard.press('Escape');
  await page.locator('#calcHelpOpen').click();
  await expect(page.locator('#stepsView')).toBeHidden();
  await expect(page.locator('#commandHelpDrawer')).not.toHaveClass(/is-steps/);
  await expect(page.locator('#commandHelpDrawer .help-section:visible').first()).toBeVisible();
});

// Długi wynik (zmniejszony font, potem 2 linie): każde stuknięcie zmienia font wyniku najwyżej RAZ i w tym samym zadaniu,
// a dopasowanie po animacji niczego już nie poprawia. Atakuje klasę „fit zależny od samego siebie”: dostępna szerokość
// liczona przy starym foncie (padding w em) dawała drugi, inny font ~430 ms później — drugi pełny układ toczących się
// cyfr i drgnięcie pod koniec toczenia. Do tego: zero odczytów wysokości ekranika i szerokości okna przy pisaniu,
// a łamanie na 2 linie (klasa calc-result-wrap zmienia tylko pion) nie mierzy od nowa szerokości wiersza wyniku.
test('długi wynik: jeden zapis fontu na stuknięcie, bez poprawki po animacji i bez odczytów geometrii', async ({ page }) => {
  await boot(page);
  // fill() daje fokus polu → wykrywanie klawiatury ekranowej (app.js _scheduleKbRecheck) czyta innerWidth w timerach do 750 ms
  // po focusin; to nie jest odczyt stuknięcia, a ile z tych timerów wpadało do licznika, zależało od szybkości maszyny (CI)
  await page.evaluate(() => document.addEventListener('focusin', () => { window.__focusT = performance.now(); }));
  await page.locator('#calcExpr').fill('1234567890123×3456'); // [EN] v1.08.86: ekranik +20 px (klamra) — krótszy start, żeby nadal zaczynać od 1 linii
  await settle(page);
  await page.evaluate(() => {
    window.__fs = [];
    const r = document.getElementById('calcResult');
    let last = r.style.fontSize;
    new MutationObserver(() => { if (r.style.fontSize !== last) { last = r.style.fontSize; window.__fs.push({ fs: last, t: performance.now() }); } })
      .observe(r, { attributes: true, attributeFilter: ['style'] });
    window.__geo = 0; window.__rowW = 0;
    // tylko odczyty kodu apki (plik http w stosie): tracer Playwrighta (trace 'on-first-retry' w CI) czyta innerWidth przy każdym zrzucie DOM
    const geo = () => { if (/https?:\/\//.test(new Error().stack)) window.__geo++; };
    Error.stackTraceLimit = 60; // liveEval leży głęboko pod pomiarem
    const d = document.querySelector('.calc-display');
    const cw = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
    // tylko synchroniczna ścieżka stuknięcia (liveEval); mgła scroll-fade i fit po animacji mierzą w osobnych zadaniach
    Object.defineProperty(document.querySelector('.calc-result-row'), 'clientWidth', { get() { if (/liveEval/.test(new Error().stack)) window.__rowW++; return cw.get.call(this); } });
    const ch = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');
    Object.defineProperty(d, 'clientHeight', { get() { geo(); return ch.get.call(this); } });
    const iw = Object.getOwnPropertyDescriptor(window, 'innerWidth') || Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, get() { geo(); return iw.get.call(window); } });
    if (window.visualViewport) {
      const vw = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window.visualViewport), 'width');
      Object.defineProperty(window.visualViewport, 'width', { get() { geo(); return vw.get.call(this); } });
    }
  });
  await page.waitForFunction(() => performance.now() - (window.__focusT || 0) > 900); // ostatni timer klawiatury (750 ms) za nami
  await page.evaluate(() => { window.__geo = 0; });
  const lines = [];
  for (const k of '78901') {
    const t0 = await page.evaluate(() => performance.now());
    await page.locator(`#calcGrid .calc-btn[data-action="${k}"]`).click();
    // pauza celowa: asercja negatywna: po animacji (timer ~430 ms) nie ma poprawki fontu
    await page.waitForTimeout(900); // toczenie + dopasowanie po animacji (timer ~430 ms)
    const st = await page.evaluate((t0) => ({ fs: window.__fs.filter((x) => x.t >= t0), nl: document.getElementById('calcResult').textContent.includes('\n') }), t0);
    lines.push(st.nl);
    expect(st.fs.length, `stuknięcie ${k}: zmiany fontu ${JSON.stringify(st.fs.map((x) => x.fs))}`).toBeLessThanOrEqual(1);
    if (st.fs.length) expect(st.fs[0].t - t0, `stuknięcie ${k}: font zmieniony dopiero po animacji`).toBeLessThan(300);
  }
  expect(lines[0]).toBe(false); // zaczynamy od jednej, zmniejszonej linii…
  expect(lines[lines.length - 1]).toBe(true); // …i kończymy na dwóch
  // przejście 1→2 linie zmienia układ ekranika (onResize/ResizeObserver może raz zmierzyć) — reszta stuknięć bez odczytów
  expect(await page.evaluate(() => window.__geo)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => window.__rowW), 'pomiar szerokości wiersza wyniku w stuknięciu').toBe(0);
});
