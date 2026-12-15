// ============================================================
//  WYNIK JAK WZÓR (v1.09.50, Mateusz 2026-12-15)
//  Wynik silnika matematycznego ze strukturą rysuje MathLive (jak Kroki), a liczby, kwoty i jednostki zostają tekstem.
//  Zasada: jeden wiersz, najwyżej −20%, dalej przewijanie w bok (palec, kółko) z mgłą; wynik nigdy nie wystaje poza panel w pionie.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

// [PL] Wysokość zainstalowanej apki na iPhonie (bez pasków Safari) — tak naprawdę wygląda panel u Mateusza
test.use({ viewport: { width: 390, height: 844 } });

async function setExpr(page, text) {
  await page.locator('#calcExpr').fill(text);
  await page.waitForTimeout(900);
}

const state = (page) => page.evaluate(() => {
  const draw = document.getElementById('calcResultDraw'), ink = draw.firstElementChild, res = document.getElementById('calcResult');
  const d = document.querySelector('.calc-display').getBoundingClientRect();
  const base = parseFloat(getComputedStyle(res).fontSize);
  const ir = ink ? ink.getBoundingClientRect() : null, dr = draw.getBoundingClientRect();
  return {
    drawn: !draw.hidden && !!(ink && ink.querySelector('.ML__latex, .ML__base, .ML__mfrac')),
    text: res.textContent,
    scale: ink ? parseFloat(getComputedStyle(ink).fontSize) / base : 0,
    scrolls: draw.scrollWidth > draw.clientWidth + 2,
    fogEnd: draw.classList.contains('can-scroll-end'),
    inPanel: ir ? ir.bottom <= d.bottom + 1 && ir.top >= d.top - 1 : true,
    drawW: dr.width,
  };
});

test.describe('wynik jak wzór na telefonie', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy wąskiego ekranika nad klawiaturą');
    await NP.waitAppReady(page);
  });

  test('długa pochodna: rysunek w jednym wierszu, −20% najwyżej, przewijanie z mgłą, tekst zostaje dla kopiowania', async ({ page }) => {
    await setExpr(page, "(√x·ln x/(e^x+arctg x))'");
    const st = await state(page);
    expect(st.drawn).toBe(true);
    expect(st.text).toContain('f′(x) = ');
    expect(st.scale).toBeGreaterThanOrEqual(0.79);
    expect(st.scrolls).toBe(true);
    expect(st.fogEnd).toBe(true);
    expect(st.inPanel).toBe(true);
  });

  test('przewijanie kółkiem przesuwa wynik w bok, a nie stronę', async ({ page }) => {
    await setExpr(page, "(√x·ln x/(e^x+arctg x))'");
    const box = await page.locator('#calcResultDraw').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => document.getElementById('calcResultDraw').scrollLeft)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(y0);
  });

  test('krótki wynik ze strukturą: pełny rozmiar, bez przewijania', async ({ page }) => {
    await setExpr(page, 'rozłóż x^2-1');
    const st = await state(page);
    expect(st.drawn).toBe(true);
    expect(st.scale).toBeGreaterThan(0.99);
    expect(st.scrolls).toBe(false);
  });

  test('liczby, jednostki i kwoty zostają tekstem z animacją cyfr', async ({ page }) => {
    for (const e of ['2^100', '12 km/h * 2 h', '10 zł + 15%', '2x+3=7']) {
      await setExpr(page, e);
      expect((await state(page)).drawn, e).toBe(false);
    }
  });

  test('powrót z rysunku do liczby zdejmuje rysunek', async ({ page }) => {
    await setExpr(page, 'rozłóż x^2-1');
    expect((await state(page)).drawn).toBe(true);
    await setExpr(page, '12+3');
    const st = await state(page);
    expect(st.drawn).toBe(false);
    await expect(page.locator('#calcResult')).toHaveText('15');
    await expect(page.locator('#calcResult')).toBeVisible();
  });
});
