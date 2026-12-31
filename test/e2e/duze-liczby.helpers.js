// Wynik nie może się zmienić na zły: przed „=”, po „=” i po dopisaniu dalszego działania ekran ma pokazywać liczbę
// z niezależnego liczenia (test/fixtures/duze-liczby.py). Bez „≈” zgadza się każda cyfra, z „≈” — tyle cyfr, ile pokazano.
const { expect } = require('playwright/test');
const { waitAppReady } = require('./calc-ui.helpers');
const { openNotepad } = require('./notepad-caret.helpers');
const CASES = require('../fixtures/duze-liczby.json');

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** @returns {string|null} null = zgodne; tekst = co jest nie tak */
function mismatch(shown, approx, want) {
  const t = shown.replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-');
  const wInt = want.dec6.replace('-', '').split(',')[0];
  const sci = /^≈?(-?)(\d)(?:,(\d+))?·10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/.exec(t);
  const neg = want.dec6.startsWith('-') ? '-' : '';
  if (sci) {
    if (!approx && !t.startsWith('≈')) return 'zapis z potęgą bez ≈';
    const e = Number(sci[4].replace(/./g, (c) => String(SUP.indexOf(c))));
    if (e !== wInt.length - 1 || sci[1] !== neg) return `rząd 10^${e}, ma być 10^${wInt.length - 1}`;
    const a = BigInt((sci[2] + (sci[3] || '')).padEnd(7, '0')), b = BigInt(wInt.padEnd(7, '0').slice(0, 7));
    return a - b > 1n || b - a > 1n ? `cyfry ${a}, mają być ${b}` : null;
  }
  if (!/^≈?-?\d+(?:,\d+)?$/.test(t)) return `to nie liczba: „${shown}”`;
  const got = t.replace('≈', '');
  if (got === want.dec6) return want.exact || approx ? null : 'zaokrąglone, a bez ≈';
  if (!approx) return `${got}, ma być ${want.dec6}`;
  const g = Number(got.replace(',', '.')), w = Number(want.dec6.replace(',', '.'));
  return Math.abs(g - w) <= Math.abs(w) * 2e-14 ? null : `≈ ${got}, ma być ${want.dec6}`;
}

async function setExpr(page, v) {
  await page.evaluate((val) => {
    const el = document.getElementById('calcExpr');
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}
async function press(page, action) {
  await page.evaluate((a) => {
    const b = document.querySelector(`.calc-btn[data-action="${a}"]`), r = b.getBoundingClientRect();
    const o = { button: 0, bubbles: true, pointerId: 1, pointerType: 'touch', clientX: r.x + 5, clientY: r.y + 5 };
    b.dispatchEvent(new PointerEvent('pointerdown', o));
    b.dispatchEvent(new PointerEvent('pointerup', o));
  }, action);
}
/** Wynik po ustaniu animacji cyfr (dwa takie same odczyty z rzędu). */
async function readScreen(page) {
  return page.evaluate(() => new Promise((resolve) => {
    let last = '', same = 0;
    const t0 = performance.now();
    (function tick() {
      const now = document.getElementById('calcResult').textContent;
      same = now === last ? same + 1 : 0; last = now;
      if (same > 12 || performance.now() - t0 > 3000) {
        resolve({ text: now.replace(/\n/g, ' '), approx: !document.getElementById('calcApprox').hidden, field: document.getElementById('calcExpr').value });
      } else requestAnimationFrame(tick);
    })();
  }));
}

async function checkAllCases(page) {
  await waitAppReady(page);
  const bad = [];
  for (const c of CASES) {
    await setExpr(page, '');
    await setExpr(page, c.expr);
    const step = async (name, want) => {
      const s = await readScreen(page), m = mismatch(s.text, s.approx, want);
      if (m) bad.push(`${c.expr.slice(0, 40)} | ${name}: ${m.slice(0, 160)}`);
      return s;
    };
    const before = await step('przed „=”', c.want);
    await press(page, '=');
    const after = await step('po „=”', c.want);
    if (before.approx && c.want.dec6.replace('-', '').split(',')[0].length > 15 && !after.approx) bad.push(`${c.expr} | „≈” zniknęło po „=”`);
    if (!c.op) continue;
    for (const k of c.op) await press(page, k);
    await step('po „= ' + c.op + '”', c.next);
  }
  expect(bad, bad.join('\n')).toEqual([]);
}

function defineBigNumberTests(test) {
  test('wynik ten sam przed „=”, po „=” i po dopisaniu działania (porównanie z Pythonem)', async ({ page }) => { await checkAllCases(page); });

  test('cyfry w polu nie znikają: ÷ po 18 cyfrach, wklejka 40 cyfr, kwota; za długa wklejka cofa się w całości', async ({ page }) => {
    await waitAppReady(page);
    const field = page.locator('#calcExpr');
    for (const d of '123456789012345678') await press(page, d);
    await press(page, '÷');
    await expect(field).toHaveValue('123456789012345678÷');
    for (const v of ['1234567890'.repeat(4), 'sqrt(4)*1234567890123456789', '1234567890123456789 zł']) {
      await setExpr(page, v);
      await expect(field).toHaveValue(v);
    }
    expect((await readScreen(page)).approx).toBe(true); // kwota ponad 15 cyfr jest liczona w przybliżeniu
    await setExpr(page, '12+30');
    await setExpr(page, '1+'.repeat(130) + '1');
    await expect(field).toHaveValue('12+30');
    await expect(page.locator('#toast.show')).toContainText('240 znaków');
    // znak wstawiony w środek pełnego pola też nie może zjeść końcówki
    const full = '9*'.repeat(119) + '87';
    await setExpr(page, full);
    await setExpr(page, '1+' + full);
    await expect(field).toHaveValue(full);
  });

  test('bardzo długie działanie nie wiesza aplikacji', async ({ page }) => {
    await waitAppReady(page);
    for (const v of ['(9^8192)^8192', '1000!^8192', '9999999999^8192', '9^8192*'.repeat(30) + '1', '1/7+'.repeat(59) + '1', '9'.repeat(235) + '^999']) {
      const ms = await page.evaluate((val) => {
        const el = document.getElementById('calcExpr'), t = performance.now();
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        void document.body.offsetHeight;
        return performance.now() - t;
      }, v);
      expect(ms, v.slice(0, 30)).toBeLessThan(1500); // przed poprawką 14 s albo bez końca
    }
    await setExpr(page, '(9^8192)^8192/2');
    await expect(page.locator('#calcResult')).toContainText('Liczba za duża');
  });

  test('po „=” kursor stoi na końcu liczby i ma pełną wysokość', async ({ page }) => {
    await waitAppReady(page);
    await page.locator('#calcExpr').focus();
    await setExpr(page, '1234567*2345/7+99999*12345-777777/13+5');
    await page.waitForTimeout(600); // pauza celowa: wzór ma się dociągnąć do zmniejszonej skali, dopiero wtedy błąd było widać
    await press(page, '=');
    const caret = () => page.evaluate(() => {
      const c = document.querySelector('.calc-caret'), ink = document.querySelector('#calcFormula').firstElementChild;
      if (!c || c.hidden || !ink) return null;
      const q = c.getBoundingClientRect(), r = ink.getBoundingClientRect();
      return { off: Math.abs(q.x - r.right), ratio: q.height / r.height };
    });
    await expect.poll(async () => (await caret())?.off ?? 999).toBeLessThan(5);
    expect((await caret()).ratio).toBeGreaterThan(0.75);
  });

  test('Escape zamyka tylko to, co leży na kalkulatorze', async ({ page }) => {
    await waitAppReady(page);
    const field = page.locator('#calcExpr');
    const layers = {
      'historia': '#openHistory',
      'ustawienia': '#settingsBtn',
      'narzędzia': '#bottomNav [data-nav="tools"]',
    };
    for (const focus of [true, false]) {
      for (const [name, sel] of Object.entries(layers)) {
        if (!await page.locator(sel).isVisible()) continue;
        await setExpr(page, '12+30');
        await page.evaluate((f) => { const el = document.getElementById('calcExpr'); if (f) el.focus(); else el.blur(); }, focus);
        await page.evaluate((s) => document.querySelector(s).click(), sel);
        await page.waitForTimeout(150); // pauza celowa: warstwa ma się otworzyć i przejąć fokus
        await page.keyboard.press('Escape');
        await expect(field, name).toHaveValue('12+30');
        await expect(page.locator('body'), name).not.toHaveClass(/history-open|settings-open/);
      }
    }
    await page.keyboard.press('Escape'); // bez warstwy dalej działa jak AC
    await expect(field).toHaveValue('');
  });

  test('historia: długi wynik w jednej linii, kopia pełna, stuknięcie liczy dalej na pełnej liczbie', async ({ page }) => {
    await waitAppReady(page);
    for (const v of ['2^1000', '7^300', '2^100']) { await setExpr(page, v); await press(page, '='); }
    const row = (i) => page.locator('#historyList .history-item').nth(i).locator('.result');
    if (await page.locator('#openHistory').isVisible()) await page.locator('#openHistory').click(); // na komputerze historia stoi obok na stałe
    await expect(row(2)).toHaveText('≈ 1,071509 · 10³⁰¹ 302 cyfry');
    await expect(row(1)).toHaveText('≈ 3,383857 · 10²⁵³ 254 cyfry');
    await expect(row(0)).toHaveText('≈ 1,267651 · 10³⁰ 31 cyfr');
    const lines = await row(2).evaluate((el) => { const r = document.createRange(); r.selectNode(el.firstChild); return r.getClientRects().length; });
    expect(lines).toBe(1);
    const copied = await page.evaluate(async () => {
      let got = '';
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { got = t; return Promise.resolve(); } } });
      document.querySelectorAll('#historyList .history-item')[2].querySelector('.hist-copy').click();
      await new Promise((r) => setTimeout(r, 50));
      return got;
    });
    expect(copied.replace(/[\s\u00a0\u202f]/g, '')).toBe('2^1000=' + (2n ** 1000n).toString());
    await row(2).click();
    await press(page, '÷'); await press(page, '2');
    const s = await readScreen(page);
    expect(mismatch(s.text, s.approx, { dec6: (2n ** 999n).toString(), exact: true })).toBe(null);
    await setExpr(page, 'ans+1');
    const a = await readScreen(page);
    expect(mismatch(a.text, a.approx, { dec6: (2n ** 1000n + 1n).toString(), exact: true })).toBe(null);
  });

  test('notatnik: wielkie liczby wchodzą do „razem” i do zmiennych', async ({ page }) => {
    await waitAppReady(page);
    const got = await page.evaluate(() => window.__matm0.evalNotepadLines('masa: 123456789012345678\n10\nrazem\n@masa/2').map((l) => l.text));
    expect(got.map((t) => t.replace(/[\s\u00a0]/g, ''))).toEqual(['123456789012345678', '10', '123456789012345688', '61728394506172839']);
  });

  test('„≈” stoi tylko przy wyniku, który ekran ucina', async ({ page }) => {
    await waitAppReady(page);
    for (const [v, text, approx] of [
      ['6285,18-6058,98', '226,2', false], ['404-99%', '4,04', false], ['10000-9832,39', '167,61', false],
      ['8842355,14115387', '8842355,141154', true], ['72132841270038334102 mod 293', '123', false],
    ]) {
      await setExpr(page, v);
      const s = await readScreen(page);
      expect([v, s.text.replace(/[\s\u00a0\u202f]/g, ''), s.approx]).toEqual([v, text, approx]);
    }
  });

  test('notatnik ze zmienną o tysiącach cyfr nie zamarza', async ({ page }) => {
    await waitAppReady(page);
    await openNotepad(page);
    for (const x of ['1000!', '9^8192']) {
      const ms = await page.evaluate((v) => {
        const el = document.querySelector('textarea.np-text'), t = performance.now();
        el.value = `masa: ${v}\n@masa + 1\n@masa / 3\n7000+7`;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        void document.body.offsetHeight;
        return new Promise((done) => {
          (function k() { // ekran żyje dopiero, gdy ostatnia linia ma wynik
            if (/7\s?007/.test(document.getElementById('npEditor').textContent) || performance.now() - t > 20000) done(performance.now() - t);
            else requestAnimationFrame(k);
          })();
        });
      }, x);
      console.log(`notatnik ${x}: ${Math.round(ms)} ms`);
      const chip = page.locator('#npEditor .np-res').first();
      await expect(chip).toHaveText(x === '1000!' ? '≈ 4,023873 · 10²⁵⁶⁷' : '≈ 1,427701 · 10⁷⁸¹⁷');
      expect((await chip.getAttribute('data-eq')).replace(/\D/g, '').length).toBeGreaterThan(2500); // pełna liczba w podpowiedzi
      expect(ms, x).toBeLessThan(1500); // przed poprawką 4 s i 30 s: silnik i osobny element na każdą cyfrę
      await page.evaluate(() => { const el = document.querySelector('textarea.np-text'); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
    }
  });

  test('40 cen w jednej linii: suma w polu, w notatniku i w „razem”; panel zmiennych skraca wielką liczbę', async ({ page }) => {
    await waitAppReady(page);
    await setExpr(page, '12,99+8,49+'.repeat(20) + '1,00 zł'); // 228 znaków, mieści się w polu
    expect((await readScreen(page)).text.replace(/[\s\u00a0\u202f]/g, '')).toBe('430,60zł');
    await openNotepad(page);
    await page.evaluate(() => {
      const el = document.querySelector('textarea.np-text');
      el.value = '12,99 zł + 8,49 zł + '.repeat(20) + '1 zł\nchleb: 5 zł\nrazem\n---\nmasa: 1000!';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#npEditor .np-res').nth(0)).toHaveText(/^430,60\szł$/);
    await expect(page.locator('#npEditor .np-res').nth(2)).toHaveText(/^435,60\szł$/);
    await expect(page.locator('.np-var-chip[data-var="masa"] small')).toHaveText('≈ 4,023873 · 10²⁵⁶⁷');
  });

  test('za długi wzór wstawiany z zewnątrz nie rusza pola', async ({ page }) => {
    await waitAppReady(page);
    for (const v of ['12+30', '']) {
      await setExpr(page, v);
      await page.evaluate(() => window.__matm0.setCalcExpression('1+'.repeat(130) + '1'));
      await expect(page.locator('#calcExpr')).toHaveValue(v);
      await expect(page.locator('#toast.show')).toContainText('240 znaków');
    }
  });
}

module.exports = { defineBigNumberTests };
