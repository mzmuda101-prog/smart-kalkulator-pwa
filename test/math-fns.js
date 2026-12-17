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
const x0For = (/** @type {any} */ F) => ['ge1', 'abs-ge1', 'abs-gt1'].includes(F.dom) ? 2 : 0.3; // [EN] w dziedzinie każdej funkcji z rejestru

for (const F of FNS.list) {
    const X0 = x0For(F);
    const ref = F.f(X0);
    const dRef = (F.f(X0 + 1e-6) - F.f(X0 - 1e-6)) / 2e-6;
    for (const name of F.names) {
        // [EN] liczby (wykresy, radiany): każdy alias liczy to samo
        let v = NaN; try { v = N.compileGraphExpression(name + '(x)')(X0); } catch (e) { v = NaN; }
        ok('liczby: ' + name + '(' + String(X0).replace('.', ',') + ')', close(v, ref), v);
        // [EN] parser kroków: alias to JEDNA funkcja (nie iloczyn liter), z wartością z rejestru
        let p = null; try { p = K.parse(name + '(x)', { calculus: true }); } catch (e) { p = null; }
        let pv = NaN; try { pv = p ? K.evalNum(p, { x: X0 }) : NaN; } catch (e) { pv = NaN; }
        ok('kroki: ' + name + '(x) to funkcja ' + F.id, close(pv, ref), pv);
        // [EN] pochodna: wynik z silnika czytamy z powrotem i porównujemy z różnicą centralną
        const r = api.evalCalcExpression('pochodna ' + name + '(x)');
        const m = r && r.text ? /^f′\(x\) = (.+)$/.exec(r.text) : null;
        let dv = NaN; try { dv = m ? K.evalNum(K.parse(m[1], { calculus: true }), { x: X0 }) : NaN; } catch (e) { dv = NaN; }
        ok('pochodna ' + name + '(x) zgadza się liczbowo', close(dv, dRef), r && r.text);
        ok('pochodna ' + name + '(x) pisze szkolną nazwę', !!r && !!r.text && !/\b(?:asin|acos|atan|acot|tan|cot|csc|coth|asec|acsc|asinh|acosh|atanh|acoth|asech|acsch)\(/.test(r.text), r && r.text);
    }
}

// [EN] D2: dziedzina, zbiór wartości, monotoniczność, odwrotna i kontrprzykład z rejestru — liczbowo, każdy wpis sam
for (const F of FNS.list) {
    const inDom = (/** @type {number} */ x) => F.dom === 'pos' ? x > 0
        : F.dom === 'unit' ? Math.abs(x) <= 1
        : F.dom === 'cos≠0' ? Math.abs(Math.cos(x)) > 1e-3
        : F.dom === 'sin≠0' ? Math.abs(Math.sin(x)) > 1e-3
        : F.dom === 'nz' ? Math.abs(x) > 1e-3
        : F.dom === 'open-unit' ? Math.abs(x) < 1 - 1e-3
        : F.dom === 'ge1' ? x >= 1
        : F.dom === 'abs-ge1' ? Math.abs(x) >= 1
        : F.dom === 'abs-gt1' ? Math.abs(x) > 1 + 1e-3
        : F.dom === 'unit-pos' ? x > 1e-3 && x <= 1
        : true;
    const grid = [];
    for (let i = -400; i <= 400; i++) grid.push(i / 40);
    [-1e6, -1e3, -50, 1e-9, 1e-4, 50, 1e3, 1e6].forEach(x => grid.push(x));
    const xs = grid.filter(x => inDom(x) && (Math.abs(x) < 40 || Number.isFinite(F.f(x)))).sort((a, b) => a - b), ys = xs.map(F.f);
    ok(F.id + ': dziedzina ' + F.dom + ' daje liczby', ys.every(Number.isFinite), ys.find(y => !Number.isFinite(y)));
    if (F.ran) {
        const [lo, hi, loC, hiC] = F.ran, L = FNS.endNum(lo, -Infinity), H = FNS.endNum(hi, Infinity);
        ok(F.id + ': wartości w ZW', ys.every(y => y >= L - 1e-9 && y <= H + 1e-9 && (loC || y > L - 1e-12) && (hiC || y < H + 1e-12)), [Math.min(...ys), Math.max(...ys)]);
        // [EN] ZW nie za szeroki: wartości dochodzą do skończonych końców
        if (isFinite(L)) ok(F.id + ': ZW sięga ' + lo, Math.min(...ys) - L < 1e-2, Math.min(...ys));
        if (isFinite(H)) ok(F.id + ': ZW sięga ' + hi, H - Math.max(...ys) < 1e-2, Math.max(...ys));
    }
    const onI = (F.invOn ? xs.filter(x => x > FNS.endNum(F.invOn[0], -Infinity) + 1e-6 && x < FNS.endNum(F.invOn[1], Infinity) - 1e-6) : xs).filter(x => Math.abs(x) < 50);
    if (F.mono) {
        const s = F.mono === 'inc' ? 1 : -1;
        ok(F.id + ': ' + F.mono + ' na dziedzinie', ys.every((y, i) => !i || s * (y - ys[i - 1]) > -1e-12 && (y !== ys[i - 1] || Math.abs(xs[i] - xs[i - 1]) < 1e-3 || Math.abs(xs[i]) > 40)), F.id);
    } else if (!F.splitInj) {
        ok(F.id + ': ma kontrprzykład same', !!F.same && Math.abs(F.f(FNS.endNum(F.same[0])) - F.f(FNS.endNum(F.same[1]))) < 1e-9 && F.same[0] !== F.same[1], F.same);
        if (F.inv) ok(F.id + ': invOn przy braku różnowartościowości', !!F.invOn);
    }
    if (F.inv) {
        let back = NaN, bad = null;
        for (const x of onI) {
            try { back = K.evalNum(K.parse(F.inv, { calculus: true }), { u: F.f(x) }); } catch (e) { back = NaN; }
            if (!close(back, x)) { bad = x + ' → ' + back; break; }
        }
        ok(F.id + ': odwrotna ' + F.inv + ' cofa ' + F.id, !bad && onI.length > 5, bad);
    }
}

// [EN] D2: polecenia biorą dane z rejestru — każdy wpis z ZW/odwrotną przechodzi przez „zbiór wartości”, „odwrotna”,
//      „dziedzina” sam, także z przesunięciem 2·g(x − 1) + 3 (klasa: „funkcja w rejestrze, a polecenie jej nie zna”)
const txt = (/** @type {string} */ q) => { const r = api.evalCalcExpression(q); return r && r.text ? String(r.text) : ''; };
for (const F of FNS.list) {
    const g = F.show + '(x)', gs = '2' + F.show + '(x-1)+3';
    if (F.ran) {
        const t = txt('zbiór wartości ' + g), [lo, hi] = F.ran;
        ok('ZW ' + g + ' z rejestru', /^ZW = /.test(t) && (lo === null || t.includes(lo.replace('-', '−').replace('pi', 'π'))) && (hi === null || t.includes(hi.replace('pi', 'π'))), t);
        ok('ZW ' + gs + ' liczy się', /^ZW = /.test(txt('zbiór wartości ' + gs)), txt('zbiór wartości ' + gs));
    }
    ok('dziedzina ' + g + ' liczy się', /^D = /.test(txt('dziedzina ' + g)), txt('dziedzina ' + g));
    for (const q of [g, gs]) {
        const t = txt('odwrotna ' + q);
        if (F.mono && F.inv) {
            const m = /^f⁻¹\(x\) = ([^,]+)/.exec(t);
            let ok2 = false;
            try { // [EN] f(f⁻¹(t)) = t w środku dziedziny odwrotnej
                const fi = K.parse(m ? m[1] : '?', { calculus: true }), f = K.parse(q, { calculus: true }), t0 = F.ran ? (FNS.endNum(F.ran[0], -3) + FNS.endNum(F.ran[1], 3)) / 2 : 0.4;
                const t1 = q === gs ? 2 * t0 + 3 : t0;
                ok2 = close(K.evalNum(f, { x: K.evalNum(fi, { x: t1 }) }), t1);
            } catch (e) { ok2 = false; }
            ok('odwrotna ' + q + ' cofa f', ok2, t);
        } else if (F.same) ok('odwrotna ' + q + ': brak na ℝ z kontrprzykładem', /^Brak funkcji odwrotnej na ℝ/.test(t), t);
    }
}

// [EN] D2b: rysunek wzoru i odczyt z rysunku (skaner) znają każdą funkcję z rejestru — wcześniej arcctg/sec/cosec były tekstem
{
    const X = require(path.join(root, 'js', 'expr-to-latex.js')), LX = require(path.join(root, 'js', 'latex-to-expr.js'));
    for (const F of FNS.list) {
        const X0 = x0For(F);
        const q = F.show + '(x)', tex = X.exprToLatex(q), step = X.stepToLatex(q + ' + 1').join(' '), back = tex ? LX.latexToExpr(tex) : null;
        let v = NaN; try { v = back && back.expr ? K.evalNum(K.parse(back.expr, { calculus: true }), { x: X0 }) : NaN; } catch (e) { v = NaN; }
        ok('rysunek ' + q + ' i odczyt z powrotem', !!tex && !/\\text\{/.test(step) && close(v, F.f(X0)), [tex, step, back && back.expr]);
    }
}

// [EN] D2b: pary dopełniające z rejestru (pair) — liczbowo w dziedzinie i przez „uprość” (też w odwrotnej kolejności i z liczbą)
for (const F of FNS.list) for (const [gid, c] of Object.entries(F.pair || {})) {
    const G = FNS.byId[gid], want = FNS.endNum(c), xs = F.dom === 'unit' ? [-1, -0.6, 0, 0.3, 1] : [-50, -2, 0, 0.7, 40];
    ok(F.id + ' + ' + gid + ' = ' + c + ' liczbowo', xs.every(x => close(F.f(x) + G.f(x), want)), xs.map(x => F.f(x) + G.f(x)));
    const pi = c.replace('pi', 'π');
    ok('uprość ' + F.show + ' + ' + G.show, txt('uprość ' + F.show + '(x)+' + G.show + '(x)') === pi && txt('uprość ' + G.show + '(2x)+' + F.show + '(2x)+1') === pi + ' + 1', txt('uprość ' + G.show + '(2x)+' + F.show + '(2x)+1'));
}

// [EN] v1.08.69: sama funkcja z x to zadanie bez polecenia, nie „Nie rozumiem” — chipy dla KAŻDEJ funkcji z rejestru
//      (i log z podstawą), a polecenie z chipa naprawdę coś liczy
const H = global.window.MATM0_HINT;
for (const q of FNS.list.map(F => F.show + '(x-1)').concat(['log_3(x-1)', 'x^2-1', '2^x', '√(x+2)', '|x|-3'])) {
    const chips = H.getLiveHints(q);
    ok('chipy funkcji: ' + q, H.isFunctionOfX(q) && chips.map(c => c.label).join() === 'Pochodna,Dziedzina,Miejsca zerowe,Wykres', chips.map(c => c.label));
    const d = txt('pochodna ' + q);
    if (q !== '|x|-3') ok('chip Pochodna liczy: ' + q, /^f′\(x\) = /.test(d), d); // [EN] |x| nie ma pochodnej w 0 — uczciwe „nie rozwiążę”
}
// [EN] zapis szkolny w wykresie (klasa: znak z klawiatury/skanera nieznany kompilatorowi wykresu)
for (const [q, x, want] of /** @type {[string, number, number][]} */ ([['x²-1', 2, 3], ['2·x', 2, 4], ['3×x', 2, 6], ['x−1', 2, 1], ['x÷2', 2, 1], ['√x', 4, 2],
    ['√(x+2)', 2, 2], ['∛(x-10)', 2, -2], ['∜(x)', 16, 2], ['2√x', 4, 4], ['x³', 2, 8], ['∛(sin(x)+8)', 0, 2]])) {
    let v = NaN; try { v = N.compileGraphExpression(q)(x); } catch (e) { v = NaN; }
    ok('wykres rozumie ' + q, close(v, want), v);
}
for (const q of ['5+3', 'sin(30)', 'pochodna x^2', '2x+3=7', 'dziś', 'x kg']) ok('to nie sama funkcja: ' + q, !H.isFunctionOfX(q));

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

// ── 11 nowych funkcji trygonometrycznych/hiperbolicznych i sign(x) ──
for (const id of ['coth', 'sech', 'csch', 'asec', 'acsc', 'asinh', 'acosh', 'atanh', 'acoth', 'asech', 'acsch']) {
    ok('rejestr ma ' + id, !!FNS.byId[id]);
}
for (const [q, deg, rad] of /** @type {[string, number, string][]} */ ([
    ['arcsec(2)', 60, 'π/3 rad'], ['arccosec(2)', 30, 'π/6 rad'],
])) {
    const r = api.evalCalcExpression(q);
    const row = r && r.explain && r.explain.textRows && r.explain.textRows[0];
    ok(q + ' = ' + deg + '°', !!r && close(/** @type {number} */ (r.value), deg) && r.unit === '°', r && (r.value + ' ' + r.unit));
    ok(q + ' → ' + rad, !!row && row[1] === rad, row && row[1]);
}
for (const [q, want] of /** @type {[string, number][]} */ ([
    ['arsinh(0)', 0], ['arcosh(1)', 0], ['artgh(0)', 0],
    ['arsinh(1)', Math.asinh(1)], ['arcosh(2)', Math.acosh(2)], ['artgh(0.5)', Math.atanh(0.5)],
    ['ctgh(1)', 1 / Math.tanh(1)], ['sech(0)', 1], ['csch(1)', 1 / Math.sinh(1)],
])) {
    const r = api.evalCalcExpression(q);
    ok(q + ' = ' + want, !!r && typeof r.value === 'number' && close(r.value, want), r && r.value);
}
for (const [id, name] of /** @type {[string, string][]} */ ([['asec', 'arcsec'], ['acsc', 'arccosec'], ['acsch', 'arcsch']])) {
    const F = FNS.byId[id];
    const r = api.evalCalcExpression('pochodna ' + name + '(x)');
    const m = r && r.text ? /^f′\(x\) = (.+)$/.exec(r.text) : null;
    let dv = NaN; try { dv = m ? K.evalNum(K.parse(m[1], { calculus: true }), { x: -2 }) : NaN; } catch (e) { dv = NaN; }
    const dRef = F ? (F.f(-2 + 1e-6) - F.f(-2 - 1e-6)) / 2e-6 : NaN;
    ok('pochodna ' + name + '(x) w x=-2 zgadza się z różnicą centralną', !!F && close(dv, dRef), [dv, dRef, r && r.text]);
}
for (const [q, want] of /** @type {[string, number][]} */ ([['sign(-5)', -1], ['sign(0)', 0], ['sign(5)', 1], ['sgn(-0.2)', -1]])) {
    const r = api.evalCalcExpression(q);
    ok(q + ' === ' + want, !!r && r.value === want, r && r.value);
}
{
    const X = require(path.join(root, 'js', 'expr-to-latex.js')), LX = require(path.join(root, 'js', 'latex-to-expr.js'));
    const tex = X.exprToLatex('sign(x)');
    const tex2 = X.exprToLatex('sgn(x)');
    const texSum = X.exprToLatex('sign(x+1)');
    const step = X.stepToLatex('sign(x) + 1').join(' ');
    const back = tex ? LX.latexToExpr(tex) : null;
    const backParen = LX.latexToExpr('\\operatorname{sgn}\\left(x\\right)');
    let pv = NaN; try { pv = back && back.expr ? K.evalNum(K.parse(back.expr, { calculus: true }), { x: -3 }) : NaN; } catch (e) { pv = NaN; }
    ok('exprToLatex(sign(x)) używa \\operatorname{sgn}', !!tex && tex.includes('\\operatorname{sgn}') && !!tex2 && tex2.includes('\\operatorname{sgn}') && texSum === '\\operatorname{sgn}\\left(x+1\\right)' && !/\\text\{/.test(step), [tex, tex2, texSum, step]);
    ok('latexToExpr(\\operatorname{sgn}) wraca do sgn', !!back && !back.error && pv === -1 && !!backParen && backParen.expr === 'sgn(x)', [back, backParen]);
    let gv = NaN; try { gv = N.compileGraphExpression('sign(x)')(-3); } catch (e) { gv = NaN; }
    ok('wykres sign(x) dla x=-3 daje -1', gv === -1, gv);
}
// [EN] Audyt #81 (resztka): sin(30° rad) oraz sin(30° + 15°) — wynik funkcji trygonometrycznej jest bezwymiarowy (bez „°”)
{
    const rRad = api.evalCalcExpression('sin(30° rad)');
    ok('#81 sin(30° rad) daje liczbę bez jednostki °', !!rRad && typeof rRad.value === 'number' && close(rRad.value, Math.sin(30)) && rRad.unit === null && rRad.kind === 'number', rRad);
    const rSum = api.evalCalcExpression('sin(30° + 15°)');
    ok('#81 sin(30° + 15°) = √2/2 bez jednostki °', !!rSum && typeof rSum.value === 'number' && close(rSum.value, Math.SQRT1_2) && rSum.unit === null && rSum.kind === 'number', rSum);
}

console.log((fail ? '❌' : '✅') + ' math-fns: ' + pass + '/' + (pass + fail) + ' PASS');
process.exit(fail ? 1 : 0);
