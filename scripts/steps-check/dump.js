// @ts-check
// Bramka „każde = jest prawdą” (narzędzie deweloperskie, nie część apki), część 1 z 2.
// Zrzuca każdy krok każdego przykładu jako kawałki LaTeX — dokładnie to, co rysuje ekran (stepToLatex).
// Część 2 (check.py) sprawdza je SymPy. Uruchom: npm run check:steps (README w tym folderze).
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
require(path.join(root, 'js', 'math-complex.js'));
require(path.join(root, 'js', 'math-matrix.js'));
require(path.join(root, 'js', 'math-series.js'));
require(path.join(root, 'js', 'math-ode.js'));
const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
// kawałki → linie; linie szczegółów (znacznik '\n↳n', spec 2026-11-30-interaktywnosc-krokow) idą na koniec kroku:
// łańcuch „= …” w linii głównej ciągnie się z poprzedniej linii głównej, a szczegóły sprawdzamy osobno (każde „=” też)
// nazwy zdefiniowane w kroku („a = √(4n + 5√n),  b = …”, także w kolorach ⦃a⦄) podstawiane do pozostałych linii, żeby SymPy
// sprawdzał linie z a, b, c zamiast je pomijać (słaby uczeń 2026-11-30: zgubiony √n w „= lim (a + b)/…” przeszedł bramkę)
function withNames(/** @type {string} */ math) {
    const lines = String(math).split('\n'), defs = {};
    const def = /^(?:↳\d+ )?(?:[⦃⦅]?[a-c][⦄⦆]? = [⦃⦅]?[^,\n]+?[⦄⦆]?(?:,\s+|$))+$/;
    const idx = lines.findIndex((l) => def.test(l));
    if (idx < 0) return math;
    for (const m of lines[idx].replace(/^↳\d+ /, '').matchAll(/[⦃⦅]?([a-c])[⦄⦆]? = [⦃⦅]?([^,⦄⦆]+?)[⦄⦆]?(?=,\s+|$)/g)) defs[m[1]] = m[2].trim();
    if (!Object.keys(defs).length) return math;
    const re = new RegExp('(?<![a-zA-Z√])([⦃⦅]?)(' + Object.keys(defs).join('|') + ')([⦄⦆]?)(?![a-zA-Z(])', 'g');
    return lines.filter((_, i) => i !== idx).map((l) => l.replace(re, (_m, o, n, c) => o + '(' + defs[n] + ')' + c)).join('\n');
}
function linesOf(/** @type {string[]} */ parts) {
    const main = [], det = []; let cur = [], isDet = false;
    const flush = () => { if (cur.length) (isDet ? det : main).push(cur); cur = []; };
    for (const p of parts) {
        if (p === '\n' || p.startsWith('\n↳')) { flush(); isDet = p !== '\n'; continue; }
        if (p.startsWith('{}') && cur.length) { cur[cur.length - 1] += p.slice(2); continue; } // dalszy ciąg (druga para kolorów)
        cur.push(p);
    }
    flush();
    return main.concat(det);
}
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const queries = require('./queries.js');


/** równanie różniczkowe (js/math-ode.js) w LaTeX-u: p = y′, q = y″; rozwiązanie lhs = rhs @param {any} o */
const odeTex = (o) => ({ v: o.v, order: o.order, eq: stepToLatex(o.eq, 'f'), lhs: stepToLatex(o.sol.lhs, 'f')[0], rhs: stepToLatex(o.sol.rhs, 'f')[0], conds: o.conds.map((/** @type {any} */ c) => ({ k: c.k, at: stepToLatex(c.at, 'f')[0], val: stepToLatex(c.val, 'f')[0] })) });
const M = require(path.join(root, 'js', 'solution-model.js'));
/** @param {any[]} els @returns {any[]} */
const allSteps = (els) => els.flatMap((e) => M.isFork(e) ? e.warianty.flatMap((/** @type {any} */ w) => allSteps(w.elementy))
    : [e].concat(e.zmiana && e.zmiana.jak ? allSteps(e.zmiana.jak) : []));
const out = [];
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !r.explain.steps) continue;
    for (const m of r.explain.methods || [r.explain]) out.push({ // każdy sposób jak osobne zadanie
        q: q + (m.label ? ' [' + m.label + (m.variant ? ' / ' + m.variant : '') + ']' : ''), title: r.explain.title,
        steps: m.steps.map((/** @type {{label: string, math: string}} */ s) => ({
            label: s.label, math: s.math,
            // linia kroku = lista kawałków; '\n' w stepToLatex dzieli linie
            // kawałek od „{}” to dalszy ciąg poprzedniego (druga para kolorów), nie nowa relacja
            lines: linesOf(stepToLatex(withNames(s.math), 'f')),
        })),
        ...(r.explain.ode ? { ode: odeTex(r.explain.ode) } : {}), // równanie różniczkowe: check.py sprawdza checkodesol
    });
    // „Pokaż, jak” (zmiana.jak) w krokach z napisami: na ekranie są, a w płaskich krokach wyżej ich nie ma
    for (const sp of (r.explain.solution && r.explain.solution.sposoby) || []) {
        const steps = allSteps(sp.elementy).filter((k) => !sp.elementy.includes(k) && typeof k.po.zapis === 'string')
            // „c₁₁ = 1 · 1 + 2 · 3 = 7”: nazwa pola to nie wartość, SymPy ma porównać rachunek z wynikiem
            .map((k) => ({ label: k.co, math: k.po.zapis, lines: linesOf(stepToLatex(withNames(k.po.zapis.replace(/^[a-zA-Z][₀-₉]+ = (?=.* = )/gm, '')), 'f')) }));
        if (steps.length) out.push({ q: q + ' [jak: ' + sp.nazwa + ']', title: r.explain.title, steps });
        // „Pokaż przejście” z „=”: wzór sprzed kroku równa się temu, co stoi na końcu kroku (suma całek w kilku wierszach to jedno wyrażenie)
        const moves = allSteps(sp.elementy).filter((k) => k.relacja === '=' && k.przed && typeof k.przed.zapis === 'string' && typeof k.po.zapis === 'string').map((k) => {
            const end = (k.po.zapis.replace(/\n(?=[+−] )/g, ' ').split('\n').pop() || '').split(' = ').pop() || '', math = k.przed.zapis + ' = ' + end;
            return { label: k.co + ' (przejście)', math, lines: linesOf(stepToLatex(math.replace(/[⟦⟧⦃⦄⦅⦆]/g, ''), 'f')) };
        });
        if (moves.length) out.push({ q: q + ' [przejścia: ' + sp.nazwa + ']', title: r.explain.title, steps: moves });
    }
}

// Sposoby natywne (plan 2026-12-05-kroki-e2): czytamy MODEL, nie napisy — każdy krok „=” (z podkrokami i wariantami)
// jako para przed = po z treeToLatex. SymPy sprawdza też granicę i wynik (krok „Wynik”: zadanie = wynik).
const { treeToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
const NAT = require(path.join(root, 'js', 'solve-methods.js'));
require(path.join(root, 'js', 'methods-limits.js'));
// e^{lim X} → lim e^{X} (funkcja wykładnicza jest ciągła): check.py czyta granicę tylko na początku kawałka
/** @param {any} t */
const hoist = (t) => t.k === 'pow' && t.a.k === 'const' && t.a.v === 'e' && t.b.k === 'lim' ? { k: 'lim', v: t.b.v, t: t.b.t, a: { k: 'pow', a: t.a, b: t.b.a } } : t;
let nativeSteps = 0;
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain || !r.explain.steps) continue;
    for (const sp of NAT.solveNative({ zadanie: q, tytuł: String(r.explain.title || '') }).sposoby) {
        const steps = allSteps(sp.elementy).filter((k) => k.relacja === '=' && k.przed && 'drzewo' in k.przed && 'drzewo' in k.po)
            .map((k) => ({ label: k.co, math: '(model)', lines: [[treeToLatex(hoist(k.przed.drzewo)), '=' + treeToLatex(hoist(k.po.drzewo))]] }));
        nativeSteps += steps.length;
        if (steps.length) out.push({ q: q + ' [natywny: ' + sp.nazwa + ']', title: r.explain.title, steps });
    }
}
console.log('sposoby natywne: kroków „=” z modelu:', nativeSteps);

// Hasła podręcznika: każda równość $… = …$ z tekstów (why, more) jako osobne zadanie.
// Pomijamy warunki i definicje: strzałki, nierówności, słowa, „Δ = 0” (różne litery po stronach znaku =).
/** @type {Record<string, string>} fragment → dlaczego SymPy go nie sprawdza */
const SKIP_PROSE = {
    '\\sin x=\\cos x': 'równanie do rozwiązania (przykład w haśle tg-iloraz), nie tożsamość',
    '\\sin x=-\\cos x': 'równanie do rozwiązania (przykład w haśle tg-iloraz), nie tożsamość',
    '\\sin 2x=\\sin x': 'równanie do rozwiązania (przykład w haśle rownosc-sinusow), nie tożsamość',
    '2x=x': 'przykład błędu „skreślam sinusy” w haśle rownosc-sinusow — celowo fałszywe',
    '\\cos 3x=\\cos x': 'równanie do rozwiązania (przykład w haśle rownosc-cosinusow), nie tożsamość',
    '(a-b)(a+b)=a\\cdot a+a\\cdot b-b\\cdot a-b\\cdot b': 'tożsamość z literami a, b; parser nie czyta; sprawdzone ręcznie w SymPy',
    'x^{2}+\\frac{b}{a}x=\\left(x+\\frac{b}{2a}\\right)^{2}-\\frac{b^{2}}{4a^{2}}': 'tożsamość z literami a, b; parser nie czyta; sprawdzone ręcznie w SymPy',
    '\\left(1-\\frac{1}{n}\\right)^{n}=\\left[\\left(1+\\frac{1}{-n}\\right)^{-n}\\right]^{-1}': 'tożsamość potęg; sprawdzone ręcznie w SymPy',
    '\\left|x\\right|=-x': 'warunek: tylko dla x < 0 (zdanie mówi „gdy x jest ujemne”); sprawdzone ręcznie',
    '(n+3)^{2g}=\\left((n+3)^{2}\\right)^{g}': 'potęga potęgi; parser nie czyta tego zapisu; sprawdzone ręcznie w SymPy',
    '\\frac{\\ln(1+u)}{u}=\\ln\\left(1+u\\right)^{\\frac{1}{u}}': 'logarytm potęgi; sprawdzone ręcznie w SymPy (u > 0)',
    '\\left(5x^{2}\\right)^{\\prime}=5\\cdot 2x=10x': 'pochodna z prim; parser nie czyta; sprawdzone ręcznie w SymPy',
    '(u+\\Delta u)(v+\\Delta v)-uv=v\\,\\Delta u+u\\,\\Delta v+\\Delta u\\,\\Delta v': 'przyrosty Δu, Δv; parser nie czyta; sprawdzone ręcznie w SymPy',
    '\\left(\\sin\\left(x^{2}\\right)\\right)^{\\prime}=\\cos\\left(x^{2}\\right)\\cdot 2x': 'pochodna z prim; parser nie czyta; sprawdzone ręcznie w SymPy',
    '\\left(a^{x}\\right)^{\\prime}=a^{x}\\ln a': 'pochodna z prim; parser nie czyta; sprawdzone ręcznie w SymPy',
    '\\int uv^{\\prime}\\,dx=uv-\\int u^{\\prime}v\\,dx': 'całki z funkcjami u, v; równoważne pochodnej iloczynu; sprawdzone ręcznie w SymPy',
    'x+1=3(x-2)': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    'x+1=3x-6': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '4^{x}=2^{x+3}': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '2^{2x}=2^{x+3}': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '2x=x+3': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '\\sqrt{x+3}=x-3': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    'x+3=x^{2}-6x+9': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    'x+3=(x-3)^{2}': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '\\Delta=0': 'warunek (przypadek delty), nie rachunek',
    '4x+1=x+7': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '\\log_{2}(x+3)=\\log_{2}(2x)': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    'x+3=2x': 'równanie do rozwiązania (warunek), nie tożsamość; rozwiązanie sprawdza try/expect',
    '2\\log_{4}(4n+5)=\\log_{4}(4n+5)^{2}': 'parser nie czyta log z potęgą argumentu; prawda: 2·log_a b = log_a b²',
    'x=x^{1}': 'zapis x jako potęgi, check.py traktuje „x = …” jak wstawienie',
    '(uv)^{\\prime}=u^{\\prime}v+uv^{\\prime}': 'wzór na pochodną iloczynu z funkcjami u, v, nie do policzenia; sprawdzony w krokach pochodnych',
};
const letters = (/** @type {string} */ t) => [...new Set(t.replace(/\\[a-zA-Z]+/g, ' ').match(/[a-zA-Z]/g) || [])].sort().join('');
/** @param {string} t */
function splitTop(t) { // podział po „=” poza nawiasami {}
    const parts = [];
    let depth = 0, cur = '';
    for (const ch of t) {
        if (ch === '{') depth++;
        if (ch === '}') depth--;
        if (ch === '=' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
    }
    return parts.concat(cur);
}
let proseSkipped = 0;
for (const [id, f] of Object.entries(FORMULAS)) {
    for (const text of [f.why].concat(f.more || [])) {
        for (const m of text.matchAll(/\$([^$]+)\$/g)) {
            const frag = m[1];
            const parts = splitTop(frag).map(p => p.trim());
            if (parts.length < 2 || parts.some(p => !p)) continue;
            if (SKIP_PROSE[frag] || /\\to(?![a-z])|\\approx|\\text|\\quad|\\le(?![a-z])|\\ge(?![a-z])|\\neq|\\pm|[<>]|\\infty/.test(frag)
                || new Set(parts.map(letters)).size > 1) { proseSkipped++; continue; }
            out.push({ q: 'hasło ' + id, title: 'Hasło', steps: [{ label: 'tekst', math: frag, lines: [[parts[0]].concat(parts.slice(1).map(p => '=' + p))] }] });
        }
    }
}
console.log('hasła: pominięte warunki i definicje:', proseSkipped);
fs.writeFileSync(process.argv[2] || path.join(__dirname, 'steps.json'), JSON.stringify(out));
console.log('zadań z krokami:', out.length, ' kroków:', out.reduce((a, b) => a + b.steps.length, 0));
process.exit(0);
