// @ts-check
(function () {
    'use strict';
    // Cienki łącznik JS do silnika obróbki zdjęć w Rust/WASM (rust/formula-image -> js/wasm/formula-image.wasm)
    // oraz drobne funkcje nieobrazowe (dekodowanie tokenów, etykiety z warstwy tekstu PDF, progi ostrości).
    // Obraz = { data: Uint8ClampedArray (RGBA), width, height }.

    /** @typedef {{ data: Uint8ClampedArray, width: number, height: number }} Img */
    /** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

    // ── Ładowanie i bufory silnika Rust/WASM ──
    /** @type {any} */ let wasm = null;
    /** @type {Promise<boolean>|null} */ let wasmPromise = null;
    const defaultWasmUrl = (typeof document !== 'undefined' && document.currentScript && /** @type {HTMLScriptElement} */ (document.currentScript).src)
        ? new URL('wasm/formula-image.wasm', /** @type {HTMLScriptElement} */ (document.currentScript).src).href
        : './js/wasm/formula-image.wasm';

    /** @returns {boolean} */
    function isWasmReady() { return !!wasm; }

    /** Zwalnia bufory robocze w pamięci WASM (np. po zamknięciu skanera na iOS). */
    function releaseWasm() {
        if (wasm && typeof wasm.wasm_release === 'function') wasm.wasm_release();
    }

    /** Zwraca gotowe eksporty WASM lub rzuca czytelny błąd, jeśli silnik nie został załadowany. */
    function requireWasm() {
        if (!wasm) throw new Error('Silnik obrazu (formula-image.wasm) nie jest jeszcze załadowany.');
        return wasm;
    }

    /** Kopiuje piksele RGBA obrazu do reużywanego bufora w pamięci WASM i zwraca eksporty WASM. @param {Img} img */
    function wasmLoad(img) {
        const w = requireWasm();
        const len = img.width * img.height * 4;
        const ptr = w.wasm_input_ptr(len);
        new Uint8Array(w.memory.buffer, ptr, len).set(img.data);
        return w;
    }

    /** Ładuje moduł WASM synchronicznie w Node.js (testy i skrypty CLI). @param {string} [file] @returns {boolean} */
    function loadWasmSync(file) {
        if (wasm) return true;
        const proc = /** @type {any} */ (globalThis).process;
        if (!(proc && proc.versions && proc.versions.node && typeof module !== 'undefined' && /** @type {any} */ (module).require)) {
            return false;
        }
        const req = /** @type {any} */ (module).require;
        const fs = req('fs');
        const path = req('path');
        const target = file || path.join(path.dirname(/** @type {any} */ (module).filename), 'wasm', 'formula-image.wasm');
        const bytes = fs.readFileSync(target);
        wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
        return true;
    }

    /**
     * Ładuje moduł Rust/WASM (w przeglądarce i Workerze przez fetch/instantiateStreaming, w Node z dysku).
     * Przy błędzie czyści zapamiętaną obietnicę, aby kolejna próba mogła pobrać plik ponownie.
     * @param {string} [url] @returns {Promise<boolean>}
     */
    function initWasm(url) {
        if (wasm) return Promise.resolve(true);
        if (wasmPromise) return wasmPromise;
        if (typeof WebAssembly === 'undefined') return Promise.resolve(false);
        /** @type {Promise<boolean>} */
        let pending;
        pending = (async () => {
            try {
                if (loadWasmSync(url)) return true;
                const target = url || defaultWasmUrl;
                const resp = await fetch(target);
                if (!resp.ok) {
                    if (wasmPromise === pending) wasmPromise = null;
                    return false;
                }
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
                if (wasmPromise === pending) wasmPromise = null;
                return false;
            }
        })();
        wasmPromise = pending;
        return pending;
    }

    // ── Obróbka obrazu i wykrywanie ramek (implementacja w rust/formula-image/src/lib.rs) ──

    /** Wyrównuje tło do białego (kafelki 90. centyla + interpolacja dwuliniowa + łagodne rozciągnięcie). @param {Img} img @returns {Img} */
    function whitenBackground(img) {
        if (img.width <= 0 || img.height <= 0) return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
        const w = wasmLoad(img);
        const len = w.wasm_whiten_background(img.width, img.height);
        const out = new Uint8ClampedArray(len);
        out.set(new Uint8Array(w.memory.buffer, w.wasm_out_u8_ptr(), len));
        return { data: out, width: img.width, height: img.height };
    }

    /**
     * Jasny napis na ciemnym ekranie, którego whitenBackground nie odwróci: w ciasnej ramce litery zajmują ponad ćwierć
     * pola i histogram samego wycinka wygląda jak kartka. O tle decyduje otoczenie ramki: pas o szerokości jej wysokości,
     * cały w obrazie i ciemny. Jasna karta na ciemnej stronie i światło na kartce zwykle wchodzą w ten pas, a gdy mieszczą się
     * w ramce w całości, odsiewa je kształt: litery to wiele rzadkich plam, karta, kafelki i światło to duże pełne pola.
     * @param {Img} img @param {Rect} box ramka w pikselach `img`, razem z otoczeniem @returns {boolean}
     */
    function lightOnDark(img, box) {
        const k = box.h, d = img.data, x1 = box.x + box.w, y1 = box.y + box.h;
        if (box.x < k || box.y < k || x1 + k > img.width || y1 + k > img.height) return false;
        const inner = new Uint32Array(256), ring = new Uint32Array(256);
        for (let y = box.y - k; y < y1 + k; y++) for (let x = box.x - k; x < x1 + k; x++) {
            const i = (y * img.width + x) * 4, l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
            (x >= box.x && x < x1 && y >= box.y && y < y1 ? inner : ring)[l]++;
        }
        const at = (/** @type {Uint32Array} */ h, /** @type {number} */ p) => {
            const n = h.reduce((a, b) => a + b, 0) * p;
            let v = 0, sum = 0; while (v < 255 && sum + h[v] < n) sum += h[v++];
            return v;
        };
        const med = at(inner, 0.5), top = at(inner, 0.99);
        return med < 110 && top - med > med - at(inner, 0.01) && at(inner, 0.75) >= 130 && at(ring, 0.9) < 130
            && looksLikeText(img, box, (med + top) / 2);
    }

    /**
     * Czy jasne miejsca ramki (jasność >= t) to pismo: największa spójna plama ma mniej niż 0,6 światła (litery do 0,57,
     * karta i plama światła od 0,83), a światło wypełnia mniej niż 0,45 swojego obrysu (litery do 0,39, kafelki od 0,60).
     * @param {Img} img @param {Rect} box @param {number} t @returns {boolean}
     */
    function looksLikeText(img, box, t) {
        const { w, h } = box, d = img.data, on = new Uint8Array(w * h), cols = new Uint32Array(w), rows = new Uint32Array(h);
        let light = 0, biggest = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = ((y + box.y) * img.width + x + box.x) * 4;
            if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= t) { on[y * w + x] = 1; cols[x]++; rows[y]++; light++; }
        }
        const stack = new Int32Array(light);
        for (let k = 0; k < on.length; k++) {
            if (!on[k]) continue;
            let n = 1, size = 0;
            stack[0] = k; on[k] = 0;
            while (n) {
                const p = stack[--n], x = p % w; size++;
                if (x > 0 && on[p - 1]) { on[p - 1] = 0; stack[n++] = p - 1; }
                if (x < w - 1 && on[p + 1]) { on[p + 1] = 0; stack[n++] = p + 1; }
                if (p >= w && on[p - w]) { on[p - w] = 0; stack[n++] = p - w; }
                if (p + w < on.length && on[p + w]) { on[p + w] = 0; stack[n++] = p + w; }
            }
            biggest = Math.max(biggest, size);
        }
        // obrys bez skrajnych 2% światła z każdej strony: pojedyncze jasne kropki go nie rozciągają
        const span = (/** @type {Uint32Array} */ a) => {
            let i = 0, j = a.length - 1;
            for (let sum = a[0]; sum * 50 < light && i < j; sum += a[i]) i++;
            for (let sum = a[j]; sum * 50 < light && j > i; sum += a[j]) j--;
            return j - i + 1;
        };
        return biggest < 0.6 * light && light < 0.45 * span(cols) * span(rows);
    }

    /**
     * Krawędź karty, panelu albo tabeli przy pierwszym lub ostatnim znaku ramki: model czyta ją jako „1”, „|” albo nawias,
     * a ramka potrafi zgubić znak, który przy niej stoi. Szuka długich prostych linii wyższych niż wzór (żaden znak ani |x| nie wychodzi
     * ponad ramkę i pod nią); linie w środku wzoru albo gęste i blade to kratka zeszytu. Niczego nie zmienia w obrazie.
     * Progi z pomiaru 2026-12-25 (sceny z krawędzią i 838 zwykłych zdjęć).
     * @param {Img} img ramka z otoczeniem @param {Rect} box ramka w pikselach `img`
     * @returns {Rect|null} null = nie ma krawędzi; inaczej część ramki bez krawędzi (cała ramka, gdy nie ma czego odciąć)
     */
    function edgeNear(img, box) {
        const { data: p, width: w, height: h } = img, H = box.h, bx0 = Math.max(2, box.x), bx1 = Math.min(w - 2, box.x + box.w), by1 = box.y + H, ext = Math.max(4, Math.round(0.15 * H));
        // bez zapasu obrazu nad i pod ramką |, [ i 1 z ciasnego zrzutu wyglądają jak linia wyższa niż wzór
        if (!(H >= 8 && bx1 - bx0 >= 8 && box.y >= ext && by1 + ext < h)) return null;
        const g = new Float32Array(w * h);
        for (let i = 0; i < g.length; i++) g[i] = 0.299 * p[4 * i] + 0.587 * p[4 * i + 1] + 0.114 * p[4 * i + 2];
        const seen = new Float32Array(Math.ceil((by1 - box.y) / 2) * Math.ceil((bx1 - bx0) / 2));
        let k = 0;
        for (let y = box.y; y < by1; y += 2) for (let x = bx0; x < bx1; x += 2) seen[k++] = g[y * w + x];
        seen.sort();
        const span = seen[Math.floor(k * 0.98)] - seen[Math.floor(k * 0.02)], T = Math.max(10, 0.15 * span), wide = Math.max(6, Math.round(0.06 * H));
        const dx = (/** @type {number} */ x, /** @type {number} */ y) => x < 2 || x >= w - 2 ? 0 : g[y * w + x + 2] - g[y * w + x - 2];
        const inked = (/** @type {number} */ x, /** @type {number} */ ya, /** @type {number} */ yb, t = T) => {
            let n = 0;
            for (let y = ya; y < yb; y++) if (Math.abs(dx(x, y)) >= t && ++n > 2) return true;
            return false;
        };

        /** Proste linie ciągłe od wiersza ya do yb. step: po obu stronach inna jasność (brzeg karty); bez tego kreska albo kratka (pale: blada). */
        const lines = (/** @type {number} */ ya, /** @type {number} */ yb) => {
            const ym = (ya + yb) >> 1, n = yb - ya + 1, off = Math.max(5, Math.round(0.1 * H));
            /** @type {{ x: number, a: number, s: number, v: number, step: boolean }[]} */ const out = [];
            for (const s of [1, -1]) for (let x0 = 2; x0 < w - 2; x0++) {
                const v0 = s * dx(x0, ym);
                if (v0 < T || v0 < s * dx(x0 - 1, ym) || v0 <= s * dx(x0 + 1, ym)) continue;
                let N = 0, sy = 0, sx = 0, syy = 0, sxy = 0, sxx = 0, sv = 0, miss = 0;
                for (const dir of [-1, 1]) for (let y = dir < 0 ? ym : ym + 1, x = x0, gap = 0; dir < 0 ? y >= ya : y <= yb; y += dir) {
                    let b = x, v = s * dx(x, y);
                    for (const c of [x - 1, x + 1]) if (s * dx(c, y) > v + 0.5) { v = s * dx(c, y); b = c; }
                    if (v < T) { miss++; if (++gap > Math.max(2, 0.03 * n)) { miss = n; break; } continue; }
                    gap = 0; x = b; N++; sv += v; sy += y; sx += x; syy += y * y; sxy += x * y; sxx += x * x;
                }
                if (miss > 0.1 * n) continue;
                const a = (N * sxy - sx * sy) / (N * syy - sy * sy), c = (sx - a * sy) / N, bend = Math.sqrt(Math.max(0, (sxx - c * sx - a * sxy) / N));
                if (Math.abs(a) > 0.2 || bend > 1.2 + 0.003 * n) continue; // skos do ok. 11° i prosta
                const at = a * (box.y + H / 2) + c;
                if (out.some((o) => o.s === s && Math.abs(o.x - at) < 3)) continue;
                const differs = (/** @type {number} */ from, /** @type {number} */ to) => { // w większości wierszy inna jasność po obu stronach
                    let yes = 0;
                    for (let y = from; y <= to; y++) { const q = Math.round(a * y + c); if (s * (g[y * w + Math.min(w - 1, q + off)] - g[y * w + Math.max(0, q - off)]) >= 0.6 * Math.max(T, s * dx(q, y))) yes++; }
                    return 2 * yes > to - from + 1;
                };
                const end = Math.round(0.11 * n); // także nad i pod pismem: tam sąsiedni znak nie udaje brzegu karty
                out.push({ x: at, a, s, v: sv / N, step: differs(ya, yb) && differs(ya, ya + end) && differs(yb - end, yb) });
            }
            out.sort((a, b) => a.x - b.x);
            /** @type {{ x: number, a: number, step: boolean, pale: boolean }[]} */ const res = [];
            for (let i = 0; i < out.length; i++) {
                const o = out[i], q = out[i + 1], pair = q && q.s !== o.s && q.x - o.x < Math.max(8, 0.2 * H); // dwa brzegi jednej kreski
                const step = !pair && o.step, v = pair ? Math.min(o.v, q.v) : o.v;
                res.push({ x: pair ? (o.x + q.x) / 2 : o.x, a: o.a, step, pale: !step && v < 0.35 * span });
                if (pair) i++;
            }
            return res;
        };
        const nearLine = (/** @type {number} */ x, /** @type {{ x: number }[]} */ L) => L.some((l) => Math.abs(l.x - x) < wide);
        const isGrid = (/** @type {ReturnType<typeof lines>} */ L, /** @type {number} */ m) => {
            if (L.filter((l) => !l.step).length > 4) return true;
            let a = w, b = -1;
            for (let x = bx0; x < bx1; x++) if (!nearLine(x, L) && inked(x, box.y + m, by1 - m)) { a = Math.min(a, x); b = x; }
            return L.some((l) => l.x > a + 0.1 * (b - a) && l.x < b - 0.1 * (b - a));
        };
        const by = Math.max(2, 0.04 * H), inBox = (/** @type {{ x: number }} */ l) => l.x > box.x - by && l.x < box.x + box.w + by; // w ramce albo tuż za nią

        /** Ramka w wierszach ya..yb przycięta do linii po obu stronach pisma, nigdy przez samo pismo. */
        const inside = (/** @type {ReturnType<typeof lines>} */ L, /** @type {number} */ ya, /** @type {number} */ yb) => {
            let first = w, last = -1, x0 = box.x, x1 = box.x + box.w;
            for (let x = bx0; x < bx1; x++) if (!nearLine(x, L) && inked(x, ya, yb)) { first = Math.min(first, x); last = x; }
            if (last < 0) return box;
            for (const l of L) {
                const mid = l.x + l.a * ((ya + yb) / 2 - box.y - H / 2), lean = Math.abs(l.a) * (yb - ya) / 2 + 5; // pochyła linia sięga dalej u góry albo u dołu
                if (mid < (first + last) / 2) x0 = Math.max(x0, Math.min(first - 1, mid + lean)); else x1 = Math.min(x1, Math.max(last + 1, mid - lean));
            }
            return { x: x0, y: ya, w: x1 - x0, h: yb - ya };
        };

        // 1. linia biegnie przez ramkę ponad wzór i pod niego: brzeg karty odcinamy; cienka kreska może być znakiem (wyznacznik, |x|), więc odcinamy ją tylko, gdy biegnie daleko i sama
        const L = lines(box.y - ext, by1 + ext);
        if (L.length && isGrid(L, 0)) return null;
        const through = L.filter((l) => !l.pale && inBox(l));
        if (through.length) {
            const far = box.y >= H && by1 + H < h && through.some((l) => !l.step) ? lines(box.y - H, by1 + H) : [];
            /** Kreska biegnie o wysokość ramki nad i pod wzór i nic jej nie dotyka (znak stojący na linii kratki, sama kratka). */
            const alone = (/** @type {{ x: number, a: number }} */ l) => {
                const rows = Array.from({ length: 3 * H }, (_, k) => { const y = box.y - H + k; return y * w + Math.min(w - 1 - wide, Math.max(wide, Math.round(l.x + l.a * (y - box.y - H / 2)))); });
                const mid = (/** @type {number[]} */ q) => q.sort((m, o) => m - o)[q.length >> 1], bg = mid(rows.flatMap((i) => [g[i - wide], g[i + wide]]));
                const ink = rows.map((i) => { let n = 0; for (let x = -wide; x <= wide; x++) n += Math.abs(g[i + x] - bg); return n; }), usual = mid(ink);
                return ink[ink.length - 3] < 1.4 * usual;
            };
            const cut = through.filter((l) => l.step || far.some((o) => !o.step && Math.abs(o.x - l.x) < 3) && alone(l));
            return cut.length ? inside(cut, box.y, by1) : box;
        }
        // 2. karta kończy się za ramką, a między ramką i jej brzegiem stoi pismo: zgubiony znak
        const lost = (/** @type {number} */ from, /** @type {number} */ to) => {
            const dir = Math.sign(to - from);
            let first = 0, last = 0;
            for (let x = from, n = 1; dir * (to - x) > wide; x += dir, n++) if (inked(x, box.y, by1, Math.max(10, 0.4 * span))) { first = first || n; last = n; }
            return first > 0 && first < H && Math.abs(to - from) - last < H;
        };
        const left = L.filter((l) => l.step && l.x < box.x).pop(), right = L.find((l) => l.step && l.x > bx1);
        if ((left && lost(box.x - 1, left.x)) || (right && lost(bx1 + 1, right.x))) return box;
        // 3. ramka objęła całą kartę: jej boki są dużo wyższe niż pismo
        const m = Math.round(0.15 * H), C = lines(box.y + m, by1 - 1 - m), sides = C.filter((l) => l.step && inBox(l));
        if (!sides.length || isGrid(C, m)) return null;
        let y0 = -1, y1 = -1;
        for (let y = box.y + m; y < by1 - m; y++) {
            let n = 0;
            for (let x = bx0; x < bx1 && n < 3; x++) if (Math.abs(dx(x, y)) >= T && !nearLine(x, sides)) n++;
            if (n > 2) { if (y0 < 0) y0 = y; y1 = y; }
        }
        if (y0 < 0 || H <= 1.8 * (y1 - y0 + 1)) return null;
        const air = Math.round(0.2 * (y1 - y0 + 1));
        return inside(sides, Math.max(box.y, y0 - air), Math.min(by1, y1 + 1 + air));
    }

    /** Usuwa niebieską kratkę i drobne blade kropki papieru; czysty skan wraca bez zmian (ta sama referencja). @param {Img} img @returns {Img} */
    function cleanPaper(img) {
        if (img.width <= 0 || img.height <= 0) return img;
        const w = wasmLoad(img);
        const len = w.wasm_clean_paper(img.width, img.height);
        if (!len) return img;
        const out = new Uint8ClampedArray(len);
        out.set(new Uint8Array(w.memory.buffer, w.wasm_out_u8_ptr(), len));
        return { data: out, width: img.width, height: img.height };
    }

    /**
     * Obraz dla modelu: na papierze z liniami (kratka, linie zeszytu) zostaje tylko tusz z krawędziami, reszta = biel;
     * bez linii papieru (druk, ekran, gładka kartka) wraca ta sama referencja. Wejście po whitenBackground, przed cleanPaper.
     * @param {Img} img @returns {Img}
     */
    function inkOnWhite(img) {
        if (img.width <= 0 || img.height <= 0) return img;
        const w = wasmLoad(img);
        if (typeof w.wasm_ink_on_white !== 'function') return img; // starszy .wasm z pamięci podręcznej
        const len = w.wasm_ink_on_white(img.width, img.height);
        if (!len) return img;
        const out = new Uint8ClampedArray(len);
        out.set(new Uint8Array(w.memory.buffer, w.wasm_out_u8_ptr(), len));
        return { data: out, width: img.width, height: img.height };
    }

    /** Prostuje lekko obrócony wycinek wzoru ([-12°, +12°]); prosty druk wraca bez zmian. @param {Img} img @returns {{ img: Img, angle: number }} */
    function deskew(img) {
        if (img.width <= 0 || img.height <= 0) return { img, angle: 0 };
        const w = wasmLoad(img);
        const angle = w.wasm_deskew(img.width, img.height);
        if (angle === 0) return { img, angle: 0 };
        const meta = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), 2);
        const w2 = meta[0], h2 = meta[1];
        const len = w.wasm_out_u8_len();
        const out = new Uint8ClampedArray(len);
        out.set(new Uint8Array(w.memory.buffer, w.wasm_out_u8_ptr(), len));
        return { img: { data: out, width: w2, height: h2 }, angle };
    }

    /** Wybiela skrawki sąsiednich wzorów przy górnej i dolnej krawędzi; nie mutuje wejścia. @param {Img} img @returns {Img} */
    function trimEdgeBlobs(img) {
        const out = { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
        if (img.width <= 0 || img.height <= 0) return out;
        const w = wasmLoad(img);
        w.wasm_trim_edge_blobs(img.width, img.height);
        const bounds = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), 2);
        const top = bounds[0], bot = bounds[1], iw = img.width, ih = img.height;
        if (top > 0) out.data.fill(255, 0, top * iw * 4);
        if (bot > 0) out.data.fill(255, (ih - bot) * iw * 4, ih * iw * 4);
        return out;
    }

    /**
     * Rozdziela wiersze tuszu na osobne obrazy (najbliższy `aimY` w 0..1 jako pierwszy); jedna linia wraca jako `[img]`.
     * @param {Img} img @param {number} [aimY] @returns {Img[]}
     */
    function lineCandidates(img, aimY = 0.5) {
        if (img.width <= 0 || img.height <= 0) return [img];
        const ay = typeof aimY === 'number' && Number.isFinite(aimY) ? Math.min(1, Math.max(0, aimY)) : 0.5;
        const w = wasmLoad(img);
        const cnt = w.wasm_line_candidates(img.width, img.height, ay);
        if (!cnt) return [img];
        const ranges = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), cnt * 2);
        const iw = img.width, ih = img.height, res = [];
        for (let i = 0; i < cnt; i++) {
            const y0 = ranges[i * 2], y1 = ranges[i * 2 + 1];
            const out = { data: new Uint8ClampedArray(img.data), width: iw, height: ih };
            out.data.fill(255, 0, y0 * iw * 4);
            out.data.fill(255, y1 * iw * 4);
            res.push(out);
        }
        return res;
    }

    /** Dwa wzory w ramce: zostaje środkowy. @param {Img} img @returns {Img} */
    function keepCentralLine(img) { return lineCandidates(img)[0]; }

    // Próg przerwy poziomej między wzorami w linii (przekazywany do Rusta; ablate.mjs może go testowo podmieniać)
    const GAP_K = 0.6;

    /** Prostokąt wzoru wokół punktu (px, py) w pikselach obrazu, albo null. @param {Img} img @param {number} px @param {number} py @returns {Rect|null} */
    function findFormulaAt(img, px, py) {
        if (img.width <= 0 || img.height <= 0) return null;
        const w = wasmLoad(img);
        if (!w.wasm_find_formula_at(img.width, img.height, px, py, GAP_K)) return null;
        const r = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), 4);
        return { x: r[0], y: r[1], w: r[2], h: r[3] };
    }

    /** Wszystkie grupy tuszu na stronie (od góry) według tych samych reguł co stuknięcie. @param {Img} img @returns {Rect[]} */
    function findAllFormulas(img) {
        if (img.width <= 0 || img.height <= 0) return [];
        const w = wasmLoad(img);
        const cnt = w.wasm_find_all_formulas(img.width, img.height, GAP_K);
        const r = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), cnt * 4);
        const out = [];
        for (let i = 0; i < cnt; i++) {
            const o = i * 4;
            out.push({ x: r[o], y: r[o + 1], w: r[o + 2], h: r[o + 3] });
        }
        return out;
    }

    /**
     * Złączony potok wykrywania wzoru w jednym wywołaniu WASM: whitenBackground → cleanPaper → findFormulaAt, a gdy w ramce jest
     * tło, a nie samo pismo (jasna karta na ciemnym, brzeg panelu), jeszcze drugie podejście bez tła, którego ścieżka krokowa nie ma;
     * kopiuje bufor RGBA do WASM tylko raz (bez pośrednich buforów w JS). Gdy któryś krok został podmieniony
     * (np. w testach) lub starszy .wasm nie ma eksportu, bezpiecznie schodzi na ścieżkę krokową.
     * @param {Img} img @param {number} px @param {number} py @returns {Rect|null}
     */
    function detectFormulaAt(img, px, py) {
        if (img.width <= 0 || img.height <= 0) return null;
        const w = requireWasm();
        const patched = API.findFormulaAt !== findFormulaAt
            || API.whitenBackground !== whitenBackground
            || API.cleanPaper !== cleanPaper;
        if (patched || typeof w.wasm_detect_formula_at !== 'function') {
            return API.findFormulaAt(API.cleanPaper(API.whitenBackground(img)), px, py);
        }
        wasmLoad(img);
        if (!w.wasm_detect_formula_at(img.width, img.height, px, py, GAP_K)) return null;
        const r = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), 4);
        return { x: r[0], y: r[1], w: r[2], h: r[3] };
    }

    /**
     * Złączony potok wykrywania wszystkich wzorów na stronie w jednym wywołaniu WASM
     * (whitenBackground → cleanPaper → findAllFormulas) — 1 kopia RGBA zamiast 5.
     * @param {Img} img @returns {Rect[]}
     */
    function detectAllFormulas(img) {
        if (img.width <= 0 || img.height <= 0) return [];
        const w = requireWasm();
        const patched = API.findAllFormulas !== findAllFormulas
            || API.whitenBackground !== whitenBackground
            || API.cleanPaper !== cleanPaper;
        if (patched || typeof w.wasm_detect_all_formulas !== 'function') {
            return API.findAllFormulas(API.cleanPaper(API.whitenBackground(img)));
        }
        wasmLoad(img);
        const cnt = w.wasm_detect_all_formulas(img.width, img.height, GAP_K);
        const r = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), cnt * 4);
        const out = [];
        for (let i = 0; i < cnt; i++) {
            const o = i * 4;
            out.push({ x: r[o], y: r[o + 1], w: r[o + 2], h: r[o + 3] });
        }
        return out;
    }

    /** Wybiela lewe `cutEnd` kolumn na kopii obrazu (nie mutuje wejścia). @param {Img} img @param {number} cutEnd @returns {Img} */
    function whitenLeftColumns(img, cutEnd) {
        const { width: iw, height: ih } = img;
        const out = new Uint8ClampedArray(img.data);
        for (let y = 0; y < ih; y++) {
            const row = y * iw * 4;
            out.fill(255, row, row + cutEnd * 4);
        }
        return { data: out, width: iw, height: ih };
    }

    /**
     * Fallback dla zdjęć bez warstwy tekstu PDF: wybiela oddzieloną przerwą etykietę podpunktu po lewej
     * (np. „(a)”, „a)”, „1.” albo numer „6.106.” przy labelH=3); inaczej null.
     * @param {Img} img @param {number} [labelH] @returns {Img|null}
     */
    function stripLeftLabel(img, labelH = 1.5) {
        if (img.width < 20 || img.height < 8) return null;
        const w = wasmLoad(img);
        const cutEnd = w.wasm_strip_left_label(img.width, img.height, labelH);
        return cutEnd < 0 ? null : whitenLeftColumns(img, cutEnd);
    }

    /**
     * Odróżnia numer listy „5. 2x²” / „12. x+1” od ułamka dziesiętnego „5.2x²” po geometrii przerw wokół kropki
     * i wybiela numer; inaczej null.
     * @param {Img} img @param {number} [digitsLen] @returns {Img|null}
     */
    function stripLeadingNumLabel(img, digitsLen = 1) {
        if (img.width < 20 || img.height < 8 || digitsLen < 1 || digitsLen > 2) return null;
        const w = wasmLoad(img);
        const cutEnd = w.wasm_strip_leading_num_label(img.width, img.height, digitsLen);
        return cutEnd < 0 ? null : whitenLeftColumns(img, cutEnd);
    }

    /**
     * Obraz -> tensor 1x1xSxS (przycięcie marginesu, bilinear + thumbnail bicubic, opcjonalne unsharp/pad, normalizacja).
     * @param {Img} img @param {{ size?: number, mean?: number, std?: number, pad?: number, sharpen?: number, sigma?: number }} [opt]
     */
    function toTensor(img, opt) {
        const size = (opt && opt.size) || 384, mean = (opt && opt.mean) || 0.7931, std = (opt && opt.std) || 0.1738;
        if (img.width <= 0 || img.height <= 0) return new Float32Array(size * size).fill((0 - mean) / std);
        const pad = (opt && opt.pad) || 0;
        const sharpen = (opt && opt.sharpen) || 0;
        const sigma = (opt && opt.sigma) || 1.5;
        const w = wasmLoad(img);
        const len = w.wasm_to_tensor(img.width, img.height, size, mean, std, pad, sharpen, sigma);
        const out = new Float32Array(len);
        out.set(new Float32Array(w.memory.buffer, w.wasm_out_f32_ptr(), len));
        return out;
    }

    /** Ostrość: wariancja laplasjanu 3x3 na jasności zmniejszonej kopii (dłuższy bok <= 512). Niska = rozmazane. @param {Img} img */
    function blurScore(img) {
        if (img.width <= 0 || img.height <= 0) return 0;
        const w = wasmLoad(img);
        return w.wasm_blur_score(img.width, img.height);
    }

    /** Prostokąt tuszu (jasność < 200 po rozciągnięciu) albo null. @param {Img} img @returns {Rect|null} */
    function inkBox(img) {
        if (img.width <= 0 || img.height <= 0) return null;
        const w = wasmLoad(img);
        if (!w.wasm_ink_box(img.width, img.height)) return null;
        const r = new Int32Array(w.memory.buffer, w.wasm_out_i32_ptr(), 4);
        return { x: r[0], y: r[1], w: r[2], h: r[3] };
    }

    /** Ostrość samego prostokąta tuszu (bez białego marginesu, który zaniża wynik). @param {Img} img */
    function inkBlur(img) {
        if (img.width <= 0 || img.height <= 0) return Infinity;
        const w = wasmLoad(img);
        return w.wasm_ink_blur(img.width, img.height);
    }

    // ── Drobne funkcje nieobrazowe i progi ──

    /** Które boki prostokąta leżą na brzegu obrazu. @param {Rect} r @param {number} w @param {number} h */
    function edgeCut(r, w, h) { return { l: r.x <= 1, t: r.y <= 1, r: r.x + r.w >= w - 1, b: r.y + r.h >= h - 1 }; }

    /**
     * Odcina etykietę podpunktu („(f)”, „4.”) przy lewym brzegu prostokąta, gdy znamy słowa z warstwy tekstu PDF-u.
     * @param {Rect} r @param {Array<[number, number, number, number, string]>} words @returns {Rect}
     */
    function cutLabel(r, words) {
        let x = r.x;
        for (const [x0, y0, x1, y1, t] of words || []) {
            const cy = (y0 + y1) / 2;
            if (!/^(\(?[a-z]\)|\d+\.)$/.test(t) || cy < r.y || cy > r.y + r.h || x0 > r.x + 0.15 * r.w || x1 <= r.x) continue;
            x = Math.max(x, Math.ceil(x1) + 1);
        }
        return x === r.x || x >= r.x + r.w ? r : { x, y: r.y, w: r.x + r.w - x, h: r.h };
    }

    /** Id tokenów (number[], bigint[] lub BigInt64Array) -> LaTeX: do pierwszego eosId, bez id < 4, „Ġ” -> spacja. */
    function decodeTokens(ids, vocab, eosId) {
        const eos = eosId === undefined ? 2 : eosId, out = [];
        for (const raw of ids) { const id = Number(raw); if (id === eos) break; if (id > 3) out.push(vocab[id]); }
        return out.join('').replace(/Ġ/g, ' ');
    }

    /** Próg: frac.png ma ok. 4170, z rozmyciem Gaussa sigma=1 ok. 350, sigma=2 ok. 45, sigma=3 ok. 10. */
    const BLUR_MIN = 100;
    const WEAK_BLUR = 700, WEAK_HARD = 500;
    const SHARPEN = { sharpen: 0.6, sigma: 1.5 };

    /**
     * Pewny odczyt słabego wycinka, któremu nie wolno ufać: bardzo rozmyty albo słaby z „sqrt”.
     * @param {number} blur @param {string} expr @returns {boolean}
     */
    function weakSuspect(blur, expr) { return blur < WEAK_HARD || (blur < WEAK_BLUR && /sqrt/.test(expr)); }

    const API = {
        initWasm: initWasm, isWasmReady: isWasmReady, releaseWasm: releaseWasm,
        blurScore: blurScore, BLUR_MIN: BLUR_MIN, inkBlur: inkBlur,
        weakSuspect: weakSuspect, WEAK_BLUR: WEAK_BLUR, WEAK_HARD: WEAK_HARD, SHARPEN: SHARPEN,
        inkBox: inkBox, whitenBackground: whitenBackground, lightOnDark: lightOnDark, edgeNear: edgeNear, cleanPaper: cleanPaper, inkOnWhite: inkOnWhite,
        deskew: deskew, trimEdgeBlobs: trimEdgeBlobs, keepCentralLine: keepCentralLine,
        lineCandidates: lineCandidates, toTensor: toTensor, decodeTokens: decodeTokens,
        findFormulaAt: findFormulaAt, edgeCut: edgeCut, findAllFormulas: findAllFormulas,
        detectFormulaAt: detectFormulaAt, detectAllFormulas: detectAllFormulas,
        cutLabel: cutLabel, stripLeftLabel: stripLeftLabel, stripLeadingNumLabel: stripLeadingNumLabel,
    };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_FIMG = API; // w Workerze nie ma window
    if (typeof module !== 'undefined' && module.exports) {
        loadWasmSync();
        module.exports = API;
    }
    // W przeglądarce zacznij ładować lekki moduł WASM w tle (formula-image.js ładuje się dopiero po otwarciu Skanera)
    if (typeof window !== 'undefined' && typeof fetch === 'function') initWasm();
})();
