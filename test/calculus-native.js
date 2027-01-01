// @ts-check
// Pochodne i całki na natywnym modelu kroków (js/math-calculus.js → nativeSolution): plan etapów, opis sposobu, „Pokaż przejście”,
// podkroki „Pokaż, jak”, karty częstych błędów. Wszystkie zadania z rachunku z listy SymPy przechodzą przez walidator.
const S = require('../js/math-steps.js');
['math-calculus', 'math-limits', 'math-complex', 'math-matrix', 'math-series', 'math-ode'].forEach((m) => require('../js/' + m + '.js'));
const V = require('../js/solution-model.js'), { FORMULAS } = require('../js/step-formulas.js'), { CONCEPTS } = require('../js/concepts.js'), X = require('../js/expr-to-latex.js');
const WHY = require('../js/step-why.js');
require('../js/methods-limits.js'); // [EN] sposób „Z definicji”
/** @type {string[]} */
const QUERIES = require('../scripts/steps-check/queries.js');

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) { if (cond) pass++; else { fail++; console.log('  ✗ ' + name + (got === undefined ? '' : ' → ' + JSON.stringify(got))); } }
/** @param {string} q @returns {any} */
const sol = (q) => { const r = /** @type {any} */ (S.run(q)); return r && r.explain && r.explain.solution; };
/** @param {any[]} list @returns {any[]} karty razem z podkrokami */
const deep = (list) => list.flatMap((k) => [k, ...((k.zmiana && k.zmiana.jak) || [])]);
/** @param {string} q @returns {any[]} karty pierwszego sposobu */
const cards = (q) => V.flattenVariant(sol(q).sposoby[0].elementy);
/** @param {string} q @param {RegExp} co @returns {any} */
const krok = (q, co) => deep(cards(q)).find((k) => co.test(k.co)) || {};
/** @param {string} q */
const bad = (q) => deep(cards(q)).map((k) => k.błąd).filter(Boolean).join(' ');
/** @param {string} t */
const plain = (t) => String(t).replace(/[⟦⟧⦃⦄⦅⦆]/g, '');

// 1. wszystkie zadania z rachunku
const CALC = /pochodna|^Całka|^Pole$|^Styczna$/i;
const WŁASNE = ['pochodna x/(x+1)', 'pochodna ln(x)/x^2', 'pochodna x^x', 'pochodna e^(sin(x^2))', 'pochodna t*sin(t) po t', 'pochodna a*t^2 po t', 'pochodna 5', 'druga pochodna x*sin(x)', 'piąta pochodna x^6', 'druga pochodna x^3 w x=2',
    'pochodna x^3*sin(x^2) w x=2', 'całka t*e^(t^2) dt', 'całka u^2*e^u du', 'całka x^2*cos(x)', 'całka (3x+5)/(x^2+2x+5)', 'całka (2x+3)/(x^2+2x+1)', 'całka 1/(x^2+2x+1)', 'całka x^4/(x^2+1)', 'całka x^3/(x^2-1)', 'całka x*e^(x^2) od 1 do 2',
    'całka (x+1)(x+2)', 'całka tg(x)^2', 'całka arctg(x)', 'całka 5', 'pole między x^3 i x', 'styczna x^2 w x=1'];
// [EN] zadania z rachunku poznane po treści, niezależnie od silnika: żadne nie może po cichu stracić kroków
const RACHUNEK = /f'\(|pochodn|całk|^pole |styczn|^d(\^\d)?\/dx/i;
let n = 0, from = 0, how = 0, err = 0;
for (const q of new Set(QUERIES.concat(WŁASNE))) {
    const r = /** @type {any} */ (S.run(q));
    const ma = !!r && !!r.explain && CALC.test(r.explain.title) && r.explain.steps.length > 1;
    ok('zadanie z rachunku ma kroki, a inne nie udaje rachunku: ' + q, ma === RACHUNEK.test(q), r && r.text);
    if (!ma) continue;
    n++;
    for (const m of r.explain.methods || [r.explain]) for (const [i, st] of m.steps.entries()) {
        ok('każdy krok rachunku ma akcję albo etap: ' + q + ' / ' + st.label, !!(st.akcja || st.klucz));
        if (!WHY.isStatement(st.label)) ok('„dlaczego”: ' + q + ' / ' + st.label, WHY.describe(st, r.explain.title, m, i).dlaczego !== '');
    }
    const s = r.explain.solution;
    if (!s) { ok('natywne: ' + q, false); continue; }
    const e = V.validateSolution(s, { rules: FORMULAS, concepts: CONCEPTS });
    ok('walidator: ' + q, e.length === 0, e);
    ok('wynik bez zmian: ' + q, s.wynik.zapis === r.text, s.wynik.zapis);
    for (const w of s.sposoby.filter((/** @type {any} */ x) => /^rachunek/.test(x.id))) {
        const ks = V.flattenVariant(w.elementy), all = deep(ks);
        ok('plan ≥ 2 i opis: ' + q, w.plan.length >= 2 && w.opis.length > 20 && !/undefined/.test(w.opis + w.plan), [w.plan, w.opis]);
        ok('każdy etap ma kartę, po kolei: ' + q, w.plan.every((/** @type {string} */ _p, /** @type {number} */ i) => ks.some((k) => k.etap === i)) && ks.every((k, i) => !i || k.etap >= ks[i - 1].etap), ks.map((k) => k.etap));
        for (const k of all) {
            const words = [k.dlaczego, k.błąd || ''].join(' ');
            ok('opis bez surowego zapisu: ' + q + ' / ' + k.co, !/undefined|NaN|null|\\text|[²³√⟦⦃]/.test(words) && (words.split('$').length - 1) % 2 === 0, words);
            if (k.błąd) { err++; ok('karta błędu krótka: ' + q, k.błąd.replace(/\$[^$]*\$/g, 'X').split(/\s+/).length <= 32, k.błąd); }
            ok('zapis na wierzchu najwyżej 4 linie: ' + q + ' / ' + k.co, !ks.includes(k) || k.po.zapis.split('\n').length <= 4 || k.co === 'Całkuję każdą część' || k.co === 'Całka sumy to suma całek', k.po.zapis);
            ok('krok nie jest pusty, a iloczyn nie ma gołego minusa: ' + q + ' / ' + k.co, plain(k.po.zapis).trim() !== '' && !/· −/.test(plain(k.po.zapis)), k.po.zapis);
            if (!ks.includes(k)) how++;
            if (!k.przed) continue;
            from++;
            ok('przejście naprawdę coś zmienia: ' + q + ' / ' + k.co, plain(k.przed.zapis) !== plain(k.po.zapis) && !/\\text\{.*[⟦⦃⦅]/.test([...X.stepToLatex(k.przed.zapis, ''), ...X.stepToLatex(k.po.zapis, '')].join('')), [k.przed.zapis, k.po.zapis]);
            // [EN] ⇔ tylko między równaniami (całka cykliczna); „=” nigdy do przybliżenia
            ok('relacja przejścia: ' + q + ' / ' + k.co, k.relacja === '⇔' ? / = /.test(k.przed.zapis) && / = /.test(k.po.zapis) : k.relacja === '=' ? !/≈/.test(k.po.zapis) : k.relacja === '→', [k.relacja, k.po.zapis]);
        }
        ok('ta sama przestroga raz na sposób: ' + q, (() => { const b = all.map((k) => k.błąd && k.błąd.split('.')[0]).filter(Boolean); return new Set(b).size === b.length; })());
    }
}
ok('zadań z rachunku jest dużo, z przejściami, podkrokami i kartami błędów', n > 130 && from > 200 && how > 120 && err > 150, { n, from, how, err });

// 2. zadania z opisu etapu
const Q = 'pochodna (x^2+1)/(x-1)', w = krok(Q, /^Wstawiam do wzoru/);
ok('iloraz: plan', sol(Q).sposoby[0].plan.join(' | ') === 'Nazywam licznik i mianownik | Liczę ich pochodne | Wstawiam do wzoru | Zapisuję wynik', sol(Q).sposoby[0].plan);
ok('iloraz: jedna linia na wierzchu, rachunek licznika pod spodem', !w.po.zapis.includes('\n') && plain(w.po.zapis).split(' = ').length === 3 && w.zmiana.jak.length === 2, w);
ok('iloraz: przejście od pochodnej ułamka', w.przed.zapis === '((x² + 1)/(x − 1))′' && w.relacja === '=', w.przed);
ok('iloraz: karty o kolejności i o minusie przed nawiasem', /Plus zamiast minusa/.test(w.błąd) && /-\\left\(x\^\{2\}\+1\\right\)=-x\^\{2\}-1/.test(w.zmiana.jak[0].błąd), [w.błąd, w.zmiana.jak[0].błąd]);
ok('iloraz: długi wzór nie wchodzi do karty błędu (ucięty na telefonie)', /każdy wyraz w nim zmienia znak/.test(bad('pochodna (x+1)/(x*sin(x))')) && !/dotyczy całego nawiasu: /.test(bad('pochodna (x+1)/(x*sin(x))')), bad('pochodna (x+1)/(x*sin(x))'));
ok('iloraz z jednym wyrazem bez karty o nawiasie', !/całego nawiasu/.test(bad('pochodna x/(x+1)')));
for (const q of ['całka x*ln(x)', 'całka x*e^(x^2)', 'całka e^x*sin(x)']) {
    const c = krok(q, /^Sprawdzenie/);
    ok('sprawdzenie: jedna linia na wierzchu, rachunek zwinięty: ' + q, !c.po.zapis.includes('\n') && / ✓$/.test(c.po.zapis) && c.zmiana.jak.length >= 1 && c.zmiana.jak.every((/** @type {any} */ j) => j.po.zapis.split('\n').length <= 7), c);
}
ok('całka: plan podstawienia mówi o t i x', sol('całka x*e^(x^2)').sposoby[0].plan.join(' | ') === 'Wybieram podstawienie | Całkuję po t | Wracam do x | Sprawdzam wynik');
ok('sposób „Z definicji” nadal jest przy pochodnej', sol('pochodna x^2').sposoby.some((/** @type {any} */ x) => x.nazwa === 'Z definicji') && sol('pochodna x^2 w x=3').sposoby.some((/** @type {any} */ x) => x.nazwa === 'Z definicji'));
ok('całka cykliczna: dwa sposoby, polecany pierwszy', sol('całka e^x*sin(x)').sposoby.map((/** @type {any} */ x) => x.nazwa + (x.polecany ? '*' : '')).join() === 'Dwa razy przez części*,Gotowy wzór');

// 3. zmienna w opisach: po podstawieniu mówimy o t, a gdy zadanie jest w t, o u
ok('po podstawieniu opis mówi o t', /z \$t\$/.test(krok('całka x*e^(x^2)', /^Stałą wyłączam/).dlaczego) && /x\$, więc w miejsce \$t\$/.test(krok('całka x*e^(x^2)', /^Wracam/).dlaczego));
ok('zadanie w t: podstawienie u', /literą \$u\$/.test(krok('całka t*e^(t^2) dt', /^Podstawienie/).dlaczego) && /\$t\$, więc w miejsce \$u\$/.test(krok('całka t*e^(t^2) dt', /^Wracam/).dlaczego));
for (const q of ['pochodna t*sin(t) po t', 'całka t*e^(t^2) dt', 'całka u^2*e^u du']) ok('w opisach nie ma obcego x: ' + q, deep(cards(q)).every((k) => !/\$[^$]*(?<![a-z\\])x(?![a-z])[^$]*\$/.test(k.dlaczego + (k.błąd || ''))), deep(cards(q)).map((k) => k.dlaczego));
ok('litera w zadaniu jest stałą', /Inna litera/.test(krok('pochodna a*t^2 po t', /^Stała zostaje/).dlaczego));

// 4. karty błędów tylko tam, gdzie pomyłka jest możliwa
ok('środek: karta podaje brakujący czynnik', /\^\{\\prime\}=2x\$/.test(bad('pochodna sin(x^2)')), bad('pochodna sin(x^2)'));
ok('środek z pochodną 1: bez karty', bad('pochodna sin(x+1)') === '', bad('pochodna sin(x+1)'));
ok('+ C tylko w całce nieoznaczonej', /\$\+C\$/.test(bad('całka x^2')) && !/\+C/.test(bad('całka x^2 od 0 do 1')));
ok('granice: inne dla t', /dla \$t\$ granice byłyby inne: \$1\$ i \$4\$/.test(bad('całka x*e^(x^2) od 1 do 2')), bad('całka x*e^(x^2) od 1 do 2'));
ok('granice takie same dla t i x: bez karty', !/granice byłyby/.test(bad('całka x*e^(x^2) od 0 do 1')));
ok('dolna granica zero, a F(0) nie jest zerem', /F\(0\)=0\{,\}5/.test(bad('całka x*e^(x^2) od 0 do 1')) && !/F\(0\)/.test(bad('całka x^2 od 0 do 3')), bad('całka x*e^(x^2) od 0 do 1'));
ok('części: role u i dv', /Zamiana ról \$u\$ i \$dv\$/.test(bad('całka x*ln(x)')) && /Zamiana ról/.test(bad('całka x*e^x')));
ok('dx przy podstawieniu', /zostawienie \$dx\$/.test(bad('całka x*e^(x^2)')) && !/zostawienie/.test(bad('całka (x+1)^5')), bad('całka (x+1)^5'));

// 5. prawdziwe równości w miejscach, które były skrótem albo nieprawdą
ok('trójmian bez pierwiastków: osobno logarytm i arcus tangens', plain(krok('całka (3x+5)/(x^2+2x+5)', /^Korzystam z tablicy/).po.zapis).includes('∫ 2/((x + 1)² + 4) dx = 2/2 · arctg((x + 1)/2)') && /^3\/2 · ∫/.test(krok('całka (3x+5)/(x^2+2x+5)', /^Licznik to/).po.zapis));
ok('mianownik kwadratem: całka przed sprawdzeniem, bez „1(x + 1)²”', krok('całka 1/(x^2+2x+1)', /^Całkuję ułamki/).po.zapis === '∫ 1/(x + 1)² dx = −1/(x + 1)' && krok('całka 1/(x^2+2x+1)', /^Mianownik/).po.zapis.endsWith(' = (x + 1)²'));
ok('przybliżenie bez „= ≈”', /** @type {any} */ (S.run('pochodna sin(x) w x=2')).text === 'f′(2) ≈ −0,416147');
ok('stała przed ilorazem nie znika po cichu', plain(krok('pochodna 3x/(x+1)', /^Stała zostaje/).po.zapis) === '(3x/(x + 1))′ = 3 · (x/(x + 1))′');

// 6. po recenzji PR 57
for (const [q, kw] of [['pochodna (x+1)/(x*sin(x))', '(x · sin(x))²'], ['pochodna x/e^(2x)', '(e^(2x))²'], ['pochodna sin(x)/e^x', '(e^x)²'], ['pochodna x/2^x', '(2^x)²'], ['pochodna sin(x)/√x', '(√x)²'], ['pochodna x/sin(x)^2', '(sin²(x))²']]) {
    const k = krok(q, /^Wstawiam do wzoru/), linie = deep(cards(q)).filter((c) => /^(Wstawiam do wzoru|Wymnażam|Zapisuję ułamek)/.test(c.co)).map((c) => c.po.zapis);
    const last = cards(q).filter((c) => /^Wstawiam do wzoru/.test(c.co)).pop();
    ok('iloraz: cały mianownik do kwadratu w nawiasie: ' + q, plain(last.po.zapis).includes('/' + kw) && linie.every((z) => !/\\text\{/.test(X.stepToLatex(z, '').join(''))), [k.po.zapis, linie]);
}
for (const q of ['całka (x^3+2x^2+x)/(x^2+2x+1)', 'całka (x^3-x)/(x^2-1)', 'całka (x^3+x)/(x^2+1)']) {
    ok('dzielenie bez reszty: sam wielomian: ' + q, sol(q).sposoby[0].plan.join(' | ') === 'Dzielę wielomiany | Całkuję wielomian | Sprawdzam wynik' && cards(q).map((k) => k.co).join(' | ') === 'Całka | Dzielę licznik przez mianownik | Całkuję potęgę | Sprawdzenie | Wynik', cards(q).map((k) => k.co));
}
ok('dzielenie z resztą: etap reszty zostaje', sol('całka x^3/(x^2-1)').sposoby[0].plan.includes('Zajmuję się resztą'), sol('całka x^3/(x^2-1)').sposoby[0].plan);
for (const [q, środek] of [['całka e^x/(e^x+1)', '(e^x + 1)′ = (e^x)′ + (1)′'], ['całka cos(x)/(sin(x)+2)', '(sin(x) + 2)′ = (sin(x))′ + (2)′'], ['całka 1/sqrt(x^2+1)', '(x + √(x² + 1))′ = (x)′ + (√(x² + 1))′'], ['całka 1/(e^x+1)', '(e^x + 1)′ = (e^x)′ + (1)′']]) {
    const jak = krok(q, /^Sprawdzenie/).zmiana.jak, suma = / [+−] (?![^(]*\))/.test(S.run(q).text.replace(/ \+ C$/, '').replace(/\|[^|]*\|/g, '|u|'));
    ok('sprawdzenie: suma w środku to nie suma w wyniku: ' + q, jak.some((/** @type {any} */ j) => j.po.zapis.split('\n').includes(środek)) && jak.filter((/** @type {any} */ j) => /^Rozbijam na sumę/.test(j.co)).length === (suma ? 1 : 0), jak.map((/** @type {any} */ j) => j.co + ': ' + j.po.zapis));
}
const ab = krok('całka 1/(2x^2-3x+1)', /^Wstawiam A i B/);
ok('ułamki proste przy a ≠ 1: te same mianowniki przed i po', ab.przed.zapis === '1/(2 · (x − 1/2)(x − 1)) = A/(x − 1/2) + B/(x − 1)' && ab.po.zapis === '1/(2 · (x − 1/2)(x − 1)) = −1/(x − 1/2) + 1/(x − 1)', [ab.przed, ab.po]);
for (const q of ['całka arctg(2x)', 'całka e^x/(e^x+1)']) {
    const opisy = cards(q).filter((k) => /^Wracam do zmiennej/.test(k.co)).map((k) => k.dlaczego);
    ok('podstawienie w podstawieniu: najpierw t, na końcu x: ' + q, opisy.length === 2 && /^Najpierw wracam do \$t\$, więc w miejsce \$u\$/.test(opisy[0]) && /^Zadanie było o \$x\$/.test(opisy[1]), opisy);
}
ok('F(0) zaokrąglone ma ≈, dokładne =', /F\(0\)\\approx 0\{,\}333333/.test(bad('całka od 0 do 1 z x^2*e^(x^3)')) && /F\(0\)\\approx 1\{,\}35914/.test(bad('całka x*e^(x^2+1) od 0 do 1')), bad('całka x*e^(x^2+1) od 0 do 1'));
ok('granica dla t zaokrąglona: ≈ jako znak, nie tekst', /\$1\$ i \$\\approx 4\{,\}14159\$/.test(bad('całka sin(3x+1) od 0 do pi/3')), bad('całka sin(3x+1) od 0 do pi/3'));
ok('granice dla t także przy podstawieniu w składniku sumy', /granice byłyby inne: \$1\$ i \$4\$/.test(bad('całka (x*e^(x^2) + sin(2x)) od 1 do 2')), bad('całka (x*e^(x^2) + sin(2x)) od 1 do 2'));
ok('całka cykliczna: nazwa funkcji i zmienna z zadania', /\$e\^\{ax\}\$ i cosinusa/.test(krok('całka e^x*cos(x)', /^Całkuję przez części$/).dlaczego) && /i sinusa/.test(krok('całka e^x*sin(x)', /^Całkuję przez części$/).dlaczego)
    && /\$e\^\{at\}\$ i cosinusa/.test(krok('całka e^t*cos(t) dt', /^Całkuję przez części$/).dlaczego) && /\$e\^\{at\}\\,dt\$/.test(krok('całka e^t*cos(t) dt', /drugi raz/).dlaczego));
ok('stała razy ujemna pochodna w nawiasie', plain(krok('pochodna 3*(x+1)/(x-1)', /^Mnożę przez stałą/).po.zapis) === '3 · (−2/(x − 1)²) = −6/(x − 1)²' && plain(krok('pochodna 3*(1/x)*cos(x)', /^Mnożę przez stałą/).po.zapis).startsWith('3 · (−('));
ok('miejsce zerowe: funkcja może, a nie musi zmienić znak', /może zmienić znak/.test(krok('pole pod x^2 od -1 do 1', /^Szukam miejsc/).dlaczego));
ok('litera przed całką to stała, nie liczba; π to liczba', /Inna litera/.test(krok('całka a*x^2', /^Stałą wyłączam/).dlaczego) && !/liczb/.test(krok('całka a*x^2', /^Mnożę przez wyłączoną/).dlaczego) && /^Czynnik liczbowy/.test(krok('całka pi*x^2', /^Stałą wyłączam/).dlaczego));

console.log((fail ? '❌ calculus-native: ' + fail + ' błędów, ' : '✅ calculus-native: ') + pass + ' ok (zadań ' + n + ', przejść ' + from + ', podkroków ' + how + ', kart błędów ' + err + ')');
process.exit(fail ? 1 : 0);
