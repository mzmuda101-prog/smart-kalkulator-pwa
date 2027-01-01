// @ts-check
// Algebra na natywnym modelu kroków (js/math-steps.js → algebraSolution): plan etapów, opis metody, „Pokaż przejście”,
// podkroki „Pokaż, jak” i karty częstych błędów. Wszystkie zadania algebraiczne z listy SymPy przechodzą przez walidator.
const S = require('../js/math-steps.js');
['math-calculus', 'math-limits', 'math-complex', 'math-matrix', 'math-series', 'math-ode'].forEach((m) => require('../js/' + m + '.js'));
const V = require('../js/solution-model.js'), { FORMULAS } = require('../js/step-formulas.js'), { CONCEPTS } = require('../js/concepts.js'), X = require('../js/expr-to-latex.js');
const QUERIES = require('../scripts/steps-check/queries.js');

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) { if (cond) pass++; else { fail++; console.log('  ✗ ' + name + (got === undefined ? '' : ' → ' + JSON.stringify(got))); } }
/** @param {string} q @returns {any} */
const sol = (q) => { const r = /** @type {any} */ (S.run(q) || S.runBare(q)); return r && r.explain && r.explain.solution; };
/** @param {string} q @param {string} [name] @returns {any[]} karty sposobu */
const cards = (q, name) => { const s = sol(q), w = name ? s.sposoby.find((/** @type {any} */ x) => x.nazwa === name) : s.sposoby[0]; return w ? V.flattenVariant(w.elementy) : []; };
/** @param {any[]} list @returns {any[]} karty razem z podkrokami */
const deep = (list) => list.flatMap((k) => [k, ...((k.zmiana && k.zmiana.jak) || [])]);
/** @param {string} t */
const plain = (t) => t.replace(/[⟦⟧⦃⦄⦅⦆]/g, '');

// 1. wszystkie zadania z algebry
const ALG = /^(Równanie( trygonometryczne)?|Układ.*|Nierówność|Upraszczanie.*)$/;
const raws = [...new Set((Array.isArray(QUERIES) ? QUERIES : Object.values(QUERIES).flat()).map((/** @type {any} */ x) => typeof x === 'string' ? x : x.q || x[0]))];
let n = 0, from = 0, how = 0;
for (const q of raws) {
    const r = /** @type {any} */ (S.run(q) || S.runBare(q));
    if (!r || !r.explain || !ALG.test(r.explain.title) || r.explain.steps.length < 2) continue;
    n++;
    const s = r.explain.solution;
    if (!s) { ok('natywne: ' + q, false); continue; }
    const e = V.validateSolution(s, { rules: FORMULAS, concepts: CONCEPTS });
    ok('walidator: ' + q, e.length === 0, e);
    ok('wynik bez zmian: ' + q, s.wynik.zapis === r.text, s.wynik.zapis);
    for (const w of s.sposoby) {
        const ks = V.flattenVariant(w.elementy);
        ok('plan ≥ 2 i opis: ' + q, w.plan.length >= 2 && w.opis.length > 20 && !/^Kroki$/.test(w.plan[0]), [w.plan, w.opis]);
        ok('każdy etap ma kartę, po kolei: ' + q, w.plan.every((/** @type {string} */ _p, /** @type {number} */ i) => ks.some((k) => k.etap === i)) && ks.every((k, i) => !i || k.etap >= ks[i - 1].etap), ks.map((k) => k.etap));
        for (const k of deep(ks)) {
            if (k.reguła && !k.dlaczego && ks.includes(k)) ok('dlaczego: ' + q + ' / ' + k.co, false);
            if (k.przed) { from++; ok('przejście naprawdę coś zmienia: ' + q + ' / ' + k.co, plain(k.przed.zapis) !== plain(k.po.zapis) && !/\\text\{.*[⟦⦃⦅]/.test(X.stepToLatex(k.przed.zapis, '')), [k.przed.zapis, k.po.zapis]); }
            if (!ks.includes(k)) how++;
        }
    }
}
ok('zadań algebraicznych jest dużo, z przejściami i podkrokami', n > 250 && from > 500 && how > 200, { n, from, how });

// 2. pięć zadań ze zdjęcia
const U = 'rozwiąż 3x - 2y = 12; x + 4y = -10', wU = sol(U).sposoby;
ok('układ: trzy metody, każda z innym opisem', wU.length === 3 && new Set(wU.map((/** @type {any} */ w) => w.opis)).size === 3, wU.map((/** @type {any} */ w) => w.opis));
ok('układ: 4–6 głównych kart w każdej metodzie', wU.every((/** @type {any} */ w) => { const c = V.flattenVariant(w.elementy).length; return c >= 4 && c <= 6; }), wU.map((/** @type {any} */ w) => V.flattenVariant(w.elementy).length));
const sub = cards(U, 'Podstawianie').find((k) => /^Podstawiam/.test(k.co));
ok('układ: rachunek podrównania w „Pokaż, jak”', !!sub && sub.zmiana.jak.length === 5 && /\ny = −3$/.test(sub.po.zapis), sub);
ok('układ: bez „Mnożę” i bez powtórzonych linii', wU.every((/** @type {any} */ w) => { const l = deep(V.flattenVariant(w.elementy)); return !l.some((k) => /^Mnożę$/.test(k.co)); }));
ok('układ bez jedynki: podstawianie nie jest polecane w opisie', /^Najlepszy, gdy/.test(sol('rozwiąż 3x + 2y = 7; 5x - 3y = 1').sposoby[0].opis));

const Q = 'rozwiąż 2x^2 - 7x + 3 = 0', dwa = cards(Q, 'Delta').find((k) => k.co === 'Liczę dwa rozwiązania');
ok('kwadratowe: −(−7), dopiero potem 7', !!dwa && /⟦\(−\(−7\) − 5\) \/ \(2 · 2\)⟧ = \(7 − 5\)\/4 = 2\/4 = 1\/2/.test(dwa.po.zapis), dwa && dwa.po.zapis);
ok('kwadratowe: karta błędu o podwójnym minusie', !!dwa && /\$-b=7\$/.test(dwa.błąd || ''), dwa && dwa.błąd);
ok('kwadratowe: b > 0 bez karty o minusie', !cards('rozwiąż x^2 + 5x + 6 = 0', 'Delta').some((k) => k.błąd));
ok('kwadratowe: ułamek b < 0 w karcie błędu', cards('rozwiąż x^2 - x/2 - 3 = 0').some((k) => (k.błąd || '').includes('-b=\\frac{1}{2}')) && cards('rozwiąż x^2 - 1,5x - 1 = 0').some((k) => (k.błąd || '').includes('-b=1{,}5')));
ok('kwadratowe: grupowanie daje iloczyn', cards(Q, 'Grupowanie').some((k) => plain(k.po.zapis) === '(x − 3)(2x − 1) = 0'), cards(Q, 'Grupowanie').map((k) => k.po.zapis));
/** @param {string} t @param {number} x */
const at = (t, x) => Function('x', 'return ' + plain(t).replace(/−/g, '-').replace(/·/g, '*').replace(/²/g, '**2').replace(/(\d)(?=x|\()/g, '$1*').replace(/x(?=\()/g, 'x*').replace(/\)(?=\()/g, ')*'))(x);
for (const [a, b, c] of [[2, -7, 3], [6, 1, -2], [3, 10, 3], [4, -4, -3], [2, 5, -3], [10, -7, 1], [6, -13, 6], [2, -3, -2]]) { // [EN] każda linia grupowania to ten sam wielomian, liczony niezależnie od silnika
    const q = 'rozwiąż ' + a + 'x^2 ' + (b < 0 ? '- ' + -b : '+ ' + b) + 'x ' + (c < 0 ? '- ' + -c : '+ ' + c) + ' = 0', ks = cards(q, 'Grupowanie');
    ok('grupowanie jest: ' + q, ks.length > 0);
    const lines = ks.slice(0, ks.findIndex((k) => /^Przyrównuję/.test(k.co))).flatMap((k) => k.po.zapis.split('\n')).filter((l) => / = 0$/.test(l));
    ok('grupowanie równoważne: ' + q, lines.length >= 4 && lines.every((l) => [-2, 0.5, 3].every((x) => Math.abs(at(l.replace(/ = 0$/, ''), x) - (a * x * x + b * x + c)) < 1e-9)), lines);
}

const P = cards('rozwiąż 3^(2x-1) = 27^(x-2)');
ok('wykładnicze: skąd 3 zamiast 27', /27 = 3³/.test(P[1].po.zapis) && /3\^\(3\(x − 2\)\)/.test(P[1].po.zapis), P[1].po.zapis);
ok('wykładnicze: sprawdzenie na potęgach', P.some((k) => k.co === 'Sprawdzenie' && /3⁹/.test(k.po.zapis) && !/19683/.test(k.po.zapis)));

const R = cards('uprość 1/(√3 - 1)');
ok('niewymierność: reguła sprzężenia i policzony mianownik', R[1].reguła === 'sprzezenie' && R.some((k) => plain(k.po.zapis).includes('(√3)² − 1² = 3 − 1 = 2')), R.map((k) => [k.reguła, k.po.zapis]));
ok('sin(2x)/cos(x): dziedzina i „czynnik”, nie „nawias”', cards('uprość sin(2x)/cos(x)').some((k) => k.po.zapis === 'cos(x) ≠ 0') && cards('uprość sin(2x)/cos(x)').every((k) => !/nawias/.test(k.dlaczego || '')));
const T1 = cards('uprość (1 - cos(x)^2)/sin(x)');
ok('(1 − cos²x)/sin x = sin x z zastrzeżeniem', T1.some((k) => k.po.zapis === 'sin(x) ≠ 0') && T1[T1.length - 1].po.zapis === 'sin(x)');

/** @param {string} q */
const last = (q) => { const c = cards(q); return c[c.length - 1].dlaczego || ''; };
ok('z² + 2z + 5 = 0: podpowiedź „w C”', /„w C”/.test(last('rozwiąż z^2 + 2z + 5 = 0')) && /„w C”/.test(last('rozwiąż x^2 + 4 = 0')), last('rozwiąż x^2 + 4 = 0'));
ok('dopisane „w C” naprawdę liczy', /i/.test(String((/** @type {any} */ (S.run('rozwiąż z^2 + 2z + 5 = 0 w C')) || {}).text)) && /i/.test(String((/** @type {any} */ (S.run('rozwiąż x^2 + 4 = 0 w C')) || {}).text)));
ok('nierówność bez podpowiedzi „w C”', !deep(cards('rozwiąż x^2 + 2x + 5 > 0')).some((k) => /w C/.test(k.dlaczego || '')));

// 3. karty częstych błędów
/** @param {string} q */
const bad = (q) => deep(cards(q)).map((k) => k.błąd).filter(Boolean).join(' ');
ok('błąd: dziedzina w równaniu wymiernym', /dziedzin/i.test(bad('rozwiąż 2/(x-1) = 3/(x+2)')), bad('rozwiąż 2/(x-1) = 3/(x+2)'));
ok('błąd: dziedzina w logarytmach', /logarytm/.test(bad('rozwiąż log_2(x) + log_2(x+2) = 3')));
ok('błąd: znak nierówności po dzieleniu przez ujemną', /x > -2.*x < -2/.test(bad('rozwiąż -2x + 3 > 7')), bad('rozwiąż -2x + 3 > 7'));
ok('dzielenie przez dodatnią bez karty o znaku', bad('rozwiąż 2x + 3 > 7') === '');

// 4. „Pokaż przejście”: kolor ma to, co przeszło na drugą stronę
const M = deep(cards('rozwiąż 5x - 7 = 2x + 8')).find((k) => /^Przenoszę/.test(k.co));
ok('przejście: przeniesione wyrazy w kolorze po obu stronach', !!M && M.przed.zapis === '5x − ⦅7⦆ = ⦃2x⦄ + 8' && M.po.zapis === '5x − ⦃2x⦄ = 8 + ⦅7⦆', M && [M.przed.zapis, M.po.zapis]);

console.log((fail ? '❌ ' + fail + ' błędów, ' : '✅ algebra-native: ') + pass + ' ok (zadań ' + n + ', przejść ' + from + ', podkroków ' + how + ')');
process.exit(fail ? 1 : 0);
