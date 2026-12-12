// @ts-check
// [EN] „uprość” sumy i różnicy sinusów/cosinusów (D4b, js/math-steps.js trigSumProduct). Atakuje klasę:
//      każda para funkcji (sin, cos) × znak (+, −) × kąty liniowe (też mniejszy kąt pierwszy, ułamki, stała).
//      Wynik = wyrażenie liczbowo, bez kąta ujemnego w wyniku; każdy zapis w krokach liczbowo równy; każdy krok
//      (poza nagłówkiem i wynikiem) z regułą; przy kącie 3× dwa sposoby z tym samym wynikiem.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
const K = S._core;

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) pass++;
    else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + String(got)); }
}
/** zapis z kroku (po prawej od ostatniego „=”) jako liczba dla x @param {string} t @param {number} x */
function val(t, x) {
    const src = t.replace(/[⟦⟧]/g, '').replace(/−/g, '-').replace(/·/g, '*').replace(/(sin|cos)\(([^()]*(?:\([^()]*\))?[^()]*)\)([²³])/g, (_m, f, a, p) => '(' + f + '(' + a + '))^' + (p === '²' ? 2 : 3)).replace(/²/g, '^2').replace(/³/g, '^3');
    return K.evalNum(K.parse(src), { x });
}
const ANG = ['x', '2x', '3x', '5x', 'x/2', '3x/2', '6x', 'x+1'];
const XS = [0.37, 1.13, -0.71];
for (const f of ['sin', 'cos']) for (const op of ['+', '-']) for (const a of ANG) for (const b of ANG) {
    if (a === b) continue;
    const q = 'uprość ' + f + '(' + a + ')' + op + f + '(' + b + ')';
    const r = S.run(q);
    if (!r || !r.explain) { ok(q + ': brak wyniku', false, r && r.text); continue; }
    ok(q + ': bez kąta ujemnego', !/\(−/.test(r.text), r.text);
    const e = f + '(' + a + ')' + op + f + '(' + b + ')';
    ok(q + ': wynik = wyrażenie', XS.every((x) => Math.abs(val(r.text, x) - K.evalNum(K.parse(e), { x })) < 1e-9), r.text);
    const ms = r.explain.methods || [{ label: '', steps: r.explain.steps }];
    for (const m of ms) {
        ok(q + ' [' + m.label + ']: ten sam wynik', m.steps[m.steps.length - 1].math === r.text, m.steps[m.steps.length - 1].math);
        for (const st of m.steps.slice(1, -1)) {
            ok(q + ' „' + st.label + '”: reguła', !!(st.formula && st.formula.id), st.math);
            const sides = String(st.math).split(' = ');
            ok(q + ' „' + st.label + '”: obie strony równe', XS.every((x) => Math.abs(val(sides[0], x) - val(sides[sides.length - 1], x)) < 1e-9), st.math);
        }
    }
    const k = (/** @type {string} */ t) => /^(\d*)x(?:\/(\d+))?$/.exec(t), ka = k(a), kb = k(b);
    const pa = ka && Number(ka[1] || 1) / Number(ka[2] || 1), pb = kb && Number(kb[1] || 1) / Number(kb[2] || 1);
    const triple = !!(pa && pb) && (Math.abs(pa - 3 * pb) < 1e-12 || Math.abs(pb - 3 * pa) < 1e-12);
    ok(q + ': kąt 3× → dwa sposoby', !!triple === ms.length > 1, ms.map((m) => m.label).join(', '));
}
console.log('sum-to-product: ' + pass + ' OK, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
