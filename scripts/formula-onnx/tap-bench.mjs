// Pomiar „stuknij we wzór” (spec 2026-11-30-skaner-stuknij-i-zoom): każda strona w 2x jak w apce, stuknięcie w środek
// wzoru oraz w 25% i 75% jego szerokości → findFormulaAt (js/formula-image.js) → odcięcie etykiety z warstwy tekstu
// (jak skaner) → wycinek → odczyt kodem apki (app-read.mjs). Wynik dla score.js: { "<id>": {...}, "<id>@l", "<id>@r" }.
// Użycie: npm run dev; node scripts/formula-onnx/tap-bench.mjs <pdf> <folder-roboczy> <wynik.json>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname), repo = path.resolve(here, '../..');
const { findFormulaAt, cutLabel } = require(path.join(repo, 'js/formula-image.js'));
const [pdf, work, out] = process.argv.slice(2);
if (!out) { console.error('Użycie: tap-bench.mjs <pdf> <folder> <wynik.json>'); process.exit(2); }
const py = path.join(process.env.HOME, '.venvs/paddle-onnx/bin/python');
fs.mkdirSync(path.join(work, 'crops'), { recursive: true });
execFileSync(py, ['-I', path.join(here, 'pages.py'), 'render', pdf, work], { stdio: 'inherit' });
const meta = JSON.parse(fs.readFileSync(path.join(work, 'pages.json'), 'utf8'));
const rects = {}, miss = [];
for (const pg of meta) {
    const img = { data: new Uint8ClampedArray(fs.readFileSync(path.join(work, `p${pg.page}.rgba`))), width: pg.w, height: pg.h };
    // przezroczyste tło strony (RGBA z pymupdf) = białe, jak canvas apki z background '#fff'
    for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] === 0) img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    for (const [id, [x0, y0, x1, y1]] of Object.entries(pg.boxes)) {
        const cy = (y0 + y1) / 2;
        for (const [suf, fx] of [['', 0.5], ['@l', 0.25], ['@r', 0.75]]) {
            let r = findFormulaAt(img, x0 + fx * (x1 - x0), cy);
            if (!r) { miss.push(id + suf); continue; }
            r = cutLabel(r, pg.words);
            rects[id + suf] = { page: pg.page, ...r, truth: [x0, y0, x1, y1] };
        }
    }
}
fs.writeFileSync(path.join(work, 'rects.json'), JSON.stringify(rects));
// sprawdzenie zgrubne: ramka zawiera środek wzorca (crop.py). Ramki słów z PDF-u są wyższe niż tusz, więc dokładne
// porównanie granic myli; o jakości rozstrzyga odczyt (score.js) i zgodność @l/@r ze środkiem (podsumowanie niżej).
let cover = 0; const bad = [];
for (const [k, r] of Object.entries(rects)) {
    const [x0, y0, x1, y1] = r.truth, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) cover++; else bad.push(k);
}
console.log(`prostokąty: ${cover}/${Object.keys(rects).length + miss.length} dobre; złe: ${bad.join(' ')}; brak: ${miss.join(' ')}`);
// domyślnie wycinki z obrazu 2x jak apka; HIRES=1 (+ ZMAX=3..6): render obszaru z PDF-u — porównanie 2026-11-30: 2x 69/69, 3x 67, 4–6x 66
execFileSync(py, ['-I', path.join(here, 'pages.py'), 'crop', work, path.join(work, 'rects.json'), path.join(work, 'crops'), ...(process.env.HIRES === '1' ? [pdf] : [])], { stdio: 'inherit' });
execFileSync('node', [path.join(here, 'app-read.mjs'), path.join(work, 'crops'), out], { stdio: 'inherit' });
const res = JSON.parse(fs.readFileSync(out, 'utf8')), { latexToExpr } = require(path.join(repo, 'js/latex-to-expr.js'));
const ids = Object.keys(res).filter((k) => !k.includes('@')), diff = [];
for (const k of ids) for (const s of ['@l', '@r']) if (!res[k + s] || latexToExpr(res[k].onnx).expr !== latexToExpr(res[k + s].onnx).expr) diff.push(k + s);
console.log(`@l/@r = środek: ${ids.length * 2 - diff.length}/${ids.length * 2}${diff.length ? ' · inne: ' + diff.join(' ') : ''}`);
console.log('dalej: node scripts/formula-onnx/score.js <repo> ' + out + ' test/limits-zestaw-listopad.json -v');
