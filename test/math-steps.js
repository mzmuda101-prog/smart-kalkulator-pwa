// Rozwiązania krok po kroku (js/math-steps.js): przykłady + losowe zadania.
// Uruchom: node test/math-steps.js
'use strict';
const path = require('path');
const fc = require('fast-check');
const S = require(path.join(__dirname, '..', 'js', 'math-steps.js'));

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
function text(q) { const r = S.run(q); return r && r.text; }
function labels(q) { return S.run(q).explain.steps.map(s => s.label).join(' | '); }

// równania
[
    ['rozwiąż 2x + 3 = 7', 'x = 2'],
    ['rozwiaz 3(x-2)=x+4', 'x = 5'],
    ['solve x^2-5x+6=0', 'x₁ = 2, x₂ = 3'],
    ['rozwiąż x²=9', 'x₁ = −3, x₂ = 3'],
    ['rozwiąż 2x^2-8=0', 'x₁ = −2, x₂ = 2'],
    ['rozwiąż x^2-4x=0', 'x₁ = 0, x₂ = 4'],
    ['rozwiąż x^2-2x+1=0', 'x = 1'],
    ['rozwiąż x^2+x-1=0', 'x₁ = (−1 − √5)/2, x₂ = (−1 + √5)/2'],
    ['rozwiąż x^2+1=0', 'Brak rozwiązań rzeczywistych'],
    ['rozwiąż x^2+x+1=0', 'Brak rozwiązań rzeczywistych'],
    ['rozwiąż x^3-6x^2+11x-6=0', 'x₁ = 1, x₂ = 2, x₃ = 3'],
    ['rozwiąż 0,5x+1,2=3', 'x = 3,6'],
    ['rozwiąż x/2+1=3', 'x = 4'],
    ['rozwiąż 2x+3y=7', 'x = −(3/2)y + 7/2'],
    ['rozwiąż x=x', 'Każda liczba spełnia'],
    ['rozwiąż x+1=x', 'Brak rozwiązań'],
    ['rozwiąż x^2-5x+6', 'x₁ = 2, x₂ = 3'],
    ['rozwiąż 2t-4=0', 't = 2'],
].forEach(([q, want]) => ok(q, text(q) === want, text(q)));

// uczciwość: czego nie umiemy, tego nie zgadujemy
['rozwiąż 1/x + 1/(x+1) = 1', 'rozwiąż √x + √(x+1) = 3', 'rozwiąż 2^x = x + 3', 'rozwiąż x^5+x+1000003=0', 'rozwiąż x^99=1']
    .forEach(q => ok('nie zgaduje: ' + q, text(q) === 'Jeszcze tego nie rozwiążę' && !S.run(q).explain, S.run(q)));
['rozwiąż 2x +', 'rozwiąż (x', 'rozwiąż x==2', 'kroki 2+', 'rozwiąż']
    .forEach(q => ok('niedopisane: ' + q, S.run(q) === null, S.run(q)));
['2+2', '100 zł + 23% vat', 'dziś + 90 dni', 'x', 'rozwijanie']
    .forEach(q => ok('nie przejmuje: ' + q, S.run(q) === null, S.run(q)));

// gołe równania
ok('gołe równanie', S.runBare('2x + 3 = 7').text === 'x = 2');
['x = 5', 'cena = 5', 'km = 5', '2x3=6', 'a = b = 3', '2 + 3 = 5', '1/x + 1/(x+1) = 1']
    .forEach(q => ok('gołe odrzuca: ' + q, S.runBare(q) === null, S.runBare(q)));

// upraszczanie, rozkład, rachunki
[
    ['uprość (x+1)^2+2x', 'x² + 4x + 1'],
    ['rozwiń (x+1)(x+2)', 'x² + 3x + 2'],
    ['simplify 3x+2y-x', '2x + 2y'],
    ['uprość 2x-2x', '0'],
    ['rozłóż x^2-5x+6', '(x − 2)(x − 3)'],
    ['rozłóż x^2-4', '(x − 2)(x + 2)'],
    ['rozłóż 2x^2+4x', '2x(x + 2)'],
    ['rozłóż 2x^2-8', '2(x − 2)(x + 2)'],
    ['factor x^3-1', '(x − 1)(x² + x + 1)'],
    ['rozłóż x^2+x+1', 'x² + x + 1'],
    ['rozłóż x^2+2x+1', '(x + 1)²'],
    ['kroki 1/2+1/3', '5/6'],
    ['kroki 2*(3+4)^2', '98'],
    ['kroki 2+3*4', '14'],
    ['kroki 0,1+0,2', '0,3'],
    ['1/3*0,25 krok po kroku', '1/12'],
    ['kroki sqrt(16)+1', '5'],
].forEach(([q, want]) => ok(q, text(q) === want, text(q)));

// pierwiastki liczbowe: wyciąganie kwadratów i usuwanie niewymierności z mianownika
[
    ['uprość √8', '2√2', 2 * Math.SQRT2],
    ['uprość sqrt(8)', '2√2', 2 * Math.SQRT2],
    ['uprość sqrt(12) + sqrt(27)', '5√3', 5 * Math.sqrt(3)],
    ['uprość 1/√2', '√2/2', Math.SQRT1_2],
    ['uprość 1/(√3 - 1)', '(√3 + 1)/2', 1 / (Math.sqrt(3) - 1)],
    ['uprość √(4·18)', '6√2', 6 * Math.SQRT2],
    ['uprość √7', '√7', Math.sqrt(7)],
    ['uprość 2√3 - √12', '0', 0],
    ['kroki 0,5√8', '√2', Math.SQRT2],
].forEach(([q, want, v]) => {
    const r = S.run(q);
    ok(q, r.text === want && Math.abs(r.value - v) < 1e-9 && r.explain.steps.slice(-1)[0].final, r);
});
ok('sprzężenie w krokach', labels('uprość 1/(√3 - 1)').includes('Usuwamy niewymierność z mianownika'));
ok('wymierny pierwiastek po staremu', labels('kroki sqrt(16)+1') === 'Działanie | Liczę pierwiastek | Dodaję', labels('kroki sqrt(16)+1'));

// przykłady ze ściągi dają obiecany wynik
[
    ['rozwiąż 3(x - 2) = x + 4', 'x = 5'],
    ['rozwiąż x^2 - 5x + 6 = 0', 'x₁ = 2, x₂ = 3'],
    ['rozwiąż x^3 - 6x^2 + 11x - 6 = 0', 'x₁ = 1, x₂ = 2, x₃ = 3'],
    ['uprość (x + 1)^2 + 2x', 'x² + 4x + 1'],
    ['rozłóż x^2 - 5x + 6', '(x − 2)(x − 3)'],
    ['kroki 1/2 + 1/3', '5/6'],
    ['2 * (3 + 4)^2 krok po kroku', '98'],
].forEach(([q, want]) => ok('ściąga: ' + q, text(q) === want, text(q)));

// długi dokładny wynik: na ekranik przybliżenie, pełna postać w krokach
const longRes = S.run('rozwiąż 12345x^2 - 98765x + 4321 = 0');
ok('długi wynik skrócony', longRes.text.includes('≈') && longRes.text.length < 40, longRes.text);
ok('dokładna postać w krokach', longRes.explain.steps.slice(-1)[0].math.includes('√'));

// treść kroków
ok('Δ w krokach', labels('rozwiąż x^2-5x+6=0').includes('Liczę deltę'));
ok('nawiasy w krokach', labels('rozwiąż 3(x-2)=x+4').includes('Opuszczam nawiasy'));
ok('sprawdzenie w krokach', labels('rozwiąż 2x+3=7').includes('Sprawdzenie'));
ok('wspólny mianownik', labels('kroki 1/2+1/3').includes('mianownika 6'));
ok('kolejność działań', labels('kroki 2+3*4').startsWith('Działanie | Mnożę | Dodaję'), labels('kroki 2+3*4'));
// ── 3e-1: równania i ułamki zrozumiałe (plan kroków) ──
const st = q => S.run(q).explain.steps;
const has = (q, label, math) => st(q).some(x => x.label === label && (math == null || x.math === math));
const fm = (q, id) => st(q).some(x => x.formula && x.formula.id === id && /⟦.+⟧/.test(x.math));
// przeniesienie widać osobno, potem redukcja
ok('3e: przeniesienie 3x − x = 4 + 6', has('rozwiąż 3(x - 2) = x + 4', 'Przenoszę x na lewo, liczby na prawo', '3x − x = 4 + 6'), st('rozwiąż 3(x - 2) = x + 4'));
ok('3e: redukcja 2x = 10', has('rozwiąż 3(x - 2) = x + 4', 'Redukuję wyrazy podobne', '2x = 10'));
ok('3e: tylko liczby na prawo: 2x = 11 − 3', has('rozwiąż 2x + 3 = 11', 'Przenoszę liczby na prawo', '2x = 11 − 3'), st('rozwiąż 2x + 3 = 11'));
// sprawdzenie z podstawieniem
ok('3e: sprawdzenie z podstawieniem', has('rozwiąż 3(x - 2) = x + 4', 'Sprawdzenie', 'x = 5:  L = 3(5 − 2) = 9,  P = 5 + 4 = 9 ✓'), st('rozwiąż 3(x - 2) = x + 4').slice(-2));
ok('3e: sprawdzenie bez sklejania 5 · 2, z wartościami wyrazów (S147)', st('rozwiąż x^2 - 5x + 6 = 0').some(x => x.label === 'Sprawdzenie' && x.math.includes('L = 2² − 5 · 2 + 6 = 4 − 10 + 6 = 0')), st('rozwiąż x^2 - 5x + 6 = 0').slice(-2));
ok('3e: sprawdzenie liczby ujemnej w nawiasie', st('rozwiąż x^2 = 9').some(x => x.math.includes('L = (−3)² = 9')), st('rozwiąż x^2 = 9'));
// Δ i wzory na x w dymkach, etykiety bez wzorów
const q2 = 'rozwiąż x^2 - 5x + 6 = 0';
ok('3e: Liczę deltę z podkreśleniem', has(q2, 'Liczę deltę') && fm(q2, 'delta'), st(q2));
ok('3e: Liczę dwa rozwiązania, 2 · 1 w mianowniku', has(q2, 'Liczę dwa rozwiązania') && fm(q2, 'wzory-x12') && st(q2).some(x => x.math.includes('/ (2 · 1)')), st(q2));
ok('3e: jedno rozwiązanie', has('rozwiąż x^2 - 4x + 4 = 0', 'Liczę jedno rozwiązanie') && fm('rozwiąż x^2 - 4x + 4 = 0', 'wzor-x0'), st('rozwiąż x^2 - 4x + 4 = 0'));
ok('3e: sprawdzenie 6x² → 6 · 1²', st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0').some(x => x.math.includes('L = 1³ − 6 · 1² + 11 · 1 − 6 = 1 − 6 + 11 − 6 = 0')), st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0').slice(-2));
// rozkład: miejsca zerowe, potem postać iloczynowa
// rozkład jak w szkole: pierwiastki całkowite → suma i iloczyn; inaczej delta (R5)
ok('3e: rozkład sumą i iloczynem', fm('rozłóż x^2 - 5x + 6', 'wzory-viete') && fm('rozłóż x^2 - 5x + 6', 'postac-iloczynowa') && !has('rozłóż x^2 - 5x + 6', 'Liczę deltę'), st('rozłóż x^2 - 5x + 6'));
ok('3e: rozkład przez miejsca zerowe (z delty, R5)', has('rozłóż 2x^2 - 3x + 1', 'Liczę deltę') && fm('rozłóż 2x^2 - 3x + 1', 'postac-iloczynowa'), st('rozłóż 2x^2 - 3x + 1'));
// kwadrat sumy
ok('3e: kwadrat sumy', has('uprość (x + 1)^2 + 2x', 'Rozpisuję kwadrat sumy') && fm('uprość (x + 1)^2 + 2x', 'kwadrat-sumy'), st('uprość (x + 1)^2 + 2x'));
// ułamki: rozszerzanie widać, czasowniki
ok('3e: rozszerzanie ułamków', has('kroki 1/2 + 1/3', 'Sprowadzam do wspólnego mianownika 6', '⟦⦃(1 · 3)/(2 · 3)⦄ + ⦅(1 · 2)/(3 · 2)⦆⟧ = ⦃3/6⦄ + ⦅2/6⦆'), st('kroki 1/2 + 1/3'));
ok('3e: Dodaję liczniki', has('kroki 1/2 + 1/3', 'Dodaję liczniki'), st('kroki 1/2 + 1/3'));
// wielomian: krótka etykieta, W(r) = 0
ok('3e: wielomian W(1) = 0', st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0').some(x => x.label === 'Szukam pierwiastka wśród dzielników' && /W\(1\) = .* = 0/.test(x.math)), st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0'));
// uwagi „słabego ucznia” (3e-1)
ok('3e: 4/6 + 5/6 → 9/6 → skracam do 3/2', has('kroki 2/3 + 5/6', 'Dodaję liczniki', '⦃4/6⦄ + ⦅5/6⦆ = (⦃4⦄ + ⦅5⦆)/6 = 9/6') && has('kroki 2/3 + 5/6', 'Skracam ułamek', '9/6 = (3 · 3)/(3 · 2) = 3/2'), st('kroki 2/3 + 5/6'));
ok('3e: bez (5 · 1)/(6 · 1)', !st('kroki 2/3 + 5/6').some(x => x.math.includes('· 1)')), st('kroki 2/3 + 5/6'));
ok('3e: rozwiązania z pierwiastkiem — podstawienie podkreślone', st('rozwiąż x^2 - 2x - 1 = 0').some(x => x.math.includes('x₁ = ⟦(−(−2) − 2√2) / (2 · 1)⟧ = (2 − 2√2)/2 = 1 − √2')), st('rozwiąż x^2 - 2x - 1 = 0'));
ok('2c S50: kwadrat sumy ze wzoru, kolor bez + 2x, dymek z a i b', has('uprość (x + 1)^2 + 2x', 'Rozpisuję kwadrat sumy', '(x + 1)² = ⟦x² + 2 · x · 1 + 1²⟧\n(x + 1)² + 2x = x² + 2 · x · 1 + 1² + 2x')
    && st('uprość (x + 1)^2 + 2x').some(x => x.formula && x.formula.here === 'a = x, b = 1'), st('uprość (x + 1)^2 + 2x'));
ok('3e: x² + 1 = 0 — przeniesienie nazwane', has('rozwiąż x^2 + 1 = 0', 'Przenoszę liczbę na prawo', 'x² = −1'), st('rozwiąż x^2 + 1 = 0'));
ok('3e: W(x) zdefiniowane i W(1) policzone', st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0').some(x => x.math.startsWith('W(x) = x³ − 6x² + 11x − 6\ndzielniki −6: ±1, ±2, ±3, ±6\nW(1) = 1 − 6 + 11 − 6 = 0')), st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0'));
// żadna etykieta równań/ułamków nie zawiera wzoru
const eqLabels = ['rozwiąż 3(x - 2) = x + 4', q2, 'rozwiąż x^2 - 4x + 4 = 0', 'rozwiąż x^2 - 2x - 1 = 0', 'rozwiąż x^3 - 6x^2 + 11x - 6 = 0', 'rozłóż x^2 - 9', 'rozłóż x^2 - 5x + 6']
    .flatMap(q => st(q).map(x => x.label)).filter(l => /[=∓]|\(x − /.test(l));
ok('3e: etykiety bez wzorów', eqLabels.length === 0, [...new Set(eqLabels)]);

const last = S.run('rozwiąż 2x+3=7').explain.steps.slice(-1)[0];
ok('ostatni krok oznaczony', last.final === true);

// losowo: wynik zawsze spełnia równanie
const int = fc.integer({ min: -30, max: 30 });
fc.assert(fc.property(int, int, int, int, (a, b, c, d) => {
    fc.pre(a !== c);
    const r = S.run(`rozwiąż ${a}x + (${b}) = ${c}x + (${d})`);
    return r.value !== null && Math.abs((a - c) * r.value + b - d) < 1e-9;
}), { numRuns: 400 });
fc.assert(fc.property(int, int, int, (r1, r2, k) => {
    fc.pre(k !== 0);
    const b = -k * (r1 + r2), c = k * r1 * r2;
    const res = S.run(`rozwiąż ${k}x^2 + (${b})x + (${c}) = 0`);
    const want = r1 === r2 ? `x = ${r1}` : null;
    if (want) return res.text.replace('−', '-') === want;
    const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
    return res.text.replace(/−/g, '-') === `x₁ = ${lo}, x₂ = ${hi}`;
}), { numRuns: 400 });
fc.assert(fc.property(int, int, int, (a, b, c) => {
    fc.pre(a !== 0);
    const res = S.run(`rozwiąż ${a}x^2 + (${b})x + (${c}) = 0`);
    const delta = b * b - 4 * a * c;
    if (delta < 0) return res.text === 'Brak rozwiązań rzeczywistych';
    return res.explain !== null && res.text.startsWith('x');
}), { numRuns: 400 });
pass += 3;

// ── 3g: równania bez okrężnych dróg (raport E: R1–R4, zrzut Mateusza x=52+65) ──
{
    const X = 'rozwiąż x=52+65';
    ok('3g: x = 52 + 65 — liczę prawą stronę, bez sprawdzenia', has(X, 'Liczę prawą stronę', 'x = 117') && !has(X, 'Sprawdzenie') && st(X).length === 3, st(X));
    // etykieta mówi, która strona się zmieniła: bez ułamka przy x tam, gdzie ułamka nie ma (przegląd końcowy, C1)
    const noFrac = q => !has(q, 'Zapisuję ułamek przy x jako liczbę razy x');
    ok('√x = 3: x = 3² → x = 9 to rachunek po prawej', noFrac('rozwiąż sqrt(x)=3') && has('rozwiąż sqrt(x)=3', 'Liczę prawą stronę', 'x = 9'), st('rozwiąż sqrt(x)=3'));
    ok('√x = 5: bez ułamka przy x', noFrac('rozwiąż sqrt(x)=5') && has('rozwiąż sqrt(x)=5', 'Liczę prawą stronę', 'x = 25'), st('rozwiąż sqrt(x)=5'));
    ok('x + 0 = 4: upraszczam lewą stronę', noFrac('rozwiąż x+0=4') && has('rozwiąż x+0=4', 'Upraszczam lewą stronę', 'x = 4'), st('rozwiąż x+0=4'));
    ok('2x = 2³: liczę prawą stronę', noFrac('rozwiąż 2x=2^3') && has('rozwiąż 2x=2^3', 'Liczę prawą stronę', '2x = 8'), st('rozwiąż 2x=2^3'));
    ok('x/2 = 3: ułamek przy x zostaje', has('rozwiąż x/2=3', 'Zapisuję ułamek przy x jako liczbę razy x', '(1/2)x = 3'), st('rozwiąż x/2=3'));
    // partia 2c, S2: rachunki na ułamkach poziomami (wierzchołek, sprawdzenie)
    ok('2c S2: q = f(−3/4) przez wspólny mianownik', has('wierzchołek 2x^2 + 3x - 2', 'Liczę q', 'q = ⟦f(−3/4)⟧ = 2 · (−3/4)² + 3 · (−3/4) − 2 = 2 · 9/16 + 3 · (−3/4) − 2 = 9/8 − 9/4 − 2 = 9/8 − 18/8 − 16/8 = −25/8'), st('wierzchołek 2x^2 + 3x - 2'));
    ok('2c S2: sprawdzenie (9/2)/(3/2) = 3', st('rozwiąż (x+1)/(x-2) = 3').some(x => x.label === 'Sprawdzenie' && x.math.includes('L = ((7/2) + 1)/((7/2) − 2) = (9/2)/(3/2) = 3')), st('rozwiąż (x+1)/(x-2) = 3'));
    ok('2c S2: 3 · (2/5) − 1 = 6/5 − 1 = 1/5', st('rozwiąż 3x - 1 = x/2').some(x => x.label === 'Sprawdzenie' && x.math.includes('= 6/5 − 1 = 1/5')), st('rozwiąż 3x - 1 = x/2'));
    const Y = 'rozwiąż 5 = 2x - 7';
    ok('3g: x tylko po prawej — zamieniam strony', has(Y, 'Zamieniam strony', '2x − 7 = 5') && has(Y, 'Przenoszę liczby na prawo', '2x = 5 + 7') && !st(Y).some(x => /−2x/.test(x.math)), st(Y));
    const Z = 'rozwiąż x/2 + 1 = 3';
    ok('3g: x/2 + 1 = 3 — bez pustego kroku, od razu mnożę przez 2', !has(Z, 'Porządkuję i redukuję wyrazy podobne') && st(Z)[1].label === 'Mnożę obie strony przez 2' && /x \+ 2 = 6$/.test(st(Z)[1].math), st(Z));
    ok('3g: (2/3)x = 4 — mnożę przez 3/2', has('rozwiąż 2x/3 = 4', 'Mnożę obie strony przez 3/2', 'x = 4 · 3/2 = 6'), st('rozwiąż 2x/3 = 4'));
    ok('3g: −x = 4 — zmieniam znak, nie dzielę przez −1', has('rozwiąż 7 = 3 - x', 'Zmieniam znak obu stron', 'x = −4'), st('rozwiąż 7 = 3 - x'));
    ok('3g: Bezout — przejście do drugiego czynnika', S.run('rozwiąż x^3 - 6x^2 + 11x - 6 = 0').explain.methods[1].steps.some(x => x.label === 'Przyrównuję każdy czynnik do zera' && x.math === 'x − 1 = 0 lub x² − 5x + 6 = 0\nx = 1 lub x² − 5x + 6 = 0'));
    const W = 'rozwiąż x^2 - 3x = 0';
    ok('3g: x² − 3x = 0 — bez współczynników, z x − 3 = 0', !has(W, 'Odczytuję współczynniki') && has(W, 'Wyłączam x przed nawias', 'x(x − 3) = 0')
        && has(W, 'Przyrównuję każdy czynnik do zera', 'x = 0 lub x − 3 = 0\nx = 0 lub x = 3'), st(W));
    ok('3g: delta z rachunkiem 25 − 24', has(q2, 'Liczę deltę', 'Δ = ⟦(−5)² − 4 · 1 · 6⟧ = 25 − 24 = 1'), st(q2));
    ok('3g: √Δ = √1 = 1', has(q2, 'Liczę pierwiastek z delty', '√Δ = √1 = 1'), st(q2));
    ok('3g: rozwiązania z ułamkiem przed wynikiem', has(q2, 'Liczę dwa rozwiązania', 'x₁ = ⟦(−(−5) − 1) / (2 · 1)⟧ = (5 − 1)/2 = 4/2 = 2\nx₂ = ⟦(−(−5) + 1) / (2 · 1)⟧ = (5 + 1)/2 = 6/2 = 3'), st(q2));
    ok('3g: delta z ujemnym c: 4 + 4', has('rozwiąż x^2 - 2x - 1 = 0', 'Liczę deltę', 'Δ = ⟦(−2)² − 4 · 1 · (−1)⟧ = 4 + 4 = 8'), st('rozwiąż x^2 - 2x - 1 = 0'));
}

// ── 3h: ułamki po szkolnemu (raport E: U1, U2) + błąd 3/5 : 9/10 ──
{
    ok('3h: 3/5 : 9/10 = 2/3 (ułamek przez ułamek, nie 1/150)', S.run('kroki 3/5 : 9/10').text === '2/3', S.run('kroki 3/5 : 9/10').text);
    ok('3h: dzielenie ułamków — znak „:” w zapisie i mnożenie przez odwrotność', has('kroki 3/5 : 9/10', 'Działanie', '3/5 : 9/10')
        && has('kroki 3/5 : 9/10', 'Dzielę ułamki', '3/5 : 9/10 = ⟦3/5 · 10/9⟧ = (3 · 10)/(5 · 9) = 30/45 = (15 · 2)/(15 · 3) = 2/3'), st('kroki 3/5 : 9/10'));
    ok('3h: mnożenie ułamków — licznik razy licznik', has('kroki 2/3 * 9/4', 'Mnożę ułamki', '2/3 · 9/4 = ⟦(2 · 9)/(3 · 4)⟧ = 18/12 = (6 · 3)/(6 · 2) = 3/2'), st('kroki 2/3 * 9/4'));
    ok('3h: 6 : 2 · 3 = 9 (od lewej, bez zmian)', S.run('kroki 6 : 2 * 3').text === '9', S.run('kroki 6 : 2 * 3').text);
    ok('3h: dodawanie liczników z rachunkiem', has('kroki 1/2 + 1/3', 'Dodaję liczniki', '⦃3/6⦄ + ⦅2/6⦆ = (⦃3⦄ + ⦅2⦆)/6 = 5/6'), st('kroki 1/2 + 1/3'));
    ok('3h: odejmowanie liczników z rachunkiem', has('kroki 3/4 - 1/6', 'Odejmuję liczniki', '⦃9/12⦄ − ⦅2/12⦆ = (⦃9⦄ − ⦅2⦆)/12 = 7/12'), st('kroki 3/4 - 1/6'));
    const W = require(path.join(__dirname, '..', 'js', 'step-why.js'));
    const whyCd = q => { const r = S.run(q), i = r.explain.steps.findIndex(x => /wspólnego mianownika/.test(x.label)); return W.whyFor(r.explain.steps[i], r.explain.title, r.explain, i); };
    ok('3h: skąd wspólny mianownik — konkretnie', /4.*6.*12|12.*4.*6/.test(whyCd('kroki 3/4 - 1/6')), whyCd('kroki 3/4 - 1/6'));
}

// ── 4a: nierówności (plan „jak Photomath”, pkt 1) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4a: 2x + 3 > 7 → x > 2', T('rozwiąż 2x + 3 > 7') === 'x ∈ (2, +∞)', T('rozwiąż 2x + 3 > 7'));
    ok('4a: kroki jak w równaniu, odpowiedź z przedziałem', has('rozwiąż 2x + 3 > 7', 'Przenoszę liczby na prawo', '2x > 7 − 3')
        && has('rozwiąż 2x + 3 > 7', 'Dzielę obie strony przez 2', 'x > 4/2 = 2') && has('rozwiąż 2x + 3 > 7', 'Odpowiedź', 'x > 2\nx ∈ (2, +∞)'), st('rozwiąż 2x + 3 > 7'));
    ok('4a: dzielenie przez ujemną odwraca znak', has('rozwiąż 5 - 2x ≥ 11', 'Dzielę przez −2 i odwracam znak', 'x ≤ ⟦6/(−2)⟧ = −3') && T('rozwiąż 5 - 2x ≥ 11') === 'x ∈ (−∞, −3⟩', st('rozwiąż 5 - 2x ≥ 11'));
    ok('4a: zapis <= i >=', T('rozwiąż x + 1 <= 4') === 'x ∈ (−∞, 3⟩', T('rozwiąż x + 1 <= 4'));
    ok('4a: kwadratowa < 0 między pierwiastkami', T('rozwiąż x^2 - 4 < 0') === 'x ∈ (−2, 2)', T('rozwiąż x^2 - 4 < 0'));
    ok('4a: kwadratowa ≥ 0 na zewnątrz, domknięte', T('rozwiąż x^2 - 5x + 6 ≥ 0') === 'x ∈ (−∞, 2⟩ ∪ ⟨3, +∞)', T('rozwiąż x^2 - 5x + 6 ≥ 0'));
    ok('4a: ramiona w dół', T('rozwiąż -x^2 + 1 > 0') === 'x ∈ (−1, 1)', T('rozwiąż -x^2 + 1 > 0'));
    ok('4a: parabola — krok z ramionami', st('rozwiąż x^2 - 4 < 0').some(x => x.label === 'Odczytuję znak z paraboli'), st('rozwiąż x^2 - 4 < 0'));
    ok('4a: Δ < 0 — wszystkie albo żadna', T('rozwiąż x^2 + 1 > 0') === 'x ∈ ℝ' && T('rozwiąż x^2 + 1 < 0') === 'x ∈ ∅', [T('rozwiąż x^2 + 1 > 0'), T('rozwiąż x^2 + 1 < 0')]);
    ok('4a: pierwiastek podwójny', T('rozwiąż x^2 - 4x + 4 > 0') === 'x ∈ ℝ \\ {2}' && T('rozwiąż x^2 - 4x + 4 ≤ 0') === 'x ∈ {2}', [T('rozwiąż x^2 - 4x + 4 > 0'), T('rozwiąż x^2 - 4x + 4 ≤ 0')]);
    ok('4a: zawsze prawdziwa / fałszywa', T('rozwiąż x + 1 > x') === 'x ∈ ℝ' && T('rozwiąż x + 1 < x') === 'x ∈ ∅', [T('rozwiąż x + 1 > x'), T('rozwiąż x + 1 < x')]);
    ok('4a: tytuł Nierówność', S.run('rozwiąż 2x + 3 > 7').explain.title === 'Nierówność');
}

// ── 4b: układy równań 2×2 (plan „jak Photomath”, pkt 2): podstawianie i przeciwne współczynniki ──
{
    const R1 = 'rozwiąż x + y = 5, x - y = 1';
    const r = S.run(R1), m = r && r.explain && r.explain.methods;
    ok('4b: x + y = 5, x − y = 1 → x = 3, y = 2', r && r.text === 'x = 3, y = 2', r && r.text);
    ok('4b: tytuł i trzy sposoby (wyznaczniki jako trzeci)', r && r.explain.title === 'Układ równań' && m && m.map(x => x.variant || x.label).join('|') === 'Podstawianie|Przeciwne współczynniki|Wyznaczniki', m && m.map(x => x.variant || x.label));
    { const cr = m && m.find(x => x.label === 'Wyznaczniki');
      ok('cramer: W, Wx, Wy z rachunkiem', !!cr && cr.steps.some(x => x.math === 'W = |a₁ b₁; a₂ b₂| = |1 1; 1 −1| = 1 · (−1) − 1 · 1 = −1 − 1 = −2') && cr.steps.some(x => x.math === 'c₁ = 5,  c₂ = 1\nWx = |c₁ b₁; c₂ b₂| = |5 1; 1 −1| = 5 · (−1) − 1 · 1 = −5 − 1 = −6\nWy = |a₁ c₁; a₂ c₂| = |1 5; 1 1| = 1 · 1 − 1 · 5 = 1 − 5 = −4'), cr && cr.steps.map(x => x.math)); }
    const sub = m ? m[0].steps : [], el = m ? m[1].steps : [];
    ok('4b: podstawianie — wyznaczam y, podstawiam', sub.some(x => x.label === 'Wyznaczam y z pierwszego równania' && x.math === 'y = ⦃5 − x⦄')
        && sub.some(x => x.label === 'Podstawiam do drugiego równania' && x.math === '⟦x − ⦃(5 − x)⦄⟧ = 1')
        && sub.some(x => x.label === 'Wstawiam x = 3' && x.math === 'y = 5 − 3 = 2'), sub);
    ok('4b: przeciwne współczynniki — dodaję stronami', el.some(x => x.label === 'Dodaję równania stronami' && x.math === '(x + y) + (x − y) = 5 + 1\n⟦2x⟧ = ⟦6⟧'), el);
    ok('4b: obie drogi kończą sprawdzeniem i tą samą odpowiedzią', [sub, el].every(s => s.some(x => x.label === 'Sprawdzenie') && s[s.length - 1].math === 'x = 3\ny = 2' && s[s.length - 1].final));
    ok('4b: mnożenie równania, gdy współczynniki nie są przeciwne', S.run('rozwiąż 2x + 3y = 12; 3x - 2y = 5').text === 'x = 3, y = 2'
        && S.run('rozwiąż 2x + 3y = 12; 3x - 2y = 5').explain.methods[1].steps.some(x => /^Mnożę/.test(x.label)), S.run('rozwiąż 2x + 3y = 12; 3x - 2y = 5').explain.methods[1].steps);
    ok('4b: ułamkowe rozwiązanie', S.run('rozwiąż 2x + y = 1, x - y = 1').text === 'x = 2/3, y = −1/3', S.run('rozwiąż 2x + y = 1, x - y = 1').text);
    ok('4b: sprzeczny', S.run('rozwiąż x + y = 1, x + y = 2').text === 'Brak rozwiązań', S.run('rozwiąż x + y = 1, x + y = 2').text);
    ok('4b: nieoznaczony', /^Nieskończenie wiele/.test(S.run('rozwiąż x + y = 1, 2x + 2y = 2').text), S.run('rozwiąż x + y = 1, 2x + 2y = 2').text);
    ok('4b: przecinek dziesiętny nie dzieli', S.run('rozwiąż x + 2,5 = 4').text === 'x = 1,5', S.run('rozwiąż x + 2,5 = 4').text);
}

// ── 4c: równania wymierne (plan „jak Photomath”, pkt 3) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4c: 1/x = 2', T('rozwiąż 1/x = 2') === 'x = 1/2', T('rozwiąż 1/x = 2'));
    ok('4c: dziedzina jako pierwszy krok', has('rozwiąż (x+1)/(x-2) = 3', 'Wyznaczam dziedzinę', 'x − 2 ≠ 0\nx ≠ 2\nD = ℝ \\ {2}'), st('rozwiąż (x+1)/(x-2) = 3'));
    ok('4c: mnożę przez mianownik', has('rozwiąż (x+1)/(x-2) = 3', 'Mnożę obie strony przez (x − 2)', 'x + 1 = ⟦3(x − 2)⟧') && T('rozwiąż (x+1)/(x-2) = 3') === 'x = 7/2', st('rozwiąż (x+1)/(x-2) = 3'));
    ok('4c: na krzyż', has('rozwiąż (x+3)/(x-1) = (x-1)/(x+1)', 'Mnożę na krzyż', '⟦(x + 3)(x + 1)⟧ = ⟦(x − 1)(x − 1)⟧') && T('rozwiąż (x+3)/(x-1) = (x-1)/(x+1)') === 'x = −1/3', st('rozwiąż (x+3)/(x-1) = (x-1)/(x+1)'));
    ok('4c: odrzucam rozwiązanie spoza dziedziny', T('rozwiąż x^2/(x-1) = 1/(x-1)') === 'x = −1' && st('rozwiąż x^2/(x-1) = 1/(x-1)').some(x => /^Odrzucam/.test(x.label)), st('rozwiąż x^2/(x-1) = 1/(x-1)'));
    ok('4c: sprawdzenie w równaniu z ułamkiem', st('rozwiąż (x+1)/(x-2) = 3').some(x => x.label === 'Sprawdzenie'), st('rozwiąż (x+1)/(x-2) = 3'));
    ok('4c: tytuł Równanie wymierne', S.run('rozwiąż 1/x = 2').explain.title === 'Równanie');
}

// ── paczka B: nierówności wielomianowe wężykiem ──
{
    ok('wężyk: (x−1)(x−2)(x+3) > 0', text('rozwiąż (x-1)(x-2)(x+3) > 0') === 'x ∈ (−3, 1) ∪ (2, +∞)' && has('rozwiąż (x-1)(x-2)(x+3) > 0', 'Wyznaczam miejsca zerowe', 'x = −3,  x = 1,  x = 2')
        && !has('rozwiąż (x-1)(x-2)(x+3) > 0', 'Dzielę schematem Hornera'), st('rozwiąż (x-1)(x-2)(x+3) > 0'));
    ok('wężyk: x³ − 6x² + 11x − 6 > 0 przez rozkład', text('rozwiąż x^3-6x^2+11x-6 > 0') === 'x ∈ (1, 2) ∪ (3, +∞)', text('rozwiąż x^3-6x^2+11x-6 > 0'));
    ok('wężyk: pierwiastek podwójny, ≥', text('rozwiąż (x-1)^2(x+2) ≥ 0') === 'x ∈ ⟨−2, +∞)' && has('rozwiąż (x-1)^2(x+2) ≥ 0', 'Wyznaczam miejsca zerowe', 'x = −2,  x = 1 (podwójne)'), st('rozwiąż (x-1)^2(x+2) ≥ 0'));
    ok('wężyk: podwójny przy < 0 daje lukę', text('rozwiąż (x-1)^2(x+2) < 0') === 'x ∈ (−∞, −2)', text('rozwiąż (x-1)^2(x+2) < 0'));
    ok('wężyk: (x−1)²(x+2) ≤ 0 — punkt 1 osobno', text('rozwiąż (x-1)^2(x+2) ≤ 0') === 'x ∈ (−∞, −2⟩ ∪ {1}', text('rozwiąż (x-1)^2(x+2) ≤ 0'));
    ok('wężyk: a < 0 zaczyna pod osią', text('rozwiąż -2(x-1)(x+3)(x-5) ≥ 0') === 'x ∈ (−∞, −3⟩ ∪ ⟨1, 5⟩', text('rozwiąż -2(x-1)(x+3)(x-5) ≥ 0'));
    ok('wężyk: czynnik bez miejsc zerowych', text('rozwiąż (x^2+4)(x-1) ≤ 0') === 'x ∈ (−∞, 1⟩' && st('rozwiąż (x^2+4)(x-1) ≤ 0').some(x => /x² \+ 4 > 0 dla każdego x/.test(x.math)), st('rozwiąż (x^2+4)(x-1) ≤ 0'));
}

// ── paczka B: nierówności wymierne ──
{
    ok('wymierna: (x−1)/(x+2) > 0', text('rozwiąż (x-1)/(x+2) > 0') === 'x ∈ (−∞, −2) ∪ (1, +∞)' && has('rozwiąż (x-1)/(x+2) > 0', 'Zamieniam iloraz na iloczyn', '(x − 1)(x + 2) > 0'), st('rozwiąż (x-1)/(x+2) > 0'));
    ok('wymierna: 1/x < 2 przez wspólny mianownik', text('rozwiąż 1/x < 2') === 'x ∈ (−∞, 0) ∪ (1/2, +∞)' && has('rozwiąż 1/x < 2', 'Sprowadzam do wspólnego mianownika', '(1 − 2x)/x < 0\n(−2x + 1)/x < 0'), st('rozwiąż 1/x < 2'));
    ok('wymierna: ≤ — miejsce zerowe mianownika odpada', text('rozwiąż (x+3)/(x-1) ≤ 1') === 'x ∈ (−∞, 1)', text('rozwiąż (x+3)/(x-1) ≤ 1'));
    ok('wymierna: ≥ — licznik domknięty, mianownik otwarty', text('rozwiąż (x^2-4)/(x-3) ≥ 0') === 'x ∈ ⟨−2, 2⟩ ∪ (3, +∞)', text('rozwiąż (x^2-4)/(x-3) ≥ 0'));
}

// ── 4d: równania wykładnicze i logarytmiczne (plan „jak Photomath”, pkt 4) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4d: 2^x = 8', T('rozwiąż 2^x = 8') === 'x = 3' && has('rozwiąż 2^x = 8', 'Zapisuję obie strony jako potęgi 2', '8 = 2³\n2^x = 2³')
        && has('rozwiąż 2^x = 8', 'Porównuję wykładniki', '⟦x⟧ = ⟦3⟧'), st('rozwiąż 2^x = 8'));
    ok('4d: 3^(x+1) = 27', T('rozwiąż 3^(x+1) = 27') === 'x = 2' && has('rozwiąż 3^(x+1) = 27', 'Porównuję wykładniki', '⟦x + 1⟧ = ⟦3⟧'), st('rozwiąż 3^(x+1) = 27'));
    ok('4d: 4^x = 2^(x+3) — wspólna podstawa 2', T('rozwiąż 4^x = 2^(x+3)') === 'x = 3' && has('rozwiąż 4^x = 2^(x+3)', 'Zapisuję obie strony jako potęgi 2', '4 = 2²\n(2²)^x = 2^(x + 3)\n2^(2x) = 2^(x + 3)'), st('rozwiąż 4^x = 2^(x+3)'));
    ok('4d: 2^x = 1/8 — ujemny wykładnik', T('rozwiąż 2^x = 1/8') === 'x = −3', T('rozwiąż 2^x = 1/8'));
    ok('2c S42: drugi kąt sinusa π − π/6 = 5π/6', st('rozwiąż sin(x) = 1/2').some(x => x.label === 'Zapisuję wszystkie rozwiązania' && x.math.startsWith('π − π/6 = 5π/6\n')), st('rozwiąż sin(x) = 1/2'));
    ok('2c S33: dziedzina do końca i odrzucenie przez D', st('rozwiąż √(x+3) = x - 3').some(x => x.label === 'Wyznaczam dziedzinę' && x.math === 'x + 3 ≥ 0\nx ≥ −3\nx − 3 ≥ 0\nx ≥ 3\nD = ⟨3, +∞)')
        && st('rozwiąż √(x+3) = x - 3').some(x => /x = 1 ∉ D/.test(x.math)), st('rozwiąż √(x+3) = x - 3'));
    ok('2c S41: √8 = √(4 · 2) = √4 · √2 = 2√2', has('rozwiąż x^2 - 2x - 1 = 0', 'Upraszczam pierwiastek z delty', '√Δ = √8 = √(4 · 2) = √4 · √2 = 2√2'), st('rozwiąż x^2 - 2x - 1 = 0'));
    { const m = (S.run('rozwiąż x^2-5x+6=0').explain.methods || []).find(x => x.label === 'Suma i iloczyn'), v = m && m.steps.find(x => /^Szukam dwóch liczb/.test(x.label));
      ok('2c S56: −b/a i sprawdzane pary', !!v && v.math === '⟦x₁ + x₂⟧ = −b/a = −(−5)/1 = 5, ⟦x₁ · x₂⟧ = c/a = 6/1 = 6\niloczyn > 0 i suma > 0, więc obie liczby dodatnie\n1 · 6 = 6, 1 + 6 = 7 ≠ 5\n2 · 3 = 6, 2 + 3 = 5\nx₁ = 2, x₂ = 3', v); }
    ok('2c S35: 1/8 = 1/2³ = 2^(−3) jako linia', has('rozwiąż 2^x = 1/8', 'Zapisuję obie strony jako potęgi 2', '1/8 = 1/2³ = 2^(−3)\n2^x = 2^(−3)'), st('rozwiąż 2^x = 1/8'));
    ok('2c S57: log bez podstawy to log₁₀', st('rozwiąż log(x) = 2').some(x => x.label === 'Korzystam z definicji logarytmu' && x.math.startsWith('log(x) = log₁₀(x)\n')), st('rozwiąż log(x) = 2'));
    ok('4d: 2^x = 5 — logarytm', T('rozwiąż 2^x = 5') === 'x = log₂(5) ≈ 2,32193' && st('rozwiąż 2^x = 5').some(x => x.label === 'Zapisuję wykładnik jako logarytm'), [T('rozwiąż 2^x = 5'), st('rozwiąż 2^x = 5')]);
    ok('4d: log_2(x) = 3', T('rozwiąż log_2(x) = 3') === 'x = 8' && has('rozwiąż log_2(x) = 3', 'Korzystam z definicji logarytmu', 'x = ⟦2³⟧ = 8'), st('rozwiąż log_2(x) = 3'));
    ok('4d: log_3(2x-1) = 2 — dziedzina', T('rozwiąż log_3(2x-1) = 2') === 'x = 5' && has('rozwiąż log_3(2x-1) = 2', 'Wyznaczam dziedzinę', '2x − 1 > 0\nx > 1/2\nD = (1/2, +∞)'), st('rozwiąż log_3(2x-1) = 2'));
    ok('4d: log(x) = 2 — podstawa 10', T('rozwiąż log(x) = 2') === 'x = 100', T('rozwiąż log(x) = 2'));
    ok('4d: log_b(A) = log_b(B)', T('rozwiąż log_2(x+3) = log_2(2x)') === 'x = 3', T('rozwiąż log_2(x+3) = log_2(2x)'));
    ok('4d: pusta dziedzina kończy od razu (raport F, M4)', st('rozwiąż log_2(x-5) = log_2(1-x)').length === 3 && has('rozwiąż log_2(x-5) = log_2(1-x)', 'Wyznaczam dziedzinę', 'x − 5 > 0\nx > 5\n1 − x > 0\nx < 1\nD = ∅'), st('rozwiąż log_2(x-5) = log_2(1-x)'));
    ok('4d: x > 0 tylko raz', has('rozwiąż log_2(x) = 3', 'Wyznaczam dziedzinę', 'x > 0\nD = (0, +∞)'), st('rozwiąż log_2(x) = 3'));
    ok('4d: odrzucenie spoza dziedziny logarytmu', T('rozwiąż log_2(x-5) = log_2(1-x)') === 'Brak rozwiązań', T('rozwiąż log_2(x-5) = log_2(1-x)'));
}

// ── 4e: wartość bezwzględna i równania z pierwiastkiem (plan „jak Photomath”, pkt 5) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4e: |x − 2| = 3', T('rozwiąż |x-2| = 3') === 'x₁ = −1, x₂ = 5' && has('rozwiąż |x-2| = 3', 'Rozbijam na dwa przypadki', 'x − 2 = ⟦3⟧ lub x − 2 = ⟦−3⟧'), st('rozwiąż |x-2| = 3'));
    ok('4e: |x| = −1 — brak', T('rozwiąż |x| = -1') === 'Brak rozwiązań', T('rozwiąż |x| = -1'));
    ok('4e: |2x + 1| = 0', T('rozwiąż |2x+1| = 0') === 'x = −1/2', T('rozwiąż |2x+1| = 0'));
    ok('4e: |x − 2| < 3 → (−1, 5)', T('rozwiąż |x-2| < 3') === 'x ∈ (−1, 5)' && has('rozwiąż |x-2| < 3', 'Zamieniam na podwójną nierówność', '⟦−3⟧ < x − 2 < ⟦3⟧'), st('rozwiąż |x-2| < 3'));
    ok('4e: |x − 2| ≥ 3 → suma', T('rozwiąż |x-2| >= 3') === 'x ∈ (−∞, −1⟩ ∪ ⟨5, +∞)', T('rozwiąż |x-2| >= 3'));
    ok('4e: |x| > −2 → ℝ', T('rozwiąż |x| > -2') === 'x ∈ ℝ', T('rozwiąż |x| > -2'));
    ok('4e: √(x + 3) = x − 3 → x = 6 (1 odrzucone)', T('rozwiąż √(x+3) = x - 3') === 'x = 6'
        && has('rozwiąż √(x+3) = x - 3', 'Podnoszę obie strony do kwadratu', 'x + 3 = ⟦(x − 3)²⟧') && st('rozwiąż √(x+3) = x - 3').some(x => /^Odrzucam/.test(x.label)), st('rozwiąż √(x+3) = x - 3'));
    ok('4e: sqrt(2x − 1) = 3', T('rozwiąż sqrt(2x-1) = 3') === 'x = 5', T('rozwiąż sqrt(2x-1) = 3'));
    ok('4e: √x = −2 — brak', T('rozwiąż √x = -2') === 'Brak rozwiązań', T('rozwiąż √x = -2'));
}

// ── 4f: równania trygonometryczne (plan „jak Photomath”, pkt 6) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4f: sin x = 1/2', T('rozwiąż sin(x) = 1/2') === 'x = π/6 + 2kπ lub x = 5π/6 + 2kπ, k ∈ ℤ'
        && has('rozwiąż sin(x) = 1/2', 'Odczytuję kąt z tablicy', '⟦sin(π/6)⟧ = 1/2'), st('rozwiąż sin(x) = 1/2'));
    ok('4f: cos x = √2/2', T('rozwiąż cos(x) = sqrt(2)/2') === 'x = π/4 + 2kπ lub x = −π/4 + 2kπ, k ∈ ℤ', T('rozwiąż cos(x) = sqrt(2)/2'));
    ok('4f: tg x = 1', T('rozwiąż tg(x) = 1') === 'x = π/4 + kπ, k ∈ ℤ', T('rozwiąż tg(x) = 1'));
    ok('4f: sin x = −1/2', T('rozwiąż sin(x) = -1/2') === 'x = −π/6 + 2kπ lub x = 7π/6 + 2kπ, k ∈ ℤ', T('rozwiąż sin(x) = -1/2'));
    ok('4f: sin x = 0, cos x = 1, cos x = 0', T('rozwiąż sin(x) = 0') === 'x = kπ, k ∈ ℤ' && T('rozwiąż cos(x) = 1') === 'x = 2kπ, k ∈ ℤ' && T('rozwiąż cos(x) = 0') === 'x = π/2 + kπ, k ∈ ℤ',
        [T('rozwiąż sin(x) = 0'), T('rozwiąż cos(x) = 1'), T('rozwiąż cos(x) = 0')]);
    ok('4f: sin x = 2 — brak', T('rozwiąż sin(x) = 2') === 'Brak rozwiązań' && st('rozwiąż sin(x) = 2').some(x => /^Sinus przyjmuje/.test(x.label)), st('rozwiąż sin(x) = 2'));
    ok('4f: sin(2x) = 1/2 — dzielę serie', T('rozwiąż sin(2x) = 1/2') === 'x = π/12 + kπ lub x = 5π/12 + kπ, k ∈ ℤ' && st('rozwiąż sin(2x) = 1/2').some(x => x.label === 'Wyliczam x'), st('rozwiąż sin(2x) = 1/2'));
    ok('4f: tytuł', S.run('rozwiąż sin(x) = 1/2').explain.title === 'Równanie trygonometryczne');
}

// ── 4g: NWD, NWW, wierzchołek paraboli (plan „jak Photomath”, pkt 7) ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4g: nwd(12, 18) = 6', T('nwd(12, 18)') === '6' && has('nwd(12, 18)', 'Rozkładam na czynniki pierwsze', '12 : 2 = 6, 6 : 2 = 3, 3 : 3 = 1\n12 = 2 · 2 · 3\n18 : 2 = 9, 9 : 3 = 3, 3 : 3 = 1\n18 = 2 · 3 · 3')
        && has('nwd(12, 18)', 'Mnożę wspólne czynniki', 'NWD(12, 18) = ⟦2 · 3⟧ = 6'), st('nwd(12, 18)'));
    ok('4g: NWD 12 18 (bez nawiasów, wielkie litery)', T('NWD 12 18') === '6', T('NWD 12 18'));
    ok('4g: nww(4, 6) = 12', T('nww(4, 6)') === '12' && has('nww(4, 6)', 'Mnożę czynniki w najwyższej potędze', 'NWW(4, 6) = ⟦2 · 2 · 3⟧ = 12'), st('nww(4, 6)'));
    ok('4g: względnie pierwsze', T('nwd(8, 15)') === '1' && T('nww(8, 15)') === '120', [T('nwd(8, 15)'), T('nww(8, 15)')]);
    ok('4g: trzy liczby', T('nwd(12, 18, 30)') === '6' && T('nww(2, 3, 4)') === '12', [T('nwd(12, 18, 30)'), T('nww(2, 3, 4)')]);
    ok('4g: wierzchołek x² − 4x + 3', T('wierzchołek x^2 - 4x + 3') === 'W = (2, −1)'
        && has('wierzchołek x^2 - 4x + 3', 'Liczę q', 'q = ⟦f(2)⟧ = 2² − 4 · 2 + 3 = 4 − 8 + 3 = −1')
        && has('wierzchołek x^2 - 4x + 3', 'Zapisuję postać kanoniczną', 'f(x) = (x − 2)² − 1'), st('wierzchołek x^2 - 4x + 3'));
    ok('4g: wierzchołek z ułamkiem i a ≠ 1', T('wierzchołek 2x^2 + 3x - 2') === 'W = (−3/4, −25/8)', T('wierzchołek 2x^2 + 3x - 2'));
    ok('4g: wierzchołek y = …', T('wierzchołek y = -x^2 + 2x') === 'W = (1, 1)', T('wierzchołek y = -x^2 + 2x'));
}

// ── 4h: procenty krok po kroku ──
{
    const T = q => { const r = S.run(q); return r && r.text; };
    ok('4h: 20% z 150', T('kroki 20% z 150') === '30' && has('kroki 20% z 150', 'Zamieniam procent na ułamek', '20% = ⟦20/100⟧ = 1/5') && has('kroki 20% z 150', 'Mnożę ułamek przez liczbę', '1/5 · 150 = 30'), st('kroki 20% z 150'));
    ok('4h: 150 + 20%', T('kroki 150 + 20%') === '180' && has('kroki 150 + 20%', 'Dodaję procent do liczby', '⟦150 + 30⟧ = 180'), st('kroki 150 + 20%'));
    ok('4h: 200 − 15%', T('kroki 200 - 15%') === '170', T('kroki 200 - 15%'));
    ok('4h: ile procent 30 z 120', T('kroki ile procent 30 z 120') === '25%' && has('kroki ile procent 30 z 120', 'Zamieniam ułamek na procent', '⟦1/4 · 100%⟧ = 25%'), st('kroki ile procent 30 z 120'));
    ok('4h: 12,5% z 80', T('kroki 12,5% z 80') === '10', T('kroki 12,5% z 80'));
}

// sposoby etap 2+3 (spec 2026-11-23-sposoby-design.md): suma i iloczyn obok delty, schemat Hornera przy Bezoucie
{
    const meth = q => { const m = S.run(q).explain.methods; return m ? m.map(x => x.variant || x.label) : []; };
    const Q = 'rozwiąż x^2 - 5x + 6 = 0', mq = S.run(Q).explain.methods;
    ok('2+3: x² − 5x + 6 — delta i suma i iloczyn', JSON.stringify(meth(Q)) === JSON.stringify(['Delta', 'Suma i iloczyn']), meth(Q));
    const vs = mq && mq[1].steps.find(x => x.formula && x.formula.id === 'wzory-viete');
    ok('2+3: suma i iloczyn — para liczb i dymek z liczbami', !!vs && /⟦/.test(vs.math) && /2 \+ 3 = 5/.test(vs.math) && /2 · 3 = 6/.test(vs.math) && vs.formula.here === 'a = 1, b = −5, c = 6', vs);
    ok('2+3: ta sama odpowiedź, krócej', !!mq && mq[1].steps[mq[1].steps.length - 1].math === mq[0].steps[mq[0].steps.length - 1].math && mq[1].steps.length < mq[0].steps.length, mq && mq.map(m => m.steps.length));
    ok('2+3: x² + x − 12 — ujemny pierwiastek', meth('rozwiąż x^2 + x - 12 = 0').length === 2, meth('rozwiąż x^2 + x - 12 = 0'));
    ok('2+3: bez sumy i iloczynu przy niewymiernych, a ≠ 1 (tam grupowanie), podwójnym', meth('rozwiąż x^2 - 2x - 1 = 0').length === 0 && JSON.stringify(meth('rozwiąż 2x^2 - 6x + 4 = 0')) === JSON.stringify(['Delta', 'Grupowanie']) && meth('rozwiąż x^2 - 4x + 4 = 0').length === 0);
    const C = st('rozwiąż x^3 - 6x^2 + 11x - 6 = 0'), labs = C.map(x => x.label);
    const hi = labs.indexOf('Dzielę schematem Hornera'), h = C[hi];
    ok('2+3: kolejność — pierwiastek, Horner, iloczyn', hi > 0 && labs[hi - 1] === 'Szukam pierwiastka wśród dzielników' && labs[hi + 1] === 'Zapisuję iloczyn', labs);
    ok('2+3: Horner — tekst dzielenia i tabelka', !!h && h.math.replace(/[⟦⟧]/g, '') === '(x³ − 6x² + 11x − 6) : (x − 1) = x² − 5x + 6'
        && JSON.stringify(h.horner) === JSON.stringify({ r: '1', top: ['1', '−6', '11', '−6'], mid: ['', '1', '−5', '6'], bot: ['1', '−5', '6', '0'] }), h);
    ok('2+3: dymek Bezouta przy iloczynie', !!C[hi + 1] && C[hi + 1].formula && C[hi + 1].formula.id === 'bezout' && /⟦\(x − 1\)\(x² − 5x \+ 6\)⟧/.test(C[hi + 1].math), C[hi + 1]);
}

// rozwiąż: wielomian stopnia >= 3 — rozkład jak w szkole obok Hornera (zad. 3)
{
    const hs = q => S.run(q).explain;
    const fid = (q, id) => hs(q).steps.some(x => x.formula && x.formula.id === id);
    ok('x^3-x=0: pierwiastki', text('rozwiąż x^3-x=0') === 'x₁ = −1, x₂ = 0, x₃ = 1', text('rozwiąż x^3-x=0'));
    ok('x^3-x=0: wyłączanie przed nawias', fid('rozwiąż x^3-x=0', 'wylaczanie-przed-nawias'));
    ok('x^4-5x^2+4=0: cztery pierwiastki', text('rozwiąż x^4-5x^2+4=0') === 'x₁ = −2, x₂ = −1, x₃ = 1, x₄ = 2', text('rozwiąż x^4-5x^2+4=0'));
    ok('x^4-5x^2+4=0: podstawienie t', fid('rozwiąż x^4-5x^2+4=0', 'podstawienie-t'));
    ok('x^3-6x^2+11x-6=0: wynik bez zmian', text('rozwiąż x^3-6x^2+11x-6=0') === 'x₁ = 1, x₂ = 2, x₃ = 3');
    ok('x^4-3x^2+1=0: nadal nieobsługiwane', /Jeszcze tego nie/.test(text('rozwiąż x^4-3x^2+1=0')), text('rozwiąż x^4-3x^2+1=0'));
    ok('x^4+x^2-6=0: ±√2', text('rozwiąż x^4+x^2-6=0') === 'x₁ = −√2, x₂ = √2', text('rozwiąż x^4+x^2-6=0'));
    ok('x^4+x^2-6=0: brak rozwiązań rzeczywistych w kroku', S.run('rozwiąż x^4+x^2-6=0').explain.steps.some(x => /brak rozwiązań rzeczywistych/.test(x.math)));
    ['rozwiąż x^3-6x^2+11x-6=0', 'rozwiąż x^4-5x^2+4=0', 'rozwiąż 2x^3-3x^2-2x+3=0'].forEach(q => {
        const m = hs(q).methods;
        ok(q + ': sposoby', !!m && m.map(x => x.variant || x.label).join('|') === 'Zwykły rozkład|Schemat Hornera', m && m.map(x => x.variant || x.label));
        ok(q + ': ten sam ostatni krok', !!m && JSON.stringify(m[0].steps.slice(-1)) === JSON.stringify(m[1].steps.slice(-1)));
    });
}

// uprość ułamek wielomianów: rozkład szkolny, skrócenie, zastrzeżenie dziedziny
{
    const w = (q, want) => ok(q + ' → ' + want, text(q) === want, text(q));
    w('uprość (x^2-4)/(x+2)', 'x − 2 (dla x ≠ −2)');
    w('uprość x/(x^2-x)', '1/(x − 1) (dla x ≠ 0, x ≠ 1)');
    w('uprość (x^2-1)/(2x-2)', '(x + 1)/2 (dla x ≠ 1)');
    w('uprość (x^2-2x+1)/(x^2-1)', '(x − 1)/(x + 1) (dla x ≠ −1, x ≠ 1)');
    w('uprość (x^3+x)/(x^2+1)', 'x');
    ok('(x^2+1)/(x+1): bez zmian, nic się nie skraca', /Jeszcze tego nie/.test(text('uprość (x^2+1)/(x+1)')), text('uprość (x^2+1)/(x+1)'));
    ok('niewymierne zero mianownika: bez zmian', /Jeszcze tego nie/.test(text('uprość (x^2-1)/(x^2-2)')), text('uprość (x^2-1)/(x^2-2)'));
    ok('uprość (x^2-4)/(x+2): kroki', labels('uprość (x^2-4)/(x+2)') === 'Wyrażenie | Rozkładam różnicę kwadratów w liczniku | Zastrzegam dziedzinę | Skracam (x + 2)', labels('uprość (x^2-4)/(x+2)'));
    ok('uprość (x^2-4)/(x+2): wzór w dymku', fm('uprość (x^2-4)/(x+2)', 'roznica-kwadratow'));
    ok('uprość (x+1)/2: bez zmian', text('uprość (x+1)/2') === '(1/2)x + 1/2', text('uprość (x+1)/2'));
}

{
    const w2 = (q, want) => ok(q + ' → ' + want, text(q) === want, text(q));
    const lb = q => labels(q).split(' | ');
    ok('(x^2-1)/(2x-2): wspólny czynnik w mianowniku', lb('uprość (x^2-1)/(2x-2)').includes('Wyłączam wspólny czynnik przed nawias w mianowniku') && st('uprość (x^2-1)/(2x-2)').some(x => x.math === '2x − 2 = ⟦2(x − 1)⟧' && x.formula && x.formula.id === 'wylaczanie-przed-nawias'), labels('uprość (x^2-1)/(2x-2)'));
    ok('(2x+4)/(x^2-4): wspólny czynnik w liczniku', lb('uprość (2x+4)/(x^2-4)').includes('Wyłączam wspólny czynnik przed nawias w liczniku') && st('uprość (2x+4)/(x^2-4)').some(x => x.math === '2x + 4 = ⟦2(x + 2)⟧'), labels('uprość (2x+4)/(x^2-4)'));
    w2('uprość (2x+4)/(x^2-4)', '2/(x − 2) (dla x ≠ −2, x ≠ 2)');
    w2('uprość (x^2-9)/(3-x)', '−(x + 3) (dla x ≠ 3)');
    const m9 = st('uprość (x^2-9)/(3-x)');
    ok('(x^2-9)/(3-x): krok z minusem', m9.some(x => x.label === 'Wyłączam minus przed nawias w mianowniku' && x.math === '3 − x = ⟦−(x − 3)⟧'), m9);
    ok('(x^2-9)/(3-x): dziedzina w zapisie użytkownika', m9.some(x => x.label === 'Zastrzegam dziedzinę' && x.math.startsWith('3 − x ≠ 0')), m9);
    ok('(x^2-9)/(3-x): minus przed całym licznikiem', m9.some(x => /^Skracam/.test(x.label) && x.math.startsWith('−((x − 3)(x + 3))/(x − 3) = ')), m9);
    // wynik równa się oryginałowi w dwóch punktach (tam, gdzie określony)
    const f = {
        '(x^2-4)/(x+2)': x => (x * x - 4) / (x + 2), 'x/(x^2-x)': x => x / (x * x - x), '(x^2-1)/(2x-2)': x => (x * x - 1) / (2 * x - 2),
        '(x^2-5x+6)/(x^2-4)': x => (x * x - 5 * x + 6) / (x * x - 4), '(x^3-x)/(x^2+x)': x => (x ** 3 - x) / (x * x + x),
        '(2x+4)/(x^2-4)': x => (2 * x + 4) / (x * x - 4), '(x^2-9)/(3-x)': x => (x * x - 9) / (3 - x), '(x^2+2x+1)/(x+1)': x => (x * x + 2 * x + 1) / (x + 1)
    };
    const ev = (t, x) => Function('x', 'return ' + t.replace(/ \(dla.*$/, '').replace(/−/g, '-').replace(/(\d|\))(?=[x(])/g, '$1*').replace(/x(?=\()/g, 'x*'))(x); // wynik aplikacji jako wyrażenie JS
    Object.keys(f).forEach(q => {
        const t = text('uprość ' + q);
        ok(q + ' ma wynik z zastrzeżeniem', /\(dla x ≠/.test(t), t);
        [3.5, -7.25].forEach(x => ok(q + ' w x=' + x, Math.abs(f[q](x) - ev(t, x)) < 1e-9, t));
    });
}

// Sprawdzenie obejmuje każdy pierwiastek z odpowiedzi (x⁴ − 5x² + 4: także x = 2)
for (const q of ['rozwiąż x^4-5x^2+4=0', 'rozwiąż x^3-6x^2+11x-6=0']) {
    const s = st(q), chk = (s.find(x => x.label === 'Sprawdzenie') || { math: '' }).math, ans = s.find(x => x.label === 'Odpowiedź').math.split('\n').map(l => l.split(' = ')[1]);
    ok(q + ': Sprawdzenie dla każdego pierwiastka', ans.every(r => chk.split('\n').some(l => l.startsWith('x = ' + r + ':'))), chk);
}

// uprość: nawiasy z liczbami całkowitymi (jak rozkład szkolny), łańcuch kroków bez przeskoków
{
    const w3 = (q, want) => ok(q + ' → ' + want, text(q) === want, text(q));
    const chain = q => { // każdy krok skracania zaczyna się od tego, na czym skończył się poprzedni krok
        const s = st(q), i = s.findIndex(x => /^Skracam/.test(x.label)), prev = s.slice(1, i).filter(x => !/^Zastrzegam/.test(x.label)).map(x => x.math.split(' = ').pop().replace(/[⟦⟧]/g, ''));
        return { s, cancel: s[i], prev };
    };
    w3('uprość (4x^2-1)/(2x-1)', '2x + 1 (dla x ≠ 1/2)');
    ok('(4x^2-1)/(2x-1): Skracam (2x − 1)', st('uprość (4x^2-1)/(2x-1)').some(x => x.label === 'Skracam (2x − 1)'), labels('uprość (4x^2-1)/(2x-1)'));
    w3('uprość (2x^2-x-1)/(x-1)', '2x + 1 (dla x ≠ 1)');
    const c2 = chain('uprość (2x^2-x-1)/(x-1)');
    ok('(2x^2-x-1)/(x-1): skracanie od (2x + 1)(x − 1)/(x − 1)', c2.cancel && c2.cancel.math.startsWith('(2x + 1)(x − 1)/(x − 1) = '), c2.cancel);
    w3('uprość (x-1)/(2x^2-x-1)', '1/(2x + 1) (dla x ≠ −1/2, x ≠ 1)');
    const c4 = chain('uprość (x^2-0.25)/(x-0.5)');
    ok('(x^2-0.25)/(x-0.5): bez (0,25)', !c4.s.some(x => x.math.includes('(0,25)')), c4.s);
    ok('(x^2-0.25)/(x-0.5): skracam (2x − 1)', c4.cancel && c4.cancel.label === 'Skracam (2x − 1)' && c4.cancel.math.startsWith('0,25(2x − 1)(2x + 1)/(0,5(2x − 1)) = '), c4.cancel);
    w3('uprość (x^2-0.25)/(x-0.5)', 'x + 0,5 (dla x ≠ 0,5)');
}

// S150: wyznaczanie niewiadomej z rachunkiem, nie od razu z ułamkiem
ok('S150: 3y = 12 − 2x, potem dzielenie przez 3', S.run('rozwiąż 2x + 3y = 12; 3x - 2y = 5').explain.methods[0].steps.some(x => x.math === '3y = 12 − 2x\ny = (12 − 2x)/3 = ⦃4 − (2/3)x⦄'));
// ── klasa: mniej niewiadomych niż równań (zrzut Mateusza 2026-12-12 21:14: 5 − x = 4; 5 + x = 6 → „Nie rozumiem”) ──
// [EN] rozwiązuję tyle równań, ile niewiadomych, resztę sprawdzam podstawieniem — zgodne: rozwiązanie, sprzeczne: „Brak rozwiązań”
{
    const lin1 = (a, b, x0) => { const c = a * x0 + b; return (a === 1 ? '' : a === -1 ? '-' : a) + 'x' + (b ? (b > 0 ? '+' : '') + b : '') + '=' + c; };
    const lin2 = (a, b, k, x0, y0) => { const c = a * x0 + b * y0 + k; return a + 'x' + (b >= 0 ? '+' : '') + b + 'y' + (k ? (k > 0 ? '+' : '') + k : '') + '=' + c; };
    let n = 0;
    for (const x0 of [-3, 0, 1, 4]) for (const [a1, b1, a2, b2] of [[1, 5, -1, 5], [2, -3, 3, 1], [-1, 0, 4, -7]]) {
        const e1 = lin1(a1, b1, x0), e2 = lin1(a2, b2, x0), sol = 'x = ' + String(x0).replace('-', '−');
        const ok2 = S.run('rozwiąż ' + e1 + '; ' + e2), ok3 = S.run('rozwiąż ' + e1 + '; ' + e2 + '; x=' + x0);
        const bad = S.run('rozwiąż ' + e1 + '; ' + e2.replace(/=(-?\d+)$/, (m, c) => '=' + (+c + 1)));
        ok('mniej niewiadomych: ' + e1 + '; ' + e2 + ' → ' + sol, ok2.text === sol && ok3.text === sol, [ok2.text, ok3.text]);
        ok('mniej niewiadomych sprzeczny: ' + e1 + '; ' + e2 + '+1', bad.text === 'Brak rozwiązań' && !!bad.explain && bad.explain.steps.some(x => /^Sprawdzam x = /.test(x.label) && / ✗$/.test(x.math)), bad.text);
        const st = ok2.explain ? ok2.explain.steps : [];
        ok('mniej niewiadomych: sprawdzenie drugiego równania z dymkiem i odpowiedź na końcu', st.some(x => /^Sprawdzam x = /.test(x.label) && x.formula && x.formula.id === 'sprawdzenie' && / ✓$/.test(x.math)) && !!st.length && st[st.length - 1].final && st[st.length - 1].math === sol, st);
        n++;
    }
    for (const [x0, y0] of [[2, 1], [-1, 3], [0, -2]]) {
        const sys = [lin2(1, 1, 0, x0, y0), lin2(1, -1, 0, x0, y0), lin2(2, 1, 1, x0, y0)].join('; ');
        const r = S.run('rozwiąż ' + sys), sol = 'x = ' + String(x0).replace('-', '−') + ', y = ' + String(y0).replace('-', '−');
        ok('2 niewiadome w 3 równaniach: ' + sys + ' → ' + sol, r.text === sol && !!r.explain && !!r.explain.methods && r.explain.methods.length === 3 && r.explain.methods.every(m => m.steps.some(x => /w trzecim równaniu/.test(x.label))), r.text);
        const rb = S.run('rozwiąż ' + sys.replace(/=(-?\d+)$/, (m, c) => '=' + (+c + 2)));
        ok('2 niewiadome w 3 równaniach, sprzeczny: ' + sys, rb.text === 'Brak rozwiązań', rb.text);
    }
    ok('mniej niewiadomych: równanie tożsamościowe i trzy razy to samo', S.run('rozwiąż 5=5; x=2').text === 'x = 2' && S.run('rozwiąż x=1; x=1; x=1').text === 'x = 1');
    ok('układ kwadratowy bez zmian (2 × 2, sprzeczny, nieoznaczony)', S.run('rozwiąż x+y=3; x-y=1').text === 'x = 2, y = 1' && S.run('rozwiąż x+y=3; x+y=4').text === 'Brak rozwiązań' && /^Nieskończenie wiele/.test(S.run('rozwiąż x+y=3; 2x+2y=6').text));
    // [EN] równanie nieliniowe w układzie (zrzut 22:12: x² + 2 = 6; x + 2 = 0 → „Nie rozumiem”): liniowe rozwiązuję, nieliniowe sprawdzam;
    //      bez liniowego — każdy wynik pierwszego równania sprawdzony w reszcie (zostają te, które pasują wszędzie)
    for (const [q, want] of [['x^2+2=6; x+2=0', 'x = −2'], ['x+2=0; x^2+2=6', 'x = −2'], ['x^2=4; x^3=8', 'x = 2'], ['x^2=4; x^3=-8', 'x = −2'],
        ['x^2=4; x^2=4', 'x₁ = −2, x₂ = 2'], ['x^2=4; x^3=1', 'Brak rozwiązań'], ['x^2=2; x+1=0', 'Brak rozwiązań'], ['x^2+y^2=25; x+y=7; x-y=1', 'x = 4, y = 3']]) {
        const r = S.run('rozwiąż ' + q);
        ok('układ z równaniem nieliniowym: ' + q + ' → ' + want, r.text === want && !!r.explain && r.explain.steps.some(x => /^Sprawdzam /.test(x.label)), r.text);
    }
    { const r = S.run('rozwiąż x^2=4; x^3=8'), cs = r.explain.steps.filter(x => /^Sprawdzam /.test(x.label));
      ok('każdy kandydat ma swoje sprawdzenie (✗ i ✓)', cs.length === 2 && / ✗$/.test(cs[0].math) && / ✓$/.test(cs[1].math), cs.map(x => x.math)); }
    ok('mniej niewiadomych: wygenerowano przypadki', n === 12, n);
}

// ── klasa: rozdzielnia układów (zrzut 22:12 i mapa luk 2026-12-12): 2–6 wierszy, równania i nierówności, nigdy null ──
{
    const m = (n) => String(n).replace('-', '−');
    // [EN] przyczyna u źródła: układ nie może wrócić jako null (w polu „Nie rozumiem”) — wynik albo uczciwe „Jeszcze tego nie rozwiążę”
    const SHAPES = ['x+y=3; x-y=1', 'x>1; x<3', 'x^2=4; x>0', 'x+y=3; x-y=1; 2x+y=5; x+2y=4', 'a+b+c+d=10; a-b=-1; c-d=-1; a+c=4',
        'x^2+y^2=25; x^2-y^2=7', 'x+y>1; x-y<2', 'x^2=2; x^3=2', 'x+y+z=6; x-y=0', 'x≤2; x≥0; x≠1', 'x>0; x<5; 2x>4; x^2<16; x≥3; x<4',
        'x+1=3; 2x=4; x-2=0; 3x=6; x=2; 5x=10', 'x^2=4; x+2=0; 2x=-4; x<0; x≠1; x>-3'];
    for (const q of SHAPES) {
        const r = S.run('rozwiąż ' + q);
        ok('układ nigdy null: ' + q, !!r && typeof r.text === 'string' && r.text.length > 0, r && r.text);
        // [EN] do 6 wierszy: każdy krok ma pełny opis (liczebnik „w czwartym…szóstym” — kiedyś „w undefined równaniu”)
        const bad = r && r.explain ? r.explain.steps.filter(st => /undefined|NaN/.test(st.label + ' ' + (st.math || ''))) : [];
        ok('układ bez „undefined” w krokach: ' + q, bad.length === 0, bad.map(st => st.label));
    }
    // [EN] nierówności z jedną niewiadomą: każda osobno, część wspólna przedziałów (z domknięciem tylko, gdy punkt jest w obu)
    for (const [a, b] of [[-3, 2], [0, 5], [1, 4]]) {
        const lin = (k, c, rel) => k + 'x' + (k * c ? '' : '') + rel + (k * c); // kx ⋚ k·c ⇒ x ⋚ c
        ok('nierówności (' + a + ', ' + b + ')', S.run('rozwiąż x>' + a + '; x<' + b).text === 'x ∈ (' + m(a) + ', ' + m(b) + ')', S.run('rozwiąż x>' + a + '; x<' + b).text);
        ok('nierówności ⟨' + a + ', ' + b + '⟩', S.run('rozwiąż x≥' + a + '; x≤' + b).text === 'x ∈ ⟨' + m(a) + ', ' + m(b) + '⟩', S.run('rozwiąż x≥' + a + '; x≤' + b).text);
        ok('nierówności ⟨' + a + ', ' + b + ')', S.run('rozwiąż ' + lin(2, a, '≥') + '; ' + lin(3, b, '<')).text === 'x ∈ ⟨' + m(a) + ', ' + m(b) + ')', S.run('rozwiąż ' + lin(2, a, '≥') + '; ' + lin(3, b, '<')).text);
        ok('nierówności rozłączne → ∅', S.run('rozwiąż x>' + b + '; x<' + a).text === 'x ∈ ∅', S.run('rozwiąż x>' + b + '; x<' + a).text);
        ok('punkt wspólny → {a}', S.run('rozwiąż x≥' + a + '; x≤' + a).text === 'x ∈ {' + m(a) + '}', S.run('rozwiąż x≥' + a + '; x≤' + a).text);
    }
    { const r = S.run('rozwiąż 2x+1>3; x-4<0'), cw = r.explain.steps.find(x => x.label === 'Część wspólna zbiorów');
      ok('część wspólna z hasłem i zbiorami obu nierówności', !!cw && cw.formula && cw.formula.id === 'czesc-wspolna' && cw.math === '(1, +∞) ∩ (−∞, 4) = (1, 4)', cw); }
    ok('nierówność kwadratowa w układzie', S.run('rozwiąż x^2<4; x>0').text === 'x ∈ (0, 2)' && S.run('rozwiąż x^2>4; x<5').text === 'x ∈ (−∞, −2) ∪ (2, 5)', [S.run('rozwiąż x^2<4; x>0').text, S.run('rozwiąż x^2>4; x<5').text]);
    // [EN] równanie + nierówność: równanie daje kandydatów, nierówność je sprawdza (✓/✗)
    for (const c of [1, 2, 5]) {
        ok('x² = ' + c * c + ', x > 0 → x = ' + c, S.run('rozwiąż x^2=' + c * c + '; x>0').text === 'x = ' + c, S.run('rozwiąż x^2=' + c * c + '; x>0').text);
        ok('x² = ' + c * c + ', x < 0 → x = −' + c, S.run('rozwiąż x^2=' + c * c + '; x<0').text === 'x = −' + c, S.run('rozwiąż x^2=' + c * c + '; x<0').text);
        ok('x² = ' + c * c + ', x > ' + c + ' → brak', S.run('rozwiąż x^2=' + c * c + '; x>' + c).text === 'Brak rozwiązań', S.run('rozwiąż x^2=' + c * c + '; x>' + c).text);
    }
    { const r = S.run('rozwiąż x^2=4; x>0'), cs = r.explain.steps.filter(x => /^Sprawdzam x = .* nierówności$/.test(x.label));
      ok('każdy kandydat sprawdzony w nierówności (✗ dla −2, ✓ dla 2), bez „(−2) = −2”', cs.length === 2 && cs[0].math === 'L = −2,  P = 0,  L > P ✗' && / ✓$/.test(cs[1].math), cs.map(x => x.math)); }
    ok('dwa równania + nierówność', S.run('rozwiąż x^2=4; x^3=8; x>0').text === 'x = 2', S.run('rozwiąż x^2=4; x^3=8; x>0').text);
    ok('4 równania z 2 niewiadomymi', S.run('rozwiąż x+y=3; x-y=1; 2x+y=5; x+2y=4').text === 'x = 2, y = 1' && S.run('rozwiąż x+y=3; x-y=1; 2x+y=5; x+2y=5').text === 'Brak rozwiązań');
    ok('≠ w układzie: zbiór ℝ bez pierwiastków, kandydat sprawdzany L ≠ P', S.run('rozwiąż x≤2; x≥0; x≠1').text === 'x ∈ ⟨0, 1) ∪ (1, 2⟩' && S.run('rozwiąż x^2=4; x≠2').text === 'x = −2' && S.run('rozwiąż x^2≠4; x≥0').text === 'x ∈ ⟨0, 2) ∪ (2, +∞)', [S.run('rozwiąż x≤2; x≥0; x≠1').text, S.run('rozwiąż x^2=4; x≠2').text]);
    ok('przecinek przed nierównością dzieli wiersze', S.run('rozwiąż x>1, x<3').text === 'x ∈ (1, 3)', S.run('rozwiąż x>1, x<3').text);
}

// ── paczka B: układ 3×3 metodą Gaussa i podstawienie t ──
{
    const T = q => { const r = S.run(q); return r && r.text; }, L = q => S.run(q).explain.steps;
    ok('gauss: x + y + z = 6, x − y + z = 2, x + y − z = 0', T('rozwiąż x+y+z=6, x-y+z=2, x+y-z=0') === 'x = 1, y = 2, z = 3', T('rozwiąż x+y+z=6, x-y+z=2, x+y-z=0'));
    ok('gauss: II − I i III − I', L('rozwiąż x+y+z=6, x-y+z=2, x+y-z=0').some(x => x.label === 'Usuwam x z równań II i III' && x.math === 'II − I:  −2y = −4\nIII − I:  −2z = −6'));
    ok('gauss: mnożenie bez ułamków (2 · II + 3 · I)', T('rozwiąż 2x + y - z = 8, -3x - y + 2z = -11, -2x + y + 2z = -3') === 'x = 2, y = 3, z = −1'
        && L('rozwiąż 2x + y - z = 8, -3x - y + 2z = -11, -2x + y + 2z = -3').some(x => x.math === '2 · II:  −6x − 2y + 4z = −22\n3 · I:  6x + 3y − 3z = 24\n2 · II + 3 · I:  y + z = 2\nIII + I:  2y + z = 5'));
    ok('gauss: zamiana kolejności, gdy brak x w pierwszym', T('rozwiąż y+z=3, x+z=2, x+y=1') === 'x = 0, y = 1, z = 2' && L('rozwiąż y+z=3, x+z=2, x+y=1').some(x => x.label === 'Zamieniam kolejność równań'));
    ok('podstawienie t: 4^x − 3 · 2^x + 2 = 0', T('rozwiąż 4^x - 3*2^x + 2 = 0') === 'x₁ = 0, x₂ = 1', T('rozwiąż 4^x - 3*2^x + 2 = 0'));
    ok('podstawienie t: ujemne t odpada', T('rozwiąż 4^x + 2^x - 6 = 0') === 'x = 1' && L('rozwiąż 4^x + 2^x - 6 = 0').some(x => x.label === 'Odrzucam t spoza warunku t > 0'));
    ok('podstawienie t: 2^(x+1) = 2 · 2^x', T('rozwiąż 2^(x+1) + 2^x = 12') === 'x = 2', T('rozwiąż 2^(x+1) + 2^x = 12'));
    ok('podstawienie t: 4^x = 2^(x+3) dalej wspólną podstawą', !L('rozwiąż 4^x = 2^(x+3)').some(x => /^Podstawiam/.test(x.label)));
    ok('podstawienie t: 2sin²x − sin x − 1 = 0', T('rozwiąż 2sin(x)^2 - sin(x) - 1 = 0') === 'x = −π/6 + 2kπ lub x = 7π/6 + 2kπ lub x = π/2 + 2kπ, k ∈ ℤ', T('rozwiąż 2sin(x)^2 - sin(x) - 1 = 0'));
    ok('podstawienie t: π − (−π/6) w nawiasie', L('rozwiąż 2sin(x)^2 - sin(x) - 1 = 0').some(x => x.math.startsWith('π − (−π/6) = 7π/6')));
    ok('podstawienie t: tg²x = 3', T('rozwiąż tg(x)^2 = 3') === 'x = −π/3 + kπ lub x = π/3 + kπ, k ∈ ℤ', T('rozwiąż tg(x)^2 = 3'));
    ok('podstawienie t: sin²x = 4 bez rozwiązań', T('rozwiąż sin(x)^2 = 4') === 'Brak rozwiązań', T('rozwiąż sin(x)^2 = 4'));
}

ok('S147: układ — 2 · 3 + 3 · 2 = 6 + 6 = 12', S.run('rozwiąż 2x + 3y = 12; 3x - 2y = 5').explain.methods[0].steps.some(x => x.label === 'Sprawdzenie' && x.math.startsWith('2 · 3 + 3 · 2 = 6 + 6 = 12 ✓')));
ok('S151: |x − 2| = 3 — każdy przypadek z rachunkiem', S.run('rozwiąż |x-2| = 3').explain.steps.some(x => x.math === 'x − 2 = 3  →  x = 3 + 2 = 5\nx − 2 = −3  →  x = −3 + 2 = −1'));
ok('S151: |x − 2| < 3 — dodaję 2 do trzech części', S.run('rozwiąż |x-2| < 3').explain.steps.some(x => x.math === '−3 + 2 < x < 3 + 2\n−1 < x < 5'));
// gauss: po zamianie II′ z III′ nazwa idzie za równaniem (było „Wyliczam z z równania III′” dla nowego II′)
{
    const st = S.run('rozwiąż x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2').explain.steps, lab = st.map(x => x.label);
    ok('gauss: nowe II′ to II″, a III′ zostaje III′', lab.includes('Usuwam y z równania II′') && lab.includes('Wyliczam z z równania II″') && lab.includes('Wstawiam z = 3 do równania III′'), lab);
}
// ── partia 2026-11-28 wieczór: S149, S153, S128, S152 ──
{
    const cr = S.run('rozwiąż 2x + 3y = 7, x - y = 1').explain.methods[2].steps.map(x => x.math);
    ok('S149: W z tabelką', cr.includes('W = |a₁ b₁; a₂ b₂| = |2 3; 1 −1| = 2 · (−1) − 1 · 3 = −2 − 3 = −5'), cr);
    ok('S149: Wx i Wy z tabelką', cr.includes('c₁ = 7,  c₂ = 1\nWx = |c₁ b₁; c₂ b₂| = |7 3; 1 −1| = 7 · (−1) − 1 · 3 = −7 − 3 = −10\nWy = |a₁ c₁; a₂ c₂| = |2 7; 1 1| = 2 · 1 − 1 · 7 = 2 − 7 = −5'), cr);
    const q = 'rozwiąż x + y + z = 6, x - y + z = 2, 2x + y - z = 1', st = S.run(q).explain.steps, lab = st.map(x => x.label);
    ok('S153: równanie z jedną niewiadomą liczone od razu', !lab.some(l => /^Usuwam y/.test(l)) && st.some(x => x.label === 'Wyliczam y z równania II′' && x.math === 'y = −4/(−2) = 2')
        && st.some(x => x.label === 'Wstawiam y = 2 do równania III′' && x.math === '−2 − 3z = −11') && st.some(x => x.label === 'Wstawiam y = 2, z = 3 do równania I') && S.run(q).text === 'x = 1, y = 2, z = 3', st.map(x => x.label + ': ' + x.math));
    ok('S153: samotne y w III′', S.run('rozwiąż x + y + z = 6, 2x + y - z = 1, x - y + z = 2').text === 'x = 1, y = 2, z = 3' && S.run('rozwiąż x + y + z = 6, 2x + y - z = 1, x - y + z = 2').explain.steps.some(x => x.label === 'Wyliczam y z równania III′'));
    ok('S128: −x + 3 = −(x − 3) widoczne', S.run('rozłóż x^3 - 3x^2 - x + 3').explain.steps.some(x => x.math.startsWith('−x + 3 = −(x − 3)\n')));
    const d = S.run('rozwiąż x^3=8').explain.steps;
    ok('S152: delta ujemna dotyczy czynnika', d.some(x => x.label === 'Delta ujemna: ten czynnik nie daje rozwiązań'), d.map(x => x.label));
    ok('S152: całe równanie bez zmian', S.run('rozwiąż x^2 + 2x + 4 = 0').explain.steps.some(x => x.label === 'Delta ujemna: brak rozwiązań'));
}
// ── słaby uczeń 2026-11-28 wieczór: Gauss ──
{
    const W = require(require('path').join(__dirname, '..', 'js', 'step-why.js'));
    const why = (q, re) => { const e = S.run(q).explain, i = e.steps.findIndex(x => re.test(x.label)); return W.whyFor(e.steps[i], e.title, e, i); };
    ok('S154: układ schodkowy z nazwami równań', S.run('rozwiąż x + y + z = 6, x - y + z = 2, 2x + y - z = 1').explain.steps.some(x => x.math === 'I:  x + y + z = 6\nIII′:  −y − 3z = −11\nII′:  −2y = −4')
        && S.run('rozwiąż x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2').explain.steps.some(x => x.math === 'I:  x + y + z = 6\nIII′:  y − 2z = −4\nII″:  −7z = −21'));
    ok('S155: zamiana, bo w pierwszym nie ma x', /nie ma tej niewiadomej/.test(why('rozwiąż y+z=3, x+z=2, x+y=1', /^Zamieniam/)), why('rozwiąż y+z=3, x+z=2, x+y=1', /^Zamieniam/));
    ok('S155: zamiana, bo łatwiejsza liczba', /bez ułamków/.test(why('rozwiąż 2x + y + z = 7, x - y + z = 2, 3x + y - z = 2', /^Zamieniam/)), why('rozwiąż 2x + y + z = 7, x - y + z = 2, 3x + y - z = 2', /^Zamieniam/));
}
// ── S158, S160, S161, S162 ──
{
    const M = (q, i) => (i == null ? S.run(q).explain.steps : S.run(q).explain.methods[i].steps), has = (st, m) => st.some(x => x.math === m || x.math.split('\n').includes(m));
    const g = M('rozwiąż x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2');
    ok('S158: 2 · I z tym samym znakiem co w „II − 2 · I”', has(g, '2 · I:  2x + 2y + 2z = 12') && !g.some(x => x.math.includes('−2 · I:')), g[1].math);
    ok('S160: 4ˣ = (2²)ˣ = (2ˣ)²', M('rozwiąż 4^x - 3*2^x + 2 = 0')[1].math.startsWith('4^x = (2²)^x = 2^(2x) = ⟦(2^x)²⟧'), M('rozwiąż 4^x - 3*2^x + 2 = 0')[1].math);
    const f = 'rozwiąż x/2 + y/3 = 2, x - y = 1', d = 'rozwiąż 0.5x + y = 2, x - 1.5y = 1';
    ok('S161: (1/2)x w podstawieniu', has(M(f, 0), '⟦(1/2)x + (1/3)⦃(x − 1)⦄⟧ = 2'), M(f, 0).map(x => x.math));
    ok('S161: 1/2 · 14/5 + (1/3)y', has(M(f, 1), '1/2 · 14/5 + (1/3)y = 2'), M(f, 1).map(x => x.math));
    ok('S161: dzielenie ułamków rozpisane', has(M(f, 1), 'x = (7/3) : (5/6) = 7/3 · 6/5 = 42/15 = 14/5'), M(f, 1).map(x => x.math));
    ok('S161: Cramer z ułamkami', has(M(f, 2), 'x = (−7/3) : (−5/6) = (7/3) : (5/6) = 7/3 · 6/5 = 42/15 = 14/5') && has(M(f, 2), 'y = (−3/2) : (−5/6) = (3/2) : (5/6) = 3/2 · 6/5 = 18/10 = 9/5'), M(f, 2).map(x => x.math));
    ok('S166: y = 14/5 − 5/5 przy wstawianiu', has(M(f, 0), 'y = (14/5) − 1 = 14/5 − 5/5 = 9/5'), M(f, 0).map(x => x.math));
    ok('S161: dziesiętne przez ułamki', has(M(d, 1), 'x = 4/1,75 = 4 : 1,75 = 4 : (7/4) = 4 · 4/7 = 16/7') && has(M(d, 2), 'x = −4/(−1,75) = 4/1,75 = 4 : 1,75 = 4 : (7/4) = 4 · 4/7 = 16/7'), M(d, 2).map(x => x.math));
    ok('S161: 1,75 = 7/4 przed mnożeniem', has(M(d, 0), '1,75 = 7/4, więc mnożę przez 4/7'), M(d, 0).map(x => x.math));
    ok('S161: całkowite bez zmian', has(M('rozwiąż 2x + 3y = 7, x - y = 1', 2), 'x = −10/(−5) = 2'));
    ok('S161: x/2 → (1/2)x to nie przenoszenie', M(f, 0)[1].label === 'Zapisuję ułamki przy niewiadomych jako liczby' && M(f, 0)[1].formula.id === 'liczba-przy-x' && S.run('rozwiąż x = 2y, x + y = 9').explain.steps[1].label === 'Porządkuję równania', M(f, 0)[1]);
    ok('S162: trzy nawiasy → hasło o wielomianie', M('rozłóż x^3 - 3x^2 - x + 3').pop().formula.id === 'skladanie-rozkladu' && M('rozłóż 2x^2-8').pop().formula.id === 'postac-iloczynowa');
}
// ── S152: trygonometria ──
{
    const W = require(require('path').join(__dirname, '..', 'js', 'step-why.js'));
    const E = q => S.run(q).explain, whys = (q, re) => E(q).steps.map((x, i) => re.test(x.label) ? W.whyFor(x, E(q).title, E(q), i) : '').filter(Boolean), M = q => E(q).steps.map(x => x.math);
    ok('S152: kąt w stopniach', /45°/.test(whys('rozwiąż cos(x) = sqrt(2)/2', /tablicy/)[0]), whys('rozwiąż cos(x) = sqrt(2)/2', /tablicy/));
    ok('S152: sin(−π/6) = −sin(π/6)', M('rozwiąż sin(x) = -1/2').includes('⟦sin(−π/6)⟧ = −sin(π/6) = −1/2'), M('rozwiąż sin(x) = -1/2'));
    ok('S152: cos(2π/3) = −cos(π/3)', M('rozwiąż cos(x) = -1/2').includes('⟦cos(2π/3)⟧ = cos(π − π/3) = −cos(π/3) = −1/2'), M('rozwiąż cos(x) = -1/2'));
    ok('S152: tg(−π/3) = −tg(π/3)', M('rozwiąż tg(x) = -sqrt(3)').includes('⟦tg(−π/3)⟧ = −tg(π/3) = −√3'), M('rozwiąż tg(x) = -sqrt(3)'));
    ok('S152: okres π przy cos x = 0', /π\/2|frac\{\\pi\}\{2\}/.test(whys('rozwiąż cos(x) = 0', /wszystkie/)[0]) && /zerem/.test(whys('rozwiąż cos(x) = 0', /wszystkie/)[0]), whys('rozwiąż cos(x) = 0', /wszystkie/));
    ok('S152: jedna seria przy sin x = 1', /raz/.test(whys('rozwiąż sin(x) = 1', /wszystkie/)[0]), whys('rozwiąż sin(x) = 1', /wszystkie/));
}
// ── S165: uczeń 2026-11-28 noc ──
{
    const W = require(require('path').join(__dirname, '..', 'js', 'step-why.js'));
    const E = q => S.run(q).explain, M = q => E(q).steps.map(x => x.math), w = (q, re) => { const e = E(q), i = e.steps.findIndex(x => re.test(x.label)); return W.whyFor(e.steps[i], e.title, e, i); };
    ok('S165: cos(π) = −1 wprost', M('rozwiąż cos(x) = -1').includes('⟦cos(π)⟧ = −1'), M('rozwiąż cos(x) = -1'));
    ok('S165: reguła kąta ujemnego w zdaniu', /sin\(-\\alpha\)=-\\sin\\alpha/.test(w('rozwiąż sin(x) = -1/2', /tablicy/)) && /cos\(\\pi-\\alpha\)=-\\cos\\alpha/.test(w('rozwiąż cos(x) = -1/2', /tablicy/)), [w('rozwiąż sin(x) = -1/2', /tablicy/), w('rozwiąż cos(x) = -1/2', /tablicy/)]);
    const second = E('rozłóż x^2-0.25').methods[1].steps;
    ok('S165: 0,25(2x − 1)(2x + 1) bez hasła o (x − x₁)', second.find(x => x.label === 'Składam całość').formula.id === 'skladanie-rozkladu', second.map(x => x.formula));
    ok('S165: mnożenie liczb to nie opuszczanie nawiasów', E('rozwiąż x/2 + y/3 = 2, x - y = 1').methods[1].steps.some(x => x.label === 'Mnożę obie strony przez 15' && /21 \+ 5y = 30$/.test(x.math)) && !E('rozwiąż x/2 + y/3 = 2, x - y = 1').methods[1].steps.some(x => x.label === 'Opuszczam nawiasy'), E('rozwiąż x/2 + y/3 = 2, x - y = 1').methods[1].steps.map(x => x.label));
    ok('S165: 0,25 = 0,5 · 0,5', second[second.length - 1].math.includes('\n↳1 0,25 = 0,5 · 0,5\n'), second[second.length - 1].math);
}
// ── S167: pary kolorów tam, gdzie fragment przechodzi do następnego kroku ──
{
    const M = q => S.run(q).explain.steps.map(x => x.math);
    ok('S167: liczniki w tych samych kolorach co rozszerzone ułamki', M('kroki 1/2 + 1/3').includes('⦃3/6⦄ + ⦅2/6⦆ = (⦃3⦄ + ⦅2⦆)/6 = 5/6'), M('kroki 1/2 + 1/3'));
    ok('S167: grupowanie — pary w dwóch kolorach', M('rozłóż x^3 - 2x^2 + x - 2').includes('x³ − 2x² + x − 2 = ⦃(x³ − 2x²)⦄ + ⦅(x − 2)⦆ = ⟦⦃x²(x − 2)⦄ ⦅+ 1 · (x − 2)⦆⟧'), M('rozłóż x^3 - 2x^2 + x - 2'));
    ok('S167: grupowanie z minusem', M('rozłóż x^3 - 3x^2 - x + 3').some(m => m.endsWith('= ⦃(x³ − 3x²)⦄ − ⦅(x − 3)⦆ = ⟦⦃x²(x − 3)⦄ ⦅− 1 · (x − 3)⦆⟧')), M('rozłóż x^3 - 3x^2 - x + 3'));
    ok('S167: podstawianie — wyznaczone wyrażenie w kolorze', M('rozwiąż x + 2y = 5, 3x - y = 1').includes('x = ⦃5 − 2y⦄') && M('rozwiąż x + 2y = 5, 3x - y = 1').includes('⟦3⦃(5 − 2y)⦄ − y⟧ = 1'), M('rozwiąż x + 2y = 5, 3x - y = 1'));
    ok('S167: wyniki bez zmian', S.run('kroki 1/2 + 1/3').text === '5/6' && S.run('rozwiąż x + 2y = 5, 3x - y = 1').text === 'x = 1, y = 2');
}
// ── partia 3 (2026-11-29) ──
{
    const st = q => S.run(q).explain.steps, op = q => st(q).find(x => x.label === 'Opuszczam nawiasy');
    ok('S118: (x − 3)² najpierw jako (x − 3)(x − 3)', (op('rozwiąż (x-3)^2=4') || {}).math === '(x − 3)(x − 3) = 4\nx² − 3x − 3x + 9 = 4', op('rozwiąż (x-3)^2=4'));
    ok('S118: bez kwadratu bez zmian', !/\n/.test((op('rozwiąż 2(x+1)=6') || { math: '' }).math), op('rozwiąż 2(x+1)=6'));
    ok('S118: wynik bez zmian', S.run('rozwiąż (x-3)^2=4').text === S.run('rozwiąż x^2-6x+5=0').text, S.run('rozwiąż (x-3)^2=4').text);
}
// rozłóż trójmianu: suma i iloczyn albo delta (2026-12-02)
{
    for (const [q, out] of [['rozłóż x^2-5x+6', '(x − 2)(x − 3)'], ['rozłóż x^3-5x^2+6x', 'x(x − 2)(x − 3)']]) {
        const r = S.run(q), m = r.explain.methods || [];
        ok('RZ1: ' + q + ' — dwa sposoby, ten sam wynik', r.text === out && m.map(x => x.label).join('|') === 'Suma i iloczyn|Delta'
            && m[1].steps.some(x => x.label === 'Liczę deltę') && !m[1].steps.some(x => x.formula && x.formula.id === 'wzory-viete'), m.map(x => x.label));
    }
    ok('RZ1: 2x² − 3x + 1 — tylko delta (Viète tylko przy a = 1)', !S.run('rozłóż 2x^2-3x+1').explain.methods);
}
// Paczka 1: abs(...) w równaniach i nierównościach (spójność z klawiszem |□|)
{
    const rb = q => { const r = S.runBare(q); return r && r.text; };
    ok('abs(x-2) = 5 daje ten sam wynik co |x-2| = 5', rb('abs(x-2)=5') === rb('|x-2|=5') && rb('abs(x-2)=5') === 'x₁ = −3, x₂ = 7', rb('abs(x-2)=5'));
    ok('abs(x-2) <= 3 daje ten sam wynik co |x-2| <= 3', rb('abs(x-2)<=3') === rb('|x-2|<=3') && rb('abs(x-2)<=3') === 'x ∈ ⟨−1, 5⟩', rb('abs(x-2)<=3'));
    ok('rozwiąż abs(2x+1) = 7', text('rozwiąż abs(2x+1) = 7') === 'x₁ = −4, x₂ = 3', text('rozwiąż abs(2x+1) = 7'));
}
// Paczka 2: indeksy dolne w równaniach, układach i ciągach (w tym wzór Fibonacciego)
{
    const rb = q => { const r = S.runBare(q); return r && r.text; };
    ok('równanie z a_1: 2a_1 + 4 = 10 → a₁ = 3', rb('2a_1 + 4 = 10') === 'a₁ = 3', rb('2a_1 + 4 = 10'));
    ok('równanie z a₁ (Unicode): 2a₁ + 4 = 10 → a₁ = 3', rb('2a₁ + 4 = 10') === 'a₁ = 3', rb('2a₁ + 4 = 10'));
    ok('układ z a_1 i r: a_1 + r = 5; a_1 + 3r = 11', rb('a_1 + r = 5; a_1 + 3r = 11') === 'a₁ = 2, r = 3', rb('a_1 + r = 5; a_1 + 3r = 11'));
    ok('nierówność z x_1: x_1^2 - 4 <= 0', rb('x_1^2 - 4 <= 0') === 'x₁ ∈ ⟨−2, 2⟩', rb('x_1^2 - 4 <= 0'));
    ok('gołe a_1 = 3 to już odpowiedź (null)', rb('a_1 = 3') === null, rb('a_1 = 3'));
    ok('ciąg a_n = 2n + 1 → pierwsze 5 wyrazów', rb('a_n = 2n + 1') === 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11', rb('a_n = 2n + 1'));
    ok('ciąg wymierny a_n = (2n+1)/(n+1)', rb('a_n = (2n+1)/(n+1)') === 'a₁ = 3/2, a₂ = 5/3, a₃ = 7/4, a₄ = 9/5, a₅ = 11/6', rb('a_n = (2n+1)/(n+1)'));
    const fibQ = 'a_n=1/sqrt(5)(((1+sqrt(5))/2)^n-((1-sqrt(5))/2)^n)';
    ok('ciąg Fibonacciego ze zrzutu → a₁=1, a₂=1, a₃=2, a₄=3, a₅=5', rb(fibQ) === 'a₁ = 1, a₂ = 1, a₃ = 2, a₄ = 3, a₅ = 5', rb(fibQ));
}
// Paczka 3: kombinatoryka (C, V, P, n po k), suma sigma Σ, rozpoznawanie ciągu z wyrazów
{
    const T = q => { const r = S.run(q); return r && r.text; };
    // Kombinatoryka
    ok('C(5; 2) = 10', T('C(5; 2)') === '10' && S.run('C(5; 2)').value === 10, T('C(5; 2)'));
    ok('binom(6; 3) = 20', T('binom(6; 3)') === '20', T('binom(6; 3)'));
    ok('5 po 2 = 10', T('5 po 2') === '10', T('5 po 2'));
    ok('C(10; 0) = 1 i C(10; 10) = 1', T('C(10; 0)') === '1' && T('C(10; 10)') === '1', [T('C(10; 0)'), T('C(10; 10)')]);
    ok('C(60; 30) dokładny BigInt', T('C(60; 30)') === '118264581564861424', T('C(60; 30)'));
    ok('V(5; 2) = 20', T('V(5; 2)') === '20', T('V(5; 2)'));
    ok('P(5) = 120', T('P(5)') === '120', T('P(5)'));
    ok('P(0) = 1', T('P(0)') === '1', T('P(0)'));
    // Suma sigma
    ok('Σ(k=1..5) k^2 = 55', T('Σ(k=1..5) k^2') === '55' && S.run('Σ(k=1..5) k^2').value === 55, T('Σ(k=1..5) k^2'));
    ok('sigma(k=1..4) 1/k = 25/12', T('sigma(k=1..4) 1/k') === '25/12', T('sigma(k=1..4) 1/k'));
    ok('Σ(k=0..4) 2^k = 31', T('Σ(k=0..4) 2^k') === '31', T('Σ(k=0..4) 2^k'));
    ok('Σ(k=1..n) k = n(n + 1)/2', T('Σ(k=1..n) k') === 'n(n + 1)/2', T('Σ(k=1..n) k'));
    ok('Σ(k=1..n) k^2 = n(n + 1)(2n + 1)/6', T('Σ(k=1..n) k^2') === 'n(n + 1)(2n + 1)/6', T('Σ(k=1..n) k^2'));
    ok('Σ(k=1..n) (2k + 1) = n² + 2n', T('Σ(k=1..n) (2k + 1)') === 'n² + 2n', T('Σ(k=1..n) (2k + 1)'));
    // Audyt #90: suma sigma bez nawiasów wokół zakresu
    ok('#90 Σ k=1..10 k² = 385', T('Σ k=1..10 k²') === '385' && S.run('Σ k=1..10 k²').value === 385, T('Σ k=1..10 k²'));
    ok('#90 sigma k=1..n k = n(n + 1)/2', T('sigma k=1..n k') === 'n(n + 1)/2', T('sigma k=1..n k'));
    // Rozpoznawanie ciągu z wyrazów
    ok('ciąg arytmetyczny 2; 5; 8; 11', T('ciąg 2; 5; 8; 11') === 'aₙ = 3n − 1, kolejny: 14', T('ciąg 2; 5; 8; 11'));
    ok('ciąg arytmetyczny z przecinkami ze spacją: 10, 7, 4, 1', T('ciąg 10, 7, 4, 1') === 'aₙ = −3n + 13, kolejny: −2', T('ciąg 10, 7, 4, 1'));
    ok('ciąg geometryczny 3; 6; 12; 24', T('ciąg 3; 6; 12; 24') === 'aₙ = 3 · 2^(n − 1), kolejny: 48', T('ciąg 3; 6; 12; 24'));
    ok('ciąg kwadratowy 1; 4; 9; 16', T('ciąg 1; 4; 9; 16') === 'aₙ = n², kolejny: 25', T('ciąg 1; 4; 9; 16'));
    ok('ciąg Fibonacciego 1; 1; 2; 3; 5', T('ciąg 1; 1; 2; 3; 5') === 'aₙ = a_(n − 1) + a_(n − 2), kolejny: 8', T('ciąg 1; 1; 2; 3; 5'));
    // wykład AIE: monotoniczność (znak aₙ₊₁ − aₙ), ograniczoność, ciąg z ułamków, liczby pierwsze, φ
    { const r = S.run('monotoniczność (2n+5)/(3n+1)'), all = r.explain.steps.map(x => x.math).join('\n');
      ok('AIE: (2n+5)/(3n+1) malejący, różnica −13/((3n + 4)(3n + 1))', r.text.startsWith('ciąg malejący') && all.includes('= −13/((3n + 4)(3n + 1))'), all); }
    ok('AIE: n/(2n+1) rosnący (bez modułu granic)', T('ograniczoność n/(2n+1)') === 'ciąg rosnący', T('ograniczoność n/(2n+1)'));
    ok('monotoniczność n² − 5n: rosnący od n = 3', T('monotoniczność n^2-5n') === 'ciąg rosnący od n = 3', T('monotoniczność n^2-5n'));
    ok('monotoniczność (n−10)²: rosnący od n = 10', T('monotoniczność (n-10)^2') === 'ciąg rosnący od n = 10', T('monotoniczność (n-10)^2'));
    ok('monotoniczność: mianownik zero dla n = 3 → nie zgaduje', /Jeszcze tego nie/.test(T('monotoniczność 1/(n-3)') || ''), T('monotoniczność 1/(n-3)'));
    ok('AIE: ciąg 3/2; 4/3; 5/4; 6/5', T('ciąg 3/2; 4/3; 5/4; 6/5') === 'aₙ = (n + 2)/(n + 1), kolejny: 7/6', T('ciąg 3/2; 4/3; 5/4; 6/5'));
    ok('AIE: liczby pierwsze 2; 3; 5; 7; 11', T('ciąg 2; 3; 5; 7; 11') === 'kolejne liczby pierwsze, kolejny: 13', T('ciąg 2; 3; 5; 7; 11'));
    ok('AIE: Fibonacci z φ', S.run('ciąg 1; 1; 2; 3; 5').explain.steps.some(x => /φ = \(1 \+ √5\)\/2/.test(x.math)));
    ok('ciąg bez reguły 1; 2; 4; 9 → nie zgaduje', /Jeszcze tego nie/.test(T('ciąg 1; 2; 4; 9') || ''), T('ciąg 1; 2; 4; 9'));
}
// [EN] etap A (2026-12-07): każde nowe polecenie daje dokładnie ten wynik
{
    const want = {
        '0,1(6) na ułamek': '1/6', '-0,(6)': '−2/3', '2024 na rzymskie': 'MMXXIV', 'MCMXCIV na arabskie': '1994', 'IIII na arabskie': 'Jeszcze tego nie rozwiążę',
        '√12 uprość': '2√3', 'x^2-6x+9 rozłóż': '(x − 3)²',
        'prosta przez (1;2) i (3;6)': 'y = 2x', 'prosta przez (0;1) i (2;0)': 'y = −(1/2)x + 1', 'prosta przez (1, 2) i (1, 5)': 'x = 1',
        'odległość (0;0) i (2;2)': '2√2', 'środek odcinka (1;2) i (4;-3)': 'S = (5/2, −1/2)',
        'rozwiąż e^x=1': 'x = 0', 'rozwiąż e^x=-1': 'Brak rozwiązań', 'rozwiąż ln(x)=2': 'x = e²', 'rozwiąż log(x)+log(x-3)=1': 'x = 5',
        'rozwiąż (1/2)^x>4': 'x ∈ (−∞, −2)', 'rozwiąż 2^x<-1': 'Brak rozwiązań',
        'rozwiąż x+y+z=6; x-y=0; 2x+z=5': 'Brak rozwiązań', 'rozwiąż x^2+y^2=25; x+y=7': 'x = 3, y = 4 lub x = 4, y = 3',
        'suma 10 wyrazów a_n=2n+1': '120', 'schemat Bernoulliego n=5 k=2 p=1/2': 'P = 5/16 ≈ 0,3125',
        'uprość 1/x+1/(x+1)': '(2x + 1)/(x(x + 1)) (dla x ≠ 0, x ≠ −1)', 'uprość 2/x-3/x^2': '(2x − 3)/x² (dla x ≠ 0)',
        'delta x^2-4x+3': 'Δ = 4', 'dzielniki 36': '1, 2, 3, 4, 6, 9, 12, 18, 36', 'czy 91 jest pierwsza': '91 nie jest liczbą pierwszą, bo 91 = 7 · 13',
    };
    for (const [q, t] of Object.entries(want)) ok('etap A: ' + q, text(q) === t, text(q));
}
// [EN] etap B v1.08.16: równania trygonometryczne poza „sin(px) = liczba”
{
    const want = {
        'rozwiąż 2sin(x)-1=0': 'x = π/6 + 2kπ lub x = 5π/6 + 2kπ, k ∈ ℤ', 'rozwiąż sin(x)+1=0': 'x = −π/2 + 2kπ, k ∈ ℤ',
        'rozwiąż 2cos(x)+√3=0': 'x = 5π/6 + 2kπ lub x = −5π/6 + 2kπ, k ∈ ℤ', 'rozwiąż 1=2cos(2x)': 'x = π/6 + kπ lub x = −π/6 + kπ, k ∈ ℤ',
        'rozwiąż -2sin(x)=√2': 'x = −π/4 + 2kπ lub x = 5π/4 + 2kπ, k ∈ ℤ', 'rozwiąż 3tg(x)-3=0': 'x = π/4 + kπ, k ∈ ℤ',
        'rozwiąż sin(x)=cos(x)': 'x = π/4 + kπ, k ∈ ℤ', 'rozwiąż sin(x)+cos(x)=0': 'x = −π/4 + kπ, k ∈ ℤ',
        'rozwiąż sin(2x)=sin(x)': 'x = 2kπ lub x = π/3 + 2kπ/3, k ∈ ℤ', 'rozwiąż cos(3x)=cos(x)': 'x = kπ/2, k ∈ ℤ',
        'rozwiąż sin(x)^2=1/4': 'x = −π/6 + kπ lub x = π/6 + kπ, k ∈ ℤ', 'rozwiąż cos(x)^2=1': 'x = kπ, k ∈ ℤ',
        'rozwiąż 2sin(x)^2-sin(x)-1=0': 'x = −π/6 + 2kπ lub x = 7π/6 + 2kπ lub x = π/2 + 2kπ, k ∈ ℤ', // [EN] 3 serie zostają (jak w kluczu)
        'rozwiąż 2sin(x)=3': 'Brak rozwiązań', 'rozwiąż 2sin(x)-1=x': 'Jeszcze tego nie rozwiążę', 'rozwiąż 2sin(x)=0,3': 'Jeszcze tego nie rozwiążę',
    };
    for (const [q, t] of Object.entries(want)) ok('etap B: ' + q, text(q) === t, text(q));
    // [EN] każda seria z odpowiedzi spełnia równanie dla kilku k (klasa: zgubione albo fałszywe serie)
    const fx = { 'rozwiąż sin(2x)=sin(x)': x => Math.sin(2 * x) - Math.sin(x), 'rozwiąż cos(3x)=cos(x)': x => Math.cos(3 * x) - Math.cos(x), 'rozwiąż sin(x)^2=1/4': x => Math.sin(x) ** 2 - 0.25 };
    for (const [q, f] of Object.entries(fx)) for (const ser of text(q).replace(/, k ∈ ℤ$/, '').split(' lub ')) {
        const m = /^x = (?:(−)?(\d*)π(?:\/(\d+))? \+ )?(\d*)kπ(?:\/(\d+))?$/.exec(ser);
        const b = m && m[0].includes('+') ? (m[1] ? -1 : 1) * (+m[2] || 1) / (+m[3] || 1) : 0, per = m && (+m[4] || 1) / (+m[5] || 1);
        ok('etap B seria ' + ser + ' spełnia ' + q, !!m && [-2, -1, 0, 1, 2].every(k => Math.abs(f((b + per * k) * Math.PI)) < 1e-9), ser);
    }
}
// [EN] etap B v1.08.28: okres funkcji i tożsamości trygonometryczne
{
    const want = {
        'okres sin(2x)': 'T = π', 'okres tg(3x)': 'T = π/3', 'okres funkcji cos(x/2)': 'T = 4π', 'okres f(x)=3sin(2x+1)-4': 'T = π', 'okres cos(-2x)': 'T = π',
        'okres sin(2x)+cos(3x)': 'T = 2π', 'okres sin(x)+tg(x)': 'T = 2π', 'okres ctg(x/3)': 'T = 3π',
        'okres sin(x)+sin(x+π)': 'Jeszcze tego nie rozwiążę', // [EN] suma to 0 — NWW nie jest okresem podstawowym, bez zgadywania
        'uprość sin(x)^2+cos(x)^2': '1', 'uprość sin(x)^2+cos(x)^2+3': '4', 'uprość 2-sin(x)^2-cos(x)^2': '1', 'uprość 1-cos(x)^2': 'sin(x)²', 'uprość 1-sin(2x)^2': 'cos(2x)²',
        'uprość tg(x)*cos(x)': 'sin(x)', 'uprość cos(x)*tg(x)': 'sin(x)', 'uprość ctg(x)*sin(x)': 'cos(x)', 'uprość sin(x)/cos(x)': 'tg(x)',
        'uprość sin(2x)/cos(x)': '2sin(x)', 'uprość sin(2x)/sin(x)': '2cos(x)', 'uprość sin(4x)/cos(2x)': '2sin(2x)',
        'uprość sin(x)^2+cos(2x)^2': 'Jeszcze tego nie rozwiążę', 'uprość sin(2x+1)/cos(x)': 'Jeszcze tego nie rozwiążę',
    };
    for (const [q, t] of Object.entries(want)) ok('etap B: ' + q, text(q) === t, text(q));
}
// [EN] etap B v1.08.29: dziedzina, parzystość, złożenie, funkcja odwrotna
{
    const want = {
        'dziedzina sqrt(x-2)': 'D = ⟨2, +∞)', 'dziedzina 1/(x^2-4)': 'D = ℝ \\ {−2, 2}', 'dziedzina log(x+3)': 'D = (−3, +∞)',
        'dziedzina sqrt(4-x^2)/(x-1)': 'D = ⟨−2, 1) ∪ (1, 2⟩', 'dziedzina funkcji x^2+1': 'D = ℝ', 'dziedzina 1/(x^2+1)': 'D = ℝ', 'dziedzina sqrt(-x^2)': 'D = {0}',
        'wyznacz dziedzinę sqrt(x^2-1)': 'D = (−∞, −1⟩ ∪ ⟨1, +∞)', 'dziedzina ln(x)+sqrt(5-x)': 'D = (0, 5⟩', 'dziedzina sqrt(x)/(x^2-9)': 'D = ⟨0, 3) ∪ (3, +∞)',
        'dziedzina tg(x)': 'D = ℝ \\ {π/2 + kπ: k ∈ ℤ}', 'dziedzina tg(2x)': 'D = ℝ \\ {π/4 + kπ/2: k ∈ ℤ}', 'dziedzina ctg(x/2)+1': 'D = ℝ \\ {2kπ: k ∈ ℤ}',
        'dziedzina arcsin(2x-1)': 'D = ⟨0, 1⟩', 'dziedzina arccos(x^2)': 'D = ⟨−1, 1⟩', 'dziedzina arcsin(x)+sqrt(x)': 'D = ⟨0, 1⟩', 'dziedzina tg(x)+1/x': 'D = ℝ \\ {0, π/2 + kπ: k ∈ ℤ}',
        'parzystość x^3-x': 'Funkcja nieparzysta', 'czy parzysta x^2+cos(x)': 'Funkcja parzysta', 'parzystość f(x)=x^2+x': 'Funkcja ani parzysta, ani nieparzysta',
        'parzystość x/(x^2+1)': 'Funkcja nieparzysta', 'czy funkcja x^4-2x^2 jest parzysta': 'Funkcja parzysta', 'parzystość |x|+1': 'Funkcja parzysta', 'parzystość sin(x)': 'Funkcja nieparzysta',
        'parzystość ln(x)': 'Funkcja ani parzysta, ani nieparzysta',
        'f(g(x)) f(x)=x^2, g(x)=2x-1': 'f(g(x)) = 4x² − 4x + 1', 'złożenie f(x)=x^2, g(x)=x+1': 'f(g(x)) = x² + 2x + 1', 'g(f(x)) f(x)=x^2, g(x)=x+1': 'g(f(x)) = x² + 1',
        'f(f(x)) f(x)=x^2': 'f(f(x)) = x⁴', 'f(g(x)) f(x)=sqrt(x), g(x)=x^2+1': 'f(g(x)) = √(x² + 1)',
        'funkcja odwrotna 2x+3': 'f⁻¹(x) = (x − 3)/2', 'odwrotna (x-1)/(x+2)': 'f⁻¹(x) = (−2x − 1)/(x − 1)', 'funkcja odwrotna do f(x)=x/2-1': 'f⁻¹(x) = 2x + 2',
        'odwrotna -x+4': 'f⁻¹(x) = −x + 4', 'odwrotna 1/x': 'f⁻¹(x) = 1/x', 'odwrotna 2/(x-3)': 'f⁻¹(x) = (3x + 2)/x', 'odwrotna x+5': 'f⁻¹(x) = x − 5',
        'odwrotna x^2': 'Brak funkcji odwrotnej na ℝ', 'odwrotna x^2-4x+1': 'Brak funkcji odwrotnej na ℝ', 'odwrotna (2x+4)/(x+2)': 'Brak funkcji odwrotnej', 'odwrotna 5': 'Brak funkcji odwrotnej',
        'parzystość sqrt(x)+1': 'Funkcja ani parzysta, ani nieparzysta', 'parzystość ln(x^2)': 'Funkcja parzysta', 'parzystość ln(|x|)': 'Funkcja parzysta',
    };
    for (const [q, t] of Object.entries(want)) ok('etap B: ' + q, text(q) === t, text(q));
}
// [EN] etap B v1.08.30: zbiór wartości, asymptoty, monotoniczność i ekstrema, √3 sin = cos
{
    const want = {
        'zbiór wartości x^2-4x+3': 'ZW = ⟨−1, +∞)', 'zbiór wartości -2x^2+4x': 'ZW = (−∞, 2⟩', 'zbiór wartości sin(x)+2': 'ZW = ⟨1, 3⟩', 'zbiór wartości 3sin(2x)+1': 'ZW = ⟨−2, 4⟩',
        'zbiór wartości -2cos(x)+1': 'ZW = ⟨−1, 3⟩', 'zbiór wartości sqrt(x-1)+2': 'ZW = ⟨2, +∞)', 'zbiór wartości e^x-3': 'ZW = (−3, +∞)', 'zbiór wartości 2x+1': 'ZW = ℝ', 'zbiór wartości |x|-4': 'ZW = ⟨−4, +∞)',
        'zbiór wartości sin(x)+cos(x)': 'ZW = ⟨−√2, √2⟩', // [EN] C3: metoda kąta pomocniczego R = √(a² + b²)
        'asymptoty (x^2+1)/(x-1)': 'pionowa x = 1; ukośna y = x + 1', 'asymptoty 1/x': 'pionowa x = 0; pozioma y = 0', 'asymptoty (2x+1)/(x-3)': 'pionowa x = 3; pozioma y = 2',
        'asymptoty (x^2-1)/(x-1)': 'ukośna y = x + 1', 'asymptoty x/(x^2-4)': 'pionowa x = −2; pionowa x = 2; pozioma y = 0', 'asymptoty 1/(x^2+1)': 'pozioma y = 0',
        'monotoniczność x^3-3x': 'rośnie w (−∞, −1⟩ i ⟨1, +∞); maleje w ⟨−1, 1⟩', 'ekstrema x^3-3x': 'maksimum f(−1) = 2; minimum f(1) = −2', 'ekstrema x^2-4x+3': 'minimum f(2) = −1',
        'ekstrema x^3': 'brak ekstremów', 'ekstrema x^4-2x^2': 'minimum f(−1) = −1; maksimum f(0) = 0; minimum f(1) = −1', 'przedziały monotoniczności x^2-4x': 'rośnie w ⟨2, +∞); maleje w (−∞, 2⟩',
        'monotoniczność 2x+1': 'rośnie w ℝ', 'monotoniczność ciągu a_n=1/n': 'ciąg malejący', // [EN] ciąg dalej idzie swoim trybem
        'rozwiąż sqrt(3)*sin(x)=cos(x)': 'x = π/6 + kπ, k ∈ ℤ', 'rozwiąż √3sin(x)-cos(x)=0': 'x = π/6 + kπ, k ∈ ℤ', 'rozwiąż sin(x)=√3cos(x)': 'x = π/3 + kπ, k ∈ ℤ',
        'rozwiąż sin(2x)+√3cos(2x)=0': 'x = −π/6 + kπ/2, k ∈ ℤ', 'rozwiąż sqrt(2)*sin(x)=cos(x)': 'Jeszcze tego nie rozwiążę', // [EN] tg x = √2/2 spoza tablicy
    };
    for (const [q, t] of Object.entries(want)) ok('etap B: ' + q, text(q) === t, text(q));
}
// [EN] etap D2 v1.08.68: odwrotna przez warstwy z rejestru, ZW z π, dziedzina z rejestru
{
    const want = {
        'funkcja odwrotna 2^x': 'f⁻¹(x) = log₂(x), x > 0', 'odwrotna e^x': 'f⁻¹(x) = ln(x), x > 0', 'odwrotna x^3': 'f⁻¹(x) = ∛x', 'odwrotna ln(x)': 'f⁻¹(x) = e^x',
        'odwrotna 2^(x-1)+3': 'f⁻¹(x) = log₂(x − 3) + 1, x > 3', 'odwrotna ln(2x+1)-1': 'f⁻¹(x) = (e^(x + 1) − 1)/2', 'odwrotna 3-2e^x': 'f⁻¹(x) = ln((3 − x)/2), x < 3',
        'odwrotna (x+1)^3-2': 'f⁻¹(x) = ∛(x + 2) − 1', 'odwrotna ∛(x-1)': 'f⁻¹(x) = x³ + 1', 'odwrotna sqrt(x-2)+1': 'f⁻¹(x) = (x − 1)² + 2, x ≥ 1',
        'odwrotna arcsin(x)': 'f⁻¹(x) = sin(x), −π/2 ≤ x ≤ π/2', 'odwrotna arctg(2x)': 'f⁻¹(x) = tg(x)/2, −π/2 < x < π/2', 'odwrotna e^(-x)': 'f⁻¹(x) = −ln(x), x > 0',
        'odwrotna sin(x)': 'Brak funkcji odwrotnej na ℝ; na ⟨−π/2, π/2⟩: f⁻¹(x) = arcsin(x), −1 ≤ x ≤ 1', 'odwrotna cos(x)': 'Brak funkcji odwrotnej na ℝ; na ⟨0, π⟩: f⁻¹(x) = arccos(x), −1 ≤ x ≤ 1',
        'odwrotna tg(x)': 'Brak funkcji odwrotnej na ℝ; na (−π/2, π/2): f⁻¹(x) = arctg(x)', 'odwrotna x^4': 'Brak funkcji odwrotnej na ℝ', 'odwrotna |x|': 'Brak funkcji odwrotnej na ℝ',
        'odwrotna 2^x+1/x': 'Jeszcze tego nie rozwiążę', // [EN] dwie części z x — bez zgadywania
        'zbiór wartości arcsin(x)': 'ZW = ⟨−π/2, π/2⟩', 'zbiór wartości arccos(2x-1)': 'ZW = ⟨0, π⟩', 'zbiór wartości 2arctg(x)+1': 'ZW = (1 − π, π + 1)', 'zbiór wartości -arcctg(x)': 'ZW = (−π, 0)',
        'zbiór wartości 2^x': 'ZW = (0, +∞)', 'zbiór wartości ln(x)': 'ZW = ℝ', 'zbiór wartości x^3': 'ZW = ℝ', 'zbiór wartości x^4-1': 'ZW = ⟨−1, +∞)',
        'dziedzina arcctg(x)': 'D = ℝ', 'dziedzina sec(x)': 'D = ℝ \\ {π/2 + kπ: k ∈ ℤ}', 'dziedzina arctg(x)+arcsin(x)': 'D = ⟨−1, 1⟩',
    };
    for (const [q, t] of Object.entries(want)) ok('etap D2: ' + q, text(q) === t, text(q));
}
// [EN] etap D2b v1.08.70: różnowartościowość (wykład) — f(x₁) = f(x₂) i drugi sposób z pochodnej
{
    const want = {
        'różnowartościowość x/(x^2+1)': 'Funkcja nie jest różnowartościowa', 'czy funkcja x^3 jest różnowartościowa': 'Funkcja różnowartościowa',
        'różnowartościowość x^3+x': 'Funkcja różnowartościowa', 'różnowartościowość x^2': 'Funkcja nie jest różnowartościowa', 'różnowartościowość 1/x': 'Funkcja różnowartościowa',
        'różnowartościowość (2x+1)/(x-3)': 'Funkcja różnowartościowa', 'czy różnowartościowa 2^x': 'Funkcja różnowartościowa', 'różnowartościowość 3-2e^x': 'Funkcja różnowartościowa',
        'różnowartościowość sin(x)': 'Funkcja nie jest różnowartościowa', 'różnowartościowość 2x+1': 'Funkcja różnowartościowa', 'różnowartościowość x^3-3x': 'Funkcja nie jest różnowartościowa',
        'różnowartościowość ln(x)': 'Funkcja różnowartościowa', 'różnowartościowość arctg(x)': 'Funkcja różnowartościowa',
        'odwrotna x/(x^2+1)': 'Brak funkcji odwrotnej na ℝ',
        'uprość arcsin(x)+arccos(x)': 'π/2', 'uprość arctg(x)+arcctg(x)': 'π/2', 'uprość 3-arctg(x)-arcctg(x)': '3 − π/2', 'uprość arcsin(x)+arccos(2x)': 'Jeszcze tego nie rozwiążę',
    };
    for (const [q, t] of Object.entries(want)) ok('etap D2b: ' + q, text(q) === t, text(q));
    const r = S.run('różnowartościowość x/(x^2+1)'), all = JSON.stringify(r.explain);
    ok('D2b: kontrprzykład z wykładu f(1/2) = f(2) = 2/5', /x₁ = 1\/2, x₂ = 2/.test(all) && /f\(2\) = 2\/5/.test(all), all.slice(0, 300));
    ok('D2b: dwa sposoby (f(x₁) = f(x₂) i z pochodnej)', (r.explain.methods || []).map(m => m.label).join() === 'f(x₁) = f(x₂),Z pochodnej');
}
// [EN] klasa: werdykt zgadza się z liczbami dla wielu funkcji o dziedzinie ℝ (wielomiany st. ≤ 3, (ax + b)/(x² + c));
//      różnowartościowa na ℝ ⇔ ściśle monotoniczna (funkcja ciągła). Kontrprzykłady są sprawdzane dokładnie w silniku.
{
    const qs = [];
    for (const a of [-1, 0, 1, 2]) for (const b of [-2, 0, 1]) for (const c of [-3, 0, 1, 2]) if (a || b || c) qs.push([`${a}x^3+${b}x^2+${c}x+1`, x => a * x ** 3 + b * x * x + c * x + 1]);
    for (const a of [1, 2, -1]) for (const b of [0, 1, -3]) for (const c of [1, 2, 4]) qs.push([`(${a}x+${b})/(x^2+${c})`, x => (a * x + b) / (x * x + c)]);
    let bad = [], seen = 0;
    for (const [q, f] of qs) {
        const t = text('różnowartościowość ' + q.replace(/\+-/g, '-'));
        if (!/^Funkcja/.test(t)) continue;
        seen++;
        const ys = []; for (let i = -800; i <= 800; i++) ys.push(f(i / 40));
        const inc = ys.every((y, i) => !i || y > ys[i - 1] - 1e-12), dec = ys.every((y, i) => !i || y < ys[i - 1] + 1e-12);
        const constant = ys.every(y => Math.abs(y - ys[0]) < 1e-12);
        if (!constant && (t === 'Funkcja różnowartościowa') !== (inc || dec)) bad.push(q + ' → ' + t);
    }
    ok('D2b klasa: werdykt = liczby (' + seen + ' funkcji)', bad.length === 0 && seen > 40, bad);
}
// Naprzemienność szyku: „rozłóż na czynniki …” i „wyznacz prostą przez …”
ok('szyk: rozłóż na czynniki x^2-4', text('rozłóż na czynniki x^2-4') === '(x − 2)(x + 2)', text('rozłóż na czynniki x^2-4'));
ok('szyk: wyznacz prostą przez (1;2) i (3;6)', text('wyznacz prostą przez (1;2) i (3;6)') === 'y = 2x', text('wyznacz prostą przez (1;2) i (3;6)'));
ok('szyk: wyznacz równanie prostej przez (1;2) i (3;6)', text('wyznacz równanie prostej przez (1;2) i (3;6)') === 'y = 2x', text('wyznacz równanie prostej przez (1;2) i (3;6)'));
// Logarytmy z wymierną/dziesiętną podstawą oraz liczby mieszane i okresowe w wyrażeniach
[
    ['rozwiąż log_(1/2)(x) = 3', 'x = 1/8'],
    ['rozwiąż log_(0,5)(x) = -2', 'x = 4'],
    ['rozwiąż log_0.5(x) = -2', 'x = 4'],
    ['rozwiąż log_0,5(x) = -2', 'x = 4'],
    ['rozwiąż log_0.5(8) = x', 'Jeszcze tego nie rozwiążę'],
    ['rozwiąż log_0,5(8) = x', 'Jeszcze tego nie rozwiążę'],
    ['kroki log_0.5(4)', 'Jeszcze tego nie rozwiążę'],
    ['rozwiąż log_(1/2)(x+3) = log_(1/2)(2x)', 'x = 3'],
    ['kroki 1 2/3 + 1/3', '2'],
    ['kroki 1 2/3 − 1/3', '4/3'],
    ['kroki 5 − 1 2/3', '10/3'],
    ['kroki 0.(3) + 1/3', '2/3'],
    ['kroki 0,1(6) + 5/6', '1'],
    ['zamień 0.(3) na ułamek', '1/3'],
    ['0.(3)', '1/3'],
].forEach(([q, want]) => ok('Task2: ' + q, text(q) === want, text(q)));
// Etap C3 cz. 1: dziedzina z tg/ctg i innymi warunkami + zbiór wartości a·sin + b·cos
{
    const want = {
        'dziedzina tg(2x)': 'D = ℝ \\ {π/4 + kπ/2: k ∈ ℤ}',
        'dziedzina tg(x - pi/4)': 'D = ℝ \\ {3π/4 + kπ: k ∈ ℤ}',
        'dziedzina tg(2x + pi/6)': 'D = ℝ \\ {π/6 + kπ/2: k ∈ ℤ}',
        'dziedzina ctg(x - pi/3)': 'D = ℝ \\ {π/3 + kπ: k ∈ ℤ}',
        'dziedzina tg(x)/x': 'D = ℝ \\ {0, π/2 + kπ: k ∈ ℤ}',
        'dziedzina ctg(x)/x': 'D = ℝ \\ {kπ: k ∈ ℤ}',
        'dziedzina 1/tg(x)': 'D = ℝ \\ {kπ/2: k ∈ ℤ}',
        'dziedzina 1/ctg(x)': 'D = ℝ \\ {kπ/2: k ∈ ℤ}',
        'dziedzina 1/sin(x)': 'D = ℝ \\ {kπ: k ∈ ℤ}',
        'dziedzina 1/cos(x)': 'D = ℝ \\ {π/2 + kπ: k ∈ ℤ}',
        'dziedzina 1/(tg(x)-1)': 'D = ℝ \\ {π/4 + kπ, π/2 + kπ: k ∈ ℤ}',
        'dziedzina sqrt(x) + tg(x)': 'D = ⟨0, +∞) \\ {π/2 + kπ: k ∈ ℤ}',
        'dziedzina ln(x) + tg(x)': 'D = (0, +∞) \\ {π/2 + kπ: k ∈ ℤ}',
        'dziedzina sqrt(x-1)/tg(x)': 'D = ⟨1, +∞) \\ {kπ/2: k ∈ ℤ}',
        'dziedzina arcsin(x) + tg(x)': 'D = ⟨−1, 1⟩',
        'dziedzina sqrt(4-x^2) + tg(x)': 'D = ⟨−2, 2⟩ \\ {−π/2, π/2}',
        'zbiór wartości sin(x) + cos(x)': 'ZW = ⟨−√2, √2⟩',
        'zbiór wartości 3sin(x) - 4cos(x) + 1': 'ZW = ⟨−4, 6⟩',
        'zbiór wartości 3sin(2x) + 4cos(2x)': 'ZW = ⟨−5, 5⟩',
        'zbiór wartości 2sin(x) + 4cos(x)': 'ZW = ⟨−2√5, 2√5⟩',
        'zbiór wartości sin(x) - cos(x) + 2': 'ZW = ⟨2 − √2, 2 + √2⟩',
        'zbiór wartości sqrt(3)*sin(x) + cos(x)': 'ZW = ⟨−2, 2⟩',
        'zbiór wartości -sin(3x) - cos(3x) - 1': 'ZW = ⟨−1 − √2, −1 + √2⟩',
        'zbiór wartości sin(x) + cos(2x)': 'Jeszcze tego nie rozwiążę', // różne argumenty — bez zgadywania
    };
    for (const [q, t] of Object.entries(want)) ok('C3-1: ' + q, text(q) === t, text(q));
}
// Etap C3 cz. 2: ekstrema w punktach niewymiernych + monotoniczność i ekstrema funkcji wymiernych
{
    const want = {
        // ekstrema w punktach niewymiernych
        'ekstrema x^3 - 6x': 'maksimum f(−√2) = 4√2 ≈ 5,65685; minimum f(√2) = −4√2 ≈ −5,65685',
        'monotoniczność x^3 - 6x': 'rośnie w (−∞, −√2⟩ i ⟨√2, +∞); maleje w ⟨−√2, √2⟩',
        'ekstrema x^4 - 4x^2': 'minimum f(−√2) = −4; maksimum f(0) = 0; minimum f(√2) = −4',
        'ekstrema x^3 - 3x^2 - 3x + 1': 'maksimum f(1 − √2) = −4 + 4√2 ≈ 1,65685; minimum f(1 + √2) = −4 − 4√2 ≈ −9,65685',
        // monotoniczność i ekstrema funkcji wymiernych (przedziały ZAWSZE rozdzielone punktami spoza dziedziny!)
        'monotoniczność (x^2+1)/x': 'rośnie w (−∞, −1⟩ i ⟨1, +∞); maleje w ⟨−1, 0) i (0, 1⟩',
        'ekstrema (x^2+1)/x': 'maksimum f(−1) = −2; minimum f(1) = 2',
        'monotoniczność x/(x^2+1)': 'rośnie w ⟨−1, 1⟩; maleje w (−∞, −1⟩ i ⟨1, +∞)',
        'ekstrema x/(x^2+1)': 'minimum f(−1) = −1/2; maksimum f(1) = 1/2',
        'monotoniczność (x^2-1)/(x-2)': 'rośnie w (−∞, 2 − √3⟩ i ⟨2 + √3, +∞); maleje w ⟨2 − √3, 2) i (2, 2 + √3⟩',
        'ekstrema (x^2-1)/(x-2)': 'maksimum f(2 − √3) = 4 − 2√3 ≈ 0,535898; minimum f(2 + √3) = 4 + 2√3 ≈ 7,4641',
        'monotoniczność (x^2-4)/(x-1)': 'rośnie w (−∞, 1) i (1, +∞)',
        'ekstrema (x^2-4)/(x-1)': 'brak ekstremów',
        'monotoniczność 1/x': 'maleje w (−∞, 0) i (0, +∞)',
        'ekstrema 1/x': 'brak ekstremów',
        'monotoniczność 1/x^2': 'rośnie w (−∞, 0); maleje w (0, +∞)',
        'ekstrema 1/x^2': 'brak ekstremów', // zmiana znaku pochodnej przez biegun x = 0 NIE jest ekstremum!
        'monotoniczność (x^2-1)/(x-1)': 'rośnie w (−∞, 1) i (1, +∞)', // dziura x = 1 rozdziela przedziały
    };
    for (const [q, t] of Object.entries(want)) ok('C3-2: ' + q, text(q) === t, text(q));
    // arytmetyka ℚ(√d) (QuadSurd w js/math-ast.js)
    const A = require('../js/math-ast.js');
    const r = (n, d = 1) => A.R(n, d);
    const s2 = A.qsSqrt(r(2)), s8 = A.qsSqrt(r(8)), s3 = A.qsSqrt(r(3));
    ok('QuadSurd: √8 = 2√2', !!s8 && A.qsFmt(s8) === '2√2', s8 && A.qsFmt(s8));
    ok('QuadSurd: √2 + √8 = 3√2', A.qsFmt(A.qsAdd(s2, s8)) === '3√2');
    ok('QuadSurd: √2 · √8 = 4', A.qsFmt(A.qsMul(s2, s8)) === '4');
    ok('QuadSurd: (1 + √2)² = 3 + 2√2', A.qsFmt(A.qsPow(A.qsAdd(A.qsFromRat(r(1)), s2), 2)) === '3 + 2√2');
    ok('QuadSurd: 1 / (1 + √2) = −1 + √2', A.qsFmt(A.qsDiv(A.qsFromRat(r(1)), A.qsAdd(A.qsFromRat(r(1)), s2))) === '−1 + √2');
    ok('QuadSurd: √2 + √3 → null (różne ciała)', A.qsAdd(s2, s3) === null);
    ok('QuadSurd: √(−1) → null', A.qsSqrt(r(-1)) === null);
    ok('QuadSurd: dzielenie przez 0 → null', A.qsDiv(s2, A.qsFromRat(r(0))) === null);
    // niezmiennik C3: dla każdej funkcji wymiernej żaden przedział monotoniczności nie przechodzi przez biegun
    const poleChecks = [
        ['monotoniczność (x^2+1)/x', 0], ['monotoniczność (x^2-1)/(x-2)', 2],
        ['monotoniczność (x^2-4)/(x-1)', 1], ['monotoniczność 1/x', 0], ['monotoniczność 1/x^2', 0],
    ];
    for (const [q, pole] of poleChecks) {
        const res = S.run(q);
        ok('C3 niezmiennik: ma krok dziedziny (' + q + ')', res.explain.steps.some(st => st.label === 'Wyznaczam dziedzinę'));
        ok('C3 niezmiennik: biegun otwarty (' + q + ')', !new RegExp('⟨' + pole + ',|, ' + pole + '⟩').test(res.text), res.text);
    }
    // krok kąta pomocniczego używa reguły kat-pomocniczy
    const rng = S.run('zbiór wartości 3sin(x) - 4cos(x) + 1');
    ok('C3 reguła: kat-pomocniczy podpięty', rng.explain.steps.some(st => st.formula && st.formula.id === 'kat-pomocniczy'));
}
console.log(`math-steps: ${pass} OK, ${fail} błędów`);
process.exit(fail ? 1 : 0);
