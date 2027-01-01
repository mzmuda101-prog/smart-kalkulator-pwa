// @ts-check
// Tylko w przeglądarce benchu (apka i repo bez zmian):
//   --texo=KATALOG   wagi Texo z katalogu paczki (pack-texo.py: manifest.json, kawałki .gz, vocab.json) zamiast models/texo-int8
//   --solo           czyta samo Texo: cały tor workera (wybielanie, linie, ponowne próby, etykiety, „sprawdź”) bez zmian, ale każdy odczyt robi Texo, bez głosowania
// W trybie --solo wynik niesie `probs`: prawdopodobieństwo wybranego tokenu w każdym kroku końcowego odczytu (też token końca), do progu niepewności.
// Każda podmiana workera musi trafić dokładnie raz (jak w ablate.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { replaceOnce } from './ablate.mjs';

const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../js/formula-ocr-worker.js');

/** Worker, w którym jedynym modelem jest Texo. @param {string} src */
export function soloWorker(src) {
    const swaps = /** @type {[string, string][]} */ ([
        ['async function readSecond(/** @type {any} */ img) {', 'async function readSecond(/** @type {any} */ img, pad = 0, sharp = {}) {'],
        ['g.MATM0_FIMG.toTensor(img, { size: 384, mean: M.mean, std: M.std })', 'g.MATM0_FIMG.toTensor(img, { size: 384, mean: M.mean, std: M.std, pad, ...sharp })'],
        ['const ids = [];\n    let tok = M.bosId', 'const ids = [], probs = /** @type {number[]} */ ([]);\n    let tok = M.bosId'],
        ['        for (let l = 0; l < layers; l++) for (const kv of [\'key\', \'value\']) {\n            past[`past_key_values.${l}.decoder',
            '        let z = 0; for (let k = 0; k < V; k++) z += Math.exp(lg[k] - lg[best]);\n        probs.push(+(1 / z).toFixed(5));\n        for (let l = 0; l < layers; l++) for (const kv of [\'key\', \'value\']) {\n            past[`past_key_values.${l}.decoder'],
        ['return { latex, ...parsed, ms: Math.round(performance.now() - t0) };', 'return { latex, ...parsed, probs };'],
        ['const readOne = async (/** @type {any} */ cand, /** @type {number} */ pad) => {',
            'const readOne = async (/** @type {any} */ cand, /** @type {number} */ pad) => {\n                if (second) { const r = await readSecond(cand, pad, sharp); return { ...r, ...(pad ? { retry: pad } : {}) }; }'],
        ['if (m.second && (result.error || !result.uncertain || shaky)) {', 'if (false) {'],
    ]);
    for (const [a, b] of swaps) src = replaceOnce(src, a, b);
    return src;
}

/** @param {import('playwright').BrowserContext} ctx @param {{ dir?: string, solo?: boolean, single?: boolean }} opt single: jeden wątek WASM, jak na iPhonie */
export async function routeTexo(ctx, { dir = '', solo = false, single = false }) {
    if (dir) {
        if (!fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error('--texo: brak manifest.json w ' + dir);
        await ctx.route('**/models/texo-int8/**', async (r) => {
            const f = path.join(dir, path.basename(new URL(r.request().url()).pathname));
            await r.fulfill({ response: await r.fetch(), body: fs.readFileSync(f) });
        });
    }
    if (solo || single) {
        let src = fs.readFileSync(WORKER, 'utf8');
        if (solo) src = soloWorker(src);
        if (single) src = replaceOnce(src, 'const useSingle = !!singleThread || iosUa;', 'const useSingle = true;');
        await ctx.route('**/js/formula-ocr-worker.js*', async (r) => r.fulfill({ response: await r.fetch(), body: src }));
    }
    if (dir || solo || single) console.log(`Texo: ${dir ? 'wagi z ' + dir : 'wagi z apki'}${solo ? ', samo (bez FormulaNet i głosowania)' : ', głosowanie jak w apce'}${single ? ', jeden wątek' : ''}`);
}

/** Opcje z wiersza poleceń, wspólne dla run.mjs, doc.mjs i read-set.mjs. */
export function texoArgs() {
    const dir = (process.argv.find((a) => a.startsWith('--texo=')) || '').slice(7), solo = process.argv.includes('--solo');
    return { dir, solo, single: process.argv.includes('--jeden-watek') };
}
