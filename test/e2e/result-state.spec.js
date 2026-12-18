// ============================================================
//  STAN EKRANIKA (Mateusz 2026-12-16): ostatni dobry wynik zostaje, dopóki nie ma nowego dobrego wyniku albo pewnego błędu.
//  Niedokończony zapis (puste □, urwany nawias) nie kasuje wyniku — jest przygaszony (także rysunek), więc ruch wyniku-wzoru
//  (ResultFlow, v1.09.55) ma od czego ruszyć także przy wolnym pisaniu. Błąd pokazuje się dopiero po przerwie w pisaniu.
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const NP = require('./notepad-caret.helpers.js');

test.use({ viewport: { width: 390, height: 844 } }); // [PL] zainstalowana apka na iPhonie

const PAUSE = 1300; // [EN] dłużej niż dawne 700 ms, po których wynik znikał

async function setExpr(page, text, wait) {
  await page.locator('#calcExpr').fill(text);
  // pauza celowa: błąd i stale pokazują się po przerwie w pisaniu — długość przerwy (parametr wait) jest przedmiotem testów
  await page.waitForTimeout(wait);
}

const screen = (page) => page.evaluate(() => {
  const res = document.getElementById('calcResult'), draw = document.getElementById('calcResultDraw');
  const disp = res.closest('.calc-display');
  const shown = draw.hidden ? res : draw;
  return {
    drawn: !draw.hidden && !!draw.firstElementChild,
    text: res.textContent,
    blank: disp.classList.contains('is-faded'),
    stale: disp.classList.contains('is-stale'),
    opacity: parseFloat(getComputedStyle(shown).opacity),
    plays: window.__rfPlays || 0,
  };
});

test.describe('stan ekranika przy edycji', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'kontrakt sprawdzany w 390×844');
    await NP.waitAppReady(page);
    await page.evaluate(() => {
      const RF = window.MATM0_RESULT_FLOW, play = RF.play;
      window.__rfPlays = 0;
      RF.play = function () { window.__rfPlays++; return play.apply(this, arguments); };
    });
  });

  test('skasowana potęga (puste □): wynik zostaje przygaszony, a nowy wjeżdża ruchem także po przerwie', async ({ page }) => {
    await setExpr(page, 'rozłóż x^(2)-1', PAUSE);
    const before = await screen(page);
    expect(before.drawn).toBe(true);
    await setExpr(page, 'rozłóż x^(□)-1', PAUSE);
    const mid = await screen(page);
    expect(mid.drawn, 'wynik nie znika przy pustym □').toBe(true);
    expect(mid.text).toBe(before.text);
    expect(mid.stale).toBe(true);
    expect(mid.opacity, 'przygaszony jest też rysunek').toBeLessThan(0.6);
    await setExpr(page, 'rozłóż x^(4)-1', PAUSE);
    const after = await screen(page);
    expect(after.stale).toBe(false);
    expect(after.text).toContain('x² + 1');
    expect(after.plays, 'ResultFlow rusza od starego wyniku').toBeGreaterThan(mid.plays);
  });

  test('urwany nawias: wynik zostaje do domknięcia', async ({ page }) => {
    await setExpr(page, 'rozłóż (x+1)^(2)', PAUSE);
    const before = await screen(page);
    await setExpr(page, 'rozłóż (x+1', PAUSE);
    const mid = await screen(page);
    expect(mid.drawn).toBe(true);
    expect(mid.text).toBe(before.text);
    expect(mid.stale).toBe(true);
    await setExpr(page, 'rozłóż (x+1)^(3)', PAUSE);
    const after = await screen(page);
    expect(after.plays).toBeGreaterThan(mid.plays);
  });

  test('liczby: puste □ w wykładniku nie gasi wyniku', async ({ page }) => {
    await setExpr(page, '2^(3)+1', PAUSE);
    expect((await screen(page)).text).toBe('9');
    await setExpr(page, '2^(□)+1', PAUSE);
    const mid = await screen(page);
    expect(mid.text).toBe('9');
    expect(mid.stale).toBe(true);
    expect(mid.blank).toBe(false);
    await setExpr(page, '2^(4)+1', PAUSE);
    expect((await screen(page)).text).toBe('17');
  });

  test('długa przerwa (> 2,5 s): wynik znika, ale nowy przekształca się z ostatniego, nie wskakuje od zera', async ({ page }) => {
    await setExpr(page, 'rozłóż x^(2)-1', PAUSE);
    await setExpr(page, 'rozłóż x^(□)-1', 3200);
    const gone = await screen(page);
    expect(gone.stale).toBe(false);
    expect(gone.opacity, 'po czekaniu niewidoczny').toBeLessThan(0.05);
    expect(gone.text, 'ale zostaje na miejscu jako punkt startu').toContain('(x + 1)');
    await setExpr(page, 'rozłóż x^(4)-1', PAUSE);
    const back = await screen(page);
    expect(back.opacity).toBeGreaterThan(0.95);
    expect(back.plays, 'ResultFlow z ostatniego dobrego wyniku').toBeGreaterThan(gone.plays);
  });

  test('⌫ z klawiatury fizycznej na wykładniku zostawia □, a wynik się nie psuje', async ({ page }) => {
    await setExpr(page, '2^3+1', PAUSE);
    await page.evaluate(() => { const e = document.getElementById('calcExpr'); e.focus(); e.setSelectionRange(3, 3); });
    await page.keyboard.press('Backspace');
    // pauza celowa: przerwa w pisaniu (PAUSE) jest przedmiotem testu
    await page.waitForTimeout(PAUSE);
    expect(await page.locator('#calcExpr').inputValue()).toBe('2^□+1');
    const mid = await screen(page);
    expect(mid.text, 'nie „2” z „2^+1”').toBe('9');
    expect(mid.stale).toBe(true);
    await page.keyboard.type('4');
    // pauza celowa: przerwa w pisaniu (PAUSE) jest przedmiotem testu
    await page.waitForTimeout(PAUSE);
    expect(await page.locator('#calcExpr').inputValue()).toBe('2^4+1');
    expect((await screen(page)).text).toBe('17');
  });

  test('„=” pokazuje błąd od razu, bez czekania', async ({ page }) => {
    await setExpr(page, '12+3', PAUSE);
    await setExpr(page, '1/0', 100);
    expect((await screen(page)).stale).toBe(true);
    await page.evaluate(() => {
      const b = document.querySelector('.calc-btn[data-action="="]');
      b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      b.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
    });
    await settle(page);
    const st = await screen(page);
    expect(st.stale).toBe(false);
    expect(st.text.replace(/\s/g, ' ')).toContain('Nie dzielimy przez 0');
  });

  test('wpis z Historii przekształca wynik ruchem, bez twardej podmiany', async ({ page }) => {
    const eq = () => page.evaluate(() => {
      const b = document.querySelector('.calc-btn[data-action="="]');
      b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      b.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
    });
    await setExpr(page, 'rozłóż x^(2)-1', 800); await eq(); await settle(page);
    await setExpr(page, 'rozłóż x^(4)-1', 800); await eq(); await settle(page);
    await page.click('#openHistory');
    const items = page.locator('#historyDrawer li .expr');
    await expect(items).toHaveCount(2);
    const before = (await screen(page)).plays;
    await items.last().click();
    await expect(page.locator('#calcExpr')).toHaveValue('rozłóż x^(2)-1');
    await expect.poll(async () => (await screen(page)).plays).toBeGreaterThan(before);
  });

  test('błąd czeka na przerwę w pisaniu, potem się pokazuje', async ({ page }) => {
    await setExpr(page, '12+3', PAUSE);
    await setExpr(page, '12+3abc', 150);
    const typing = await screen(page);
    expect(typing.text, 'w trakcie pisania stary wynik').toBe('15');
    expect(typing.stale).toBe(true);
    // pauza celowa: przerwa w pisaniu (PAUSE) jest przedmiotem testu
    await page.waitForTimeout(PAUSE);
    const settled = await screen(page);
    expect(settled.stale).toBe(false);
    expect(settled.text).not.toBe('15');
  });
});
