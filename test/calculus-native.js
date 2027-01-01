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
let n = 0, from = 0, how = 0, err = 0;
for (const q of new Set(QUERIES.concat(WŁASNE))) {
    const r = /** @type {any} */ (S.run(q));
    // [EN] zadanie z listy, które straciło kroki, ma być błędem, a nie cichym pominięciem
    if (WŁASNE.includes(q)) ok('zadanie ma kroki: ' + q, !!r && !!r.explain && r.explain.steps.length > 1, r && r.text);
    if (!r || !r.explain || !CALC.test(r.explain.title)) continue;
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
            if (!ks.includes(k)) how++;
            if (!k.przed) continue;
            from++;
            ok('przejście naprawdę coś zmienia: ' + q + ' / ' + k.co, plain(k.przed.zapis) !== plain(k.po.zapis) && !/\\text\{.*[⟦⦃⦅]/.test(X.stepToLatex(k.przed.zapis, '') + X.stepToLatex(k.po.zapis, '')), [k.przed.zapis, k.po.zapis]);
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

console.log((fail ? '❌ calculus-native: ' + fail + ' błędów, ' : '✅ calculus-native: ') + pass + ' ok (zadań ' + n + ', przejść ' + from + ', podkroków ' + how + ', kart błędów ' + err + ')');
process.exit(fail ? 1 : 0);
