// @ts-check
// Przygotowanie obrazu dla modelu DOKŁADNIE kodem apki (js/formula-image.js + WASM): białe tło, czyszczenie kratki (inkOnWhite + cleanPaper), prostowanie,
// obcięcie brzegów, wybór linii, toTensor 384×384 — jak środkowa linia w js/formula-ocr-worker.js (pierwsze podejście, bez ponownych prób).
// Usługa na potokach, żeby Python (generator i ocena) nie liczył tego drugi raz po swojemu:
//   wejście (stdin):  powtarzane [u32 szerokość][u32 wysokość][szer*wys*4 bajtów RGBA]
//   wyjście (stdout): powtarzane [u32 n][n bajtów: zlib(384*384 uint8)], uint8 = odwrotność normalizacji toTensor ((x*std+mean)*255)
// Użycie: node scripts/scanner-train/prep.mjs   (koniec wejścia = koniec pracy)
import zlib from 'node:zlib';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** @type {any} */ const F = require(path.join(ROOT, 'js/formula-image.js'));
const SIZE = 384, MEAN = 0.7931, STD = 0.1738;

/** @param {{ data: Uint8ClampedArray, width: number, height: number }} img @returns {Uint8Array} */
export function prepare(img) {
    const cleaned = F.cleanPaper(F.inkOnWhite(F.whitenBackground(img)));
    const flat = F.deskew(cleaned);
    const cands = F.lineCandidates(F.trimEdgeBlobs(flat.img), 0.5).slice(0, 3);
    const cand = cands[0] || flat.img;
    const blur = F.inkBlur(flat.angle ? cleaned : cand);
    const sharp = blur < F.WEAK_HARD ? F.SHARPEN : {};
    const x = F.toTensor(cand, { size: SIZE, mean: MEAN, std: STD, pad: 0, ...sharp });
    const out = new Uint8Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = Math.max(0, Math.min(255, Math.round((x[i] * STD + MEAN) * 255)));
    return out;
}

async function main() {
    let buf = Buffer.alloc(0);
    /** @type {Buffer[]} */ const queue = [];
    let wake = () => {};
    let ended = false;
    process.stdin.on('data', (d) => { queue.push(d); wake(); });
    process.stdin.on('end', () => { ended = true; wake(); });
    const need = async (/** @type {number} */ n) => {
        while (buf.length < n) {
            if (queue.length) buf = Buffer.concat([buf, ...queue.splice(0)]);
            else if (ended) return false;
            else await new Promise((r) => { wake = () => r(undefined); });
        }
        return true;
    };
    for (;;) {
        if (!(await need(8))) break;
        const w = buf.readUInt32LE(0), h = buf.readUInt32LE(4), len = w * h * 4;
        if (!(await need(8 + len))) throw new Error('ucięte wejście');
        const rgba = new Uint8ClampedArray(buf.subarray(8, 8 + len));
        buf = buf.subarray(8 + len);
        const z = zlib.deflateSync(prepare({ data: rgba, width: w, height: h }));
        const head = Buffer.alloc(4); head.writeUInt32LE(z.length);
        if (!process.stdout.write(Buffer.concat([head, z]))) await new Promise((r) => process.stdout.once('drain', r));
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
