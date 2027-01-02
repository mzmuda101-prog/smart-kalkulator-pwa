// ============================================================
//  KLAWIATURA MATEMATYCZNA „WZORY” (spec 2026-12-02):
//  duet 4×5 ↔ Wzory (0 px skoku), 4 zakładki-chipy, pasek abc/←/→/AC/⌫,
//  szablony □ z podglądem wzoru, hybrydowy cornerHint (mini-znak + kropka),
//  poziomy dymek wariantów z głównym znakiem, łagodna podpowiedź niepełnego zapisu,
//  inputmode="none" vs abc, gesty „=”, responsywność i a11y.
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });

const key = (page, label) => page.locator('#calcGrid .calc-kb-keys .calc-btn', {
  has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + label.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }),
}).first();
const tab = (page, id) => page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]');
const util = (page, id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');
const toggle = (page) => page.locator('.calc-keys-toggle:visible').first();

async function open(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
}
const gridBox = (page) => page.evaluate(() => {
  const r = document.getElementById('calcGrid').getBoundingClientRect();
  return [Math.round(r.top), Math.round(r.height)];
});

test('przełącznik Liczby ↔ Wzory i 4 zakładki: ta sama wysokość (0 px skoku), pamięć po odświeżeniu', async ({ page }) => {
  await open(page);
  await expect.poll(async () => {
    const r = [];
    // pauza celowa: próbkowanie co 250 ms jest samym sprawdzeniem stabilności (3 odczyty tej samej geometrii)
    for (let i = 0; i < 3; i++) { r.push(JSON.stringify(await gridBox(page))); await page.waitForTimeout(250); }
    return new Set(r).size === 1;
  }, { timeout: 15000 }).toBe(true);

  const before = await gridBox(page);
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(tab(page, 'basic')).toHaveAttribute('aria-selected', 'true');
  expect(await gridBox(page)).toEqual(before);

  for (const id of ['fn', 'trig', 'calc', 'basic']) {
    await tab(page, id).click();
    await expect(tab(page, id)).toHaveAttribute('aria-selected', 'true');
    expect(await gridBox(page)).toEqual(before);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(tab(page, 'basic')).toBeVisible(); // tryb Wzory przeżył odświeżenie

  await toggle(page).click();
  await expect(tab(page, 'basic')).toHaveCount(0);
  await expect(page.locator('#calcGrid .calc-btn[data-action="AC"]')).toBeVisible(); // wraca prosty 4×5
});

test('szablony □, strzałki ←/→, zagnieżdżanie, smartBackspace i klawiatura fizyczna', async ({ page }) => {
  await open(page);
  await toggle(page).click();

  // Granica lim n→∞ (2n+1)/(6n+5) = 1/3 z użyciem szablonów □ i strzałki →
  await tab(page, 'calc').click();
  const lim = await key(page, 'lim_{x→□}').boundingBox(); // lim n→∞ siedzi pod przytrzymaniem klawisza lim
  await page.mouse.move(lim.x + lim.width / 2, lim.y + lim.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const nInf = await page.locator('.calc-alt-opt', { hasText: /n→∞/ }).boundingBox();
  await page.mouse.move(nInf.x + nInf.width / 2, nInf.y + nInf.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ □');
  await tab(page, 'basic').click();
  // Klawisz zmiennej zmienił się na „n” po wpisaniu lim n→∞
  await expect(key(page, 'n')).toBeVisible();
  await key(page, '□/□').click();
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (□)/(□)');
  await key(page, '2').click();
  await key(page, 'n').click();
  await key(page, '+').click();
  await key(page, '1').click();
  await util(page, 'right').click(); // skok do mianownika □
  await key(page, '6').click();
  await key(page, 'n').click();
  await key(page, '+').click();
  await key(page, '5').click();
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (2n+1)/(6n+5)');
  await expect(page.locator('#calcResult')).toHaveText('1/3');

  // Zagnieżdżony szablon: (√16)/(2) = 2 oraz smartBackspace na pustym √□
  await util(page, 'ac').click();
  await key(page, '□/□').click();
  await key(page, '√□').click();
  await expect(page.locator('#calcExpr')).toHaveValue('(sqrt(□))/(□)');
  await util(page, 'bksp').click(); // usuwa puste sqrt(□) i przywraca □ w liczniku
  await expect(page.locator('#calcExpr')).toHaveValue('(□)/(□)');
  await key(page, '√□').click();
  await page.keyboard.type('16'); // wpis z klawiatury fizycznej podmienia zaznaczone □
  // [EN] 1. → wychodzi o 1 poziom z √ (zostaje w liczniku, żeby dało się dopisać np. +3n+5); 2. → wchodzi w □ mianownika
  await util(page, 'right').click();
  await util(page, 'right').click();
  await key(page, '2').click();
  await expect(page.locator('#calcExpr')).toHaveValue('(sqrt(16))/(2)');
  await expect(page.locator('#calcResult')).toHaveText('2');
});

test('hybrydowy wskaźnik w rogach i poziomy dymek wariantów (główny znak + przesunięcie + sticky)', async ({ page }) => {
  await open(page);
  await toggle(page).click();

  // 1–2 krótkie warianty → mini-napisy w rogach; 3+ lub dłuższe → czysta kropka .has-alt-dot (bez „⋯”)
  // |□| tylko na „f(x) log” (bez powtórek); (□)′ przeniesione spod d/dx (Mateusz 2026-12-15)
  await expect(key(page, '(□)').locator('.calc-btn-alt--tl')).toHaveText('()');
  await expect(key(page, '(□)').locator('.calc-btn-alt--tr')).toHaveText('′');
  await expect(key(page, '(□)')).not.toHaveClass(/has-alt-dot/);
  await expect(key(page, '×').locator('.calc-btn-alt--tr')).toHaveText('n!');
  await expect(key(page, '÷').locator('.calc-btn-alt--tr')).toHaveText('mod');
  for (const lbl of ['π', '√□', '□^□', '□/□', 'x']) {
    await expect(key(page, lbl)).toHaveClass(/has-alt-dot/);
    await expect(key(page, lbl).locator('.calc-btn-alt')).toHaveCount(0);
  }
  await expect(key(page, 'x')).toHaveAttribute('aria-label', /przytrzymaj: n, y, z/);

  // krótki wariant na karcie Analiza: granice jednostronne mają 0⁺ i 0⁻ w prawym rogu
  await tab(page, 'calc').click();
  await expect(key(page, 'lim_{x→□⁺}').locator('.calc-btn-alt--tr')).toHaveText('0⁺');
  await expect(key(page, 'lim_{x→□⁻}').locator('.calc-btn-alt--tr')).toHaveText('0⁻');
  await tab(page, 'basic').click();

  // Przytrzymanie √□ otwiera poziomy dymek z samymi wariantami (bez powtórki √□)
  const sq = await key(page, '√□').boundingBox();
  await page.mouse.move(sq.x + sq.width / 2, sq.y + sq.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  await expect(page.locator('.calc-alt-pop .calc-alt-opt')).toHaveCount(3);
  await expect(page.locator('.calc-alt-opt[aria-label="pierwiastek kwadratowy"]')).toHaveCount(0);
  const cube = await page.locator('.calc-alt-pop .calc-alt-opt').first().boundingBox(); // ∛ rysowany jako √ z małym stopniem (bez znaku ∛)
  await page.mouse.move(cube.x + cube.width / 2, cube.y + cube.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#calcExpr')).toHaveValue('∛(□)');
  await expect(page.locator('.calc-alt-pop')).toHaveCount(0);

  // Przytrzymanie i puszczenie w miejscu (rozmyślił się): dymek od razu znika i nic nie wstawia
  await util(page, 'ac').click();
  const xBox = await key(page, 'x').boundingBox();
  await page.mouse.move(xBox.x + xBox.width / 2, xBox.y + xBox.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('.calc-alt-pop')).toHaveCount(0);
  await expect(page.locator('#calcExpr')).toHaveValue('');

  // Przesunięcie na wariant „t” w dymku i puszczenie wstawia „t” i zamyka dymek
  await page.mouse.move(xBox.x + xBox.width / 2, xBox.y + xBox.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const tBox = await page.locator('.calc-alt-opt', { hasText: /^t$/ }).boundingBox();
  await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#calcExpr')).toHaveValue('t');
  await expect(page.locator('.calc-alt-pop')).toHaveCount(0);

  // Rozmyślił się: wyjazd poza dymek i klawisz zamyka bez wstawiania
  const plus = await key(page, '+').boundingBox();
  await page.mouse.move(xBox.x + xBox.width / 2, xBox.y + xBox.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  await page.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.calc-alt-pop')).toHaveCount(0);
  await expect(page.locator('#calcExpr')).toHaveValue('t');

  // Przytrzymanie (□) → przesunięcie na () działa jak inteligentny nawias ze standardowej klawiatury
  await util(page, 'ac').click();
  const parenBox = await key(page, '(□)').boundingBox();
  const holdSmartParen = async () => {
    await page.mouse.move(parenBox.x + parenBox.width / 2, parenBox.y + parenBox.height / 2);
    await page.mouse.down();
    await expect(page.locator('.calc-alt-pop')).toBeVisible();
    const opt = await page.locator('.calc-alt-opt', { hasText: /^\(\)$/ }).boundingBox();
    await page.mouse.move(opt.x + opt.width / 2, opt.y + opt.height / 2, { steps: 4 });
    await page.mouse.up();
  };
  await key(page, '2').click();
  await key(page, '×').click();
  await holdSmartParen();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(');
  await key(page, '3').click();
  await key(page, '+').click();
  await key(page, '4').click();
  await holdSmartParen();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(3+4)');
  await expect(page.locator('#calcResult')).toHaveText('14');
});

test('abc przełącza inputmode="text", a klawisze matematyczne i strzałki trzymają inputmode="none"', async ({ page }) => {
  await open(page);
  await toggle(page).click();

  await key(page, '□/□').click();
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');
  await expect(page.locator('body')).not.toHaveClass(/\bkb-open\b/); // Android: dolny pasek nie znika
  await util(page, 'right').click();
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');

  await util(page, 'abc').click();
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'text');
  await expect(page.locator('#calcExpr')).toBeFocused();
});

test('abc wymusza świeży blur→focus przy każdym kliknięciu (pointerdown blur, focus wyłącznie w click — wymóg iOS Safari)', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await key(page, '□/□').click(); // #calcExpr już sfokusowane z inputmode="none" i sel [1,2]
  await page.evaluate(() => {
    window.__abcFocusModes = [];
    document.getElementById('calcExpr').addEventListener('focus', function () {
      window.__abcFocusModes.push(this.getAttribute('inputmode'));
    });
  });

  // 1. iOS touch: <button> nie odbiera fokusu #calcExpr przed click — click na abc musi mimo to dać świeży focus z inputmode="text" i zachować sel [1,2]
  await page.evaluate(() => {
    const b = document.querySelector('#calcGrid .calc-kb-util-btn[data-kb-util="abc"]');
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  const after1 = await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    return { modes: window.__abcFocusModes.slice(), sel: [el.selectionStart, el.selectionEnd], active: document.activeElement === el };
  });
  expect(after1).toEqual({ modes: ['text'], sel: [1, 2], active: true });

  // 2. Ponowne kliknięcie abc (np. po schowaniu klawiatury OS gestem gdy #calcExpr nadal ma fokus) znów daje świeży focus
  await page.evaluate(() => {
    const b = document.querySelector('#calcGrid .calc-kb-util-btn[data-kb-util="abc"]');
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  expect(await page.evaluate(() => window.__abcFocusModes)).toEqual(['text', 'text']);

  // 3. Pełna sekwencja iOS Safari: pointerdown (blur + inputmode=text) → touchend (NIE wywołuje focus, nie blokuje click) → click (świeży focus otwiera klawiaturę OS)
  await key(page, '7').click(); // wraca inputmode="none"
  await page.evaluate(() => { window.__abcFocusModes = []; });
  const r = await util(page, 'abc').boundingBox();
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const seq = await page.evaluate(([x, y]) => {
    const b = document.querySelector('#calcGrid .calc-kb-util-btn[data-kb-util="abc"]');
    const el = document.getElementById('calcExpr');
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y }));
    const afterDown = { active: document.activeElement === el, im: el.getAttribute('inputmode'), modes: window.__abcFocusModes.slice() };
    const t = new Touch({ identifier: 7, target: b, clientX: x, clientY: y });
    b.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [t], touches: [] }));
    const afterTouchEnd = { active: document.activeElement === el, modes: window.__abcFocusModes.slice() };
    b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    const afterClick = { active: document.activeElement === el, im: el.getAttribute('inputmode'), modes: window.__abcFocusModes.slice() };
    return { afterDown, afterTouchEnd, afterClick };
  }, [cx, cy]);
  expect(seq).toEqual({
    afterDown: { active: false, im: 'text', modes: [] },
    afterTouchEnd: { active: false, modes: [] },
    afterClick: { active: true, im: 'text', modes: ['text'] },
  });
});

test('Liczby → Wzory i przytrzymanie = w Liczby nie gubi pozycji kursora (brak przestarzałego _kbSel)', async ({ page }) => {
  await open(page);
  const pad7 = page.locator('#calcGrid .calc-btn[data-action="7"]');
  await pad7.click();
  await expect(page.locator('#calcExpr')).toHaveValue('7');
  // Przytrzymanie i przesunięcie na = w trybie Liczby wstawia = NA KOŃCU („7=”, nie „=7”)
  const eqBtn = page.locator('#calcGrid .calc-btn[data-action="="]');
  const b = await eqBtn.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  const opt = await page.locator('.calc-alt-opt', { hasText: /^x=$/ }).boundingBox();
  await page.mouse.move(opt.x + opt.width / 2, opt.y + opt.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#calcExpr')).toHaveValue('7=');

  // Liczby → Wzory: wstawienie √□ dokleja na końcu, nie na pozycji 0
  await page.locator('#calcGrid .calc-btn[data-action="AC"]').click();
  await page.locator('#calcGrid .calc-btn[data-action="1"]').click();
  await page.locator('#calcGrid .calc-btn[data-action="+"]').click();
  await toggle(page).click();
  await key(page, '√□').click();
  await expect(page.locator('#calcExpr')).toHaveValue('1+sqrt(□)');
});

test('łagodna podpowiedź przy niepełnym zapisie z □ (także przy standardLiveHint: false)', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('matm0_state') || '{}');
    raw.settings = Object.assign({}, raw.settings, { standardLiveHint: false });
    localStorage.setItem('matm0_state', JSON.stringify(raw));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS);
  await toggle(page).click();

  await key(page, '□/□').click();
  await expect(page.locator('#calcResult')).toHaveText('—');
  // [EN] niski ekran: pod rysunkiem pustego ułamka brak miejsca → podpowiedź schowana (spec A1: pomocnicze znikają pierwsze)
  await expect(page.locator('.calc-incomplete-hint')).toHaveCount(1);
  await expect(page.locator('.calc-incomplete-hint')).toContainText(/licznik/i);
  await expect(page.locator('#calcEmptySuggest')).toBeHidden();

  await key(page, '8').click();
  await expect(page.locator('.calc-incomplete-hint')).toContainText(/mianownik/i);
  await util(page, 'right').click();
  await key(page, '2').click();
  await expect(page.locator('#calcResult')).toHaveText('4');
  await expect(page.locator('.calc-incomplete-hint')).toHaveCount(0);
});

test('„=”: stuknięcie liczy, przytrzymanie i przesunięcie wstawia znak =, przytrzymanie i puszczenie otwiera Kroki', async ({ page }) => {
  await open(page);
  const eqBtn = page.locator('#calcGrid .calc-btn[data-action="="]');
  await eqBtn.click({ trial: true });
  await page.locator('#calcExpr').fill('x');
  const holdSlideEq = async (btn) => {
    await btn.click({ trial: true });
    const b = await btn.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await expect(page.locator('.calc-alt-pop')).toBeVisible();
    const opt = await page.locator('.calc-alt-opt', { hasText: /^x=$/ }).boundingBox();
    await page.mouse.move(opt.x + opt.width / 2, opt.y + opt.height / 2, { steps: 4 });
    await page.mouse.up();
  };
  await holdSlideEq(eqBtn);
  await expect(page.locator('#calcExpr')).toHaveValue('x=');
  await page.locator('#calcExpr').fill('x+1=3');
  await eqBtn.click();
  await expect(page.locator('#calcResult')).toContainText('2');

  // Przytrzymanie i puszczenie w miejscu na „=” otwiera Kroki
  await page.locator('#calcExpr').fill('x+1=3');
  const eqB = await eqBtn.boundingBox();
  await page.mouse.move(eqB.x + eqB.width / 2, eqB.y + eqB.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-alt-pop')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('#stepsView')).toBeVisible();
  await page.keyboard.press('Escape');

  // Tryb Wzory: ten sam klawisz =
  await toggle(page).click();
  await util(page, 'ac').click();
  await key(page, 'x').click();
  await holdSlideEq(page.locator('#calcGrid .calc-btn--equals').first());
  await expect(page.locator('#calcExpr')).toHaveValue('x=');
});

test('audyt #63: przytrzymanie i puszczenie „=” otwiera Kroki na KAŻDEJ karcie Wzory, pole zostaje', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  for (const t of ['basic', 'fn', 'calc']) { // karta trig nie ma „=” (funkcja wraca na basic)
    await tab(page, t).click();
    await page.locator('#calcExpr').fill('lim x→0 sin(x)/x');
    const eq = page.locator('#calcGrid .calc-kb-keys .calc-btn--equals:visible').first();
    const b = await eq.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    // pauza celowa: przytrzymanie dłuższe niż próg przytrzymania — czas jest przedmiotem testu
    await page.waitForTimeout(650);
    await page.mouse.up();
    await expect(page.locator('#stepsView'), 'karta ' + t).toBeVisible();
    await expect(page.locator('#calcExpr')).toHaveValue('lim x→0 sin(x)/x');
    await page.keyboard.press('Escape');
    await expect(page.locator('#stepsView')).toBeHidden();
    // krótkie stuknięcie dalej liczy jak zwykle
    await page.locator('#calcExpr').fill('2+3');
    await eq.click();
    await expect(page.locator('#calcExpr')).toHaveValue('5');
  }
});

test('audyt #70: „=” przy równaniu z jednym rozwiązaniem daje w polu samą wartość — dla każdej litery tak samo', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  const eq = page.locator('#calcGrid .calc-kb-keys .calc-btn--equals:visible').first();
  for (const v of ['n', 'y', 'x', 'z', 't', 'k', 'a', 'b']) {
    await page.locator('#calcExpr').fill(v + '+1=3');
    await eq.click();
    await expect(page.locator('#calcExpr'), v).toHaveValue('2');
  }
  await page.locator('#calcExpr').fill('2y=5');
  await eq.click();
  await expect(page.locator('#calcExpr')).toHaveValue('5/2');
});

test('tryb „Zdanie” chowa przełącznik, a klawiatura fizyczna obsługuje chipy, szablony □ i klawisze cyfr', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  // Enter na klawiszu cyfry 7 przy zaznaczonym □ podmienia □ (nie dopisuje na końcu)
  await key(page, '□/□').click();
  await key(page, '7').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#calcExpr')).toHaveValue('(7)/(□)');

  await util(page, 'ac').click();
  await tab(page, 'basic').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'fn')).toHaveAttribute('aria-selected', 'true');
  await key(page, 'ln').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#calcExpr')).toHaveValue('ln(□)');

  // Tryb Zdanie ukrywa przełącznik
  await page.evaluate(() => document.querySelector('.calc-layout-toggle').click());
  await expect(page.locator('.calc-keys-toggle:visible')).toHaveCount(0);
});

test('aparat poza polem tekstowym (≥44×44, na pasku komputera 40×40) i szerszy przycisk kasowania ⌫', async ({ page }) => {
  await open(page);
  // Aparat nie leży już wewnątrz .calc-expr-wrap i dokładnie 1 przycisk jest widoczny
  await expect(page.locator('.calc-expr-wrap .calc-scan-btn')).toHaveCount(0);
  const cam = page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' });
  await expect(cam).toHaveCount(1);
  const camBox = await cam.boundingBox();
  // komputer z myszą: trzy przyciski paska mają po 40 px (decyzja Mateusza, przegląd „ludzkie oko”); palec dalej 44 px
  const min = await page.evaluate(() => innerWidth >= 1024 && !matchMedia('(pointer: coarse)').matches) ? 40 : 44;
  expect(camBox.width).toBeGreaterThanOrEqual(min);
  expect(camBox.height).toBeGreaterThanOrEqual(min);

  // W trybie Wzory przycisk ⌫ jest wyraźnie szerszy niż strzałki ←/→
  await toggle(page).click();
  const bkspBox = await util(page, 'bksp').boundingBox();
  const leftBox = await util(page, 'left').boundingBox();
  expect(bkspBox.width).toBeGreaterThan(leftBox.width * 1.4);
});

test('responsywność: brak poziomego przewijania na 320, 375, 768 i 1280 px', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  for (const [w, h] of [[320, 568], [375, 667], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await settle(page);
    for (const id of ['basic', 'fn', 'trig', 'calc']) {
      await tab(page, id).click();
      const info = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('#calcGrid .calc-kb-keys .calc-btn'));
        const minW = Math.min(...btns.map((b) => b.getBoundingClientRect().width));
        const minH = Math.min(...btns.map((b) => b.getBoundingClientRect().height));
        return { overflow: document.documentElement.scrollWidth > window.innerWidth, minW: Math.round(minW), minH: Math.round(minH) };
      });
      expect(info.overflow, `overflow at ${w}x${h} tab=${id}`).toBe(false);
      expect(info.minW, `minW at ${w}x${h} tab=${id}`).toBeGreaterThanOrEqual(44);
      if (w >= 375) expect(info.minH, `minH at ${w}x${h} tab=${id}`).toBeGreaterThanOrEqual(44);
      if (id === 'basic' && w >= 375) {
        const wPair = await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('#calcGrid .calc-kb-keys .calc-btn'));
          return { fnW: btns[0].getBoundingClientRect().width, numW: btns[2].getBoundingClientRect().width };
        });
        expect(wPair.numW, `numpad wider than fn cols at ${w}x${h}`).toBeGreaterThan(wPair.fnW + 2);
      }
    }
  }
});

// v1.06.69 (nagranie IMG_1324): jedna ścieżka ⌫ — klawiatura systemowa/fizyczna i klawisz ⌫ „Liczby” idą przez smartBackspace
async function setField(page, v, s, e) {
  await page.evaluate(([v, s, e]) => {
    const el = document.getElementById('calcExpr');
    el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.setSelectionRange(s, e);
  }, [v, s, e]);
}
test('⌫ z klawiatury w polu na □ przed treścią usuwa samo □', async ({ page }) => {
  await open(page);
  await setField(page, 'lim n→∞ □(n+2)', 8, 9);
  await page.keyboard.press('Backspace');
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (n+2)');
});
test('⌫ z klawiatury na całkiem pustym (□)/(□) usuwa cały szablon', async ({ page }) => {
  await open(page);
  await setField(page, '2+(□)/(□)', 3, 4);
  await page.keyboard.press('Backspace');
  await expect(page.locator('#calcExpr')).toHaveValue('2+');
});
test('klawisz ⌫ „Liczby” na pustym (□)/(□) usuwa cały szablon', async ({ page }) => {
  await open(page);
  await setField(page, '2+(□)/(□)', 3, 4);
  await page.locator('#calcGrid [data-action="⌫"]').click();
  await expect(page.locator('#calcExpr')).toHaveValue('2+');
});
test('⌫ paska „Wzory” na □ przed treścią usuwa samo □ (ścieżka z nagrania)', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await setField(page, 'lim n→∞ □(n+2)', 8, 9);
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (n+2)');
});
test('nierówność >, indeks dolny □_□ i ciąg aₙ= na klawiaturze Wzory', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  // Nierówność 2x-4>0 → x ∈ (2, +∞)
  await key(page, '2').click();
  await key(page, 'x').click();
  await key(page, '−').click();
  await key(page, '4').click();
  await key(page, '>').click();
  await key(page, '0').click();
  await expect(page.locator('#calcResult')).toHaveText('x ∈ (2, +∞)');

  // Indeks dolny □_□ na karcie fn po literze → a_□
  await util(page, 'ac').click();
  await setField(page, 'a', 1, 1);
  await tab(page, 'fn').click();
  await key(page, '□□').click(); // [EN] drugie pole rysowane osobno (.fk-sub), napis to „□□”
  await expect(page.locator('#calcExpr')).toHaveValue('a_□');

  // Wzór ciągu aₙ= na karcie calc → zmienna przełącza się na n, wynik a₁..a₅
  await util(page, 'ac').click();
  await tab(page, 'calc').click();
  await key(page, 'an=').click(); // [EN] indeks rysowany osobno (.fk-sub) — napis to „an=”
  await expect(page.locator('#calcExpr')).toHaveValue('a_n=□');
  await tab(page, 'basic').click();
  await expect(key(page, 'n')).toBeVisible();
  await key(page, '2').click();
  await key(page, 'n').click();
  await key(page, '+').click();
  await key(page, '1').click();
  await expect(page.locator('#calcResult')).toHaveText('a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11');
});
test('kombinatoryka C(n;k) i suma sigma Σ na klawiaturze Wzory', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  // C(5; 2) = 10 z karty fn
  await tab(page, 'fn').click();
  await key(page, 'C(n;k)').click();
  await expect(page.locator('#calcExpr')).toHaveValue('C(□; □)');
  await tab(page, 'basic').click();
  await key(page, '5').click();
  await util(page, 'right').click();
  await key(page, '2').click();
  await expect(page.locator('#calcResult')).toHaveText('10');

  // Σ(k=1..5) k^2 = 55 z karty calc (zmienna automatycznie k)
  await util(page, 'ac').click();
  await tab(page, 'calc').click();
  await key(page, '^□Σ_k=□').click(); // [EN] Σ z granicami rysunkiem — napis to granice + znak
  await expect(page.locator('#calcExpr')).toHaveValue('Σ(k=□..□) □');
  await tab(page, 'basic').click();
  await expect(key(page, 'k')).toBeVisible();
  await key(page, '1').click();
  await util(page, 'right').click();
  await key(page, '5').click();
  await util(page, 'right').click();
  await key(page, 'k').click();
  await page.keyboard.type('^2');
  await expect(page.locator('#calcResult')).toHaveText('55');
});

// [EN] Zrzuty 2026-12-12 21:14 i 22:12: poprawny układ dawał „Nie rozumiem tego zapisu”. Jedna rozdzielnia układów (równania i nierówności),
//      a poprawny zapis, którego solver jeszcze nie umie, mówi to wprost — nie sugeruje błędu w zapisie.
test('układy w polu: równania z nierównością liczą się, nieznany układ to „Zapis jest dobry…”', async ({ page }) => {
  await open(page);
  for (const [q, want] of [['5−x=4; 5+x=6', 'x = 1'], ['x^2+2=6; x+2=0', 'x = −2'], ['2x+1>3; x-4<0', '(1, 4)'], ['x^2=4; x>0', 'x = 2']]) {
    await page.locator('#calcExpr').fill(q);
    await expect(page.locator('#calcResult'), q).toContainText(want);
  }
  if (test.info().project.name !== 'mobile') return; // [EN] podpowiedź „brak wyniku” jest chipem w polu tylko w układzie telefonu (tam był zrzut)
  await page.locator('#calcExpr').fill('x^2+y^2=25; x^2-y^2=7');
  await expect(page.locator('.card .calc-hint-chip.is-unknown')).toContainText('Zapis jest dobry, ale tego jeszcze nie rozwiążę');
  for (const bad of ['x=+*', 'abc+']) { // [EN] śmieci i nieznane słowa nie dostają „Zapis jest dobry”
    await page.locator('#calcExpr').fill(bad);
    // pauza celowa: asercja negatywna: „Zapis jest dobry” nie może się pojawić po debounce
    await page.waitForTimeout(600);
    await expect(page.locator('.card .calc-hint-chip', { hasText: 'Zapis jest dobry' })).toHaveCount(0);
  }
});

// [EN] Nagranie 2026-12-12 20:25: ⌫ w wierszu klamry (25−x=5 → 25−x=) zrzucał całą klamrę do tekstu z „Nie rozumiem”.
//      Urwany albo pusty wiersz zostaje rysunkiem z duchem, a podpowiedź mówi, co dokończyć.
test('⌫ w wierszu klamry: urwany wiersz zostaje rysunkiem z duchem', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await page.locator('#calcExpr').fill('25−x=5');
  await util(page, 'row').click();
  await page.evaluate(() => { const e = document.getElementById('calcExpr'); e.setSelectionRange(6, 6); e.dispatchEvent(new Event('select')); });
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('25−x=; □');
  const disp = page.locator('.card .calc-display').first();
  await expect(disp).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .calc-brace')).toHaveCount(1);
  await expect(page.locator('#calcFormula .calc-slot--ghost')).toHaveCount(1);
  for (const v of ['25−x=;', '25−x=5;']) {
    await page.locator('#calcExpr').fill(v);
    await expect(disp).toHaveClass(/is-drawn/);
    await expect(page.locator('#calcFormula .calc-brace')).toHaveCount(1);
  }
});

// [EN] Etap klamry (v1.08.83): ↵ w pasku dodaje wiersz „; □” — rysunek stawia klamrę, nowy wiersz pod spodem, ⌫ na pustym wierszu go cofa
test('↵ nowy wiersz: klamra układu, wpis w drugim wierszu, ⌫ cofa pusty wiersz', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await page.locator('#calcExpr').fill('x+y=3');
  await util(page, 'row').click();
  await expect(page.locator('#calcExpr')).toHaveValue('x+y=3; □');
  const pos = await page.evaluate(() => {
    const f = document.getElementById('calcFormula'), s = f.querySelector('.calc-slot');
    return s ? { slot: s.getBoundingClientRect().top, top: f.getBoundingClientRect().top } : null;
  });
  expect(pos && pos.slot - pos.top).toBeGreaterThan(12); // pusty wiersz pod pierwszym, nie w tej samej linii
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('x+y=3');
  await util(page, 'row').click();
  await page.keyboard.type('x-y=1');
  await expect(page.locator('#calcExpr')).toHaveValue('x+y=3; x-y=1');
  await expect(page.locator('#calcResult')).toContainText('x = 2');
  // [EN] dwa wiersze z wynikiem pod spodem: wynik ustępuje (fx-rows), klamra nie spada do 0,36× jak przed v1.08.83
  await expect.poll(() => page.evaluate(() => document.getElementById('calcFormula').firstElementChild._fxScale)).toBeGreaterThan(0.54);
  // [EN] Photomath (emulator 2026-12-12): ← z początku wiersza = koniec wiersza wyżej, ⌫ tam nie skleja wierszy
  await page.evaluate(() => { const e = document.getElementById('calcExpr'); e.setSelectionRange(7, 7); e.dispatchEvent(new Event('select')); });
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('x+y=3; x-y=1');
  await util(page, 'bksp').click(); // kursor już na końcu wiersza wyżej: kasuje „3”
  await expect(page.locator('#calcExpr')).toHaveValue('x+y=; x-y=1');
  const brace = await page.evaluate(() => { const d = document.querySelector('#calcFormula .calc-brace [class*="ML__delim"]'); return d ? getComputedStyle(d).opacity : null; });
  expect(brace).toBe('0.75'); // klamra szara i lżejsza
});

// ===== K1 + K2: auto-powrót, przewijana karta trig, paleta abc, ⌫ w mianowniku, sgn i pochodna n-tego rzędu =====
test('auto-powrót na basic po log_□ i d/dx □, ale nie na trig (sin, °, rad) ani po dx i ∞', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  const sel = (id) => expect(tab(page, id)).toHaveAttribute('aria-selected', 'true');

  await tab(page, 'trig').click();
  await key(page, 'sin').click();
  await sel('trig');
  await key(page, '°').click();
  await sel('trig');
  await key(page, 'rad').click();
  await sel('trig');

  await tab(page, 'fn').click();
  await key(page, 'log□').click(); // etykieta log_□ jest rysowana z indeksem
  await sel('basic');
  await tab(page, 'calc').click();
  await key(page, 'd/dx □').click();
  await sel('basic');

  await tab(page, 'calc').click();
  await key(page, 'dx').click();
  await sel('calc');
  await key(page, '∞').click();
  await sel('calc');
});

test('audyt #93: sin(30° + 15°) bez auto-powrotu z karty trig i kursor po ° zostaje w nawiasie', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await tab(page, 'trig').click();
  await key(page, 'sin').click();
  await expect(tab(page, 'trig')).toHaveAttribute('aria-selected', 'true');

  // Wpisz 30 i kliknij ° na karcie trig — kursor zostaje w nawiasie przed „)”
  await page.locator('#calcExpr').press('3');
  await page.locator('#calcExpr').press('0');
  await key(page, '°').click();
  await expect(tab(page, 'trig')).toHaveAttribute('aria-selected', 'true');
  const afterDeg = await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    return { value: el.value, start: el.selectionStart, end: el.selectionEnd };
  });
  expect(afterDeg.value).toBe('sin(30°)');
  expect(afterDeg.start).toBe('sin(30°'.length);
  expect(afterDeg.end).toBe('sin(30°'.length);

  // Kontynuuj wpis wewnątrz nawiasu: „ + 15” i ponownie „°”
  await page.locator('#calcExpr').press('Space');
  await page.locator('#calcExpr').press('+');
  await page.locator('#calcExpr').press('Space');
  await page.locator('#calcExpr').press('1');
  await page.locator('#calcExpr').press('5');
  await key(page, '°').click();
  await expect(page.locator('#calcExpr')).toHaveValue('sin(30° + 15°)');
  await expect(page.locator('#calcResult')).toContainText(/√2\/2|0[.,]7071/);
});

test('karta trig 390x844: przewijanie w bok odsłania sec/cosec i arsinh..arcsch, bez przewijania strony i bez wstawienia klawisza', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await toggle(page).click();
  await tab(page, 'trig').click();
  const scroller = page.locator('#calcGrid .calc-kb-page--scroll');
  await expect(scroller).toBeVisible();
  const inView = (label) => page.evaluate((l) => {
    const sc = document.querySelector('#calcGrid .calc-kb-page--scroll');
    const b = [...sc.querySelectorAll('.calc-btn')].find((x) => (x.querySelector('.calc-btn-label') || {}).textContent === l);
    if (!b) return null;
    const r = b.getBoundingClientRect(), s = sc.getBoundingClientRect();
    return r.left >= s.left - 1 && r.right <= s.right + 1;
  }, label);
  expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await inView('arcsch')).toBe(false); // poza ekranem, dopóki nie przewiniemy
  await scroller.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await expect.poll(() => inView('arcsch')).toBe(true);
  await scroller.evaluate((el) => { el.scrollLeft = 0; });
  await expect.poll(() => inView('sin')).toBe(true);
  // sec i cosec są w kolumnach dostępnych przez przewinięcie
  for (const l of ['sec', 'cosec', 'arsinh']) {
    await scroller.evaluate((el) => { el.scrollLeft = 0; });
    const btn = key(page, l);
    await btn.scrollIntoViewIfNeeded();
    await expect(btn).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // poziome przeciągnięcie po klawiszu nie wpisuje znaku
  await scroller.evaluate((el) => { el.scrollLeft = 0; });
  const b = await key(page, 'sin').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('#calcExpr')).toHaveValue('');
  await expect(tab(page, 'trig')).toHaveAttribute('aria-selected', 'true');
});

test('abc: przytrzymanie otwiera paletę a–z (m wstawia m i zamyka), krótkie kliknięcie daje inputmode=text i fokus', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  const u = await util(page, 'abc').boundingBox();
  await page.mouse.move(u.x + u.width / 2, u.y + u.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-abc-pop')).toBeVisible();
  await page.mouse.up();
  await page.locator('.calc-abc-opt', { hasText: /^m$/ }).click();
  await expect(page.locator('#calcExpr')).toHaveValue('m');
  await expect(page.locator('.calc-abc-pop')).toHaveCount(0);

  await util(page, 'abc').click();
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'text');
  await expect(page.locator('#calcExpr')).toBeFocused();
});

test('⌫ w pustym mianowniku (1)/(□) cofa kursor do licznika bez rozbicia ułamka', async ({ page }) => {
  await open(page);
  await toggle(page).click();
  await key(page, '□/□').click();
  await key(page, '1').click();
  await util(page, 'right').click();
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('(1)/(□)');
  expect(await page.locator('#calcExpr').evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([2, 2]);
  await key(page, '2').click(); // pisze w liczniku
  await expect(page.locator('#calcExpr')).toHaveValue('(12)/(□)');
});

test('wpis sgn(-5) daje −1, a d^3/dx^3 x^4 daje f‴(x) = 24x', async ({ page }) => {
  await open(page);
  await page.locator('#calcExpr').fill('sgn(-5)');
  await expect(page.locator('#calcResult')).toHaveText(/^[−-]1$/);
  await page.locator('#calcExpr').fill('d^3/dx^3 x^4');
  await expect(page.locator('#calcResult')).toContainText('24x');
});

// [EN] etap kotwic (nagranie 2026-12-15): stuknięcie w nagłówek granicy („lim”, „x→”) przełączało pole na surowy tekst,
//      bo rysunek nie miał zakresów, których szukały przystanki kursora. Teraz każdy kawałek rysunku jest „przyklejony”.
test('stuknięcie w nagłówek granicy (lim, x→, punkt) zostawia rysunek i stawia kursor w sensownym miejscu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await toggle(page).click();
  const disp = page.locator('.calc-display');
  const expr = page.locator('#calcExpr');
  const sel = () => expr.evaluate((el) => [el.selectionStart, el.selectionEnd]);
  const tapInk = async (fx, fy) => {
    const r = await page.locator('#calcFormula .calc-formula-ink').boundingBox();
    await page.mouse.click(r.x + r.width * fx, r.y + r.height * fy);
    await settle(page);
  };
  await tab(page, 'calc').click();
  await key(page, 'lim_{x→□⁺}').click();
  await expect(expr).toHaveValue('lim x→□+ □');
  await expect(disp).toHaveClass(/is-drawn/);
  await tapInk(0.05, 0.3); // „lim”
  await expect(disp).toHaveClass(/is-drawn/);
  expect(await sel()).toEqual([0, 0]);
  await tapInk(0.03, 0.85); // „x→”
  await expect(disp).toHaveClass(/is-drawn/);
  await tapInk(0.35, 0.85); // okienko punktu
  await expect(disp).toHaveClass(/is-drawn/);
  expect(await sel()).toEqual([6, 7]);
  // zwykła granica, w której zmienna ciała powtarza się w nagłówku („lim n→∞ n”) — też bez przeskoku na tekst
  await expr.fill('lim n→∞ n');
  await expect(disp).toHaveClass(/is-drawn/);
  await tapInk(0.05, 0.3);
  await expect(disp).toHaveClass(/is-drawn/);
  expect(await sel()).toEqual([0, 0]);
});
