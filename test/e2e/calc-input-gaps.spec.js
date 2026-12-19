// ============================================================
//  LUKI „PO WPISANIU” (audyt):
//  1. Przytrzymanie na #calcResult (menu formatów) + wysłanie obliczeń
//     z kalkulatora do Notatnika (liczba, jednostka/waluta, ułamek/błąd).
//  2. Przełączanie trybów w połowie wpisywania: Klawisze ↔ Tryb zdania,
//     Liczby ↔ Wzory, Notatnik i powrót (przy niedokończonym 2*(3+ i lim x→).
//  3. Interaktywne błędy składni i przepełnienia na żywo (2++3, (2+3, 2+*3,
//     1/0, 999!, 10^1000, 99999!, 10^100000) + płynny powrót do wyniku.
//  4. Limit 240 znaków przy wklejaniu (toast) + granica 30→31 cyfr BigInt
//     oraz przejście BigInt → float.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

const norm = (s) => String(s || '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();

async function setExpr(page, val) {
  await page.evaluate((v) => {
    const el = document.getElementById('calcExpr');
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, val);
}

async function longPressResult(page) {
  const box = await page.locator('#calcResult').boundingBox();
  expect(box, '#calcResult musi mieć wymiary').not.toBeNull();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  // pauza celowa: długie przytrzymanie (>600 ms) wyniku — czas jest przedmiotem testu
  await page.waitForTimeout(620);
  await page.mouse.up();
}

test.describe('luki po wpisaniu — kalkulator', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'kontrakt logiki wejścia — jeden przebieg na desktopie');
    await NP.waitAppReady(page);
  });

  // ── 1. Przytrzymanie #calcResult + wysłanie z kalkulatora do Notatnika ──
  test('1. przytrzymanie #calcResult i Do notatnika (liczba, jednostka/waluta, ułamek, błąd)', async ({ page }) => {
    const copyMenu = page.locator('.calc-copy-menu:not(.item-ctx-menu):not([hidden])');

    // (a) Liczba: 120 + 30 = 150
    await setExpr(page, '120 + 30');
    await expect(page.locator('#calcResult')).toHaveText('150');
    await longPressResult(page);
    await expect(copyMenu).toBeVisible();
    await expect(copyMenu).toContainText('Wyrażenie = wynik');
    await page.keyboard.press('Escape');
    await expect(copyMenu).toHaveCount(0);

    // Zatwierdź i wyślij z Historii do Notatnika
    await page.locator('#calcExpr').press('Enter');
    const histToNote = page.locator('.history-item .hist-notepad').first();
    await expect(histToNote).toBeVisible();
    await histToNote.click();
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await expect(page.locator('textarea.np-text')).toHaveValue(/120 \+ 30/);
    await expect(page.locator('.np-res', { hasText: '150' }).first()).toBeVisible();
    await page.locator('#notepadClose').click();
    await expect(page.locator('body')).not.toHaveClass(/notepad-open/);

    // (b) Jednostka i waluta: 200 zł + 23% = 246,00 zł; 2 km + 500 m = 2,5 km
    await setExpr(page, '200 zł + 23%');
    await expect.poll(async () => norm(await page.locator('#calcResult').textContent())).toBe('246,00 zł');
    await longPressResult(page);
    await expect(copyMenu).toBeVisible();
    await expect(copyMenu).toContainText('Sama liczba');
    await expect(copyMenu).toContainText('Z jednostką');
    await page.keyboard.press('Escape');

    await page.locator('#calcExpr').press('Enter');
    await page.locator('.history-item .hist-notepad').first().click();
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await expect(page.locator('textarea.np-text')).toHaveValue(/200 zł \+ 23%/);
    await expect(page.locator('.np-res', { hasText: /246,00/ }).first()).toBeVisible();
    await page.locator('#notepadClose').click();

    await setExpr(page, '2 km + 500 m');
    await expect.poll(async () => norm(await page.locator('#calcResult').textContent())).toBe('2,5 km');
    await page.locator('#calcExpr').press('Enter');
    await page.locator('.history-item .hist-notepad').first().click();
    await expect(page.locator('textarea.np-text')).toHaveValue(/2 km \+ 500 m/);
    await expect(page.locator('.np-res', { hasText: /2,5.*km/ }).first()).toBeVisible();
    await page.locator('#notepadClose').click();

    // (c) Ułamek: (1+2)/4 = 0,75 → menu ma LaTeX/MathML, wysyłka do notatki liczy się czysto
    await setExpr(page, '(1+2)/4');
    await expect.poll(async () => norm(await page.locator('#calcResult').textContent())).toBe('0,75');
    await longPressResult(page);
    await expect(copyMenu).toBeVisible();
    await expect(copyMenu).toContainText('Kopiuj wzór (LaTeX)');
    await page.keyboard.press('Escape');
    await page.locator('#calcExpr').press('Enter');
    await page.locator('.history-item .hist-notepad').first().click();
    await expect(page.locator('textarea.np-text')).toHaveValue(/\(1\+2\)\/4/);
    await expect(page.locator('.np-res', { hasText: '0,75' }).first()).toBeVisible();
    await page.locator('#notepadClose').click();

    // (d) Błąd / brak wyniku: dla nieparsowalnego zapisu Kopiuj niedostępne, brak menu i Enter nie śmieci w historii
    const histCountBefore = await page.locator('.history-item').count();
    await setExpr(page, 'qwerty zyx');
    await expect(page.locator('#calcCopyBtn')).toHaveClass(/is-unavailable/);
    await longPressResult(page);
    await expect(copyMenu).toHaveCount(0);
    await page.locator('#calcExpr').press('Enter');
    await expect(page.locator('.history-item')).toHaveCount(histCountBefore);
  });

  // ── 2. Przełączanie trybów w połowie wpisywania ─────────────────────────
  test('2. przełączanie trybów w połowie wpisywania zachowuje niedokończone wyrażenie', async ({ page }) => {
    const expr = page.locator('#calcExpr');
    const layoutToggle = page.locator('.calc-workspace-bar .calc-layout-toggle');
    const keysToggle = page.locator('.calc-workspace-bar .calc-keys-toggle');

    // (a) Niedokończone „2*(3+” przez Klawisze ↔ Tryb zdania ↔ Wzory ↔ Notatnik
    await setExpr(page, '2*(3+');
    await expect(expr).toHaveValue('2*(3+');

    await layoutToggle.click();
    await expect(page.locator('body')).toHaveClass(/calc-sentence/);
    await expect(expr).toHaveValue('2*(3+');

    await layoutToggle.click();
    await expect(page.locator('body')).not.toHaveClass(/calc-sentence/);
    await expect(expr).toHaveValue('2*(3+');

    await keysToggle.click();
    await expect(page.locator('#calcGrid')).toHaveClass(/calc-grid--wzory/);
    await expect(expr).toHaveValue('2*(3+');

    await keysToggle.click();
    await expect(page.locator('#calcGrid')).not.toHaveClass(/calc-grid--wzory/);
    await expect(expr).toHaveValue('2*(3+');

    await page.locator('#notepadBtn').click();
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await page.locator('#notepadClose').click();
    await expect(page.locator('body')).not.toHaveClass(/notepad-open/);
    await expect(expr).toHaveValue('2*(3+');

    // Dokończenie wyrażenia po powrocie nadal liczy poprawnie
    await setExpr(page, '2*(3+4)');
    await expect(page.locator('#calcResult')).toHaveText('14');

    // (b) Niedokończona granica „lim x→” przez Wzory ↔ Liczby ↔ Tryb zdania ↔ Notatnik
    await setExpr(page, 'lim x→');
    await keysToggle.click();
    await expect(page.locator('#calcGrid')).toHaveClass(/calc-grid--wzory/);
    await expect(expr).toHaveValue('lim x→');

    await layoutToggle.click();
    await expect(page.locator('body')).toHaveClass(/calc-sentence/);
    await expect(expr).toHaveValue('lim x→');

    await page.locator('#notepadBtn').click();
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    await page.locator('#notepadClose').click();
    await expect(expr).toHaveValue('lim x→');

    // Dokończenie granicy po powrocie daje poprawny wynik
    await layoutToggle.click();
    await setExpr(page, 'lim x→2 x^2+1');
    await expect.poll(async () => norm(await page.locator('#calcResult').textContent())).toBe('5');
  });

  // ── 3. Interaktywne błędy składni i przepełnienia na żywo ───────────────
  test('3. błędy składni i przepełnienia na żywo + płynny powrót po poprawce', async ({ page }) => {
    const res = page.locator('#calcResult');
    const draw = page.locator('#calcResultDraw');

    // Tolerowane formy pośrednie: 2++3 (= 5) i niedomknięty nawias (2+3 (= 5)
    await setExpr(page, '2++3');
    await expect(res).toHaveText('5');
    await setExpr(page, '(2+3');
    await expect(res).toHaveText('5');

    // Prawdziwy błąd składni (2+*3) nie daje fałszywego wyniku; poprawa na 2+3 wraca płynnie do 5
    await setExpr(page, '2+*3');
    await expect(page.locator('.calc-display')).toHaveClass(/is-stale|is-faded/);
    await setExpr(page, '2+3');
    await expect(page.locator('.calc-display')).not.toHaveClass(/is-stale/);
    await expect(res).toHaveText('5');

    // Dzielenie przez 0 (1/0): komunikat błędu i ukryty rysunek wzoru wyniku; Enter i „=” nie śmiecą historii ani pola
    const histBeforeDiv0 = await page.locator('.history-item').count();
    await setExpr(page, '1/0');
    await expect(res).toContainText('Nie dzielimy przez 0');
    await expect(draw).toBeHidden();
    await page.locator('#calcExpr').press('Enter');
    await expect(page.locator('#calcExpr')).toHaveValue('1/0');
    await expect(res).toContainText('Nie dzielimy przez 0');
    await expect(page.locator('.history-item')).toHaveCount(histBeforeDiv0);
    await page.locator('#calcGrid button[data-action="="]').click();
    await expect(page.locator('#calcExpr')).toHaveValue('1/0');
    await expect(page.locator('.history-item')).toHaveCount(histBeforeDiv0);
    await setExpr(page, '1/2');
    await expect.poll(async () => norm(await res.textContent())).toBe('0,5');

    // Duże dokładne potęgi/silnie (999!, 10^1000): renderują się czytelnie (notacja naukowa) bez crashu
    await setExpr(page, '999!');
    await expect.poll(async () => norm(await res.textContent())).toMatch(/10/);
    await setExpr(page, '10^1000');
    await expect.poll(async () => norm(await res.textContent())).toMatch(/10/);

    // Przepełnienie (99999!, 10^100000) i NaN (asin(2); sqrt(-1) liczy się teraz w ℂ): Enter nie zaśmieca historii i zostawia wyrażenie do poprawy
    const histBeforeErr = await page.locator('.history-item').count();
    await setExpr(page, '99999!');
    await expect(res).toContainText('Liczba za duża');
    await expect(draw).toBeHidden();
    await setExpr(page, '10^100000');
    await expect(res).toContainText('Liczba za duża');
    await page.locator('#calcExpr').press('Enter');
    await expect(page.locator('#calcExpr')).toHaveValue('10^100000');
    await expect(page.locator('.history-item')).toHaveCount(histBeforeErr);
    await setExpr(page, 'asin(2)');
    await expect(res).toContainText('nieokreślone');
    await page.locator('#calcExpr').press('Enter');
    await expect(page.locator('#calcExpr')).toHaveValue('asin(2)');
    await expect(page.locator('.history-item')).toHaveCount(histBeforeErr);
    await setExpr(page, '10^3');
    await expect.poll(async () => norm(await res.textContent())).toBe('1 000');
  });

  // ── 4a. Limit wejścia 240 znaków przy wklejaniu ─────────────────────────
  test('4a. wklejenie > 240 znaków skraca wejście do 240 i pokazuje toast', async ({ page }) => {
    const longExpr = '1+'.repeat(130) + '1'; // 261 znaków
    await setExpr(page, longExpr);
    const val = await page.locator('#calcExpr').inputValue();
    expect(val.length).toBeLessThanOrEqual(240);
    await expect(page.locator('#toast.show')).toContainText('240 znaków');
  });

  // ── 4b. Granica 30→31 cyfr w BigInt + przejście BigInt → float ──────────
  test('4b. granica 30→31 cyfr w BigInt (toast i blokada) oraz przejście BigInt → float', async ({ page }) => {
    const expr = page.locator('#calcExpr');
    const res = page.locator('#calcResult');

    // Wpisz 30 dziewiątek — dokładny BigInt
    const d30 = '9'.repeat(30);
    await setExpr(page, d30);
    await expect(expr).toHaveValue(d30);
    await expect.poll(async () => (await res.textContent()).replace(/[\s\u00a0\u202f]/g, '')).toBe(d30);

    // 31. cyfra z klawisza ekranowego jest blokowana i pokazuje toast
    await expr.blur();
    await page.locator('#calcGrid button[data-action="9"]').click();
    await expect(expr).toHaveValue(d30);
    await expect(page.locator('#toast.show')).toContainText('30 cyfr');

    // Przejście BigInt → float: dokładny BigInt (20 cyfr + 1 → …891), potem dzielenie /2
    await setExpr(page, '12345678901234567890+1');
    await expect.poll(async () => (await res.textContent()).replace(/[\s\u00a0\u202f]/g, '')).toBe('12345678901234567891');

    await setExpr(page, '12345678901234567890/2');
    await expect.poll(async () => norm(await res.textContent())).not.toBe('');
    await expect(res).not.toContainText('Nie dzielimy');
    await expect(res).not.toContainText('Liczba za duża');
    const afterFloat = (await res.textContent()).replace(/[\s\u00a0\u202f]/g, '');
    expect(afterFloat).toMatch(/^6172839450617/);
  });
});
