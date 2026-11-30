// @ts-check
// Widok skanera: powiększanie i przesuwanie strony (spec 2026-11-30-skaner-stuknij-i-zoom). Czyste funkcje (testy w Node).
// base = obraz przy 1x: { bw, bh } rozmiar, { sw, sh } scena, pad = margines sceny (uchwyt nie wychodzi poza scenę).
// view = { z, px, py }: powiększenie i przesunięcie środka obrazu względem środka sceny (px sceny).
(function () {
    'use strict';
    const Z_MIN = 1, Z_MAX = 6, TAP_PX = 8, TAP_MS = 350;
    /** @typedef {{ z: number, px: number, py: number }} View */
    /** @typedef {{ bw: number, bh: number, sw: number, sh: number, pad: number }} Base */

    /** Prostokąt obrazu na scenie dla danego widoku. @param {View} v @param {Base} b */
    function rectOf(v, b) {
        const w = b.bw * v.z, h = b.bh * v.z;
        return { x: (b.sw - w) / 2 + v.px, y: (b.sh - h) / 2 + v.py, w, h };
    }
    /** Obraz większy od sceny nie odsłania tła dalej niż pad; mniejszy zostaje na środku. @param {View} v @param {Base} b @returns {View} */
    function clampView(v, b) {
        const z = Math.min(Z_MAX, Math.max(Z_MIN, v.z)), w = b.bw * z, h = b.bh * z;
        const axis = (/** @type {number} */ p, /** @type {number} */ size, /** @type {number} */ s) => {
            if (size <= s - 2 * b.pad) return 0;
            const lo = s - b.pad - size - (s - size) / 2, hi = b.pad - (s - size) / 2; // x ∈ [s − pad − size, pad]
            return Math.min(hi, Math.max(lo, p));
        };
        return { z, px: axis(v.px, w, b.sw), py: axis(v.py, h, b.sh) };
    }
    /** Powiększenie o factor wokół punktu sceny (cx, cy): ten punkt obrazu zostaje pod palcem. @returns {View} */
    function zoomAt(/** @type {View} */ v, /** @type {number} */ factor, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {Base} */ b) {
        const r = rectOf(v, b), z = Math.min(Z_MAX, Math.max(Z_MIN, v.z * factor));
        const u = (cx - r.x) / r.w, t = (cy - r.y) / r.h, w = b.bw * z, h = b.bh * z;
        return clampView({ z, px: cx - u * w - (b.sw - w) / 2, py: cy - t * h - (b.sh - h) / 2 }, b);
    }
    /** Przesunięcie o (dx, dy) px sceny. @returns {View} */
    function pan(/** @type {View} */ v, /** @type {number} */ dx, /** @type {number} */ dy, /** @type {Base} */ b) {
        return clampView({ z: v.z, px: v.px + dx, py: v.py + dy }, b);
    }
    /** Stuknięcie (krótko i prawie bez ruchu) czy przeciągnięcie. @returns {'tap'|'drag'} */
    function classify(/** @type {{x:number,y:number,t:number}} */ down, /** @type {{x:number,y:number,t:number}} */ up) {
        return Math.hypot(up.x - down.x, up.y - down.y) < TAP_PX && up.t - down.t < TAP_MS ? 'tap' : 'drag';
    }
    const API = { rectOf, clampView, zoomAt, pan, classify, Z_MIN, Z_MAX, TAP_PX };
    /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis).MATM0_SCANVIEW = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
