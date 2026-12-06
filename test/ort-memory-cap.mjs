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
const heap = mems.find((m) => m.buffer.byteLength > 64 * 1048576);
ok('sterta ORT ograniczona do 512 MB i mieści model', !!heap && heap.buffer.byteLength <= 512 * 1048576, heap && heap.buffer.byteLength);
let grewPast = false;
try { heap.grow(8192 - heap.buffer.byteLength / 65536 + 1); } catch { grewPast = true; }
ok('nie da się urosnąć ponad 512 MB', grewPast);

if (fail) { console.log('❌ ort-memory-cap:', fail, 'błędów'); process.exit(1); }
console.log('✅ ort-memory-cap: OK (sterta', Math.round(heap.buffer.byteLength / 1048576), 'MB z 512)');
process.exit(0);
