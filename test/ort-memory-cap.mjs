// @ts-check
// iOS: worker OCR obniża maksimum współdzielonej pamięci WASM (4 GB → 512 MB), a prawdziwy model nadal startuje i czyta.
// Uruchom: node test/ort-memory-cap.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fail = 0;
const ok = (/** @type {string} */ n, /** @type {boolean} */ c, /** @type {any} */ got) => { if (!c) { fail++; console.log('  ✗', n, got ?? ''); } };

/** @type {any} */ (globalThis).self = globalThis; // worker przypina self.onmessage
const { capSharedWasmMemory } = await import('../js/formula-ocr-worker.js');
/** @type {any[]} */ const mems = [];
capSharedWasmMemory();
const Capped = WebAssembly.Memory;
/** @type {any} */ (WebAssembly).Memory = function (/** @type {any} */ d) { const m = new Capped(d); mems.push(m); return m; };
/** @type {any} */ (WebAssembly.Memory).prototype = Capped.prototype;

const small = new Capped({ initial: 1, maximum: 10, shared: true });
ok('małe maksimum bez zmian', small.buffer.byteLength === 65536 && small instanceof Capped);

const ort = await import('../vendor/onnxruntime-web/ort.wasm.min.mjs');
ort.env.logLevel = 'error';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = path.join(root, 'vendor/onnxruntime-web/');
const dir = path.join(root, 'models/formulanet-s');
const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const buf = Buffer.concat(man.parts.map((/** @type {any} */ p) => zlib.gunzipSync(fs.readFileSync(path.join(dir, p.file)))));
const s = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'], logSeverityLevel: 3 });
const n = man.inputShape.reduce((/** @type {number} */ a, /** @type {number} */ b) => a * b, 1);
let x = 1; // szum deterministyczny: dekoder dobija do limitu długości = najgorszy przypadek pamięci
const out = await s.run({ [man.input]: new ort.Tensor('float32', Float32Array.from({ length: n }, () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1), man.inputShape) });
ok('odczyt zwraca tokeny', out[s.outputNames[0]].data.length > 0);
const heapMain = Math.max(...mems.map((m) => m.buffer.byteLength));
// drugi model (Texo int8, głosowanie przy zdjęciach) w tym samym silniku: koder + dekoder, szum aż do limitu tokenów
const tdir = path.join(root, 'models/texo-int8');
const tm = JSON.parse(fs.readFileSync(path.join(tdir, 'manifest.json'), 'utf8'));
const tbuf = new Uint8Array(Buffer.concat(tm.parts.map((/** @type {any} */ p) => zlib.gunzipSync(fs.readFileSync(path.join(tdir, p.file))))));
const enc = await ort.InferenceSession.create(tbuf.subarray(0, tm.encoderBytes), { executionProviders: ['wasm'], logSeverityLevel: 3 });
const dec = await ort.InferenceSession.create(tbuf.subarray(tm.encoderBytes), { executionProviders: ['wasm'], logSeverityLevel: 3 });
const tn = tm.inputShape.reduce((/** @type {number} */ a, /** @type {number} */ b) => a * b, 1);
const h = (await enc.run({ [enc.inputNames[0]]: new ort.Tensor('float32', Float32Array.from({ length: tn }, () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1), tm.inputShape) }))[enc.outputNames[0]];
/** @type {Record<string, any>} */ const past = {};
const empty = new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 24]);
for (const k of dec.inputNames.filter((/** @type {string} */ k) => k.startsWith('past_key_values.'))) past[k] = empty;
let steps = 0;
for (let tok = tm.bosId; steps < tm.maxTokens; steps++) { // tokeny z wyjścia nie mają znaczenia: liczy się rosnąca pamięć KV
    const o = await dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(tok)]), [1, 1]), encoder_hidden_states: h, ...past, use_cache_branch: new ort.Tensor('bool', [steps > 0], [1]) });
    for (const k of Object.keys(past)) if (steps === 0 || k.includes('.decoder.')) past[k] = o[k.replace('past_key_values', 'present')];
    tok = 5 + (steps % 600);
}
ok('Texo: dekoder doszedł do limitu tokenów', steps === tm.maxTokens, steps);
const heap = mems.find((m) => m.buffer.byteLength > 64 * 1048576);
ok('sterta ORT ograniczona do 512 MB i mieści model', !!heap && heap.buffer.byteLength <= 512 * 1048576, heap && heap.buffer.byteLength);
let grewPast = false;
try { heap.grow(8192 - heap.buffer.byteLength / 65536 + 1); } catch { grewPast = true; }
ok('nie da się urosnąć ponad 512 MB', grewPast);

if (fail) { console.log('❌ ort-memory-cap:', fail, 'błędów'); process.exit(1); }
console.log('✅ ort-memory-cap: OK (sterta', Math.round(heapMain / 1048576), 'MB sam model,', Math.round(heap.buffer.byteLength / 1048576), 'MB z Texo, z 512)');
process.exit(0);
