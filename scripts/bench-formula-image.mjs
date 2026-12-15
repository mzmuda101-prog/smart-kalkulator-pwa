// @ts-check
// Benchmark wydajności silnika obrazu Rust/WASM (js/formula-image.js).
// Uruchom: node scripts/bench-formula-image.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const F = require(path.join(root, 'js', 'formula-image.js'));

/** Generuje realistyczne „zdjęcie zeszytu w kratkę z cieniem i przechylonymi wzorami”. */
function makeNotebookPhoto(w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            // gradient cienia + ciepłe światło
            const shade = 145 + (x / w) * 65 + (y / h) * 20;
            let r = shade + 6, g = shade + 2, b = shade - 8;
            // niebieska kratka co 28 px
            if (x % 28 === 0 || y % 28 === 0) { r = 168; g = 198; b = 235; }
            data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
        }
    }
    // 4 wzory (kreski + ułamki + kropki)
    const drawRect = (x0, y0, rw, rh, v) => {
        for (let y = Math.max(0, y0); y < Math.min(h, y0 + rh); y++) {
            for (let x = Math.max(0, x0); x < Math.min(w, x0 + rw); x++) {
                const i = (y * w + x) * 4;
                data[i] = data[i + 1] = data[i + 2] = v;
            }
        }
    };
    const rowH = Math.floor(h / 5);
    for (let k = 0; k < 4; k++) {
        const y0 = Math.floor((k + 0.5) * rowH);
        drawRect(Math.floor(w * 0.12), y0, Math.floor(w * 0.35), 10, 18);
        drawRect(Math.floor(w * 0.10), y0 + 16, Math.floor(w * 0.40), 3, 15);
        drawRect(Math.floor(w * 0.14), y0 + 24, Math.floor(w * 0.32), 10, 22);
        drawRect(Math.floor(w * 0.60), y0 + 6, Math.floor(w * 0.28), 18, 20);
    }
    // blade kropki szumu
    for (let y = 14; y < h; y += 37) {
        for (let x = 14; x < w; x += 37) drawRect(x, y, 2, 2, 195);
    }
    return { data, width: w, height: h };
}

/** Generuje przechylony o 6° wycinek wzoru (typowy rozmiar trafiający do workera OCR). */
function makeTiltedCrop(w, h) {
    const src = makeNotebookPhoto(w, h);
    const rad = 6 * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
    const out = new Uint8ClampedArray(w * h * 4).fill(255);
    const cx = w / 2, cy = h / 2;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const u = x - cx, v = y - cy;
            const sx = Math.round(u * ca + v * sa + cx);
            const sy = Math.round(-u * sa + v * ca + cy);
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
                const si = (sy * w + sx) * 4, di = (y * w + x) * 4;
                out[di] = src.data[si]; out[di + 1] = src.data[si + 1]; out[di + 2] = src.data[si + 2];
            }
        }
    }
    return { data: out, width: w, height: h };
}

function bench(name, fn, runs = 15, warmup = 3) {
    for (let i = 0; i < warmup; i++) fn();
    const times = [];
    for (let i = 0; i < runs; i++) {
        const t0 = performance.now();
        fn();
        times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    const min = times[0];
    console.log(`${name.padEnd(42)} median: ${median.toFixed(2).padStart(7)} ms   min: ${min.toFixed(2).padStart(7)} ms`);
    return median;
}

async function main() {
    await F.initWasm();
    console.log('\n=== Benchmark formula-image (RUST/WASM) ===\n');

    const photo = makeNotebookPhoto(1200, 900);
    const crop = makeTiltedCrop(800, 260);
    const cleanCrop = F.cleanPaper(F.whitenBackground(crop));

    bench('whitenBackground (1200x900 photo)', () => F.whitenBackground(photo), 12);
    bench('cleanPaper (1200x900 photo)', () => F.cleanPaper(photo), 12);
    bench('findAllFormulas (1200x900 photo)', () => F.findAllFormulas(photo), 12);
    bench('findFormulaAt (1200x900 photo)', () => F.findFormulaAt(photo, 300, 300), 12);
    bench('blurScore (1200x900 photo)', () => F.blurScore(photo), 15);
    bench('deskew (800x260 tilted)', () => F.deskew(cleanCrop), 15);
    bench('trimEdgeBlobs + lineCandidates (800x260)', () => F.lineCandidates(F.trimEdgeBlobs(cleanCrop)), 15);
    bench('inkBlur (800x260 crop)', () => F.inkBlur(cleanCrop), 15);
    bench('toTensor (800x260 -> 384x384)', () => F.toTensor(cleanCrop, { size: 384 }), 15);
    bench('toTensor + sharpen (800x260 -> 384x384)', () => F.toTensor(cleanCrop, { size: 384, sharpen: 0.6, sigma: 1.5 }), 15);

    console.log('');
    bench('FULL PIPELINE: tap 3-step (1200x900)', () => {
        const c = F.cleanPaper(F.whitenBackground(photo));
        return F.findFormulaAt(c, 300, 300);
    }, 10);
    bench('FULL PIPELINE: detectFormulaAt (fused)', () => F.detectFormulaAt(photo, 300, 300), 10);
    bench('FULL PIPELINE: all 3-step (1200x900)', () => {
        const c = F.cleanPaper(F.whitenBackground(photo));
        return F.findAllFormulas(c);
    }, 10);
    bench('FULL PIPELINE: detectAllFormulas (fused)', () => F.detectAllFormulas(photo), 10);
    bench('FULL PIPELINE: OCR preprocess 800x260', () => {
        const cleaned = F.cleanPaper(F.whitenBackground(crop));
        const flat = F.deskew(cleaned);
        const cands = F.lineCandidates(F.trimEdgeBlobs(flat.img));
        F.inkBlur(flat.angle ? cleaned : cands[0]);
        return F.toTensor(cands[0], { size: 384, sharpen: 0.6, sigma: 1.5 });
    }, 10);
}

main();
