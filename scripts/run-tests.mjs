#!/usr/bin/env node
/* [EN] Runner testów Node — leci WSZYSTKIE pliki i sumuje błędy.
   Powód: wcześniej `test:all` był łańcuchem `&&`, więc pierwszy fail (np. dryf baseline)
   ucinał resztę — w tym strażnika wersji, który jest ostatni. Efekt: SW_FINGERPRINT
   rozjechał się z APP_VERSION o dwa bumpy i nikt tego nie zobaczył.

   Kolejność: strażniki wydania NAJPIERW (tanie, łapią pomyłkę release'u),
   potem silnik, potem regresje obszarowe. */
import { spawnSync } from 'node:child_process';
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
    'test/notepad-oracle.js',
    'test/notepad-caret.js',
    'test/dates-regression.js',
    'test/help-bilingual.js',
    'test/pl-unit-grammar.js',
    'test/pl-fold-regression.js',
    'test/timezone-regression.js',
    'test/hint-rules.js',
    'test/synonyms.js',
    'test/math-steps.js',
    'test/school-factor.js',
    'test/math-calculus.js',
    'test/derivatives-cw6.js',
    'test/math-fns.js',
    'test/graph-eval.js',
    'test/graph-engine.js',
    'test/math-limits.js',
    'test/continuity.js',
    'test/sum-to-product.js',
    'test/limits-zestaw-listopad.js',
    'test/step-details.js',
    'test/latex-to-expr.js',
    'test/scanner-dataset.js',
    'test/expr-to-latex.js',
    'test/formula-model.js',
    'test/formula-anchors.js', // [EN] model przystanków ↔ data-at rysunku (stuknięcie w rysunek nie przeskakuje na tekst)
    'test/text-flow.js',
    'test/handbook-data.js',
    'test/chem.js',
    'test/chem-ox.js',
    'test/handbook.js',
    'test/step-popovers.js',
    'test/results-unchanged.js',
    'test/step-why.js',
    'test/step-coverage.js',
    'test/solution-model.js',
    'test/solution-legacy.js',
    'test/solution-enrich.js',
    'test/solve-methods.js',
    'test/step-focus.js',
    'test/formula-keys.js',
    'test/formula-image.js',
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

const failures = [];
for (const suite of SUITES) {
    const res = spawnSync(process.execPath, [path.join(root, suite)], {
        cwd: root,
        stdio: 'inherit',
    });
    const code = res.status == null ? 1 : res.status;
    if (code !== 0) failures.push({ suite, code });
}

console.log('');
if (failures.length) {
    console.error('❌ ' + failures.length + '/' + SUITES.length + ' zestawów NIE przeszło:');
    for (const f of failures) console.error('     ' + f.suite + ' (exit ' + f.code + ')');
    process.exit(1);
}
console.log('✅ WSZYSTKIE ZESTAWY: ' + SUITES.length + '/' + SUITES.length + ' PASS');
