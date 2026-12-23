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
module.exports = { defineCarryTests, type, press, shows, field };
