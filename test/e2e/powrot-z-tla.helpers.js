// Powrót z tła (v1.09.87). „To nie może się stać” i testy, które tego pilnują:
//   mignięcie splasha przy szybkim powrocie ........ „splash: w ciągu 12 h”
//   splash zniknął na zawsze (zły zegar, śmieć) .... „splash: pierwszy start, po 12 h”
//   pusty ekran bez „Odśwież”, gdy apka nie wstała . „splash: apka nie wstała”
//   zerwany odczyt w toku .......................... „OCR: odczyt w toku”, „OCR: pobieranie modelu”
//   martwy skaner po powrocie ...................... „OCR: bezczynny worker”, „OCR: prawdziwy model”
//   utrata działania, historii, notatki, pól ....... „stan: po restarcie”, „stan: szybkie wyjście”
//   zły zapis psuje start .......................... „stan: uszkodzony zapis”
//   pętla restartów ................................ „stan: pętla”
const { expect } = require('playwright/test');

const H12 = 12 * 3600 * 1000;
const EKRANY = { 'telefon 390': [390, 844], komputer: [1440, 900] };

/** Pusta strona z tej samej domeny: zapis w localStorage bez apki, która przy wyjściu nadpisałaby sesję. */
async function seed(page, data) {
  await page.goto('manifest.json');
  await page.evaluate((d) => { for (const k in d) if (d[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, d[k]); }, data);
}
/** `load` zamiast `domcontentloaded`: Warsztat i notatnik odtwarzają się tuż po starcie. */
async function go(page) {
  await page.goto('index.html', { waitUntil: 'load' });
  await ready(page);
}
const ready = (page) => page.waitForFunction(() => {
  const sp = document.getElementById('appSplash');
  return !!window.__matm0 && !!window.MATM0_OCR && getComputedStyle(sp).display === 'none' && document.querySelectorAll('#wsConvFrom option').length > 0;
}, null, { timeout: 20_000 });
const ls = (page, k) => page.evaluate((key) => localStorage.getItem(key), k);

/** Zapisuje, czy splash był choć przez jedną klatkę widoczny. */
const watchSplash = (page) => page.addInitScript(() => {
  window.__splashSeen = 0;
  const tick = () => { const sp = document.getElementById('appSplash'); if (sp && getComputedStyle(sp).display !== 'none') window.__splashSeen++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

/** Karta w tle i z powrotem (przeglądarka testowa nie chowa kart naprawdę). */
const setHidden = (page, on) => page.evaluate((h) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);

/** Udawany worker i model: __hold wstrzymuje odczyt, __holdModel pobieranie modelu. */
const fakeOcr = (page) => page.addInitScript(() => {
  let models;
  const until = (k) => new Promise((ok) => { const t = setInterval(() => { if (!window[k]) { clearInterval(t); ok(); } }, 5); });
  Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models,
    set: (x) => { if (x) x.ensure = async () => { await until('__holdModel'); return [new ArrayBuffer(4)]; }; models = x; } });
  const Real = window.Worker;
  window.Worker = class { constructor(url, opt) { if (!String(url).includes('formula-ocr-worker')) return new Real(url, opt); }
    postMessage(m) {
      if (m.type === 'init') setTimeout(() => this.onmessage({ data: { type: 'ready' } }), 5);
      else until('__hold').then(() => { if (!this.dead) this.onmessage({ data: { id: m.id, result: { expr: '2+2' } } }); });
    }
    terminate() { this.dead = true; } };
  window.__read = () => MATM0_OCR.read({ data: new Uint8ClampedArray(16), width: 2, height: 2 }).then((r) => r.expr, (e) => 'błąd: ' + e.message);
});
const workers = (page) => page.evaluate(() => MATM0_OCR._workers());

const LINIE = Array.from({ length: 90 }, (_, i) => 'pozycja ' + (i + 1) + ': ' + (i + 1) + ' zł').join('\n');
const notes = () => JSON.stringify({ notes: [{ id: 'n1', text: LINIE, updatedAt: Date.now() }], currentId: 'n1' });
const npTop = (page) => page.evaluate(() => Math.round(document.querySelector('.np-editor').scrollTop));

function defineReturnTests(test) {
  test('splash: pierwszy start, po 12 h i przy złym zapisie czasu gra normalnie', async ({ page }) => {
    await watchSplash(page);
    for (const ts of [null, String(Date.now() - H12 - 1000), String(Date.now() + 3600e3), 'śmieć', '']) {
      await seed(page, { matm0_splash_ts: ts });
      await go(page);
      expect(await page.evaluate(() => window.__splashSeen), 'zapis: ' + ts).toBeGreaterThan(0);
      expect(Math.abs(Date.now() - Number(await ls(page, 'matm0_splash_ts')))).toBeLessThan(20_000);
    }
  });

  test('splash: w ciągu 12 h nie pojawia się ani na klatkę i nie przesuwa terminu', async ({ page }) => {
    await watchSplash(page);
    const ts = String(Date.now() - H12 + 60_000);
    await seed(page, { matm0_splash_ts: ts });
    await go(page);
    expect(await page.evaluate(() => window.__splashSeen)).toBe(0);
    expect(await ls(page, 'matm0_splash_ts')).toBe(ts);
    await page.locator('#calcExpr').fill('2+2*3');
    await page.keyboard.press('Enter');
    await expect(page.locator('#calcResult')).toContainText('8');
  });

  test('splash: apka nie wstała w ciągu 12 h → jest ekran z „Odśwież aplikację”', async ({ page }) => {
    await seed(page, { matm0_splash_ts: String(Date.now()) });
    await page.route('**/app.js*', (r) => r.abort());
    await page.goto('index.html');
    await expect(page.getByRole('button', { name: 'Odśwież aplikację' })).toBeVisible({ timeout: 15_000 });
  });

  test('OCR: bezczynny worker znika w tle, następny odczyt wstaje czysto', async ({ page }) => {
    await fakeOcr(page);
    await go(page);
    expect(await page.evaluate(() => __read())).toBe('2+2');
    expect(await workers(page)).toBe(1);
    await setHidden(page, true);
    expect(await workers(page)).toBe(0);
    await setHidden(page, false);
    expect(await workers(page)).toBe(0); // leniwie: dopiero przy odczycie
    expect(await page.evaluate(() => __read())).toBe('2+2');
    expect(await workers(page)).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    expect(await workers(page)).toBe(0);
  });

  test('OCR: odczyt w toku kończy się w tle, a worker znika dopiero po nim', async ({ page }) => {
    await fakeOcr(page);
    await go(page);
    for (const wraca of [false, true]) {
      await page.evaluate(() => { window.__hold = true; window.__p = __read(); });
      await expect.poll(() => workers(page)).toBe(1);
      await setHidden(page, true);
      expect(await workers(page)).toBe(1);
      if (wraca) await setHidden(page, false);
      expect(await page.evaluate(() => { window.__hold = false; return window.__p; })).toBe('2+2');
      expect(await workers(page)).toBe(wraca ? 1 : 0);
      await setHidden(page, false);
    }
  });

  test('OCR: pobieranie modelu w toku nie jest zrywane ani w tle, ani przez limit bezczynności', async ({ page }) => {
    await fakeOcr(page);
    await go(page);
    await page.evaluate(() => { window.__holdModel = true; MATM0_OCR._t.idle = 20; window.__p = __read(); MATM0_OCR.idle(); });
    await setHidden(page, true);
    await setHidden(page, false);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => { window.__holdModel = false; return window.__p; })).toBe('2+2');
    await expect.poll(() => workers(page)).toBe(0); // potem działa zwykły limit bezczynności
  });

  for (const [nazwa, [width, height]] of Object.entries(EKRANY)) {
    test('stan: po restarcie wraca działanie, historia, notatka i Warsztat, ' + nazwa, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await seed(page, { matm0_notepads: notes() });
      await go(page);
      await page.locator('#calcExpr').fill('7*8');
      await page.keyboard.press('Enter');
      await page.locator('#calcExpr').fill('125+37');
      await page.evaluate(() => __matm0.switchTab('warsztat'));
      // przelicznik otwierany prawdziwym stuknięciem; pola różnych rodzajów
      const tool = (id) => page.locator('#panel-warsztat details', { has: page.locator('#' + id) });
      await tool('wsVdLen').locator('summary').click();
      await page.locator('#wsVdPhaseToggle [data-vdphase="3"]').click(); // wpisuje 400 V
      await page.locator('#wsVdVoltage').fill('410');
      await page.locator('#wsVdLen').fill('35.5');
      await page.locator('#wsVdCurrent').fill('16');
      await page.locator('#wsVdSection').fill('2.5');
      await tool('wsConvValue').locator('summary').click();
      await page.locator('#wsConvCatToggle [data-convcat="weight"]').click();
      await page.locator('#wsConvFrom').selectOption('t');
      await page.locator('#wsConvValue').fill('3');
      const wyniki = () => page.evaluate(() => ['wsVdResult', 'wsConvResult'].map((id) => document.getElementById(id).textContent));
      const przed = await wyniki();
      expect(przed[1]).toContain('3 t =');

      // 1. restart w Warsztacie
      await page.reload({ waitUntil: 'load' });
      await ready(page);
      await expect(page.locator('#panel-warsztat')).toHaveClass(/active/);
      expect(await wyniki()).toEqual(przed);
      await expect(page.locator('#wsVdVoltage')).toHaveValue('410');
      await expect(page.locator('#wsVdLen')).toBeVisible();
      await expect(page.locator('#wsRectW')).toBeHidden(); // nieotwierany przelicznik zostaje zamknięty
      await expect(page.locator('#calcExpr')).toHaveValue('125+37');
      expect(await page.evaluate(() => __matm0.state.history.length)).toBe(1);

      // 2. restart w Notatniku, w połowie listy
      await page.evaluate(() => { __matm0.switchTab('calculator'); });
      await page.locator('#notepadBtn:visible, #bottomNav [data-nav="notes"]:visible').first().click();
      await expect(page.locator('body')).toHaveClass(/notepad-open/);
      await page.waitForTimeout(400); // układ notatnika
      await page.evaluate(() => { document.querySelector('.np-editor').scrollTop = 700; });
      await page.waitForTimeout(100);
      const y = await npTop(page);
      expect(y).toBeGreaterThan(600);
      await page.reload({ waitUntil: 'load' });
      await ready(page);
      await expect(page.locator('body')).toHaveClass(/notepad-open/);
      await expect.poll(() => npTop(page)).toBe(y);
      await page.waitForTimeout(500); // późniejsze układanie i fokus nie mogą jej ruszyć
      expect(await npTop(page)).toBe(y);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_notepads')).notes[0].text)).toBe(LINIE);
      expect(await wyniki()).toEqual(przed); // pola Warsztatu przeżyły też drugi restart
    });
  }

  test('stan: szybkie wyjście, zanim Warsztat i notatnik się odtworzą, nie kasuje zapisu', async ({ page }) => {
    await page.addInitScript(() => { window.requestIdleCallback = () => 0; window.requestAnimationFrame = () => 0; }); // tło nie zdążyło
    const ws = { f: { wsRectW: '4.5' }, t: { wsShapeToggle: 1 }, open: ['wsRectW'] };
    await seed(page, { matm0_notepads: notes(), matm0_splash_ts: String(Date.now()),
      matm0_session: JSON.stringify({ expr: '1+1', tab: 'calculator', notes: true, npScroll: { id: 'n1', y: 700 }, ws, ts: Date.now() }) });
    await page.goto('index.html', { waitUntil: 'load' });
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await setHidden(page, true);
    const ses = JSON.parse(await ls(page, 'matm0_session'));
    expect(ses).toMatchObject({ expr: '1+1', notes: true, npScroll: { id: 'n1', y: 700 }, ws });
  });

  test('stan: uszkodzony zapis nie psuje startu, historii ani notatek', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const ts = Date.now(), hist = JSON.stringify([{ text: '7*8 = 56' }]);
    const zle = ['{', 'null', '[]', '"x"', '5',
      JSON.stringify({ ts, expr: 5, carry: 'x', doubt: 7, graphCmd: {}, tab: 'constructor', npScroll: 'x', ws: 'x' }),
      JSON.stringify({ ts, expr: '2+2', tab: 'warsztat', npScroll: { id: 'n1', y: 'x' }, ws: { f: 5, t: 'length', open: 3 } }),
      JSON.stringify({ ts, expr: '2+2', tab: 'warsztat', notes: true, npScroll: { id: 'obca', y: 9e9 },
        ws: { f: { wsRectW: 'abc', wsVdVoltage: {}, wsConvFrom: 'parsek', wsRoomCeiling: 'tak', nieMa: '1' }, t: { wsShapeToggle: 99, wsDimUnitToggle: 'length', wsVdMatToggle: null }, open: [null, 7] } })];
    for (const session of zle) {
      await seed(page, { matm0_session: session, matm0_session_try: null, matm0_calc_history: hist, matm0_notepads: notes() });
      await go(page);
      expect(await page.evaluate(() => __matm0.state.history.length), session).toBe(1);
      expect(await page.evaluate(() => [document.getElementById('wsVdVoltage').value, document.getElementById('wsConvFrom').value, __matm0._smoke.npNotes[0].text.length]), session).toEqual(['230', 'm', LINIE.length]);
      await page.evaluate(() => { __matm0.setCalcExpression('6*7'); });
      await expect(page.locator('#calcExpr'), session).toHaveValue('6*7');
    }
    expect(errors).toEqual([]);
  });

  test('stan: pętla — po dwóch nieudanych startach apka wstaje bez sesji, a zapis leży w kopii', async ({ page }) => {
    const session = JSON.stringify({ expr: '125+37', tab: 'warsztat', ts: Date.now() });
    // „nieudany start” = strona zniknęła bez pagehide i przed upływem 3 s, więc licznik został
    await seed(page, { matm0_session: session, matm0_session_try: '1' });
    await go(page);
    await expect(page.locator('#calcExpr')).toHaveValue('125+37'); // drugie podejście jeszcze odtwarza
    expect(await ls(page, 'matm0_session_try')).toBe('2');
    await expect.poll(() => ls(page, 'matm0_session_try'), { timeout: 8000 }).toBe(null); // strona przeżyła
    await seed(page, { matm0_session: session, matm0_session_try: '2' });
    await go(page);
    await expect(page.locator('#calcExpr')).toHaveValue('');
    await expect(page.locator('#panel-calculator')).toHaveClass(/active/);
    const kopie = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('matm0_session_corrupt_')).map((k) => localStorage.getItem(k)));
    expect(kopie).toEqual([session]);
    expect(await ls(page, 'matm0_session_try')).toBe(null);
  });
}

module.exports = { defineReturnTests, go, setHidden, workers };
