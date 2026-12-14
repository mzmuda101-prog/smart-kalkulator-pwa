// @ts-check
// Test zgodności 1:1 między czystym JS a Rust/WASM w js/formula-image.js.
// Uruchom: node test/formula-image-wasm-parity.js
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const root = path.join(__dirname, '..');
const F = require(path.join(root, 'js', 'formula-image.js'));

let pass = 0, fail = 0;
function ok(name, cond, detail) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, detail === undefined ? '' : '→ ' + JSON.stringify(detail));
}

function blank(w, h, v = 255) {
    const d = new Uint8ClampedArray(w * h * 4).fill(v);
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    return { data: d, width: w, height: h };
}
function rect(img, x0, y0, rw, rh, v = 0) {
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) {
        const i = (y * img.width + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
    }
}
function decodePng(buf) {
    let p = 8, idat = [], w = 0, h = 0;
    while (p < buf.length) {
        const l = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8);
        if (t === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); }
        if (t === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + l));
        p += 12 + l;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat)), bp = 4, st = w * bp, out = Buffer.alloc(h * st);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (st + 1)];
        for (let x = 0; x < st; x++) {
            const v = raw[y * (st + 1) + 1 + x];
            const a = x >= bp ? out[y * st + x - bp] : 0;
            const b = y ? out[(y - 1) * st + x] : 0;
            const c = x >= bp && y ? out[(y - 1) * st + x - bp] : 0;
            let r;
            if (f === 0) r = v;
            else if (f === 1) r = v + a;
            else if (f === 2) r = v + b;
            else if (f === 3) r = v + ((a + b) >> 1);
            else {
                const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
                r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
            }
            out[y * st + x] = r & 255;
        }
    }
    return { data: new Uint8ClampedArray(out), width: w, height: h };
}

function maxDiffU8(a, b) {
    if (a.length !== b.length) return { lenDiff: [a.length, b.length] };
    let maxD = 0, mismatches = 0;
    for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i] - b[i]);
        if (d > 0) mismatches++;
        if (d > maxD) maxD = d;
    }
    return { maxD, mismatches };
}

function maxDiffF32(a, b) {
    if (a.length !== b.length) return { lenDiff: [a.length, b.length] };
    let maxD = 0;
    for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i] - b[i]);
        if (d > maxD) maxD = d;
    }
    return { maxD };
}

/** Kartka w kratkę jak w zgłoszeniach 2026-12-12: szaro-fioletowe kreski 3 px co 40 px, lekki przechył, blade przerwy,
 * dwie linijki „tuszu” między kreskami. */
function gridPage() {
    const w = 640, h = 400, im = { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const gy = (y + Math.floor(x / 120)) % 40, gx = (x + Math.floor(y / 150)) % 40;
        if ((gy < 3 && x % 97 > 5) || (gx < 3 && y % 89 > 6)) { const i = (y * w + x) * 4; im.data[i] = 166 + (x % 5); im.data[i + 1] = 156; im.data[i + 2] = 182; }
    }
    const ink = (x0, y0, bw, bh) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * w + x) * 4; im.data[i] = 20; im.data[i + 1] = 25; im.data[i + 2] = 90; } };
    for (let x = 90; x < 520; x += 34) ink(x, 92, 22, 46); // linijka 1
    for (let x = 90; x < 470; x += 34) ink(x, 252, 22, 46); // linijka 2
    return im;
}

function compareBoth(fn) {
    F.setUseWasm(false);
    const jsRes = fn();
    F.setUseWasm(true);
    const wasmRes = fn();
    return { jsRes, wasmRes };
}

async function main() {
    const loaded = await F.initWasm();
    ok('initWasm załadował js/wasm/formula-image.wasm', loaded && F.isWasmReady());
    if (!loaded) process.exit(1);

    // 1. whitenBackground: gradient + ciemny motyw + mocny cień + czysty skan
    {
        const grad = blank(300, 90);
        for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
            const i = (y * 300 + x) * 4, v = 115 + 64 * x / 299;
            grad.data[i] = grad.data[i + 1] = grad.data[i + 2] = v;
        }
        rect(grad, 30, 30, 40, 4, 20); rect(grad, 120, 15, 4, 40, 20);
        const { jsRes, wasmRes } = compareBoth(() => F.whitenBackground(grad));
        const diff = maxDiffU8(jsRes.data, wasmRes.data);
        ok('whitenBackground(gradient): różnica <= 1 na kanale', diff.maxD <= 1, diff);

        const dark = blank(200, 70, 0x12);
        rect(dark, 40, 20, 100, 10, 250);
        const dk = compareBoth(() => F.whitenBackground(dark));
        const dDiff = maxDiffU8(dk.jsRes.data, dk.wasmRes.data);
        ok('whitenBackground(ciemny motyw): różnica <= 1', dDiff.maxD <= 1, dDiff);

        const clean = blank(200, 60); rect(clean, 20, 20, 100, 10, 0);
        const cl = compareBoth(() => F.whitenBackground(clean));
        const cDiff = maxDiffU8(cl.jsRes.data, cl.wasmRes.data);
        ok('whitenBackground(czysty skan): identyczne bit-w-bit', cDiff.maxD === 0, cDiff);
    }

    // 2. cleanPaper: czysty (ta sama referencja), niebieska kratka + długopis, blade kropki
    {
        const bw = blank(200, 60); rect(bw, 20, 20, 100, 8, 0);
        const rBw = compareBoth(() => F.cleanPaper(bw));
        ok('cleanPaper(czysty): zwraca oryginalną referencję', rBw.jsRes === bw && rBw.wasmRes === bw);

        const grid = blank(200, 80);
        for (let y = 0; y < 80; y += 20) for (let x = 0; x < 200; x++) {
            const i = (y * 200 + x) * 4; grid.data[i] = 170; grid.data[i + 1] = 200; grid.data[i + 2] = 235;
        }
        for (let y = 10; y < 80; y += 18) for (let x = 10; x < 200; x += 18) rect(grid, x, y, 2, 2, 195);
        rect(grid, 30, 30, 50, 6, 10);
        for (let y = 30; y < 36; y++) for (let x = 110; x < 160; x++) {
            const i = (y * 200 + x) * 4; grid.data[i] = 20; grid.data[i + 1] = 40; grid.data[i + 2] = 140;
        }
        const rGr = compareBoth(() => F.cleanPaper(grid));
        const gDiff = maxDiffU8(rGr.jsRes.data, rGr.wasmRes.data);
        ok('cleanPaper(kratka + kropki + długopis): identyczne bit-w-bit', gDiff.maxD === 0, gDiff);
    }

    // 3. deskew: 0° (ta sama referencja) + 6° + -6°
    {
        const flat = blank(320, 80);
        rect(flat, 30, 14, 240, 12, 10); rect(flat, 20, 38, 280, 3, 10); rect(flat, 35, 50, 230, 12, 10);
        const r0 = compareBoth(() => F.deskew(flat));
        ok('deskew(0°): identyczny kąt 0 i oryginalna referencja', r0.jsRes.angle === 0 && r0.wasmRes.angle === 0 && r0.wasmRes.img === flat);

        for (const deg of [6, -6]) {
            const rad = deg * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
            const W = flat.width + 60, H = flat.height + 60, rot = blank(W, H);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                const u = x - W / 2, v = y - H / 2;
                const sx = Math.round(u * ca + v * sa + flat.width / 2);
                const sy = Math.round(-u * sa + v * ca + flat.height / 2);
                if (sx >= 0 && sx < flat.width && sy >= 0 && sy < flat.height) {
                    const si = (sy * flat.width + sx) * 4, di = (y * W + x) * 4;
                    rot.data[di] = flat.data[si]; rot.data[di + 1] = flat.data[si + 1]; rot.data[di + 2] = flat.data[si + 2];
                }
            }
            const rd = compareBoth(() => F.deskew(rot));
            const diff = maxDiffU8(rd.jsRes.img.data, rd.wasmRes.img.data);
            ok(`deskew(${deg}°): identyczny kąt i wymiary`, rd.jsRes.angle === rd.wasmRes.angle && rd.jsRes.img.width === rd.wasmRes.img.width && rd.jsRes.img.height === rd.wasmRes.img.height, [rd.jsRes.angle, rd.wasmRes.angle]);
            ok(`deskew(${deg}°): piksele różnica <= 1`, diff.maxD <= 1, diff);
        }
    }

    // 4. trimEdgeBlobs, lineCandidates, findFormulaAt, findAllFormulas, inkBox
    {
        const page = blank(400, 220);
        for (const y0 of [20, 84, 148]) {
            rect(page, 80, y0 + 14, 26, 12); rect(page, 82, y0 + 29, 22, 7);
            rect(page, 150, y0, 120, 14); rect(page, 112, y0 + 19, 190, 2); rect(page, 125, y0 + 26, 170, 14);
            rect(page, 40, y0 + 15, 10, 10);
        }
        const rt = compareBoth(() => F.trimEdgeBlobs(page));
        ok('trimEdgeBlobs: identyczne bit-w-bit', maxDiffU8(rt.jsRes.data, rt.wasmRes.data).maxD === 0);

        const rl = compareBoth(() => F.lineCandidates(page));
        ok('lineCandidates: identyczna liczba i piksele', rl.jsRes.length === rl.wasmRes.length && rl.jsRes.every((c, idx) => maxDiffU8(c.data, rl.wasmRes[idx].data).maxD === 0));

        const rlTop = compareBoth(() => F.lineCandidates(page, 0.18));
        ok('lineCandidates(aimY=0.18): górna linia pierwsza i JS = WASM',
            rlTop.jsRes.length === rlTop.wasmRes.length
            && rlTop.jsRes.every((c, idx) => maxDiffU8(c.data, rlTop.wasmRes[idx].data).maxD === 0)
            && F.inkBox(rlTop.wasmRes[0]).y === 20,
            [F.inkBox(rlTop.jsRes[0]), F.inkBox(rlTop.wasmRes[0])]);

        // Regresja v1.07.84: 1 główna linia + mały skrawek sąsiedniej linii przy krawędzi (groups >= 2, kept == 1)
        // WASM musi wybielić skrawek tak samo jak JS, a nie zwracać niezmieniony [img].
        const sliver = blank(200, 100);
        rect(sliver, 50, 1, 70, 7);
        rect(sliver, 20, 35, 160, 45);
        const rsl = compareBoth(() => F.lineCandidates(sliver));
        ok('lineCandidates(skrawek przy krawędzi): wybiela skrawek identycznie z JS',
            rsl.jsRes.length === 1 && rsl.wasmRes.length === 1 && maxDiffU8(rsl.jsRes[0].data, rsl.wasmRes[0].data).maxD === 0 && F.inkBox(rsl.wasmRes[0]).y === 35,
            [F.inkBox(rsl.jsRes[0]), F.inkBox(rsl.wasmRes[0])]);

        // releaseWasm: zwalnia bufory bez psucia kolejnych wywołań
        F.releaseWasm();
        const afterRel = F.inkBox(sliver);
        ok('releaseWasm: ponowne wywołanie WASM działa poprawnie', afterRel && afterRel.y === 1 && afterRel.h === 79, afterRel);

        // kartka w kratkę (maska tuszu bez kratki tylko na kratce)
        const gp = F.whitenBackground(gridPage());
        const rgl = compareBoth(() => F.lineCandidates(gp, 0.28));
        ok('lineCandidates(szara kratka): JS = WASM, 2 linijki', rgl.jsRes.length === 2 && rgl.jsRes.length === rgl.wasmRes.length && rgl.jsRes.every((c, idx) => maxDiffU8(c.data, rgl.wasmRes[idx].data).maxD === 0), [rgl.jsRes.length, rgl.wasmRes.length]);
        const rgf = compareBoth(() => F.findFormulaAt(gp, 300, 270));
        ok('findFormulaAt(szara kratka): JS = WASM', JSON.stringify(rgf.jsRes) === JSON.stringify(rgf.wasmRes), [rgf.jsRes, rgf.wasmRes]);

        const rf = compareBoth(() => F.findFormulaAt(page, 200, 104));
        ok('findFormulaAt: identyczny prostokąt', JSON.stringify(rf.jsRes) === JSON.stringify(rf.wasmRes), [rf.jsRes, rf.wasmRes]);

        // ostra klatka z aparatu (2026-12-06, (f) 1/(√…−√…)): kreska ułamka 8 px (nie ≤ 3), przerwy 10 px, „lim” daleko z lewej —
        // stuk w mianownik ma objąć licznik, kreskę i „lim”, nie sam mianownik; sąsiednia linia pod spodem zostaje poza ramką
        const frac = { data: new Uint8ClampedArray(900 * 420 * 4).fill(255), width: 900, height: 420 };
        const box = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * 900 + x) * 4; frac.data[i] = frac.data[i + 1] = frac.data[i + 2] = 0; } };
        box(430, 60, 20, 60); // licznik „1”
        box(250, 130, 450, 8); // kreska ułamka
        box(70, 110, 90, 70); // „lim n→∞” na wysokości kreski, 90 px przed pierwiastkiem (za daleko jak na sam mianownik)
        for (let x = 260; x < 690; x += 30) box(x, 148, 22, 110); // mianownik
        for (let x = 260; x < 690; x += 30) box(x, 330, 22, 60); // następna linia (g)
        const rfr = compareBoth(() => F.findFormulaAt(frac, 475, 200));
        ok('findFormulaAt: gruba kreska ułamka łączy licznik i mianownik (JS = WASM)',
            JSON.stringify(rfr.jsRes) === JSON.stringify(rfr.wasmRes) && !!rfr.jsRes && rfr.jsRes.y <= 60 && rfr.jsRes.x <= 70 && rfr.jsRes.y + rfr.jsRes.h < 330,
            [rfr.jsRes, rfr.wasmRes]);

        const rn = compareBoth(() => F.findFormulaAt(page, 390, 5));
        ok('findFormulaAt(puste): null w obu', rn.jsRes === null && rn.wasmRes === null);

        const ra = compareBoth(() => F.findAllFormulas(page));
        ok('findAllFormulas: identyczna lista prostokątów', JSON.stringify(ra.jsRes) === JSON.stringify(ra.wasmRes), [ra.jsRes.length, ra.wasmRes.length]);

        // dwa wzory w linii z ułamkami po przecinku (przerwa 30 px ≈ 0,55 lh): przecinek rozdziela tak samo w JS i w Ruście
        const cl = blank(420, 100);
        for (const x of [20, 174]) { rect(cl, x, 20, 40, 22); rect(cl, x - 4, 46, 48, 3); rect(cl, x, 53, 40, 22); rect(cl, x + 50, 40, 14, 3); rect(cl, x + 50, 50, 14, 3); }
        rect(cl, 92, 36, 40, 20); rect(cl, 136, 50, 5, 8); rect(cl, 246, 36, 80, 20);
        const rc = compareBoth(() => [F.findFormulaAt(cl, 40, 47), F.findFormulaAt(cl, 280, 47), F.findAllFormulas(cl)]);
        ok('przecinek dzieli linię: JS = WASM, dwa wzory', JSON.stringify(rc.jsRes) === JSON.stringify(rc.wasmRes) && rc.jsRes[2].length === 2 && rc.jsRes[0].x + rc.jsRes[0].w < 160, [rc.jsRes, rc.wasmRes]);

        const rb = compareBoth(() => F.inkBox(page));
        ok('inkBox: identyczny prostokąt', JSON.stringify(rb.jsRes) === JSON.stringify(rb.wasmRes));
    }

    // 4b. Prawdziwe klatki z telefonu: gruba kreska ułamka (barLen / bar_len), ramka ekranu (removeSolid / remove_solid): JS = WASM
    for (const [name, px, py] of [['klatka39-ulamek', 184, 110], ['klatka52-ulamek', 324, 110], ['klatka47-ramka-ekranu', 324, 80]]) {
        const im = F.cleanPaper(F.whitenBackground(decodePng(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', name + '.png')))));
        const rr = compareBoth(() => F.findFormulaAt(im, px, py));
        ok(`findFormulaAt(${name}): JS = WASM, cały wzór`, JSON.stringify(rr.jsRes) === JSON.stringify(rr.wasmRes) && !!rr.jsRes && rr.jsRes.h >= 100, [rr.jsRes, rr.wasmRes]);
    }

    // 4c. removeSolid: strażnik celownika w plamie i plama obok tekstu — JS = WASM
    {
        const W = 400, H = 300, im0 = { data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H };
        const box = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ bw, /** @type {number} */ bh) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * W + x) * 4; im0.data[i] = im0.data[i + 1] = im0.data[i + 2] = 0; } };
        box(150, 170, 120, 100); // pełna ciemna plama
        for (let y = 40; y < 140; y += 12) for (let x = 40; x < 360; x += 16) box(x, y, 12, 3); // dużo cienkich kresek (t = 3)
        const im = F.cleanPaper(F.whitenBackground(im0));
        for (const [px, py] of [[210, 220], [200, 88]]) {
            const rr = compareBoth(() => F.findFormulaAt(im, px, py));
            ok(`removeSolid (${px},${py}): JS = WASM`, JSON.stringify(rr.jsRes) === JSON.stringify(rr.wasmRes) && !!rr.jsRes, [rr.jsRes, rr.wasmRes]);
        }
    }

    // 5. Prawdziwe obrazy PNG z fixtures: blurScore, inkBlur, toTensor (zwykły, pad, sharpen)
    for (const name of ['frac', 'power', 'sqrt-lim']) {
        const im = decodePng(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', name + '.png')));
        const bs = compareBoth(() => F.blurScore(im));
        ok(`blurScore(${name}): różnica < 1e-9`, Math.abs(bs.jsRes - bs.wasmRes) < 1e-9, [bs.jsRes, bs.wasmRes]);

        const ib = compareBoth(() => F.inkBlur(im));
        ok(`inkBlur(${name}): różnica < 1e-9`, Math.abs(ib.jsRes - ib.wasmRes) < 1e-9, [ib.jsRes, ib.wasmRes]);

        const t1 = compareBoth(() => F.toTensor(im));
        const d1 = maxDiffF32(t1.jsRes, t1.wasmRes);
        ok(`toTensor(${name}): max |Δ| < 1e-5`, d1.maxD < 1e-5, d1);

        const t2 = compareBoth(() => F.toTensor(im, { pad: 0.15, sharpen: 0.6, sigma: 1.5 }));
        const d2 = maxDiffF32(t2.jsRes, t2.wasmRes);
        ok(`toTensor(${name}, pad+sharpen): max |Δ| < 1e-5`, d2.maxD < 1e-5, d2);
    }

    // 6. Lokalne fixtury parytetu z Pythonem (jeśli obecne)
    const dir = path.join(__dirname, 'fixtures-local', 'tensors');
    if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.rgba')).sort()) {
            const id = f.slice(0, -5), meta = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
            const img = { data: new Uint8ClampedArray(fs.readFileSync(path.join(dir, f))), width: meta.width, height: meta.height };
            const t = compareBoth(() => F.toTensor(img));
            const diff = maxDiffF32(t.jsRes, t.wasmRes);
            ok(`fixture-local ${id}: JS vs WASM max |Δ| < 1e-5`, diff.maxD < 1e-5, diff);
        }
    }

    console.log(fail ? `❌ formula-image-wasm-parity: ${fail} błędów (${pass} OK)` : `✅ formula-image-wasm-parity: ${pass} OK`);
    process.exit(fail ? 1 : 0);
}

main();
