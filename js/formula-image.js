// @ts-check
(function () {
    'use strict';
    // Obróbka zdjęcia wzoru dla modelu ONNX (kopia preprocess z scripts/formula-onnx/run.py)
    // i dekodowanie tokenów na LaTeX. Czysty JS, bez canvasa: działa w Node i w Workerze.
    // Obraz = { data: Uint8ClampedArray (RGBA), width, height }.

    /** @typedef {{ data: Uint8ClampedArray, width: number, height: number }} Img */

    // ── Opcjonalny silnik Rust/WASM (js/wasm/formula-image.wasm) z pełnym fallbackiem na JS ──
    /** @type {any} */ let wasm = null;
    /** @type {Promise<boolean>|null} */ let wasmPromise = null;
    let useWasm = true;
    const defaultWasmUrl = (typeof document !== 'undefined' && document.currentScript && /** @type {HTMLScriptElement} */ (document.currentScript).src)
        ? new URL('wasm/formula-image.wasm', /** @type {HTMLScriptElement} */ (document.currentScript).src).href
        : './js/wasm/formula-image.wasm';

    /** @returns {boolean} */
    function isWasmReady() { return !!(wasm && useWasm); }

    /** @param {boolean} flag */
    function setUseWasm(flag) { useWasm = !!flag; }

    /** Zwalnia bufory robocze w pamięci WASM (np. po zamknięciu skanera na iOS). */
    function releaseWasm() {
        if (wasm && typeof wasm.wasm_release === 'function') wasm.wasm_release();
    }

    /** Kopiuje piksele RGBA obrazu do reużywanego bufora w pamięci WASM. @param {Img} img */
    function wasmLoad(img) {
        const len = img.width * img.height * 4;
        const ptr = wasm.wasm_input_ptr(len);
        new Uint8Array(wasm.memory.buffer, ptr, len).set(img.data);
        return len;
    }

    /**
     * Ładuje moduł Rust/WASM (w przeglądarce przez fetch/instantiateStreaming, w Node z dysku).
     * Przy każdym błędzie (np. brak SIMD na starszym iOS, brak pliku) cicho zostawia czysty JS.
     * @param {string} [url] @returns {Promise<boolean>}
     */
    function initWasm(url) {
        if (wasm) return Promise.resolve(true);
        if (wasmPromise) return wasmPromise;
        if (typeof WebAssembly === 'undefined') return Promise.resolve(false);
        wasmPromise = (async () => {
            try {
                // Node.js (testy i benchmarki)
                const proc = /** @type {any} */ (globalThis).process;
                if (proc && proc.versions && proc.versions.node && typeof module !== 'undefined' && /** @type {any} */ (module).require) {
                    const req = /** @type {any} */ (module).require;
                    const fs = req('fs');
                    const path = req('path');
                    const file = url || path.join(path.dirname(/** @type {any} */ (module).filename), 'wasm', 'formula-image.wasm');
                    const bytes = fs.readFileSync(file);
                    const inst = await WebAssembly.instantiate(bytes);
                    wasm = inst.instance.exports;
                    return true;
                }
                // Przeglądarka / Web Worker
                const target = url || defaultWasmUrl;
                const resp = await fetch(target);
                if (!resp.ok) return false;
                let inst;
                if (typeof WebAssembly.instantiateStreaming === 'function') {
                    try {
                        inst = await WebAssembly.instantiateStreaming(resp.clone());
                    } catch {
                        inst = await WebAssembly.instantiate(await resp.arrayBuffer());
                    }
                } else {
                    inst = await WebAssembly.instantiate(await resp.arrayBuffer());
                }
                wasm = inst.instance.exports;
                return true;
            } catch {
                wasm = null;
                return false;
            }
        })();
        return wasmPromise;
    }

    /** Jasność 0..255 po rozciągnięciu min–max (jak w run.py), dla każdego piksela. */
    function stretched(img) {
        const n = img.width * img.height, g = new Float64Array(n), d = img.data;
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < n; i++) {
            const v = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
            g[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
        }
        if (hi > lo) for (let i = 0; i < n; i++) g[i] = (g[i] - lo) / (hi - lo) * 255;
        return g;
    }

    /**
     * Tło → białe (model zna ciemny druk na białym papierze): tło szacowane w kafelkach (90. centyl każdego kanału,
     * potem maksimum z sąsiadów, interpolacja dwuliniowa), piksel dzielony przez tło (kartka = 255, ciepłe światło też),
     * na koniec łagodne rozciągnięcie liniowe (czarny i biały punkt z centyli jasności). Bez progowania. Czysty skan zostaje bez zmian.
     * @param {Img} img @returns {Img}
     */
    function whitenBackground(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            const len = wasm.wasm_whiten_background(img.width, img.height);
            const ptr = wasm.wasm_out_u8_ptr();
            const out = new Uint8ClampedArray(len);
            out.set(new Uint8Array(wasm.memory.buffer, ptr, len));
            return { data: out, width: img.width, height: img.height };
        }
        const { width: w, height: h } = img, out = new Uint8ClampedArray(img.data);
        // ciemny motyw (zrzut ekranu): mediana < 110 i jasny ogon dalej od mediany niż ciemny → najpierw negatyw
        const lh = new Uint32Array(256);
        for (let i = 0; i < w * h; i++) lh[Math.round(out[i * 4] * 0.299 + out[i * 4 + 1] * 0.587 + out[i * 4 + 2] * 0.114)]++;
        const q = (/** @type {number} */ f) => { let v = 0; for (let acc = 0; v < 255 && acc + lh[v] < w * h * f; v++) acc += lh[v]; return v; };
        const med = q(0.5), p75 = q(0.75), p1 = q(0.01), p99 = q(0.99);
        // negatyw tylko, gdy >=75% tła jest ciemne i jasny ogon jest rzadkim sygnałem (tusz); połowa kartki w cieniu ma wysokie p75
        if (med < 110 && p75 < 130 && p99 - med > med - p1) for (let i = 0; i < out.length; i++) if ((i & 3) !== 3) out[i] = 255 - out[i];
        const d = new Uint8ClampedArray(out);
        const B = Math.max(8, Math.round(Math.min(w, h) / 3)); // ok. 3 kafelki na wysokość wzoru: tuszu w kafelku zwykle < 10%
        const bw = Math.ceil(w / B), bh = Math.ceil(h / B), step = Math.max(1, Math.floor(B / 24));
        const tile = [0, 1, 2].map(() => new Float32Array(bw * bh)), hist = new Uint32Array(256);
        for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) for (let c = 0; c < 3; c++) {
            hist.fill(0); let n = 0;
            for (let y = by * B; y < Math.min(h, (by + 1) * B); y += step) for (let x = bx * B; x < Math.min(w, (bx + 1) * B); x += step) { hist[d[(y * w + x) * 4 + c]]++; n++; }
            let k = 255, acc = 0;
            while (k > 0 && acc + hist[k] < n * 0.1) acc += hist[k--];
            tile[c][by * bw + bx] = k;
        }
        // sąsiada bierzemy tylko dla kafelka zalanego ciemnym tuszem (jasność < 55) — wspólnie dla wszystkich 3 kanałów (chroni ciemnoniebieski długopis)
        const bg = [new Float32Array(bw * bh), new Float32Array(bw * bh), new Float32Array(bw * bh)];
        const tluma = (/** @type {number} */ idx) => 0.299 * tile[0][idx] + 0.587 * tile[1][idx] + 0.114 * tile[2][idx];
        for (let i = 0; i < bw * bh; i++) {
            let srcIdx = i;
            if (tluma(i) < 55) {
                const bx = i % bw, by = (i / bw) | 0; let bestL = tluma(i);
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const x = bx + dx, y = by + dy;
                    if (x >= 0 && y >= 0 && x < bw && y < bh) {
                        const j = y * bw + x, l = tluma(j);
                        if (l > bestL) { bestL = l; srcIdx = j; }
                    }
                }
            }
            for (let c = 0; c < 3; c++) bg[c][i] = Math.max(32, tile[c][srcIdx]);
        }
        for (let y = 0; y < h; y++) {
            const fy = Math.min(bh - 1, Math.max(0, y / B - 0.5)), y0 = Math.min(Math.floor(fy), Math.max(0, bh - 2)), y1 = Math.min(y0 + 1, bh - 1), ay = fy - y0;
            for (let x = 0; x < w; x++) {
                const fx = Math.min(bw - 1, Math.max(0, x / B - 0.5)), x0 = Math.min(Math.floor(fx), Math.max(0, bw - 2)), x1 = Math.min(x0 + 1, bw - 1), ax = fx - x0;
                const o = (y * w + x) * 4;
                for (let c = 0; c < 3; c++) {
                    const m = bg[c];
                    const b = (m[y0 * bw + x0] * (1 - ax) + m[y0 * bw + x1] * ax) * (1 - ay) + (m[y1 * bw + x0] * (1 - ax) + m[y1 * bw + x1] * ax) * ay;
                    out[o + c] = d[o + c] * 255 / b;
                }
            }
        }
        hist.fill(0);
        for (let i = 0; i < w * h; i++) hist[Math.round(out[i * 4] * 0.299 + out[i * 4 + 1] * 0.587 + out[i * 4 + 2] * 0.114)]++;
        const pct = (/** @type {number} */ q) => { let v = 0, acc = 0; while (v < 255 && acc + hist[v] < w * h * q) acc += hist[v++]; return v; };
        // czarny punkt: 0,5. centyl; biały: 80. centyl (kartka; szum i reszta gradientu), o ile to już jasne tło, nie tusz
        const lo = pct(0.005), pw = pct(0.8), hi = pw >= 180 ? pw : 255;
        if ((lo > 0 || hi < 255) && hi - lo >= 64) for (let i = 0; i < out.length; i++) if ((i & 3) !== 3) out[i] = (out[i] - lo) * 255 / (hi - lo);
        return { data: out, width: w, height: h };
    }

    /**
     * Usuwa tło zeszytu (niebieską kratkę i blade izolowane kropki) bez ruszania ciemnego tuszu, ciemnoniebieskiego
     * długopisu, cienkich strzałek ani ciemnej kropki mnożenia. Czysty biało-czarny obraz wraca bez zmian. Czas O(N).
     * @param {Img} img @returns {Img}
     */
    function cleanPaper(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            const len = wasm.wasm_clean_paper(img.width, img.height);
            if (!len) return img;
            const ptr = wasm.wasm_out_u8_ptr();
            const out = new Uint8ClampedArray(len);
            out.set(new Uint8Array(wasm.memory.buffer, ptr, len));
            return { data: out, width: img.width, height: img.height };
        }
        const { width: w, height: h, data: src } = img, n = w * h;
        const luma = new Uint8Array(n);
        let blueAny = false, paleAny = false, darkAny = false;
        const isBlueGrid = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b, /** @type {number} */ v) =>
            b - r >= 22 && b - g >= 12 && v >= 150 && b >= 185;
        for (let i = 0; i < n; i++) {
            const o = i * 4, r = src[o], g = src[o + 1], b = src[o + 2];
            const v = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
            if (isBlueGrid(r, g, b, v)) { blueAny = true; luma[i] = 255; continue; }
            luma[i] = v;
            if (v < 175) darkAny = true;
            else if (v < 240) paleAny = true;
        }
        if (!blueAny && !paleAny) return img;
        const out = new Uint8ClampedArray(src);
        if (blueAny) {
            for (let i = 0; i < n; i++) {
                const o = i * 4, r = out[o], g = out[o + 1], b = out[o + 2];
                const v = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
                if (isBlueGrid(r, g, b, v)) out[o] = out[o + 1] = out[o + 2] = 255;
            }
        }
        if (paleAny) {
            // separowalne rozszerzenie maski tuszu (< 175) o promień R=2 (chroni antyaliasing i ciemne kropki) +
            // warunek lokalnej izolacji (co najmniej 3 z 4 punktów w odległości D=4 są jasnym tłem >= max(240, v+16)): nie tworzy halo na cieniu
            const R = 2, D = 4, nearX = new Uint8Array(n);
            if (darkAny) {
                for (let y = 0; y < h; y++) {
                    const row = y * w;
                    let run = 0;
                    for (let x = 0; x < Math.min(w, R); x++) if (luma[row + x] < 175) run++;
                    for (let x = 0; x < w; x++) {
                        if (x + R < w && luma[row + x + R] < 175) run++;
                        if (x - R - 1 >= 0 && luma[row + x - R - 1] < 175) run--;
                        if (run > 0) nearX[row + x] = 1;
                    }
                }
            }
            for (let x = 0; x < w; x++) {
                let run = 0;
                if (darkAny) for (let y = 0; y < Math.min(h, R); y++) if (nearX[y * w + x]) run++;
                for (let y = 0; y < h; y++) {
                    if (darkAny) {
                        if (y + R < h && nearX[(y + R) * w + x]) run++;
                        if (y - R - 1 >= 0 && nearX[(y - R - 1) * w + x]) run--;
                    }
                    if (run === 0) {
                        const i = y * w + x, v = luma[i];
                        if (v >= 175 && v < 240) {
                            const thr = v + 16 > 240 ? v + 16 : 240;
                            const up = y >= D ? luma[(y - D) * w + x] : 255;
                            const dn = y + D < h ? luma[(y + D) * w + x] : 255;
                            const lf = x >= D ? luma[y * w + x - D] : 255;
                            const rt = x + D < w ? luma[y * w + x + D] : 255;
                            if ((up >= thr ? 1 : 0) + (dn >= thr ? 1 : 0) + (lf >= thr ? 1 : 0) + (rt >= thr ? 1 : 0) >= 3) {
                                const o = i * 4; out[o] = out[o + 1] = out[o + 2] = 255;
                            }
                        }
                    }
                }
            }
        }
        return { data: out, width: w, height: h };
    }

    /**
     * Prostuje lekko obrócony wycinek wzoru (zakres [-12°, +12°]) przez maksymalizację wariancji rzutowania poziomego tuszu.
     * Obraca dwuliniowo na rozszerzonym białym płótnie (nie ucina wykładników/indeksów) TYLKO gdy szerokość tuszu >= 2 * wysokość,
     * wykryty kąt ma |angle| >= 4° i poprawa wariancji > 8%; prosty druk i lekkie 2–3° wracają bez zmiękczania pikseli.
     * @param {Img} img @returns {{ img: Img, angle: number }}
     */
    function deskew(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            const angle = wasm.wasm_deskew(img.width, img.height);
            if (angle === 0) return { img, angle: 0 };
            const meta = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), 2);
            const w2 = meta[0], h2 = meta[1];
            const len = wasm.wasm_out_u8_len();
            const out = new Uint8ClampedArray(len);
            out.set(new Uint8Array(wasm.memory.buffer, wasm.wasm_out_u8_ptr(), len));
            return { img: { data: out, width: w2, height: h2 }, angle };
        }
        const { width: w, height: h, data: src } = img, g = stretched(img);
        let minx = w, miny = h, maxx = -1, maxy = -1, count = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 175) {
            count++;
            if (x < minx) minx = x; if (x > maxx) maxx = x;
            if (y < miny) miny = y; if (y > maxy) maxy = y;
        }
        const bw = maxx - minx + 1, bh = maxy - miny + 1;
        if (count < 20 || bw < 2 * bh) return { img, angle: 0 };
        const step = Math.max(1, Math.floor(count / 2500));
        const maxPts = Math.ceil(count / step) + 1;
        const xs = new Float32Array(maxPts), ys = new Float32Array(maxPts);
        let n = 0, seen = 0, sx = 0, sy = 0;
        for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) if (g[y * w + x] < 175) {
            if ((seen++ % step) === 0) { xs[n] = x; ys[n] = y; sx += x; sy += y; n++; }
        }
        const mx = sx / n, my = sy / n;
        for (let i = 0; i < n; i++) { xs[i] -= mx; ys[i] -= my; }
        const diag = Math.ceil(Math.hypot(bw, bh)) + 4, bins = new Int32Array(diag * 2 + 1);
        const score = (/** @type {number} */ deg) => {
            const rad = deg * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
            bins.fill(0);
            for (let i = 0; i < n; i++) {
                const b = Math.round(-xs[i] * sa + ys[i] * ca) + diag;
                if (b >= 0 && b < bins.length) bins[b]++;
            }
            let s = 0;
            for (let i = 0; i < bins.length; i++) s += bins[i] * bins[i];
            return s;
        };
        const s0 = score(0);
        let bestA = 0, bestS = s0;
        for (let deg = -12; deg <= 12; deg++) { const s = score(deg); if (s > bestS) { bestS = s; bestA = deg; } }
        const baseA = bestA;
        for (let k = -4; k <= 4; k++) { const d = baseA + k * 0.25, s = score(d); if (s > bestS) { bestS = s; bestA = d; } }
        if (Math.abs(bestA) < 4.0 || bestS <= s0 * 1.08) return { img, angle: 0 };
        const rad = bestA * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad), aca = Math.abs(ca), asa = Math.abs(sa);
        const W2 = Math.ceil(w * aca + h * asa) + 2, H2 = Math.ceil(w * asa + h * aca) + 2;
        const out = new Uint8ClampedArray(W2 * H2 * 4).fill(255);
        const cx = w / 2, cy = h / 2, ox = W2 / 2, oy = H2 / 2;
        for (let y = 0; y < H2; y++) {
            const v = y - oy;
            for (let x = 0; x < W2; x++) {
                const u = x - ox;
                const fx = u * ca - v * sa + cx, fy = u * sa + v * ca + cy;
                const x0 = Math.floor(fx), y0 = Math.floor(fy);
                if (x0 < -1 || y0 < -1 || x0 >= w || y0 >= h) continue;
                const ax = fx - x0, ay = fy - y0, x1 = x0 + 1, y1 = y0 + 1;
                const di = (y * W2 + x) * 4;
                for (let c = 0; c < 3; c++) {
                    const s00 = x0 >= 0 && y0 >= 0 ? src[(y0 * w + x0) * 4 + c] : 255;
                    const s10 = x1 < w && y0 >= 0 ? src[(y0 * w + x1) * 4 + c] : 255;
                    const s01 = x0 >= 0 && y1 < h ? src[(y1 * w + x0) * 4 + c] : 255;
                    const s11 = x1 < w && y1 < h ? src[(y1 * w + x1) * 4 + c] : 255;
                    out[di + c] = (s00 * (1 - ax) + s10 * ax) * (1 - ay) + (s01 * (1 - ax) + s11 * ax) * ay;
                }
            }
        }
        return { img: { data: out, width: W2, height: H2 }, angle: bestA };
    }

    /**
     * Wybiela skrawki sąsiednich wzorów przy górnej i dolnej krawędzi. Skrawek = pas tuszu od krawędzi nie wyższy niż
     * 25% kadru, oddzielony od reszty pustym pasem (żadnego tuszu w całej szerokości) wysokim na co najmniej 8% kadru.
     * Wykładnik albo indeks granicy przy ciasnej ramce stoi obok nawiasu czy „lim”, więc pustego pasa nie ma i zostaje.
     * Pomiar (scripts/formula-onnx/prep.js): każdy skrawek w zestawie 58 wycinków ma taki pas (>= 10%), treść — nie.
     */
    function trimEdgeBlobs(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            wasm.wasm_trim_edge_blobs(img.width, img.height);
            const bounds = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), 2);
            const top = bounds[0], bot = bounds[1], w = img.width, h = img.height;
            const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
            if (top > 0) out.data.fill(255, 0, top * w * 4);
            if (bot > 0) out.data.fill(255, (h - bot) * w * 4, h * w * 4);
            return out;
        }
        const { width: w, height: h } = img, g = stretched(img);
        const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
        const ink = new Uint8Array(h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 200) { ink[y] = 1; break; }
        const maxSliver = 0.25 * h, minGap = Math.max(3, 0.08 * h);
        /** Pas skrawka od krawędzi (liczba wierszy) albo 0. dir 1 = góra, -1 = dół. */
        const cut = (/** @type {number} */ dir) => {
            const row = (/** @type {number} */ i) => (dir === 1 ? i : h - 1 - i);
            let i = 0;
            while (i < h && ink[row(i)]) i++;
            const a = i;
            while (i < h && !ink[row(i)]) i++;
            return a === 0 || a > maxSliver || i - a < minGap || i >= h ? 0 : a; // brak, za wysoki, pas za wąski albo dalej nic
        };
        let top = cut(1), bot = cut(-1);
        // oba cięcia razem nie mogą zjeść wszystkiego: wtedy jedna strona to sam wzór — zostaje wyższy pas, równe = nic nie tniemy
        let rest = false;
        for (let y = top; y < h - bot && !rest; y++) rest = !!ink[y];
        if (!rest) { if (top > bot) top = 0; else if (bot > top) bot = 0; else top = bot = 0; }
        for (let y = 0; y < top; y++) out.data.fill(255, y * w * 4, (y + 1) * w * 4);
        for (let y = h - bot; y < h; y++) out.data.fill(255, y * w * 4, (y + 1) * w * 4);
        return out;
    }

    /**
     * Dwa wzory w ramce (ramka za wysoka na ciasnej stronie): zostaje grupa wierszy tuszu najbliżej środka.
     * Granica między wzorami jak w rowBlocks (pusty pas ≥ 5% wyższego sąsiada, min. 4 px; kreska ułamka łączy szerzej); wewnątrz wzoru
     * przerwy mają 0–3 px (ułamek, lim nad n→∞), więc ułamek się nie rozpada. Liczą się tylko grupy
     * co najmniej w połowie tak wysokie jak najwyższa (drobny skrawek w środku nie wygrywa).
     * Każda linia jako osobny obraz, najbliższa punktu celownika `aimY` (domyślnie środek 0.5) pierwsza
     * (zgłoszenie 2026-11-29: pod celownikiem bywa nagłówek „4. Oblicz…”, więc worker próbuje kolejnych, aż któraś da wzór).
     * @param {Img} img @param {number} [aimY] ułamek wysokości obrazu (0..1), pod którym stał celownik @returns {Img[]}
     */
    function lineCandidates(img, aimY = 0.5) {
        const ay = typeof aimY === 'number' && Number.isFinite(aimY) ? Math.min(1, Math.max(0, aimY)) : 0.5;
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            const cnt = wasm.wasm_line_candidates(img.width, img.height, ay);
            if (!cnt) return [img];
            const ranges = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), cnt * 2);
            const w = img.width, h = img.height, res = [];
            for (let i = 0; i < cnt; i++) {
                const y0 = ranges[i * 2], y1 = ranges[i * 2 + 1];
                const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
                out.data.fill(255, 0, y0 * w * 4);
                out.data.fill(255, y1 * w * 4);
                res.push(out);
            }
            return res;
        }
        const { width: w, height: h } = img;
        // te same reguły co ramka po stuknięciu (rowBlocks: przerwa < 5% wyższego, kreska ułamka osobno). Stary próg 15%
        // sklejał ciasno złożone zadania (zgłoszenie 2026-12-01: (d), (e) i licznik (f) z przerwami ~11% szły jako jedna linia)
        const groups = rowBlocks(inkMask(img), w, h, 0, w), hgt = (/** @type {number[]} */ p) => p[1] - p[0];
        // mały kawałek wewnątrz kadru (licznik „x” nad przechyloną, więc grubą kreską ułamka — pomiar rot6) wraca do
        // bliższego sąsiada po staremu (przerwa < 15% najwyższej); mały przy brzegu kadru to ucięty sąsiedni wzór — osobno
        for (let i = 0; i < groups.length; i++) {
            const g = groups[i], tall = Math.max(...groups.map(hgt));
            if (hgt(g) >= tall / 2 || g[0] <= 1 || g[1] >= h - 1) continue;
            const up = i > 0 ? g[0] - groups[i - 1][1] : Infinity, dn = i < groups.length - 1 ? groups[i + 1][0] - g[1] : Infinity;
            if (Math.min(up, dn) >= Math.max(4, 0.15 * tall)) continue;
            const j = up <= dn ? i - 1 : i + 1;
            groups[j] = [Math.min(groups[j][0], g[0]), Math.max(groups[j][1], g[1])];
            groups.splice(i, 1); i = -1; // od nowa: wysokości się zmieniły
        }
        if (groups.length < 2) return [img];
        const tall = Math.max(...groups.map(hgt));
        const target = ay * h;
        const idist = (/** @type {number[]} */ p) => (target < p[0] ? p[0] - target : target > p[1] ? target - p[1] : 0);
        return groups.filter((p) => p[1] - p[0] >= tall / 2)
            .sort((p, q) => idist(p) - idist(q)
                || Math.abs((p[0] + p[1]) / 2 - target) - Math.abs((q[0] + q[1]) / 2 - target)
                || (q[1] - q[0]) - (p[1] - p[0]))
            .map((best) => {
                const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
                out.data.fill(255, 0, best[0] * w * 4);
                out.data.fill(255, best[1] * w * 4);
                return out;
            });
    }
    // ── Stuknij we wzór (spec 2026-11-30-skaner-stuknij-i-zoom): prostokąt wzoru wokół punktu, z samego obrazu ──
    /** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
    /** Maska tuszu (jasność < 200 po rozciągnięciu); z punktem celownika bez pełnych ciemnych plam (removeSolid)
     * @param {Img} img @param {number} [px] @param {number} [py] */
    function inkMask(img, px, py) {
        const { width: w, height: h } = img, g = stretched(img), m = new Uint8Array(g.length);
        for (let i = 0; i < g.length; i++) m[i] = g[i] < 200 ? 1 : 0;
        // długa cienka pionowa kreska (krawędź karty na zrzucie ekranu, brzeg tabeli) to nie wzór: skleja wiersze kilku
        // wzorów w jeden blok (zgłoszenie 2026-12-01). Kreska wzoru (|x|, nawias) jest krótsza niż 30% okna.
        const L = Math.max(40, Math.round(0.3 * h));
        for (let x = 0; x < w; x++) {
            for (let y = 0; y < h;) {
                if (!m[y * w + x]) { y++; continue; }
                const a = y; while (y < h && m[y * w + x]) y++;
                if (y - a < L) continue;
                const mid = ((a + y) >> 1) * w; let l = x, r = x;
                while (l > 0 && m[mid + l - 1]) l--;
                while (r < w - 1 && m[mid + r + 1]) r++;
                if (r - l <= 4) for (let yy = a; yy < y; yy++) m[yy * w + x] = 0;
            }
        }
        clearPaperLines(m, img);
        if (px !== undefined && py !== undefined) removeSolid(m, w, h, px, py);
        return m;
    }
    /**
     * Kratka w dowolnym kolorze i szare tło w cieniu to nie tusz (zgłoszenia 2026-12-12: szaro-fioletowa kratka pod ciepłym
     * światłem była ciemniejsza od progu maski, więc ramka po stuknięciu brała całą stronę, a podział na linie oddawał
     * 4 wzory naraz). Najpierw test kratki: cienkie jasne kreski powtarzają się co stały odstęp (paperGrid). Tylko na kratce
     * z MASKI (nie z obrazu dla modelu) znika piksel jaśniejszy od połowy drogi tusz→biel, leżący na długim (>= 3% dłuższego
     * boku) poziomym albo pionowym pasie „nie-papieru” (jasność < 240, tolerancja ±1 px na przechył, przerwy do G px), dalej
     * niż 2 px od tuszu. Rdzenie kresek zostają. Bez testu kratki ginęła rozmyta, jasna kreska ułamka na zdjęciu ekranu
     * (klatka 47) — lokalnie wygląda jak kreska kratki. Jasność w liczbach całkowitych jak w Ruście (parytet bit-w-bit).
     * @param {Uint8Array} m @param {Img} img
     */
    function clearPaperLines(m, img) {
        const { width: w, height: h, data: d } = img, n = w * h;
        if (!n) return;
        const L = new Uint8Array(n), hist = new Uint32Array(256);
        for (let i = 0; i < n; i++) { const o = i * 4; L[i] = ((d[o] * 299 + d[o + 1] * 587 + d[o + 2] * 114 + 500) / 1000) | 0; hist[L[i]]++; }
        let p = 0;
        for (let acc = 0; p < 255 && acc + hist[p] < n * 0.005; p++) acc += hist[p];
        const thr = p + ((255 - p) >> 1);
        if (!paperGrid(L, w, h, thr)) return;
        const LMIN = Math.max(20, Math.round(0.03 * Math.max(w, h))), G = Math.max(4, LMIN >> 2);
        const M = new Uint8Array(n), lh = new Uint8Array(n), lv = new Uint8Array(n);
        for (let i = 0; i < n; i++) M[i] = L[i] < 240 ? 1 : 0;
        /** Pasy w jednej linii obrazu: len pikseli, on(k) zajęty, mark(a, b) zaznacza pas [a, b] dłuższy niż LMIN - 1. */
        const runs = (/** @type {number} */ len, /** @type {(k: number) => number} */ on, /** @type {(a: number, b: number) => void} */ mark) => {
            let a = -1, last = -1;
            for (let k = 0; k <= len; k++) {
                if (k < len && on(k)) { if (a < 0) a = k; last = k; continue; }
                if (a >= 0 && (k === len || k - last > G)) { if (last - a + 1 >= LMIN) mark(a, last); a = -1; }
            }
        };
        for (let y = 0; y < h; y++) { // poziomo, z tolerancją wierszy y-1..y+1
            const r0 = Math.max(0, y - 1) * w, r1 = y * w, r2 = Math.min(h - 1, y + 1) * w;
            runs(w, (x) => M[r0 + x] | M[r1 + x] | M[r2 + x], (a, b) => { for (let k = a; k <= b; k++) lh[r1 + k] = 1; });
        }
        for (let x = 0; x < w; x++) { // pionowo, z tolerancją kolumn x-1..x+1
            const c0 = Math.max(0, x - 1), c2 = Math.min(w - 1, x + 1);
            runs(h, (y) => M[y * w + c0] | M[y * w + x] | M[y * w + c2], (a, b) => { for (let k = a; k <= b; k++) lv[k * w + x] = 1; });
        }
        // otoczka tuszu: promień 2 (kwadrat), rozdzielnie — wiersze, potem kolumny; poza nią i jaśniejsze od thr = do usunięcia
        const R = 2, nearX = new Uint8Array(n), del = new Uint8Array(n);
        for (let y = 0; y < h; y++) {
            const row = y * w;
            for (let x = 0, last = -Infinity; x < w + R; x++) {
                if (x < w && L[row + x] < thr) last = x;
                const i = x - R;
                if (i >= 0 && last >= i - R) nearX[row + i] = 1;
            }
        }
        for (let x = 0; x < w; x++) {
            for (let y = 0, last = -Infinity; y < h + R; y++) {
                if (y < h && nearX[y * w + x]) last = y;
                const i = y - R;
                if (i >= 0 && last < i - R && M[i * w + x] && L[i * w + x] >= thr) del[i * w + x] = 1;
            }
        }
        for (let i = 0; i < n; i++) if (del[i] && (lh[i] || lv[i])) m[i] = 0;
    }
    /**
     * Czy to kratka: cienkie jasne kreski (piksel >= thr, ciemniejszy o >= 10 od obu pikseli 5 px dalej w poprzek) liczone
     * w każdym wierszu i kolumnie powtarzają się co stały odstęp (autokorelacja >= 0,6, odstęp >= 16 px). Kratka = oba
     * kierunki z podobnym odstępem (±25%); wąski pasek jednej linijki, w którym drugi kierunek nie mieści 3 okresów, = jeden
     * kierunek. Pomiar 2026-12-12: kratka 0,69–0,93 przy odstępie ~62 px, zdjęcia bez kratki <= 0,68 przy odstępie 8–10 px
     * (faktura liter) albo z niepasującymi odstępami. @param {Uint8Array} L @param {number} w @param {number} h @param {number} thr
     */
    function paperGrid(L, w, h, thr) {
        const T = 5, D = 10, rows = new Float64Array(h), cols = new Float64Array(w);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x, v = L[i];
            if (v < thr) continue;
            if (v + D <= Math.min(y >= T ? L[i - T * w] : 255, y + T < h ? L[i + T * w] : 255)) rows[y]++;
            if (v + D <= Math.min(x >= T ? L[i - T] : 255, x + T < w ? L[i + T] : 255)) cols[x]++;
        }
        /** [siła, odstęp] okresu profilu (znormalizowana autokorelacja): najmniejszy odstęp z siłą >= 85% najlepszej —
         * okres podstawowy, nie jego wielokrotność (równa kratka ma równie mocne 2×, 3×…). @param {Float64Array} a */
        const period = (a) => {
            const len = a.length, smax = Math.floor(len / 2.5); let mean = 0, v0 = 0, best = 0;
            for (let i = 0; i < len; i++) mean += a[i];
            mean /= len;
            for (let i = 0; i < len; i++) v0 += (a[i] - mean) * (a[i] - mean);
            if (!v0 || smax < 8) return [0, 0];
            const r = new Float64Array(smax + 2);
            for (let s = 8; s <= smax; s++) {
                let acc = 0;
                for (let i = 0; i + s < len; i++) acc += (a[i] - mean) * (a[i + s] - mean);
                r[s] = acc / v0 * len / (len - s);
                if (r[s] > best) best = r[s];
            }
            for (let s = 8; s <= smax; s++) if (r[s] >= 0.85 * best && r[s] >= r[s - 1] && (s === smax || r[s] >= r[s + 1])) return [r[s], s];
            return [0, 0];
        };
        const [rr, rs] = period(rows), [cr, cs] = period(cols);
        const okR = rr >= 0.6 && rs >= 16, okC = cr >= 0.6 && cs >= 16;
        return (okR && okC && Math.abs(rs - cs) <= 0.25 * Math.max(rs, cs)) || (okC && h < 3 * cs) || (okR && w < 3 * rs);
    }
    /**
     * Pełne ciemne plamy to nie tusz: czarna ramka ekranu i tkanina pod kartką sklejały się z wzorem w jeden blok
     * (klatka 47, 2026-12-06). Plama = piksel, wokół którego cały kwadrat o boku 6·t+1 jest tuszem (t = mediana grubości
     * pionowych odcinków tuszu, czyli kreski); usuwamy ją razem z otoczką 2× większą (rozmyty brzeg dałby fałszywą „kreskę”).
     * Kreska wzoru (też gruba kreska ułamka, ≤ ~4·t) nigdy nie wypełnia takiego kwadratu. Gdy celownik (px, py) sam leży w strefie
     * plamy, plama jest tłem (zdjęcie ciemnego ekranu bez negatywu, klatka 23: jasny wzór to dziura w „tuszu”) — wtedy nic nie ruszamy.
     * @param {Uint8Array} m @param {number} w @param {number} h @param {number} px @param {number} py
     */
    function removeSolid(m, w, h, px, py) {
        const hist = new Uint32Array(h + 1); let nRuns = 0, maxRun = 0;
        for (let x = 0; x < w; x++) for (let y = 0; y < h;) {
            if (!m[y * w + x]) { y++; continue; }
            const a = y; while (y < h && m[y * w + x]) y++;
            hist[y - a]++; nRuns++; if (y - a > maxRun) maxRun = y - a;
        }
        if (!nRuns) return;
        let t = 0; for (let acc = 0; acc <= nRuns >> 1;) acc += hist[++t];
        const r = Math.max(3, 3 * t);
        if (maxRun < 2 * r + 1) return; // bez tak długiego pionowego odcinka nie ma pełnego kwadratu
        /** Kwadrat rozkładany na dwa przejścia 1D (wiersze, potem kolumny) — ten sam wynik co remove_solid w Rust.
         * erode: 1, gdy cały odcinek [i−rad, i+rad] jest w linii i tuszem; inaczej 1, gdy jest tam choć jeden piksel. */
        const pass = (/** @type {Uint8Array} */ src, /** @type {number} */ rad, /** @type {boolean} */ erode, /** @type {boolean} */ rows) => {
            const o = new Uint8Array(w * h), lines = rows ? h : w, len = rows ? w : h, step = rows ? 1 : w;
            for (let l = 0; l < lines; l++) {
                const base = rows ? l * w : l;
                if (erode) {
                    for (let j = 0, run = 0; j < len; j++) {
                        run = src[base + j * step] ? run + 1 : 0;
                        if (run >= 2 * rad + 1) o[base + (j - rad) * step] = 1;
                    }
                } else {
                    for (let j = 0, last = -Infinity; j < len + rad; j++) { // last = ostatni tusz ≤ j; piksel j − rad widzi go, gdy j − last ≤ 2·rad
                        if (j < len && src[base + j * step]) last = j;
                        const i = j - rad;
                        if (i >= 0 && i < len && last >= i - rad) o[base + i * step] = 1;
                    }
                }
            }
            return o;
        };
        const core = pass(pass(m, r, true, true), r, true, false);
        if (core.indexOf(1) < 0) return;
        const kill = pass(pass(core, 2 * r, false, true), 2 * r, false, false);
        if (kill[Math.min(h - 1, Math.max(0, Math.floor(py))) * w + Math.min(w - 1, Math.max(0, Math.floor(px)))]) return;
        for (let i = 0; i < m.length; i++) if (kill[i]) m[i] = 0;
    }
    /** Bloki wierszy z tuszem w kolumnach [x0, x1): łączone jak w lineCandidates (przerwa < max(4, 15% wyższego)).
     * @param {Uint8Array} m @param {number} w @param {number} h @returns {number[][]} [y0, y1) */
    function rowBlocks(m, w, h, x0, x1, ya = 0, yb = h, k = ROW_K) {
        /** @type {number[][]} */ const raw = [];
        for (let y = ya; y < yb;) {
            let has = false; for (let x = x0; x < x1 && !has; x++) has = !!m[y * w + x];
            if (!has) { y++; continue; }
            const a = y;
            for (; y < yb; y++) { let any = false; for (let x = x0; x < x1 && !any; x++) any = !!m[y * w + x]; if (!any) break; }
            raw.push([a, y]);
        }
        /** szerokość tuszu bloku [a, b) w paśmie [x0, x1) */
        const inkW = (/** @type {number[]} */ q) => {
            let lo = x1, hi = x0 - 1;
            for (let y = q[0]; y < q[1]; y++) for (let x = x0; x < x1; x++) if (m[y * w + x]) { if (x < lo) lo = x; if (x > hi) hi = x; }
            return hi - lo + 1;
        };
        /** Łączna długość kresek ułamka w wierszach [ya2, yb2): poziome odcinki ≥ minLen, cienkie (≤ maxT), bez daszka √
         * (od lewego końca daszka znak √ schodzi w dół przez ≥ 0,4 wysokości; pochylona kreska ułamka kończy się po 1–2 wierszach). */
        const barLen = (/** @type {number} */ ya2, /** @type {number} */ yb2, /** @type {number} */ minLen, /** @type {number} */ maxT, /** @type {number} */ c) => {
            const down = Math.ceil(0.4 * c), back = Math.ceil(0.3 * c);
            const seen = new Uint8Array(x1 - x0); let total = 0;
            for (let y = ya2; y < yb2; y++) for (let x = x0; x < x1;) {
                if (!m[y * w + x]) { x++; continue; }
                const s = x; while (x < x1 && m[y * w + x]) x++;
                if (x - s < minLen) continue;
                const mx = (s + x) >> 1; let t0 = y, t1 = y;
                while (t0 > 0 && m[(t0 - 1) * w + mx]) t0--;
                while (t1 < h - 1 && m[(t1 + 1) * w + mx]) t1++;
                if (t1 - t0 + 1 > maxT) continue;
                let rows = 0;
                for (let yy = t1 + 1; yy <= t1 + down && yy < h; yy++) {
                    let any = false; for (let xx = Math.max(x0, s - back); xx <= Math.min(x1 - 1, s + 2) && !any; xx++) any = !!m[yy * w + xx];
                    if (any) rows++;
                }
                if (rows >= 0.7 * down) continue; // daszek √
                for (let xx = s; xx < x; xx++) if (!seen[xx - x0]) { seen[xx - x0] = 1; total++; }
            }
            return total;
        };
        /** @type {number[][]} */ const out = [];
        raw.forEach((r, i) => {
            const last = out[out.length - 1], prev = raw[i - 1];
            if (!last) { out.push(r.slice()); return; }
            // kreska ułamka łączy licznik z mianownikiem przy większej przerwie (do 0,6 wyższego): kreska ≤ 3 px jako osobny blok
            // albo płaska kreska przy przerwie (dół górnego / góra dolnego bloku), która przykrywa ≥ połowę drugiej strony.
            // Zdjęcia z telefonu (2026-12-06): kreski 4–11 px z „=” w tym samym wierszu i przerwy 4–11 px — ROW_K (5%) je rozcinał
            const hp = prev[1] - prev[0], hr = r[1] - r[0], c = Math.max(hp, hr), reg = Math.max(3, Math.ceil(0.3 * c));
            const minLen = 0.5 * c, maxT = Math.max(3, 0.25 * c);
            const thin = Math.min(hp, hr) <= 3
                || barLen(Math.max(prev[0], prev[1] - reg), prev[1], minLen, maxT, c) >= 0.5 * inkW(r)
                || barLen(r[0], Math.min(r[1], r[0] + reg), minLen, maxT, c) >= 0.5 * inkW(prev);
            const lim = Math.max(4, thin ? 0.6 * c : k * Math.max(last[1] - last[0], r[1] - r[0]));
            if (r[0] - last[1] < lim) last[1] = r[1]; else out.push(r.slice());
        });
        return out;
    }
    /** Czy grupa [x0, xl] kończy się przecinkiem przed przerwą d px: składowa spójna od najniższego tuszu w ostatniej
     * kolumnie jest mała wobec przerwy (≤ 0,4 d; pomiar: przerwa = 3,0–4,5 wysokości przecinka), ma ≥ 3 px szerokości
     * (nie okruch litery na słabym zdjęciu, podręcznik s21: kawałek „x” 2×4 px) i jest wyższa niż szeroka (kropka i „·” są okrągłe).
     * Wynik nie zależy od kolejności zalewania (Rust liczy tak samo): przerwanie = ramka już za duża. */
    function commaEnd(/** @type {Uint8Array} */ m, w, y0, y1, x0, xl, d) {
        let sy = -1; for (let y = y1 - 1; y >= y0 && sy < 0; y--) if (m[y * w + xl]) sy = y;
        if (sy < 0) return false;
        const lim = 0.4 * d, seen = new Set([sy * w + xl]), stack = [sy * w + xl];
        let bx0 = xl, by0 = sy, by1 = sy;
        while (stack.length) {
            const k = /** @type {number} */ (stack.pop()), x = k % w, y = (k - x) / w;
            if (x < bx0) bx0 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
            if (by1 - by0 + 1 > lim || xl - bx0 + 1 > lim) return false;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const X = x + dx, Y = y + dy, q = Y * w + X;
                if (X < x0 || X > xl || Y < y0 || Y >= y1 || !m[q] || seen.has(q)) continue;
                seen.add(q); stack.push(q);
            }
        }
        const cw = xl - bx0 + 1, ch = by1 - by0 + 1;
        return cw >= 3 && ch >= 1.2 * cw;
    }
    /** Grupy kolumn z tuszem w wierszach [y0, y1) linii wysokości lh: rozdziela przerwa > GAP_K·lh, a po przecinku już
     * > COMMA_K·lh (podręcznik 2026-12-14: „dy/dz = 3z²,  dz/dx = −sin x” w linii z ułamkami — przerwa ~0,5 lh) */
    function colGroups(/** @type {Uint8Array} */ m, w, y0, y1, lh) {
        /** @type {number[][]} */ const out = []; let a = -1, end = -1;
        for (let x = 0; x < w; x++) {
            let has = false; for (let y = y0; y < y1 && !has; y++) has = !!m[y * w + x];
            if (!has) continue;
            const d = x - end;
            if (a >= 0 && (d > GAP_K * lh || (d > COMMA_K * lh && commaEnd(m, w, y0, y1, a, end, d)))) { out.push([a, end + 1]); a = -1; }
            if (a < 0) a = x;
            end = x;
        }
        if (a >= 0) out.push([a, end + 1]);
        return out;
    }
    // przerwa rozdzielająca / wysokość bloku. Pomiar na PDF-ie zestawu: przerwy wewnątrz wzoru do ~14 pt przy wzorach
    // 25–40 pt, a etykieta „(f)” tylko ~6 pt od wzoru — etykiety nie odetniemy przerwą (PDF: warstwa tekstu w skanerze,
    // zdjęcia: latex-to-expr); próg ma tylko nie rozrywać wzoru i oddzielać dalekie kolumny
    const GAP_K = 0.6;
    // przerwa po przecinku: osobne wzory w linii (\quad ≈ 0,45–0,58 lh przy ułamkach), a „a, b” we wzorze ma ~0,1–0,2 lh
    const COMMA_K = 0.35;
    // zwykła przerwa w pionie łączy wiersze, gdy < ROW_K × wyższy z nich (kreska ułamka ma własną regułę). Wewnątrz wzoru
    // takich przerw prawie nie ma, a ciasno złożone zadania (granice 6g–6j: wysokie nawiasy) mają przerwy ~10% — 0,15 je sklejało
    const ROW_K = 0.05;
    /** Prostokąt wzoru wokół (px, py) albo null (puste miejsce). @param {Img} img @returns {Rect|null} */
    function findFormulaAt(img, px, py) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            if (!wasm.wasm_find_formula_at(img.width, img.height, px, py)) return null;
            const r = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), 4);
            return { x: r[0], y: r[1], w: r[2], h: r[3] };
        }
        const { width: w, height: h } = img, m = inkMask(img, px, py);
        let xa = Math.max(0, Math.floor(px - 0.25 * w)), xb = Math.min(w, Math.ceil(px + 0.25 * w)), box = null;
        for (let pass = 0; pass < 2; pass++) {
            const bl = rowBlocks(m, w, h, xa, xb);
            let b = bl.find((q) => py >= q[0] && py < q[1]) || null;
            if (!b) { // w przerwie: najbliższy blok, o ile nie dalej niż jego wysokość
                let best = Infinity;
                for (const q of bl) { const d = py < q[0] ? q[0] - py : py - q[1] + 1; if (d < best && d <= q[1] - q[0]) { best = d; b = q; } }
            }
            if (!b) return pass ? box : null;
            const lh = b[1] - b[0], gr = colGroups(m, w, b[0], b[1], lh);
            let g = gr.find((q) => px >= q[0] && px < q[1]) || null;
            if (!g) { let best = Infinity; for (const q of gr) { const d = px < q[0] ? q[0] - px : px - q[1] + 1; if (d < best && d <= 2 * GAP_K * lh) { best = d; g = q; } } }
            if (!g) return pass ? box : null;
            box = { x: g[0], y: b[0], w: g[1] - g[0], h: b[1] - b[0] };
            xa = g[0]; xb = g[1];
        }
        if (!box) return null;
        const mg = Math.max(3, Math.round(0.04 * box.h)), x0 = Math.max(0, box.x - mg), y0 = Math.max(0, box.y - mg);
        return { x: x0, y: y0, w: Math.min(w, box.x + box.w + mg) - x0, h: Math.min(h, box.y + box.h + mg) - y0 };
    }
    /** Odcina etykietę podpunktu („(f)”, „4.”) przy lewym brzegu prostokąta, gdy znamy słowa z warstwy tekstu PDF-u.
     * @param {Rect} r @param {Array<[number, number, number, number, string]>} words [x0, y0, x1, y1, tekst] w tych samych px
     * @returns {Rect} */
    function cutLabel(r, words) {
        let x = r.x;
        for (const [x0, y0, x1, y1, t] of words || []) {
            const cy = (y0 + y1) / 2;
            if (!/^(\(?[a-z]\)|\d+\.)$/.test(t) || cy < r.y || cy > r.y + r.h || x0 > r.x + 0.15 * r.w || x1 <= r.x) continue;
            x = Math.max(x, Math.ceil(x1) + 1);
        }
        return x === r.x || x >= r.x + r.w ? r : { x, y: r.y, w: r.x + r.w - x, h: r.h };
    }
    /** Fallback dla zdjęć bez warstwy tekstu PDF: jeśli przy lewym brzegu obrazu stoi krótka, oddzielona przerwą
     * etykieta podpunktu (np. „(a)”, „a)”, „(d)”, „1.”), wybiela ją i zwraca nowy obraz; inaczej null.
     * Wołane w workerze, gdy odczyt pełnej linii zwrócił błąd albo zaczyna się od etykiety.
     * @param {Img} img @param {number} [labelH] najszersza etykieta w wysokościach linii (numer „6.106.” z podręcznika ~2,4)
     * @returns {Img|null} */
    function stripLeftLabel(img, labelH = 1.5) {
        const { width: w, height: h } = img;
        if (w < 20 || h < 8) return null;
        const g = stretched(img);
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 200) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < 0) return null;
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bw < 2.2 * bh) return null;
        const col = new Uint8Array(bw);
        for (let x = 0; x < bw; x++) {
            for (let y = y0; y <= y1; y++) if (g[y * w + x0 + x] < 200) { col[x] = 1; break; }
        }
        const gapMin = Math.max(4, Math.round(0.14 * bh));
        const maxLabelW = Math.min(Math.round(0.28 * bw), Math.round(labelH * bh));
        let cutEnd = -1;
        for (let x = 0; x < bw;) {
            while (x < bw && col[x]) x++;
            const gs = x;
            while (x < bw && !col[x]) x++;
            const ge = x;
            if (gs > maxLabelW) break;
            if (ge < bw && gs >= 3 && ge - gs >= gapMin) { cutEnd = x0 + ge; break; }
        }
        if (cutEnd < 0) return null;
        const restW = x1 + 1 - cutEnd;
        if (restW < 0.55 * bw || restW < 1.5 * bh) return null;
        const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
        for (let y = 0; y < h; y++) {
            const row = y * w * 4;
            out.data.fill(255, row, row + cutEnd * 4);
        }
        return out;
    }
    /** Odróżnia numer listy „5. 2x²” / „12. x+1” od ułamka dziesiętnego „5.2x²” po geometrii przerw wokół kropki
     * (kiedy model OCR zgubił spację \\ i skleił numer z pierwszą cyfrą wzoru). Wybiela numer przy wyraźnej przerwie
     * listy po kropce (≥ 0,42× wys. cyfry i ≥ 1,8× przerwa przed kropką — kalibrowane też na ręcznych ułamkach HME100K);
     * w przeciwnym razie null. Nie mutuje wejścia.
     * @param {Img} img @param {number} [digitsLen] liczba cyfr numeru przed kropką (1 lub 2) @returns {Img|null} */
    function stripLeadingNumLabel(img, digitsLen = 1) {
        const { width: w, height: h } = img;
        if (w < 20 || h < 8 || digitsLen < 1 || digitsLen > 2) return null;
        const g = stretched(img);
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 200) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < 0) return null;
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bw < 2 * bh) return null;
        /** @type {Array<{x0:number,x1:number,w:number,ymin:number,ymax:number,h:number}>} */ const segs = [];
        const need = digitsLen + 3;
        for (let x = 0; x < bw && segs.length < need;) {
            let ymin = bh, ymax = -1;
            for (let y = 0; y < bh; y++) if (g[(y0 + y) * w + x0 + x] < 200) { if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
            if (ymax < 0) { x++; continue; }
            const sx0 = x; x++;
            while (x < bw) {
                let any = false;
                for (let y = 0; y < bh; y++) if (g[(y0 + y) * w + x0 + x] < 200) { any = true; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
                if (!any) break;
                x++;
            }
            segs.push({ x0: sx0, x1: x, w: x - sx0, ymin, ymax, h: ymax - ymin + 1 });
        }
        if (segs.length < 2) return null;
        let cutEnd = -1;
        // Wariant A: osobna kropka przy podstawie po cyfrze/cyfrach numeru + wyraźnie większa przerwa po niej niż przed nią
        for (let d = 1; d <= Math.min(digitsLen, segs.length - 2); d++) {
            const prev = segs[d - 1], dot = segs[d], next = segs[d + 1], dh = prev.h;
            if (dot.h <= 0.45 * dh && dot.w <= 0.6 * dh && dot.ymin >= prev.ymin + 0.45 * dh) {
                const gBefore = dot.x0 - prev.x1, gAfter = next.x0 - dot.x1;
                if (gAfter >= 0.42 * dh && gAfter >= 1.8 * Math.max(gBefore, 2)) { cutEnd = x0 + next.x0; break; }
            }
        }
        // Wariant B: cyfra sklejona z kropką w jeden szeroki blok (np. „2.”) + szeroka przerwa listy
        if (cutEnd < 0 && digitsLen === 1) {
            const s0 = segs[0], s1 = segs[1];
            if (s0.w >= 0.7 * s0.h && (s1.x0 - s0.x1) >= 0.60 * s0.h) cutEnd = x0 + s1.x0;
        }
        if (cutEnd < 0 || cutEnd - x0 > 0.30 * bw || x1 + 1 - cutEnd < 0.55 * bw) return null;
        const out = { data: new Uint8ClampedArray(img.data), width: w, height: h };
        for (let y = 0; y < h; y++) {
            const row = y * w * 4;
            out.data.fill(255, row, row + cutEnd * 4);
        }
        return out;
    }
    /** Wszystkie grupy tuszu na stronie (od góry) według tych samych reguł co stuknięcie. Tekst (nagłówki zadań)
     * odsiewa skaner warstwą tekstu PDF-u; na zdjęciu zostaje wszystko. @param {Img} img @returns {Rect[]} */
    function findAllFormulas(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            const cnt = wasm.wasm_find_all_formulas(img.width, img.height);
            const r = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), cnt * 4);
            const out = [];
            for (let i = 0; i < cnt; i++) {
                const o = i * 4;
                out.push({ x: r[o], y: r[o + 1], w: r[o + 2], h: r[o + 3] });
            }
            return out;
        }
        const { width: w, height: h } = img, m = inkMask(img), out = [];
        for (const b of rowBlocks(m, w, h, 0, w)) {
            for (const g of colGroups(m, w, b[0], b[1], b[1] - b[0])) {
                const rb = rowBlocks(m, w, h, g[0], g[1], b[0], b[1]);
                if (!rb.length) continue;
                const y0 = rb[0][0], y1 = rb[rb.length - 1][1];
                const mg = Math.max(3, Math.round(0.04 * (y1 - y0))), x0 = Math.max(0, g[0] - mg), yy = Math.max(0, y0 - mg);
                out.push({ x: x0, y: yy, w: Math.min(w, g[1] + mg) - x0, h: Math.min(h, y1 + mg) - yy });
            }
        }
        return out.sort((p, q) => p.y - q.y || p.x - q.x);
    }

    /** Które boki prostokąta leżą na brzegu obrazu (findFormulaAt przycina margines do obrazu, więc tusz przy brzegu daje 0/w).
     * @param {Rect} r @param {number} w @param {number} h */
    function edgeCut(r, w, h) { return { l: r.x <= 1, t: r.y <= 1, r: r.x + r.w >= w - 1, b: r.y + r.h >= h - 1 }; }

    /** Dwa wzory w ramce: zostaje środkowy. @param {Img} img @returns {Img} */
    function keepCentralLine(img) { return lineCandidates(img)[0]; }

    /** @param {number} x */ function triangle(x) { x = Math.abs(x); return x < 1 ? 1 - x : 0; }
    /** @param {number} x */ function cubic(x) { // Pillow: a = -0.5
        x = Math.abs(x);
        if (x < 1) return ((1.5 * x - 2.5) * x) * x + 1;
        if (x < 2) return (((-0.5 * x + 2.5) * x) - 4) * x + 2;
        return 0;
    }

    /** Jedna oś resamplingu jak w Pillow (podpora rośnie ze skalą przy zmniejszaniu, wynik zaokrąglony do 0..255). */
    function pass(src, sw, sh, dstLen, horizontal, filter, support) {
        const inLen = horizontal ? sw : sh, scale = inLen / dstLen, fs = Math.max(scale, 1), sup = support * fs;
        const outW = horizontal ? dstLen : sw, outH = horizontal ? sh : dstLen;
        const out = new Uint8ClampedArray(outW * outH);
        const lines = horizontal ? sh : sw;
        for (let o = 0; o < dstLen; o++) {
            const c = (o + 0.5) * scale;
            const lo = Math.max(Math.trunc(c - sup + 0.5), 0), hi = Math.min(Math.trunc(c + sup + 0.5), inLen);
            const wts = [];
            let sum = 0;
            for (let k = lo; k < hi; k++) { const v = filter((k - c + 0.5) / fs); wts.push(v); sum += v; }
            for (let l = 0; l < lines; l++) {
                let acc = 0;
                for (let k = lo; k < hi; k++) acc += wts[k - lo] * src[horizontal ? l * sw + k : k * sw + l];
                acc /= sum;
                out[horizontal ? l * outW + o : o * outW + l] = acc; // Uint8ClampedArray zaokrągla do najbliższej
            }
        }
        return out;
    }

    /** @returns {{ d: Uint8ClampedArray, w: number, h: number }} */
    function resample(d, w, h, nw, nh, filter, support) {
        let cur = d, cw = w, ch = h;
        if (nw !== cw) { cur = pass(cur, cw, ch, nw, true, filter, support); cw = nw; }
        if (nh !== ch) { cur = pass(cur, cw, ch, nh, false, filter, support); ch = nh; }
        return { d: cur, w: cw, h: ch };
    }

    /**
     * Obraz → tensor 1x1xSxS: przycięcie marginesu, krótszy bok do S (bilinear), ograniczenie dłuższego do S
     * (thumbnail, bicubic), wyśrodkowanie na czarnym tle, (v/255 − mean)/std.
     * @param {Img} img @param {{ size?: number, mean?: number, std?: number, pad?: number, sharpen?: number, sigma?: number }} [opt]
     */
    function toTensor(img, opt) {
        const size = (opt && opt.size) || 384, mean = (opt && opt.mean) || 0.7931, std = (opt && opt.std) || 0.1738;
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            const pad = (opt && opt.pad) || 0;
            const sharpen = (opt && opt.sharpen) || 0;
            const sigma = (opt && opt.sigma) || 1.5;
            wasmLoad(img);
            const len = wasm.wasm_to_tensor(img.width, img.height, size, mean, std, pad, sharpen, sigma);
            const out = new Float32Array(len);
            out.set(new Float32Array(wasm.memory.buffer, wasm.wasm_out_f32_ptr(), len));
            return out;
        }
        let { width: w, height: h } = img;
        const gs = stretched(img);
        let x0 = 0, y0 = 0, x1 = w, y1 = h;
        let any = false;
        { let minx = w, miny = h, maxx = -1, maxy = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (gs[y * w + x] < 200) {
              any = true; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
          }
          if (any) { x0 = minx; y0 = miny; x1 = maxx + 1; y1 = maxy + 1; } }
        const cw = x1 - x0, ch = y1 - y0, g = new Uint8ClampedArray(cw * ch);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
            const i = ((y + y0) * w + x + x0) * 4, p = img.data;
            // wagi „odwrócone” celowo: PaddleX czyta RGB i stosuje cv2 BGR2GRAY na tablicy RGB (jak run.py)
            g[y * cw + x] = p[i] * 0.114 + p[i + 1] * 0.587 + p[i + 2] * 0.299;
        }
        let nw, nh;
        if (cw <= ch) { nw = size; nh = Math.trunc(size * ch / cw); } else { nw = Math.trunc(size * cw / ch); nh = size; }
        let r = resample(g, cw, ch, nw, nh, triangle, 1);
        // thumbnail((size,size)): proporcje zachowane, zaokrąglenie jak w Pillow
        if (r.w > size || r.h > size) {
            const aspect = r.w / r.h;
            let tw = size, th = size;
            const rnd = (/** @type {number} */ n, /** @type {(n:number)=>number} */ key) =>
                Math.max(key(Math.floor(n)) <= key(Math.ceil(n)) ? Math.floor(n) : Math.ceil(n), 1);
            if (size / size >= aspect) tw = rnd(size * aspect, n => Math.abs(aspect - n / size));
            else th = rnd(size / aspect, n => (n === 0 ? 0 : Math.abs(aspect - size / n)));
            r = resample(r.d, r.w, r.h, tw, th, cubic, 2);
        }
        const sharpen = (opt && opt.sharpen) || 0;
        if (sharpen > 0) r = { ...r, d: unsharp(r.d, r.w, r.h, (opt && opt.sigma) || 1.5, sharpen) };
        // ponowny odczyt (pad > 0): wzór mniejszy na tym samym płótnie — inny obraz, inne potknięcia modelu
        const pad = (opt && opt.pad) || 0;
        if (pad > 0) r = resample(r.d, r.w, r.h, Math.max(1, Math.round(r.w * (1 - pad))), Math.max(1, Math.round(r.h * (1 - pad))), triangle, 1);
        const out = new Float32Array(size * size).fill((0 - mean) / std);
        const ox = ((size - r.w) / 2) | 0, oy = ((size - r.h) / 2) | 0;
        for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) out[(y + oy) * size + x + ox] = (r.d[y * r.w + x] / 255 - mean) / std;
        return out;
    }

    /** Maska wyostrzająca na szarości: v + amount·(v − gauss(v, sigma)). @param {Uint8ClampedArray} d */
    function unsharp(d, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ sigma, /** @type {number} */ amount) {
        const R = Math.ceil(sigma * 3), k = new Float64Array(2 * R + 1);
        let ks = 0;
        for (let i = -R; i <= R; i++) { k[i + R] = Math.exp(-(i * i) / (2 * sigma * sigma)); ks += k[i + R]; }
        for (let i = 0; i < k.length; i++) k[i] /= ks;
        const t = new Float64Array(w * h), b = new Float64Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -R; i <= R; i++) s += k[i + R] * d[y * w + Math.min(w - 1, Math.max(0, x + i))]; t[y * w + x] = s; }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -R; i <= R; i++) s += k[i + R] * t[Math.min(h - 1, Math.max(0, y + i)) * w + x]; b[y * w + x] = s; }
        const out = new Uint8ClampedArray(w * h);
        for (let i = 0; i < out.length; i++) out[i] = d[i] + amount * (d[i] - b[i]);
        return out;
    }

    /** Id tokenów (number[], bigint[] lub BigInt64Array) → LaTeX: do pierwszego eosId, bez id < 4, sklejone bez separatora, „Ġ” → spacja. */
    function decodeTokens(ids, vocab, eosId) {
        const eos = eosId === undefined ? 2 : eosId, out = [];
        // onnxruntime-web zwraca int64 jako BigInt
        for (const raw of ids) { const id = Number(raw); if (id === eos) break; if (id > 3) out.push(vocab[id]); }
        return out.join('').replace(/Ġ/g, ' ');
    }

    /** Ostrość: wariancja laplasjanu 3x3 na jasności zmniejszonej kopii (dłuższy bok <= 512). Niska = rozmazane. */
    function blurScore(/** @type {Img} */ img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            return wasm.wasm_blur_score(img.width, img.height);
        }
        const k = Math.min(1, 512 / Math.max(img.width, img.height));
        const w = Math.max(3, Math.round(img.width * k)), h = Math.max(3, Math.round(img.height * k)), g = new Float64Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // średnia z komórki źródła
            const x0 = Math.floor(x * img.width / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * img.width / w));
            const y0 = Math.floor(y * img.height / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * img.height / h));
            let s = 0, n = 0;
            for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * img.width + xx) * 4; s += 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]; n++; }
            g[y * w + x] = s / n;
        }
        let sum = 0, sq = 0, n = 0;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            const i = y * w + x, l = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i];
            sum += l; sq += l * l; n++;
        }
        return sq / n - (sum / n) * (sum / n);
    }

    /** Próg: frac.png ma ok. 4170, z rozmyciem Gaussa sigma=1 ok. 350, sigma=2 ok. 45, sigma=3 ok. 10. */
    const BLUR_MIN = 100;

    /** Prostokąt tuszu (jasność < 200 po rozciągnięciu) albo null. @param {Img} img */
    function inkBox(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            if (!wasm.wasm_ink_box(img.width, img.height)) return null;
            const r = new Int32Array(wasm.memory.buffer, wasm.wasm_out_i32_ptr(), 4);
            return { x: r[0], y: r[1], w: r[2], h: r[3] };
        }
        const { width: w, height: h } = img, g = stretched(img);
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 200) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }

    /** Ostrość samego prostokąta tuszu (bez białego marginesu, który zaniża wynik). @param {Img} img */
    function inkBlur(img) {
        if (wasm && useWasm && img.width > 0 && img.height > 0) {
            wasmLoad(img);
            return wasm.wasm_ink_blur(img.width, img.height);
        }
        const b = inkBox(img);
        if (!b) return Infinity;
        const out = new Uint8ClampedArray(b.w * b.h * 4);
        for (let y = 0; y < b.h; y++) out.set(img.data.subarray(((b.y + y) * img.width + b.x) * 4, ((b.y + y) * img.width + b.x + b.w) * 4), y * b.w * 4);
        return blurScore({ data: out, width: b.w, height: b.h });
    }

    // Słaby wycinek (warstwa 2): ostre zdjęcia z aparatu (iPhone 1080p) mają przez antyaliasing optyki i większą skalę
    // inkBlur ~800–4800 (PDF 2x: 5394–7761), podczas gdy rozmyte (blur σ≥1,5 / down2+blur1 / 2x+blur1,5) spadają do 40–440.
    // Dawne progi 5500/1000 (kalibrowane tylko na PDF 2x) dawały fałszywe „Obraz słaby” na niemal każdym ostrym zdjęciu z √.
    const WEAK_BLUR = 700, WEAK_HARD = 500;
    // Wyostrzenie wycinków z inkBlur < WEAK_HARD (pomiar degrade-bench 2026-12-02, dobre z 58): blur15 31→38, down3 18→22,
    // phone/blur08 bez zmian, 0 cicho złych. Szersze (< WEAK_BLUR) albo mocniejsze (amount 1) psuło phone 53→50 (szum + JPEG).
    const SHARPEN = { sharpen: 0.6, sigma: 1.5 };
    /**
     * Pewny odczyt słabego wycinka, któremu nie wolno ufać: bardzo rozmyty (cyfry i stopnie pierwiastków giną) albo słaby
     * z „sqrt” (model gubi mały stopień ∛/∜ i czyta zwykły pierwiastek). Pomiar: zgodność drugiego odczytu nie łapie tych
     * pomyłek (model myli się tak samo), a ta reguła łapie wszystkie bez straty na czystych.
     * @param {number} blur inkBlur wycinka @param {string} expr @returns {boolean}
     */
    function weakSuspect(blur, expr) { return blur < WEAK_HARD || (blur < WEAK_BLUR && /sqrt/.test(expr)); }

    const API = { initWasm: initWasm, isWasmReady: isWasmReady, setUseWasm: setUseWasm, releaseWasm: releaseWasm, blurScore: blurScore, BLUR_MIN: BLUR_MIN, inkBlur: inkBlur, weakSuspect: weakSuspect, WEAK_BLUR: WEAK_BLUR, WEAK_HARD: WEAK_HARD, SHARPEN: SHARPEN, inkBox: inkBox, whitenBackground: whitenBackground, cleanPaper: cleanPaper, deskew: deskew, trimEdgeBlobs: trimEdgeBlobs, keepCentralLine: keepCentralLine, lineCandidates: lineCandidates, toTensor: toTensor, decodeTokens: decodeTokens, findFormulaAt: findFormulaAt, edgeCut: edgeCut, findAllFormulas: findAllFormulas, cutLabel: cutLabel, stripLeftLabel: stripLeftLabel, stripLeadingNumLabel: stripLeadingNumLabel };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_FIMG = API; // w Workerze nie ma window
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    // W przeglądarce zacznij ładować lekki moduł WASM w tle (formula-image.js ładuje się dopiero po otwarciu Skanera)
    if (typeof window !== 'undefined' && typeof fetch === 'function') initWasm();
})();
