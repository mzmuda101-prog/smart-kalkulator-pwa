// @ts-check
// Ile razy worker skanera pyta model o jeden wycinek: prawdziwy js/formula-ocr-worker.js, a zamiast sieci lista gotowych odczytów.
// Uruchom: node test/scanner-rereads.mjs
import fs from 'node:fs';

let fail = 0;
const ok = (/** @type {string} */ n, /** @type {boolean} */ c, /** @type {any} */ got) => { if (!c) { fail++; console.log('  ✗', n, JSON.stringify(got) ?? ''); } };
const g = /** @type {any} */ (globalThis);
g.self = g;
/** @type {any} */ let answer = null;
g.postMessage = (/** @type {any} */ m) => answer(m);
g.fetch = async (/** @type {any} */ u) => new Response(new Uint8Array(fs.readFileSync(new URL(String(u)))));

const ort = await import('../vendor/onnxruntime-web/ort.wasm.min.mjs');
const vocab = JSON.parse(fs.readFileSync(new URL('../models/formulanet-s/vocab.json', import.meta.url), 'utf8'));
/** @type {string[]} */ let reads = []; // co „model” odpowie po kolei; ostatni odczyt powtarza się bez końca
let asked = 0;
/** @type {any} */ (ort.InferenceSession).create = async () => ({
    outputNames: ['ids'],
    run: async () => ({ ids: { data: [...[...reads[Math.min(asked++, reads.length - 1)].replace(/ /g, 'Ġ')].map((c) => vocab.indexOf(c)), 2] } }),
});
await import('../js/formula-ocr-worker.js');
const call = (/** @type {any} */ data) => new Promise((resolve) => { answer = resolve; g.onmessage({ data }); });
ok('start', (await call({ type: 'init', parts: [], singleThread: true })).type === 'ready');

// wycinek: trzy „znaki” w jednej linii (co na nich widać, mówi lista odczytów); label = z małym kawałkiem po lewej jak numer zadania
const crop = (label = false) => {
    const w = 400, h = 90, data = new Uint8ClampedArray(w * h * 4).fill(255);
    const box = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ bw, /** @type {number} */ bh) => { for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) data.fill(0, (j * w + i) * 4, (j * w + i) * 4 + 3); };
    for (const x of label ? [120, 160, 200, 240] : [180, 230, 280]) { box(x, 25, 5, 40); box(x, 25, 25, 5); box(x, 60, 25, 5); }
    if (label) { box(20, 25, 5, 40); box(20, 25, 20, 5); }
    return { data, width: w, height: h };
};
const read = async (/** @type {string[]} */ list, label = false) => { reads = list; asked = 0; const { result } = await call({ type: 'read', id: 1, img: crop(label) }); return { ...result, asked }; };

for (const [name, list, times, expr, label] of /** @type {[string, string[], number, string, boolean?][]} */ ([
    ['pewny odczyt', ['5 + 3'], 1, '5+3'],
    ['dwukropek', ['1 2 : 4 + 7'], 1, '12/4+7'],
    ['dwukropek i zgubiony znak', ['1 2 : 4 + 7 \\ 2', '1 2 : 4 + 7'], 1, '12/4+7?2'],
    ['dwukropek w działaniu od nawiasu, z kawałkiem po lewej', ['( 3 + 1 5 ) : 4 + 7'], 1, '(3+15)/4+7', true],
    ['niepewny bez dwukropka czyta dalej', ['7 \\ 2', '7 \\ 2', '7 + 2'], 3, '7+2'],
    ['błąd, potem dwukropek', ['+ )', '1 2 : 4 + 7'], 2, '12/4+7'],
])) {
    const r = await read(list, label);
    ok(name, r.asked === times && r.expr === expr && !!r.uncertain === (name !== 'pewny odczyt'), r);
}

if (fail) { console.log('❌ scanner-rereads:', fail, 'błędów'); process.exit(1); }
console.log('✅ scanner-rereads: OK');
process.exit(0);
