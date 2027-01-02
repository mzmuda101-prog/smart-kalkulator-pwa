#!/usr/bin/env node
/* [EN] Runner testów Node — leci WSZYSTKIE pliki i sumuje błędy.
   Powód: wcześniej `test:all` był łańcuchem `&&`, więc pierwszy fail (np. dryf baseline)
   ucinał resztę — w tym strażnika wersji, który jest ostatni. Efekt: SW_FINGERPRINT
   rozjechał się z APP_VERSION o dwa bumpy i nikt tego nie zobaczył.

   Kolejność: strażniki wydania NAJPIERW (tanie, łapią pomyłkę release'u),
   potem silnik, potem regresje obszarowe.

   Równolegle (zestawy są niezależne: osobne procesy, bez portów i wspólnych plików):
   szeregowo ~5,5 min, równolegle ≈ najdłuższy zestaw. Każdy zestaw ma limit czasu, więc
   zawieszony test kończy się od razu jako TIMEOUT zamiast blokować przebieg w nieskończoność.
   Porażka jest drukowana z pełnym wyjściem w chwili, gdy wystąpi.
   CALC_TEST_JOBS=1 — tryb szeregowy (np. do śledzenia flaka). */
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const SUITES = [
    // strażniki wydania — muszą iść pierwsze i zawsze się odpalić
    'test/version-compare.js',
    'test/vercel-deploy.js',
    // silnik
    'test/smoke-node.js',
    'test/property.js',
    'test/quantity.js',
    'test/engine-units.js',
    'test/quantity-algebra.js',
    'test/raycast-parity.js',
    'test/color-online.js',
    'test/readback.js',
    'test/units-oracle.js',
    'test/money-oracle.js',
    'test/engine-debug.js',
    'test/baseline.js',
    // regresje obszarowe
    'test/duze-liczby.js',
    'test/notepad-oracle.js',
    'test/notepad-worker-parity.js',
    'test/notepad-caret.js',
    'test/dates-regression.js',
    'test/help-bilingual.js',
    'test/pl-unit-grammar.js',
    'test/pl-fold-regression.js',
    'test/timezone-regression.js',
    'test/hint-rules.js',
    'test/synonyms.js',
    'test/natural-input.js', // [EN] zwykłe zdania i podpowiedzi zamiast ślepych zaułków (audyt 2027-01)
    'test/math-steps.js',
    'test/algebra-native.js', // [EN] algebra na natywnym modelu kroków: walidator, plan, opisy, „Pokaż przejście”, karty błędów
    'test/calculus-native.js', // [EN] pochodne i całki na natywnym modelu kroków: walidator, plan, przejścia, zwijany rachunek, karty błędów
    'test/steps-human.js', // [EN] treść kroków jak u korepetytora: NWW, skracanie z dziedziną, sprawdzenia, zdania
    'test/school-factor.js',
    'test/math-calculus.js',
    'test/derivatives-cw6.js',
    'test/math-fns.js',
    'test/function-actions.js', // [EN] f(x) = …, h(t) = …: polecenia pod polem liczą, zapisana funkcja nie psuje jednostek
    'test/graph-eval.js',
    'test/graph-engine.js',
    'test/math-limits.js',
    'test/math-complex.js',
    'test/math-matrix.js',
    'test/math-series.js',
    'test/math-ode.js',
    'test/continuity.js',
    'test/sum-to-product.js',
    'test/limits-zestaw-listopad.js',
    'test/step-details.js',
    'test/latex-to-expr.js',
    'test/scanner-dataset.js',
    'test/scanner-train.js', // [EN] kontrola wycieku do treningu + generator zdjęć (Python tylko, gdy jest venv i dane)
    'test/expr-to-latex.js',
    'test/formula-model.js',
    'test/formula-tree.js',
    'test/formula-anchors.js', // [EN] model przystanków ↔ data-at rysunku (stuknięcie w rysunek nie przeskakuje na tekst)
    'test/text-flow.js',
    'test/handbook-data.js',
    'test/chem.js',
    'test/chem-ox.js',
    'test/chem-redox.js',
    'test/handbook.js',
    'test/step-popovers.js',
    'test/formula-popups.js', // [EN] litery pod „W tym zadaniu:” = litery wzoru w dymku, w całej bazie zadań
    'test/results-unchanged.js',
    'test/step-why.js',
    'test/step-coverage.js',
    'test/solution-model.js',
    'test/solution-legacy.js',
    'test/solution-enrich.js',
    'test/solve-methods.js',
    'test/step-focus.js',
    'test/formula-keys.js',
    'test/result-carry.js', // [EN] pełna wartość pod wynikiem po „=”: tylko przy tej liczbie, w tym polu
    'test/result-screen-guard.js', // [EN] stan ekranika: wynik ustawia tylko showCalcScreen, rysuje tylko potok z animacją
    'test/formula-image.js',
    'test/scanner-crop.js', // [EN] wzór bez krawędzi: wycinek dla modelu co do bajtu jak bez szukania krawędzi
    'test/scanner-rereads.mjs', // [EN] powtórne odczyty wycinka: z dwukropkiem jeden zamiast pięciu
    'test/scanner-view.js',
    'test/scanner-auto.js',
    'test/formula-model-manifest.js',
    'test/placeholder-examples.js',
    'test/settings-migration.js',
    'test/result-roll.js',
    'test/help-examples.js',
    'test/sw-cache-keep.js',
    'test/ort-memory-cap.mjs',
];

const JOBS = Number(process.env.CALC_TEST_JOBS) || Math.max(2, Math.min(8, os.availableParallelism() - 1));
// [EN] Najdłuższy zestaw (math-limits) ~90 s pod obciążeniem; 4 min = na pewno zawieszony.
const SUITE_TIMEOUT_MS = 240_000;

function runSuite(suite) {
    return new Promise((resolve) => {
        const t0 = Date.now();
        const child = spawn(process.execPath, [path.join(root, suite)], { cwd: root });
        let out = '';
        child.stdout.on('data', (d) => { out += d; });
        child.stderr.on('data', (d) => { out += d; });
        const killer = setTimeout(() => child.kill('SIGKILL'), SUITE_TIMEOUT_MS);
        child.on('close', (status, signal) => {
            clearTimeout(killer);
            const code = signal === 'SIGKILL' ? 'TIMEOUT' : status;
            resolve({ suite, code, ms: Date.now() - t0, out });
        });
    });
}

const failures = [];
const queue = [...SUITES];
const t0 = Date.now();
await Promise.all(Array.from({ length: JOBS }, async () => {
    while (queue.length) {
        const r = await runSuite(queue.shift());
        if (r.code === 0) {
            console.log(`✓ ${r.suite} (${(r.ms / 1000).toFixed(1)} s)`);
        } else {
            failures.push(r);
            console.error(`\n✗ ${r.suite} — exit ${r.code} (${(r.ms / 1000).toFixed(1)} s)\n${r.out}\n✗ koniec wyjścia ${r.suite}\n`);
        }
    }
}));

console.log(`\nczas: ${((Date.now() - t0) / 1000).toFixed(1)} s, równolegle: ${JOBS}`);
if (failures.length) {
    console.error('❌ ' + failures.length + '/' + SUITES.length + ' zestawów NIE przeszło:');
    for (const f of failures) console.error('     ' + f.suite + ' (exit ' + f.code + ')');
    process.exit(1);
}
console.log('✅ WSZYSTKIE ZESTAWY: ' + SUITES.length + '/' + SUITES.length + ' PASS');
