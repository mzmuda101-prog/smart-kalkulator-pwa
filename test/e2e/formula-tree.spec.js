// ============================================================
//  KROK 2 — DRZEWO SLOTÓW MATM0_FTREE W EKRANIKU I KLAWIATURZE WZORÓW:
//  - całka oznaczona (kolejność wizualna →/←, bezpieczne ⌫ na pustym slocie, wynik 1/3),
//  - pochodna n-tego rzędu z □ w rzędzie (d^□/dx^□ □ → d^3/dx^3 x^4 = 24x),
//  - suma Σ(k=1..10) k² (edycja zmiennej, bezpieczne ⌫, wynik 385),
//  - granica lim x→2+ (powrót ← w cel po wypełnieniu) oraz ułamek w celu (1/2),
//  - log_(1/2)(8) = −3 i pierwiastek n-tego stopnia ^□√□ z wyrażeniem n+1 w stopniu,
//  - zagnieżdżenia 1 + lim ... oraz 1 + Σ ... (bez zrzutu do tekstu),
//  - ciągłość animacji FormulaFlow na stabilnych data-id + zdania NL (450 eur na pln, brutto 1000).
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

const key = (page, label) => page.locator('#calcGrid .calc-kb-keys .calc-btn', {
  has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + label.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }),
}).first();
const keyByAria = (page, ariaPrefix) => page.locator(`#calcGrid .calc-kb-keys .calc-btn[aria-label^="${ariaPrefix}"]:visible`).first();
const tab = (page, id) => page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]');
const util = (page, id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');
const toggle = (page) => page.locator('.calc-keys-toggle:visible').first();

async function openWzory(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FTREE && !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
  await toggle(page).click();
  await expect(tab(page, 'basic')).toHaveAttribute('aria-selected', 'true');
}

test('całka oznaczona: kolejność wizualna →/←, bezpieczne ⌫ na pustym slocie i wynik 1/3', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  await tab(page, 'calc').click();
  await keyByAria(page, 'całka oznaczona').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('całka □ dx od □ do □');
  await expect(page.locator('#calcFormula [data-id]').first()).toBeAttached();

  // Wpisz dolną granicę 0, przejdź → do górnej (pustej), sprawdź bezpieczne ⌫
  await key(page, '0').click();
  await expect(expr).toHaveValue('całka □ dx od 0 do □');
  await util(page, 'right').click(); // w pustej górnej granicy
  await util(page, 'bksp').click();  // cofa do dolnej granicy, NIE zrzuca do tekstu!
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('całka □ dx od 0 do □');

  // Przejdź → do górnej granicy, wpisz 1, → do body, wpisz x^2
  await util(page, 'right').click();
  await key(page, '1').click();
  await util(page, 'right').click(); // body
  await key(page, 'x').click();
  await keyByAria(page, 'potęga').click();
  await key(page, '2').click();
  await expect(expr).toHaveValue('całka x^(2) dx od 0 do 1');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toHaveText('1/3');

  // Nawigacja ← z końca cofa wizualnie przez body, to i from bez utraty rysunku
  for (let i = 0; i < 6; i++) {
    await util(page, 'left').click();
    await expect(disp).toHaveClass(/is-drawn/);
  }
});

test('pochodna n-tego rzędu z □ w rzędzie: d^□/dx^□ □ → d^3/dx^3 x^4 = 24x', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  await tab(page, 'calc').click();
  await keyByAria(page, 'pochodna n-tego rzędu').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('d^□/dx^□ □');
  await expect(page.locator('#calcFormula .ML__frac-line')).toHaveCount(1);

  // Wpisz rząd 3 (powinien odbić się w obu wykładnikach d^3/dx^3)
  await key(page, '3').click();
  await expect(expr).toHaveValue('d^3/dx^3 □');
  await expect(disp).toHaveClass(/is-drawn/);

  // Tab przeskakuje do pustego body (pomijając wypełnione x)
  await expr.focus();
  await page.keyboard.press('Tab');
  await key(page, 'x').click();
  await keyByAria(page, 'potęga').click();
  await key(page, '4').click();
  await expect(expr).toHaveValue('d^3/dx^3 x^(4)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toContainText('24x');
});

test('suma Σ(k=1..10) k²: edycja zmiennej, bezpieczne ⌫ na pustym slocie i wynik 385', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  await tab(page, 'calc').click();
  await keyByAria(page, 'suma sigma od k').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('Σ(k=□..□) □');

  // Edycja zmiennej: ← z from wchodzi w var (k), ⌫ + i → i, a potem powrót na k
  await util(page, 'left').click();
  await util(page, 'bksp').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('Σ(□=□..□) □');
  await expr.focus();
  await page.keyboard.type('k');
  await expect(expr).toHaveValue('Σ(k=□..□) □');

  // from = 1, → do pustego to, ⌫ cofa bezpiecznie do from bez rozwalenia Σ
  await util(page, 'right').click();
  await key(page, '1').click();
  await util(page, 'right').click();
  await util(page, 'bksp').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('Σ(k=1..□) □');

  // to = 10, body = k^2 → wynik 385
  await util(page, 'right').click();
  await key(page, '1').click();
  await key(page, '0').click();
  await util(page, 'right').click();
  await key(page, 'k').click();
  await keyByAria(page, 'potęga').click();
  await key(page, '2').click();
  await expect(expr).toHaveValue('Σ(k=1..10) k^(2)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toHaveText('385');
});

test('granica lim x→2+ (powrót ← w cel po wypełnieniu) oraz ułamek w celu (lim x→1/2 x = 1/2)', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  // 1) lim x→2+ (1)/(x) i powrót ← do celu po wypełnieniu body!
  await tab(page, 'calc').click();
  await keyByAria(page, 'granica prawostronna w punkcie').click();
  await expect(expr).toHaveValue('lim x→□+ □');
  await expect(disp).toHaveClass(/is-drawn/);

  await key(page, '2').click();
  await util(page, 'right').click(); // body
  await key(page, '1').click();
  await keyByAria(page, 'ułamek').click();
  await key(page, 'x').click();
  await expect(expr).toHaveValue('lim x→2+ (1)/(x)');
  await expect(disp).toHaveClass(/is-drawn/);

  // Powrót ← z mianownika przez licznik i body aż z powrotem w cel „2” (5 kroków = za „2”) → zmiana 2 na 20 (dowód powrotu do target!)
  for (let i = 0; i < 5; i++) await util(page, 'left').click();
  await key(page, '0').click();
  await expect(expr).toHaveValue('lim x→20+ (1)/(x)');
  await expect(disp).toHaveClass(/is-drawn/);

  // 2) Ułamek w celu granicy: lim x→1/2 x = 1/2
  await util(page, 'ac').click();
  await tab(page, 'calc').click();
  await keyByAria(page, 'granica przy x dążącym do punktu').click();
  await key(page, '1').click();
  await keyByAria(page, 'ułamek').click();
  await key(page, '2').click();
  await util(page, 'right').click(); // wyjście z frac
  await util(page, 'right').click(); // przejście do body
  await key(page, 'x').click();
  await expect(expr).toHaveValue('lim x→1/2 x');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .ML__frac-line')).toHaveCount(1);
  await expect(page.locator('#calcResult')).toHaveText('1/2');
});

test('log_(1/2)(8) = −3 oraz pierwiastek n-tego stopnia ^□√□ z n+1 w stopniu', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  // 1) log_(1/2)(8) = −3
  await tab(page, 'fn').click();
  await keyByAria(page, 'logarytm o własnej podstawie').click();
  await expect(expr).toHaveValue('log_□(□)');
  await key(page, '1').click();
  await keyByAria(page, 'ułamek').click();
  await key(page, '2').click();
  await util(page, 'right').click(); // wyjście z frac do base
  await util(page, 'right').click(); // przejście do arg
  await key(page, '8').click();
  await expect(expr).toHaveValue('log_(1/2)(8)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .ML__frac-line')).toHaveCount(1);
  await expect(page.locator('#calcResult')).toHaveText(/^[−-]3$/);

  // 2) Pierwiastek ^□√□ z wyrażeniem n+1 w stopniu
  await util(page, 'ac').click();
  const rootBtn = keyByAria(page, 'pierwiastek kwadratowy');
  const rb = await rootBtn.boundingBox();
  await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const nthOpt = await page.locator('.calc-alt-opt[aria-label="pierwiastek n-tego stopnia"]').boundingBox();
  await page.mouse.move(nthOpt.x + nthOpt.width / 2, nthOpt.y + nthOpt.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(expr).toHaveValue('(□)^(1/(□))');
  await expect(disp).toHaveClass(/is-drawn/);

  // Kursor startuje w stopniu: wpisz n+1, → do podpierwiastkowego, wpisz x
  await expr.focus();
  await page.keyboard.type('n');
  await key(page, '+').click();
  await key(page, '1').click();
  await util(page, 'right').click();
  await key(page, 'x').click();
  await expect(expr).toHaveValue('(x)^(1/(n+1))');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .ML__sqrt-sign')).toHaveCount(1);
});

test('zagnieżdżenia 1 + lim ... i 1 + Σ ... bez zrzutu do surowego tekstu', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  // 1 + lim x→0 (sin(x))/(x)
  await key(page, '1').click();
  await key(page, '+').click();
  await tab(page, 'calc').click();
  await keyByAria(page, 'granica przy x dążącym do punktu').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await key(page, '0').click();
  await util(page, 'right').click();
  await tab(page, 'trig').click();
  await keyByAria(page, 'sinus').click();
  await tab(page, 'basic').click();
  await key(page, 'x').click();
  await util(page, 'right').click();
  await keyByAria(page, 'ułamek').click();
  await key(page, 'x').click();
  await expect(expr).toHaveValue('1+lim x→0 (sin(x))/(x)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .ML__frac-line')).toHaveCount(1);

  // 1 + Σ(k=1..5) k^(2)
  await util(page, 'ac').click();
  await key(page, '1').click();
  await key(page, '+').click();
  await tab(page, 'calc').click();
  await keyByAria(page, 'suma sigma od k').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await key(page, '1').click();
  await util(page, 'right').click();
  await key(page, '5').click();
  await util(page, 'right').click();
  await key(page, 'k').click();
  await keyByAria(page, 'potęga').click();
  await key(page, '2').click();
  await expect(expr).toHaveValue('1+Σ(k=1..5) k^(2)');
  await expect(disp).toHaveClass(/is-drawn/);
});

test('ciągłość animacji na stabilnych data-id oraz brak regresji dla zdań NL (450 eur na pln, brutto 1000)', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  // Zbuduj ułamek (1)/(2) i dopisz cyfrę 3 w mianowniku — id ułamka i licznika zostaje identyczne, kreska rośnie z animacją
  await key(page, '1').click();
  await keyByAria(page, 'ułamek').click();
  await key(page, '2').click();
  await page.waitForTimeout(350);

  const idsBefore = await page.evaluate(() => {
    const frac = document.querySelector('#calcFormula .ML__frac-line')?.closest('[data-id]')?.getAttribute('data-id');
    const num1 = [...document.querySelectorAll('#calcFormula [data-id]')].find((e) => e.textContent.trim() === '1')?.getAttribute('data-id');
    return { frac, num1 };
  });
  expect(idsBefore.frac).toBeTruthy();
  expect(idsBefore.num1).toBeTruthy();

  await key(page, '3').click();
  await expect(disp).toHaveClass(/is-drawn/);
  const afterInfo = await page.evaluate(() => {
    const line = document.querySelector('#calcFormula .ML__frac-line');
    const frac = line?.closest('[data-id]')?.getAttribute('data-id');
    const num1 = [...document.querySelectorAll('#calcFormula [data-id]')].find((e) => e.textContent.trim() === '1')?.getAttribute('data-id');
    return { frac, num1, anims: line ? line.getAnimations().length : 0 };
  });
  expect(afterInfo.frac).toBe(idsBefore.frac);
  expect(afterInfo.num1).toBe(idsBefore.num1);
  expect(afterInfo.anims).toBeGreaterThan(0);

  // Zdania języka naturalnego działają bez regresji (fallback poza drzewem)
  await expr.fill('brutto 1000');
  await expect(disp).not.toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toContainText(/1[\s\u00a0\u202f]?230/);

  await expr.fill('450 eur na pln');
  await expect(disp).not.toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('450 eur na pln');
  await expect(page.locator('#calcResult')).toContainText(/zł|PLN|450/i);
});

test('Krok 3: układ równań □=□; □=□ przez drzewo slotów (nadpisanie =, ↑/↓, ⌫, wynik x = 3, y = 2)', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  await tab(page, 'fn').click();
  await keyByAria(page, 'układ dwóch równań').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('□=□; □=□');
  await expect(page.locator('#calcFormula .calc-brace')).toHaveCount(1);
  await expect(page.locator('#calcFormula [data-id]').first()).toBeAttached();

  // Wpisz x+y=5; x-y=1 (z nadpisaniem '=' po x+y zamiast dublowania '==')
  await expr.focus();
  await page.keyboard.type('x+y=5');
  await expect(expr).toHaveValue('x+y=5; □=□');
  await util(page, 'right').click();
  await expr.focus();
  await page.keyboard.type('x-y=1');
  await expect(expr).toHaveValue('x+y=5; x-y=1');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toHaveText('x = 3, y = 2');

  // Świeży układ + jedno ⌫ usuwa cały szablon do ""
  await util(page, 'ac').click();
  await tab(page, 'fn').click();
  await keyByAria(page, 'układ dwóch równań').click();
  await expect(expr).toHaveValue('□=□; □=□');
  await util(page, 'bksp').click();
  await expect(expr).toHaveValue('');
});

test('Krok 3: wzór ciągu a_n=□ przez drzewo slotów (a_n=2n+1, ⌫ przywraca □ i usuwa świeży)', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  await tab(page, 'calc').click();
  await keyByAria(page, 'wzór ogólny ciągu').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('a_n=□');
  await expect(page.locator('#calcFormula [data-id]').first()).toBeAttached();

  // Zagnieżdżenie √□ + ⌫ wraca do a_n=□; kolejne ⌫ czyści cały szablon
  await keyByAria(page, 'pierwiastek kwadratowy').click();
  await expect(expr).toHaveValue('a_n=sqrt(□)');
  await util(page, 'bksp').click();
  await expect(expr).toHaveValue('a_n=□');
  await util(page, 'bksp').click();
  await expect(expr).toHaveValue('');

  // Ponowne wstawienie a_n=□ i wpisanie 2n+1 (klawisz zmiennej pokazuje 'n')
  await tab(page, 'calc').click();
  await keyByAria(page, 'wzór ogólny ciągu').click();
  await key(page, '2').click();
  await key(page, 'n').click();
  await key(page, '+').click();
  await key(page, '1').click();
  await expect(expr).toHaveValue('a_n=2n+1');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toContainText('a₁ = 3');
});

test('Krok 3: stopnie i minuty □°□′ oraz □°□′□″ przez drzewo slotów (sin(29°60′) = 0,5, tg(44°59′60″) = 1)', async ({ page }) => {
  await openWzory(page);
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');

  // sin(29°60′) = 0,5
  await tab(page, 'trig').click();
  await keyByAria(page, 'sinus').click();
  await keyByAria(page, 'stopnie i minuty kątowe').click();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(expr).toHaveValue('sin(□°□′)');
  await expect(page.locator('#calcFormula [data-id]').first()).toBeAttached();

  await tab(page, 'basic').click();
  await key(page, '2').click();
  await key(page, '9').click();
  await util(page, 'right').click();
  await key(page, '6').click();
  await key(page, '0').click();
  await expect(expr).toHaveValue('sin(29°60′)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toHaveText('0,5');

  // tg(44°59′60″) = 1 + ⌫ na pustym □°□′ usuwa cały klocek
  await util(page, 'ac').click();
  await tab(page, 'trig').click();
  await keyByAria(page, 'stopnie i minuty kątowe').click();
  await expect(expr).toHaveValue('□°□′');
  await util(page, 'bksp').click();
  await expect(expr).toHaveValue('');

  await keyByAria(page, 'tangens').click();
  await keyByAria(page, 'stopnie, minuty i sekundy kątowe').click();
  await expect(expr).toHaveValue('tg(□°□′□″)');
  await expr.focus();
  await page.keyboard.type('44');
  await util(page, 'right').click();
  await expr.focus();
  await page.keyboard.type('59');
  await util(page, 'right').click();
  await expr.focus();
  await page.keyboard.type('60');
  await expect(expr).toHaveValue('tg(44°59′60″)');
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcResult')).toHaveText('1');
});
