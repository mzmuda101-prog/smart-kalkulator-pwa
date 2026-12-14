// @ts-check
// Przegląd workera (ablacja): `--ablate=krok1,krok2` w bench:scanner i bench:scanner-doc podmienia js/formula-ocr-worker.js
// tylko w przeglądarce benchu — wyłącza wskazane kroki obróbki. Apka się nie zmienia.
// Każda podmiana musi trafić dokładnie raz: zmiana workera bez zmiany tu = głośny błąd, nie cichy pomiar czegoś innego.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../js/formula-ocr-worker.js');
const PREP = 'g.MATM0_FIMG.cleanPaper(g.MATM0_FIMG.whitenBackground(m.img))';

/** krok → lista [szukany tekst, zamiennik] */
export const STEPS = /** @type {Record<string, [string, string][]>} */ ({
    whiten: [], // składane z clean w prep()
    clean: [],
    deskew: [['const flat = g.MATM0_FIMG.deskew(cleaned);', 'const flat = { img: cleaned, angle: 0 };'],
        ['const cand = flat.angle ? cands[c] : g.MATM0_FIMG.deskew(cands[c]).img;', 'const cand = cands[c];']],
    deskewLine: [['const cand = flat.angle ? cands[c] : g.MATM0_FIMG.deskew(cands[c]).img;', 'const cand = cands[c];']],
    trim: [['g.MATM0_FIMG.trimEdgeBlobs(flat.img)', 'flat.img']],
    lines: [['g.MATM0_FIMG.lineCandidates(g.MATM0_FIMG.trimEdgeBlobs(flat.img), aimY).slice(0, 3)', '[g.MATM0_FIMG.trimEdgeBlobs(flat.img)]']],
    neighbors: [['aimY).slice(0, 3)', 'aimY).slice(0, 1)']],
    pads: [['for (const pad of c ? [0] : [0, 0.15, 0.3])', 'for (const pad of [0])'], ['for (const pad of [0, 0.15])', 'for (const pad of [0])']],
    sharpen: [['sharp = blur < g.MATM0_FIMG.WEAK_HARD ? g.MATM0_FIMG.SHARPEN : {}', 'sharp = {}']],
    strip: [['if (c === 0 && badStart && g.MATM0_FIMG.stripLeftLabel)', 'if (false)']],
    numLabel: [['if (leadNum && g.MATM0_FIMG.stripLeadingNumLabel)', 'if (false)']],
    rootLost: [['if (!result.error && !result.uncertain && bestIdx === 0 && g.MATM0_LATEX.rootLost(', 'if (false && g.MATM0_LATEX.rootLost(']],
    weak: [['if (m.weakCheck !== false && result.expr', 'if (false && result.expr']],
});

/** @param {string[]} names @returns {string} */
export function ablatedWorker(/** @type {string[]} */ names) {
    let src = fs.readFileSync(WORKER, 'utf8');
    names = names.filter((n) => n !== 'cache');
    for (const n of names) if (!(n in STEPS)) throw new Error('nieznany krok ablacji: ' + n + ' (znane: ' + Object.keys(STEPS).join(', ') + ')');
    const w = names.includes('whiten'), c = names.includes('clean');
    if (w || c) src = replaceOnce(src, PREP, c ? (w ? 'm.img' : 'g.MATM0_FIMG.whitenBackground(m.img)') : 'g.MATM0_FIMG.cleanPaper(m.img)');
    if (names.includes('lines') && names.includes('trim')) throw new Error('lines i trim razem: podaj osobno');
    for (const n of names) for (const [a, b] of STEPS[n]) {
        if (n === 'deskewLine' && names.includes('deskew')) continue;
        src = replaceOnce(src, a, b);
    }
    return src;
}

function replaceOnce(/** @type {string} */ src, /** @type {string} */ a, /** @type {string} */ b) {
    const k = src.split(a).length - 1;
    if (k !== 1) throw new Error(`ablacja: „${a.slice(0, 60)}” występuje ${k}× w workerze (oczekiwano 1) — zaktualizuj scripts/scanner-bench/ablate.mjs`);
    return src.replace(a, b);
}

// Pamięć odczytów modelu między wariantami i procesami: ten sam tensor wejściowy = ten sam wynik modelu (model jest
// deterministyczny), więc warianty zmieniające tylko decyzje PO odczycie nie liczą modelu od nowa. Klucz: dwa skróty FNV tensora.
const CACHE_FILE = path.resolve(path.dirname(WORKER), '../output/worker-audit/ocr-cache.jsonl');
const CACHED_RUN = `const ids = await __ocrCached(x, async () => (await session.run({ [manifest.input]: new ort.Tensor('float32', x, manifest.inputShape) }))[session.outputNames[0]].data);`;
const CACHE_HELPER = `
async function __ocrCached(/** @type {Float32Array} */ x, /** @type {() => Promise<any>} */ run) {
    const u = new Uint32Array(x.buffer, x.byteOffset, x.length);
    let a = 2166136261, b = 0x9747b28c;
    for (let i = 0; i < u.length; i++) { a = Math.imul(a ^ u[i], 16777619); b = Math.imul(b ^ u[i], 0x5bd1e995) ^ (b >>> 13); }
    const key = (a >>> 0).toString(16) + (b >>> 0).toString(16) + '-' + x.length;
    const r = await fetch('/__ocrcache/' + key);
    if (r.ok) return r.json();
    const ids = Array.from(await run(), Number);
    await fetch('/__ocrcache/' + key, { method: 'POST', body: JSON.stringify(ids) });
    return ids;
}
`;
/** @type {Map<string, string>} */ const mem = new Map();
let seenSize = -1;
function reloadCache() {
    const size = fs.existsSync(CACHE_FILE) ? fs.statSync(CACHE_FILE).size : 0;
    if (size === seenSize) return;
    seenSize = size;
    for (const line of (size ? fs.readFileSync(CACHE_FILE, 'utf8') : '').split('\n')) { const t = line.indexOf('\t'); if (t > 0) mem.set(line.slice(0, t), line.slice(t + 1)); }
}

/** Podmienia worker w kontekście przeglądarki. @param {import('playwright').BrowserContext} ctx @param {string} list „a,b” */
export async function routeAblation(ctx, list) {
    let names = list.split(',').map((s) => s.trim()).filter(Boolean);
    if (!names.length) return;
    // gapk=X: próg przerwy między wzorami w ramce po stuknięciu (GAP_K w formula-image.js); ramka liczona w JS (Rust ma 0,6 na sztywno)
    const gk = names.find((n) => n.startsWith('gapk='));
    if (gk) {
        names = names.filter((n) => n !== gk);
        const FIMG = path.resolve(path.dirname(WORKER), 'formula-image.js');
        let img = replaceOnce(fs.readFileSync(FIMG, 'utf8'), 'const GAP_K = 0.6;', `const GAP_K = ${Number(gk.slice(5))};`);
        img = replaceOnce(img, 'if (wasm && useWasm && img.width > 0 && img.height > 0) {\n            wasmLoad(img);\n            if (!wasm.wasm_find_formula_at(',
            'if (false) {\n            wasmLoad(img);\n            if (!wasm.wasm_find_formula_at(');
        await ctx.route('**/js/formula-image.js*', async (r) => r.fulfill({ response: await r.fetch(), body: img }));
        console.log('Ramka w JS, GAP_K = ' + gk.slice(5));
        if (!names.length) return;
    }
    let body = ablatedWorker(names);
    if (names.includes('cache')) { // sama pamięć odczytów albo razem z krokami: --ablate=cache,weak
        body = CACHE_HELPER + replaceOnce(replaceOnce(body, "const out = await session.run({ [manifest.input]: new ort.Tensor('float32', x, manifest.inputShape) });\n", ''),
            'const ids = out[session.outputNames[0]].data;', CACHED_RUN);
        let calls = 0;
        process.on('exit', () => console.log('Odczyty modelu: ' + calls));
        fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
        reloadCache();
        await ctx.route('**/__ocrcache/**', async (r) => {
            const key = r.request().url().split('/__ocrcache/')[1];
            if (r.request().method() === 'POST') {
                const v = r.request().postData() || '[]';
                if (!mem.has(key)) { mem.set(key, v); fs.appendFileSync(CACHE_FILE, key + '\t' + v + '\n'); }
                return r.fulfill({ status: 204 });
            }
            calls++; // każdy GET = jeden odczyt modelu w prawdziwej apce (koszt na telefonie)
            if (!mem.has(key)) reloadCache(); // inny proces mógł już policzyć
            const v = mem.get(key);
            return v ? r.fulfill({ status: 200, contentType: 'application/json', body: v }) : r.fulfill({ status: 404, body: '' });
        });
    }
    // nagłówki z prawdziwej odpowiedzi (COEP/typ): bez nich strona z crossOriginIsolated odrzuca worker
    await ctx.route('**/js/formula-ocr-worker.js*', async (r) => r.fulfill({ response: await r.fetch(), body }));
    console.log('Ablacja workera: bez ' + names.join(', '));
}
