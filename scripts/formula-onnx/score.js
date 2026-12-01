// Trafienia: odczyt modelu → tłumacz → czy to TO SAMO zadanie co we wzorcu (ta sama zmienna i cel,
// to samo wyrażenie w 6 punktach) i czy kalkulator je rozwiązuje.
// Użycie: node score.js <repo> <wyniki.json> [<wzorzec.json>] [-v] [--json <plik>] [--cats <plik>]  (--json: liczniki do pliku)
//   wzorzec domyślnie test/limits-zestaw.json (58, granice); PDF listopad: test/limits-zestaw-listopad.json (69)
// Kategorie: dobrze od razu / niepewne (do pola po stuknięciu) / błąd odczytu / CICHO ZŁE (pewny, a inny wzór).
'use strict';
const path = require('path');
const jsonAt = process.argv.indexOf('--json'), jsonOut = jsonAt > 0 ? process.argv[jsonAt + 1] : null;
// --cats <plik>: per wzór { same, error, trUnsure (tłumacz bez reguły „suspect”), trCheck } — dla conf-bench.py
const catsAt = process.argv.indexOf('--cats'), catsOut = catsAt > 0 ? process.argv[catsAt + 1] : null, cats = {};
const args = process.argv.slice(2).filter((a, i, all) => a !== '-v' && a !== '--json' && a !== '--cats' && all[i - 1] !== '--json' && all[i - 1] !== '--cats');
const [repo, file, zfile] = args;
const verbose = process.argv.includes('-v');
const S = require(path.join(repo, 'js/math-steps.js'));
const C = require(path.join(repo, 'js/math-calculus.js'))._core;
require(path.join(repo, 'js/math-limits.js'));
const { latexToExpr } = require(path.join(repo, 'js/latex-to-expr.js'));
const zestaw = require(zfile ? path.resolve(zfile) : path.join(repo, 'test/limits-zestaw.json'));
const res = require(path.resolve(file));

const split = (s) => { const m = /^lim\s*([a-z])\s*→\s*(\S+?)\s+(.*)$/.exec(s); return m && { v: m[1], at: m[2], body: m[3] }; };
const val = (body, v, x) => { try { return C.evalExpr(C.fromAst(S._core.parse(body)), { [v]: x }); } catch { return NaN; } };
// punkty w dziedzinie: przy ±∞ daleko (√(x² + 8x) istnieje dopiero od |x| > 8), przy punkcie — blisko
const pts = (at) => at === '∞' ? [13.3, 23.7, 41.1, 77.9, 124.4, 301.7] : at === '-∞' ? [-13.3, -23.7, -41.1, -77.9, -124.4, -301.7]
    : [0.13, 0.37, -0.21, 0.29, -0.43, 0.61].map((d) => +at + d);
const cat = { ok: [], niepewneDobre: [], niepewneZle: [], blad: [], cichoZle: [] };
let solved = 0;
for (const z of zestaw) {
    const r = res[z.id];
    if (!r) { cat.blad.push(z.id + ' (brak odczytu)'); continue; }
    const tr = latexToExpr(typeof r === "string" ? r : r.onnx); // run.py/app-read: { onnx }, fixtures: sam LaTeX
    const g = split(z.input), o = tr.expr && split(tr.expr);
    let same = !!(o && o.v === g.v && o.at === g.at), cmp = 0;
    // przy ±∞ drugi zestaw bliżej zera: wykładnik rzędu n² przepełnia liczby w dalekich punktach (granice 6h: Infinity/Infinity w obu)
    const sets = g.at === '∞' || g.at === '-∞' ? [pts(g.at), pts(g.at).map((x) => Math.sign(x) * (1 + Math.abs(x) / 25))] : [pts(g.at)];
    for (const ps of sets) {
        if (!same || cmp >= 3) break;
        for (const x of ps) {
            const a = val(g.body, g.v, x), b = val(o.body, o.v, x);
            if (Number.isNaN(a) && Number.isNaN(b)) continue; // poza dziedziną w obu
            cmp++;
            if (!(a === b || Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a)))) { same = false; break; }
        }
    }
    if (cmp < 3) same = false;
    const line = `${z.id} | ${tr.expr || 'BŁĄD: ' + tr.error}${r.retry ? ' (ponowny odczyt ' + r.retry + ')' : ''} | chcę: ${z.input}`;
    if (!tr.expr) cat.blad.push(line);
    // r.uncertain: niepewny z workera (drugi odczyt słabego wycinka, sąsiednia linia), nie tylko z tłumacza
    else if (tr.uncertain || r.uncertain) (same ? cat.niepewneDobre : cat.niepewneZle).push(line);
    else if (same) cat.ok.push(line);
    else cat.cichoZle.push(line);
    cats[z.id] = { same, error: !tr.expr, trUnsure: !!tr.uncertain && tr.check !== 'suspect', trCheck: tr.check || '' };
    if (same) { const run = S.run(tr.expr); if (run && run.text !== 'Jeszcze tego nie rozwiążę') solved++; }
}
const n = zestaw.length;
console.log(`${path.basename(file)}: od razu dobrze ${cat.ok.length}/${n}, niepewne ${cat.niepewneDobre.length + cat.niepewneZle.length}`
    + ` (dobre ${cat.niepewneDobre.length}), błędy ${cat.blad.length}, CICHO ZŁE ${cat.cichoZle.length}; dobrze odczytane i rozwiązane ${solved}`);
if (verbose) for (const k of ['cichoZle', 'niepewneZle', 'niepewneDobre', 'blad']) cat[k].forEach((l) => console.log(`  [${k}] ${l}`));
if (jsonOut) require('fs').writeFileSync(jsonOut, JSON.stringify({ ok: cat.ok.length, niepewneDobre: cat.niepewneDobre.length, niepewneZle: cat.niepewneZle.length, blad: cat.blad.length, cichoZle: cat.cichoZle.length, n, solved, cichoZleLista: cat.cichoZle }));
if (catsOut) require('fs').writeFileSync(catsOut, JSON.stringify(cats));
