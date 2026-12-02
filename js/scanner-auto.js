// @ts-check
(function () {
    'use strict';
    // Logika „łap sam” aparatu: ruch obrazu, hamulec ramki i zgodność dwóch odczytów. Czysta, bez timerów:
    // zegar wstrzykuje wołający (scanner.js z pętli 500 ms), więc testy idą na sztucznym zegarze.

    /** @typedef {{ data: Uint8ClampedArray, width: number, height: number }} Img */
    /** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

    const STILL_DIFF = 6;      // średnia |Δ jasności| miniatury 64x36 poniżej = obraz stoi
    const MOVE_BIG = 25;       // powyżej = ręka wyraźnie się ruszyła, stara ramka nie ma sensu
    const STILL_TICKS = 2;     // tyle spokojnych ticków pod rząd przed odczytem
    const MOVE_HINT_MS = 1500; // dopiero po tylu ms ruchu pokazujemy „trzymaj stabilnie”
    const FAIL_PAUSE = 3;      // tyle błędów / niezgodnych par, zanim się poddamy
    const PAUSE_MS = 3000;
    const BRAKE_MARGIN = 0.1;  // krzyżyk może wyjść o 10% poza starą ramkę
    const KEEP_IOU = 0.85;     // hamulec trzyma starą ramkę tylko przy dużym pokryciu (drobne drgnięcie, nie szerszy/wyższy wzór)
    const EDGE_PX = 4;
    const PHOTO_MATCH = 0.8;   // zdjęcie z takePhoto bierzemy tylko, gdy jego miniatura koreluje z klatką podglądu co najmniej tak
    const SMALL_H = 28;        // minimalna wysokość wzoru w px kadru wideo (poniżej: cyfry/stopnie giną → „Podejdź bliżej”)

    /** Jasność każdego piksela miniatury RGBA. @param {Uint8ClampedArray} data */
    function lumaThumb(data) {
        const n = data.length >> 2, out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
        return out;
    }

    /** Korelacja Pearsona dwóch miniatur (odporna na inną ekspozycję zdjęcia); płaska miniatura = 0. @param {Float32Array} a @param {Float32Array} b */
    function thumbCorr(a, b) {
        const n = Math.min(a.length, b.length);
        let sa = 0, sb = 0;
        for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
        const ma = sa / n, mb = sb / n;
        let ab = 0, aa = 0, bb = 0;
        for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
        return aa < 1e-6 || bb < 1e-6 ? 0 : ab / Math.sqrt(aa * bb);
    }

    /** Średnia |a-b|. @param {Float32Array} a @param {Float32Array} b */
    function frameDiff(a, b) {
        const n = Math.min(a.length, b.length);
        if (!n) return 0;
        let s = 0;
        for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
        return s / n;
    }

    /** true = zostaw starą ramkę (hamulec: drobne drgnięcie nie przesuwa ramki; inny rozmiar/wzór `next` → aktualizuj).
     * @param {Rect|null} old @param {{x:number,y:number}} cross @param {number} diff @param {Rect} [next] */
    function keepRect(old, cross, diff, next) {
        if (!old || diff >= MOVE_BIG) return false;
        const mx = old.w * BRAKE_MARGIN, my = old.h * BRAKE_MARGIN;
        if (!(cross.x >= old.x - mx && cross.x <= old.x + old.w + mx && cross.y >= old.y - my && cross.y <= old.y + old.h + my)) return false;
        if (next) {
            // nowy wzór wystający poza starą ramkę (> 8%) nigdy nie może zostać przez nią przycięty
            const ox = old.w * 0.08, oy = old.h * 0.08;
            if (next.x < old.x - ox || next.x + next.w > old.x + old.w + ox || next.y < old.y - oy || next.y + next.h > old.y + old.h + oy) return false;
            const ix = Math.max(0, Math.min(old.x + old.w, next.x + next.w) - Math.max(old.x, next.x));
            const iy = Math.max(0, Math.min(old.y + old.h, next.y + next.h) - Math.max(old.y, next.y));
            const inter = ix * iy, uni = old.w * old.h + next.w * next.h - inter;
            if (!uni || inter / uni < KEEP_IOU) return false;
        }
        return true;
    }

    /** Wzór za mały w pikselach kadru wideo („Podejdź bliżej”). @param {Rect|null} r */
    function tooSmall(r) { return !r || r.h < SMALL_H; }

    /** Ramka dotyka krawędzi klatki (wzór może być ucięty). @param {Rect} r */
    function touchesEdge(r, w, h) {
        return r.x <= EDGE_PX || r.y <= EDGE_PX || r.x + r.w >= w - EDGE_PX || r.y + r.h >= h - EDGE_PX;
    }

    /** Dwa odczyty zgodne: oba bez błędu i ten sam zapis (spacje nie liczą się). @param {{expr?:string,error?:string}} a @param {{expr?:string,error?:string}} b */
    function sameRead(a, b) {
        return !a.error && !b.error && !!a.expr && String(a.expr).replace(/\s+/g, '') === String(b.expr).replace(/\s+/g, '');
    }

    /** @param {Img[]} imgs @param {(img: Img) => number} score */
    function pickSharpest(imgs, score) {
        let best = imgs[0], bs = -Infinity;
        for (const im of imgs) { const s = score(im); if (s > bs) { bs = s; best = im; } }
        return best;
    }

    /** Średnia RGBA obrazów o tych samych wymiarach (tłumi szum). @param {Img[]} imgs @returns {Img} */
    function averageImgs(imgs) {
        const first = imgs[0], out = new Uint8ClampedArray(first.data.length);
        for (let i = 0; i < out.length; i++) {
            let s = 0;
            for (const im of imgs) s += im.data[i];
            out[i] = s / imgs.length; // Uint8ClampedArray zaokrągla
        }
        return { data: out, width: first.width, height: first.height };
    }

    /** Najlepszy jeszcze niewysłany wycinek z bufora `{img, score, sent?}`: gdy `avgOk` (słabe światło, równe wymiary) średnia, o ile nie jest mniej ostra
     * niż najostrzejszy pojedynczy (przesunięte klatki rozmywają kreski); inaczej najostrzejszy z niewysłanych. Wybór znaczy wpis jako wysłany
     * (średnia: cały bufor), więc dwa kolejne wybory to nigdy ten sam obraz (model jest deterministyczny). Brak niewysłanych = null.
     * @param {{img: Img, score: number, sent?: boolean}[]} buf @param {boolean} avgOk @param {(img: Img) => number} score @returns {Img|null} */
    function chooseCrop(buf, avgOk, score) {
        const fresh = buf.filter((e) => !e.sent);
        if (!fresh.length) return null;
        let best = fresh[0];
        for (const e of fresh) if (e.score > best.score) best = e;
        if (avgOk && buf.length >= 2) {
            const top = Math.max(best.score, ...buf.map((e) => e.score));
            const avg = averageImgs(buf.map((e) => e.img));
            if (score(avg) >= top) { for (const e of buf) e.sent = true; return avg; }
        }
        best.sent = true;
        return best.img;
    }

    /** @param {() => number} now */
    function createCatcher(now) {
        /** @type {'idle'|'reading'|'caught'|'paused'|'locked'} */
        let state = 'idle';
        let still = 0, moveSince = -1, errs = 0, mismatches = 0, pauseUntil = 0;
        let pending = false; // wyszedł tick z read:true i nie przyszedł jeszcze wynik (spóźniony wynik po reset() ignorujemy)
        /** @type {any} */
        let first = null, best = null; // best = najlepszy odczyt w serii niezgodnych par

        function clear() { still = 0; moveSince = -1; errs = 0; mismatches = 0; first = null; best = null; pending = false; }

        /** @param {any} r @param {boolean} uncertain */
        function catchIt(r, uncertain) {
            state = 'caught';
            return { caught: { expr: r.expr, uncertain: uncertain, cut: !!r.cut, otherLine: !!r.otherLine, check: r.check } };
        }

        return {
            get state() { return state; },
            /** @param {{diff:number, sharp:boolean, dark?:boolean}} t */
            tick(t) {
                if (state === 'paused' && now() >= pauseUntil) state = 'idle';
                const moving = t.diff >= STILL_DIFF;
                if (state === 'locked') { // po „Jeszcze raz”: czekamy, aż ręka się ruszy
                    if (!moving) return { hint: t.dark ? 'dark' : '', read: false };
                    state = 'idle'; still = 0; first = null; best = null;
                }
                let hint = '';
                if (moving) {
                    still = 0;
                    if (moveSince < 0) moveSince = now();
                    if (now() - moveSince >= MOVE_HINT_MS) hint = 'move'; // ruch ma pierwszeństwo przed „blur”
                } else {
                    still++; moveSince = -1;
                    if (!t.sharp) hint = 'blur';
                }
                if (t.dark) hint = 'dark';
                const read = !moving && still >= STILL_TICKS && t.sharp && !t.dark && (state === 'idle' || state === 'reading');
                if (read) pending = true;
                return { hint: hint, read: read };
            },
            /** @param {{expr?:string, error?:string, uncertain?:boolean, cut?:boolean, otherLine?:boolean, check?:any}} r */
            result(r) {
                if (!pending || (state !== 'idle' && state !== 'reading')) return { caught: null };
                pending = false;
                if (r.error || !r.expr) {
                    first = null; best = null; state = 'idle';
                    if (++errs >= FAIL_PAUSE) { errs = 0; mismatches = 0; state = 'paused'; pauseUntil = now() + PAUSE_MS; }
                    return { caught: null };
                }
                errs = 0;
                if (!first) { first = best = r; state = 'reading'; return { caught: null }; }
                if (sameRead(first, r)) {
                    // zgodne, ale gdy któryś niepewny, łapiemy z kartą „sprawdź”
                    return catchIt({ expr: r.expr, cut: first.cut || r.cut, otherLine: first.otherLine || r.otherLine, check: r.check || first.check }, !!(first.uncertain || r.uncertain));
                }
                if (best.uncertain && !r.uncertain) best = r; // remis: zostaje wcześniejszy
                if (++mismatches >= FAIL_PAUSE) return catchIt(best, true);
                first = r;
                return { caught: null };
            },
            retry() { clear(); state = 'locked'; },
            reset() { clear(); state = 'idle'; }
        };
    }

    /** Płótno do miniatur: WebKit (iPhone) bez imageSmoothingQuality='high' zmniejsza bez uśredniania (bierze pojedyncze
     * piksele), więc szum aparatu wyglądał jak ruch i „łap sam” nigdy nie widział stojącego obrazu (nagranie 2026-11-30). */
    function thumbCtx(/** @type {number} */ w, /** @type {number} */ h) {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
        ctx.imageSmoothingQuality = 'high';
        return ctx;
    }

    const API = { STILL_DIFF, MOVE_BIG, STILL_TICKS, MOVE_HINT_MS, FAIL_PAUSE, PAUSE_MS, BRAKE_MARGIN, KEEP_IOU, EDGE_PX, SMALL_H, PHOTO_MATCH, lumaThumb, frameDiff, thumbCorr, keepRect, tooSmall, touchesEdge, sameRead, pickSharpest, averageImgs, chooseCrop, createCatcher, thumbCtx };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_SCAUTO = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
