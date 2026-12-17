// Paczka A + dwuklik mobile: skróty klawiatury fizycznej, auto-wyjście potęgi, Tab po □,
// nawigacja 2D ↑/↓ (klawiatura i przytrzymanie ←/→), wklejanie LaTeX/MathML, eksport LaTeX/Word i A11y <math>.
// Uruchom: npx playwright test test/e2e/editor-paczka-a.spec.js
const { test, expect } = require('playwright/test');
const H = require('./calc-ui.helpers');

const isMod = process.platform === 'darwin';
const MOD_Z = isMod ? 'Meta+z' : 'Control+z';

async function boot(page) {
  await H.waitAppReady(page);
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_FMODEL && !!window.MATM0_TEX);
}

test('klawiatura fizyczna: / ^ ( | auto-wyjście liczby, zostaje w symbolu, relacje i 1-krok ⌘Z', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'test klawiatury fizycznej na desktopie');
  await boot(page);
  const expr = page.locator('#calcExpr');
  const res = page.locator('#calcResult');

  // 2^3+1 -> auto-wyjście z czysto liczbowego ^(3) po +
  await expr.click();
  await page.keyboard.type('2^3+1', { delay: 15 });
  await expect(expr).toHaveValue('2^(3)+1');
  await expect(res).toHaveText('9');
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);

  // x^n+1 -> potęga symboliczna zostaje w wykładniku
  await expr.fill('');
  await page.keyboard.type('x^n+1', { delay: 15 });
  await expect(expr).toHaveValue('x^(n+1)');

  // (1+2)/3 i sqrt(16)
  await expr.fill('');
  await page.keyboard.type('(1+2)/3', { delay: 15 });
  await expect(expr).toHaveValue('(1+2)/(3)');
  await expect(res).toHaveText('1');

  await expr.fill('');
  await page.keyboard.type('sqrt(16)', { delay: 15 });
  await expect(expr).toHaveValue('sqrt(16)');
  await expect(res).toHaveText('4');

  // |x-3|+2 (pojemnik abs i wyjście drugim |)
  await expr.fill('');
  await page.keyboard.type('|x-3|+2', { delay: 15 });
  await expect(expr).toHaveValue('abs(x-3)+2');

  // Operatory <= >= != i 1 krok Undo
  await expr.fill('');
  await page.keyboard.type('x<=5', { delay: 15 });
  await expect(expr).toHaveValue('x≤5');
  await page.keyboard.press(MOD_Z);
  await expect(expr).toHaveValue('x≤');
  await page.keyboard.press(MOD_Z);
  await expect(expr).toHaveValue('x<');

  await expr.fill('');
  await page.keyboard.type('x!=5', { delay: 15 });
  await expect(expr).toHaveValue('x≠5');

  await expr.fill('');
  await page.keyboard.type('lim x->0 sin(x)/x', { delay: 15 });
  await expect(expr).toHaveValue('lim x→0 sin(x)/(x)');
  await expect(res).toHaveText('1');

  // Bezpieczne strażniki: jednostki i chemia zostają nietknięte
  await expr.fill('');
  await page.keyboard.type('100 km/h', { delay: 15 });
  await expect(expr).toHaveValue('100 km/h');

  await expr.fill('');
  await page.keyboard.type('10 m/s^2', { delay: 15 });
  await expect(expr).toHaveValue('10 m/s^2');
});

test('Tab i Shift+Tab skaczą między □, a na ostatnim □ oddają fokus', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Tab klawiaturowy na desktopie');
  await boot(page);
  const expr = page.locator('#calcExpr');
  await expr.click();
  await page.keyboard.type('/', { delay: 15 });
  await expect(expr).toHaveValue('(□)/(□)');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([1, 2]);

  await page.keyboard.press('Tab');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([5, 6]);
  await expect(expr).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([1, 2]);

  await page.keyboard.press('Tab');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([5, 6]);
  // Bez pułapki klawiaturowej: kolejny Tab z ostatniego □ przechodzi dalej
  await page.keyboard.press('Tab');
  await expect(expr).not.toBeFocused();
});

test('nawigacja pionowa 2D ↑/↓ na klawiaturze fizycznej vs historia na root', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'strzałki fizyczne na desktopie');
  await boot(page);
  const expr = page.locator('#calcExpr');

  // Historia najpierw
  await expr.fill('7+8');
  await page.keyboard.press('Enter');
  await expect(page.locator('#calcResult')).toHaveText('15');

  // Struktura 2D: (2)/(3)
  await expr.fill('(2)/(3)');
  await expect(page.locator('#calcFormula')).toBeVisible();
  await expr.evaluate((e) => { e.focus(); e.setSelectionRange(1, 1); e.dispatchEvent(new Event('select')); });
  await page.waitForTimeout(150);

  // W liczniku ↓ -> mianownik
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => expr.evaluate((e) => e.selectionStart)).toBeGreaterThanOrEqual(5);
  await expect(expr).toHaveValue('(2)/(3)');

  // W mianowniku ↑ -> licznik
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => expr.evaluate((e) => e.selectionStart)).toBeLessThanOrEqual(2);
  await expect(expr).toHaveValue('(2)/(3)');

  // Na końcu (root) ↑ przywołuje historię
  await expr.evaluate((e) => { const n = e.value.length; e.focus(); e.setSelectionRange(n, n); });
  await page.keyboard.press('ArrowUp');
  await expect(expr).toHaveValue('7+8');
});

test('mobile Wzory: znaczki ↓/↑ w rogu ←/→ oraz przytrzymanie przechodzi w dół i w górę', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'pasek Wzory na mobile');
  await boot(page);
  await page.locator('.calc-keys-toggle:visible').first().click();

  const leftUtil = page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="left"]');
  const rightUtil = page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="right"]');
  await expect(leftUtil.locator('.calc-btn-alt--tr')).toHaveText('↓');
  await expect(rightUtil.locator('.calc-btn-alt--tr')).toHaveText('↑');

  const expr = page.locator('#calcExpr');
  await expr.fill('(2)/(3)');
  await expect(page.locator('#calcFormula')).toBeVisible();
  await page.evaluate(() => {
    const e = document.getElementById('calcExpr');
    e.focus();
    e.setSelectionRange(1, 1);
    e.dispatchEvent(new Event('select'));
  });
  await page.waitForTimeout(150);

  // Przytrzymanie ← -> wariant ↓ -> skok do mianownika (poz >= 5)
  const lb = await leftUtil.boundingBox();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const downOpt = await page.locator('.calc-alt-opt[aria-label^="Kursor piętro niżej"]') /* [EN] ↓ to ikona jak ← na klawiszu */.boundingBox();
  await page.mouse.move(downOpt.x + downOpt.width / 2, downOpt.y + downOpt.height / 2, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => expr.evaluate((e) => e.selectionStart)).toBeGreaterThanOrEqual(5);

  // Przytrzymanie → -> wariant ↑ -> powrót do licznika (poz <= 2)
  const rb = await rightUtil.boundingBox();
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const upOpt = await page.locator('.calc-alt-opt[aria-label^="Kursor piętro wyżej"]').boundingBox();
  await page.mouse.move(upOpt.x + upOpt.width / 2, upOpt.y + upOpt.height / 2, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => expr.evaluate((e) => e.selectionStart)).toBeLessThanOrEqual(2);
});

test('smart paste LaTeX / cases / MathML, ⌘Z undo, kopiuj LaTeX/MathML i ukryte <math> A11y', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'test schowka i menu kontekstowego na desktopie');
  await boot(page);
  const expr = page.locator('#calcExpr');
  const res = page.locator('#calcResult');

  async function pasteText(txt, html) {
    await expr.focus();
    await expr.evaluate((el, { t, h }) => {
      const dt = new DataTransfer();
      if (t != null) dt.setData('text/plain', t);
      if (h != null) dt.setData('text/html', h);
      const ev = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
      el.dispatchEvent(ev);
      if (!ev.defaultPrevented && t) {
        const s = el.selectionStart, e = el.selectionEnd;
        el.value = el.value.slice(0, s) + t + el.value.slice(e);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, { t: txt, h: html });
  }

  await pasteText('$$\\frac{1+5}{2}$$');
  await expect(expr).toHaveValue('(1+5)/2');
  await expect(res).toHaveText('3');
  await page.keyboard.press(MOD_Z);
  await expect(expr).toHaveValue('');

  await pasteText('\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}');
  await expect(expr).toHaveValue('x+y=5; x-y=1');
  await expect(res).toHaveText('x = 3, y = 2');

  await expr.fill('');
  await pasteText('', '<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mn>3</mn><mn>4</mn></mfrac></math>');
  await expect(expr).toHaveValue('3/4');
  await expect(res).toHaveText('0,75');

  // Zwykły $100 nie jest ruszany
  await expr.fill('');
  await pasteText('$100');
  await expect(expr).toHaveValue('$100');

  // Menu kopiowania: LaTeX + Word MathML + ukryte A11y <math>
  await expr.fill('(1+2)/(3)');
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached();
  await expect(page.locator('#calcFormulaSr math')).toHaveCount(1);
  await expect(page.locator('#calcFormulaSr math mfrac')).toHaveCount(1);

  await res.click({ button: 'right' });
  const copyMenu = page.locator('.calc-copy-menu');
  await expect(copyMenu).toBeVisible();
  await expect(copyMenu.locator('button', { hasText: 'Kopiuj wzór (LaTeX)' })).toBeVisible();
  await expect(copyMenu.locator('button', { hasText: 'Kopiuj do Worda (MathML)' })).toBeVisible();

  // Prawy klik działa także dla wzoru bez wyniku (np. symboliczne (x+1)/(y))
  await page.keyboard.press('Escape');
  await expr.fill('(x+1)/(y)');
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached();
  await res.click({ button: 'right' });
  await expect(copyMenu).toBeVisible();
  await expect(copyMenu.locator('button', { hasText: 'Kopiuj wzór (LaTeX)' })).toBeVisible();
  await expect(copyMenu.locator('button', { hasText: 'Kopiuj do Worda (MathML)' })).toBeVisible();

  // Chemia nie psuje A11y (czyści <math>, gdy konwerter MathML pusty)
  await expr.fill('C3H8 + O2 -> CO2 + H2O');
  await expect(page.locator('#calcFormulaSr math')).toHaveCount(0);
});

test('dwuklik na mobile: na wzorze zaznacza token do Kopiuj/Wklej, na pustym nie gubi fokusu, lupka 280 ms działa', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'dwuklik dotykowy na mobile');
  await boot(page);
  const expr = page.locator('#calcExpr');
  const wrap = page.locator('.calc-expr-wrap');

  await expr.fill('12+345*6');
  await expect(page.locator('#calcFormula')).toBeVisible();
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);

  // 1. Szybki dwuklik dotykowy nad „345” przełącza na widoczny tekst z zaznaczonym tokenem 345
  const span345 = page.locator('#calcFormula .ML__cmr', { hasText: '345' }).first();
  const b = await span345.boundingBox();
  const tx = b.x + b.width / 2, ty = b.y + b.height / 2;
  await page.touchscreen.tap(tx, ty);
  await page.touchscreen.tap(tx, ty);
  await expect(page.locator('.calc-display')).not.toHaveClass(/is-drawn/);
  const sel = await expr.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd));
  expect(sel).toBe('345');

  // 2. Zwinięcie zaznaczenia wraca do 2D, a przytrzymanie 280 ms nadal otwiera lupkę
  await expr.evaluate((e) => { e.setSelectionRange(e.value.length, e.value.length); e.dispatchEvent(new Event('select')); });
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
  const wb = await wrap.boundingBox();
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(330);
  await expect(page.locator('.calc-loupe')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.calc-loupe')).toBeHidden();

  // 3. Pusty ekran po Wzory + AC: dwuklik zostawia fokus i inputmode="text" (natywne „Wklej”)
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="ac"]').click();
  await expect(expr).toHaveValue('');
  let blurCount = 0;
  await page.evaluate(() => {
    window.__emptyBlurs = 0;
    document.getElementById('calcExpr').addEventListener('blur', () => window.__emptyBlurs++);
  });
  await wrap.click({ position: { x: 40, y: 20 } });
  await wrap.click({ position: { x: 40, y: 20 } });
  blurCount = await page.evaluate(() => window.__emptyBlurs);
  expect(blurCount).toBeLessThanOrEqual(1); // co najwyżej 1 przy przejściu none->text na 1. tapie, zero na 2. tapie
  await expect(expr).toHaveAttribute('inputmode', 'text');
  await expect(expr).toBeFocused();
});

test('#90: ArrowLeft w szablonie lim trafia na zmienną i nie wychodzi przed „lim” (brak „nlim”)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'strzałki fizyczne na desktopie');
  await boot(page);
  const expr = page.locator('#calcExpr');
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="calc"]').click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^lim_\{x→□\}$/ }) }).first().click();
  await expect(expr).toHaveValue('lim x→□ □');
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
  await expr.focus();
  await expr.evaluate((e) => { e.setSelectionRange(6, 7); e.dispatchEvent(new Event('select')); });
  await page.waitForTimeout(100);
  // 1. ArrowLeft z □ celu → zaznacza zmienną [x]
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([4, 5]);
  // 2. Kolejne ArrowLeft nie wychodzi przed „lim” (poz. 0)
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => expr.evaluate((e) => [e.selectionStart, e.selectionEnd])).toEqual([4, 5]);
  // Wpisanie „n” podmienia zmienną na „lim n→□ □”, nie daje „nlim”
  await page.keyboard.type('n');
  await expect(expr).toHaveValue('lim n→□ □');
});
