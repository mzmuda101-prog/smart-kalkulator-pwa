// @ts-check
// Jakość ludzka kroków (etap A po audycie v1.09.92): treść kroków na prawdziwych zadaniach, nie tylko wynik.
// Uruchom: node test/steps-human.js   (równości w krokach sprawdza osobno SymPy: npm run check:steps)
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const js = (/** @type {string} */ f) => require(path.join(root, 'js', f));
const S = js('math-steps.js');
['math-calculus', 'math-limits', 'step-formulas', 'step-why', 'step-focus', 'expr-to-latex'].forEach((f) => js(f + '.js'));
const { legacyToSolution } = js('solution-legacy.js');
const M = js('solution-model.js');
const NAT = js('solve-methods.js');
js('methods-limits.js');
const { FORMULAS } = js('step-formulas.js');

let pass = 0, fail = 0;
/** @param {string} name @param {any} cond @param {any} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got, null, 1));
}
/** karty kroków tak, jak je widzi uczeń (podkroki siedzą w `jak`) @param {string} q @param {number} [nr] */
function cards(q, nr = 0) {
    const r = S.run(q);
    if (!r || !r.explain) return [];
    return legacyToSolution(r.explain, { zadanie: q }).sposoby[nr].elementy.map((/** @type {any} */ k) => ({
        co: k.co, math: k.po.zapis, why: k.dlaczego, rule: k.reguła || '',
        jak: ((k.zmiana && k.zmiana.jak) || []).map((/** @type {any} */ j) => ({ co: j.co, math: j.po.zapis, why: j.dlaczego, rule: j.reguła || '' })),
    }));
}
const text = (/** @type {string} */ q) => (S.run(q) || {}).text;
/** @param {any[]} c @param {string} co */
const card = (c, co) => c.find((k) => k.co === co) || { co: '', math: '', why: '', rule: '', jak: [] };
const maths = (/** @type {any[]} */ c) => c.map((k) => k.math.replace(/[⟦⟧]/g, ''));

// ── 1. ułamki liczbowe: NWW mianowników na początku ──
{
    const c = cards('rozwiąż (2x-3)/4 + 5 = (x+7)/2');
    ok('#1 wynik', text('rozwiąż (2x-3)/4 + 5 = (x+7)/2') === 'Brak rozwiązań');
    ok('#1 drugi krok mnoży przez NWW 4', c[1].co === 'Mnożę obie strony przez 4' && c[1].math.endsWith('\n(2x − 3) + 20 = 2(x + 7)'), c[1]);
    ok('#1 mnożenie każdego wyrazu widać', c[1].math.startsWith('4 · (2x − 3)/4 + 4 · 5 = 4 · (x + 7)/2\n'), c[1]);
    ok('#1 zdanie mówi o mianownikach', /4 i 2/.test(c[1].why) && c[1].rule === 'obie-strony', c[1]);
    ok('#1 dalej bez ułamków', !c.slice(2).some((k) => k.math.includes('/')), c);
    ok('#1 sprzeczność 17 = 14 po pokazanym przeniesieniu', maths(c).includes('2x + 17 = 2x + 14') && maths(c).includes('2x + 17 − 2x = 2x + 14 − 2x\n17 = 14'), c);
    const d = cards('rozwiąż (2x-3)/4 + 5 = (x+7)/3'), m = maths(d);
    ok('#1b · 12', d[1].co === 'Mnożę obie strony przez 12' && m[1].endsWith('3(2x − 3) + 60 = 4(x + 7)'), d[1]);
    ok('#1b łańcuch do x = −23/2', ['6x + 51 = 4x + 28', '2x = −23', 'x = −23/2'].every((t) => m.includes(t)), m);
    for (const [q, step, res] of [
        ['rozwiąż x/2+x/3=5', '3x + 2x = 30', 'x = 6'],
        ['rozwiąż x-(x-3)/4=6', '4x − (x − 3) = 24', 'x = 7'],
        ['rozwiąż (x+1)/3=(x+2)/5', '5(x + 1) = 3(x + 2)', 'x = 1/2'],
        ['rozwiąż (1/2)*(x-1)=x/3', '3(x − 1) = 2x', 'x = 3'],
        ['rozwiąż 5=x/2+1', '10 = x + 2', 'x = 8'],
        ['rozwiąż -(x+1)/2+x/3=1', '−3(x + 1) + 2x = 6', 'x = −9'],
        ['rozwiąż 2(x/3+1)=5', '2x + 6 = 15', 'x = 9/2'],
    ]) ok(q + ' → ' + step, text(q) === res && maths(cards(q)).some((x) => x.split('\n').includes(step)), [text(q), maths(cards(q))]);
    ok('ułamki dziesiętne bez zmian', !cards('rozwiąż 0,5x+1=0,25x+2').some((k) => /Mnożę obie strony przez 4$/.test(k.co) && k.math.includes('\n(')), cards('rozwiąż 0,5x+1=0,25x+2'));
    ok('x/2 = 5 zostaje jednym mnożeniem', maths(cards('rozwiąż x/2=5')).includes('x = 5 · 2 = 10'), maths(cards('rozwiąż x/2=5')));
    ok('x − x = 3: „0 = 3” raz', maths(cards('rozwiąż x-x=3')).join('|') === 'x − x = 3|0 = 3', maths(cards('rozwiąż x-x=3')));
    ok('tożsamość: przeniesienie widać', maths(cards('rozwiąż 2x+1=2x+1')).pop() === '2x + 1 − 2x = 2x + 1 − 2x\n1 = 1', maths(cards('rozwiąż 2x+1=2x+1')));
    ok('sprawdzenie nie skleja 2 · (5/2) w 25/2', !JSON.stringify(cards('rozwiąż 2(x/3+1)=5')).includes('25/2'), card(cards('rozwiąż 2(x/3+1)=5'), 'Sprawdzenie'));
}
// ── 2. równania wymierne: skrócenie z dziedziną; a < 0 ──
{
    const c = cards('rozwiąż (x^2-9)/(x-3) = 2x-1'), m = maths(c);
    ok('#4 x = 4 w najwyżej 7 krokach', text('rozwiąż (x^2-9)/(x-3) = 2x-1') === 'x = 4' && c.length <= 7, c.map((k) => k.co));
    ok('#4 dziedzina przed skróceniem', c[1].co === 'Wyznaczam dziedzinę' && c[1].math.includes('D = ℝ \\ {3}') && c[2].co === 'Skracam (x − 3)', c.slice(1, 3));
    ok('#4 po skróceniu x + 3 = 2x − 1', m[2] === '(x² − 9)/(x − 3) = (x − 3)(x + 3)/(x − 3) = x + 3\nx + 3 = 2x − 1' && c[2].jak.length, c[2]);
    ok('#4 równanie liniowe z rozwijanym rachunkiem', c[3].math === 'x = 4' && c[3].jak.length >= 2 && c[3].jak.every((/** @type {any} */ j) => j.why), c[3]);
    ok('#4 bez delty', !JSON.stringify(c).includes('Δ'));
    const b = cards('rozwiąż (x^2-9)/(x-3) = 2x');
    ok('#4b pierwiastek obcy odpada', text('rozwiąż (x^2-9)/(x-3) = 2x') === 'Brak rozwiązań' && card(b, 'Odrzucam rozwiązanie spoza dziedziny').math === 'x = 3 ∉ D', b);
    for (const [q, res] of [
        ['rozwiąż 2x-1=(x^2-9)/(x-3)', 'x = 4'], ['rozwiąż (x^2-9)/(3-x)=2x', 'x = −1'], ['rozwiąż (x^2-1)/(2x-2)=3', 'x = 5'],
        ['rozwiąż (x^2-4)/(x^2-5x+6)=2', 'x = 8'], ['rozwiąż (x^2-4)/(x-2)=(x^2-9)/(x-3)', 'Brak rozwiązań'],
        ['rozwiąż (x^3-x)/(x-1)=6', 'x₁ = −3, x₂ = 2'], ['rozwiąż (x^2-4)/(x-2)=4', 'Brak rozwiązań'], ['rozwiąż (x+1)/(x-2)=3', 'x = 7/2'],
    ]) ok(q + ' → ' + res, text(q) === res, [text(q), maths(cards(q))]);
    ok('nic do skrócenia: od razu mnożenie przez mianownik', cards('rozwiąż (x+1)/(x-2)=3')[2].co === 'Mnożę obie strony przez (x − 2)');
    const n = cards('rozwiąż -x^2+7x-12=0');
    ok('a < 0: mnożę przez −1 przed deltą', n[1].co === 'Mnożę obie strony przez −1' && n[1].math === 'x² − 7x + 12 = 0' && card(n, 'Odczytuję współczynniki').math === 'a = 1, b = −7, c = 12', n);
    ok('a < 0: zdanie o znaku, nie o ułamku', /minus/.test(n[1].why) && !/ułam/.test(n[1].why), n[1]);
}
// ── 2b. po recenzji PR 48: minus przed ułamkiem, samo x, ułamkowa delta, indeksy, 2(x) ──
{
    for (const [q, res] of [
        ['rozwiąż (x^2-9)/(-x^2+5x-6) = 2', 'x = 1/3'], ['rozwiąż (x^2-x-6)/(-x^2+4x-3) = -3', 'x = 5/2'], ['rozwiąż (x^2-4)/(6-x-x^2) = 2', 'x = −8/3'],
        ['rozwiąż (9-x^2)/(x^2-4x+3)=2', 'x = −1/3'], ['rozwiąż x^2-4x+3 = (x^2-x-6)/(-x^2-3x-2)', 'x₁ = 0, x₂ = 3'],
        ['rozwiąż x_1/2 + x_1/3 = 5', 'x₁ = 6'], ['rozwiąż (2x_1 - 3)/4 + 5 = (x_1 + 7)/3', 'x₁ = −23/2'], ['rozwiąż 2(x_1/3+1)=5', 'x₁ = 9/2'],
        ['rozwiąż x_n/2+1=3', 'xₙ = 4'], ['rozwiąż 2(a_k/3+1)=5', 'aₖ = 9/2'],
        ['rozwiąż (x^2-1)/(2x-2)=1/x', 'x = −2'], ['rozwiąż 3^x=(3*3)^4', 'x = 8'], ['rozwiąż (x-3)/(x-3)=2', 'Brak rozwiązań'],
    ]) ok(q + ' → ' + res, text(q) === res, [text(q), maths(cards(q))]);
    for (const [q, co, line] of [
        ['rozwiąż (x^2 + 3x)/x = 5', 'Skracam x', '(x² + 3x)/x = x(x + 3)/x = x + 3\nx + 3 = 5'],
        ['rozwiąż (x^2-x)/(2x)=3', 'Skracam x', '(x² − x)/(2x) = x(x − 1)/(2x) = (x − 1)/2\n(x − 1)/2 = 3'],
        ['rozwiąż (x^3-3x^2+3x-1)/(x-1)^2=4', 'Skracam (x − 1)²', '(x³ − 3x² + 3x − 1)/(x − 1)² = (x − 1)³/(x − 1)² = x − 1\nx − 1 = 4'],
    ]) {
        const k = card(cards(q), co);
        ok(q + ': ' + co, k.rule === 'skracanie-ulamka' && k.math === line && /nawias/.test(k.why) === /\(/.test(co), k);
        ok(q + ': podkroki z regułą, bez „(dla …)” i „2(x)”', k.jak.every((/** @type {any} */ j) => j.rule && j.why && !/\(dla |\d\(x\)/.test(j.math)), k.jak);
    }
    const f = maths(cards('rozwiąż (x^2-1)/(2x-2)=1/x'));
    ok('iloczyn ułamka i x bez „/2x”', f.includes('((x + 1)/2) · x = 1') && !f.some((t) => /\/2[x(]/.test(t.replace('/(2(x − 1))', ''))), f);
    ok('ułamkowa delta w nawiasach', f.includes('√Δ = √(9/4) = 3/2') && f.some((t) => t.startsWith('Δ = (1/2)² − 4 · 1/2 · (−1)')), f);
    const s = maths(cards('rozwiąż x^2/2+x/2=2'));
    ok('√(17/4) = √17/2', s.includes('√Δ = √(17/4) = √17/2'), s);
    for (const [q, line] of [['rozwiąż 2(x)+1=1', 'x = 0:  L = 2 · 0 + 1 = 0 + 1 = 1,  P = 1 ✓'], ['rozwiąż 2(x)/3+x/2=7', 'x = 6:  L = 2 · 6/3 + 6/2 = 4 + 3 = 7,  P = 7 ✓'], ['rozwiąż 4x/12=2(x)/8', 'x = 0:  L = 4 · 0/12 = 0,  P = 2 · 0/8 = 0 ✓']])
        ok(q + ': 2(x) nie skleja się w 20', card(cards(q), 'Sprawdzenie').math === line, card(cards(q), 'Sprawdzenie'));
    ok('(3 · 3)⁴ w sprawdzeniu', card(cards('rozwiąż 3^x=(3*3)^4'), 'Sprawdzenie').math === 'x = 8:  L = 3⁸,  P = (3 · 3)⁴ = 9⁴ = (3²)⁴ = 3⁸ ✓', card(cards('rozwiąż 3^x=(3*3)^4'), 'Sprawdzenie'));
    ok('0,5 = 2^(−1) w nawiasie', maths(cards('rozwiąż 0.5^(x+1)=8^x'))[1].includes('(2^(−1))^(x + 1) = (2³)^x'), cards('rozwiąż 0.5^(x+1)=8^x')[1]);
    const lg = card(cards('rozwiąż log(5-x)+log(x+2)=1'), 'Sprawdzenie');
    ok('dwa pierwiastki sumy logarytmów: rachunek zwinięty', lg.math === 'x = 0:  L = 1,  P = 1 ✓\nx = 3:  L = 1,  P = 1 ✓' && lg.jak[0].math.includes('log(5 · 2)'), lg);
    ok('1024 = 2¹⁰: zdanie o wspólnej podstawie', /1024=2\^\{10\}/.test(cards('rozwiąż 4^x=1024')[1].why), cards('rozwiąż 4^x=1024')[1]);
    for (const v of ['t', 'u', 's', 'x']) { const w = card(cards('całka 5 d' + v), 'Całkuję stałą').why; ok('całka stałej po ' + v, w.includes('k\\cdot ' + v + '$') && w.split('cdot ').length === 3 && !(v !== 'x' && /cdot x/.test(w)), w); }
}
{ // po zmianie znaku „suma i iloczyn” szuka pary dzielników; bez limitu 100 mln prób blokowało ekran na sekundy
    const t0 = Date.now(), r = text('rozwiąż -x^2+200000044x-10000004400000259=0'), ms = Date.now() - t0;
    ok('ogromny iloczyn: wynik bez zawieszenia', r === 'x₁ = 100000007, x₂ = 100000037' && ms < 500, [r, ms]);
}
// ── 3. teksty ──
{
    const g = NAT.solveNative({ zadanie: 'lim x→9 (sqrt(x-5)-2)/(x-9)', tytuł: 'Granica' }).sposoby;
    const all = (/** @type {any[]} */ els) => els.flatMap((/** @type {any} */ e) => M.isFork(e) ? e.warianty.flatMap((/** @type {any} */ w) => all(w.elementy)) : [e]);
    const steps = g.flatMap((/** @type {any} */ s) => all(s.elementy));
    const sub = steps.find((/** @type {any} */ k) => /^Podstawiamy \$t=/.test(k.co));
    ok('t = √(x − 5): bez pytania o n i ciąg', sub && !/\bn\b na x|ciąg/.test(JSON.stringify([FORMULAS[sub.reguła].prościej, FORMULAS[sub.reguła].kiedyWolno, FORMULAS[sub.reguła].pytania])), sub && FORMULAS[sub.reguła].pytania);
    ok('bez tautologii 1/4 = 1/4', !steps.some((/** @type {any} */ k) => /(\\frac\{1\}\{4\})=\1/.test(k.dlaczego)), steps.map((/** @type {any} */ k) => k.dlaczego));
    const licz = steps.find((/** @type {any} */ k) => k.co === 'Liczymy');
    ok('sprzężenie: pierwiastek, dodawanie, dzielenie (bez mnożenia)', licz && /dodajemy/.test(licz.dlaczego) && /dzielimy/.test(licz.dlaczego) && !/mnożymy|kwadrat liczby/.test(licz.dlaczego), licz && licz.dlaczego);
    const seq = NAT.solveNative({ zadanie: 'lim n→∞ n^2/e^n', tytuł: 'Granica' }).sposoby.flatMap((/** @type {any} */ s) => all(s.elementy)).find((/** @type {any} */ k) => /^Przechodzimy do funkcji/.test(k.co));
    ok('n → x ma nadal swoje pytanie', seq && /Po co zamieniać n na x/.test(JSON.stringify(FORMULAS[seq.reguła].pytania)), seq && seq.reguła);

    for (const q of ['rozwiąż (x+3)/(x-1) ≤ 1', 'rozwiąż x^2 + 2 > 2x', 'rozwiąż x^2 > 5x - 6']) {
        const k = card(cards(q), 'Przenoszę wszystko na lewą stronę');
        ok(q + ': porównanie z zerem, nie „coś = 0”', k.why && !/= 0|współczynnik/.test(k.why) && /ujemna|dodatnia/.test(k.why), k);
    }
    ok('równanie: dalej „coś = 0”', /coś = 0/.test(card(cards('rozwiąż x^2=5x-6'), 'Przenoszę wszystko na lewą stronę').why));
    ok('całka po t: zdanie o t', /\$t\$/.test(card(cards('całka x*e^(x^2)'), 'Stałą wyłączam przed całkę').why), card(cards('całka x*e^(x^2)'), 'Stałą wyłączam przed całkę'));
    ok('całka po x: zdanie o x', /\$x\$/.test(card(cards('całka x*ln(x)'), 'Stałą wyłączam przed całkę').why));

    const l = cards('rozwiąż log_2(x)+log_2(x+2)=3'), lk = card(l, 'Zamieniam sumę logarytmów na logarytm iloczynu');
    ok('log: prawa strona = 3 zostaje', maths([lk])[0].endsWith('\nlog₂(x(x + 2)) = 3') && lk.why, lk);
    ok('log: sprawdzenie', card(l, 'Sprawdzenie').math === 'x = 2:  L = log₂(2) + log₂(2 + 2) = log₂(2) + log₂(4) = 1 + 2 = 3,  P = 3 ✓', card(l, 'Sprawdzenie'));
    for (const [q, chk] of [
        ['rozwiąż log(x)+log(x-3)=1', 'x = 5:  L = log(5) + log(5 − 3) = log(5) + log(2) = log(5 · 2) = log(10) = 1,  P = 1 ✓'],
        ['rozwiąż log_2(x)=3', 'x = 8:  L = log₂(8) = 3,  P = 3 ✓'],
        ['rozwiąż log_2(2x-1)=log_2(x+3)', 'x = 4:  L = log₂(2 · 4 − 1) = log₂(7),  P = log₂(4 + 3) = log₂(7) ✓'],
        ['rozwiąż ln(x)=2', 'x = e²:  L = ln(e²) = 2,  P = 2 ✓'],
        ['rozwiąż ln(2x-1)=0', 'x = 1:  L = ln(2 · 1 − 1) = ln(1) = 0,  P = 0 ✓'],
    ]) ok(q + ': sprawdzenie', card(cards(q), 'Sprawdzenie').math === chk, card(cards(q), 'Sprawdzenie').math);

    const e = cards('rozwiąż 3^(2x-1)=27^(x-2)');
    ok('#5 wspólna podstawa z 27 = 3³ i pośrednim wykładnikiem', e[1].math === '27 = 3³\n3^(2x − 1) = (3³)^(x − 2)\n3^(2x − 1) = 3^(3(x − 2))\n3^(2x − 1) = 3^(3x − 6)', e[1].math);
    ok('#5 zdanie tłumaczy 27 = 3³', /27=3\^\{3\}/.test(e[1].why), e[1].why);
    ok('#5 sprawdzenie na potęgach', card(e, 'Sprawdzenie').math === 'x = 5:  L = 3^(2 · 5 − 1) = 3⁹,  P = 27^(5 − 2) = 27³ = (3³)³ = 3⁹ ✓', card(e, 'Sprawdzenie').math);
    ok('małe potęgi liczone jak dotąd', /= 8,  P = 8 ✓$/.test(card(cards('rozwiąż 2^x=8'), 'Sprawdzenie').math), card(cards('rozwiąż 2^x=8'), 'Sprawdzenie').math);
}
// ── 4. długie sprawdzenie zwinięte ──
for (const [q, fin] of [['całka x*ln(x)', 'x · ln(x) ✓'], ['całka x*e^(x^2)', 'x · e^(x²) ✓'], ['całka x*ln(x) od 1 do 2', 'x · ln(x) ✓']]) {
    const k = card(cards(q), 'Sprawdzenie');
    ok(q + ': na wierzchu jedna linia', !k.math.includes('\n') && k.math.endsWith(' = ' + fin), k.math);
    ok(q + ': różniczkowanie pod „Pokaż, jak”', k.jak.length >= 1 && k.jak.flatMap((/** @type {any} */ j) => j.math.split('\n')).length >= 5 && k.jak.every((/** @type {any} */ j) => j.why && j.math.split('\n').length <= 7), k.jak); // suma: osobna karta na każdy składnik
}
{
    const c = cards('całka e^x*sin(x)', 1), k = card(c, 'Sprawdzenie');
    ok('gotowy wzór: sprawdzenie też ma rachunek', k.jak.map((/** @type {any} */ j) => j.co).join(' | ') === 'Rozbijam na sumę pochodnych | Różniczkuję wynik: pierwszy składnik | Różniczkuję wynik: drugi składnik | Zbieram wszystko razem'
        && k.jak[3].math === '(e^x · sin(x)/2 + e^x · cos(x)/2) + (e^x · sin(x)/2 − e^x · cos(x)/2) = e^x · sin(x)' && k.math === '(e^x · sin(x)/2 − e^x · cos(x)/2)′ = e^x · sin(x) ✓', k);
    const q = card(cards('rozwiąż 2x^2-7x+3=0'), 'Sprawdzenie');
    ok('#2 długi rachunek zwinięty, L i P na wierzchu', q.math === 'x = 1/2:  L = 0,  P = 0 ✓\nx = 3:  L = 0,  P = 0 ✓' && q.jak.length === 1, q);
    ok('krótkie sprawdzenie zostaje na wierzchu', card(cards('rozwiąż 2x+3=7'), 'Sprawdzenie').math === 'x = 2:  L = 2 · 2 + 3 = 4 + 3 = 7,  P = 7 ✓', card(cards('rozwiąż 2x+3=7'), 'Sprawdzenie'));
    ok('#3 układ bez zmian', text('rozwiąż 3x - 2y = 12; x + 4y = -10') === 'x = 2, y = −3', text('rozwiąż 3x - 2y = 12; x + 4y = -10'));
}
// ── każdy nowy krok ma zdanie i regułę, a surowe pole `how` nie wycieka ──
for (const q of ['rozwiąż (2x-3)/4 + 5 = (x+7)/3', 'rozwiąż (2x_1 - 3)/4 + 5 = (x_1 + 7)/3', 'rozwiąż x_n^2/2=x_n', 'rozwiąż (x^2-9)/(x-3) = 2x-1', 'rozwiąż log_2(x)+log_2(x+2)=3', 'rozwiąż 3^(2x-1)=27^(x-2)', 'całka x*ln(x)', 'rozwiąż 2x^2-7x+3=0']) {
    const flat = cards(q).flatMap((/** @type {any} */ k) => k.jak.concat(k)).filter((/** @type {any} */ k) => !/^(Równanie|Całka|Wynik|Odpowiedź)$/.test(k.co));
    ok(q + ': każdy krok ma „dlaczego” i regułę', flat.every((/** @type {any} */ k) => k.why && k.rule), flat.filter((/** @type {any} */ k) => !k.why || !k.rule));
    ok(q + ': bez pola how', !S.run(q).explain.steps.some((/** @type {any} */ s) => s.how));
}

console.log('steps-human: ' + pass + ' ok, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
