// Kompleksowe testy pochodnych: Ćwiczenia nr 6 (46 zadań) + warianty ze zmienionymi liczbami,
// pierwiastki n-tego stopnia, logarytmy o dowolnej podstawie, zapis z kartki, dziedziny przesunięte,
// poprawność kroków i mostek LaTeX/OCR.
// Uruchom: node test/derivatives-cw6.js
'use strict';
const path = require('path');
const fc = require('fast-check');
const S = require(path.join(__dirname, '..', 'js', 'math-steps.js'));
const C = require(path.join(__dirname, '..', 'js', 'math-calculus.js'));
const { latexToExpr } = require(path.join(__dirname, '..', 'js', 'latex-to-expr.js'));
const { stepToLatex } = require(path.join(__dirname, '..', 'js', 'expr-to-latex.js'));
if (typeof global.window === 'undefined') global.window = global;
require(path.join(__dirname, '..', 'js', 'pl-fold.js'));
require(path.join(__dirname, '..', 'js', 'math-fns.js'));
const N = require(path.join(__dirname, '..', 'js', 'numeric-eval.js'));
require(path.join(__dirname, '..', 'js', 'hint-rules.js'));
const H = global.window.MATM0_HINT;

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}

const NOPE = 'Jeszcze tego nie rozwiążę';
const core = C._core;

/** Niezależne sprawdzenie numeryczne pochodnej w podanym zestawie punktów próbnych. */
function verifyDerivAt(query, fnJs, pts, v = 'x') {
    const r = S.run(query);
    if (!r || !r.text || r.text === NOPE || !r.explain || !r.explain.steps) {
        return { ok: false, reason: 'brak rozwiązania: ' + (r && r.text) };
    }
    const rhs = r.text.replace(/^f[′″]\([a-z]\)\s*=\s*/, '');
    let ast;
    try { ast = S._core.parse(rhs, { calculus: true }); }
    catch (e) { return { ok: false, reason: 'nie parsuje wyniku: ' + rhs + ' (' + e.message + ')' }; }
    let expr;
    try { expr = core.fromAst(ast); }
    catch (e) { return { ok: false, reason: 'fromAst wyniku: ' + rhs }; }

    let checked = 0;
    for (const x of pts) {
        const h = Math.max(1e-7, Math.min(1e-5, (Math.abs(x) || 1) * 1e-5));
        const numD = (fnJs(x + h) - fnJs(x - h)) / (2 * h);
        const env = {}; env[v] = x;
        const got = core.evalExpr(expr, env);
        if (!Number.isFinite(numD) || !Number.isFinite(got)) {
            return { ok: false, reason: `NaN/Inf w x=${x}: got=${got}, num=${numD}, res=${rhs}` };
        }
        if (Math.abs(got - numD) > 1e-3 * (1 + Math.abs(numD))) {
            return { ok: false, reason: `zła wartość w x=${x}: got=${got}, num=${numD}, res=${rhs}` };
        }
        checked++;
    }
    // Sprawdź, że żaden krok nie ma fałszywej równości „u′ = √x = x^(1/2)” ani pustego LaTeX
    for (const st of r.explain.steps) {
        for (const row of String(st.math || '').split('\n')) {
            if (/^[a-z]′\s*=\s*[^=′]+\s*=\s*[^=′]+$/.test(row.replace(/[⟦⟧]/g, '').trim())) {
                return { ok: false, reason: 'fałszywa równość w kroku: ' + row };
            }
        }
        try {
            const tex = stepToLatex(st.math, 'f');
            if (!tex || !tex.length) return { ok: false, reason: 'pusty LaTeX dla kroku: ' + st.label };
        } catch (e) {
            return { ok: false, reason: 'błąd stepToLatex: ' + e.message + ' w ' + st.math };
        }
    }
    return { ok: checked === pts.length, text: r.text, steps: r.explain.steps };
}

const cbrt = Math.cbrt;
const nth = (x, n) => x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n);

// ── 1. Wszystkie 46 zadań z Ćwiczeń nr 6 (w naturalnym zapisie z kartki + LaTeX) ──
const CW6 = [
    // Zadanie 1
    ['1a', 'pochodna x^5', 'x^5', x => x ** 5, [-1.3, 0.5, 1.7]],
    ['1b', 'pochodna x^6', 'x^6', x => x ** 6, [-1.3, 0.5, 1.7]],
    ['1c', 'pochodna x^7', 'x^7', x => x ** 7, [-1.1, 0.5, 1.4]],
    ['1d', 'pochodna x', 'x', x => x, [-2, 0.5, 3]],
    ['1e', 'pochodna 1', '1', () => 1, [-2, 0, 3]],
    ['1f', 'pochodna 1/x^3', '\\frac{1}{x^3}', x => 1 / x ** 3, [-1.5, 0.7, 2.1]],
    ['1g', 'pochodna 1/x^4', '\\frac{1}{x^4}', x => 1 / x ** 4, [-1.5, 0.7, 2.1]],
    ['1h', 'pochodna 1/x^5', '\\frac{1}{x^5}', x => 1 / x ** 5, [-1.5, 0.7, 2.1]],
    // Zadanie 2
    ['2a', 'pochodna ∜x', '\\sqrt[4]{x}', x => x ** 0.25, [0.4, 1.3, 3.2]],
    ['2b', 'pochodna ⁵√x', '\\sqrt[5]{x}', x => nth(x, 5), [-2.1, 0.5, 2.4]],
    ['2c', 'pochodna 1/∛x', '\\frac{1}{\\sqrt[3]{x}}', x => 1 / cbrt(x), [-2.1, 0.6, 2.5]],
    ['2d', 'pochodna 1/∜x', '\\frac{1}{\\sqrt[4]{x}}', x => 1 / x ** 0.25, [0.4, 1.3, 3.2]],
    ['2e', 'pochodna 1/⁵√x', '\\frac{1}{\\sqrt[5]{x}}', x => 1 / nth(x, 5), [-2.1, 0.5, 2.4]],
    ['2f', 'pochodna x√x', 'x\\sqrt{x}', x => x * Math.sqrt(x), [0.4, 1.3, 3.2]],
    ['2g', 'pochodna x^2√(x∛x)', 'x^2\\sqrt{x\\sqrt[3]{x}}', x => x * x * Math.sqrt(x * cbrt(x)), [-1.5, 0.5, 1.9]],
    ['2h', 'pochodna √x/∛x', '\\frac{\\sqrt{x}}{\\sqrt[3]{x}}', x => Math.sqrt(x) / cbrt(x), [0.4, 1.3, 3.2]],
    // Zadanie 3
    ['3a', 'pochodna x^5 + 1/x^4', 'x^5 + \\frac{1}{x^4}', x => x ** 5 + 1 / x ** 4, [-1.3, 0.7, 1.8]],
    ['3b', 'pochodna sin x - ln x', '\\sin x - \\ln x', x => Math.sin(x) - Math.log(x), [0.4, 1.3, 2.7]],
    ['3c', 'pochodna 8/x^2', '\\frac{8}{x^2}', x => 8 / (x * x), [-1.5, 0.7, 2.1]],
    ['3d', 'pochodna log₂ x', '\\log_2 x', x => Math.log2(x), [0.4, 1.3, 3.5]],
    ['3e', 'pochodna 7cos x + 2arcsin x', '7\\cos x + 2\\arcsin x', x => 7 * Math.cos(x) + 2 * Math.asin(x), [-0.6, 0.2, 0.7]],
    ['3f', 'pochodna 6x^3 - 5x^2 - 4x + 7', '6x^3 - 5x^2 - 4x + 7', x => 6 * x ** 3 - 5 * x ** 2 - 4 * x + 7, [-1.5, 0.4, 2.1]],
    // Zadanie 4
    ['4a', 'pochodna x^3 sin x', 'x^3 \\sin x', x => x ** 3 * Math.sin(x), [-1.2, 0.6, 1.8]],
    ['4b', 'pochodna 2^x(x^2 + x + 1)', '2^x(x^2 + x + 1)', x => 2 ** x * (x * x + x + 1), [-1.2, 0.5, 1.7]],
    ['4c', 'pochodna (sin x + arctan x)(e^x + cos x)', '(\\sin x + \\arctan x)(e^x + \\cos x)', x => (Math.sin(x) + Math.atan(x)) * (Math.exp(x) + Math.cos(x)), [-0.9, 0.4, 1.3]],
    ['4d', 'pochodna 3^x √x sin x', '3^x \\sqrt{x} \\sin x', x => 3 ** x * Math.sqrt(x) * Math.sin(x), [0.3, 1.1, 1.9]],
    // Zadanie 5
    ['5a', 'pochodna x^2 / cos x', '\\frac{x^2}{\\cos x}', x => x * x / Math.cos(x), [-0.9, 0.4, 1.1]],
    ['5b', 'pochodna ln x / (x^3 + sin x)', '\\frac{\\ln x}{x^3 + \\sin x}', x => Math.log(x) / (x ** 3 + Math.sin(x)), [0.5, 1.2, 2.3]],
    ['5c', 'pochodna (5x^2 - 3x + 7) / (x + arcsin x)', '\\frac{5x^2 - 3x + 7}{x + \\arcsin x}', x => (5 * x * x - 3 * x + 7) / (x + Math.asin(x)), [-0.6, 0.3, 0.7]],
    ['5d', 'pochodna (√x ln x) / (e^x + arctan x)', '\\frac{\\sqrt{x}\\ln x}{e^x + \\arctan x}', x => (Math.sqrt(x) * Math.log(x)) / (Math.exp(x) + Math.atan(x)), [0.4, 1.2, 2.3]],
    ['5e', 'pochodna (x + 2^x sin x) / (√x + x cos x)', '\\frac{x + 2^x \\sin x}{\\sqrt{x} + x\\cos x}', x => (x + 2 ** x * Math.sin(x)) / (Math.sqrt(x) + x * Math.cos(x)), [0.3, 0.9, 1.4]],
    // Zadanie 6
    ['6a', 'pochodna cos(√x)', '\\cos\\left(\\sqrt{x}\\right)', x => Math.cos(Math.sqrt(x)), [0.4, 1.3, 3.1]],
    ['6b', 'pochodna √(cos x)', '\\sqrt{\\cos x}', x => Math.sqrt(Math.cos(x)), [-0.8, 0.2, 0.9]],
    ['6c', 'pochodna sin(x^5)', '\\sin\\left(x^5\\right)', x => Math.sin(x ** 5), [-0.9, 0.5, 1.1]],
    ['6d', 'pochodna sin^5 x', '\\sin^5 x', x => Math.sin(x) ** 5, [-1.1, 0.5, 1.3]],
    ['6e', 'pochodna arctan(x^3)', '\\arctan\\left(x^3\\right)', x => Math.atan(x ** 3), [-1.1, 0.5, 1.3]],
    ['6f', 'pochodna sin(x^2 arctan x)', '\\sin\\left(x^2 \\arctan x\\right)', x => Math.sin(x * x * Math.atan(x)), [-1.1, 0.5, 1.3]],
    ['6g', 'pochodna e^(x^2 cos 2x)', 'e^{x^2 \\cos 2x}', x => Math.exp(x * x * Math.cos(2 * x)), [-0.9, 0.4, 1.1]],
    ['6h', 'pochodna √(x + sin x ln x)', '\\sqrt{x + \\sin x \\ln x}', x => Math.sqrt(x + Math.sin(x) * Math.log(x)), [0.5, 1.3, 2.2]],
    ['6i', 'pochodna sin 3x cos 7x', '\\sin 3x \\cos 7x', x => Math.sin(3 * x) * Math.cos(7 * x), [-0.7, 0.3, 1.1]],
    ['6j', 'pochodna sin((3x+5)/(2x+3))', '\\sin\\left(\\frac{3x+5}{2x+3}\\right)', x => Math.sin((3 * x + 5) / (2 * x + 3)), [-0.8, 0.4, 1.7]],
    ['6k', 'pochodna √(cos(2^x))', '\\sqrt{\\cos(2^x)}', x => Math.sqrt(Math.cos(2 ** x)), [-1.3, -0.4, 0.3]],
    ['6l', 'pochodna arctan(√(ln x))', '\\arctan\\left(\\sqrt{\\ln x}\\right)', x => Math.atan(Math.sqrt(Math.log(x))), [1.3, 2.1, 4.5]],
    ['6m', 'pochodna x√(5^x + cos 2x)', 'x\\sqrt{5^x + \\cos 2x}', x => x * Math.sqrt(5 ** x + Math.cos(2 * x)), [-0.5, 0.4, 1.1]],
    ['6n', 'pochodna sin 3x / (x^2 + sin 5x cos 4x)', '\\frac{\\sin 3x}{x^2 + \\sin 5x \\cos 4x}', x => Math.sin(3 * x) / (x * x + Math.sin(5 * x) * Math.cos(4 * x)), [0.5, 1.2, 2.1]],
    ['6o', 'pochodna (sin 2x cos 5x) / (√x + ln(1 + x^4))', '\\frac{\\sin 2x \\cos 5x}{\\sqrt{x} + \\ln(1 + x^4)}', x => (Math.sin(2 * x) * Math.cos(5 * x)) / (Math.sqrt(x) + Math.log(1 + x ** 4)), [0.4, 1.1, 2.3]],
];

for (const [id, q, tex, fn, pts] of CW6) {
    const v = verifyDerivAt(q, fn, pts);
    ok(`CW6 ${id}: ${q}`, v.ok, v.reason);
    const l = latexToExpr(tex);
    ok(`CW6 ${id} LaTeX bez błędów/suspect`, !l.error && !l.uncertain, l);
    if (!l.error) {
        const vl = verifyDerivAt('pochodna ' + l.expr, fn, pts);
        ok(`CW6 ${id} po LaTeX: ${l.expr}`, vl.ok, vl.reason);
    }
}

// ── 2. Alternatywne zapisy pierwiastków, logarytmów i nagłówków z kartki ──
const SYNTAX = [
    ['root(4, x)', 'pochodna root(4, x)', x => x ** 0.25, [0.4, 1.3, 3.2]],
    ['root(5; x)', 'pochodna root(5; x)', x => nth(x, 5), [-2.1, 0.5, 2.4]],
    ['nthroot(5, x)', 'pochodna nthroot(5, x)', x => nth(x, 5), [-2.1, 0.5, 2.4]],
    ['pierwiastek 4 stopnia z x', 'pochodna pierwiastek 4 stopnia z x', x => x ** 0.25, [0.4, 1.3, 3.2]],
    ['pierwiastek 5. stopnia z (x^2+1)', 'pochodna pierwiastek 5. stopnia z (x^2+1)', x => nth(x * x + 1, 5), [-1.5, 0.4, 2.1]],
    ['⁶√(x+2)', 'pochodna ⁶√(x+2)', x => (x + 2) ** (1 / 6), [-1.2, 0.5, 3.1]],
    ['x²√x nie jako ²√x', 'pochodna x²√x', x => x * x * Math.sqrt(x), [0.4, 1.3, 2.5]],
    ['log₂(x)', 'pochodna log₂(x)', x => Math.log2(x), [0.4, 1.3, 3.5]],
    ['log_2 x', 'pochodna log_2 x', x => Math.log2(x), [0.4, 1.3, 3.5]],
    ['log₁₀ x', 'pochodna log₁₀ x', x => Math.log10(x), [0.4, 1.3, 3.5]],
    ['log_(1/2)(x)', 'pochodna log_(1/2)(x)', x => Math.log(x) / Math.log(0.5), [0.4, 1.3, 3.5]],
    ['log_(0.5) x', 'pochodna log_(0.5) x', x => Math.log(x) / Math.log(0.5), [0.4, 1.3, 3.5]],
    ['log_2^3(x)', 'pochodna log_2^3(x)', x => Math.log2(x) ** 3, [0.4, 1.5, 3.5]],
    ['log 2x to log10(2x)', 'pochodna log 2x', x => Math.log10(2 * x), [0.4, 1.3, 3.5]],
    ['pochodna funkcji f(x) = x^5', 'pochodna funkcji f(x) = x^5', x => x ** 5, [-1.3, 0.5, 1.7]],
    ['oblicz pochodną funkcji f(x) = x^3 sin x', 'oblicz pochodną funkcji f(x) = x^3 sin x', x => x ** 3 * Math.sin(x), [-1.1, 0.5, 1.7]],
    ['obliczyć pochodną funkcji f(x) = cos(√x)', 'obliczyć pochodną funkcji f(x) = cos(√x)', x => Math.cos(Math.sqrt(x)), [0.4, 1.3, 3.1]],
    ['f(x) = x^5, f\'(x)', "f(x) = x^5, f'(x)", x => x ** 5, [-1.3, 0.5, 1.7]],
    ['f(x) = sin^5 x, f′(x)', 'f(x) = sin^5 x, f′(x)', x => Math.sin(x) ** 5, [-1.1, 0.5, 1.3]],
    ['d/dx(x^2)', 'd/dx(x^2)', x => x * x, [-1.5, 0.5, 2.2]],
    ['d/dt(t^3 cos 2t)', 'd/dt(t^3 cos 2t)', t => t ** 3 * Math.cos(2 * t), [-0.9, 0.4, 1.3], 't'],
];
for (const [label, q, fn, pts, v] of SYNTAX) {
    const res = verifyDerivAt(q, fn, pts, v || 'x');
    ok('składnia: ' + label, res.ok, res.reason);
}
ok('odrzuca obce słowo stopnia', S.run('pochodna stopnia x') === null, S.run('pochodna stopnia x'));

// ── 3. Uogólnienie: zmienione liczby, wąskie/przesunięte dziedziny, ujemne pierwiastki nieparzyste, zagnieżdżone ──
const GENERAL = [
    ['arcsin(3x)', 'pochodna arcsin(3x)', x => Math.asin(3 * x), [-0.25, 0.05, 0.28]],
    ['arcsin(10x)', 'pochodna arcsin(10x)', x => Math.asin(10 * x), [-0.07, 0.02, 0.08]],
    ['arcsin(100x)', 'pochodna arcsin(100x)', x => Math.asin(100 * x), [-0.007, 0.002, 0.008]],
    ['7cos x + 2arcsin(5x)', 'pochodna 7cos x + 2arcsin(5x)', x => 7 * Math.cos(x) + 2 * Math.asin(5 * x), [-0.15, 0.04, 0.17]],
    ['arccos(4x - 2)', 'pochodna arccos(4x - 2)', x => Math.acos(4 * x - 2), [0.3, 0.52, 0.7]],
    ['ln(x - 10)', 'pochodna ln(x - 10)', x => Math.log(x - 10), [10.5, 12.3, 25.0]],
    ['ln(x - 500)', 'pochodna ln(x - 500)', x => Math.log(x - 500), [501.2, 515.0, 620.0]],
    ['arctan(sqrt(ln(x - 5)))', 'pochodna arctan(sqrt(ln(x - 5)))', x => Math.atan(Math.sqrt(Math.log(x - 5))), [6.5, 8.2, 14.0]],
    ['sqrt(cos(10^x))', 'pochodna sqrt(cos(10^x))', x => Math.sqrt(Math.cos(10 ** x)), [-1.5, -0.7, -0.2]],
    ['sqrt(1 - (x - 50)^2)', 'pochodna sqrt(1 - (x - 50)^2)', x => Math.sqrt(1 - (x - 50) ** 2), [49.3, 50.2, 50.7]],
    ['sqrt(-x)', 'pochodna sqrt(-x)', x => Math.sqrt(-x), [-4.2, -1.3, -0.3]],
    ['sqrt(-2x)', 'pochodna sqrt(-2x)', x => Math.sqrt(-2 * x), [-4.2, -1.3, -0.3]],
    ['sqrt(-cos(x))', 'pochodna sqrt(-cos(x))', x => Math.sqrt(-Math.cos(x)), [2.1, 3.0, 4.1]],
    ['∛(-x)', 'pochodna ∛(-x)', x => cbrt(-x), [-3.2, -0.7, 0.8, 2.5]],
    ['⁵√(-2x)', 'pochodna ⁵√(-2x)', x => nth(-2 * x, 5), [-3.2, -0.7, 0.8, 2.5]],
    ['cbrt(-x^2 - 1)', 'pochodna ∛(-x^2 - 1)', x => cbrt(-x * x - 1), [-2.1, 0.5, 1.8]],
    ['(x - 10)^(1/3)', 'pochodna (x - 10)^(1/3)', x => cbrt(x - 10), [-3.0, 2.5, 14.0]],
    ['1/∛(x - 10)', 'pochodna 1/∛(x - 10)', x => 1 / cbrt(x - 10), [-3.0, 2.5, 14.0]],
    ['x^2*√(x*⁵√x) (2g z 3→5)', 'pochodna x^2*√(x*⁵√x)', x => x * x * Math.sqrt(x * nth(x, 5)), [-1.7, -0.5, 0.6, 1.9]],
    ['x^3*√(x*x^(1/5))', 'pochodna x^3*√(x*x^(1/5))', x => x ** 3 * Math.sqrt(x * nth(x, 5)), [-1.7, -0.5, 0.6, 1.9]],
    ['√(x^2) (oba znaki)', 'pochodna √(x^2)', x => Math.abs(x), [-2.3, -0.5, 0.7, 2.1]],
    ['∜(x^2) (oba znaki)', 'pochodna ∜(x^2)', x => Math.sqrt(Math.abs(x)), [-2.3, -0.5, 0.7, 2.1]],
];
for (const [label, q, fn, pts] of GENERAL) {
    const res = verifyDerivAt(q, fn, pts);
    ok('uogólnienie: ' + label, res.ok, res.reason);
}

// Uczciwość dla pustej dziedziny rzeczywistej — nie wolno zgadywać!
for (const q of ['pochodna ln(-x^2 - 1)', 'pochodna sqrt(-x^2 - 1)', 'pochodna arcsin(x^2 + 2)']) {
    const r = S.run(q);
    ok('pusta dziedzina nie daje fałszywego wyniku: ' + q, r && r.text === NOPE, r && r.text);
}

// ── 4. Jakość kroków: brak kolizji liter u, v w zagnieżdżonych iloczynach/ilorazach ──
{
    const st4d = S.run('pochodna 3^x*sqrt(x)*sin(x)').explain.steps;
    const prodSteps = st4d.filter(s => s.label === 'Rozpoznaję iloczyn').map(s => s.math);
    ok('4d: zagnieżdżony iloczyn używa innych liter niż u, v', prodSteps.length === 2 && prodSteps[0].startsWith('u =') && !prodSteps[1].startsWith('u ='), prodSteps);
    ok('4d: brak u′ = √x = x^(1/2)', !st4d.some(s => /u′ = √x = /.test(s.math)), st4d.map(s => s.math));
}
{
    const st5d = S.run('pochodna (sqrt(x)*ln(x))/(e^x+arctan(x))').explain.steps;
    const prod5d = st5d.find(s => s.label === 'Rozpoznaję iloczyn');
    ok('5d: iloczyn wewnątrz ilorazu nie powtarza u, v', !!prod5d && !prod5d.math.startsWith('u ='), prod5d && prod5d.math);
    ok('5d: brak fałszywego p′/u′ = √x = x^(1/2)', !st5d.some(s => /^[a-z]′ = √x = /m.test(s.math)), st5d.map(s => s.math));
}

// ── 5. Odczyt OCR / LaTeX dla obu zdjęć ──
{
    const r2g = latexToExpr('\\lceil f ( x ) = x ^ { 2 } \\sqrt { x \\sqrt [ 3 ] { x } } \\rceil');
    ok('OCR 2g: \\lceil…\\rceil bez „?”', !r2g.error && !r2g.uncertain && r2g.expr.startsWith('f(x)='), r2g);
    const r2a = latexToExpr('\\operatorname { a } ( \\operatorname { a } ) \\ f ( x ) = \\sqrt { x } \\,');
    ok('OCR 2a: powtórzona etykieta a(a) zdjęta', !r2a.error && r2a.expr === 'f(x)=sqrt(x)', r2a);
    const rddx = latexToExpr('\\frac{d}{dx}\\left(\\sqrt[5]{x}\\right)');
    ok('LaTeX \\frac{d}{dx} w latexToExpr', !rddx.error && !rddx.uncertain && S.run(rddx.expr) && S.run(rddx.expr).text === 'f′(x) = 1/(5x^(4/5))', rddx);
    const rsin5 = latexToExpr('\\sin^5 x');
    ok('LaTeX \\sin^5 x bez suspect', !rsin5.error && !rsin5.uncertain, rsin5);
    const r6g = latexToExpr('e^{x^2 \\cos 2x}');
    ok('LaTeX e^{x^2 \\cos 2x} bez suspect', !r6g.error && !r6g.uncertain, r6g);
}

// ── 6. Testy losowe (property-based) na zmianach liczb ──
fc.assert(fc.property(
    fc.integer({ min: 2, max: 9 }),
    fc.integer({ min: 1, max: 9 }),
    fc.integer({ min: 1, max: 20 }),
    (n, a, b) => {
        // 1/n-ty pierwiastek z przesunięciem + log o podstawie n z przesunięciem
        const r1 = S.run(`pochodna root(${n}, ${a}x + ${b})`);
        const r2 = S.run(`pochodna log_${n}(${a}x + ${b})`);
        const r3 = S.run(`pochodna arcsin(${a}x)`);
        return !!r1 && r1.text !== NOPE && !!r2 && r2.text !== NOPE && !!r3 && r3.text !== NOPE;
    }
), { numRuns: 40 });
pass++;

// ── 7. Samo f(x) = … (bez słowa „pochodna”): chipy [Pochodna]/[Wykres] i ocena wykresu ──
for (const [id, q, _tex, fnJs, pts] of CW6) {
    const body = q.replace(/^pochodna\s+/, '');
    const fx = 'f(x) = ' + body;
    const chips = H.getLiveHints(fx);
    const chipNames = chips.map(c => c.label).join(',');
    ok(`chipy f(x)= (${id}): ${fx}`, H.isFunctionOfX(fx) && chipNames === (/x/.test(body) ? 'Pochodna,Wykres,Zapisz f(x),Dziedzina,Miejsca zerowe' : 'Pochodna,Wykres,Dziedzina,Miejsca zerowe'), chipNames);
    const pChip = chips.find(c => c.label === 'Pochodna');
    const rChip = pChip ? S.run(pChip.replace) : null;
    ok(`chip Pochodna liczy (${id})`, !!rChip && !!rChip.text && rChip.text !== NOPE, rChip && rChip.text);
    let evalOk = true, evalWhy = '';
    try {
        const gfn = N.compileGraphExpression(fx);
        for (const x of pts) {
            const got = gfn(x), want = fnJs(x);
            if (!Number.isFinite(got) || Math.abs(got - want) > 1e-9 * (1 + Math.abs(want))) {
                evalOk = false; evalWhy = `x=${x}: got=${got}, want=${want}`; break;
            }
        }
    } catch (e) { evalOk = false; evalWhy = e.message; }
    ok(`wykres liczy (${id}): ${fx}`, evalOk, evalWhy);
}

// Warianty z ręcznego wpisu i ze skanera (bez spacji, bez nawiasów, y=, root, log_b)
const FX_VARIANTS = [
    ['f(x)=√cos x', x => Math.sqrt(Math.cos(x)), [0.2, 0.7]],
    ['√(cos x)', x => Math.sqrt(Math.cos(x)), [0.2, 0.7]],
    ['f(x)=sqrt(cos x)', x => Math.sqrt(Math.cos(x)), [0.2, 0.7]],
    ['f(x)=x^3sin x', x => x ** 3 * Math.sin(x), [-1.2, 0.8]],
    ['f(x)=7cos x+2arcsin x', x => 7 * Math.cos(x) + 2 * Math.asin(x), [-0.5, 0.4]],
    ['f(x)=3^x sqrt(x)sin x', x => 3 ** x * Math.sqrt(x) * Math.sin(x), [0.5, 1.5]],
    ['f(x)=root(5, x)', x => nth(x, 5), [-32, 0.5, 32]],
    ['f(x)=nthroot(5, x)', x => nth(x, 5), [-32, 0.5, 32]],
    ['f(x)=⁵√(-2x)', x => nth(-2 * x, 5), [-1.5, 0.5, 2.0]],
    ['f(x)=log_2 x', x => Math.log2(x), [0.5, 2, 8]],
    ['f(x)=log_(1/2)(x)', x => Math.log(x) / Math.log(0.5), [0.5, 2, 8]],
    ['f(x)=log_(1/2) x', x => Math.log(x) / Math.log(0.5), [0.5, 2, 8]],
    ['f(x)=log_2^3(x)', x => Math.log2(x) ** 3, [0.5, 2, 8]],
    ['f(x)=log₂³(x)', x => Math.log2(x) ** 3, [0.5, 2, 8]],
    ['y=cos x-1/3cos^3x', x => Math.cos(x) - (1 / 3) * Math.cos(x) ** 3, [0.3, 1.1]],
    ['y=ln sin x', x => Math.log(Math.sin(x)), [0.4, 1.2]],
    ['y=arcsin sqrt(1-x^2)', x => Math.asin(Math.sqrt(1 - x * x)), [-0.6, 0.5]],
    ['f(x) = x²√x', x => x * x * Math.sqrt(x), [0.5, 4]],
    ['f(x) = log 2x', x => Math.log10(2 * x), [0.5, 5]],
    ['f(x) = root(3, 1,5x)', x => cbrt(1.5 * x), [-2, 1]],
    ['f(x) = log_(0,5) x', x => Math.log(x) / Math.log(0.5), [0.5, 2]],
];
for (const [fx, fnJs, pts] of FX_VARIANTS) {
    const chips = H.getLiveHints(fx);
    ok('chipy wariantu: ' + fx, H.isFunctionOfX(fx) && chips.some(c => c.label === 'Pochodna'), chips.map(c => c.label));
    let evalOk = true, evalWhy = '';
    try {
        const gfn = N.compileGraphExpression(fx);
        for (const x of pts) {
            const got = gfn(x), want = fnJs(x);
            if (!Number.isFinite(got) || Math.abs(got - want) > 1e-9 * (1 + Math.abs(want))) {
                evalOk = false; evalWhy = `x=${x}: got=${got}, want=${want}`; break;
            }
        }
    } catch (e) { evalOk = false; evalWhy = e.message; }
    ok('wykres wariantu: ' + fx, evalOk, evalWhy);
}
for (const bad of ['5+3', 'sin(30)', 'pochodna x^2', '2x+3=7', 'dziś', 'x kg', 'f(x) = foo x', 'f(x) = √(cos foo)', 'f(x) = x + * 2', 'f(x) = sin(x +']) {
    ok('odrzuca nie-funkcję / złą składnię: ' + bad, !H.isFunctionOfX(bad));
}

console.log(`derivatives-cw6: ${pass} OK, ${fail} błędów`);
process.exit(fail ? 1 : 0);
