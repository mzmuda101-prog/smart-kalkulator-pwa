// Pochodne i całki krok po kroku (js/math-calculus.js).
// Uruchom: node test/math-calculus.js
'use strict';
const path = require('path');
const fc = require('fast-check');
const S = require(path.join(__dirname, '..', 'js', 'math-steps.js'));
require(path.join(__dirname, '..', 'js', 'math-calculus.js'));

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
const text = q => { const r = S.run(q); return r && r.text; };
const labels = q => S.run(q).explain.steps.map(s => s.label).join(' | ');
const NOPE = 'Jeszcze tego nie rozwiążę';

[
    ['pochodna x^3', 'f′(x) = 3x²'],
    ['pochodna 3x^2-2x+7', 'f′(x) = 6x − 2'],
    ['pochodna x^3*sin(x)', 'f′(x) = 3x² · sin(x) + x³ · cos(x)'],
    ['pochodna sin(2x)', 'f′(x) = 2 · cos(2x)'],
    ['pochodna e^(x^2)', 'f′(x) = 2x · e^(x²)'],
    ['pochodna ln(x)', 'f′(x) = 1/x'],
    ['pochodna sqrt(x)', 'f′(x) = 1/(2√x)'],
    ['pochodna 1/x', 'f′(x) = −1/x²'],
    ['pochodna (x^2+1)^3', 'f′(x) = 6x(x² + 1)²'],
    ['pochodna tg(x)', 'f′(x) = 1/cos²(x)'],
    ['pochodna 2^x', 'f′(x) = 2^x · ln(2)'],
    ['pochodna a*x^2 po x', 'f′(x) = 2ax'],
    ['pochodna a * t^2 po t', 'f′(t) = 2at'],
    ['d/dx x^2', 'f′(x) = 2x'],
    ["(x^2)'", 'f′(x) = 2x'],
    ['derivative of cos(x)', 'f′(x) = −sin(x)'],
    ['pochodna funkcji z x^2', 'f′(x) = 2x'],
    ['pochodna arctg(x)', 'f′(x) = 1/(x² + 1)'],
    ['całka x^2', 'x³/3 + C'],
    ['całka z x^2 dx', 'x³/3 + C'],
    ['∫ cos(x) dx', 'sin(x) + C'],
    ['całka 1/x', 'ln|x| + C'],
    ['całka x*e^x', 'x · e^x − e^x + C'],
    ['całka x^2*e^x', 'x² · e^x − 2x · e^x + 2 · e^x + C'],
    ['całka x*sin(x)', 'sin(x) − x · cos(x) + C'], // bez minusa na początku (3f)
    ['całka ln(x)', 'x · ln(x) − x + C'],
    ['całka 1/(x^2+1)', 'arctg(x) + C'],
    ['całka x/(x^2+1)', '(1/2)ln|x² + 1| + C'],
    ['całka sin(2x)', '−cos(2x)/2 + C'],
    ['całka e^(3x)', 'e^(3x)/3 + C'],
    ['całka tg(x)', '−ln|cos(x)| + C'],
    ['całka ln(x)/x', '(1/2)ln²(x) + C'],
    ['całka x*sqrt(x^2+1)', '(x² + 1)^(3/2)/3 + C'],
    ['całka (x^2+1)/x', 'x²/2 + ln|x| + C'],
    ['całka 3x^2+2x+1', 'x³ + x² + x + C'],
    ['całka 2t dt', 't² + C'],
    ['integral of x', 'x²/2 + C'],
    ['całka x^2 od 0 do 1', '1/3'],
    ['całka od 0 do 1 x^2 dx', '1/3'],
    ['integral x from 0 to 2', '2'],
    ['całka od 0 do pi sin(x)', '2'],
    ['całka e^x od 0 do 1', '≈ 1,71828'],
].forEach(([q, want]) => ok(q, text(q) === want, text(q)));

// mają wynik (forma może być różna, wynik sprawdza moduł)
['całka 1/(x^2-1)', 'całka (2x+1)/(x^2+x+1)', 'całka x^3/(x^2+1)', 'całka 1/(x^2+2x+5)', 'całka arctg(x)',
    'całka sqrt(1-x^2)', 'całka 1/sqrt(x^2+1)', 'całka sin(x)^2', 'całka cos²x', 'całka sin(x)*cos(x)', 'całka 1/(x^2+2x+1)',
    'pochodna x/(x^2+1)', 'pochodna ln(sin(x))', 'pochodna sin²x', 'pochodna cos(x^2)*e^x']
    .forEach(q => ok('ma wynik: ' + q, !!text(q) && text(q) !== NOPE && !!S.run(q).explain, text(q)));

// uczciwość: czego nie umiemy, tego nie zgadujemy
['całka e^(x^2)', 'całka 1/(x^3+1)', 'całka e^x*sin(x)^2', 'całka 1/x od -1 do 1', 'całka 1/x od -1 do 2']
    .forEach(q => ok('nie zgaduje: ' + q, text(q) === NOPE, text(q)));
// niedopisane i cudze
['pochodna', 'całka', 'pochodna (x', 'całka x +'].forEach(q => ok('niedopisane: ' + q, S.run(q) === null, S.run(q)));
['2+2', 'pensja 7000', 'dziś + 90 dni', 'całkowity koszt'].forEach(q => ok('nie przejmuje: ' + q, S.run(q) === null, S.run(q)));
// funkcja to nie iloczyn liter
['uprość sin(x)+1', 'uprość 2pi', 'uprość ln(x)'].forEach(q => ok('funkcja: ' + q, text(q) === NOPE, text(q)));
ok('funkcja: rozwiąż sin(x)=1 — sinus, nie s·i·n', text('rozwiąż sin(x)=1') === 'x = π/2 + 2kπ, k ∈ ℤ', text('rozwiąż sin(x)=1'));

// kroki
// [EN] klasa błędu: nieznane słowo czytane jak iloczyn liter (pochodna druga x³ → 3adgrux², cząstkowa → 2a²ckostwxyz)
for (const q of ['pochodna cząstkowa x^2*y po x', 'pochodna bar(x)', 'całka bar(x)', 'styczna foo(x) w x=1']) {
    const t = text(q);
    ok('nieznane słowo nie daje wyniku: ' + q, !t || /nie rozwiążę/i.test(t), t);
}
// [EN] C1: funkcje hiperboliczne i zmienny wykładnik (u^w = e^(w ln u))
ok('sinh', text('pochodna sinh(3x)') === 'f′(x) = 3 · cosh(3x)', text('pochodna sinh(3x)'));
ok('cosh bez minusa', text('pochodna cosh(x)') === 'f′(x) = sinh(x)', text('pochodna cosh(x)'));
ok('tgh = tanh', text('pochodna tanh(x)') === 'f′(x) = 1/cosh²(x)' && text('pochodna tgh(x)') === text('pochodna tanh(x)'), text('pochodna tgh(x)'));
// [EN] C2: całka cykliczna (dwa razy przez części → równanie z I) i całki hiperboliczne
ok('∫ eˣ sin x', text('całka e^x*sin(x)') === 'e^x · sin(x)/2 − e^x · cos(x)/2 + C', text('całka e^x*sin(x)'));
ok('∫ e^(2x) cos 3x', text('całka e^(2x)*cos(3x)') === '2 · e^(2x) · cos(3x)/13 + 3 · e^(2x) · sin(3x)/13 + C', text('całka e^(2x)*cos(3x)'));
ok('cykliczna: równanie z I', labels('całka e^x*sin(x)').includes('Przenoszę całkę na lewą stronę'));
ok('cykliczna: dwa sposoby', (S.run('całka e^x*sin(x)').explain.methods || []).map((m) => m.label).join('|') === 'Dwa razy przez części|Gotowy wzór');
ok('∫ cosh', text('całka cosh(3x)') === 'sinh(3x)/3 + C', text('całka cosh(3x)'));
ok('∫ x cosh x', text('całka x*cosh(x)') === 'x · sinh(x) − cosh(x) + C', text('całka x*cosh(x)'));
ok('x^x', text('pochodna x^x') === 'f′(x) = x^x · (ln(x) + 1)', text('pochodna x^x'));
ok('x^x: zapis przez e', labels('pochodna x^x').includes('Zapisuję potęgę przez e'));
ok('druga pochodna', text('pochodna druga x^3') === 'f″(x) = 6x', text('pochodna druga x^3'));
ok('pochodna w punkcie', text('pochodna x^3 w x=2') === 'f′(2) = 12', text('pochodna x^3 w x=2'));
ok('styczna', text('styczna x^2 w x=1') === 'y = 2x − 1', text('styczna x^2 w x=1'));
ok('styczna 1/x w x = −1', text('styczna 1/x w x=-1') === 'y = −x − 2', text('styczna 1/x w x=-1'));
ok('iloczyn', labels('pochodna x^3*sin(x)').includes('Rozpoznaję iloczyn'));
ok('iloraz', labels('pochodna x/(x^2+1)').includes('Rozpoznaję iloraz'));
ok('złożona', labels('pochodna sin(2x)').includes('Liczę pochodną złożoną'));
ok('podstawienie', labels('całka x/(x^2+1)').includes('Podstawienie: t = x² + 1'));
ok('przez części', labels('całka x*e^x').includes('Całkuję przez części'));
ok('ułamki proste', labels('całka 1/(x^2-1)').includes('ułamki proste'));
ok('sprawdzenie', labels('całka x^2').includes('Sprawdzenie'));
ok('Newton-Leibniz', labels('całka x^2 od 0 do 1').includes('Liczę F(b) − F(a)'));
ok('wynik oznaczony', S.run('całka x^2 od 0 do 3').value === 9, S.run('całka x^2 od 0 do 3').value);
ok('ostatni krok oznaczony', S.run('całka x^2').explain.steps.slice(-1)[0].final === true);

// losowo: całka wielomianu po zróżniczkowaniu wraca do wyjścia
const coef = fc.integer({ min: 1, max: 9 });
fc.assert(fc.property(coef, coef, coef, fc.integer({ min: 2, max: 5 }), (a, b, c, n) => {
    const f = `${a}x^${n} + ${b}x + ${c}`;
    const F = text('całka ' + f);
    if (!F || !F.endsWith(' + C')) return false;
    return text('pochodna ' + F.slice(0, -4)) === 'f′(x) = ' + text('uprość ' + f);
}), { numRuns: 300 });
// losowo: złożenia nigdy nie wywracają silnika i nie zwracają pustki
const fn = fc.constantFrom('sin', 'cos', 'tg', 'ln', 'arctg', 'sqrt');
fc.assert(fc.property(fn, fn, coef, (f, g, k) => {
    const expr = `${f}(${k}x + 1) * ${g}(x^2 + ${k})`;
    const d = S.run('pochodna ' + expr), i = S.run('całka ' + expr);
    return !!d && !!i && !!d.text && !!i.text;
}), { numRuns: 300 });
pass += 2;

// ── 3e-2: pochodne i całki zrozumiale (plan kroków) ──
{
    const st = q => S.run(q).explain.steps;
    const has = (q, label, math) => st(q).some(x => x.label === label && (math == null || x.math === math));
    const fm = (q, id) => st(q).some(x => x.formula && x.formula.id === id && /⟦.+⟧/.test(x.math));
    const show = q => st(q).map(x => x.label + ': ' + x.math);
    const P = 'pochodna x^3 * sin(x)';
    ok('3e2: iloczyn — u i v w jednej linii', has(P, 'Rozpoznaję iloczyn', 'u = x³,  v = sin(x)'), show(P));
    ok('3e2: iloczyn — wstawiam do wzoru w kolejności wzoru', has(P, 'Wstawiam do wzoru', 'u′ = 3x²,  v′ = cos(x)\nu′ · v + u · v′ = ⟦3x² · sin(x) + x³ · cos(x)⟧') && fm(P, 'pochodna-iloczynu'), show(P));
    ok('3e2: pochodna potęgi z dymkiem', has(P, 'Liczę pochodną potęgi', 'u′ = ⟦(x³)′⟧ = 3x²') && fm(P, 'pochodna-potegi'), show(P));
    ok('3e2: tablica pochodnych z dymkiem', has(P, 'Korzystam z tablicy pochodnych', 'v′ = ⟦(sin(x))′⟧ = cos(x)') && fm(P, 'tablica-pochodnych'), show(P));
    const Q = 'pochodna x/(x+1)';
    ok('3e2: iloraz — wstawiam do wzoru', st(Q).some(x => x.label === 'Wstawiam do wzoru' && x.math.includes('(u′ · v − u · v′)/v² = ⟦(1 · (x + 1) − x · 1)/(x + 1)²⟧')) && fm(Q, 'pochodna-ilorazu'), show(Q));
    ok('3e2: złożona z dymkiem', has('pochodna sin(x^2)', 'Liczę pochodną złożoną', 'u = x²,  (sin(u))′ = cos(u)\n(sin(x²))′ = ⟦cos(x²) · (x²)′⟧') && fm('pochodna sin(x^2)', 'pochodna-zlozona'), show('pochodna sin(x^2)'));
    // partia 2b, S30/S40: funkcja zewnętrzna nazwana, pochodna środka z rachunkiem
    ok('2b S30: u = 3x + 1, (u⁵)′ = 5u⁴', has('pochodna (3x+1)^5', 'Liczę pochodną złożoną', 'u = 3x + 1,  (u⁵)′ = 5u⁴\n((3x + 1)⁵)′ = ⟦5(3x + 1)⁴ · (3x + 1)′⟧'), show('pochodna (3x+1)^5'));
    ok('2b S30: sin²: u = sin(x), (u²)′ = 2u', st('pochodna sin(x)^2').some(x => x.math.startsWith('u = sin(x),  (u²)′ = 2u')), show('pochodna sin(x)^2'));
    ok('2b S40: (3x)′ = 3 · (x)′ = 3 · 1 = 3 i suma', has('pochodna (3x+1)^5', 'Liczę pochodną każdego wyrazu', '⟦(3x)′⟧ = 3 · (x)′ = 3 · 1 = 3\n(1)′ = 0\n(3x + 1)′ = 3 + 0 = 3'), show('pochodna (3x+1)^5'));
    ok('3e2: stała przy samej zmiennej a · t²', has('pochodna a * t^2 po t', 'Stała zostaje przed pochodną'), show('pochodna a * t^2 po t'));
    ok('3e2: całka potęgi z dymkiem', has('całka x^2', 'Całkuję potęgę', '⟦∫ x² dx⟧ = x³/3') && fm('całka x^2', 'calka-potegi'), show('całka x^2'));
    ok('3e2: tablica całek z dymkiem', fm('całka 1/x', 'tablica-calek') && fm('całka e^x', 'tablica-calek'), show('całka 1/x'));
    ok('3e2: przez części z dymkiem', fm('całka x * e^x', 'przez-czesci'), show('całka x * e^x'));
    ok('3e2: całka oznaczona — granice w kroku 1', st('całka x^2 od 0 do 1')[0].math === '∫(0→1) x² dx', show('całka x^2 od 0 do 1'));
    ok('3e2: Newton-Leibniz z dymkiem', fm('całka x^2 od 0 do 1', 'newton-leibniz'), show('całka x^2 od 0 do 1'));
    ok('3e2: tożsamość sin² z dymkiem', fm('całka sin(x)^2', 'sin-kwadrat'), show('całka sin(x)^2'));
    // uwagi „słabego ucznia” (3e-2)
    ok('3e2: wyłączona stała wraca na końcu (2 · sin(x²)/2)', has('całka 2x*cos(x^2)', 'Mnożę przez wyłączoną stałą', '2 · sin(x²)/2 = sin(x²)'), show('całka 2x*cos(x^2)'));
    ok('3e2: a = 2 przy arctg', st('całka 1/(x^2+4)').some(x => x.formula && x.formula.id === 'calka-arctg' && x.math.startsWith('4 = 2²,  a = 2')), show('całka 1/(x^2+4)'));
    ok('3e2: tożsamość sin² widać', st('całka sin(x)^2').some(x => x.formula && x.formula.id === 'sin-kwadrat' && x.math.startsWith('sin²(x) = ⟦(1 − cos(2x))/2⟧')), show('całka sin(x)^2'));
    ok('3e2: całka sumy w nawiasie', st('całka 3x^2 + 2')[0].math === '∫ (3x² + 2) dx', show('całka 3x^2 + 2'));
    ok('3e2: stała bez podkreślenia potęgi', !st('pochodna 3x^2 + 2x - 5').some(x => /⟦\(−5\)′⟧/.test(x.math)), show('pochodna 3x^2 + 2x - 5'));
    ok('3e2: π w granicach całki', st('całka sin(x) od 0 do pi')[0].math === '∫(0→π) sin(x) dx', show('całka sin(x) od 0 do pi'));
    // żadna etykieta pochodnych i całek nie zawiera wzoru (poza „Podstawienie: t = …”, „Wracam do zmiennej”)
    const bad = [P, Q, 'pochodna sin(x^2)', 'pochodna (3x+1)^5', 'pochodna 3x^2 + 2x - 5', 'całka x * e^x', 'całka x^2 od 0 do 1', 'całka 1/(x^2+4)',
        'całka sin(x)^2', 'całka 1/x', 'całka e^x', 'całka tan(x)', 'całka 5'].flatMap(q => st(q).map(x => x.label)).filter(l => /[=′∫]|ⁿ/.test(l) && !/^Podstawienie|^Liczę F\(b\)/.test(l));
    // 3g: pochodne bez skoków (raport C): u i v, √x jako potęga, ostatnie mnożenie, licznik ilorazu krok po kroku
    // partia 2b, S34: wykładnik policzony osobno (x^(1/2 − 1)), potem ułamek
    ok('2b S34: (3/x²)′ = 3 · (1/x²)′ przed zamianą na potęgę', has('pochodna 3/x^2', 'Stała zostaje przed pochodną', '(3/x²)′ = 3 · (1/x²)′'), show('pochodna 3/x^2'));
    // partia 2b, S5/S17: sprawdzenie całki z rachunkiem pochodnej; stała przed iloczynem osobno
    { const ch = q => st(q).filter(x => /^(Różniczkuję wynik|Zbieram wszystko razem|Sprawdzenie)/.test(x.label)).map(x => x.math).join('\n'); // długi rachunek siedzi w „Pokaż, jak”
      ok('2b S17: x · eˣ − eˣ: iloczyn i suma w sprawdzeniu', ch('całka x*e^x').includes('u′ · v + u · v′ = 1 · e^x + x · e^x = x · e^x + e^x') && ch('całka x*e^x').includes('(x · e^x + e^x) − e^x = x · e^x'), ch('całka x*e^x'));
      ok('2b S5: arctg(x/2)/2: pochodna złożona w sprawdzeniu', ch('całka 1/(x^2+4)').includes('u = x/2,  (arctg(u))′ = 1/(u² + 1)'), ch('całka 1/(x^2+4)'));
      ok('2b S5: x√x: potęga 3/2 w sprawdzeniu', ch('całka √x').includes('(x^(3/2))′ = 3/2 · x^(3/2 − 1)'), ch('całka √x'));
      ok('2b: −2x · eˣ: stała mnożona osobnym krokiem, bez fałszywej równości', has('pochodna -2x*e^x', 'Mnożę przez stałą', '−2 · (x · e^x + e^x) = −2x · e^x − 2 · e^x')
          && !st('pochodna -2x*e^x').some(x => x.math.includes('x · e^x = −2x')), show('pochodna -2x*e^x')); }
    // błąd zapisu: (√3)² trzymane jako czynnik 3¹ wypisywało się jako √3 (pochodna arctg(x/√3) pokazywała x²/√3)
    ok('(x/√3)² zapisane jako x²/3', st('pochodna arctg(x/sqrt(3))').some(x => x.math.includes('3/(x² + 3) · (x/√3)′')) && !st('pochodna arctg(x/sqrt(3))').some(x => x.math.includes('x²/√3')), show('pochodna arctg(x/sqrt(3))'));
    // partia 2b, S36/S45: du i v policzone, v · du przed uproszczeniem
    ok('2b S36: du = (ln(x))′ dx, v = ∫ x dx', has('całka x*ln(x)', 'Całkuję przez części', 'u = ln(x), dv = x dx\ndu = (ln(x))′ dx = 1/x dx\nv = ∫ x dx = x²/2'), show('całka x*ln(x)'));
    ok('2b S45: x²/2 · 1/x przed x/2', st('całka x*ln(x)').some(x => x.label === 'Podstawiam do wzoru' && x.math.includes('∫ x²/2 · 1/x dx⟧ = x² · ln(x)/2 − ∫ x/2 dx')), show('całka x*ln(x)'));
    ok('3g: √x zapisane jako potęga', has('pochodna √x', 'Liczę pochodną potęgi', '√x = x^(1/2)\n⟦(x^(1/2))′⟧ = 1/2 · x^(1/2 − 1) = 1/2 · x^(−1/2) = 1/2 · 1/x^(1/2) = 1/(2√x)'), show('pochodna √x'));
    ok('3g: 1/x zapisane jako potęga', has('pochodna 1/x', 'Liczę pochodną potęgi', '1/x = x^(−1)\n⟦(x^(−1))′⟧ = −1 · x^(−1 − 1) = −1 · x^(−2) = −1 · 1/x² = −1/x²'), show('pochodna 1/x'));
    ok('3g: x³ bez zbędnej linii', has('pochodna x^3', 'Liczę pochodną potęgi', '⟦(x³)′⟧ = 3x²'), show('pochodna x^3'));
    ok('3g: złożona — mnożę przez pochodną środka (5 · 3)', has('pochodna (3x+1)^5', 'Mnożę przez pochodną środka', '5(3x + 1)⁴ · 3 = 15(3x + 1)⁴'), show('pochodna (3x+1)^5'));
    ok('3g: złożona — sin(x²)', has('pochodna sin(x^2)', 'Mnożę przez pochodną środka', 'cos(x²) · 2x = 2x · cos(x²)'), show('pochodna sin(x^2)'));
    ok('3g: tablica (środek = x) bez mnożenia', !has('pochodna sin(x)', 'Mnożę przez pochodną środka'), show('pochodna sin(x)'));
    ok('3g: stała — ostatnie mnożenie 5 · 3x²', has('pochodna 5x^3', 'Mnożę przez stałą', '5 · 3x² = 15x²'), show('pochodna 5x^3'));
    ok('3g: stała — a · 2t', has('pochodna a * t^2 po t', 'Mnożę przez stałą', 'a · 2t = 2at'), show('pochodna a * t^2 po t'));
    ok('3g: iloraz — licznik wymnożony przed uproszczeniem', (() => { // [EN] rachunek licznika siedzi w „Pokaż, jak” tuż przed krokiem z wynikiem
        const s = st('pochodna (x^2+1)/(x-1)'), i = s.findIndex(x => x.label === 'Wstawiam do wzoru');
        return s[i - 2].sub && s[i - 2].math === '2x · (x − 1) − (x² + 1) · 1 = 2x² − 2x − x² − 1' && s[i - 1].sub && s[i - 1].math === '2x² − 2x − x² − 1 = x² − 2x − 1'
            && s[i].math === '(u′ · v − u · v′)/v² = ⟦(2x · (x − 1) − (x² + 1) · 1)/(x − 1)²⟧ = (x² − 2x − 1)/(x − 1)²';
    })(), show('pochodna (x^2+1)/(x-1)'));
    ok('3g: iloraz — x/(x+1) z wymnożonym licznikiem', st(Q).some(x => x.sub && x.math === '1 · (x + 1) − x · 1 = x + 1 − x') && st(Q).some(x => x.sub && x.math === 'x + 1 − x = 1') && st(Q).some(x => x.label === 'Wstawiam do wzoru' && x.math.endsWith('⟧ = 1/(x + 1)²')), show(Q));
    ok('iloraz z potęgą w mianowniku: (x²)², nie x²²', st('pochodna ln(x)/x^2').every(x => !/²²/.test(x.math)) && st('pochodna ln(x)/x^2').some(x => x.math.includes('/(x²)²')), show('pochodna ln(x)/x^2'));
    ok('3g: całka √x przez x^(1/2)', has('całka √x', 'Całkuję potęgę', '√x = x^(1/2)\n⟦∫ x^(1/2) dx⟧ = x^(1/2 + 1)/(1/2 + 1) = x^(3/2)/(3/2) = 2/3 · x^(3/2) = 2x√x/3\nx^(3/2) = x · x^(1/2) = x√x'), show('całka √x'));
    ok('3g: całka 1/x² przez x^(−2)', has('całka 1/x^2', 'Całkuję potęgę', '1/x² = x^(−2)\n⟦∫ x^(−2) dx⟧ = x^(−2 + 1)/(−2 + 1) = x^(−1)/(−1) = −1 · x^(−1) = −1/x'), show('całka 1/x^2'));
    ok('3g: ujemny czynnik w nawiasie przy stałej całki', has('całka 3/x^3', 'Mnożę przez wyłączoną stałą', '3 · (−1/(2x²)) = −3/(2x²)'), show('całka 3/x^3'));
    ok('3g: tożsamość — kolor na tym, co wstawiamy', st('całka sin(x)^2').some(x => x.math.startsWith('sin²(x) = ⟦(1 − cos(2x))/2⟧')), show('całka sin(x)^2'));
    // 3h: całki bez skoków (raport E, C1): granice wstawione do F i policzone
    ok('3h: F(π) − F(0) z wstawieniem', has('całka sin(x) od 0 do π', 'Liczę F(b) − F(a)', 'F(x) = −cos(x)\ncos(π) = −1,  cos(0) = 1\nF(π) − F(0) = ⟦(−cos(π)) − (−cos(0))⟧ = 1 − (−1) = 1 + 1 = 2'), show('całka sin(x) od 0 do π'));
    ok('3h: F(1) − F(0) z wstawieniem', has('całka x^2 od 0 do 1', 'Liczę F(b) − F(a)', 'F(x) = x³/3\nF(1) − F(0) = ⟦1³/3 − 0³/3⟧ = 1/3 − 0 = 1/3'), show('całka x^2 od 0 do 1'));
    ok('3h: liczba przed zmienną dostaje kropkę (2 · 3)', st('całka 2x+1 od 1 do 3').some(x => x.math.includes('⟦(3² + 3) − (1² + 1)⟧')), show('całka 2x+1 od 1 do 3'));
    ok('3h: przez części — minus razy minus od razu', has('całka x*sin(x)', 'Podstawiam do wzoru', 'u · v − ∫ v du = ⟦−x · cos(x) − ∫ −cos(x) · 1 dx⟧ = −x · cos(x) − ∫ −cos(x) dx = −x · cos(x) + ∫ cos(x) dx') && !has('całka x*sin(x)', 'Stałą wyłączam przed całkę'), show('całka x*sin(x)'));
    ok('3h: przez części — wstawiam policzoną całkę', has('całka x*e^x', 'Wstawiam policzoną całkę', 'x · e^x − e^x'), show('całka x*e^x'));
    { const w = require(path.join(__dirname, '..', 'js', 'step-why.js')).whyFor, a = S.run('całka 1/(x^2+4)').explain, i = a.steps.findIndex(x => x.label === 'Korzystam z tablicy całek');
      ok('2b S46: arctg bez „od razu przepisuję”', !/od razu przepisuję/.test(w(a.steps[i], a.title, a, i)), w(a.steps[i], a.title, a, i)); }
    ok('3h: tożsamość, potem każda część osobno', has('całka sin(x)^2', 'Całkuję każdą część', '∫ (1 − cos(2x))/2 dx = ∫ 1/2 dx − ∫ cos(2x)/2 dx\n∫ 1/2 dx = x/2\n∫ cos(2x) dx = sin(2x)/2\n∫ cos(2x)/2 dx = 1/2 · sin(2x)/2 = sin(2x)/4\n∫ sin²(x) dx = x/2 − sin(2x)/4'), show('całka sin(x)^2'));
    ok('3h: ułamki proste — A i B wyliczone', has('całka 1/(x^2-1)', 'Rozkładam różnicę kwadratów w mianowniku', 'x² − 1 = x² − 1² = ⟦(x − 1)(x + 1)⟧')
        && has('całka 1/(x^2-1)', 'Zapisuję ułamki proste', '1/((x − 1)(x + 1)) = A/(x − 1) + B/(x + 1)\n1 = A(x + 1) + B(x − 1)')
        && has('całka 1/(x^2-1)', 'Wyznaczam A i B', 'x = 1:  1 = A(1 + 1) + B(1 − 1) = 2A,  A = 1/2\nx = −1:  1 = A(−1 + 1) + B(−1 − 1) = −2B,  B = −1/2'), show('całka 1/(x^2-1)'));
    ok('3h: podstawienie — dx = dt/2', st('całka (2x+1)^3').some(x => x.math.startsWith('dt = (2x + 1)′ dx = 2 dx, więc dx = dt/2')), show('całka (2x+1)^3'));
    ok('3h: arctg w kształcie wzoru 1/a · arctg(x/a)', st('całka 1/(x^2+4)').some(x => x.math.includes('= ⟦1/2 · arctg(x/2)⟧ = arctg(x/2)/2')), show('całka 1/(x^2+4)'));
    ok('2b S55: dzielenie pokazane: x³ = x · (x² − 1) + x', has('całka x^3/(x^2-1)', 'Dzielę licznik przez mianownik', 'x³ = x · (x² − 1) + x\nx³/(x² − 1) = x + x/(x² − 1)'), show('całka x^3/(x^2-1)'));
    ok('2b S4: każdy ułamek osobno, kolejność z rozkładu', has('całka 1/(x^2-1)', 'Każdy ułamek daje logarytm', '∫ (1/2)/(x − 1) dx = (1/2)ln|x − 1|\n∫ (−1/2)/(x + 1) dx = −(1/2)ln|x + 1|'), show('całka 1/(x^2-1)'));
    ok('2b S4: A i B wstawione zamiast powtórzonego „Rozkład na ułamki proste”', has('całka 1/(x^2-1)', 'Wstawiam A i B') && !has('całka 1/(x^2-1)', 'Rozkład na ułamki proste'), show('całka 1/(x^2-1)'));
    ok('3e2: etykiety bez wzorów', bad.length === 0, [...new Set(bad)]);
}

{ // S124: dzielenie licznika przez x, nie wymnażanie
    const st = q => S.run(q).explain.steps, show = q => st(q).map(x => x.label + ': ' + x.math);
    const s124 = st('całka (x^2+1)/x').find(x => /^Dzielę każdy wyraz licznika/.test(x.label));
    ok('S124: (x² + 1)/x = x²/x + 1/x', !!s124 && s124.math === '∫ (x² + 1)/x dx = ∫ (x²/x + 1/x) dx = ∫ (x + 1/x) dx', s124);
    ok('S125: 8/3 − (−1/3) = 8/3 + 1/3 = 9/3 = 3', st('całka x^2 od -1 do 2').some(x => /8\/3 − \(−1\/3\) = 8\/3 \+ 1\/3 = 9\/3 = 3$/.test(x.math)), show('całka x^2 od -1 do 2'));
    ok('S123: sprawdzenie bez „A = A” i z (x + 1)′ = 1', (() => { const c = st('całka 1/(x^2+x)').filter(x => /^(Rozbijam na sumę|Różniczkuję wynik|Zbieram)/.test(x.label)).flatMap(x => x.math.split('\n'));
        return c.includes('(ln|x + 1|)′ = 1/(x + 1) · (x + 1)′ = 1/(x + 1) · 1 = 1/(x + 1)') && !c.some(r => { const p = r.split(' = '); return p.length === 2 && p[0] === p[1]; }) && !c.includes('(1)′ = 0'); })(), show('całka 1/(x^2+x)'));
}
ok('S170/U10: A · (−1), bez (−1 − 0)', S.run('całka 1/(x^2+x)').explain.steps.some(x => x.math.includes('1 = A(−1 + 1) + B · (−1) = −B') && !x.math.includes('− 0)')));
ok('S121: wspólny mianownik w sprawdzeniu ułamków prostych', S.run('całka 1/(x^2+x)').explain.steps.find(x => x.label === 'Zbieram wszystko razem').math.includes('1/x − 1/(x + 1) = ((x + 1) − x)/(x(x + 1)) = (x + 1 − x)/(x² + x) = 1/(x² + x)'));
{ // S122: pochodna złożona wewnątrz iloczynu — inna litera niż u i v z iloczynu
    const st = S.run('pochodna x^2*sin(2x)').explain.steps, c = st.find(x => x.label === 'Liczę pochodną złożoną');
    ok('S122: litera t w złożonej, gdy u i v są zajęte', !!c && c.math.startsWith('t = 2x,  (sin(t))′ = cos(t)'), c && c.math);
    ok('S122: sama złożona dalej z u', S.run('pochodna sin(2x)').explain.steps.some(x => x.math.startsWith('u = 2x,  (sin(u))′ = cos(u)')));
}
// ── partia 3 (2026-11-29): S31 — rozkład mianownika w całce po szkolnemu ──
{
    const R = require('path').join(__dirname, '..', 'js', 'math-steps.js');
    const st = q => require(R).run(q).explain.steps, ms = q => st(q).map(x => x.label + ': ' + x.math).join('\n');
    ok('S31: x² − 1 ze wzoru', /x² − 1 = x² − 1² = /.test(ms('całka 1/(x^2-1)')), ms('całka 1/(x^2-1)'));
    ok('S31: ta sama kolejność nawiasów dalej', /\(x − 1\)\(x \+ 1\)\) = A\/\(x − 1\)/.test(ms('całka 1/(x^2-1)')), ms('całka 1/(x^2-1)'));
    ok('S31: trójmian z sumą i iloczynem / deltą', /Szukam dwóch liczb|Liczę deltę/.test(ms('całka 1/(x^2-3x+2)')), ms('całka 1/(x^2-3x+2)'));
    ok('S31: wyniki bez zmian', require(R).run('całka 1/(x^2-1)').text === '(1/2)ln|x − 1| − (1/2)ln|x + 1| + C', require(R).run('całka 1/(x^2-1)').text);
}
// S39: przestawienie czynników ma własne „=” (cos(x²) · 2x = 2x · cos(x²)), nie znika po cichu
{
    const R = require('path').join(__dirname, '..', 'js', 'math-steps.js');
    const m = require(R).run('pochodna sin(x^2)').explain.steps.find(x => x.label === 'Mnożę przez pochodną środka');
    ok('S39: cos(x²) · 2x = 2x · cos(x²)', m && m.math === 'cos(x²) · 2x = 2x · cos(x²)', m);
}
// [EN] D2b v1.08.70: x^a ze stałym wykładnikiem wzorem na potęgę; ułamkowe wykładniki jako pierwiastki (∛x², x∛x)
{
    const want = {
        'pochodna x^a': 'f′(x) = a · x^(a − 1)', 'pochodna x^n': 'f′(x) = n · x^(n − 1)', 'pochodna (2x+1)^a': 'f′(x) = 2a · (2x + 1)^(a − 1)',
        'pochodna ∛x': 'f′(x) = 1/(3∛x²)', 'pochodna ∜x': 'f′(x) = 1/(4∜x³)', 'pochodna x^(5/3)': 'f′(x) = 5∛x²/3', 'pochodna x^(3/2)': 'f′(x) = 3√x/2',
        'pochodna x^x': 'f′(x) = x^x · (ln(x) + 1)', // [EN] zmienny wykładnik dalej przez e
    };
    for (const [q, t] of Object.entries(want)) ok('D2b: ' + q, text(q) === t, text(q));
}
// Naprzemienność szyku w pochodnych i całkach (Task 2)
[
    ['druga pochodna x^4', 'f″(x) = 12x²'],
    ['drugiego rzędu pochodna x^4', 'f″(x) = 12x²'],
    ['second derivative of x^4', 'f″(x) = 12x²'],
    ['pochodna x^3 w x=2 po x', 'f′(2) = 12'],
    ['pochodna t^3 w t=2 po t', 'f′(2) = 12'],
    ['całka od 0 do 1 z x^2', '1/3'],
    ['całka od 0 do 1 z x^2 dx', '1/3'],
    ['całka od 0 do 1 z -x^2 dx', '−1/3'],
    ['integral from 0 to 1 of x^2', '1/3'],
    ['całka od 0 do 1 z dz', '1/2'],
    ['całka od 0 do 1 z + 1 dz', '3/2'],
    ['całka od 0 do 1 z - 1 dz', '−1/2'],
    ['całka od 0 do 1 z − 1 dz', '−1/2'],
    ['całka od 0 do 1 z * 2 dz', '1'],
    ['całka od 0 do 1 z / 2 dz', '1/4'],
].forEach(([q, want]) => ok('szyk: ' + q, text(q) === want, text(q)));

// Pochodne wyższych rzędów (1..6) oraz pochodna log_(1/2)(x)
[
    ['pochodna rzędu 3 z x^4', 'f‴(x) = 24x'],
    ['d^3/dx^3 x^4', 'f‴(x) = 24x'],
    ['d^3/dx^3 (x^4)', 'f‴(x) = 24x'],
    ['d^3/dt^3 t^4', 'f‴(t) = 24t'],
    ['trzecia pochodna x^4', 'f‴(x) = 24x'],
    ['czwarta pochodna x^5', 'f⁽⁴⁾(x) = 120x'],
    ['d^4/dx^4 sin(x)', 'f⁽⁴⁾(x) = sin(x)'],
    ['pochodna rzędu 3 z x^4 w x=2', 'f‴(2) = 48'],
].forEach(([q, want]) => ok('rzędowe: ' + q, text(q) === want, text(q)));
ok('limit bezpieczeństwa rzędu pochodnej: d^7/dx^7 x^8', S.run('d^7/dx^7 x^8') === null, S.run('d^7/dx^7 x^8'));
ok('limit bezpieczeństwa rzędu pochodnej: pochodna rzędu 7 z x^8', S.run('pochodna rzędu 7 z x^8') === null, S.run('pochodna rzędu 7 z x^8'));
{
    const dl = S.run('pochodna log_(1/2)(x)');
    ok('pochodna log_(1/2)(x) ma wynik', !!dl && !!dl.text && dl.text !== NOPE, dl && dl.text);
    const rhs = dl && dl.text && dl.text.split(' = ').pop();
    const gotV = rhs ? S._core.evalNum(S._core.parse(rhs.replace(/−/g, '-')), { x: 2 }) : NaN;
    ok('pochodna log_(1/2)(x) w x=2 ≈ 1/(2*ln(0.5))', Math.abs(gotV - 1 / (2 * Math.log(0.5))) < 1e-12, { rhs, gotV });
}
// [EN] Audyt #86 (resztka): pochodna po t z parametrem x (d/dt (t²·x)) informuje, że x jest traktowane jako stała
{
    const rParam = S.run('d/dt (t^2*x)');
    ok('#86 d/dt (t²·x) daje f′(t) = 2tx', !!rParam && rParam.text === 'f′(t) = 2tx', rParam && rParam.text);
    ok('#86 d/dt (t²·x) ma paramNote o stałej x', !!(rParam && rParam.explain && rParam.explain.paramNote && /x/.test(rParam.explain.paramNote) && /stał/i.test(rParam.explain.paramNote)), rParam && rParam.explain && rParam.explain.paramNote);
    ok('#86 d/dt (t²·x) pierwszy krok wspomina o stałej x', !!(rParam && rParam.explain && rParam.explain.steps[0] && /x.*stał/i.test(rParam.explain.steps[0].label)), rParam && rParam.explain && rParam.explain.steps[0]);
    const rPlain = S.run('d/dx (x^2)');
    ok('#86 d/dx (x²) bez paramNote', !(rPlain && rPlain.explain && rPlain.explain.paramNote), rPlain && rPlain.explain && rPlain.explain.paramNote);
}
// v1.10.06: pierwiastek z ułamka ma nawias — √5/3 czyta się jak (√5)/3
for (const [q, k] of [['całka 1/(3x^2+5)', '5/3'], ['całka 1/(2x^2+3)', '3/2'], ['całka 1/(5x^2+2)', '2/5'], ['całka 1/(4x^2+5)', '5/4'], ['całka 1/(x^2+x+1)', '3/4'], ['całka (x+1)/(2x^2+3)', '3/2']]) {
    const r = S.run(q), all = r.text + '\n' + r.explain.steps.map(x => x.math).join('\n');
    ok('√(' + k + ') w kroku i wyniku: ' + q, all.includes(k + ' = (√(' + k + '))²,  a = √(' + k + ')') && r.text.includes('√(' + k + ')') && !all.includes('√' + k), all);
}
ok('całka 1/(3x²+5): wynik', S.run('całka 1/(3x^2+5)').text === 'arctg(x/√(5/3))/(3√(5/3)) + C', S.run('całka 1/(3x^2+5)').text);
const MC = require(path.join(__dirname, '..', 'js', 'math-calculus.js'));
// v1.10.06: zmienna przed wzorem znaczy to samo co za nim
for (const [q, same] of [['pochodna po t z t^2*sin(t)', 'pochodna t^2*sin(t) po t'], ['druga pochodna po t z t^2*sin(t)', 'druga pochodna t^2*sin(t) po t'], ['pochodna po u z u*sin(3u)', 'pochodna u*sin(3u) po u'], ['pochodna funkcji x*t^2 po t', 'pochodna po t z x*t^2'],
    ['pochodna po z z^2', 'pochodna z^2 po z'], ['pochodna po z z z^2', 'pochodna z^2 po z'], ['pochodna po x z*x^2', 'pochodna z*x^2 po x'], ['pochodna po t z t^3 w t=2', 'pochodna t^3 w t=2'],
    ['całka po t z t^2*sin(t)', 'całka t^2*sin(t) dt'], ['całka x*t^2 po t', 'całka x*t^2 dt'], ['całka po t z t^2 od 0 do 1', 'całka t^2 dt od 0 do 1'], ['całka po t od 0 do 1 z t^2', 'całka od 0 do 1 t^2 dt']]) {
    const a = S.run(q), b = S.run(same);
    ok(q + ' = ' + same, !!a && !!b && a.text === b.text && !/f′\([op]\)/.test(a.text), [a && a.text, b && b.text]);
}
// v1.10.06, po recenzji: zmienna za granicami, „ze”, dwukropek, dwie sprzeczne zmienne
for (const [q, want] of [['całka od 0 do 1 po t z t^2', '1/3'], ['całka od 0 do 1 po t t^2', '1/3'], ['całka oznaczona od 0 do 1 po t z t^2', '1/3'], ['całka po t z t^2 od 0 do 1', '1/3'], ['całka t^2 with respect to t', 't³/3 + C'],
    ['pochodna po t ze sin(t)', 'f′(t) = cos(t)'], ['pochodna po t z: t^2', 'f′(t) = 2t'], ['pochodna f(x) = x^2 po x', 'f′(x) = 2x'], ['pochodna po t z t^2 po t', 'f′(t) = 2t']]) ok(q + ' = ' + want, (S.run(q) || {}).text === want, S.run(q));
ok('całka od 0 do 1 po t z t·e^(t²) = (e − 1)/2', Math.abs(S.run('całka od 0 do 1 po t z t*e^(t^2)').value - (Math.E - 1) / 2) < 1e-9, S.run('całka od 0 do 1 po t z t*e^(t^2)'));
for (const q of ['całka od 0 do 1 po t z t^2', 'całka od 0 do 1 po t t^2']) ok('pozycja wzoru: ' + q, q.slice(MC.detect(q).bodyAt) === 't^2', MC.detect(q));
for (const q of ['pochodna po t z t^2 po x', 'całka po t z t^2 dx', 'całka od 0 do 1 po t z t^2 dx']) ok('dwie różne zmienne to odmowa: ' + q, MC.detect(q) === null && !/opt/.test(String((S.run(q) || {}).text)), S.run(q));
// wynik zależy od litery, której wartości nie znamy: odmowa zamiast liczby z 1,37 w środku
for (const q of ['całka a*x^2 od 0 do 1', 'całka po t z x*t^2 od 0 do 1', 'całka t*x^2 od 0 do 1']) { const r = S.run(q); ok('całka oznaczona z parametrem to odmowa: ' + q, !r || (r.value == null && !/\d/.test(r.text)), r && r.text); }
// zajęte litery: nowa nazwa zamiast „undefined”, całka po a nie pisze a² + a²
{
    const all = (/** @type {string} */ q) => S.run(q).explain.steps.map(s => s.math).join('\n');
    for (const q of ['pochodna sin((u+t+w+z+s+r+y)*x) po x', 'pochodna sin((u+t+w+z+s+r+y+p+q+m+n+k)*x) po x']) ok('litera środka zawsze jest: ' + q, !/undefined/.test(JSON.stringify(S.run(q).explain)), all(q));
    for (const q of ['całka 1/(a^2+3) da', 'całka 1/(3a^2+5) da']) ok('a² + c², nie a² + a²: ' + q, !/a² \+ a²/.test(all(q)) && /c = √/.test(all(q)), all(q));
    ok('całka e^a·sin(a): w opisie nie ma e^{aa}', !/\{aa\}/.test(JSON.stringify(S.run('całka e^a*sin(a) da').explain.solution)));
}
// przykład z ilorazem sinusów: SymPy się na nim zawiesza, więc pilnuje go pochodna numeryczna
{
    const r = S.run('pochodna f(x) = sin(3x)/(x^2 + sin(5x)cos(4x))'), f = (/** @type {number} */ x) => Math.sin(3 * x) / (x * x + Math.sin(5 * x) * Math.cos(4 * x));
    const sup = (/** @type {string} */ t) => t.replace(/²/g, '^2').replace(/−/g, '-').replace(/·/g, '*'), d = S._core.parse(sup(r.text.split(' = ')[1]));
    for (const x of [0.37, 1.21, -2.3, 3.77, 5.5]) { // wzór pięciopunktowy: błąd rzędu h⁴
        const h = 1e-3, num = (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h), got = S._core.evalNum(d, { x });
        ok('iloraz sinusów: pochodna w x = ' + x, Math.abs(got - num) < 1e-6 * (1 + Math.abs(num)), [got, num]);
    }
}
ok('pozycja wzoru za „po t z” (rysunek i kursor)', ['pochodna po t z t^2*sin(t)', 'całka po t z t^2*sin(t)'].every(q => { const d = MC.detect(q); return d.v === 't' && q.slice(d.bodyAt) === 't^2*sin(t)'; }));
console.log(`math-calculus: ${pass} OK, ${fail} błędów`);
process.exit(fail ? 1 : 0);
