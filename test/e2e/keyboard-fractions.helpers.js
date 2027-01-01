// @ts-check
// [EN] Ułamki i potęgi z fizycznej klawiatury, znak po znaku w #calcExpr: wynik ma być taki, jak zapis czytany liniowo.
//      Testy Node wołają same funkcje, a błąd z 2026-12-17 siedział w app.js przed nimi, dlatego ten zestaw pisze w prawdziwym polu.
const { expect } = require('playwright/test');
const { waitAppReady } = require('./calc-ui.helpers');

/** Działanie (⟨Klawisz⟩ = klawisz specjalny) i wynik na ekranie. Wartości policzone poza aplikacją. */
const CASES = [
    ['100/4+20', '45'], ['3/4+2/5', '1,15'], ['1/2*3', '1,5'], ['1/2-3', '-2,5'], ['1/2/3', '0,166667'], ['12/3/2', '2'], ['1/2/3/4', '0,041667'],
    ['2^3*4', '32'], ['2^3+1', '9'], ['2^-3', '0,125'], ['2^-3*8', '1'], ['2^(-3)*8', '1'], ['2^3^2+1', '513'], ['2^(3)4', '32'],
    ['(2+3)/(4+1)+1', '2'], ['1/(2+3)*10', '2'], ['2/(2+3)^2', '0,08'], ['1/(1+1/(1+1))+1', '1,666667'], ['((2+3)/(4+1))*2', '2'],
    ['1/2^2+1', '1,25'], ['1/3!+1', '1,166667'], ['1/sqrt(4)+1', '1,5'], ['1/pi+1', '1,31831'], ['1/|2-5|+1', '1,333333'], ['8^(1/3)+1', '3'],
    ['2 3/4+1/3', '3,083333'], ['1/.5+2', '4'], ['max(1/2;3)', '3'],
    ['2^x=8', 'x=3'], ['x/(1+2)=5', 'x=15'],
    // „:” dzieli jak „/”, a godzina i proporcja zostają sobą
    ['1/2:4', '0,125'], ['1/2:4+1', '1,125'], ['2^3:4', '2'], ['1/2:1/4', '2'], ['6:3', '2'], ['1/2:10', '0,05'], ['14:30', '14:30'], ['3:4=x:8', 'x=6'],
    ['1/2 : 1/4', '2'], ['1 / 2 : 1 / 4', '2'], ['6 : 3 / 4', '8'], ['6 : 3 / 4 + 1', '9'], ['1/2:-1/4', '-2'], ['6:(3/2) ^ 2', '2,666667'], ['6:3/2 ^ 2', '8'],
    // spacje nie zmieniają wartości: potęga należy do ostatniej liczby
    ['3 / 2 ^ 2', '0,75'], ['3/2 ^ 2', '0,75'], ['10 / 5 ^ 2', '0,4'], ['6 / 3 ^ 2 + 1', '1,666667'], ['12 / 2 ^ 2 / 3', '1'], ['2 ^ 3 ^ 2', '512'], ['2 ^ 1 / 2 ^ 2', '0,5'], ['9 / (1 + 2) ^ 2', '1'], ['x / 2 ^ 2 = 1', 'x=4'],
    // zapis naukowy, funkcja z potęgą albo podstawą, liczba mieszana
    ['1/2e-3', '500'], ['1/2E-3', '500'], ['1/2e+3', '0,0005'], ['6/3e-2+1', '201'], ['2e-3/4+1', '1,0005'], ['2e-3^2*1e6', '4'], ['1/2e1^2+1', '1,0025'], ['1/e+1', '1,367879'],
    ['1/sin^2(30)+1', '5'], ['1/cos^2(60)+1', '5'], ['1/log_(1/2)(8)+1', '0,666667'], ['ln^2(5)/1,5/2', '0,86343'], ['2 3/4*2', '5,5'],
    // dopisywanie w środku, poprawki i cofanie
    ['1/2 + 100/4+⟨Backspace⟩0', '3'], ['1/2^3⟨ArrowRight⟩+⟨Backspace⟩4', '0,03125'],
    ['1/2+5⟨ArrowLeft⟩⟨ArrowLeft⟩⟨ArrowLeft⟩+3', '5,2'], ['100+20⟨ArrowLeft⟩⟨ArrowLeft⟩⟨ArrowLeft⟩/4*3', '95'],
    ['100/4+⟨Backspace⟩0', '2,5'], ['2^3*⟨Backspace⟩1', '2147483648'], ['1/(2+3)*⟨Backspace⟩+1', '1,2'],
    ['6*5⟨ArrowLeft⟩⟨ArrowLeft⟩/4', '7,5'], ['1/2+5⟨ArrowLeft⟩⟨ArrowLeft⟩*4', '7'], ['1/2+⟨ControlOrMeta+z⟩*3', '1,5'],
];
/** Symbol zostaje w polu (paczka A) — to świadome zachowanie, nie błąd. */
const SYMBOLS = [['1/x+1', '(1)/(x+1)'], ['x^n+1', 'x^(n+1)'], ['1/2x+3', '(1)/(2x+3)'], ['1/sin(x)+1', '(1)/(sin(x)+1)'], ['1/(x+1)+2', '(1)/((x+1))+2'], ['1/x+1=3', '(1)/(x+1)=3'],
    ['2^x!=8', '2^(x)≠8'], ['1/x!=2', '(1)/(x)≠2'], ['1/2!=3', '(1)/(2)≠3'], ['x/2+⟨Backspace⟩0', 'x/(20)'], ['2 3/4+1/3', '2 3/4+(1)/(3)'],
    ['1/2+5⟨ArrowLeft⟩⟨ArrowLeft⟩⟨ArrowLeft⟩+3', '(1)/(2+3)+5']];

/** Działanie ze spacjami albo jednostką, zapis w polu, wynik bez odstępów. */
const UNITS = [['2000 W / 230 V', '2000 W / 230 V', '8,695652A'], ['2000 W/230 V', '2000 W/230 V', '8,695652A'], ['2000W/230V', '2000W/(230V)', '8,695652A'],
    ['100 km / 2 h', '100 km / 2 h', '50km/h'], ['60 km / 1/2 h', '60 km / 1/2 h', '120km/h'], ['6 kg / 2 m^3', '6 kg / 2 m^(3)', '3kg/m³'], ['5 m^2', '5 m^(2)', '5m²'],
    ['5 mW', '5 mW', '5mW'], ['5 MW', '5 MW', '5MW'], ['2000 w / 230 v na a', '2000 w / 230 v na a', '8,695652A'],
    ['10/4 kg + 1 kg', '(10)/(4) kg + 1 kg', '3,5kg'], ['10 / 4 kg + 1 kg', '10/(4) kg + 1 kg', '3,5kg'],
    ['1 / 2', '1/(2)', '0,5'], ['1 / 2 + 3', '1/(2) + 3', '3,5'], ['1 / 2 / 4', '1/(2)/(4)', '0,125'], ['2 ^ 3 + 1', '2^(3) + 1', '9'], ['2 3 / 4', '2 3 / 4', '2,75'], ['(1 + 2) / 3', '(1 + 2)/(3)', '1'],
    ['2000 Ω/2', '2000 Ω/2', '1000Ω'], ['2000 mΩ/2', '2000 mΩ/2', '1000mΩ'], ['2x + 1 / 2 = 1', '2x + 1/(2) = 1', 'x=1/4'], ['(60 / 2 h) * 3 km', '(60 / 2 h) * 3 km', '25m/s'], ['(4/2 m^3) * 2 kg', '((4)/(2) m^(3)) * 2 kg', '4m³·kg'], ['5 tys. kN', '5 tys. kN', '5000kN']];

/** @param {import('playwright/test').Page} page */
const field = (page) => page.locator('#calcExpr');
/** Pisze od pustego pola, znak po znaku. @param {import('playwright/test').Page} page @param {string} text */
async function typeIn(page, text) {
    await field(page).focus();
    await page.keyboard.press('Escape');
    await expect(field(page)).toHaveValue('');
    for (const k of text.match(/⟨[^⟩]+⟩|[\s\S]/g) || []) {
        if (k.length > 1) await page.keyboard.press(k.slice(1, -1)); else await page.keyboard.type(k);
    }
}
/** Stuknięcie klawisza ekranowego Wzorów. @param {import('playwright/test').Page} page @param {string} label */
const tapKey = (page, label) => page.locator('#calcGrid .calc-kb-keys .calc-btn').filter({ has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + label.replace('+', '\\+') + '$') }) }).first().click();
/** @param {string} t */
const evalJs = (t) => Function('return (' + t.replace(/,/g, '.').replace(/\^/g, '**') + ')')();

/** Losowe zwykłe działania, stałe ziarno; co czwarty znak z pomyłką (zbędny znak i ⌫) albo krokiem strzałkami. @param {number} count @param {number} seed */
function randomCases(count, seed) {
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
    const num = () => (rnd() < 0.2 ? pick(['1,5', '0,25', '12,75', '2e-3', '1,5E2']) : String(1 + Math.floor(rnd() * 40)));
    const atom = (d) => { const a = d && rnd() < 0.3 ? '(' + expr(d - 1) + ')' : num(); return rnd() < 0.2 ? a + '^' + pick(['2', '3', '-1', '(2)']) : a; };
    const expr = (d) => { let s = atom(d); for (let i = 1 + Math.floor(rnd() * 3); i > 0; i--) s += pick(['+', '-', '*', '/', '/']) + atom(d); return s; };
    const typo = (c) => (!/\d/.test(c) || rnd() > 0.25 ? c : c + pick(['7⟨Backspace⟩', '+⟨Backspace⟩', '*⟨Backspace⟩', '⟨ArrowLeft⟩⟨ArrowRight⟩']));
    return Array.from({ length: count }, () => { const clean = expr(2); return { clean, typed: clean.split('').map(typo).join('') }; });
}

/** @param {typeof import('playwright/test').test} test */
function keyboardFractionsSuite(test) {
    test.beforeEach(async ({ page }) => { await waitAppReady(page); });

    test('działania z ułamkami i potęgami liczą się jak zapis liniowy', async ({ page }) => {
        for (const [typed, want] of CASES) {
            await typeIn(page, typed);
            await expect.poll(() => page.evaluate(() => document.getElementById('calcResult').textContent.replace(/\s+/g, '').replace('−', '-')), { message: typed }).toBe(want);
        }
    });

    test('symbol zostaje w mianowniku i wykładniku, zamknięty nawias go kończy', async ({ page }) => {
        for (const [typed, want] of SYMBOLS) {
            await typeIn(page, typed);
            await expect(field(page), typed).toHaveValue(want);
        }
    });

    test('spacje i jednostki: zapis zostaje czytelny, wynik dobry', async ({ page }) => {
        for (const [typed, value, want] of UNITS) {
            await typeIn(page, typed);
            await expect(field(page), typed).toHaveValue(value);
            await expect.poll(() => page.evaluate(() => document.getElementById('calcResult').textContent.replace(/\s+/g, '')), { message: typed }).toBe(want);
        }
    });

    for (const seed of [1, 2, 3]) test(`losowe działania z pomyłkami i strzałkami (${seed}): zapis w polu ma wartość zapisu liniowego`, async ({ page }) => {
        for (const { clean, typed } of randomCases(20, seed)) {
            await typeIn(page, typed);
            const got = evalJs(await field(page).inputValue()), want = evalJs(clean);
            expect(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)) || got === want, `${typed} → ${await field(page).inputValue()} = ${got}, ma być ${want}`).toBe(true);
        }
    });

    test('losowe działania ze spacjami: zapis w polu ma wartość zapisu liniowego', async ({ page }) => {
        for (const { clean } of randomCases(20, 7)) {
            const typed = clean.replace(/(?<=[\d)])([+*/^-])/g, ' $1 ').replace(/(e|E) - /g, '$1-');
            await typeIn(page, typed);
            const got = evalJs(await field(page).inputValue()), want = evalJs(clean);
            expect(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)) || got === want, `${typed} → ${await field(page).inputValue()} = ${got}, ma być ${want}`).toBe(true);
        }
    });

    test('Enter liczy, a klawisze ekranowe Wzorów dalej piszą w mianowniku', async ({ page }) => {
        await typeIn(page, '100/4+20');
        await page.keyboard.press('Enter');
        await expect(field(page)).toHaveValue('45');
        await page.keyboard.type('/9+1');
        await expect(field(page)).toHaveValue('(45)/(9)+1');
        await page.keyboard.press('Escape');
        await page.locator('.calc-keys-toggle:visible').first().click();
        for (const label of ['1', '□/□', '2', '+', '3']) await tapKey(page, label);
        await expect(field(page)).toHaveValue('(1)/(2+3)');
    });

    test('ułamek z klawisza ekranowego w wykładniku kończy się znakiem z klawiatury', async ({ page }) => {
        await typeIn(page, '8^');
        await page.locator('.calc-keys-toggle:visible').first().click();
        for (const label of ['□/□', '1']) await tapKey(page, label);
        await page.locator('#calcGrid [data-kb-util="right"]:visible').first().click();
        await tapKey(page, '3');
        await page.keyboard.type('+1');
        await expect(field(page)).toHaveValue('8^((1)/(3))+1');
        await expect(page.locator('#calcResult')).toHaveText('3');
    });

    test('liczba mieszana: działanie nie wpada do jej mianownika na rysunku', async ({ page }) => {
        await typeIn(page, '2 3/4*2');
        await expect(page.locator('[data-scope="den"]:visible')).toHaveText(['4']);
    });
}

module.exports = { keyboardFractionsSuite };
