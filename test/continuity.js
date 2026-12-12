// @ts-check
// [EN] Ciągłość w punkcie (D4a, js/math-limits.js). Atakuje klasę „werdykt nie zgadza się z liczbami”:
//      losowe funkcje z dwóch–trzech wzorów i losowe punkty; werdykt silnika porównany z granicami
//      policzonymi wprost (wartości tuż obok punktu) i z f(a). Parametr: znalezione a naprawdę skleja wykres.
//      Czytnik kawałków: każdy zapis warunku (<, ≤, <=, ≥, >=, ≠, !=, =, a < x ≤ b, „pozostałych x”).
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
const L = require(path.join(root, 'js', 'math-limits.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) pass++;
    else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + String(got)); }
}
let seed = 20261212;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (/** @type {any[]} */ a) => a[Math.floor(rnd() * a.length)];

// [EN] wzory: tekst dla silnika i funkcja JS do sprawdzania
const SHAPES = [
    (/** @type {number} */ k, /** @type {number} */ c) => [k + '*x+' + c, (/** @type {number} */ x) => k * x + c],
    (/** @type {number} */ k, /** @type {number} */ c) => ['x^2+' + c, (/** @type {number} */ x) => x * x + c],
    (/** @type {number} */ k, /** @type {number} */ c) => [k + '*x^2-' + c + '*x', (/** @type {number} */ x) => k * x * x - c * x],
    (/** @type {number} */ k, /** @type {number} */ c) => [String(c), () => c],
];

// ── część 1: losowe funkcje z dwóch wzorów — werdykt = liczby ──
for (let i = 0; i < 40; i++) {
    const a = pick([-2, -1, 0, 1, 2, 3]);
    const [s1, f1] = pick(SHAPES)(pick([1, 2, 3]), pick([0, 1, 2, 4]));
    const [s2, f2] = pick(SHAPES)(pick([1, 2, 3]), pick([0, 1, 2, 4]));
    const leftClosed = rnd() < 0.5;
    const q = 'ciągłość f(x) = ' + s1 + ' dla x' + (leftClosed ? '≤' : '<') + a + '; ' + s2 + ' dla x' + (leftClosed ? '>' : '>=') + a + ' w punkcie ' + a;
    const r = S.run(q);
    const want = Math.abs(f1(a) - f2(a)) < 1e-9; // [EN] wielomiany: granice = wartości wzorów w a
    ok(q, !!r && r.text === (want ? 'Funkcja jest ciągła w x = ' : 'Funkcja nie jest ciągła w x = ') + String(a).replace('-', '−'), r && r.text);
    if (r && r.explain) {
        const last = r.explain.steps[r.explain.steps.length - 1];
        ok(q + ': rodzaj nieciągłości', want || /skok/.test(last.math), last.math);
        ok(q + ': f(a) z właściwego wzoru', r.explain.steps.some((/** @type {any} */ s) => /^Liczę f\(/.test(s.label) && s.label.indexOf(leftClosed ? '≤' : '≥') >= 0), r.explain.steps.map((/** @type {any} */ s) => s.label).join(' | '));
    }
}

// ── część 2: jeden wzór — f(a) nie istnieje, granica jest (usuwalna) albo nieskończona ──
for (const [q, text, kind] of [
    ['ciągłość (x^2-1)/(x-1) w punkcie 1', 'Funkcja nie jest ciągła w x = 1', 'usuwalna'],
    ['ciągłość (x^2-4)/(x+2) w punkcie -2', 'Funkcja nie jest ciągła w x = −2', 'usuwalna'],
    ['ciągłość sin(x)/x w 0', 'Funkcja nie jest ciągła w x = 0', 'usuwalna'],
    ['ciągłość 1/x w 0', 'Funkcja nie jest ciągła w x = 0', 'drugiego rodzaju'],
    ['ciągłość 1/x^2 w 0', 'Funkcja nie jest ciągła w x = 0', 'drugiego rodzaju'],
    ['ciągłość x^2 w punkcie 2', 'Funkcja jest ciągła w x = 2', ''],
    ['ciągłość sin(x)/x dla x≠0; 1 dla x=0 w 0', 'Funkcja jest ciągła w x = 0', ''],
    ['ciągłość sin(x)/x dla x!=0; 2 dla x=0 w 0', 'Funkcja nie jest ciągła w x = 0', 'usuwalna'],
    ['ciągłość x^2 dla x<1; 5 dla x=1; 2x-1 dla pozostałych x w punkcie 1', 'Funkcja nie jest ciągła w x = 1', 'usuwalna'],
    ['czy funkcja x dla 0<x≤1; 2-x dla x>1 jest ciągła w 1', 'Funkcja jest ciągła w x = 1', ''],
]) {
    const r = S.run(q);
    ok(q, !!r && r.text === text, r && r.text);
    if (r && r.explain && kind) ok(q + ': ' + kind, r.explain.steps[r.explain.steps.length - 1].math.indexOf(kind) >= 0, r.explain.steps[r.explain.steps.length - 1].math);
}

// ── część 3: parametr — znalezione wartości sklejają wykres (liczbowo) ──
for (let i = 0; i < 15; i++) {
    const a = pick([-1, 1, 2]), k = pick([1, 2, 3]), c = pick([0, 1, 3]);
    const [s2, f2] = pick(SHAPES)(pick([1, 2]), pick([1, 2, 4]));
    const q = 'dla jakiego a funkcja ' + k + 'ax+' + c + ' dla x<' + a + '; ' + s2 + ' dla x≥' + a + ' jest ciągła w punkcie ' + a;
    const r = S.run(q);
    // [EN] k·p·a + c = f2(a) ⇒ p = (f2(a) − c)/(k·a)
    const p = (f2(a) - c) / (k * a);
    const m = r && /^a = (−?\d+)(?:\/(\d+))?$/.exec(r.text);
    const got = m ? Number(m[1].replace('−', '-')) / Number(m[2] || 1) : NaN;
    ok(q, Math.abs(got - p) < 1e-9, r && r.text);
}

// ── część 4: czytnik kawałków i odmowy ──
for (const [q, n] of /** @type {[string, number][]} */ ([
    ['ciągłość x^2 dla x<=1; 2x-1 dla x>1 w 1', 2], ['ciągłość x^2 dla x≤1, 2x-1 dla x>1 w 1', 2],
    ['ciągłość x^2 gdy x<1; 1 gdy x=1; x gdy x>1 w 1', 3], ['ciągłość 0,5x dla x<1; 0,5 dla x>=1 w 1', 2],
])) {
    const d = L.detect(q);
    ok('kawałki: ' + q, !!d && d.cont && d.pieces.length === n, d && JSON.stringify(d.pieces));
}
for (const q of ['ciągłość x^2 dla x<2; x dla x>1 w 1.5', 'ciągłość x^2 dla x<0; 1 dla x>1 w 0']) { // [EN] nakładanie się wzorów / brak wzoru z prawej
    const r = S.run(q);
    ok('odmowa: ' + q, !r || !r.explain, r && r.text);
}

console.log('continuity: ' + pass + ' OK, ' + fail + ' błędów');
process.exit(fail ? 1 : 0);
