// @ts-check
// Zdjęcia przepisanego arkusza → zbiór testowy dla `bench:scanner-doc` (zdjęcia jako strony).
// 1. zdjęcia po nazwie (iPhone numeruje IMG_xxxx po kolei), po `photosPerPage` na stronę arkusza; HEIC → JPG, dłuższy bok 1920 px
//    (jak klatka apki) → test/fixtures-local/<name>/zdjecia/pNN-sSS-kK.jpg (NN = zdjęcie, SS = strona arkusza, K = ujęcie),
// 2. podpowiedzi apki na każdym zdjęciu (doc.mjs --overlay) → linijki od góry przypisane po kolei do wzorów strony,
// 3. wzorzec test/fixtures-local/scanner-doc/<name>.tsv; zdjęcie z inną liczbą linijek niż wzorów → wiersze „#?” do ręcznej
//    poprawki z nakładki output/scanner-doc/<name>/pNN.jpg (kolumna ramki: „hN” = podpowiedź nr N).
// Użycie: node scripts/scanner-dataset/import.mjs <folder-zdjęć> [--name=arkusz-01] [--per-page=3] [--boxes=ręczne-ramki.json] [--last=IMG_1620]
//   potem: npm run bench:scanner-doc -- --name=arkusz-01 --save=v1.08.98
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '../..');
const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const src = process.argv.slice(2).find((a) => !a.startsWith('--'));
const NAME = arg('name', 'arkusz-01');
const pad = (/** @type {number} */ x) => String(x).padStart(2, '0');

/** @typedef {{ id: string, page: number, pos: number, cat: string, latex: string, expr: string }} Item */
/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

/**
 * Linijki ze zdjęcia (podpowiedzi apki) → wzory strony: od góry po kolei. Śmieci odpadają: ramka przy brzegu zdjęcia
 * (biurko, krawędź zeszytu), bardzo wysoka albo drobinka kratki. Inna liczba niż wzorów = null: ręczna poprawka, nie
 * zgadywanie i nie wyrzucanie zdjęcia (test bez trudnych zdjęć kłamałby). @param {number[][]} boxes [x, y, w, h] w ułamkach
 * @param {number} count @returns {{ hint: number, at: number[] }[] | null}
 */
export function assignLines(boxes, count) {
    const keep = boxes.map((b, hint) => ({ b, hint })).filter(({ b: [x, y, w, h] }) =>
        x > 0.003 && y > 0.003 && x + w < 0.997 && y + h < 0.997 && h < 0.25 && w * h >= 0.0004);
    if (keep.length !== count) return null;
    return keep.map(({ b, hint }) => ({ hint, at: [b[0] + b[2] / 2, b[1] + b[3] / 2] })).sort((a, b) => a.at[1] - b.at[1]);
}

/**
 * Ręczne ramki zdjęcia (z pliku --boxes): jedna ramka [x, y, w, h] na wzór, w kolejności wzorów strony. Nagłówek „STRONA N”
 * i linijki „— pomyłka” po prostu nie dostają ramki, więc odpadają. Zła liczba = null (zdjęcie zostaje do poprawki).
 * @param {number[][] | undefined} boxes @param {number} count @returns {{ box: number[], at: number[] }[] | null}
 */
export function manualBoxes(boxes, count) {
    if (!boxes || boxes.length !== count) return null;
    return boxes.map((b) => ({ box: b, at: [b[0] + b[2] / 2, b[1] + b[3] / 2] }));
}

function main() {
    if (!src || !fs.existsSync(src)) { console.error('Użycie: import.mjs <folder-zdjęć> [--name=arkusz-01] [--per-page=3]'); process.exit(2); }
    const gt = JSON.parse(fs.readFileSync(path.join(DIR, NAME + '.json'), 'utf8'));
    const perPage = Number(arg('per-page', String(gt.photosPerPage || 3)));
    /** @type {Item[]} */ const items = gt.items;
    // shortcut: kolejność po nazwie pliku (IMG_xxxx rośnie z każdym zdjęciem); po przejściu 9999 → 0001 trzeba by sortować po EXIF
    const last = arg('last'); // --last=IMG_1620: pomija późniejsze pliki w tym samym folderze (np. strona znaków)
    const files = fs.readdirSync(src).filter((f) => /\.(heic|jpe?g|png)$/i.test(f) && (!last || f.toUpperCase() <= last.toUpperCase() + '.ZZZ')).sort();
    if (!files.length || files.length % perPage) {
        console.error(`Zdjęć ${files.length} — to nie wielokrotność ${perPage} (ujęć na stronę). Brakuje któregoś albo jest nadmiarowe:\n  ` + files.join('\n  '));
        process.exit(1);
    }
    const nPages = files.length / perPage;
    if (nPages > gt.pages) { console.error(`${nPages} stron ze zdjęć, a arkusz ma ${gt.pages}`); process.exit(1); }

    const outDir = path.join(ROOT, 'test/fixtures-local', NAME, 'zdjecia');
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of fs.readdirSync(outDir)) if (/\.jpe?g$/i.test(f)) fs.unlinkSync(path.join(outDir, f)); // stare zdjęcia z poprzedniego importu
    const photos = files.map((f, i) => {
        const page = Math.floor(i / perPage) + 1, take = (i % perPage) + 1;
        const dest = path.join(outDir, `p${pad(i + 1)}-s${pad(page)}-k${take}.jpg`);
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', '-Z', '1920', path.join(src, f), '--out', dest], { stdio: 'ignore' });
        return { n: i + 1, page, take, file: f };
    });
    console.log(`${photos.length} zdjęć → ${path.relative(ROOT, outDir)} (${nPages} stron po ${perPage} ujęcia)`);

    const tsv = path.join(ROOT, 'test/fixtures-local/scanner-doc', NAME + '.tsv');
    fs.mkdirSync(path.dirname(tsv), { recursive: true });
    const head = `# zdjecia: ${path.relative(ROOT, outDir)}\n# arkusz: scripts/scanner-dataset/${NAME}.json — kolumny: zdjęcie, x, y, ramka, expr, calc, want, wzór i ujęcie\n`;
    fs.writeFileSync(tsv, head);
    execFileSync(process.execPath, [path.join(ROOT, 'scripts/scanner-bench/doc.mjs'), '--name=' + NAME, '--overlay=1-' + photos.length], { cwd: ROOT, stdio: 'inherit' });

    // --boxes=<plik.json>: { "<nr zdjęcia>": [[x,y,w,h], …] } — ręczne ramki wzorów (ułamki zdjęcia), pierwszeństwo przed podpowiedziami
    /** @type {Record<string, number[][]>} */ const manual = arg('boxes') ? JSON.parse(fs.readFileSync(arg('boxes'), 'utf8')) : {};
    const lines = [head.trimEnd()], fix = [];
    for (const ph of photos) {
        const want = items.filter((it) => it.page === ph.page).sort((a, b) => a.pos - b.pos);
        const boxes = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/scanner-doc', NAME, `p${pad(ph.n)}.json`), 'utf8'));
        const man = manualBoxes(manual[ph.n], want.length);
        const got = man ? null : assignLines(boxes, want.length);
        if (manual[ph.n] && !man) fix.push(`  zdjęcie ${ph.n}: ręcznych ramek ${manual[ph.n].length} zamiast ${want.length}`);
        if (!got && !man) fix.push(`  zdjęcie ${ph.n} (${ph.file}, strona ${ph.page}): ${boxes.length} linijek zamiast ${want.length} — output/scanner-doc/${NAME}/p${pad(ph.n)}.jpg`);
        want.forEach((it, k) => {
            const g = man ? man[k] : got && got[k];
            const frame = !g ? '?' : man ? man[k].box.map((v) => v.toFixed(4)).join(',') : 'h' + got[k].hint;
            lines.push(`${g ? '' : '#? '}${ph.n}\t${g ? g.at.map((v) => v.toFixed(4)).join('\t') : '?\t?'}\t${frame}\t${it.expr}\t-\t\t${it.id} k${ph.take}`);
        });
    }
    fs.writeFileSync(tsv, lines.join('\n') + '\n');
    console.log(`\nWzorzec: ${path.relative(ROOT, tsv)} — ${photos.length - fix.length}/${photos.length} zdjęć przypisanych (ręczne ramki: ${Object.keys(manual).length}).`);
    if (fix.length) console.log('Do ręcznej poprawki (wiersze „#?”: wpisz x, y i hN z nakładki, usuń „#? ”):\n' + fix.join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
