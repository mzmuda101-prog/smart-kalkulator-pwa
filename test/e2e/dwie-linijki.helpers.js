// Długie działanie w polu na dwie linijki (v1.09.81). Miejsca, które zakładały jedną linijkę, i ich testy:
//   rozmiar i łamanie ........ „każdy ekran”            kursor i stuknięcie ... „stuknięcie w każdy znak”
//   pisanie i kasowanie ...... „bez migania”            strzałki .............. „strzałki”
//   lupa i przeciąganie ...... „lupa”                   podwójne stuknięcie ... „podwójne stuknięcie”
//   przewijanie i mgła ....... „jeden długi czynnik”    historia, szara linijka „po =”
//   podpowiedzi .............. „chipy”                  tekst ↔ rysunek ....... „podwójne stuknięcie”
//   ruch ..................... „ograniczony ruch”       obrót ekranu .......... „obrót”
const { expect } = require('playwright/test');
const { settle, waitLoupeOpen } = require('./settle.helpers');

const NAGRANIE = '64·6464·64·4611·464646·46464646·46464646·6444·444·43434334·4343434·434334·4443434344';
const osiem = NAGRANIE.split('·').slice(0, 8).join('·');
const PRZYKLADY = {
  osiem, nagranie: NAGRANIE, wynik1: NAGRANIE.split('·').slice(0, 6).join('+'),
  suma: '4520+4364−4431+4627÷4480+4390+4512+4555',
  bloki: '1234567+1/2+√(2)+7654321·(1111111+2)+2^10',
  liczba: '1234567890'.repeat(6),
  liczbaPlus: '12+' + '1234567890'.repeat(5),
};
const EKRANY = { 'telefon 320': [320, 568], 'telefon 390': [390, 844], 'telefon 430': [430, 932], 'iPad pionowo': [820, 1180], 'iPad poziomo': [1180, 820], komputer: [1440, 900] };

async function open(page, w = 390, h = 844) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const sp = document.getElementById('appSplash'), cs = sp && getComputedStyle(sp); // ukryty ekran powitalny zostaje w DOM
    return !!window.MATM0_TEX && (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0');
  }, null, { timeout: 20000 });
}
async function put(page, v) { await page.locator('#calcExpr').fill(v); await settle(page); }

/** Co widać: linijki, wielkość znaków, położenie względem pola i wyniku, klocki rozcięte złamaniem. */
const look = (page) => page.evaluate(() => {
  const f = document.getElementById('calcFormula'), ink = f.firstElementChild, base = ink.querySelector('.ML__base');
  const br = base.querySelector('.fx-br'), fr = f.getBoundingClientRect(), mid = br && (br.getBoundingClientRect().top + br.getBoundingClientRect().bottom) / 2;
  const all = [...base.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  const kids = [...base.children].filter((c) => c !== br && c.textContent.trim());
  const draw = document.getElementById('calcResultDraw'), res = (draw.hidden ? document.getElementById('calcResult') : draw).getBoundingClientRect();
  const s = new DOMMatrix(getComputedStyle(ink).transform).a;
  const c = document.querySelector('.calc-caret'), cr = c && !c.hidden ? c.getBoundingClientRect() : null;
  const chip = document.getElementById('calcLiveHint'), chr = !chip.hidden && getComputedStyle(chip).visibility === 'visible' ? chip.getBoundingClientRect() : null;
  return {
    lines: br ? 2 : 1, px: parseFloat(getComputedStyle(ink).fontSize) * s, scale: s,
    over: f.scrollWidth - f.clientWidth, fog: [f.classList.contains('can-scroll-start'), f.classList.contains('can-scroll-end')], scroll: f.scrollLeft,
    field: [fr.left, fr.top, fr.right, fr.bottom], ink: [Math.min(...all.map((r) => r.left)), Math.min(...all.map((r) => r.top)), Math.max(...all.map((r) => r.right)), Math.max(...all.map((r) => r.bottom))],
    resTop: res.top, brk: mid, second: br ? br.nextElementSibling.textContent.replace(/\u200b/g, '').trim() : '',
    cut: br ? kids.filter((k) => { const r = k.getBoundingClientRect(); return r.top + r.height * 0.3 < mid && r.bottom - r.height * 0.3 > mid; }).map((k) => k.textContent) : [],
    caret: cr && { x: cr.left, top: cr.top, bottom: cr.bottom, y: (cr.top + cr.bottom) / 2 }, chip: chr && [chr.top, chr.bottom],
    drawn: f.closest('.calc-display').classList.contains('is-drawn'), panel: f.closest('.calc-display').getBoundingClientRect().bottom,
  };
});
const sel = (page) => page.evaluate(() => { const e = document.getElementById('calcExpr'); return [e.selectionStart, e.selectionEnd]; });
/** Klocki najwyższego poziomu z pozycją końca w zapisie (tylko działania z samych cyfr i znaków). */
const tokens = (page) => page.evaluate(() => {
  let pos = 0;
  const mid = (() => { const e = document.querySelector('#calcFormula .fx-br'), b = e && e.getBoundingClientRect(); return b ? (b.top + b.bottom) / 2 : Infinity; })();
  return [...document.querySelectorAll('#calcFormula .ML__base > *')].filter((e) => e.textContent.trim()).map((e) => {
    const r = e.getBoundingClientRect(), t = e.textContent.replace(/\u200b/g, '').trim();
    pos += t.length;
    return { t, from: pos - t.length, to: pos, left: r.left, right: r.right, y: (r.top + r.bottom) / 2, low: (r.top + r.bottom) / 2 > mid };
  });
});

/** Czy pole ucina znaki górą albo dołem: paski tuż nad i pod polem zmieniają się po zdjęciu przycinania (pudełko czcionki bywa wyższe niż znak). */
async function uciete(page, [l, t, r, b]) {
  const paski = async () => Buffer.concat([await page.screenshot({ clip: { x: l, y: t - 8, width: r - l, height: 8 }, caret: 'hide' }), await page.screenshot({ clip: { x: l, y: b, width: r - l, height: 6 }, caret: 'hide' })]);
  const style = await page.addStyleTag({ content: '.calc-caret { visibility: hidden !important; }' });
  const przed = await paski();
  const bez = await page.addStyleTag({ content: '#calcFormula, .calc-expr-wrap { overflow: visible !important; -webkit-mask: none !important; mask: none !important; contain: none !important; clip-path: none !important; }' });
  const po = await paski();
  for (const x of [bez, style]) await x.evaluate((e) => e.remove());
  return !przed.equals(po);
}

/** @param {any} test */
function defineTwoLineTests(test) {
  test('każdy ekran: czytelne znaki, złamanie tylko przed znakiem działania, nic na wyniku', async ({ page }) => {
    const seen = {};
    for (const [ekran, [w, h]] of Object.entries(EKRANY)) {
      await open(page, w, h);
      for (const [nazwa, q] of Object.entries(PRZYKLADY)) {
        await put(page, q);
        const r = await look(page), gdzie = `${ekran}, ${nazwa}: ${JSON.stringify(r)}`;
        seen[ekran + '/' + nazwa] = r.lines;
        expect(r.px, gdzie).toBeGreaterThanOrEqual(16);
        expect(r.ink[3], 'wchodzi na wynik — ' + gdzie).toBeLessThanOrEqual(r.resTop + 1);
        if (r.ink[1] < r.field[1] || r.ink[3] > r.field[3]) expect(await uciete(page, r.field), 'ucięte znaki — ' + gdzie).toBe(false);
        expect(r.cut, 'klocek na dwóch linijkach — ' + gdzie).toEqual([]);
        if (r.lines === 2) {
          expect(r.second, gdzie).toMatch(/^[+−·⋅÷=]$/);
          expect(r.ink[2], 'druga linijka wystaje — ' + gdzie).toBeLessThanOrEqual(r.field[2]);
          expect(r.over, gdzie).toBeLessThanOrEqual(0);
        } else if (r.over > 2) {
          expect(r.fog[0], 'mgła na brzegu — ' + gdzie).toBe(true);
          expect(r.caret.x, 'kursor poza polem — ' + gdzie).toBeLessThanOrEqual(r.field[2]);
        }
      }
      await put(page, '64·6464+2');
      const krotkie = await look(page);
      expect(krotkie.lines).toBe(1);
      expect(krotkie.scale, ekran).toBeGreaterThan(0.95); // iPad poziomo: 0,97 od wysokości pola, jak przed zmianą
    }
    for (const e of ['telefon 390', 'telefon 430', 'iPad pionowo']) {
      expect(seen[e + '/' + (e === 'iPad pionowo' ? 'nagranie' : 'osiem')], e).toBe(2);
      expect(seen[e + '/liczba'], 'jedna liczba się nie łamie').toBe(1);
    }
    expect(seen['telefon 390/suma']).toBe(2);
    expect(seen['telefon 390/bloki']).toBe(2);
  });

  test('bez migania: pisanie i kasowanie dają te same układy, a przy jednej długości układ się nie zmienia', async ({ page }) => {
    await open(page);
    await page.locator('#calcExpr').focus();
    // każda klatka: ile linijek przy jakim zapisie (rysunek już dla tego zapisu)
    await page.evaluate(() => {
      window.__log = {};
      const f = document.getElementById('calcFormula'), e = document.getElementById('calcExpr');
      (function tick() {
        const b = f.querySelector('.ML__base');
        const drawn = b ? b.textContent.replace(/[\u200b\s□]/g, '').replace(/⋅/g, '·') : '';
        if (b && drawn === e.value) { const l = window.__log[e.value] = window.__log[e.value] || [], v = b.querySelector('.fx-br') ? 2 : 1; if (l[l.length - 1] !== v) l.push(v); }
        requestAnimationFrame(tick);
      })();
    });
    const tam = [];
    for (const ch of osiem) { await page.keyboard.type(ch); await settle(page, { frames: 3 }); const r = await look(page); tam.push([r.lines, r.scale.toFixed(2)].join('/')); expect(r.px).toBeGreaterThanOrEqual(16); }
    const linie = tam.map((x) => +x[0]);
    expect(linie.filter((l, i) => i && l !== linie[i - 1]), 'przy pisaniu jedno przejście 1 → 2: ' + tam.join(' ')).toEqual([2]);
    for (let i = osiem.length - 1; i > 0; i--) {
      await page.keyboard.press('Backspace'); await settle(page, { frames: 3 });
      const r = await look(page);
      expect([r.lines, r.scale.toFixed(2)].join('/'), 'kasowanie do ' + osiem.slice(0, i)).toBe(tam[i - 1]);
    }
    const log = await page.evaluate(() => window.__log);
    for (const [q, l] of Object.entries(log)) expect(l, 'miganie przy ' + q).toHaveLength(1);
  });

  test('stuknięcie w każdy znak obu linijek i obok linijek stawia kursor tam, gdzie palec', async ({ page }) => {
    await open(page);
    await put(page, osiem);
    const tap = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(340); await settle(page, { frames: 2 }); }; // > 320 ms: osobne stuknięcia, nie podwójne
    const toks = await tokens(page);
    expect(toks.filter((t) => t.low).length).toBeGreaterThan(1);
    for (const t of toks) {
      await tap(t.right - 1, t.y);
      expect(await sel(page), 'za „' + t.t + '”').toEqual([t.to, t.to]);
      const c = (await look(page)).caret;
      expect(Math.abs(c.x - t.right), 'kreska za „' + t.t + '”').toBeLessThanOrEqual(5);
      expect(Math.abs(c.y - t.y)).toBeLessThanOrEqual(5);
    }
    const gorna = toks.filter((t) => !t.low), dolna = toks.filter((t) => t.low), koniec1 = gorna[gorna.length - 1];
    await tap(koniec1.right + 25, koniec1.y); // na prawo od pierwszej linijki = jej koniec
    expect(await sel(page)).toEqual([koniec1.to, koniec1.to]);
    expect((await look(page)).caret.y).toBeLessThan((await look(page)).brk);
    await tap(dolna[dolna.length - 1].right + 40, dolna[0].y); // na prawo od drugiej = koniec działania
    expect(await sel(page)).toEqual([osiem.length, osiem.length]);
    await tap(gorna[0].left - 5, gorna[0].y);
    expect(await sel(page)).toEqual([0, 0]);
    // wpis w środku drugiej linijki trafia w to miejsce
    await tap(dolna[1].right - 1, dolna[1].y);
    await page.keyboard.type('7');
    await expect(page.locator('#calcExpr')).toHaveValue(osiem.slice(0, dolna[1].to) + '7' + osiem.slice(dolna[1].to));
  });

  test('strzałki: ← → przez złamanie po kolei, ↑ ↓ między linijkami', async ({ page }) => {
    await open(page);
    await put(page, osiem);
    const toks = await tokens(page), pierwsza = toks.find((t) => t.low);
    for (let p = osiem.length - 1; p >= pierwsza.from - 2; p--) {
      await page.keyboard.press('ArrowLeft'); await settle(page, { frames: 2 });
      expect(await sel(page)).toEqual([p, p]);
      const r = await look(page), h = r.caret.bottom - r.caret.top;
      expect(r.caret.y > r.brk, 'linijka przy pozycji ' + p).toBe(p > pierwsza.from); // przed znakiem działania = koniec pierwszej linijki
      expect(h, 'kreska przez obie linijki przy ' + p).toBeLessThan(40);
    }
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await settle(page);
    expect(await sel(page)).toEqual([pierwsza.to, pierwsza.to]);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await settle(page);
    const dol = (await look(page)).caret;
    await page.keyboard.press('ArrowUp'); await settle(page);
    const gora = await look(page);
    expect(gora.caret.y).toBeLessThan(gora.brk);
    expect(Math.abs(gora.caret.x - dol.x)).toBeLessThanOrEqual(8);
    await page.keyboard.press('ArrowDown'); await settle(page);
    expect(Math.abs((await look(page)).caret.x - dol.x)).toBeLessThanOrEqual(8);
    expect((await look(page)).caret.y).toBeGreaterThan(gora.brk);
    await expect(page.locator('#calcExpr')).toHaveValue(osiem);
  });

  test('lupa: przeciąganie między linijkami, ta sama geometria w lupie', async ({ page }) => {
    await open(page);
    await put(page, osiem);
    const toks = await tokens(page), a = toks.filter((t) => t.low)[1], b = toks[2];
    await page.mouse.move(a.right - 1, a.y); await page.mouse.down(); await waitLoupeOpen(page);
    expect(await sel(page)).toEqual([a.to, a.to]);
    const l = await page.evaluate(() => {
      const i = document.querySelector('#calcFormula .calc-formula-ink'), k = document.querySelector('.calc-loupe-ink');
      const box = document.querySelector('.calc-loupe-box').getBoundingClientRect(), c = document.querySelector('.calc-loupe-caret').getBoundingClientRect();
      return { dw: i.offsetWidth - k.offsetWidth, dh: i.offsetHeight - k.offsetHeight, br: !!k.querySelector('.fx-br'), caretIn: c.left > box.left && c.right < box.right && c.top >= box.top && c.bottom <= box.bottom };
    });
    expect(l).toEqual({ dw: 0, dh: 0, br: true, caretIn: true });
    await page.mouse.move(b.right - 1, b.y, { steps: 6 }); await settle(page);
    expect(await sel(page)).toEqual([b.to, b.to]);
    expect((await look(page)).caret.y).toBeLessThan((await look(page)).brk);
    await page.mouse.up(); await settle(page);
    expect(await sel(page)).toEqual([b.to, b.to]);
  });

  test('podwójne stuknięcie zaznacza liczbę w drugiej linijce, a powrót na koniec oddaje rysunek w dwóch linijkach', async ({ page }) => {
    await open(page);
    await put(page, osiem);
    const t = (await tokens(page)).filter((x) => x.low)[1];
    const x = (t.left + t.right) / 2;
    // w WebKit Playwright robi z dwóch stuknięć dwa osobne kliknięcia (detail = 1), prawdziwy iPhone liczy je razem — stąd dblclick
    if (page.context().browser().browserType().name() === 'webkit') await page.mouse.dblclick(x, t.y);
    else { await page.touchscreen.tap(x, t.y); await page.touchscreen.tap(x, t.y); }
    await settle(page);
    const [s, e] = await sel(page);
    expect(osiem.slice(s, e)).toBe(t.t);
    await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.setSelectionRange(el.value.length, el.value.length); }); await settle(page);
    const r = await look(page);
    expect([r.drawn, r.lines]).toEqual([true, 2]);
    expect(r.caret.y).toBeGreaterThan(r.brk);
  });

  test('jeden długi czynnik się przewija: jedna linijka, mgła po stronie schowanej, stuknięcie po przewinięciu trafia', async ({ page }) => {
    await open(page);
    const q = PRZYKLADY.liczbaPlus;
    await put(page, q);
    const r = await look(page);
    expect([r.lines, r.fog[0]]).toEqual([1, true]);
    await page.mouse.move(100, r.caret.y); await page.mouse.down(); await page.mouse.move(180, r.caret.y, { steps: 5 }); await page.mouse.move(330, r.caret.y, { steps: 5 }); await page.mouse.up();
    await settle(page);
    const po = await look(page);
    expect(po.scroll).toBeLessThan(r.scroll - 150);
    expect(po.fog[1]).toBe(true);
    await page.waitForTimeout(360); // po przesunięciu stuknięcia są przez chwilę wyciszone
    await page.touchscreen.tap(200, r.caret.y); await settle(page);
    const c = await look(page);
    expect(Math.abs(c.caret.x - 200)).toBeLessThanOrEqual(8);
  });

  test('po „=”: szara linijka nie wchodzi na zapis ani wynik, stuknięcie i historia oddają działanie w dwóch linijkach', async ({ page }) => {
    await open(page);
    const q = PRZYKLADY.suma;
    await put(page, q);
    await page.keyboard.press('Enter'); await settle(page);
    const prev = page.locator('#calcPrev');
    await expect(prev).toBeVisible();
    const p = await prev.boundingBox(), r = await look(page);
    expect(p.y).toBeGreaterThanOrEqual(r.ink[3]);
    await prev.click(); await settle(page);
    await expect(page.locator('#calcExpr')).toHaveValue(q);
    expect((await look(page)).lines).toBe(2);
    await put(page, '');
    await page.locator('#calcExpr').press('ArrowUp'); await settle(page);
    await expect(page.locator('#calcExpr')).toHaveValue(q);
    expect((await look(page)).lines).toBe(2);
  });

  test('chipy podpowiedzi mają swoje miejsce pod dwiema linijkami', async ({ page }) => {
    await open(page);
    await put(page, 'x^2+12345·x+4567890·x+1234567·x−7654321+1');
    await page.waitForTimeout(600); await settle(page); // podpowiedź przychodzi po chwili bez pisania
    const r = await look(page);
    expect(r.lines).toBe(2);
    expect(r.chip, 'chipy (Pochodna, Dziedzina…) widoczne').not.toBeNull();
    expect(r.chip[0]).toBeGreaterThanOrEqual(r.ink[3]);
    expect(r.chip[1]).toBeLessThanOrEqual(r.panel);
  });

  test('obrót: kursor zostaje na końcu działania przy każdej zmianie układu, także bez zmiany skali', async ({ page }) => {
    await open(page);
    const S = '1234567+7654321+4444444+9876543+1111111', uklady = new Set();
    for (const q of [S, S + '+2222222+3333333', S + '+2222222+3333333+4444444+5555555', '64·6464']) {
      await put(page, q);
      for (const [w, h] of [[844, 390], [390, 844], [320, 568], [390, 844], [430, 932], [390, 844]]) {
        await page.setViewportSize({ width: w, height: h });
        await settle(page);
        await page.waitForTimeout(350); // pauza celowa: układ po obrocie dopasowuje się po 150 ms
        const r = await look(page), t = (await tokens(page)).pop(), gdzie = `${w}×${h} ${q} ${JSON.stringify(r)}`;
        uklady.add(r.lines + (r.over > 2 ? 'p' : ''));
        expect(Math.abs(r.caret.x - t.right), 'kreska za ostatnim znakiem — ' + gdzie).toBeLessThanOrEqual(5);
        expect(Math.abs(r.caret.y - t.y), gdzie).toBeLessThanOrEqual(5);
        expect(r.caret.x, 'kreska poza polem — ' + gdzie).toBeLessThanOrEqual(r.field[2] + 1);
      }
    }
    expect([...uklady].sort()).toEqual(['1', '1p', '2']);
  });

  test('równanie z ułamkiem w wyniku: całość w dwóch linijkach, wynik oddaje brakujące miejsce', async ({ page }) => {
    for (const [w, h] of [[390, 844], [430, 932]]) {
      await open(page, w, h);
      for (const q of ['1234567·x+7654321−4444444=9876543·x+1111111', '12345·x+7654321−4444444=98765·x+1111111', '1234567·x+7654321−4444444=9876543·x+1111111']) {
        await put(page, q);
        await page.waitForTimeout(500); // pauza celowa: wynik rysowany dosuwa się po zapisie
        const r = await look(page), gdzie = `${w} ${q} ${JSON.stringify(r)}`;
        expect([r.lines, r.over <= 0], gdzie).toEqual([2, true]);
        expect(r.px, gdzie).toBeGreaterThanOrEqual(16);
        expect(r.ink[3], 'wchodzi na wynik — ' + gdzie).toBeLessThanOrEqual(r.resTop + 1);
        const res = await page.evaluate(() => { const d = document.getElementById('calcResultDraw'), i = d.firstElementChild.getBoundingClientRect(), b = d.getBoundingClientRect(); return { top: i.top - b.top, bottom: b.bottom - i.bottom, px: parseFloat(getComputedStyle(d.firstElementChild).fontSize) }; });
        expect(Math.min(res.top, res.bottom), 'ucięty wynik — ' + gdzie).toBeGreaterThanOrEqual(-1);
        expect(res.px, 'wynik dalej duży — ' + gdzie).toBeGreaterThanOrEqual(24);
      }
    }
  });

  test('równanie: pisanie i kasowanie dają przy każdej długości tyle samo linijek', async ({ page }) => {
    await open(page);
    const q = '1234567·x+7654321−4444444=9876543·x+1111111', tam = {}, wroc = {};
    await put(page, q.slice(0, 20));
    for (const k of q.slice(20)) { await page.keyboard.type(k); await settle(page); const r = await look(page); tam[q.slice(0, 20).length + Object.keys(tam).length + 1] = r.lines; }
    for (let n = q.length; n > 21; n--) { wroc[n] = (await look(page)).lines; await page.keyboard.press('Backspace'); await settle(page); }
    for (const n of Object.keys(wroc)) expect([n, wroc[n]]).toEqual([n, tam[n]]);
    expect(Object.values(tam).filter((l, i, a) => i && l !== a[i - 1]).length, 'jedna zmiana układu').toBe(1);
  });

  test('„Uzupełnij licznik” i „Uzupełnij mianownik” są widoczne pod złamanym działaniem', async ({ page }) => {
    await open(page);
    await put(page, '1234567+7654321+4444444+9876543+1111111');
    await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(24, 24); });
    await settle(page);
    const hint = page.locator('#calcLiveHint');
    for (const [klawisz, napis] of [['/', 'Uzupełnij licznik'], ['3', 'Uzupełnij mianownik']]) {
      await page.keyboard.type(klawisz);
      await expect(hint).toHaveText(napis);
      await settle(page);
      await expect(hint).not.toHaveClass(/is-noroom/);
      const r = await page.evaluate(() => {
        const k = document.querySelector('#calcLiveHint > *').getBoundingClientRect();
        const slots = [...document.querySelectorAll('#calcFormula .calc-slot')].map((s) => s.getBoundingClientRect().bottom);
        return { top: k.top, bottom: k.bottom, slot: Math.max(...slots), res: document.getElementById('calcResult').getBoundingClientRect().top };
      });
      expect((await look(page)).lines).toBe(2);
      expect(r.top, 'podpowiedź na okienku — ' + JSON.stringify(r)).toBeGreaterThanOrEqual(r.slot);
      expect(r.bottom).toBeLessThanOrEqual(r.res);
    }
  });

  test('złamanie najpierw przed + − =, a przed · tylko w samym iloczynie', async ({ page }) => {
    await open(page);
    for (const q of ['1234567·x+7654321·x+4444444·x+9876543·x+11111·x', '4520·4364−4431·4627+4390·4512+4555·12', '64·6464+64·4611+464646·46464646·12']) {
      await put(page, q);
      const r = await look(page);
      expect(r.lines, q).toBe(2);
      expect(r.second, q).toMatch(/^[+−=]$/);
    }
    await put(page, osiem);
    expect((await look(page)).second).toMatch(/^[·⋅]$/);
    await put(page, '12+' + osiem); // pierwszy plus za wcześnie: reszta nie wejdzie do drugiej linijki
    const r = await look(page);
    expect([r.lines, /^[·⋅]$/.test(r.second)]).toEqual([2, true]);
  });

  test('obrót ekranu i ograniczony ruch', async ({ page }) => {
    await open(page);
    await put(page, osiem);
    expect((await look(page)).lines).toBe(2);
    await page.setViewportSize({ width: 820, height: 1180 }); await settle(page);
    const szeroko = await look(page);
    expect(szeroko.lines).toBe(1);
    expect(szeroko.caret.x).toBeGreaterThan(szeroko.ink[2] - 6);
    await page.setViewportSize({ width: 390, height: 844 }); await settle(page);
    const wasko = await look(page);
    expect(wasko.lines).toBe(2);
    expect(wasko.caret.y).toBeGreaterThan(wasko.brk);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await put(page, osiem.slice(0, 20));
    const ruch = await page.evaluate(async (v) => {
      const e = document.getElementById('calcExpr'), ink = document.querySelector('.calc-formula-ink');
      let max = 0;
      e.value = v; e.setSelectionRange(v.length, v.length); e.dispatchEvent(new Event('input', { bubbles: true }));
      for (let i = 0; i < 12; i++) { await new Promise((r) => requestAnimationFrame(r)); max = Math.max(max, ink.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length); }
      return { max, lines: ink._fxLines };
    }, osiem);
    expect(ruch).toEqual({ max: 0, lines: 2 });
  });

  // ── Długa część w nawiasie, liczniku albo mianowniku (v1.09.86) ──
  test('średnia z dziesięciu pomiarów widać w całości: ÷, ułamek, mianownik, potęga, niedomknięty nawias', async ({ page }) => {
    for (const [ekran, [w, h]] of Object.entries(EKRANY)) {
      await open(page, w, h);
      for (const [nazwa, q] of Object.entries(WEWNATRZ)) {
        await put(page, q);
        const r = await inside(page), gdzie = `${ekran}, ${nazwa}: ${JSON.stringify(r)}`;
        // ułamek może lekko zmaleć, żeby zmieścić się w dwóch linijkach; na 320 px długi ułamek bardziej, bo wcześniej ginął początek działania
        expect(r.px, gdzie).toBeGreaterThanOrEqual(ekran !== 'telefon 320' ? 15 : /^(otwarty|funkcja)$/.test(nazwa) ? 16 : 11);
        expect(r.wPietrze, 'licznik i mianownik: najwyżej dwie linijki — ' + gdzie).toBeLessThanOrEqual(1);
        expect(r.zle, 'złamanie tylko przed znakiem działania, nigdy przed minusem liczby — ' + gdzie).toEqual([]);
        expect(r.pietra, 'licznik nad kreską, mianownik pod — ' + gdzie).toBe(true);
        if (w < 390 || (ekran === 'iPad poziomo' && nazwa === 'zagniezdzony')) continue; // za mało miejsca: 320 px szerokości, pole 38 px wysokości
        expect(r.over, 'widać całość — ' + gdzie).toBeLessThanOrEqual(0);
        expect(r.poza, 'znaki poza polem — ' + gdzie).toEqual([]);
        expect(r.naWyniku, 'znaki na wyniku — ' + gdzie).toEqual([]);
        if (w < 500) expect(r.br, gdzie).toBeGreaterThan(0);
      }
    }
  });

  for (const nazwa of ['dziel', 'ulamek']) test(`pisanie i kasowanie znak po znaku (${nazwa}): całość zawsze widoczna, układ zależy tylko od zapisu`, async ({ page }) => {
    await open(page);
    await page.locator('#calcExpr').focus();
    const q = WEWNATRZ[nazwa], tam = [], uklad = (r) => [r.br, r.px, r.top].join('/');
    const val = () => page.locator('#calcExpr').inputValue();
    for (const ch of q) {
      await page.keyboard.type(ch); await settle(page, { frames: 3 });
      const r = await inside(page);
      expect(r.over, (await val()) + ' ' + JSON.stringify(r)).toBeLessThanOrEqual(0);
      expect(r.poza, await val()).toEqual([]);
      tam.push([await val(), uklad(r)]);
    }
    const linie = tam.map((t) => +t[1].split('/')[0]);
    if (nazwa === 'dziel') expect(linie, 'przy pisaniu linijek nie ubywa').toEqual([...linie].sort());
    for (let i = q.length - 1; i > 0; i--) {
      await page.keyboard.press('Backspace'); await settle(page, { frames: 3 });
      const z = await val(), wczesniej = tam.find((t) => t[0] === z);
      if (wczesniej) expect(uklad(await inside(page)), 'kasowanie do ' + z).toBe(wczesniej[1]);
    }
  });

  test('kursor i stuknięcie w nawiasie i ułamku: każda pozycja w swojej linijce, stuknięcie w kreskę wraca w to samo miejsce', async ({ page }) => {
    await open(page);
    for (const nazwa of ['dziel', 'ulamek', 'mianownik', 'potega']) for (const jak of ['wklejone', 'pisane']) {
      const q = WEWNATRZ[nazwa];
      if (jak === 'wklejone') await put(page, q); else { await put(page, ''); await page.locator('#calcExpr').focus(); await page.keyboard.type(q); await settle(page); }
      const n = await page.evaluate(() => document.getElementById('calcExpr').value.length);
      const wynik = await page.evaluate(async (n) => {
        const e = document.getElementById('calcExpr'), wrap = e.parentElement, zle = []; let sprawdzone = 0;
        const klatka = () => new Promise((r) => requestAnimationFrame(r));
        const caret = () => { const c = document.querySelector('.calc-caret'); if (!c || c.hidden) return null; const r = c.getBoundingClientRect(); return { x: r.left + 1, y: (r.top + r.bottom) / 2, h: r.height }; };
        for (let p = 1; p < n; p++) {
          if (!/[0-9]/.test(e.value[p - 1]) || !/[0-9.,+]/.test(e.value[p] || '')) continue; // pozycje w liczbach i przed plusem
          e.focus(); e.setSelectionRange(p, p); document.dispatchEvent(new Event('selectionchange')); await klatka(); await klatka();
          const c = caret();
          if (!c) { zle.push([p, 'brak kreski']); continue; }
          if (c.h > 40) zle.push([p, 'kreska przez kilka linijek', c.h]);
          e.setSelectionRange(0, 0);
          wrap.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: c.x, clientY: c.y, detail: 1 })); await klatka();
          if (e.selectionStart !== p) zle.push([p, 'stuknięcie daje', e.selectionStart]);
          const d = caret();
          if (!d || Math.abs(d.x - c.x) > 5 || Math.abs(d.y - c.y) > 5) zle.push([p, 'kreska gdzie indziej', c, d]);
          sprawdzone++;
        }
        return { zle, sprawdzone };
      }, n);
      expect(wynik.zle, `${nazwa} ${jak}`).toEqual([]);
      expect(wynik.sprawdzone, `${nazwa} ${jak}`).toBeGreaterThan(20);
    }
  });

  test('strzałki i lupa w złamanym liczniku: ← → po kolei, ↓ przez obie linijki do mianownika', async ({ page }) => {
    await open(page);
    await page.locator('#calcExpr').focus();
    await page.keyboard.type(WEWNATRZ.ulamek); await settle(page);
    const linie = () => page.evaluate(() => { const c = document.querySelector('.calc-caret').getBoundingClientRect(), k = document.querySelector('#calcFormula .ML__frac-line').getBoundingClientRect(); return { x: c.left, y: (c.top + c.bottom) / 2, kreska: k.top, br: [...document.querySelectorAll('#calcFormula .fx-br')].map((b) => b.getBoundingClientRect().top), sel: document.getElementById('calcExpr').selectionStart }; });
    for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowLeft'); }
    await settle(page);
    let r = await linie();
    expect(r.y, 'z mianownika wstecz = koniec licznika').toBeLessThan(r.kreska);
    expect(r.y).toBeGreaterThan(r.br[r.br.length - 1]);
    let x = r.x, poprz = r.sel;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('ArrowLeft'); await settle(page, { frames: 1 }); const n = await linie();
      expect(n.sel, 'co jeden znak').toBe(poprz - 1);
      poprz = n.sel;
    }
    r = await linie();
    expect(r.y, 'po cofnięciu przez złamanie: pierwsza linijka').toBeLessThan(r.br[0]);
    x = r.x;
    for (let i = 0; i < r.br.length; i++) {
      await page.keyboard.press('ArrowDown'); await settle(page); const n = await linie();
      expect(n.y).toBeGreaterThan(r.br[i]); expect(n.y).toBeLessThan(r.kreska);
      expect(Math.abs(n.x - x)).toBeLessThanOrEqual(12);
    }
    await page.keyboard.press('ArrowDown'); await settle(page);
    expect((await linie()).y, 'z ostatniej linijki licznika do mianownika').toBeGreaterThan(r.kreska);
    await page.keyboard.press('ArrowUp'); await settle(page);
    const wrocil = await linie();
    expect(wrocil.y).toBeLessThan(wrocil.kreska);
    // lupa: przytrzymanie w pierwszej linijce i przeciągnięcie do drugiej
    await page.mouse.move(120, r.br[0] - 12); await page.mouse.down(); await waitLoupeOpen(page);
    expect((await linie()).y).toBeLessThan(r.br[0]);
    const zgodna = await page.evaluate(() => { const i = document.querySelector('.calc-formula-ink'), k = document.querySelector('.calc-loupe-ink'); return [i.offsetWidth - k.offsetWidth, i.offsetHeight - k.offsetHeight]; });
    expect(zgodna).toEqual([0, 0]);
    await page.mouse.move(120, r.br[0] + 12, { steps: 5 }); await settle(page);
    const po = await linie();
    expect(po.y).toBeGreaterThan(r.br[0]); expect(po.y).toBeLessThan(r.kreska);
    await page.mouse.up(); await settle(page);
    expect((await linie()).sel).toBe(po.sel);
  });

  test('podświetlenie licznika w drugiej linijce nie dotyka cyfr nad nim', async ({ page }) => {
    await open(page);
    await put(page, '1234567+7654321+4444444+9876543+1111111');
    await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(24, 24); });
    for (const k of ['/', '3']) { // puste okienko, potem licznik z cyfrą
      await page.keyboard.type(k); await settle(page);
      const b = await page.evaluate(() => { const r = document.querySelector('#calcFormula .calc-slot--active, #calcFormula .is-active-scope').getBoundingClientRect(); return { x: r.left - 3, y: Math.floor(r.top) - 3, width: r.width + 6, height: 5 }; });
      const bezKreski = await page.addStyleTag({ content: '.calc-caret { visibility: hidden !important; }' });
      const jest = await page.screenshot({ clip: b });
      const bezTla = await page.addStyleTag({ content: '#calcFormula .calc-slot--active, #calcFormula .is-active-scope { background: none !important; box-shadow: none !important; transition: none !important; }' });
      expect(jest.equals(await page.screenshot({ clip: b })), 'tło na cyfrach linijki wyżej po „' + k + '”').toBe(true);
      for (const x of [bezTla, bezKreski]) await x.evaluate((e) => e.remove());
    }
  });

  test('licznik na trzy linijki to za dużo: zostaje jedna linijka i przesuwanie, a cofnięcie na początek pokazuje początek', async ({ page }) => {
    await open(page);
    await put(page, `(${POMIARY}+4.512+4.498+4.633+4.520+4.693)/15`);
    const r = await inside(page);
    expect([r.br, r.over > 0, r.px]).toEqual([0, true, 17]);
    await page.evaluate(() => { const e = document.getElementById('calcExpr'); e.focus(); e.setSelectionRange(1, 1); }); await settle(page);
    expect((await look(page)).scroll).toBeLessThanOrEqual(1);
  });

  test('to samo działanie wpisane w różnym tempie stawia wynik w tym samym miejscu', async ({ page }) => {
    await open(page);
    await page.locator('#calcExpr').focus();
    for (const q of ['2/3+1', '12·', '+++3']) {
      const miejsca = [];
      for (let i = 0; i < 18; i++) {
        await page.evaluate(() => { const f = document.getElementById('calcExpr'); f.value = ''; f.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.waitForTimeout(120 + i * 7); // pauza celowa: błąd zależał od chwili, w której przychodzi klawisz
        await page.keyboard.type(q, { delay: [0, 20, 60, 120][i % 4] });
        await settle(page);
        miejsca.push(await page.evaluate(() => [document.getElementById('calcResult').getBoundingClientRect().top, document.getElementById('calcFormula').clientHeight].map(Math.round).join('/')));
      }
      expect([...new Set(miejsca)], q).toHaveLength(1);
    }
  });

  test('ułamek w nawiasie, w liczniku i dwa ułamki obok siebie: nic nie jest ucięte ani na sobie', async ({ page }) => {
    const pol = POMIARY.slice(0, 41), podSoba = `(${POMIARY.slice(0, 23)})/10+(${POMIARY.slice(0, 23)})/10`;
    for (const [w, h] of [EKRANY['telefon 390'], EKRANY['telefon 430']]) for (const q of [`((${POMIARY})/10)`, `sin((${POMIARY})/10)`, `(1/2+${POMIARY.slice(0, 35)})/10`, `(${pol})/10+(${pol})/10`, podSoba, WEWNATRZ.ulamek, WEWNATRZ.oba]) {
      if (page.viewportSize().width !== w || page.url() === 'about:blank') {
        await open(page, w, h);
        await page.addStyleTag({ content: '#calcFormula .is-active-scope { background: none !important; box-shadow: none !important; transition: none !important; }' }); // liczą się znaki, nie tło
      }
      await put(page, q);
      const r = await inside(page), v = await look(page);
      if (r.over <= 0) expect(r.poza, q).toEqual([]);
      expect(r.pietra, q).toBe(true);
      expect(await uciete(page, v.field), 'ucięte znaki: ' + q).toBe(false);
      const luki = await page.evaluate(() => { // znaki kolejnych pięter w tej samej kolumnie: odstęp w pionie
        const f = [...document.querySelectorAll('#calcFormula .ML__mfrac')].filter((e) => !e.parentElement.closest('.ML__vlist-t')).map((e) => {
          const k = e.querySelectorAll('.ML__frac-line'), kreska = k[k.length - 1].getBoundingClientRect().top;
          const y = [...e.querySelectorAll('*')].filter((x) => !x.firstElementChild && x.textContent.replace(/\u200b/g, '').trim()).map((x) => x.getBoundingClientRect()).filter((b) => b.width).map((b) => (b.top + b.bottom) / 2);
          return { l: e.getBoundingClientRect().left, r: e.getBoundingClientRect().right, gora: Math.min(...y), dol: Math.max(...y), kreska };
        });
        return f.slice(1).filter((b, i) => b.l < f[i].r && b.r > f[i].l).map((b, i) => Math.round(b.gora - f[i].dol));
      });
      if (q === podSoba) expect(luki, 'ułamki stoją jeden pod drugim').toHaveLength(1);
      for (const l of luki) expect(l, 'odstęp między ułamkami: ' + q).toBeGreaterThanOrEqual(14);
    }
  });

  test('↑ ↓ w ułamku z dwiema linijkami na obu piętrach: linijka po linijce, w tym samym miejscu, bez wyjścia z ułamka', async ({ page }) => {
    await open(page);
    const e = page.locator('#calcExpr');
    for (const jak of ['pisane', 'wklejone']) {
      await e.focus(); await put(page, '');
      if (jak === 'pisane') await page.keyboard.type(WEWNATRZ.oba); else await put(page, WEWNATRZ.oba);
      await settle(page);
      expect((await inside(page)).br, jak).toBe(2);
      const start = await tapAt(page, 0, -10, 0.3);
      expect(start.linia, jak).toBe(0);
      const ida = [start];
      for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) { await page.keyboard.press(k); await settle(page); ida.push(await gdzieKreska(page)); }
      expect(ida.map((k) => k.linia), jak + JSON.stringify(ida)).toEqual([0, 1, 2, 3, 2, 1, 0]);
      for (const k of ida) expect(Math.abs(k.x - start.x), jak + JSON.stringify(ida)).toBeLessThanOrEqual(16);
      // z końca mianownika w górę: koniec linijki wyżej, nie miejsce za ułamkiem
      await tapAt(page, 1, 10, 0.98);
      const gora = [];
      for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowUp'); await settle(page); gora.push((await gdzieKreska(page)).linia); }
      expect(gora, jak).toEqual([2, 1, 0]);
    }
  });

  test('strzałki ↑ ↓ z ekranu (Wzory) chodzą po linijkach tak samo jak z klawiatury', async ({ page }) => {
    await open(page);
    await page.locator('.calc-keys-toggle:visible').first().click();
    const strzalka = async (dol) => { // przytrzymanie ← albo → i puszczenie na wariancie z dymka
      const b = await page.locator(`#calcGrid .calc-kb-util-btn[data-kb-util="${dol ? 'left' : 'right'}"]`).boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
      const opt = page.locator('.calc-alt-pop .calc-alt-opt').last();
      await expect(opt).toBeVisible();
      const o = await opt.boundingBox();
      await page.mouse.move(o.x + o.width / 2, o.y + o.height / 2, { steps: 4 }); await page.mouse.up();
      await expect(page.locator('.calc-alt-pop')).toHaveCount(0); await settle(page);
      return gdzieKreska(page);
    };
    for (const nazwa of ['ulamek', 'dziel', 'oba']) {
      await put(page, WEWNATRZ[nazwa]);
      const n = (await inside(page)).br, ile = nazwa === 'oba' ? 3 : 2;
      expect(n, nazwa).toBeGreaterThan(0);
      const start = await tapAt(page, 0, -10, 0.3), tam = [start.linia];
      for (let i = 0; i < ile; i++) tam.push((await strzalka(true)).linia);
      for (let i = 0; i < ile; i++) tam.push((await strzalka(false)).linia);
      expect(tam, nazwa).toEqual([...Array(ile + 1).keys(), ...[...Array(ile).keys()].reverse()]);
    }
  });

  test('stuknięcie obok linijki złamanego licznika: brzeg tej linijki, nie początek ani koniec działania', async ({ page }) => {
    await open(page);
    for (const nazwa of ['ulamek', 'obok']) for (const jak of ['wklejone', 'pisane']) {
      const e = page.locator('#calcExpr');
      await e.focus(); await put(page, '');
      if (jak === 'pisane') await page.keyboard.type(WEWNATRZ[nazwa]); else await put(page, WEWNATRZ[nazwa]);
      await settle(page);
      expect((await inside(page)).br, nazwa).toBeGreaterThan(0);
      const zlam = await page.evaluate(() => { const b = document.querySelector('#calcFormula .fx-br').nextElementSibling; return b.textContent.trim(); });
      expect(zlam).toBe('+');
      const prawo = await tapAt(page, 0, -10, 1, 12);
      expect(prawo.linia, `${nazwa} ${jak}: na prawo od pierwszej ${JSON.stringify(prawo)}`).toBe(0);
      const v = await e.inputValue();
      expect(v[prawo.sel], 'koniec linijki = tuż przed znakiem, od którego zaczyna się druga').toBe('+');
      if (nazwa === 'obok') continue; // po lewej stoi „5+”
      const lewo = await tapAt(page, 0, 10, 0, -8);
      expect(lewo.linia, `${jak}: na lewo od drugiej ${JSON.stringify(lewo)}`).toBe(1);
      expect(lewo.sel).toBeGreaterThan(prawo.sel); expect(lewo.sel).toBeLessThanOrEqual(prawo.sel + 2);
    }
  });

  test('stuknięcie kilka px za złamanym ułamkiem, także gdy linijka niżej jest szersza: koniec pierwszej linijki licznika', async ({ page }) => {
    const e = page.locator('#calcExpr'), pol = POMIARY.slice(0, 41);
    for (const [ekran, q] of [['telefon 390', WEWNATRZ.ulamek], ['telefon 430', `(${pol})/10+(${pol})/10`]]) {
      await open(page, ...EKRANY[ekran]);
      await put(page, q);
      expect((await inside(page)).wPietrze, q).toBe(1);
      for (const dx of [7, 12]) {
        const k = await tapAt(page, 0, -10, 1, dx);
        expect(k.linia, `${q} +${dx} px: ${JSON.stringify(k)}`).toBe(0);
        expect((await e.inputValue())[k.sel], `${q} +${dx} px`).toBe('+');
        expect(k.h, 'kreska w linijce, nie na cały ułamek').toBeLessThan(35);
      }
    }
  });

  test('↑ ↓ przy małym ułamku w złamanym piętrze: najpierw jego licznik i mianownik, potem następna linijka', async ({ page }) => {
    await open(page);
    const e = page.locator('#calcExpr'), suma = POMIARY.slice(0, 35);
    const stan = () => page.evaluate(() => {
      const top = document.querySelector('#calcFormula .ML__mfrac'), kreska = top.querySelector(':scope > .ML__vlist-t > .ML__vlist-r > .ML__vlist > span > .ML__frac-line').getBoundingClientRect().top;
      const c = document.querySelector('.calc-caret:not([hidden])').getBoundingClientRect(), y = (c.top + c.bottom) / 2, zl = document.querySelector('#calcFormula .fx-br').getBoundingClientRect();
      return { licznik: y < kreska, druga: y > (zl.top + zl.bottom) / 2, sel: document.getElementById('calcExpr').selectionStart, h: c.height };
    });
    const klawisz = async (k) => { await page.keyboard.press(k); await settle(page); return stan(); };
    for (const jak of ['wklejone', 'pisane']) {
      const wpisz = async (q) => { await e.focus(); await put(page, ''); if (jak === 'pisane') { const [a, b] = q.split('1/2+'); await page.keyboard.type(b ? a + '1/2' : q); if (b) { await page.keyboard.press('ArrowRight'); await page.keyboard.type('+' + b); } } else await put(page, q); await settle(page); expect((await inside(page)).br, q).toBe(1); }; // → wychodzi z małego mianownika
      const ustaw = async (tekst, za) => { const v = await e.inputValue(); await e.evaluate((el, p) => { el.focus(); el.setSelectionRange(p, p); document.dispatchEvent(new Event('selectionchange')); }, v.indexOf(tekst) + za); await settle(page); };
      // 1/2 w pierwszej linijce mianownika: kreska wewnętrznego ułamka nie jest kreską całego
      await wpisz(`5/(1/2+${suma})`);
      await ustaw('4.498', 3);
      let s = await stan();
      expect([s.licznik, s.druga], jak).toEqual([false, false]);
      s = await klawisz('ArrowDown'); expect([s.licznik, s.druga], jak + ' ↓ do drugiej linijki mianownika').toEqual([false, true]);
      s = await klawisz('ArrowUp'); expect([s.licznik, s.druga], jak + ' ↑ do pierwszej linijki mianownika').toEqual([false, false]);
      s = await klawisz('ArrowUp'); expect(s.sel, jak + ' ↑ do licznika').toBeLessThan((await e.inputValue()).indexOf('/') + 1); // miejsce w zapisie: przed „5” to zarazem początek działania, tam kursor rysuje się przed ułamkiem
      // 1/2 w pierwszej linijce licznika: 1 → 2 → druga linijka
      await wpisz(`(1/2+${suma})/10`);
      const v = await e.inputValue(), jeden = v.indexOf('1') + 1, dwa = v.indexOf('2') + 1;
      await ustaw('1', 1);
      s = await klawisz('ArrowDown'); expect([s.sel, s.druga], jak + ' ↓ z 1 do 2').toEqual([dwa, false]);
      s = await klawisz('ArrowUp'); expect(s.sel, jak + ' ↑ z 2 do 1').toBe(jeden);
      await klawisz('ArrowDown'); s = await klawisz('ArrowDown');
      expect([s.licznik, s.druga], jak + ' ↓ z 2 do drugiej linijki').toEqual([true, true]);
      // 1/2 w drugiej linijce licznika: ↑ z 2 do 1
      await wpisz(`(${suma}+1/2)/10`);
      const w = await e.inputValue(), a = w.lastIndexOf('+') + 1, j2 = w.indexOf('1', a) + 1, d2 = w.indexOf('2', a) + 1;
      await ustaw(w.slice(a), d2 - a);
      s = await klawisz('ArrowUp'); expect([s.sel, s.druga], jak + ' ↑ z 2 do 1 w drugiej linijce').toEqual([j2, true]);
      s = await klawisz('ArrowUp'); expect([s.licznik, s.druga], jak + ' ↑ z 1 do pierwszej linijki').toEqual([true, false]);
    }
  });

  test('znaki obok ułamka nie schodzą poniżej 17 px', async ({ page }) => {
    await open(page);
    for (const q of [`1/2+${POMIARY}+4.555+4.601+4.499`, `1/2+${POMIARY}`, WEWNATRZ.obok, `${POMIARY}+4.555+4.601+1/2`]) {
      await put(page, q);
      expect((await inside(page)).px, q).toBeGreaterThanOrEqual(17);
    }
  });

  test('niski ekran: gdy ułamek zostaje w jednej linijce, wynik ma pełną wielkość', async ({ page }) => {
    await open(page, 390, 560);
    const stan = async () => ({ br: (await inside(page)).br, ...await page.evaluate(() => ({ rows: document.querySelector('.calc-display').classList.contains('fx-rows'), font: parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize) })) });
    await put(page, '1+2');
    const pelny = (await stan()).font;
    await put(page, WEWNATRZ.oba);
    const proby = [];
    for (let i = 0; i < 6; i++) { await settle(page, { frames: 4 }); proby.push(JSON.stringify(await stan())); }
    expect([...new Set(proby)], 'układ stoi w miejscu').toHaveLength(1);
    expect(JSON.parse(proby[0])).toEqual({ br: 0, rows: false, font: pelny });
    await page.setViewportSize({ width: 390, height: 844 }); // więcej miejsca: znowu dwie linijki
    await expect.poll(async () => (await stan()).br).toBe(2);
  });

  test('to samo działanie wklejone drugi raz: kreska stoi za mianownikiem, nie przy liczniku', async ({ page }) => {
    await open(page);
    const wklej = async () => {
      await put(page, ''); await page.locator('#calcExpr').focus();
      await page.evaluate((t) => { // LaTeX: zapis wstawia aplikacja, nie przeglądarka
        const d = new DataTransfer(); d.setData('text/plain', t);
        document.getElementById('calcExpr').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
      }, `\\frac{${POMIARY}}{10}`);
      await settle(page);
      await expect(page.locator('#calcExpr')).toHaveValue(WEWNATRZ.ulamek);
      return page.evaluate(() => {
        const c = document.querySelector('.calc-caret').getBoundingClientRect(), k = document.querySelector('#calcFormula .ML__frac-line').getBoundingClientRect();
        return { podKreska: (c.top + c.bottom) / 2 > k.top, odSrodka: Math.abs(c.left - (k.left + k.right) / 2) < 30 };
      });
    };
    for (let i = 0; i < 3; i++) expect(await wklej(), `wklejenie ${i + 1}`).toEqual({ podKreska: true, odSrodka: true });
  });

  test('historia, „=” i Cofnij oddają średnią w całości', async ({ page }) => {
    await open(page);
    for (const nazwa of ['dziel', 'ulamek']) {
      await page.locator('#calcExpr').focus();
      await put(page, ''); await page.keyboard.type(WEWNATRZ[nazwa]); await settle(page);
      const przed = await inside(page), q = await page.locator('#calcExpr').inputValue();
      await page.keyboard.press('Enter'); await settle(page);
      const prev = page.locator('#calcPrev');
      await expect(prev).toBeVisible();
      const p = await prev.boundingBox(), poRowna = await inside(page);
      expect(p.y, 'szara linijka pod zapisem').toBeGreaterThanOrEqual(poRowna.dol - 1);
      expect(poRowna.over).toBeLessThanOrEqual(0);
      await put(page, '');
      await page.locator('#calcExpr').press('ArrowUp'); await settle(page);
      await expect(page.locator('#calcExpr')).toHaveValue(q);
      const po = await inside(page);
      expect([po.br > 0, po.over <= 0, po.poza]).toEqual([true, true, []]);
      expect(po.px).toBe(przed.px);
    }
  });
}
const POMIARY = '4.512+4.498+4.633+4.520+4.693+4.508+4.461+4.511+4.441+4.627';
const WEWNATRZ = {
  dziel: `(${POMIARY})÷10`, ulamek: `(${POMIARY})/10`, mianownik: `5/(${POMIARY})`, otwarty: `(${POMIARY}`,
  zagniezdzony: `2·((${POMIARY})^2+3)`, potega: '(−4.512+4.498−4.633·(−4.520)+4.693+4.508−4.461+4.511)^2',
  oba: `(${POMIARY})/(${POMIARY})`, obok: `5+(${POMIARY.slice(0, 47)})/8`, funkcja: `sin(${POMIARY})`,
};
/** Rysunek ze złamaniem w środku: czy widać całość, gdzie wypadły złamania i czy piętra ułamka się nie mieszają. */
const inside = (page) => page.evaluate(() => {
  const f = document.getElementById('calcFormula'), ink = f.firstElementChild, fr = f.getBoundingClientRect(), txt = (e) => e.textContent.replace(/\u200b/g, '').trim();
  const lisc = [...ink.querySelectorAll('.ML__base *')].filter((e) => !e.firstElementChild && txt(e) && e.getBoundingClientRect().width);
  const draw = document.getElementById('calcResultDraw'), res = (draw.hidden ? document.getElementById('calcResult') : draw).getBoundingClientRect();
  const R = (e) => e.getBoundingClientRect(), mid = (r) => (r.top + r.bottom) / 2;
  const zle = [...ink.querySelectorAll('.fx-br')].filter((b) => {
    const i = lisc.findIndex((e) => b.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING);
    return !/^[+−\-·⋅÷=]$/.test(txt(lisc[i])) || /[(+−\-·⋅÷=]$/.test(txt(lisc[i - 1]));
  }).length;
  const pietra = [...ink.querySelectorAll('.ML__mfrac')].every((m) => {
    const k = R(m.querySelector('.ML__frac-line')).top, [d, , l] = m.querySelector('.ML__vlist').children;
    const cy = (e) => [...e.querySelectorAll('*')].filter((x) => lisc.includes(x)).map((x) => mid(R(x)));
    return cy(l).every((y) => y < k - 3) && cy(d).every((y) => y > k + 3);
  });
  return {
    br: ink.querySelectorAll('.fx-br').length, wPietrze: Math.max(0, ...[...ink.querySelectorAll('.fx-num, .fx-den')].map((c) => c.querySelectorAll('.fx-br').length)), px: +(parseFloat(getComputedStyle(ink).fontSize) * new DOMMatrix(getComputedStyle(ink).transform).a).toFixed(1),
    over: f._fxOver, top: Math.round(res.top), dol: Math.max(...lisc.map((e) => mid(R(e)))) + 6, zle: Array(zle).fill('zły podział'), pietra,
    poza: lisc.filter((e) => { const r = R(e); return r.left < fr.left - 1 || r.right > fr.right + 1 || mid(r) - 5 < fr.top || mid(r) + 5 > fr.bottom; }).map(txt),
    naWyniku: lisc.filter((e) => { const r = R(e); return mid(r) + 5 > res.top && r.right > res.left && mid(r) - 5 < res.bottom; }).map(txt),
  };
});
/** Kreska: miejsce i numer linijki od góry (złamania i kreska ułamkowa liczą się jako granice). */
const gdzieKreska = (page) => page.evaluate(() => {
  const c = document.querySelector('.calc-caret:not([hidden]), .calc-slot--active').getBoundingClientRect(), y = (c.top + c.bottom) / 2;
  const kreska = document.querySelector('#calcFormula .ML__frac-line');
  const granice = [...document.querySelectorAll('#calcFormula .fx-br')].concat(kreska || []).map((b) => { const r = b.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
  return { x: c.left, y, h: c.height, linia: granice.filter((g) => g < y).length, sel: document.getElementById('calcExpr').selectionStart };
});
/** Stuknięcie dy px od złamania nr i, w ułamku szerokości (0–1) złamanego piętra albo całego zapisu, plus dx px. */
async function tapAt(page, i, dy, ile, dx = 0) {
  const p = await page.evaluate(([i, ile]) => {
    const b = [...document.querySelectorAll('#calcFormula .fx-br')].sort((a, c) => a.getBoundingClientRect().top - c.getBoundingClientRect().top)[i], r = b.getBoundingClientRect(), f = (b.closest('.ML__mfrac') || document.querySelector('#calcFormula .ML__base')).getBoundingClientRect();
    return { x: f.left + f.width * ile, y: (r.top + r.bottom) / 2 };
  }, [i, ile]);
  await page.evaluate(([x, y]) => document.getElementById('calcExpr').parentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, detail: 1 })), [p.x + dx, p.y + dy]);
  await settle(page);
  return gdzieKreska(page);
}
module.exports = { defineTwoLineTests, open, put, look };
