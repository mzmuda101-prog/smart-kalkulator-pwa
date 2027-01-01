// @ts-check
// Ile razy worker skanera pyta model o jeden wycinek: prawdziwy js/formula-ocr-worker.js, a zamiast sieci lista gotowych odczytów.
// Uruchom: node test/scanner-rereads.mjs
import fs from 'node:fs';

let fail = 0;
const ok = (/** @type {string} */ n, /** @type {boolean} */ c, /** @type {unknown} */ got = '') => { if (!c) { fail++; console.log('  ✗', n, JSON.stringify(got) ?? ''); } };
/** @typedef {{ expr?: string, error?: string, uncertain?: boolean }} Read */
/** @typedef {{ type?: string, id?: number, error?: string, result?: Read }} Reply odpowiedź workera */
/** @typedef {{ data: Uint8ClampedArray, width: number, height: number }} Img */
/** @typedef {{ type: 'init', parts: ArrayBuffer[], singleThread: boolean } | { type: 'read', id: number, img: Img }} Request */
/** @typedef {{ self: WorkerScope, onmessage: (e: { data: Request }) => void, postMessage: (m: Reply) => void, fetch: (u: string | URL) => Promise<Response> }} WorkerScope */
const g = /** @type {WorkerScope} */ (/** @type {unknown} */ (globalThis));
g.self = g;
/** @type {(m: Reply) => void} */ let answer = () => {};
g.postMessage = (m) => answer(m);
g.fetch = async (u) => new Response(new Uint8Array(fs.readFileSync(new URL(String(u)))));

const ort = await import('../vendor/onnxruntime-web/ort.wasm.min.mjs');
const vocab = JSON.parse(fs.readFileSync(new URL('../models/formulanet-s/vocab.json', import.meta.url), 'utf8'));
/** @type {string[]} */ let reads = []; // co „model” odpowie po kolei; ostatni odczyt powtarza się bez końca
let asked = 0;
/** @type {{ create: () => Promise<{ outputNames: string[], run: () => Promise<{ ids: { data: number[] } }> }> }} */ (/** @type {unknown} */ (ort.InferenceSession)).create = async () => ({
    outputNames: ['ids'],
    run: async () => ({ ids: { data: [...[...reads[Math.min(asked++, reads.length - 1)].replace(/ /g, 'Ġ')].map((c) => vocab.indexOf(c)), 2] } }),
});
await import('../js/formula-ocr-worker.js');
const call = (/** @type {Request} */ data) => /** @type {Promise<Reply>} */ (new Promise((resolve) => { answer = resolve; g.onmessage({ data }); }));
ok('start', (await call({ type: 'init', parts: [], singleThread: true })).type === 'ready');

// wycinek: trzy „znaki” w jednej linii (co na nich widać, mówi lista odczytów); label = z małym kawałkiem po lewej jak numer zadania
const crop = (label = false) => {
    const w = 400, h = 90, data = new Uint8ClampedArray(w * h * 4).fill(255);
    const box = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ bw, /** @type {number} */ bh) => { for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) data.fill(0, (j * w + i) * 4, (j * w + i) * 4 + 3); };
    for (const x of label ? [120, 160, 200, 240] : [180, 230, 280]) box(x, 25, 25, 40); // pełne: cienkie kreski dzieliłyby się na dwie linijki
    if (label) box(20, 25, 20, 40);
    return { data, width: w, height: h };
};
const read = async (/** @type {string[]} */ list, label = false) => { reads = list; asked = 0; const { result } = await call({ type: 'read', id: 1, img: crop(label) }); return { ...result, asked }; }; // result zawsze jest: błąd modelu też przychodzi w nim

for (const [name, list, times, expr, label] of /** @type {[string, string[], number, string, boolean?][]} */ ([
    ['pewny odczyt', ['5 + 3'], 1, '5+3'],
    ['dwukropek', ['1 2 : 4 + 7'], 1, '12/4+7'],
    ['dwukropek i zgubiony znak', ['1 2 : 4 + 7 \\ 2', '1 2 : 4 + 7'], 1, '12/4+7?2'],
    ['dwukropek w działaniu od nawiasu, z kawałkiem po lewej', ['( 3 + 1 5 ) : 4 + 7'], 1, '(3+15)/4+7', true],
    // prawdziwa etykieta przy dwukropku dalej jest odcinana: cała linia, linia bez etykiety i sama etykieta
    ['dwukropek z etykietą (d)', ['( d ) f ( x ) = 1 2 : 4', 'f ( x ) = 1 2 : 4', 'd'], 3, 'f(x)=12/4', true],
    ['dwukropek z etykietą (d), druga próba', ['( d ) f ( x ) = 1 2 : 4', '+ )', 'f ( x ) = 1 2 : 4', 'd'], 4, 'f(x)=12/4', true],
    ['dwukropek ze śmieciem po numerze', ['\\alpha , 1 2 : 4', '1 2 : 4', '8 .'], 3, '12/4', true],
    ['niepewny bez dwukropka czyta dalej', ['7 \\ 2', '7 \\ 2', '7 + 2'], 3, '7+2'],
    ['błąd, potem dwukropek', ['+ )', '1 2 : 4 + 7'], 2, '12/4+7'],
])) {
    const r = await read(list, label);
    ok(name, r.asked === times && r.expr === expr && !!r.uncertain === (name !== 'pewny odczyt'), r);
}

if (fail) { console.log('❌ scanner-rereads:', fail, 'błędów'); process.exit(1); }
console.log('✅ scanner-rereads: OK');
process.exit(0);
