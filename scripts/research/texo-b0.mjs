// @ts-check
// B0: Texo (alephpi/FormulaNet, AGPL-3.0) na obrazach PO obróbce naszego workera (zrzut `--dump` z bench:scanner / bench:scanner-doc).
// Własna pętla greedy z pamięcią KV (bez transformers.js) — to samo, co ma zrobić worker w B1.
// Użycie: node scripts/research/texo-b0.mjs <node_modules z onnxruntime-node i sharp> <katalog modelu onnx> <katalog zrzutu> <wyjście.json>
// Przygotowanie obrazu jak Texo-web/imageProcessor.ts: szare, przycięcie marginesu (<200), 384×384, tło 0, mean 0.7931 std 0.1738.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const [nmDir, modelDir, dumpDir, outFile] = process.argv.slice(2);
const req = createRequire(path.join(nmDir, 'x.js'));
const ort = req('onnxruntime-node');
const sharp = req('sharp');
const opt = { intraOpNumThreads: 1 }; // jak jeden wątek w telefonie: czasy porównywalne między wariantami
const enc = await ort.InferenceSession.create(path.join(modelDir, 'encoder_model.onnx'), opt);
const dec = await ort.InferenceSession.create(path.join(modelDir, 'decoder_model_merged.onnx'), opt);
const vocab = JSON.parse(fs.readFileSync(path.join(modelDir, 'tokenizer.json'), 'utf8')).model.vocab;
const itos = Object.fromEntries(Object.entries(vocab).map(([k, v]) => [v, k]));
const BOS = 0, EOS = 2, MAX = 512, MEAN = 0.7931, STD = 0.1738, S = 384;
const layers = dec.inputNames.filter((n) => /^past_key_values\.\d+\.decoder\.key$/.test(n)).length;

async function prep(/** @type {string} */ file) {
    const { data: px, info } = await sharp(file).flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
    let W = info.width, H = info.height, mx = 0, mn = 255;
    for (const v of px) { if (v > mx) mx = v; if (v < mn) mn = v; }
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    if (mx > mn) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((px[y * W + x] - mn) / (mx - mn)) * 255 < 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    let img = sharp(px, { raw: { width: W, height: H, channels: 1 } });
    if (x1 > x0 && y1 > y0) { img = img.extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }); W = x1 - x0; H = y1 - y0; }
    const scale = S / Math.min(W, H);
    let nw = Math.max(1, Math.round(W * scale)), nh = Math.max(1, Math.round(H * scale));
    if (nw > S || nh > S) { const r = Math.min(S / nw, S / nh); nw = Math.max(1, Math.round(nw * r)); nh = Math.max(1, Math.round(nh * r)); }
    const small = await sharp(await img.png().toBuffer()).resize(nw, nh, { fit: 'fill' }).greyscale().raw().toBuffer();
    const out = new Float32Array(3 * S * S).fill((0 - MEAN) / STD); // Texo-web wypełnia tło zerem
    const pw = Math.floor((S - nw) / 2), ph = Math.floor((S - nh) / 2);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        const v = (small[y * nw + x] / 255 - MEAN) / STD, k = (y + ph) * S + x + pw;
        out[k] = v; out[S * S + k] = v; out[2 * S * S + k] = v;
    }
    return out;
}

async function read(/** @type {Float32Array} */ pixels) {
    const h = (await enc.run({ pixel_values: new ort.Tensor('float32', pixels, [1, 3, S, S]) })).last_hidden_state;
    /** @type {Record<string, any>} */ const past = {};
    const empty = new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 24]);
    for (let l = 0; l < layers; l++) for (const w of ['decoder', 'encoder']) for (const kv of ['key', 'value']) past[`past_key_values.${l}.${w}.${kv}`] = empty;
    const ids = [];
    let tok = BOS, ended = false;
    for (let step = 0; step < MAX; step++) {
        const o = await dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(tok)]), [1, 1]), encoder_hidden_states: h, ...past,
            use_cache_branch: new ort.Tensor('bool', [step > 0], [1]) });
        const lg = o.logits.data, V = o.logits.dims[2];
        let best = 0; for (let k = 1; k < V; k++) if (lg[k] > lg[best]) best = k;
        for (let l = 0; l < layers; l++) for (const kv of ['key', 'value']) {
            past[`past_key_values.${l}.decoder.${kv}`] = o[`present.${l}.decoder.${kv}`];
            if (step === 0) past[`past_key_values.${l}.encoder.${kv}`] = o[`present.${l}.encoder.${kv}`]; // pamięć kodera liczona raz
        }
        if (best === EOS) { ended = true; break; }
        ids.push(best); tok = best;
    }
    return { latex: ids.filter((t) => t > 3).map((t) => itos[t]).join(' '), ended };
}

const items = JSON.parse(fs.readFileSync(path.join(dumpDir, 'items.json'), 'utf8'));
/** @type {Record<string, any>} */ const res = {};
for (const it of items) {
    const f = path.join(dumpDir, it.id + '.png');
    if (!fs.existsSync(f)) continue;
    const t0 = performance.now();
    res[it.id] = { ...(await read(await prep(f))), ms: Math.round(performance.now() - t0) };
    process.stdout.write('.');
}
fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log('\nzapisano', Object.keys(res).length);
