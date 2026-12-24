// Po „=” (v1.09.78): dalsze liczenie idzie na pełnej wartości, a ekran i każda zmieniona cyfra zostają takie, jak widać.
const { expect } = require('playwright/test');
const { waitAppReady } = require('./calc-ui.helpers');

const field = (page) => page.locator('#calcExpr');
async function type(page, v) { // [EN] jak pisanie na klawiaturze: prawdziwe zdarzenia beforeinput/input
  await field(page).focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(v);
}
async function press(page, ...keys) { // klawisze na ekranie (Liczby albo Wzory)
  for (const k of keys) {
    await page.evaluate((a) => {
      const b = [...document.querySelectorAll('.calc-btn')].find((x) => x.offsetParent && (x.dataset.action === a || (x.querySelector('.calc-btn-label') || x).textContent.trim() === a || (x.getAttribute('aria-label') || '').startsWith(a)));
      if (!b) throw new Error('brak klawisza ' + a);
      const r = b.getBoundingClientRect(), o = { button: 0, bubbles: true, pointerId: 1, pointerType: 'touch', clientX: r.x + 5, clientY: r.y + 5 };
      b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o));
    }, k);
  }
}
const caret = (page, pos) => field(page).evaluate((el, p) => { el.focus(); el.setSelectionRange(p, p); el.dispatchEvent(new Event('select', { bubbles: true })); }, pos);
const nbsp = (s) => s.replace(/[\s\u00a0\u202f]/g, ' ');
async function shows(page, result, value) {
  if (value !== undefined) await expect.poll(async () => nbsp(await field(page).inputValue())).toBe(value);
  await expect.poll(async () => nbsp(await page.locator('#calcResult').textContent())).toBe(result);
}
const third = async (page) => { await type(page, '0,1÷3'); await press(page, '='); await shows(page, '0,033333', '0,033333'); };

function defineCarryTests(test) {
  test('0,1÷3 = ×3 daje 0,1 bez „≈”; ekran zaraz po „=” bez zmian', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await expect(page.locator('#calcApprox')).toBeHidden();
    await press(page, '×', '3');
    await shows(page, '0,1', '0,033333×3');
    await expect(page.locator('#calcApprox')).toBeHidden();
    await press(page, '=');
    await shows(page, '0,1', '0,1');
  });

  test('dopisanie z przodu, nawias i ułamek zostawiają pełną wartość', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await caret(page, 0);
    await page.keyboard.insertText('3×');
    await shows(page, '0,1', '3×0,033333');
    await caret(page, 0);
    await page.keyboard.press('Delete');
    await page.keyboard.insertText('(3'); // sam „(” wstawia parę z okienkiem □
    await caret(page, 11);
    await page.keyboard.insertText(')×10');
    await shows(page, '1', '(3×0,033333)×10');
  });

  test('zmieniona, skasowana albo doklejona cyfra: liczy się to, co widać', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await press(page, '⌫', '×', '3');
    await shows(page, '0,09999', '0,03333×3');
    await third(page);
    await press(page, '⌫');
    await page.keyboard.insertText('3×3'); // te same cyfry, ale wpisane ręcznie
    await shows(page, '0,099999', '0,033333×3');
    await third(page);
    await press(page, '7'); // cyfra po „=” zaczyna nowe działanie
    await shows(page, '7', '7');
    await type(page, '0,033333×3');
    await shows(page, '0,099999');
  });

  test('wklejenie w miejsce wyniku i wklejenie gdzie indziej: same widoczne cyfry', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await field(page).focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('0,033333×3');
    await shows(page, '0,099999', '0,033333×3');
  });

  test('Cofnij i Ponów: wartość wraca razem ze swoją liczbą', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await press(page, '×', '3');
    await shows(page, '0,1');
    await field(page).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z');
    await shows(page, '0,033333', '0,1÷3');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+Shift+z');
    await shows(page, '0,1', '0,033333×3');
    await press(page, '⌫', '⌫', '⌫'); // znika też ostatnia cyfra wyniku
    await shows(page, '0,03333', '0,03333');
    await page.keyboard.press('ControlOrMeta+z');
    await press(page, '×', '3');
    await shows(page, '0,1', '0,033333×3');
  });

  test('historia: działanie, wynik i strzałka ↑ dają to, co zapisane; wpis przeżywa odświeżenie', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await press(page, '×', '3', '=');
    await shows(page, '0,1', '0,1');
    await page.reload();
    await waitAppReady(page);
    await page.evaluate(() => document.querySelectorAll('.history-item .expr')[0].click());
    await shows(page, '0,1', '0,033333×3');
    await page.evaluate(() => document.querySelectorAll('.history-item .result')[1].click());
    await shows(page, '0,033333', '0,033333');
    await press(page, '×', '3');
    await shows(page, '0,1', '0,033333×3');
    await type(page, '7');
    await page.keyboard.press('ArrowUp');
    await shows(page, '0,1', '0,033333×3');
  });

  test('odświeżenie strony, Liczby/Wzory/Zdanie i ans', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await page.reload();
    await waitAppReady(page);
    await shows(page, '0,033333', '0,033333');
    await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
    await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
    await page.locator('.calc-keys-toggle:visible').first().click();
    await press(page, '×', '3');
    await shows(page, '0,1', '0,033333×3');
    await third(page);
    await press(page, 'ułamek', '2'); // wynik wchodzi w licznik
    await shows(page, '0,016667', '(0,033333)/(2)');
    await press(page, '=', '×', '6');
    await shows(page, '0,1', '0,016667×6');
    await type(page, '2÷3');
    await press(page, '=');
    await type(page, 'ans×3');
    await shows(page, '2');
    await type(page, 'sqrt(ans)^2×3');
    await shows(page, '2');
  });

  test('jednostki i procenty na pełnej wartości, kwoty zaokrąglone do groszy, „≈” wielkich liczb bez zmian', async ({ page }) => {
    await waitAppReady(page);
    for (const [expr, inField, keys, want] of [
      ['17 cm÷6', '28,333333 mm', ['×', '3'], '8,5 cm'],
      ['377 min na h', '6,283333 h', ['×', '3'], '18,85 h'],
      ['100÷7%', '1 428,571429', ['×', '7'], '10 000'],
      ['100 zł÷3', '33,33 zł', ['×', '3'], '99,99 zł'],
      ['1÷3', '1/3', null, null],
      ['10^18÷7', '(10^18÷7)', ['×', '7'], '1 000 000 000 000 000 000'],
    ]) {
      await type(page, expr);
      await press(page, '=');
      if (!keys) continue;
      await expect.poll(async () => nbsp(await field(page).inputValue())).toBe(inField);
      await press(page, ...keys);
      await shows(page, want);
    }
  });
}

// ── Szara linijka „(120+80)·15% =” po „=” ──
const prev = (page) => page.locator('#calcPrev');
const equals = async (page, expr) => { await type(page, expr); await press(page, '='); };
const layout = (page) => page.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const hit = document.getElementById('calcPrev');
  return {
    prev: hit.hidden ? null : box(hit),
    disp: box(document.querySelector('.calc-display')),
    others: ['#calcFormula > *', '.calc-caret', '#calcResult', '#calcResultDraw', '#calcApprox', '#calcCopyBtn', '#calcExplainTip', '#calcLiveHint']
      .flatMap((q) => [...document.querySelectorAll(q)].filter((e) => !e.closest('[hidden]') && e.getBoundingClientRect().height && !e.classList.contains('is-noroom')).map((e) => ({ q, ...box(e) }))),
  };
});

function definePrevLineTests(test) {
  test('linijka: pokazuje działanie, stuknięcie je przywraca, Cofnij oddaje wynik', async ({ page }) => {
    await waitAppReady(page);
    await equals(page, '(120+80)×15%');
    await expect(prev(page)).toBeVisible();
    expect((await prev(page).innerText()).replace(/\s/g, '')).toBe('(120+80)·15%=');
    await prev(page).click();
    await shows(page, '30', '(120+80)×15%');
    await expect(prev(page)).toBeHidden();
    await field(page).focus();
    await page.keyboard.press('ControlOrMeta+z');
    await shows(page, '30', '30');
    // wynik oddany przez Cofnij dalej ma pełną wartość
    await equals(page, '0,1÷3');
    await prev(page).click();
    await shows(page, '0,033333', '0,1÷3');
    await page.keyboard.press('ControlOrMeta+z');
    await press(page, '×', '3');
    await shows(page, '0,1', '0,033333×3');
    // klawisz „,” wpisuje kropkę, a linijka pisze jak reszta ekranu; data zostaje datą
    await press(page, 'AC', '0', ',', '1', '÷', '3', '=');
    await expect(prev(page)).toHaveText('0,1÷3=');
    await equals(page, '25.12.2026 - 1.12.2026');
    await expect(prev(page)).toHaveText('25.12.2026 − 1.12.2026=');
  });

  test('linijka znika przy każdym nowym działaniu i nie pokazuje się przy cudzym wyniku', async ({ page }) => {
    await waitAppReady(page);
    for (const k of ['×', '7', '⌫', 'AC']) {
      await equals(page, '(120+80)×15%');
      await expect(prev(page)).toBeVisible();
      await press(page, k);
      expect(await prev(page).isHidden(), k).toBe(true); // od razu, bez czekania
    }
    await type(page, '30');
    await page.waitForTimeout(600); // pauza celowa: linijka wchodzi ok. 0,5 s po „=” — tu nie może wejść wcale
    await expect(prev(page)).toBeHidden();
    await equals(page, '99999999×123456789÷7+1'); // działanie zostaje w polu, więc linijka by je powtórzyła
    await page.waitForTimeout(700); // pauza celowa: jw.
    await expect(prev(page)).toBeHidden();
  });

  test('linijka na każdym ekranie: 40 px, jedna linia, na niczym nie leży, stoi w miejscu', async ({ page }) => {
    await waitAppReady(page);
    let seen = 0;
    for (const [w, h] of [[320, 568], [390, 844], [820, 1180], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400); // pauza celowa: układ po zmianie rozmiaru okna
      for (const e of ['(120+80)×15%', '12×34+56÷7−89×3+1234×5−678÷9+1111×2', '((1/2)/(3/4))/((5/6)/(7/8))', '1/2+1/3', 'rozwiąż 2x+3=7', '100 zł + 23% vat', '17 cm÷6']) {
        await equals(page, e);
        await page.waitForTimeout(700); // pauza celowa: linijka wchodzi po ustaniu ruchu wyniku
        const a = await layout(page);
        if (!a.prev) continue;
        seen++;
        const at = `${w}×${h} ${e}`, p = a.prev;
        expect(p.b - p.t, at).toBeGreaterThanOrEqual(40);
        expect(p.r - p.l, at).toBeGreaterThanOrEqual(40);
        expect(p.l >= a.disp.l && p.r <= a.disp.r && p.t >= a.disp.t && p.b <= a.disp.b, at).toBe(true);
        expect(a.others.filter((o) => o.l < p.r - 1 && o.r > p.l + 1 && o.t < p.b - 1 && o.b > p.t + 1).map((o) => o.q), at).toEqual([]);
        expect(await prev(page).evaluate((b) => b.firstElementChild.getClientRects().length), at).toBe(1);
      }
      await equals(page, '(120+80)×15%');
      await expect(prev(page), `${w}×${h}`).toBeVisible();
    }
    expect(seen).toBeGreaterThan(15);
    await page.setViewportSize({ width: 320, height: 568 });
    await equals(page, '1/2+1/3'); // ułamek na małym ekranie: brak miejsca
    await page.waitForTimeout(700); // pauza celowa: jw.
    await expect(prev(page)).toBeHidden();
  });

  test('linijka: „ogranicz ruch” bez animacji, tryb Zdanie bez linijki (działanie jest w taśmie nad polem)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await waitAppReady(page);
    await equals(page, '(120+80)×15%');
    await expect(prev(page)).toBeVisible();
    expect(await prev(page).evaluate((b) => getComputedStyle(b).animationName)).toBe('none');
    await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
    await expect(prev(page)).toBeHidden();
    await expect(page.locator('.calc-tape-expr').last()).toHaveText('(120+80)×15%');
  });
}
module.exports = { defineCarryTests, definePrevLineTests };
