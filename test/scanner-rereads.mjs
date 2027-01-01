// @ts-check
// Ile razy worker skanera pyta model o jeden wycinek: prawdziwy js/formula-ocr-worker.js, a zamiast sieci lista gotowych odczytów.
// Uruchom: node test/scanner-rereads.mjs
import fs from 'node:fs';

let fail = 0;
const ok = (/** @type {string} */ n, /** @type {boolean} */ c, /** @type {unknown} */ got = '') => { if (!c) { fail++; console.log('  ✗', n, JSON.stringify(got) ?? ''); } };
/** @typedef {{ expr?: string, error?: string, uncertain?: boolean, cut?: boolean, first?: { latex: string, expr: string } }} Read */
/** @typedef {{ type?: string, id?: number, error?: string, result?: Read }} Reply odpowiedź workera */
/** @typedef {{ data: Uint8ClampedArray, width: number, height: number }} Img */
/** @typedef {{ type: 'init', parts: ArrayBuffer[], singleThread: boolean } | { type: 'init-second', id: number, parts: ArrayBuffer[] } | { type: 'read', id: number, img: Img, second?: boolean }} Request */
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
    ['dwukropek i urwany koniec czyta dalej', ['\\left( x + 1 : 2 \\right', '\\left( x + 1 : 2 \\right', '\\left( x + 1 : 2 3 \\right)'], 3, '(x+1/2)'],
    ['niepewny bez dwukropka czyta dalej', ['7 \\ 2', '7 \\ 2', '7 + 2'], 3, '7+2'],
    ['błąd, potem dwukropek', ['+ )', '1 2 : 4 + 7'], 2, '12/4+7'],
])) {
    const r = await read(list, label);
    ok(name, r.asked === times && r.expr === expr && !!r.uncertain === (name !== 'pewny odczyt'), r);
}

// Głosowanie dwóch modeli na układzie równań (zdjęcie 2027-01-01). Texo podstawione tak samo: koder nic nie liczy, dekoder oddaje gotowe znaki.
const texo = JSON.parse(fs.readFileSync(new URL('../models/texo-int8/vocab.json', import.meta.url), 'utf8'));
const texoIds = (/** @type {string} */ latex) => latex.split(' ').map((w) => { const k = texo.indexOf(w); if (k < 0) throw new Error('Texo nie zna znaku ' + w); return k; });
/** @type {number[]} */ let texoRead = [];
let step = 0, texoAsked = 0;
/** @type {{ create: unknown }} */ (/** @type {unknown} */ (ort.InferenceSession)).create = async () => ({
    inputNames: [], outputNames: ['h'],
    run: async (/** @type {Record<string, unknown>} */ input) => {
        if (!('input_ids' in input)) { step = 0; texoAsked++; return { h: null }; }
        const data = new Float32Array(texo.length);
        data[step < texoRead.length ? texoRead[step++] : 2] = 1; // 2 = koniec (manifest.eosId)
        return { logits: { data, dims: [1, 1, texo.length] } };
    },
});
ok('start drugiego modelu', !(await call({ type: 'init-second', id: 2, parts: [] })).error);
const ONE = '\\left\\{ \\begin{array} { l l } { 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array} \\right.', BAD = ONE.replace('{ x', '{ ( x');
const TWO = '\\begin{array} { l } { \\left \\{ \\begin{array} { l } { 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array} \\right . } \\end{array}', WANT = '3x-2y=12; x+4y=-10';
for (const [name, first, other, expr, unsure, votes] of /** @type {[string, string, string, string|undefined, boolean, number][]} */ ([
    ['oba modele tak samo', ONE, TWO, WANT, false, 1],
    ['pierwszy z błędem składni', BAD, TWO, WANT, true, 1],
    ['drugi widzi inną liczbę', ONE, TWO.replace('1 2', '1 3'), WANT, true, 1],
    ['drugi gubi klamrę i wiersz', ONE, '3 x - 2 y = 1 2', WANT, true, 1],
    ['pierwszy gubi klamrę i cyfrę', '\\begin{array} { r } { \\ x - 2 y = 1 2 } \\\\ { \\ x + 4 y = - 1 0 } \\end{array}', TWO, WANT, true, 1],
    ['oba bez klamry zostają przy pierwszym', '\\begin{array} { l } { x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array}', '\\begin{array} { l } { 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array}', 'x-2y=12; x+4y=-10', true, 1],
    ['zwykły niepewny wzór nie pyta Texo', '7 \\ 2', '7 + 2', '7?2', true, 0],
    ['niepewny układ nie ustępuje jednemu równaniu', '\\begin{array} { l } { 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array}', '3 x - 2 y = 1 2', WANT, true, 1],
    ['urwany układ nie ustępuje jednemu równaniu', ONE.replace('\\right.', '\\right'), '3 x - 2 y = 1 2', WANT, true, 1],
    ['trzy wiersze nie ustępują dwóm', '\\begin{array} { l } { x + y = 3 } \\\\ { x - y = 1 } \\\\ { x = 2 } \\end{array}', TWO, 'x+y=3; x-y=1; x=2', true, 1],
    ['oba gubią współczynnik', ONE.replace('{ x', '{ 2 . x'), TWO.replace('{ x', '{ 2 . x'), WANT, true, 1],
    ['oba z błędem składni', BAD, TWO.replace('{ x', '{ ( x'), undefined, false, 1],
])) {
    reads = [first]; asked = texoAsked = 0; texoRead = texoIds(other);
    const { result: r } = await call({ type: 'read', id: 3, img: crop(), second: true });
    ok('głosowanie: ' + name, !!r && r.expr === expr && !!r.uncertain === unsure && texoAsked === votes && !!r.error === !expr, r);
}

const vote = async (/** @type {string} */ first, /** @type {string} */ other) => { reads = [first]; texoRead = texoIds(other); return (await call({ type: 'read', id: 4, img: crop(), second: true })).result; };
{ const r = await vote(BAD, '\\left ( x + 1 \\right'); ok('ucięty odczyt Texo zostaje ucięty', r?.expr === '(x+1)' && r.cut === true, r); }
{ const r = await vote(ONE.replace('\\right.', '\\right'), '3 x - 2 y = 1 2'); ok('urwany układ dalej wymaga zgody', r?.cut === true, r); }
// pomiar „FormulaNet-S sam” (read-set.mjs --both) bierze odczyt sprzed podmiany, a brak odczytu liczy jako brak
{ const r = await vote('\\begin{array} { l } { x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array}', TWO); ok('podmieniony układ pamięta pierwszy odczyt', r?.expr === WANT && r.first?.expr === 'x-2y=12; x+4y=-10', r); }
{ const r = await vote(BAD, TWO); ok('brak pierwszego odczytu', r?.expr === WANT && !r.first, r); }

if (fail) { console.log('❌ scanner-rereads:', fail, 'błędów'); process.exit(1); }
console.log('✅ scanner-rereads: OK');
process.exit(0);
