// Niepewny odczyt ze skanera: działanie od razu w polu i znaczek „?” przy wyniku (v1.09.85). Model podstawiony, liczy się droga odczyt → pole.
const { test, expect } = require('playwright/test');
const png = require('fs').readFileSync(require('path').join(__dirname, '../fixtures/formulas/frac.png'));

test.use({ serviceWorkers: 'block' });
const badge = (page) => page.locator('#calcDoubt'), field = (page) => page.locator('#calcExpr'), pop = (page) => page.getByRole('dialog', { name: 'Niepewny odczyt' });
const press = (page, a) => page.locator(`#calcGrid [data-action="${a}"]`).click();

async function start(page, w, h) {
  if (w) await page.setViewportSize({ width: w, height: h });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_OCR && !!window.loadScanner && !document.querySelector('#appSplash:not([hidden])')?.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
}
/** Odczyt z podstawionym wynikiem modelu; okno zostaje otwarte tylko tam, gdzie zapis trzeba poprawić. */
async function scan(page, res) {
  await page.evaluate((r) => { window.MATM0_OCR.read = async () => ({ latex: 'x', ms: 1, ...r }); }, res);
  await page.locator('.calc-scan-btn:visible').click();
  await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.scanner-frame')).toBeVisible();
  await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
}
const WEAK = { expr: '125+37', uncertain: true, check: 'weak' };
async function doubtful(page, res = WEAK) {
  await scan(page, res);
  await expect(page.locator('dialog.scanner-dialog')).toBeHidden();
  await expect(field(page)).toHaveValue(res.expr);
  await expect(badge(page)).toBeVisible();
}

test('niepewny odczyt wchodzi od razu; dymek podaje powód; „Jest dobrze” gasi znaczek także po „Cofnij”', async ({ page }) => {
  await start(page);
  await doubtful(page);
  await expect(page.locator('#calcDoubtSr')).toHaveText('Niepewny odczyt. Obraz słaby — sprawdź odczyt.');
  await badge(page).click();
  await expect(pop(page)).toContainText('Obraz słaby — sprawdź odczyt.');
  expect((await pop(page).boundingBox()).y).toBeGreaterThan((await badge(page).boundingBox()).y + 20); // nie zasłania działania ani wyniku
  await badge(page).click(); // drugie stuknięcie zamyka
  await expect(pop(page)).toHaveCount(0);
  await badge(page).click();
  await page.keyboard.press('Escape');
  await expect(pop(page)).toHaveCount(0);
  await expect(field(page)).toHaveValue('125+37'); // Esc zamknął tylko dymek
  await press(page, '=');
  await expect(field(page)).toHaveValue('162');
  await expect(badge(page)).toBeVisible();
  await badge(page).click();
  await pop(page).getByRole('button', { name: 'Jest dobrze' }).click();
  await expect(badge(page)).toBeHidden();
  await expect(page.locator('#calcDoubtSr')).toHaveText('');
  await page.keyboard.press('Control+z');
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeHidden(); // potwierdzone działanie nie pyta drugi raz
});

test('pewny odczyt i zwykłe pisanie: bez znaczka', async ({ page }) => {
  await start(page);
  await press(page, '7');
  await expect(badge(page)).toBeHidden();
  await scan(page, { expr: '2+2' });
  await expect(page.locator('dialog.scanner-dialog')).toBeHidden();
  await expect(field(page)).toHaveValue('2+2');
  await expect(badge(page)).toBeHidden();
});

test('znaczek znika przy zmianie, AC, historii i nowym skanie; „Cofnij” oddaje go razem z działaniem', async ({ page }) => {
  await start(page, 390, 844);
  await field(page).fill('8+1');
  await press(page, '=');
  await expect(field(page)).toHaveValue('9');
  await field(page).blur();
  await doubtful(page);

  await press(page, '5'); // zmiana z klawisza
  await expect(field(page)).toHaveValue('125+375');
  await expect(badge(page)).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(badge(page)).toBeVisible();

  await field(page).fill('125+38'); // zmiana z klawiatury systemu
  await expect(badge(page)).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeVisible();

  await press(page, 'AC');
  await expect(badge(page)).toBeHidden();
  await page.keyboard.press('Control+z');
  await expect(badge(page)).toBeVisible();

  await page.locator('#openHistory').click();
  await page.locator('.history-item', { hasText: '8+1' }).first().click();
  await expect(field(page)).not.toHaveValue('125+37');
  await expect(badge(page)).toBeHidden();
  await page.keyboard.press('Escape');

  await doubtful(page);
  await scan(page, { expr: '125+37' }); // ten sam wzór, tym razem pewnie
  await expect(page.locator('dialog.scanner-dialog')).toBeHidden();
  await expect(badge(page)).toBeHidden();
});

test('po „=” i cyfrze zaczyna się nowe działanie bez znaczka; ten sam tekst wpisany ręcznie też go nie ma', async ({ page }) => {
  await start(page);
  await doubtful(page);
  await press(page, '=');
  await expect(field(page)).toHaveValue('162');
  for (const k of ['1', '6', '2']) await press(page, k);
  await expect(field(page)).toHaveValue('162');
  await expect(badge(page)).toBeHidden();
});

// Znaczek trwa, dopóki w polu stoją nieruszone niepewne cyfry (odczyt albo jego wynik po „=”). Trzy drogi zapisu pola: klawisze, Wzory, klawiatura systemowa.
const KEY = { '+': 'plus', '=': 'wynik', '⌫': 'Usuń znak' }, SYS = { '=': 'Enter', '⌫': 'Backspace' };
const WAYS = {
  Liczby: { open: async () => {}, key: press },
  Wzory: { open: (page) => page.locator('.calc-keys-toggle:visible').first().click(), key: (page, k) => page.locator(`#calcGrid button[aria-label^="${KEY[k] || k}"]:visible`).first().click() },
  'klawiatura systemowa': { open: (page) => field(page).focus(), key: (page, k) => page.keyboard.press(SYS[k] || k) },
};
for (const [way, { open, key }] of Object.entries(WAYS)) test(`${way}: dopisane działanie zostawia znaczek, dopisana cyfra gasi, a powrót oddaje`, async ({ page }) => {
  await start(page, 390, 844);
  const step = async (keys, value, on) => {
    for (const k of keys) await key(page, k);
    await expect(field(page)).toHaveValue(value);
    await expect(badge(page), `${value}: znaczek`).toBeVisible({ visible: on });
  };
  await doubtful(page);
  await open(page);
  await step(['5'], '125+375', false);
  await step(['⌫'], '125+37', true);
  await step(['⌫'], '125+3', false);
  await step(['7'], '125+37', true);
  await step(['+', '5'], '125+37+5', true);
  await step(['⌫', '⌫', '='], '162', true);
  await step(['+'], '162+', true);
  await step(['5'], '162+5', true);
  await step(['='], '167', true);
  await page.locator('#calcPrev').click(); // szara linijka „162+5 =”
  await step([], '162+5', true);
  await page.keyboard.press('Control+z');
  await step([], '167', true);
});

test('dopisek przed odczytem, zmiana w środku i powrót, Cofnij i Ponów po drodze', async ({ page }) => {
  await start(page, 390, 844);
  await doubtful(page);
  const at = async (pos, text, value, on) => {
    await field(page).evaluate((e, p) => { e.focus(); e.setSelectionRange(p, p); }, pos);
    if (text) await page.keyboard.type(text); else await page.keyboard.press('Backspace');
    await expect(field(page)).toHaveValue(value);
    await expect(badge(page), `${value}: znaczek`).toBeVisible({ visible: on });
  };
  await at(0, '5', '5125+37', false); // cyfra tuż przed to już inna liczba
  await at(1, '+', '5+125+37', true);
  await at(3, '', '5+25+37', false);
  await at(2, '1', '5+125+37', true);
  await at(4, '9', '5+1295+37', false);
  await at(5, '', '5+125+37', true);
  await at(5, '*2', '5+125*2+37', true); // dopisek w środku nie rusza odczytanych cyfr
  await at(7, '', '5+125*+37', true);
  await at(6, '', '5+125+37', true);
  const seen = [];
  const note = async () => seen.push([await field(page).inputValue(), await badge(page).isVisible()]);
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Control+z'); await note(); }
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Control+Shift+z'); await note(); }
  expect(new Set(seen.map(([v]) => v)).size).toBeGreaterThan(3);
  for (const [v, on] of seen) expect([v, on]).toEqual([v, /(^|\D)125\D(.*\D)?37$/.test(v)]);
  await page.reload(); // sesja pamięta, które cyfry są niepewne
  await expect(field(page)).toHaveValue('5+125+37');
  await expect(badge(page)).toBeVisible();
  await at(4, '', '5+15+37', false);
  await page.reload(); // zmieniony odczyt też czeka na powrót
  await expect(field(page)).toHaveValue('5+15+37');
  await expect(badge(page)).toBeHidden();
  await at(3, '2', '5+125+37', true);
});

test('ułamek z Wzorów w środku odczytu i przy ujemnym wyniku zostawia znaczek', async ({ page }) => {
  await start(page, 390, 844);
  const { open, key } = WAYS.Wzory;
  await doubtful(page);
  await open(page);
  for (const [first, k, frac, result] of [[[], '5', '125+(37)/(5)', '662/5'], [['12−17', '='], '2', '-(5)/(2)', null]]) {
    if (first.length) { await doubtful(page, { ...WEAK, expr: first[0] }); await key(page, first[1]); }
    await key(page, 'ułamek');
    await key(page, k);
    await expect(field(page)).toHaveValue(frac);
    await expect(badge(page), frac).toBeVisible();
    await key(page, '=');
    if (result) await expect(field(page)).toHaveValue(result); else await expect(field(page)).not.toHaveValue(frac);
    await expect(badge(page), frac + ' =').toBeVisible();
  }
});

test('po AC ten sam tekst wpisany od nowa jest bez znaczka, a Cofnij do odczytu go oddaje', async ({ page }) => {
  await start(page, 390, 844);
  await doubtful(page);
  await press(page, 'AC');
  for (const k of ['1', '2', '5', '+', '3', '7']) await press(page, k);
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeHidden();
  for (let i = 0; i < 7; i++) await page.keyboard.press('Control+z');
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeVisible();
});

test('„()” przed istniejącym nawiasem przesuwa tylko kursor, więc znaczek zostaje', async ({ page }) => {
  await start(page, 390, 844);
  await doubtful(page, { ...WEAK, expr: '(2+3)' });
  await field(page).evaluate((e) => { e.focus(); e.setSelectionRange(4, 4); });
  await press(page, '()');
  await expect(field(page)).toHaveValue('(2+3)');
  expect(await field(page).evaluate((e) => e.selectionStart)).toBe(5);
  await expect(badge(page)).toBeVisible();
});

// Prawdziwy tłumacz: zapis modelu → pole. Zgubiony znak („?”) czeka na stuknięcie, wątpliwa etykieta wchodzi od razu; oba ze zrozumiałym powodem.
for (const [latex, expr, why] of [['4 + 7 \\ 2', '4+7?2', 'Odczytałem z niepewnym miejscem (?).'], ['3 , \\ 5 + 2', null, 'Zapis wygląda nietypowo — sprawdź.']]) test(`zapis modelu ${latex}: w polu ze znaczkiem i powodem`, async ({ page }) => {
  await start(page, 390, 844);
  const res = await page.evaluate((l) => window.MATM0_LATEX.latexToExpr(l), latex);
  expect(res.uncertain).toBe(true);
  if (expr) expect(res.expr).toBe(expr);
  await scan(page, res);
  if (expr) await page.getByRole('button', { name: 'Wstaw i popraw' }).click();
  await expect(page.locator('dialog.scanner-dialog')).toBeHidden();
  await expect(field(page)).toHaveValue(res.expr);
  await badge(page).click();
  await expect(pop(page).locator('p')).toHaveText(why);
  if (!expr) return;
  await field(page).fill('4+7*2'); // poprawiony znak kończy ostrzeżenie
  await expect(badge(page)).toBeHidden();
});

test('nowe działanie w miejscu niepewnego: bez znaczka, nawet gdy ma te same cyfry', async ({ page }) => {
  await start(page, 390, 844);
  await field(page).fill('2+7');
  await press(page, '=');
  await field(page).blur();
  await doubtful(page, { expr: '7', uncertain: true, check: 'weak' });
  await page.locator('#openHistory').click();
  await page.locator('.history-item', { hasText: '2+7' }).first().click();
  await expect(badge(page)).toBeHidden();
});

test('„=” z klawiatury zamyka dymek; dymek nie zasłania wyniku w dwóch linijkach', async ({ page }) => {
  for (const [w, h, expr, sentence] of [[390, 844, '2^90'], [320, 568, '5/0'], [390, 844, '5/0', true]]) {
    await start(page, w, h);
    if (sentence) await page.evaluate(() => document.querySelector('.calc-layout-toggle--tools').click());
    await page.evaluate((e) => window.__matm0.setCalcExpression(e, { focus: true, doubt: { why: 'Obraz słaby — sprawdź odczyt.', ok: false, photo: null } }), expr);
    await page.waitForTimeout(900);
    await badge(page).click();
    await page.waitForTimeout(300);
    const ink = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('calcResult')); return r.getBoundingClientRect().bottom; });
    expect((await pop(page).boundingBox()).y, `${expr} ${w}`).toBeGreaterThanOrEqual(ink - 1);
    await page.keyboard.press('Enter');
    await expect(pop(page)).toHaveCount(0);
  }
});

test('„Zdanie” 390: znaczek nie łamie liczby, która bez niego mieści się w linijce', async ({ page }) => {
  await start(page, 390, 844);
  await page.evaluate(() => document.querySelector('.calc-layout-toggle--tools').click());
  await page.evaluate(() => window.__matm0.setCalcExpression('4520+4364−4431+4627÷4480+4390+4512+4555', { doubt: { why: 'Obraz słaby.', ok: false, photo: null } }));
  await expect(badge(page)).toBeVisible();
  await page.waitForTimeout(1200);
  expect(await page.locator('#calcResult').evaluate((e) => e.textContent)).not.toContain('\n');
});

test('szara linijka po „=” i ponowne otwarcie aplikacji zachowują ostrzeżenie', async ({ page }) => {
  await start(page, 390, 844);
  await doubtful(page);
  await press(page, '=');
  await page.locator('#calcPrev').click();
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeVisible();
  await page.reload();
  await expect(field(page)).toHaveValue('125+37');
  await expect(badge(page)).toBeVisible();
  await badge(page).click();
  await expect(pop(page)).toBeVisible();
  await expect(pop(page).getByRole('button', { name: 'Pokaż zdjęcie' })).toHaveCount(0); // zdjęcia już nie ma
});

test('„Pokaż zdjęcie” otwiera skaner ze zdjęciem i ramką tego odczytu, a bez zdjęcia nie ma przycisku', async ({ page }) => {
  await start(page);
  await page.evaluate(() => window.__matm0.setCalcExpression('1+2', { doubt: { why: 'Obraz słaby.', ok: false, photo: null } }));
  await badge(page).click();
  await expect(pop(page).getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.evaluate((r) => { window.MATM0_OCR.read = async () => ({ latex: 'x', ms: 1, ...r }); }, WEAK);
  await page.locator('.calc-scan-btn:visible').click();
  await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.scanner-frame')).toBeVisible();
  await page.evaluate(() => window.MATM0_SCANNER._setFrame(0.2, 0.3, 0.4, 0.25));
  await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
  await expect(badge(page)).toBeVisible();
  await badge(page).click();
  await pop(page).getByRole('button', { name: 'Pokaż zdjęcie' }).click();
  await expect(page.locator('dialog.scanner-dialog')).toBeVisible();
  await expect(page.locator('.scanner-frame')).toBeVisible();
  const f = await page.evaluate(() => window.MATM0_SCANNER._frame());
  expect([f.x, f.y, f.w, f.h].map((v) => Math.round(v * 100))).toEqual([20, 30, 40, 25]);
  await page.keyboard.press('Escape');
  await expect(badge(page)).toBeVisible(); // samo obejrzenie zdjęcia niczego nie zmienia
});

for (const [name, res, text, button] of [
  ['brak znaku', { expr: '5 ? 8', uncertain: true }, 'niepewnym miejscem', 'Wstaw i popraw'],
  ['ucięty koniec', { expr: '(5+8)', uncertain: true, cut: true }, 'koniec wzoru mógł się uciąć', 'Wstaw i sprawdź'],
  ['ucięty koniec i nietypowy zapis', { expr: '(5+8)', uncertain: true, cut: true, check: 'suspect' }, 'koniec wzoru mógł się uciąć', 'Wstaw i sprawdź'],
  ['sąsiedni wzór', { expr: '5+8', uncertain: true, otherLine: true }, 'to sąsiedni', 'Wstaw i sprawdź'],
]) test(`${name}: ekran skanera zostaje, po wstawieniu jest znaczek`, async ({ page }) => {
  await start(page);
  await scan(page, res);
  await expect(page.locator('.scanner-error')).toContainText(text);
  await expect(field(page)).toHaveValue('');
  await page.getByRole('button', { name: button }).click();
  await expect(field(page)).toHaveValue(res.expr);
  await expect(badge(page)).toBeVisible();
});

// Miejsce znaczka: cel 44 px, nic nie zasłania i niczego nie przesuwa.
const EXPRS = ['125+37', '1/3+1/7', 'uprość 3/4+2/5', '5 ? 8', '4520+4364−4431+4627÷4480+4390+4512+4555', '2^90', 'lim n→∞ (2n+1)/(6n+5)'];
for (const [w, h] of [[320, 568], [390, 844], [1180, 820]]) test(`układ ${w}×${h}: znaczek ma 44 px, nie zasłania i nie przesuwa`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'rozmiary ustawia test');
  await start(page, w, h);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const expr of EXPRS) {
    const look = async (doubt) => {
      await page.evaluate(([e, d]) => window.__matm0.setCalcExpression(e, d ? { doubt: { why: 'Obraz słaby.', ok: false, photo: null } } : { doubt: null }), [expr, doubt]);
      await page.waitForTimeout(expr.includes('?') ? 1500 : 700); // „Nie rozumiem…” wchodzi po chwili bezczynności
      return page.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0);
        const b = document.getElementById('calcDoubt'), before = getComputedStyle(b, '::before');
        return {
          display: box(document.querySelector('.calc-display')), grid: box(document.getElementById('calcGrid')), badge: b.hidden ? null : box(b), hit: [parseFloat(before.width), parseFloat(before.height)],
          chip: q('.calc-hint-chip, #calcLiveHint > *').length > 0,
          others: q('#calcResult, #calcResultDraw, #calcApprox, #calcPrev, .calc-hint-chip, #calcCopyBtn, #calcFormula .ML__base > *').map((e) => [e.id || e.className, ...box(e)]),
        };
      });
    };
    const off = await look(false), on = await look(true), b = on.badge;
    expect(on.chip, expr + ': podpowiedź').toBe(off.chip);
    expect(off.badge, expr).toBeNull();
    expect(on.hit.every((v) => v >= 44), expr).toBe(true);
    expect([on.display, on.grid].flat().map(Math.round), expr + ': układ').toEqual([off.display, off.grid].flat().map(Math.round));
    expect(b[0] >= on.display[0] && b[1] >= on.display[1] && b[2] <= on.display[2] && b[3] <= on.display[3], expr + ': w ekraniku').toBe(true);
    expect(on.others.filter((o) => o[1] < b[2] - 0.5 && o[3] > b[0] + 0.5 && o[2] < b[3] - 0.5 && o[4] > b[1] + 0.5), expr + ': zasłonięte').toEqual([]);
  }
});
