// Powrót z tła (v1.09.87). „To nie może się stać” i testy, które tego pilnują:
//   mignięcie splasha przy szybkim powrocie ........ „splash: w ciągu 12 h”
//   splash zniknął na zawsze (zły zegar, śmieć) .... „splash: pierwszy start, po 12 h”
//   pusty ekran bez „Odśwież”, gdy apka nie wstała . „splash: apka nie wstała”
//   zerwany odczyt w toku .......................... „OCR: odczyt w toku”, „OCR: pobieranie modelu”
//   martwy skaner po powrocie ...................... „OCR: bezczynny worker”, „OCR: prawdziwy model”
//   utrata działania, historii, notatki, pól ....... „stan: po restarcie”, „stan: szybkie wyjście…”
//   zapis sprzed gotowego Warsztatu psuje jednostki  „stan: szybkie wyjście przy pierwszym starcie”
//   długa notatka wraca na górę .................... „notatka: … linii”
//   pozycja jednej notatki przechodzi na inną ...... „notatka: nowa z taśmy”
//   pisanie trafia w środek zamiast na koniec ...... „notatka: dopisanie z Warsztatu”
//   zły zapis psuje start .......................... „stan: uszkodzony zapis”, „stan: błąd w trakcie odtwarzania”
//   pętla restartów ................................ „stan: pętla”, „stan: padająca karta” (Chromium)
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

/** Co apka zrobiła ze splashem. Zmiany DOM, nie klatki: gdy start zajmie wątek na sekundę (WebKit w CI), przeglądarka pierwszy raz
 * maluje już po schowaniu splasha i licznik klatek daje 0, choć splash był włączony.
 * off = wyłączony, zanim powstał (czyli przed pierwszym malowaniem); played = był na ekranie, gdy zaczęło się wygaszanie. */
const watchSplash = (page) => page.addInitScript(() => {
  const s = window.__splash = { off: null, played: false, seen: 0 };
  new MutationObserver(() => {
    const sp = document.getElementById('appSplash');
    if (!sp) return;
    if (s.off === null) s.off = document.documentElement.hasAttribute('data-no-splash');
    if (sp.classList.contains('is-hiding') && getComputedStyle(sp).display !== 'none') s.played = true;
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  const tick = () => { const sp = document.getElementById('appSplash'); if (sp && getComputedStyle(sp).display !== 'none') s.seen++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const splash = (page) => page.evaluate(() => window.__splash);
/** Tło nie zdążyło ruszyć: zadania „w bezczynności”, klatki i setTimeout(0) stoją, póki w zapisie jest __stop. */
const stopBackground = (page) => page.addInitScript(() => {
  if (!localStorage.getItem('__stop')) return;
  const real = window.setTimeout;
  window.setTimeout = (f, ms, ...a) => (ms ? real(f, ms, ...a) : 0);
  window.requestIdleCallback = () => 0;
  window.requestAnimationFrame = () => 0;
});
/** window.__np = żywy moduł notatnika. */
const grabNotepad = (page) => page.addInitScript(() => {
  let mod;
  Object.defineProperty(window, 'MATM0_NOTEPAD_UI', { configurable: true, get: () => mod,
    set: (m) => { mod = m && { ...m, create: (d) => (window.__np = m.create(d)) }; } });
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

const linie = (n) => Array.from({ length: n }, (_, i) => 'pozycja ' + (i + 1) + ': ' + (i + 1) + ' zł').join('\n');
const LINIE = linie(90);
const notes = (text = LINIE) => JSON.stringify({ notes: [{ id: 'n1', text, updatedAt: Date.now() }], currentId: 'n1' });
const session = (o) => JSON.stringify({ expr: '', tab: 'calculator', notes: false, ts: Date.now(), ...o });
const saved = async (page) => JSON.parse(await ls(page, 'matm0_session'));
const copies = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('matm0_session_corrupt_')).sort().map((k) => localStorage.getItem(k)));
const npSettled = (page) => page.waitForFunction(() => document.body.classList.contains('notepad-open') && document.querySelectorAll('.np-gutter-row').length > 1 && __matm0.npLayoutState().pending === 0);
const npTop = (page) => page.evaluate(() => Math.round(document.querySelector('.np-editor').scrollTop));

function defineReturnTests(test) {
  test('splash: pierwszy start, po 12 h i przy złym zapisie czasu gra normalnie', async ({ page }) => {
    await watchSplash(page);
    for (const ts of [null, String(Date.now() - H12 - 1000), String(Date.now() + 3600e3), 'śmieć', '']) {
      await seed(page, { matm0_splash_ts: ts });
      await go(page);
      expect(await splash(page), 'zapis: ' + ts).toMatchObject({ off: false, played: true });
      expect(Math.abs(Date.now() - Number(await ls(page, 'matm0_splash_ts')))).toBeLessThan(20_000);
    }
  });

  test('splash: w ciągu 12 h nie pojawia się ani na klatkę i nie przesuwa terminu', async ({ page }) => {
    await watchSplash(page);
    const ts = String(Date.now() - H12 + 60_000);
    await seed(page, { matm0_splash_ts: ts });
    await go(page);
    expect(await splash(page)).toEqual({ off: true, played: false, seen: 0 });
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
    await stopBackground(page);
    const ws = { f: { wsRectW: '4.5' }, t: { wsShapeToggle: 1 }, open: ['wsRectW'] };
    await seed(page, { __stop: '1', matm0_notepads: notes(), matm0_splash_ts: String(Date.now()), matm0_session_try: '1',
      matm0_session: session({ expr: '1+1', notes: true, npScroll: { id: 'n1', y: 700 }, ws }) });
    await page.goto('index.html', { waitUntil: 'load' });
    await expect(page.locator('body')).not.toHaveClass(/notepad-open/); // wyjście jeszcze przed otwarciem notatnika
    await setHidden(page, true);
    expect(await saved(page)).toMatchObject({ expr: '1+1', notes: true, npScroll: { id: 'n1', y: 700 }, ws });
    expect(await ls(page, 'matm0_session_try')).toBe('1'); // szybkie wyjście nie jest ani nieudanym startem, ani dowodem, że zapis jest dobry
  });

  test('stan: szybkie wyjście przy pierwszym starcie nie psuje jednostek w Warsztacie', async ({ page }) => {
    await stopBackground(page);
    await seed(page, { __stop: '1', matm0_splash_ts: String(Date.now()) });
    await page.goto('index.html', { waitUntil: 'load' });
    await setHidden(page, true);
    expect((await saved(page)).ws).toBe(null);
    await page.evaluate(() => localStorage.removeItem('__stop'));
    await go(page);
    await page.evaluate(() => __matm0.switchTab('warsztat'));
    await page.locator('#panel-warsztat details', { has: page.locator('#wsConvValue') }).locator('summary').click();
    await page.locator('#wsConvValue').fill('3');
    await expect(page.locator('#wsConvResult')).toHaveText('3 m = 300 cm');
  });

  test('stan: uszkodzony zapis nie psuje startu, historii ani notatek', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => { if (e.message !== 'Load failed') errors.push(e.message); }); // WebKit: fetch przerwany przejściem na następną stronę
    const ts = Date.now(), hist = JSON.stringify([{ text: '7*8 = 56' }]);
    const zle = ['{', 'null', '[]', '"x"', '5',
      JSON.stringify({ ts, expr: 5, carry: 'x', doubt: 7, graphCmd: {}, tab: 'constructor', npScroll: 'x', ws: 'x' }),
      JSON.stringify({ ts, expr: '2+2', tab: 'warsztat', npScroll: { id: 'n1', y: 'x' }, ws: { f: 5, t: 'length', open: 3 } }),
      JSON.stringify({ ts, expr: '2+2', tab: 'warsztat', notes: true, npScroll: { id: 'obca', y: 9e9 },
        ws: { f: { wsRectW: 'abc', wsVdVoltage: {}, wsConvFrom: 'parsek', wsRoomCeiling: 'tak', nieMa: '1' }, t: { wsShapeToggle: 99, wsDimUnitToggle: 'length', wsVdMatToggle: null }, open: [null, 7] } }),
      session({ ws: { f: { wsConvFrom: '', wsConvTo: '' }, t: { wsShapeToggle: { toString: null }, wsVdPhaseToggle: true, wsConvCatToggle: '1', wsVdMatToggle: 0.5 } } })];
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
    const zapis = session({ expr: '125+37', tab: 'warsztat' });
    // „nieudany start” = strona zniknęła bez pagehide i przed upływem 3 s, więc licznik został
    await seed(page, { matm0_session: zapis, matm0_session_try: '1' });
    await go(page);
    await expect(page.locator('#calcExpr')).toHaveValue('125+37'); // drugie podejście jeszcze odtwarza
    expect(await ls(page, 'matm0_session_try')).toBe('2');
    await expect.poll(() => ls(page, 'matm0_session_try'), { timeout: 8000 }).toBe(null); // strona przeżyła
    await seed(page, { matm0_session: zapis, matm0_session_try: '2', matm0_session_corrupt_1: 'a', matm0_session_corrupt_2: 'b', matm0_session_corrupt_3: 'c' });
    await go(page);
    await expect(page.locator('#calcExpr')).toHaveValue('');
    await expect(page.locator('#panel-calculator')).toHaveClass(/active/);
    expect(await copies(page)).toEqual([zapis, 'b', 'c']); // najwyżej trzy, jak przy historii i notatkach
    expect(await ls(page, 'matm0_session_try')).toBe(null);
  });

  test('stan: pętla, a kopia się nie mieści → oryginał i licznik zostają, apka wstaje bez niego', async ({ page }) => {
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (String(k).includes('_corrupt_')) throw new DOMException('pełno', 'QuotaExceededError'); set.call(this, k, v); };
    });
    const zapis = session({ expr: '125+37' });
    await seed(page, { matm0_session: zapis, matm0_session_try: '2' });
    await go(page);
    await expect(page.locator('#calcExpr')).toHaveValue('');
    await setHidden(page, true);
    expect(await ls(page, 'matm0_session')).toBe(zapis);
    expect(await ls(page, 'matm0_session_try')).toBe('2');
  });

  for (const [gdzie, zly] of Object.entries({ 'działanie': { expr: 'BUM' }, Warsztat: { expr: '1+1', ws: { f: { wsCovUnit: 'BUM' } } } })) {
    test('stan: błąd w trakcie odtwarzania (' + gdzie + ') odkłada zapis do kopii, a nowa praca się zapisuje', async ({ page }) => {
      await page.addInitScript(() => {
        for (const C of [HTMLInputElement, HTMLTextAreaElement]) {
          const d = Object.getOwnPropertyDescriptor(C.prototype, 'value');
          Object.defineProperty(C.prototype, 'value', { ...d, set(v) { if (v === 'BUM') throw new Error('bum'); d.set.call(this, v); } });
        }
      });
      const zapis = session(zly);
      await seed(page, { matm0_session: zapis });
      await go(page);
      await expect.poll(() => copies(page)).toEqual([zapis]);
      expect(await ls(page, 'matm0_session_try')).toBe(null);
      await page.locator('#calcExpr').fill('6*7');
      await page.reload({ waitUntil: 'load' });
      await ready(page);
      await expect(page.locator('#calcExpr')).toHaveValue('6*7');
      expect(await copies(page)).toEqual([zapis]);
    });
  }

  test('stan: zapis z przyszłości (cofnięty zegar) i starszy niż doba jest pomijany', async ({ page }) => {
    for (const ts of [Date.now() + 3600e3, Date.now() - 25 * 3600e3, undefined]) {
      await seed(page, { matm0_session: session({ expr: '125+37', ts }) });
      await go(page);
      await expect(page.locator('#calcExpr')).toHaveValue('');
    }
  });

  // 300 linii układa się kilka sekund (tak samo na main), więc tylko na telefonie
  for (const [n, nazwa] of [[120, 'telefon 390'], [120, 'komputer'], [300, 'telefon 390']]) {
    const [width, height] = EKRANY[nazwa];
    test('notatka: ' + n + ' linii wraca na miejsce po dwóch restartach i po przejściu do kalkulatora, ' + nazwa, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await grabNotepad(page);
      await seed(page, { matm0_notepads: notes(linie(n)), matm0_session: session({ notes: true, npScroll: { id: 'n1', y: 700 } }) });
      await go(page);
      for (let i = 0; i < 2; i++) {
        await npSettled(page);
        await expect.poll(() => npTop(page)).toBe(700);
        await setHidden(page, true);
        expect((await saved(page)).npScroll).toEqual({ id: 'n1', y: 700 });
        await setHidden(page, false);
        await page.reload({ waitUntil: 'load' });
        await ready(page);
      }
      await npSettled(page);
      await page.evaluate(() => { __np.closeNotepad(); __np.openNotepad(); __np.closeNotepad(); __np.openNotepad(); }); // zamknięcie przed ułożeniem wierszy też jej nie gubi
      await page.waitForTimeout(100);
      await npSettled(page);
      await expect.poll(() => npTop(page)).toBe(700);
      // pisanie zaczyna się tam, gdzie widać, i nie przewija
      if (width > 640) {
        await page.keyboard.type('Z');
        await page.waitForTimeout(100);
        expect(Math.abs((await npTop(page)) - 700)).toBeLessThan(5);
      }
    });
  }

  test('notatka: przewinięcie przez użytkownika przed ułożeniem wierszy wygrywa z zapamiętanym', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page, { matm0_notepads: notes(linie(150)), matm0_session: session({ notes: true, npScroll: { id: 'n1', y: 700 } }) });
    await page.goto('index.html', { waitUntil: 'load' });
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await page.evaluate(() => document.querySelector('.np-editor').dispatchEvent(new Event('wheel')));
    await ready(page);
    await npSettled(page);
    expect(await npTop(page)).toBe(0);
  });

  test('notatka: nowa z taśmy po restarcie ma własną pozycję', async ({ page }) => {
    await grabNotepad(page);
    await seed(page, { matm0_notepads: notes(), matm0_session: session({ npScroll: { id: 'n1', y: 700 } }) });
    await go(page);
    await page.evaluate((t) => __np.createAndOpenNote(t), LINIE);
    await npSettled(page);
    await page.evaluate(() => { document.querySelector('.np-editor').scrollTop = 600; });
    await setHidden(page, true);
    const pos = (await saved(page)).npScroll;
    expect(pos.y).toBe(600);
    expect(pos.id).not.toBe('n1');
  });

  for (const n of [60, 150]) {
    test('notatka: dopisanie z Warsztatu po restarcie, ' + n + ' linii: kreska i widok na końcu (komputer)', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await seed(page, { matm0_notepads: notes(linie(n)), matm0_session: session({ tab: 'warsztat', npScroll: { id: 'n1', y: 300 } }) });
      await go(page);
      await page.evaluate(() => __matm0.appendToNotepad('Pole netto: 12 m²', { open: true, focus: true }));
      await npSettled(page);
      await page.waitForTimeout(100);
      const [dol, pole] = await page.evaluate(() => [[...document.querySelectorAll('.np-mirror-line')].pop(), document.querySelector('.np-editor')].map((e) => e.getBoundingClientRect().bottom));
      expect(dol).toBeLessThanOrEqual(pole); // dopisana linia widoczna w całości
      await page.keyboard.type(' dach');
      await expect(page.locator('textarea.np-text')).toHaveValue(linie(n) + '\nPole netto: 12 m² dach');
    });
  }

  for (const [y, ma] of [[60, 60], [5000, 75]]) test('notatka: jeden długi akapit, pozycja ' + y + ': po restarcie kreska stoi w widocznym miejscu (komputer)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 300 }); // niskie okno zamiast długiego tekstu: WebKit układa akapit 2400 znaków ponad 25 s (tak samo na main)
    const akapit = 'to jest długi akapit bez nowej linii '.repeat(24);
    await seed(page, { matm0_notepads: notes(akapit), matm0_session: session({ notes: true, npScroll: { id: 'n1', y } }) });
    await go(page);
    await expect.poll(() => npTop(page)).toBe(ma);
    await page.waitForTimeout(600);
    const at = await page.evaluate(() => document.querySelector('textarea.np-text').selectionStart);
    expect(at).toBeGreaterThan(50);
    expect(at).toBeLessThan(akapit.length - 100);
    await page.keyboard.type('Z');
    await page.waitForTimeout(100);
    expect(Math.abs((await npTop(page)) - ma)).toBeLessThan(20); // mniej niż jeden wiersz
  });
}

module.exports = { defineReturnTests, go, seed, session, copies, ls, setHidden, workers };
