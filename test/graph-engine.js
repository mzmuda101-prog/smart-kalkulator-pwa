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

    const svg = GE.renderSceneToSVG({ type: 'graph', functions: ser, specialPoints: sp }, b, { paper: '#f8fafc', grid: '#e2e8f0', axisText: '#64748b', axisStroke: '#475569' }, { w: 900, h: 520, pad: 46, showGrid: true, piGrid: false, formatTick: (v) => String(v).replace('.', ',') });
    ok('eksport SVG zwraca poprawny dokument <svg>', /^<svg\b[^>]*>[\s\S]*<\/svg>$/.test(svg) && svg.indexOf('<path ') >= 0, svg.slice(0, 120));
}

// 5. Naprawy Etapu 2: warianty nierówności, dziedziny z parametrami, błędy składniowe, y=0, dziury parzyste, limity siatki
{
    const sa = GE.parseFunctionSpec('sin^a(x)');
    ok('sin^a(x): wykrywa parametr a', sa && sa.kind === 'fn' && JSON.stringify(sa.params) === JSON.stringify(['a']), sa);
    const csa = GE.compileFunctionSpec(sa, { a: 2 });
    ok('sin^a(x) z a=2 w pi/2 → 1', near(csa.fn(Math.PI / 2), 1), csa.fn(Math.PI / 2));

    const sg = GE.parseFunctionSpec('g(x) < x^2');
    ok('g(x) < x^2: obsługuje inne nazwy funkcji w nierównościach', sg && sg.kind === 'fn' && sg.ineq === '<' && sg.dashed === true, sg);

    const sr = GE.parseFunctionSpec('x^2 > y');
    ok('x^2 > y: odwraca na y < x^2', sr && sr.kind === 'fn' && sr.ineq === '<' && sr.expr === 'x^2', sr);

    const sim = GE.parseFunctionSpec('ax + b');
    ok('ax + b: wykrywa parametry [a, b]', sim && sim.kind === 'fn' && JSON.stringify(sim.params) === JSON.stringify(['a', 'b']), sim);
    const csim = GE.compileFunctionSpec(sim, { a: 3, b: 1 });
    ok('ax + b dla a=3, b=1, x=2 → 7', near(csim.fn(2), 7), csim.fn(2));

    const sdom = GE.parseFunctionSpec('sin(x) {0 <= x <= a}');
    ok('dziedzina {0 <= x <= a}: wykrywa parametr a', sdom && sdom.kind === 'fn' && sdom.params.includes('a'), sdom);
    const csdom = GE.compileFunctionSpec(sdom, { a: 2 });
    ok('dziedzina z parametrem a=2 dopuszcza x=1.5 i ucina x=2.5', isFinite(csdom.fn(1.5)) && Number.isNaN(csdom.fn(2.5)));

    const svp = GE.parseFunctionSpec('x = a');
    ok('x = a: vertIneq z parametrem a', svp && svp.kind === 'vertIneq' && svp.params.includes('a') && near(GE.evalConst(svp.xExpr, { a: 3.5 }), 3.5), svp);

    const serr1 = GE.parseFunctionSpec('sin(x');
    const serr2 = GE.parseFunctionSpec('2**x');
    ok('błędna składnia (sin(x, 2**x) zwraca kind=error zamiast cichego pustego wykresu',
        serr1 && serr1.kind === 'error' && serr2 && serr2.kind === 'error', [serr1, serr2]);

    const hugePi = GE.computeAxisTicks(0, 1e8, NaN, true);
    const tinyStep = GE.computeAxisTicks(-1000, 1000, 0.0001, false);
    const zoomPi = GE.computeAxisTicks(0, 0.12, NaN, true);
    ok('computeAxisTicks: bezpieczny limit przy 1e8 i kroku 0.0001, działa też na zoomie 0.12',
        hugePi.length > 0 && hugePi.length <= 120 && tinyStep.length > 0 && tinyStep.length <= 120 && zoomPi.length > 0,
        { huge: hugePi.length, tiny: tinyStep.length, zoom: zoomPi.length });

    const b = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
    const flatZero = GE.parseFunctionSpec('0');
    const cZero = GE.compileFunctionSpec(flatZero, {});
    const ptsZero = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: flatZero, fn: cZero.fn, rawFn: cZero.rawFn }], b, 900, 520, 46);
    ok('y=0 nie generuje masowych miejsc zerowych na osi X', ptsZero.filter((p) => p.kind === 'zero').length === 0, ptsZero);

    const evenHole = GE.parseFunctionSpec('(1 - cos(x - 0.3)) / (x - 0.3)^2');
    const cEven = GE.compileFunctionSpec(evenHole, {});
    const ptsEven = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: evenHole, fn: cEven.fn, rawFn: cEven.rawFn }], { xMin: -2, xMax: 2, yMin: -1, yMax: 3 }, 900, 520, 46);
    ok('dziura parzystego rzędu w x=0.3 wykryta', ptsEven.some((p) => p.kind === 'hole' && near(p.x, 0.3, 1e-2) && near(p.y, 0.5, 5e-2)), ptsEven);

    const sqSpec = GE.parseFunctionSpec('sqrt(x) {0 <= x <= 4}');
    const cSq = GE.compileFunctionSpec(sqSpec, {});
    const ptsSq = GE.findSpecialPoints([{ si: 0, color: '#2563eb', spec: sqSpec, domain: cSq.domain, fn: cSq.fn, rawFn: cSq.rawFn }], b, 900, 520, 46);
    ok('sqrt(x) {0<=x<=4}: punkt (0; 0) jako Miejsce zerowe', ptsSq.some((p) => p.kind === 'zero' && near(p.x, 0) && near(p.y, 0)), ptsSq);

    const svgDom = GE.renderSceneToSVG(
        { type: 'graph', functions: [{ si: 0, color: '#2563eb', spec: sqSpec, domain: cSq.domain, fn: cSq.fn, rawFn: cSq.rawFn }], specialPoints: ptsSq },
        { xMin: -1, xMax: 5, yMin: -1, yMax: 3 },
        { paper: '#fff', grid: '#eee', axisText: '#666', axisStroke: '#333' },
        { w: 900, h: 520, pad: 46, showGrid: true, piGrid: false, formatTick: (v) => String(v).replace('.', ',') }
    );
    ok('eksport SVG rysuje domknięte końce dziedziny (<circle)', svgDom.indexOf('<circle') >= 0, svgDom);

    // 6. Paczka C: krzywe uwikłane, parametryczne i biegunowe
    const impCircle = GE.parseFunctionSpec('x^2 + y^2 = 25');
    ok('uwikłana: parsowanie x^2 + y^2 = 25', impCircle && impCircle.kind === 'implicit' && impCircle.params.length === 0, impCircle);
    const cImp = GE.compileFunctionSpec(impCircle, {});
    const gImp = GE.sampleImplicitCurve(cImp.fnXY, { xMin: -10, xMax: 10, yMin: -10, yMax: 10 });
    const impRadiiOk = gImp.segments.length > 40 && gImp.segments.every((s) => Math.abs(Math.hypot(s[0], s[1]) - 5) < 0.2);
    ok('uwikłana: Marching Squares rysuje okrąg r=5 (odcinki leżą na x^2+y^2=25)', impRadiiOk, gImp.segments.slice(0, 4));
    const hitImp = GE.probeGraphAt(
        GE.screenFromWorld(5.1, 0, { xMin: -10, xMax: 10, yMin: -10, yMax: 10 }, 900, 520, 46).x,
        GE.screenFromWorld(5.1, 0, { xMin: -10, xMax: 10, yMin: -10, yMax: 10 }, 900, 520, 46).y,
        [{ si: 0, kind: 'implicit', cmd: 'x^2 + y^2 = 25', color: '#2563eb', segments: gImp.segments }],
        [],
        { xMin: -10, xMax: 10, yMin: -10, yMax: 10 }, 900, 520, 46, 25
    );
    ok('uwikłana: trace przyciąga kursor do okręgu w (5; 0)', !!(hitImp && near(hitImp.x, 5, 0.25) && near(hitImp.y, 0, 0.25)), hitImp);
    ok('uwikłana: findSpecialPoints nie rzuca wyjątkiem przy braku funkcji y=f(x)',
        GE.findSpecialPoints([{ si: 0, kind: 'implicit', color: '#2563eb' }], b, 900, 520, 46).length === 0);

    const impEllIneq = GE.parseFunctionSpec('x^2/9 + y^2/4 <= 1');
    const cEll = GE.compileFunctionSpec(impEllIneq, {});
    const gEll = GE.sampleImplicitCurve(cEll.fnXY, b, { ineq: cEll.ineq });
    ok('nierówność uwikłana x^2/9+y^2/4<=1 generuje wypełnienie (rects/polys)', gEll.segments.length > 20 && (gEll.rects.length + gEll.polys.length) > 10, { s: gEll.segments.length, r: gEll.rects.length, p: gEll.polys.length });

    const impParam = GE.parseFunctionSpec('x^2 + y^2 = r^2');
    ok('uwikłana wykrywa wolny parametr r (bez x/y)', impParam && impParam.kind === 'implicit' && impParam.params.join(',') === 'r', impParam);

    const parSpec = GE.parseFunctionSpec('(2*cos(t); sin(t))');
    ok('parametryczna: parsowanie (2*cos(t); sin(t))', parSpec && parSpec.kind === 'parametric' && parSpec.params.length === 0, parSpec);
    const parNamed = GE.parseFunctionSpec('x(t) = a*cos(t); y(t) = b*sin(t) {0 <= t <= pi}');
    ok('parametryczna: zapis x(t)=..; y(t)=.. z parametrami a,b i przedziałem t', parNamed && parNamed.kind === 'parametric' && parNamed.params.join(',') === 'a,b' && near(parNamed.domain.max, Math.PI), parNamed);
    const cPar = GE.compileFunctionSpec(parSpec, {});
    const pPar = GE.sampleParametricCurve(cPar.fnX, cPar.fnY, cPar.tMin, cPar.tMax, b);
    ok('parametryczna: elipsa ma (2; 0) i (-2; 0)', pPar.length === 1 && near(pPar[0][0].x, 2) && Math.min(...pPar[0].map((q) => q.x)) < -1.99, pPar[0] && pPar[0][0]);

    const polSpec = GE.parseFunctionSpec('r = 1 + cos(θ)');
    ok('biegunowa: parsowanie r = 1 + cos(θ)', polSpec && polSpec.kind === 'polar' && polSpec.params.length === 0, polSpec);
    const polParam = GE.parseFunctionSpec('r = a + b*cos(theta) {0 <= theta <= 4*pi}');
    ok('biegunowa: suwaki a,b i zakres {0<=theta<=4*pi}', polParam && polParam.kind === 'polar' && polParam.params.join(',') === 'a,b' && near(polParam.domain.max, 4 * Math.PI), polParam);
    const cPol = GE.compileFunctionSpec(polSpec, {});
    const pPol = GE.sampleParametricCurve(cPol.fnX, cPol.fnY, cPol.tMin, cPol.tMax, b);
    ok('biegunowa: kardioida zaczyna w (2; 0)', pPol.length === 1 && near(pPol[0][0].x, 2) && near(pPol[0][0].y, 0), pPol[0] && pPol[0][0]);

    const svgC = GE.renderSceneToSVG(
        {
            type: 'graph',
            functions: [
                { kind: 'implicit', si: 0, color: '#2563eb', fnXY: cEll.fnXY, ineq: cEll.ineq, implicitGeom: gEll },
                { kind: 'polar', si: 1, color: '#16a34a', fnX: cPol.fnX, fnY: cPol.fnY, tMin: cPol.tMin, tMax: cPol.tMax, polylines: pPol },
            ],
            specialPoints: [],
        },
        b,
        { paper: '#fff', grid: '#eee', axisText: '#666', axisStroke: '#333' }
    );
    ok('eksport SVG rysuje krzywe uwikłane (z wypełnieniem) i biegunowe', (svgC.match(/<path /g) || []).length >= 3, svgC.slice(0, 300));
}

console.log((fail ? '❌' : '✅') + ' graph-engine: ' + pass + ' ok' + (fail ? ', ' + fail + ' fail' : ''));
process.exit(fail ? 1 : 0);
