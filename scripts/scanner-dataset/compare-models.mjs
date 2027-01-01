// @ts-check
// Zestawia wynik --both z read-set.mjs: FormulaNet-S sam, Texo sam i głosowanie (jak w apce) — CER, wzory bez błędu, kto wygrywa na wzorze,
// oraz podział na długość wzoru (i na rodzaj i ujęcie dla arkusz-01-ramki). Wyjście: tabele markdown.
// Użycie: node scripts/scanner-dataset/compare-models.mjs <zbiór> [<zbiór> …]   (czyta output/scanner-set/<zbiór>/oba.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokens, tokenEdits } from './score.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ark = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/scanner-dataset/arkusz-01.json'), 'utf8')).items;
const catOf = new Map(/** @type {{ id: string, cat: string }[]} */ (ark).map((i) => [i.id, i.cat]));

/** @param {any[]} rows @param {(r: any) => string} key */
function table(rows, key) {
    /** @type {Record<string, any[]>} */ const g = {};
    for (const r of rows) (g[key(r)] ||= []).push(r);
    const cer = (/** @type {any[]} */ rs, /** @type {string} */ f) => { let e = 0, n = 0; for (const r of rs) { const x = tokenEdits(r.latex, r[f]); e += x.dist; n += x.n; } return n ? 100 * e / n : 0; };
    const out = ['| grupa | n | FormulaNet CER | Texo CER | głosowanie CER | bez błędu F / T / gł. | wygrywa FormulaNet | wygrywa Texo | remis |', '|---|---|---|---|---|---|---|---|---|'];
    for (const k of Object.keys(g).sort()) {
        const rs = g[k]; let a = 0, b = 0, t = 0;
        for (const r of rs) { const x = tokenEdits(r.latex, r.ours).dist, y = tokenEdits(r.latex, r.texo).dist; if (x < y) a++; else if (y < x) b++; else t++; }
        const z = (/** @type {string} */ f) => rs.filter((r) => !tokenEdits(r.latex, r[f]).dist).length;
        out.push(`| ${k} | ${rs.length} | ${cer(rs, 'ours').toFixed(1)}% | ${cer(rs, 'texo').toFixed(1)}% | ${cer(rs, 'got').toFixed(1)}% | ${z('ours')} / ${z('texo')} / ${z('got')} | ${a} | ${b} | ${t} |`);
    }
    return out.join('\n');
}

for (const set of process.argv.slice(2)) {
    const res = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/scanner-set', set, 'oba.json'), 'utf8'));
    // FormulaNet sam = odczyt przed głosowaniem; gdy sam nie dał wyniku, a Texo tak (fromSecond), liczymy jako pusty;
    // first = odczyt FormulaNet-S niepewnego układu, który ustąpił układowi z Texo
    // zapętlony odczyt (model nie skończył) apka odrzuca jako błąd, więc liczymy go jak pusty — inaczej jedno zapętlenie (setki „0”) zawyża CER
    const loop = (/** @type {string} */ e) => /zapętlony/.test(e || '');
    const rows = res.rows.map((/** @type {any} */ r) => ({ ...r, ours: r.first ? r.first : r.fromSecond || loop(r.error) ? '' : r.got, texo: loop(r.texoError) ? '' : r.texo }));
    console.log(`\n### ${set} (n=${rows.length})\n`);
    console.log(table(rows, () => 'RAZEM'));
    console.log('\nWedług długości wzoru (tokeny etykiety):\n');
    console.log(table(rows, (r) => { const n = tokens(r.latex).length; return n <= 12 ? '1: do 12' : n <= 25 ? '2: 13–25' : '3: ponad 25'; }));
    if (set.startsWith('arkusz-01')) {
        console.log('\nWedług rodzaju wzoru:\n'); console.log(table(rows, (r) => 'rodzaj ' + catOf.get(r.id.split('-')[0])));
        console.log('\nWedług ujęcia (k1 z góry, k2 kąt, k3 słabe światło):\n'); console.log(table(rows, (r) => 'ujęcie ' + r.id.split('-')[1]));
    }
}
