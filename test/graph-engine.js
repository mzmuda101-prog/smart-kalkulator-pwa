// @ts-check
// Testy modułu wykresów 2D (js/graph-engine.js):
// nierówności, dziedziny {a<=x<=b}, parametry (suwaki), miejsca zerowe/ekstrema/przecięcia/dziury,
// siatka π/2, próbkowanie trace oraz eksport SVG.
// Uruchom: node test/graph-engine.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
require(path.join(root, 'test', '_bootstrap.js'));
const GE = require(path.join(root, 'js', 'graph-engine.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) pass++;
    else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got)); }
}
const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-4) =>
    typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= eps * (1 + Math.abs(b));

// 1. parseFunctionSpec: funkcje, nierówności, dziedzina, parametry
{
    const s1 = GE.parseFunctionSpec('f(x)=sin(x)');
    ok('f(x)=sin(x): kind fn, ineq null, brak parametrów',
        s1 && s1.kind === 'fn' && s1.ineq === null && s1.expr === 'sin(x)' && s1.params.length === 0, s1);

    const s2 = GE.parseFunctionSpec('y < x^2 - 1');
    ok('y < x^2 - 1: ineq <, przerywana linia',
        s2 && s2.kind === 'fn' && s2.ineq === '<' && s2.dashed === true && s2.expr === 'x^2 - 1', s2);

    const s3 = GE.parseFunctionSpec('y ≥ cos(x)');
    ok('y ≥ cos(x): ineq >=, ciągła linia',
        s3 && s3.kind === 'fn' && s3.ineq === '>=' && s3.dashed === false, s3);

    const s4 = GE.parseFunctionSpec('sin(x) {0 <= x <= 2*pi}');
    ok('dziedzina {0 <= x <= 2*pi}',
        !!(s4 && s4.domain && near(s4.domain.min, 0) && near(s4.domain.max, 2 * Math.PI) && !s4.domain.minOpen && !s4.domain.maxOpen), s4);

    const s5 = GE.parseFunctionSpec('x^2 dla -2 < x <= 3');
    ok('dziedzina „dla -2 < x <= 3”',
        !!(s5 && s5.domain && near(s5.domain.min, -2) && near(s5.domain.max, 3) && s5.domain.minOpen && !s5.domain.maxOpen), s5);

    const s6 = GE.parseFunctionSpec('x >= 2');
    ok('pionowa półpłaszczyzna x >= 2',
        !!(s6 && s6.kind === 'vertIneq' && s6.ineq === '>=' && near(s6.x, 2)), s6);

    const s7 = GE.parseFunctionSpec('a*sin(b*x + c)');
    ok('wykrywa wolne parametry [a, b, c] bez sin/x',
        JSON.stringify(s7 && s7.params) === JSON.stringify(['a', 'b', 'c']), s7);

    const sConst = GE.parseFunctionSpec('k*x', { constants: [{ name: 'k', value: 5 }] });
    ok('stała użytkownika k nie staje się wolnym suwakiem',
        sConst && sConst.params.length === 0, sConst);
}

// 2. compileFunctionSpec z parametrami i dziedziną
{
    const spec = GE.parseFunctionSpec('a*x + b {0 < x <= 5}');
    const compiled = GE.compileFunctionSpec(spec, { a: 2, b: 3 });
    ok('parametry a=2, b=3 na x=2 → 7', near(compiled.fn(2), 7), compiled.fn(2));
    ok('poza dziedziną {0 < x <= 5} w x=0 → NaN (otwarty)', Number.isNaN(compiled.fn(0)));
    ok('w domkniętym końcu x=5 → 13', near(compiled.fn(5), 13), compiled.fn(5));
    ok('poza dziedziną x=6 → NaN', Number.isNaN(compiled.fn(6)));
}

// 3. findSpecialPoints: zera, ekstrema, przecięcia, dziury w dziedzinie, brak fałszywych zer 1/x
{
    const bounds = { xMin: -5, xMax: 5, yMin: -6, yMax: 6 };
    const quad = GE.parseFunctionSpec('x^2 - 4');
    const cQuad = GE.compileFunctionSpec(quad, {});
    const ptsQuad = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: quad, fn: cQuad.fn, rawFn: cQuad.rawFn }], bounds, 900, 520, 46);
    ok('x^2-4: miejsce zerowe (−2; 0)', ptsQuad.some((p) => p.kind === 'zero' && near(p.x, -2) && near(p.y, 0)), ptsQuad);
    ok('x^2-4: miejsce zerowe (2; 0)', ptsQuad.some((p) => p.kind === 'zero' && near(p.x, 2) && near(p.y, 0)), ptsQuad);
    ok('x^2-4: minimum (0; −4)', ptsQuad.some((p) => p.kind === 'min' && near(p.x, 0) && near(p.y, -4)), ptsQuad);

    const inv = GE.parseFunctionSpec('1/x');
    const cInv = GE.compileFunctionSpec(inv, {});
    const ptsInv = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: inv, fn: cInv.fn, rawFn: cInv.rawFn }], bounds, 900, 520, 46);
    ok('1/x: ZERO fałszywych miejsc zerowych na asymptocie', !ptsInv.some((p) => p.kind === 'zero'), ptsInv);

    const sA = GE.parseFunctionSpec('sin(x)'), sB = GE.parseFunctionSpec('cos(x)');
    const cA = GE.compileFunctionSpec(sA, {}), cB = GE.compileFunctionSpec(sB, {});
    const ptsInt = GE.findSpecialPoints([
        { si: 0, color: '#2563eb', spec: sA, fn: cA.fn, rawFn: cA.rawFn },
        { si: 1, color: '#dc2626', spec: sB, fn: cB.fn, rawFn: cB.rawFn },
    ], { xMin: 0, xMax: 2, yMin: -2, yMax: 2 }, 900, 520, 46);
    ok('sin(x) ∩ cos(x) przy π/4 ≈ 0.7854',
        ptsInt.some((p) => p.kind === 'intersect' && near(p.x, Math.PI / 4, 1e-3) && near(p.y, Math.SQRT1_2, 1e-3)), ptsInt);

    const holeSpec = GE.parseFunctionSpec('(x^2-1)/(x-1)');
    const cHole = GE.compileFunctionSpec(holeSpec, {});
    const ptsHole = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: holeSpec, fn: cHole.fn, rawFn: cHole.rawFn }], bounds, 900, 520, 46);
    ok('(x^2-1)/(x-1): dziura usuwalna w (1; 2)', ptsHole.some((p) => p.kind === 'hole' && near(p.x, 1, 1e-3) && near(p.y, 2, 1e-2)), ptsHole);

    const sincSpec = GE.parseFunctionSpec('sin(x)/x');
    const cSinc = GE.compileFunctionSpec(sincSpec, {});
    const ptsSinc = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: sincSpec, fn: cSinc.fn, rawFn: cSinc.rawFn }], bounds, 900, 520, 46);
    ok('sin(x)/x: dziura usuwalna w (0; 1)', ptsSinc.some((p) => p.kind === 'hole' && near(p.x, 0, 1e-3) && near(p.y, 1, 1e-2)), ptsSinc);
}

// 4. Siatka π/2, probe i SVG
{
    const ticks = GE.computeAxisTicks(-Math.PI * 1.1, Math.PI * 1.1, NaN, true);
    ok('siatka π: zawiera −π, −π/2, 0, π/2, π',
        ['−π', '−π/2', '0', 'π/2', 'π'].every((lbl) => ticks.some((t) => t.label === lbl)), ticks);

    const b = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
    const quad = GE.parseFunctionSpec('x^2');
    const cQuad = GE.compileFunctionSpec(quad, {});
    const ser = [{ si: 0, cmd: 'x^2', color: '#2563eb', spec: quad, fn: cQuad.fn, rawFn: cQuad.rawFn }];
    const sp = [{ kind: 'min', x: 0, y: 0, si: 0, color: '#2563eb', label: 'Minimum' }];
    const pOrigin = GE.screenFromWorld(0, 0, b, 900, 520, 46);
    const prSnap = GE.probeGraphAt(pOrigin.x + 3, pOrigin.y - 2, ser, sp, b, 900, 520, 46, 22);
    ok('probe blisko (0; 0) przyciąga do punktu szczególnego', !!(prSnap && prSnap.special && prSnap.x === 0 && prSnap.y === 0), prSnap);

    const pCurve = GE.screenFromWorld(2, 4, b, 900, 520, 46);
    const prCurve = GE.probeGraphAt(pCurve.x, pCurve.y + 4, ser, sp, b, 900, 520, 46, 22);
    ok('probe blisko (2; 4) trafia krzywą x^2', !!(prCurve && near(prCurve.x, 2, 0.05) && near(prCurve.y, 4, 0.1)), prCurve);

    const svg = GE.renderSceneToSVG({ type: 'graph', functions: ser, specialPoints: sp }, b, { paper: '#f8fafc', grid: '#e2e8f0', axisText: '#64748b', axisStroke: '#475569' }, { w: 900, h: 520, pad: 46, showGrid: true, piGrid: false });
    ok('eksport SVG zwraca poprawny dokument <svg>', /^<svg\b[^>]*>[\s\S]*<\/svg>$/.test(svg) && svg.indexOf('<path ') >= 0, svg.slice(0, 120));
}

console.log((fail ? '❌' : '✅') + ' graph-engine: ' + pass + ' ok' + (fail ? ', ' + fail + ' fail' : ''));
process.exit(fail ? 1 : 0);
