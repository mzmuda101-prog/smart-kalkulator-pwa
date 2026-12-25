// Po „=” (v1.09.79): dalsze liczenie idzie na pełnej wartości, a ekran i każda zmieniona cyfra zostają takie, jak widać.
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
const append = async (page, v) => { await caret(page, (await field(page).inputValue()).length); await page.keyboard.insertText(v); }; // dopisanie na końcu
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

  test('odjęcie widocznych cyfr daje 0 bez minusa i bez szumu w „≈”; prawdziwie mały wynik dalej ma „≈”', async ({ page }) => {
    await waitAppReady(page);
    const approx = page.locator('#calcApprox');
    for (const [expr, inField, then, want] of [
      ['5÷7', '0,714286', '−0,714286', '0'],
      ['2÷3', '0,666667', '−0,666667', '0'],
      ['20 cm÷3', '66,666667 mm', '−66,666667 mm', '0 mm'],
      ['1,1÷7', '0,157143', '×7−1,1', '0'],
      ['721 km na mile', '448,00863 mili', '−448,00863 mili', '0 mil'],
      ['2^0,5', '1,414214', '^2', '2'],
      ['2000000÷3', '666 666,666667', '×3', '2 000 000'],
    ]) {
      await type(page, expr);
      await press(page, '=');
      await expect.poll(async () => nbsp(await field(page).inputValue()), expr).toBe(inField);
      await append(page, then);
      await shows(page, want);
      await expect(approx, expr + then).toBeHidden();
      await press(page, '=');
      await shows(page, want, want);
      expect(nbsp(await page.evaluate(() => document.querySelector('.history-item .result').textContent)), expr + then).toBe(want);
    }
    await press(page, 'AC');
    await type(page, '0,0000001−0,0000002');
    await shows(page, '0');
    await expect(approx).toBeVisible();
    await type(page, '1÷10000000');
    await shows(page, '0');
    await expect(approx).toBeVisible();
  });

  test('zastąpienie zaznaczonych cyfr klawiszem na ekranie albo wklejonym LaTeX-em: liczy się to, co widać; Cofnij oddaje pełną wartość', async ({ page }) => {
    await waitAppReady(page);
    const select = (a, b) => field(page).evaluate((el, r) => { el.focus(); el.setSelectionRange(r[0], r[1]); el.dispatchEvent(new Event('select', { bubbles: true })); }, [a, b]);
    await third(page);
    await press(page, '×', '3');
    await select(7, 8);
    await press(page, '3');
    await shows(page, '0,099999', '0,033333×3');
    await third(page);
    await select(0, 8);
    await field(page).evaluate((el) => {
      const d = new DataTransfer(); d.setData('text/plain', '0{,}033333 \\cdot 3');
      const e = new Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'clipboardData', { value: d }); el.dispatchEvent(e);
    });
    await shows(page, '0,099999');
    await page.keyboard.press('ControlOrMeta+z');
    await shows(page, '0,033333', '0,033333');
    await append(page, '×3');
    await shows(page, '0,1', '0,033333×3');
  });

  test('klawisz z Wzorów na zaznaczonym wyniku usuwa jego wartość, a szablon wokół wyniku ją zostawia', async ({ page }) => {
    await waitAppReady(page);
    await page.locator('.calc-keys-toggle:visible').first().click();
    const select = (a, b) => field(page).evaluate((el, r) => { el.focus(); el.setSelectionRange(r[0], r[1]); el.dispatchEvent(new Event('select', { bubbles: true })); }, [a, b]);
    const result = async (expr) => { await type(page, expr); await page.keyboard.press('Enter'); };
    for (const sentence of [false, true]) {
      if (sentence) await page.evaluate(() => document.querySelector('.calc-layout-toggle').click()); // tu szablony idą po tekście, nie po drzewie
      await result('4999999÷2500000');
      await shows(page, '2', '2');
      await caret(page, 0);
      await page.keyboard.insertText('5+');
      await select(0, 3);
      await page.evaluate(() => { // klawiatura Wzorów jest w trybie Zdanie schowana, więc klawisz wciska Enter
        const b = [...document.querySelectorAll('.calc-btn')].find((x) => (x.getAttribute('aria-label') || '').startsWith('logarytm o podstawie 2'));
        b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      });
      await page.keyboard.insertText('8');
      await shows(page, '3', 'log_2(8)');
      await expect(page.locator('#calcApprox')).toBeHidden();
    }
    await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
    await result('0,1÷3');
    await shows(page, '0,033333', '0,033333');
    await press(page, 'potęga', '2');
    await append(page, '×900');
    await shows(page, '1', '0,033333^(2)×900');
  });

  test('ułamek tylko z dokładnych liczb, długie liczby obok wyniku, ujemny wynik widoczny jako 0', async ({ page }) => {
    await waitAppReady(page);
    const approx = page.locator('#calcApprox');
    for (const [chain, want, mark] of [
      [['0,1÷3', '+123456789012345,1'], '123 456 789 012 345,133333', true], [['0,1÷3', '+12345678901234,56'], '12 345 678 901 234,593333', true],
      [['100÷3', '+20%'], '40', false], [['1÷3', '×10%', '×3000000000000000'], '100 000 000 000 000', false], [['1000000÷3', ' tys', '×3'], '1 000 000 000', false],
      [['3^0,5', '×2', '^2−12'], '0', false], [['sin(45)', '×2', '^2−2'], '0', false], [['cbrt(2)', '×2', '^3−16'], '0', false], [['pi', '×10^16'], '31 415 926 535 897 900', true],
      [['-1÷10000000', '×10000000'], '-1', false], [['1÷10000000', '×10000000'], '1', false], [['-0,0000004', '×10000000'], '-4', false], [['100−100,0000001', '×10000000'], '-1', false],
      [['-1÷10000000', '^2×100000000000000'], '1', false], [['5÷7', '−0,714286', '×10000000'], '0', false],
    ]) {
      await type(page, chain[0]);
      for (const step of chain.slice(1)) { await press(page, '='); await append(page, step); }
      await shows(page, want);
      expect(await approx.isVisible(), chain.join(' = ')).toBe(mark);
    }
    // postać dokładna to jedna liczba: potęga zaraz po „=” obejmuje całość
    for (const [sentence, keys, want] of [[false, ['^2−12'], '(2√3)^2−12'], [false, ['^', '2'], '(2√3)^2'], [true, ['^', '2'], '(2√3)^2'], [true, ['²'], '(2√3)²']]) {
      await type(page, 'sqrt(3)');
      await press(page, '=');
      await append(page, '×2');
      await press(page, '=');
      if (sentence) await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
      await append(page, keys[0]);
      if (keys[1]) await page.keyboard.insertText(keys[1]);
      await shows(page, keys.length === 1 && keys[0].length > 1 ? '0' : '12', want);
      if (sentence) await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
    }
    for (const [first, then, want] of [['1÷3', 'ans×3', '1'], ['-1÷10000000', 'ans×10000000', '-1'], ['3^0,5', 'ans×2', '3,464102']]) {
      await type(page, first);
      await press(page, '=');
      await type(page, then);
      await shows(page, want);
    }
    await press(page, '=');
    await append(page, '^2−12');
    await shows(page, '0');
    await expect(approx).toBeHidden();
    // z historii i po skasowaniu minusa
    await type(page, '-1÷3000000');
    await press(page, '=');
    await type(page, '7');
    await page.evaluate(() => [...document.querySelectorAll('.history-item')].find((e) => e.querySelector('.expr').textContent.trim() === '-1÷3000000').querySelector('.result').click());
    await append(page, '×3000000');
    await shows(page, '-1', '0×3000000');
    await type(page, '-5÷7');
    await press(page, '=');
    await caret(page, 0);
    await page.keyboard.press('Delete');
    await append(page, '−0,714286');
    await shows(page, '0');
  });

  test('historia: przypięty wpis bierze nowszą pełną wartość, a spacja na początku jej nie gubi', async ({ page }) => {
    await waitAppReady(page);
    await third(page);
    await press(page, '×', '3', '=');
    await shows(page, '0,1', '0,1');
    await page.evaluate(() => [...document.querySelectorAll('.history-item button')].find((b) => /^Przypnij/.test(b.getAttribute('aria-label') || '')).click());
    await type(page, '0,1000001÷3');
    await press(page, '=', '×', '3', '=');
    await shows(page, '0,1', '0,1');
    await page.evaluate(() => [...document.querySelectorAll('.history-item .expr')].find((e) => e.textContent.trim() === '0,033333×3').click());
    await shows(page, '0,1', '0,033333×3');
    await append(page, '×1000000');
    await shows(page, '100 000,1');
    // spacja przed wynikiem, potem strzałka w górę
    await third(page);
    await caret(page, 0);
    await page.keyboard.insertText(' ');
    await append(page, '×6');
    await press(page, '=');
    await shows(page, '0,2');
    await type(page, '7');
    await page.keyboard.press('ArrowUp');
    await shows(page, '0,2', '0,033333×6');
  });

  test('wielkie i małe mnożniki: nic nie jest zerowane ani ucinane, „≈” mówi prawdę', async ({ page }) => {
    await waitAppReady(page);
    for (const [expr, then, want, approx] of [
      ['0,1÷3', '÷1000000', '0', true], ['1000000÷3', '÷10000000000000', '0', true], ['1÷7', '÷10000000', '0', true],
      ['0,1÷3', '×30000000+0,00000005', '1 000 000', true], ['10000000÷3', '×3+0,00000005', '10 000 000', true],
      ['1÷3', '×3000000−999999', '1', false], ['1÷3', '×3000000000−999999000', '1 000', false], ['0,1÷3', '×3−0,099999', '0,000001', false],
      ['0,1÷3', '×1000000−33333', '0,333333', true], ['0,1÷3', '×10^9−10^9÷30', '0', false], ['100000000÷3', '×3', '100 000 000', false],
      ['17 cm÷6', '×3000000−84,999999 km', '1 mm', false], ['17 cm÷6', '×6000000−169999998 mm', '2 mm', false],
      ['0,0000014', '×1000000000000000000000', '1 400 000 000 000 000', false], ['0,001÷7', '×7000000000000000', '1 000 000 000 000', false],
      ['100 km przy 7,1 l/100km po 6,33 zł/l', '×10', '449,40 zł', false], ['0,1÷3', ' ', '0,033333', false], ['0,1÷3', '×', '0,033333', false],
    ]) {
      await type(page, expr);
      await press(page, '=');
      await append(page, then);
      await shows(page, want);
      expect(await page.locator('#calcApprox').isVisible(), expr + ' = ' + then).toBe(approx);
    }
    // ułamek pod wynikiem ma ponad 15 cyfr, a „=” dalej wpisuje wynik do pola
    await type(page, '645110÷13');
    for (const [then, want] of [['', '49 623,846154'], ['×3000000000+0,9', '148 871 538 461 539'], ['×0,0005+500000000', '74 935 769 230,7697']]) {
      if (then) await append(page, then);
      await press(page, '=');
      await shows(page, want, want);
    }
    await type(page, '1÷11');
    await press(page, '=');
    await append(page, '×100000000');
    await shows(page, '9 090 909,090909');
    await press(page, '=');
    await append(page, '×11');
    await shows(page, '100 000 000');
    await type(page, '0,1÷3');
    await press(page, '=');
    await append(page, '÷1000000');
    await press(page, '=');
    await type(page, 'ans×1000000');
    await shows(page, '0,033333');
  });

  test('nowe działanie ze skanera i podpowiedzi, inna jednostka, Cofnij po nadpisaniu, historia z ans: bez cudzej wartości', async ({ page }) => {
    await waitAppReady(page);
    const put = (v) => page.evaluate((x) => { window.__matm0.setCalcExpression(x, { focus: true }); }, v); // tak wstawia skaner
    for (const [expr, next, want] of [['1-0,0000004', '1 km na mm', '1 000 000 mm'], ['1-0,0000004', '1 GB na B', '1 000 000 000 B'], ['0,1÷3', '0,033333×3', '0,099999']]) {
      await type(page, expr);
      await press(page, '=');
      await put(next);
      await shows(page, want, next);
    }
    for (const [cut, unit, then, want] of [[2, 'cm', '', '283,33333 mm'], [2, 'cm', '×3', '849,99999 mm'], [2, 'zł', '×30000', '849 999,99 zł'], [3, '', '×3', '84,999999']]) {
      await type(page, '17 cm÷6');
      await press(page, '=');
      await caret(page, 12);
      for (let i = 0; i < cut; i++) await page.keyboard.press('Backspace');
      if (unit) await page.keyboard.insertText(unit);
      if (then) await append(page, then);
      await shows(page, want);
      await expect(page.locator('#calcApprox')).toBeHidden();
    }
    await third(page);
    await field(page).focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('0,033333');
    await expect(page.locator('#calcPrev')).toBeHidden(); // linijka „0,1÷3 =” nie dotyczy wpisanej liczby
    await append(page, '×3');
    await shows(page, '0,099999');
    await page.keyboard.press('ControlOrMeta+z');
    await append(page, '×3');
    await shows(page, '0,099999', '0,033333×3');
    for (const e of ['0,1', 'ans÷3', '0,1000001']) { await type(page, e); await press(page, '='); }
    await page.evaluate(() => [...document.querySelectorAll('.history-item')].find((e) => e.querySelector('.expr').textContent.trim() === 'ans÷3').querySelector('.result').click());
    await shows(page, '0,033333', '0,033333');
    await append(page, '×30000000');
    await shows(page, '1 000 000');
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
    await third(page); // przecinek z wyniku obok kropki z klawisza
    await press(page, '−', '0', ',', '5', '=');
    await expect(prev(page)).toHaveText('0,033333−0,5=');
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

  test('linijka tylko po działaniu: sama liczba, także inaczej zapisana, jej nie pokazuje', async ({ page }) => {
    test.setTimeout(90000);
    await waitAppReady(page);
    // [EN] po kolei na zmianę: po działaniu linijka jest, więc jej brak przy liczbie nie jest starym stanem
    const liczby = ['0,50', '1 000', '5.', '(5)', '((5))', '(5', '−(5)', '(−5,0)', '007', '1e3', '123456789012345678901234567890', '25,0 kg', '90 min', '1,50 m2', '100,00 zł', '12,3456789123 kg'];
    const dzialania = ['2+3', '√4', '5!', '50%', 'π', '3 km na m', '(5)(6)', '5pi', '1000 g', '−5+10', '2·(5)', '(2)+(3)'];
    const oneLine = () => page.evaluate(() => { const f = document.getElementById('calcFormula'); return f.hidden ? null : f.firstElementChild._fxLines; });
    for (let i = 0; i < liczby.length; i++) {
      const d = dzialania[i % dzialania.length];
      await equals(page, d);
      await expect(prev(page), d).toBeVisible();
      await equals(page, liczby[i]);
      await page.waitForTimeout(700); // pauza celowa: linijka wchodzi ok. 0,5 s po „=”
      expect(await prev(page).isHidden(), liczby[i]).toBe(true);
      expect(await oneLine(), liczby[i]).not.toBe(2);
    }
    await equals(page, '1/2'); // [EN] ułamek zostaje w polu, więc linijka by go powtórzyła (jak dotąd)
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
