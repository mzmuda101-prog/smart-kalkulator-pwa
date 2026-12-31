// @ts-check
// B3c (douczanie skanera): kontrola wycieku do treningu (Node) i generator zdjęć + plan zbioru (Python; pomijane bez venv i danych MathWriting).
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

let fails = 0, passes = 0;
const ok = (/** @type {string} */ name, /** @type {boolean} */ cond, /** @type {any} */ info = '') => { if (cond) passes++; else { fails++; console.log('  ✗ ' + name + ' → ' + JSON.stringify(info)); } };

import(path.join(__dirname, '../scripts/scanner-train/block.mjs')).then(async ({ buildBlock, check, toIds, trainTokens }) => {
    const b = buildBlock();
    ok('lista zabronionych zawiera arkusz-01 i zgłoszenia (pliki w gicie)', (b.sources['arkusz-01.json'] || 0) > 200 && (b.sources['zgloszenia-01.json'] || 0) > 0, b.sources);
    ok('wzór z arkusza odpada, też w innym zapisie (ta sama matematyka)', !check(b, '36:(4+2)\\cdot 3-5^{2}+14').ok && !check(b, '36 \\div ( 4 + 2 ) \\times 3 - 5 ^ 2 + 14').ok);
    ok('nowy wzór przechodzi', check(b, '7+81:9\\cdot 2').ok);
    ok('wzór spoza zakresu apki odpada', !check(b, '\\alpha+\\beta').ok);
    ok('tokeny: \\to i \\infty mają numery (\\rarr, \\infin), nieznany token = null', !!toIds('\\lim _ { x \\to \\infty } x') && toIds('1 \\ldots 2') === null);
    ok('cel treningu: × i ÷ z obrazu zostają (\\times, \\div), nie sklejają się z · i :', trainTokens('6\\times 7\\div 2\\cdot 3:1').join(' ') === '6 \\times 7 \\div 2 \\cdot 3 : 1', trainTokens('6\\times 7\\div 2\\cdot 3:1'));
    ok('cel treningu: tg i ctg jako \\operatorname (tak pisze baza), bo z samych liter tłumacz robi iloczyn', trainTokens('ctg3x').join('') === 'ctg3x' && trainTokens('\\operatorname{ctg}3x').join(' ') === '\\operatorname { c t g } 3 x' && !!toIds(trainTokens('\\arctg x').join(' ')));
    ok('miara nadal utożsamia × z · i ÷ z „:” (kontrola wycieku też)', !check(b, '36 \\div ( 4 + 2 ) \\times 3 - 5 ^ 2 + 14').ok);
    const { soloWorker } = await import(path.join(__dirname, '../scripts/scanner-bench/texo-route.mjs'));
    const solo = soloWorker(fs.readFileSync(path.join(__dirname, '../js/formula-ocr-worker.js'), 'utf8')); // rzuca, gdy worker się zmienił
    ok('tryb „samo Texo”: każdy odczyt robi Texo, głosowania nie ma', solo.includes('readSecond(cand, pad, sharp)') && !solo.includes('if (m.second &&'));
    const { matches } = await import(path.join(__dirname, '../scripts/scanner-bench/doc.mjs'));
    for (const [w, g] of [['a_1=2·3', 'a_1=2*3'], ['Σ(k=1..5) 2·3', 'Σ(k=1..5) 2*3'], ['C(5; 2)=5·4/2', 'C(5; 2)=5*4/2'], ['2·x', '2x']]) ok('wzorzec dokumentu, ten sam zapis: ' + w, matches([w], g));
    for (const [w, g] of [['a_1=7·2', 'a_1=72'], ['cos^2 2x', 'cos^22 x'], ['lim x→2 3x', 'lim x→23 x']]) ok('wzorzec dokumentu, inny zapis: ' + w, !matches([w], g));
    const { pickThreshold, auc, signTest } = await import(path.join(__dirname, '../scripts/scanner-bench/pewnosc.mjs'));
    const low = (/** @type {number[]} */ p) => Math.min(...p), rd = (/** @type {boolean} */ good, /** @type {number} */ p, unsure = false) => ({ good, unsure, probs: [1, p] });
    const reads = [rd(true, 0.9), rd(true, 0.5), rd(false, 0.4), rd(false, 0.6), rd(false, 0.95, true)];
    ok('próg: najniższy, przy którym cicho złe mieszczą się w celu; już niepewne się nie liczą', pickThreshold([{ name: 'a', n: 5, reads }], low, 0.2) === 0.5 && pickThreshold([{ name: 'a', n: 5, reads }], low, 0.4) === 0);
    ok('AUC: 3 z 4 par dobrze ustawione', auc(reads, low) === 0.75, auc(reads, low));
    ok('test znaków: 1 do 5 = 14/64, remis = 1', signTest(1, 5) === 0.21875 && signTest(3, 3) === 1 && signTest(0, 0) === 1);
    const bench = path.join(__dirname, 'fixtures-local/scanner-bench/manifest.json');
    if (fs.existsSync(bench)) ok('zbiory poza gitem (jeśli są) trafiają na listę', (b.sources['bench:scanner'] || 0) > 100 && (b.sources['obce-01'] || 0) === 400, b.sources);
    if (fs.existsSync(path.join(os.homedir(), 'datasets/hme100k/obce-02/img/manifest.json'))) ok('obce-02 (poza repo) też jest na liście zabronionych', b.sources['obce-02'] === 1000, b.sources);

    const py = path.join(os.homedir(), '.venvs/texo-distill/bin/python');
    if (!fs.existsSync(py) || ['mathwriting/packs/symbols-000.npz', 'latex-ocr/full_validation.parquet'].some((f) => !fs.existsSync(path.join(os.homedir(), 'datasets', f)))) {
        console.log('  (generator zdjęć: pominięty, brak venv ~/.venvs/texo-distill albo danych w ~/datasets)');
    } else {
        const r = spawnSync(py, ['-I', path.join(__dirname, '../scripts/scanner-train/test_train.py')], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 240000 });
        ok('generator zdjęć, układ linijek, plan bez wycieku (test_train.py)', r.status === 0, (r.stdout + r.stderr).slice(-1500));
    }
    console.log(fails ? `❌ scanner-train: ${fails} błędów, ${passes} ok` : `✅ scanner-train: ${passes} ok`);
    process.exit(fails ? 1 : 0);
}).catch((err) => { console.error(err); process.exit(1); });
