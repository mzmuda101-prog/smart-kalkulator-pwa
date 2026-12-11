// @ts-check
// [EN] Rejestr funkcji (js/math-fns.js) kontra KAŻDY silnik. Atakuje klasę błędów „funkcja znana w jednym
//      silniku, w innym rozpada się na litery” (arcctg w pochodnej dawało −acr/sin²(x), 2026-12-11)
//      i „stopnie zależne od zapisu argumentu” (arcsin(√2/2) w radianach, sin(30) w stopniach).
//      Nowy wpis w rejestrze jest tu sprawdzany sam — bez dopisywania testu.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const { api } = require(path.join(root, 'test', '_bootstrap.js'));
const FNS = require(path.join(root, 'js', 'math-fns.js'));
const N = global.window.MATM0_NUMERIC;
const S = global.window.MATM0_STEPS;
const K = S._core;

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) pass++;
    else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + String(got)); }
}
const close = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
const X0 = 0.3; // [EN] w dziedzinie każdej funkcji z rejestru (arcsin, ln, log…)

for (const F of FNS.list) {
    const ref = F.f(X0);
    const dRef = (F.f(X0 + 1e-6) - F.f(X0 - 1e-6)) / 2e-6;
    for (const name of F.names) {
        // [EN] liczby (wykresy, radiany): każdy alias liczy to samo
        let v = NaN; try { v = N.compileGraphExpression(name + '(x)')(X0); } catch (e) { v = NaN; }
        ok('liczby: ' + name + '(0,3)', close(v, ref), v);
        // [EN] parser kroków: alias to JEDNA funkcja (nie iloczyn liter), z wartością z rejestru
        let p = null; try { p = K.parse(name + '(x)', { calculus: true }); } catch (e) { p = null; }
        let pv = NaN; try { pv = p ? K.evalNum(p, { x: X0 }) : NaN; } catch (e) { pv = NaN; }
        ok('kroki: ' + name + '(x) to funkcja ' + F.id, close(pv, ref), pv);
        // [EN] pochodna: wynik z silnika czytamy z powrotem i porównujemy z różnicą centralną
        const r = api.evalCalcExpression('pochodna ' + name + '(x)');
        const m = r && r.text ? /^f′\(x\) = (.+)$/.exec(r.text) : null;
        let dv = NaN; try { dv = m ? K.evalNum(K.parse(m[1], { calculus: true }), { x: X0 }) : NaN; } catch (e) { dv = NaN; }
        ok('pochodna ' + name + '(x) zgadza się liczbowo', close(dv, dRef), r && r.text);
        ok('pochodna ' + name + '(x) pisze szkolną nazwę', !!r && !!r.text && !/\b(?:asin|acos|atan|acot|tan|cot|csc)\(/.test(r.text), r && r.text);
    }
}

// [EN] Stopnie rozstrzyga argument, nie zapis: ta sama liczba 30 na różne sposoby → sin = 0,5
for (const arg of ['30', '(30)', '√900', 'sqrt(900)', '2·15', '60/2', '|−30|', 'abs(-30)', 'round(30,2)', '3·√100', 'arcsin(0,5)']) {
    const r = api.evalCalcExpression('sin(' + arg + ')');
    ok('sin(' + arg + ') = 0,5 (stopnie)', !!r && close(/** @type {number} */ (r.value), 0.5), r && r.value);
}
// [EN] π, x, e albo jawne „rad” w argumencie → radiany
for (const [q, want] of /** @type {[string, number][]} */ ([['sin(π/6)', 0.5], ['sin(pi/2)', 1], ['sin(1 rad)', Math.sin(1)], ['cos(2π)', 1], ['sin(30°)', 0.5]])) {
    const r = api.evalCalcExpression(q);
    ok(q + ' = ' + want, !!r && close(/** @type {number} */ (r.value), want), r && r.value);
}
// [EN] arcus: stopnie z „°” i ten sam kąt w radianach pod wynikiem (decyzja Mateusza 2026-12-11)
for (const [q, deg, rad] of /** @type {[string, number, string][]} */ ([
    ['arcsin(1/2)', 30, 'π/6 rad'], ['arcsin(√2/2)', 45, 'π/4 rad'], ['arcsin(-1)', -90, '−π/2 rad'], ['arccos(1/2)', 60, 'π/3 rad'],
    ['arctg(1)', 45, 'π/4 rad'], ['arcctg(-1)', 135, '3π/4 rad'], ['arc tg(√3)', 60, 'π/3 rad'], ['arcsin(0,3)', 17.4576031237, '≈ 0,3047 rad'],
])) {
    const r = api.evalCalcExpression(q);
    const row = r && r.explain && r.explain.textRows && r.explain.textRows[0];
    ok(q + ' = ' + deg + '°', !!r && close(/** @type {number} */ (r.value), deg) && r.unit === '°', r && (r.value + ' ' + r.unit));
    ok(q + ' → ' + rad, !!row && row[1] === rad, row && row[1]);
}
ok('2·arcsin(1/2) to liczba bez dopisku (shortcut w numeric-eval)', (r => !!r && r.value === 60 && !r.explain)(api.evalCalcExpression('2arcsin(1/2)')));
ok('piText: 0 i 2π', FNS.piText(0) === '0' && FNS.piText(2 * Math.PI) === '2π' && FNS.piText(1) === null);

console.log((fail ? '❌' : '✅') + ' math-fns: ' + pass + '/' + (pass + fail) + ' PASS');
process.exit(fail ? 1 : 0);
