// @ts-check
/* ============================================================
   [PL] Matm0 Calc — KALKULATOR KOLORÓW I KONTRASTU WCAG (offline).
        Konwersje (HEX, RGB, HSL, HSV, HWB, OKLCH, OKLab, Lab, LCH, CMYK),
        modyfikacje (lighten/darken/saturate/desaturate/invert/complementary/at %),
        mieszanie (mix / zmieszaj), kontrast WCAG 2.1 (contrast / kontrast)
        oraz odczyt składowych (hue, saturation, lightness, luminance, r/g/b/alpha).
   [EN] Deterministic, zero-dependency color engine inspired by Raycast 2.13–2.14.
   ============================================================ */
(function () {
    'use strict';

    // Standardowe 148 nazw kolorów CSS (bez „tan” w trybie solo — kolizja z trygonometrią)
    // oraz podstawowe polskie nazwy kolorów (po _plFold).
    /** @type {Record<string, string>} */
    var CSS_COLORS = {
        aliceblue: '#f0f8ff', antiquewhite: '#faebd7', aqua: '#00ffff', aquamarine: '#7fffd4',
        azure: '#f0ffff', beige: '#f5f5dc', bisque: '#ffe4c4', black: '#000000',
        blanchedalmond: '#ffebcd', blue: '#0000ff', blueviolet: '#8a2be2', brown: '#a52a2a',
        burlywood: '#deb887', cadetblue: '#5f9ea0', chartreuse: '#7fff00', chocolate: '#d2691e',
        coral: '#ff7f50', cornflowerblue: '#6495ed', cornsilk: '#fff8dc', crimson: '#dc143c',
        cyan: '#00ffff', darkblue: '#00008b', darkcyan: '#008b8b', darkgoldenrod: '#b8860b',
        darkgray: '#a9a9a9', darkgreen: '#006400', darkgrey: '#a9a9a9', darkkhaki: '#bdb76b',
        darkmagenta: '#8b008b', darkolivegreen: '#556b2f', darkorange: '#ff8c00', darkorchid: '#9932cc',
        darkred: '#8b0000', darksalmon: '#e9967a', darkseagreen: '#8fbc8f', darkslateblue: '#483d8b',
        darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f', darkturquoise: '#00ced1', darkviolet: '#9400d3',
        deeppink: '#ff1493', deepskyblue: '#00bfff', dimgray: '#696969', dimgrey: '#696969',
        dodgerblue: '#1e90ff', firebrick: '#b22222', floralwhite: '#fffaf0', forestgreen: '#228b22',
        fuchsia: '#ff00ff', gainsboro: '#dcdcdc', ghostwhite: '#f8f8ff', gold: '#ffd700',
        goldenrod: '#daa520', gray: '#808080', green: '#008000', greenyellow: '#adff2f',
        grey: '#808080', honeydew: '#f0fff0', hotpink: '#ff69b4', indianred: '#cd5c5c',
        indigo: '#4b0082', ivory: '#fffff0', khaki: '#f0e68c', lavender: '#e6e6fa',
        lavenderblush: '#fff0f5', lawngreen: '#7cfc00', lemonchiffon: '#fffacd', lightblue: '#add8e6',
        lightcoral: '#f08080', lightcyan: '#e0ffff', lightgoldenrodyellow: '#fafad2', lightgray: '#d3d3d3',
        lightgreen: '#90ee90', lightgrey: '#d3d3d3', lightpink: '#ffb6c1', lightsalmon: '#ffa07a',
        lightseagreen: '#20b2aa', lightskyblue: '#87cefa', lightslategray: '#778899', lightslategrey: '#778899',
        lightsteelblue: '#b0c4de', lightyellow: '#ffffe0', lime: '#00ff00', limegreen: '#32cd32',
        linen: '#faf0e6', magenta: '#ff00ff', maroon: '#800000', mediumaquamarine: '#66cdaa',
        mediumblue: '#0000cd', mediumorchid: '#ba55d3', mediumpurple: '#9370db', mediumseagreen: '#3cb371',
        mediumslateblue: '#7b68ee', mediumspringgreen: '#00fa9a', mediumturquoise: '#48d1cc', mediumvioletred: '#c71585',
        midnightblue: '#191970', mintcream: '#f5fffa', mistyrose: '#ffe4e1', moccasin: '#ffe4b5',
        navajowhite: '#ffdead', navy: '#000080', oldlace: '#fdf5e6', olive: '#808000',
        olivedrab: '#6b8e23', orange: '#ffa500', orangered: '#ff4500', orchid: '#da70d6',
        palegoldenrod: '#eee8aa', palegreen: '#98fb98', paleturquoise: '#afeeee', palevioletred: '#db7093',
        papayawhip: '#ffefd5', peachpuff: '#ffdab9', peru: '#cd853f', pink: '#ffc0cb',
        plum: '#dda0dd', powderblue: '#b0e0e6', purple: '#800080', rebeccapurple: '#663399',
        red: '#ff0000', rosybrown: '#bc8f8f', royalblue: '#4169e1', saddlebrown: '#8b4513',
        salmon: '#fa8072', sandybrown: '#f4a460', seagreen: '#2e8b57', seashell: '#fff5ee',
        sienna: '#a0522a', silver: '#c0c0c0', skyblue: '#87ceeb', slateblue: '#6a5acd',
        slategray: '#708090', slategrey: '#708090', snow: '#fffafa', springgreen: '#00ff7f',
        steelblue: '#4682b4', tan: '#d2b48c', teal: '#008080', thistle: '#d8bfd8',
        tomato: '#ff6347', turquoise: '#40e0d0', violet: '#ee82ee', wheat: '#f5deb3',
        white: '#ffffff', whitesmoke: '#f5f5f5', yellow: '#ffff00', yellowgreen: '#9acd32',
    };

    /** @type {Record<string, string>} */
    var PL_COLORS = {
        bialy: '#ffffff', biala: '#ffffff', biale: '#ffffff',
        czarny: '#000000', czarna: '#000000', czarne: '#000000',
        czerwony: '#ff0000', czerwona: '#ff0000', czerwone: '#ff0000',
        niebieski: '#0000ff', niebieska: '#0000ff', niebieskie: '#0000ff',
        zielony: '#008000', zielona: '#008000', zielone: '#008000',
        zolty: '#ffff00', zolta: '#ffff00', zolte: '#ffff00',
        pomaranczowy: '#ffa500', pomaranczowa: '#ffa500',
        fioletowy: '#800080', fioletowa: '#800080',
        rozowy: '#ffc0cb', rozowa: '#ffc0cb',
        szary: '#808080', szara: '#808080',
        brazowy: '#a52a2a', brazowa: '#a52a2a',
        turkusowy: '#40e0d0', granatowy: '#000080',
        zloty: '#ffd700', srebrny: '#c0c0c0',
        bordowy: '#800000', bezowy: '#f5f5dc', oliwkowy: '#808000',
        mietowy: '#98ff98', koralowy: '#ff7f50', lososiowy: '#fa8072',
        limonkowy: '#00ff00', blekitny: '#87ceeb', lawendowy: '#e6e6fa',
        karmazynowy: '#dc143c', cyjan: '#00ffff', magenta: '#ff00ff', indygo: '#4b0082',
    };

    // Nazwy kolidujące z matematyką / funkcjami / jednostkami — nie traktujemy ich jako kolor „solo”.
    var SOLO_BLOCK = { tan: 1, zloty: 1, srebrny: 1 };

    function _fold(s) {
        var F = (typeof window !== 'undefined' && window.MATM0_PL_FOLD) ||
            (typeof self !== 'undefined' && self.MATM0_PL_FOLD);
        if (F && typeof F.plFold === 'function') return F.plFold(s);
        return String(s == null ? '' : s).toLowerCase()
            .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
            .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ź/g, 'z').replace(/ż/g, 'z');
    }
    function _clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function _round(v, d) { var p = Math.pow(10, d || 0); var r = Math.round(v * p) / p; return Object.is(r, -0) ? 0 : r; }
    function _normHue(h) { h = h % 360; return h < 0 ? h + 360 : h; }
    function _parseNum(s) {
        var n = parseFloat(String(s).replace(',', '.'));
        return isFinite(n) ? n : NaN;
    }
    function _parseAlpha(s) {
        if (s == null || s === '') return 1;
        var st = String(s).trim();
        var pct = st.charAt(st.length - 1) === '%';
        var v = _parseNum(pct ? st.slice(0, -1) : st);
        if (!isFinite(v)) return NaN;
        return _clamp(pct ? v / 100 : v, 0, 1);
    }
    function _splitArgs(inner) {
        var s = String(inner || '').trim();
        var alphaStr = null;
        var sl = s.indexOf('/');
        if (sl >= 0) {
            alphaStr = s.slice(sl + 1).trim();
            s = s.slice(0, sl).trim();
        }
        var parts = s.indexOf(',') >= 0 ? s.split(/\s*,\s*/) : s.split(/\s+/);
        parts = parts.filter(Boolean);
        return { parts: parts, alphaStr: alphaStr };
    }
    function _parseAngleDeg(s) {
        var m = String(s).trim().match(/^(-?[\d.,]+)\s*(deg|rad|grad|turn)?$/i);
        if (!m) return NaN;
        var v = _parseNum(m[1]);
        var u = (m[2] || 'deg').toLowerCase();
        if (u === 'rad') return v * 180 / Math.PI;
        if (u === 'grad') return v * 0.9;
        if (u === 'turn') return v * 360;
        return v;
    }
    function _parsePctOrUnit(s, max) {
        var st = String(s).trim();
        if (st.charAt(st.length - 1) === '%') return _parseNum(st.slice(0, -1)) / 100 * max;
        return _parseNum(st);
    }

    // ── Konwersje przestrzeni barw (rdzeń: sRGB r,g,b ∈ [0,255], a ∈ [0,1]) ─────────
    /** @typedef {{ r: number, g: number, b: number, a: number }} RGBA */

    function _srgbToLin(c255) {
        var c = c255 / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    function _linToSrgb(c) {
        c = _clamp(c, 0, 1);
        var s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
        return _clamp(s * 255, 0, 255);
    }
    function _cbrt(x) { return x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3); }

    /** @param {RGBA} c */
    function rgbToHsl(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        var l = (max + min) / 2;
        var h = 0, s = 0;
        if (d !== 0) {
            s = d / (1 - Math.abs(2 * l - 1));
            if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
            else if (max === g) h = ((b - r) / d + 2) * 60;
            else h = ((r - g) / d + 4) * 60;
        }
        return { h: _normHue(h), s: s * 100, l: l * 100, a: c.a };
    }
    function hslToRgb(h, s, l, a) {
        h = _normHue(h); s = _clamp(s, 0, 100) / 100; l = _clamp(l, 0, 100) / 100;
        var c = (1 - Math.abs(2 * l - 1)) * s;
        var x = c * (1 - Math.abs((h / 60) % 2 - 1));
        var m = l - c / 2;
        var r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; }
        else if (h < 120) { r = x; g = c; }
        else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; }
        else if (h < 300) { r = x; b = c; }
        else { r = c; b = x; }
        return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255, a: a == null ? 1 : a };
    }

    /** @param {RGBA} c */
    function rgbToHsv(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        var h = 0, s = max === 0 ? 0 : d / max, v = max;
        if (d !== 0) {
            if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
            else if (max === g) h = ((b - r) / d + 2) * 60;
            else h = ((r - g) / d + 4) * 60;
        }
        return { h: _normHue(h), s: s * 100, v: v * 100, a: c.a };
    }
    function hsvToRgb(h, s, v, a) {
        h = _normHue(h); s = _clamp(s, 0, 100) / 100; v = _clamp(v, 0, 100) / 100;
        var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
        var r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; }
        else if (h < 120) { r = x; g = c; }
        else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; }
        else if (h < 300) { r = x; b = c; }
        else { r = c; b = x; }
        return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255, a: a == null ? 1 : a };
    }

    /** @param {RGBA} c */
    function rgbToHwb(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var hsl = rgbToHsl(c);
        var w = Math.min(r, g, b) * 100;
        var bl = (1 - Math.max(r, g, b)) * 100;
        return { h: hsl.h, w: w, b: bl, a: c.a };
    }
    function hwbToRgb(h, w, bl, a) {
        w = _clamp(w, 0, 100) / 100; bl = _clamp(bl, 0, 100) / 100;
        if (w + bl >= 1) {
            var g = w / (w + bl) * 255;
            return { r: g, g: g, b: g, a: a == null ? 1 : a };
        }
        var base = hslToRgb(h, 100, 50, a);
        var f = 1 - w - bl;
        return {
            r: (base.r / 255 * f + w) * 255,
            g: (base.g / 255 * f + w) * 255,
            b: (base.b / 255 * f + w) * 255,
            a: a == null ? 1 : a,
        };
    }

    /** @param {RGBA} c */
    function rgbToCmyk(c) {
        var r = c.r / 255, g = c.g / 255, b = c.b / 255;
        var k = 1 - Math.max(r, g, b);
        if (k >= 1 - 1e-9) return { c: 0, m: 0, y: 0, k: 100, a: c.a };
        var d = 1 - k;
        return { c: (1 - r - k) / d * 100, m: (1 - g - k) / d * 100, y: (1 - b - k) / d * 100, k: k * 100, a: c.a };
    }
    function cmykToRgb(c, m, y, k, a) {
        c = _clamp(c, 0, 100) / 100; m = _clamp(m, 0, 100) / 100;
        y = _clamp(y, 0, 100) / 100; k = _clamp(k, 0, 100) / 100;
        return {
            r: 255 * (1 - c) * (1 - k),
            g: 255 * (1 - m) * (1 - k),
            b: 255 * (1 - y) * (1 - k),
            a: a == null ? 1 : a,
        };
    }

    // Oklab / Oklch (Björn Ottosson)
    /** @param {RGBA} c */
    function rgbToOklab(c) {
        var r = _srgbToLin(c.r), g = _srgbToLin(c.g), b = _srgbToLin(c.b);
        var l = _cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        var m = _cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        var s = _cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        return {
            L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
            alpha: c.a,
        };
    }
    function oklabToRgb(L, a, b, alpha) {
        var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
        var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
        var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
        var l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
        var r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
        var g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
        var bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
        return { r: _linToSrgb(r), g: _linToSrgb(g), b: _linToSrgb(bl), a: alpha == null ? 1 : alpha };
    }
    /** @param {RGBA} c */
    function rgbToOklch(c) {
        var lab = rgbToOklab(c);
        var C = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
        var h = C < 1e-6 ? 0 : _normHue(Math.atan2(lab.b, lab.a) * 180 / Math.PI);
        return { L: lab.L, C: C, h: h, alpha: c.a };
    }
    function oklchToRgb(L, C, h, alpha) {
        var rad = h * Math.PI / 180;
        return oklabToRgb(L, C * Math.cos(rad), C * Math.sin(rad), alpha);
    }

    // CIE Lab / LCH (D65)
    /** @param {RGBA} c */
    function rgbToLab(c) {
        var r = _srgbToLin(c.r), g = _srgbToLin(c.g), b = _srgbToLin(c.b);
        var x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
        var y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / 1.00000;
        var z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;
        var f = function (t) { return t > 0.008856 ? _cbrt(t) : 7.787 * t + 16 / 116; };
        var fx = f(x), fy = f(y), fz = f(z);
        return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz), alpha: c.a };
    }
    /** @param {RGBA} c */
    function rgbToLch(c) {
        var lab = rgbToLab(c);
        var C = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
        var h = C < 1e-5 ? 0 : _normHue(Math.atan2(lab.b, lab.a) * 180 / Math.PI);
        return { L: lab.L, C: C, h: h, alpha: c.a };
    }

    // Względna luminancja i kontrast WCAG 2.1
    /** @param {RGBA} c */
    function relativeLuminance(c) {
        return 0.2126 * _srgbToLin(c.r) + 0.7152 * _srgbToLin(c.g) + 0.0722 * _srgbToLin(c.b);
    }
    /** @param {RGBA} c1 @param {RGBA} c2 */
    function contrastRatio(c1, c2) {
        // Kompozycja alfa koloru pierwszoplanowego nad tłem (jeśli c1 ma a < 1)
        var fg = c1;
        if (c1.a < 1) {
            var a = c1.a;
            fg = {
                r: c1.r * a + c2.r * (1 - a),
                g: c1.g * a + c2.g * (1 - a),
                b: c1.b * a + c2.b * (1 - a),
                a: 1,
            };
        }
        var l1 = relativeLuminance(fg), l2 = relativeLuminance(c2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function wcagLevel(ratio) {
        if (ratio >= 7) return 'AAA';
        if (ratio >= 4.5) return 'AA';
        if (ratio >= 3) return 'AA duży tekst';
        return 'Fail';
    }

    // ── Formatowanie wyjścia ───────────────────────────────────────────────────────
    function _hex2(n) {
        var v = _clamp(Math.round(n), 0, 255).toString(16).toUpperCase();
        return v.length < 2 ? '0' + v : v;
    }
    /** @param {RGBA} c */
    function formatHex(c) {
        var h = '#' + _hex2(c.r) + _hex2(c.g) + _hex2(c.b);
        if (c.a < 0.999) h += _hex2(c.a * 255);
        return h;
    }
    /** @param {RGBA} c */
    function formatRgb(c) {
        var r = Math.round(c.r), g = Math.round(c.g), b = Math.round(c.b);
        if (c.a < 0.999) return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + _round(c.a, 2) + ')';
        return 'rgb(' + r + ', ' + g + ', ' + b + ')';
    }
    /** @param {RGBA} c */
    function formatHsl(c) {
        var x = rgbToHsl(c);
        var core = Math.round(x.h) + ', ' + Math.round(x.s) + '%, ' + Math.round(x.l) + '%';
        return c.a < 0.999 ? 'hsla(' + core + ', ' + _round(c.a, 2) + ')' : 'hsl(' + core + ')';
    }
    /** @param {RGBA} c */
    function formatHsv(c) {
        var x = rgbToHsv(c);
        var core = Math.round(x.h) + ', ' + Math.round(x.s) + '%, ' + Math.round(x.v) + '%';
        return c.a < 0.999 ? 'hsv(' + core + ', ' + _round(c.a, 2) + ')' : 'hsv(' + core + ')';
    }
    /** @param {RGBA} c */
    function formatHwb(c) {
        var x = rgbToHwb(c);
        var tail = c.a < 0.999 ? ' / ' + Math.round(c.a * 100) + '%' : '';
        return 'hwb(' + Math.round(x.h) + ' ' + Math.round(x.w) + '% ' + Math.round(x.b) + '%' + tail + ')';
    }
    /** @param {RGBA} c */
    function formatOklch(c) {
        var x = rgbToOklch(c);
        var tail = c.a < 0.999 ? ' / ' + _round(c.a, 2) : '';
        return 'oklch(' + _round(x.L, 3) + ' ' + _round(x.C, 3) + ' ' + _round(x.h, 1) + tail + ')';
    }
    /** @param {RGBA} c */
    function formatOklab(c) {
        var x = rgbToOklab(c);
        var tail = c.a < 0.999 ? ' / ' + _round(c.a, 2) : '';
        return 'oklab(' + _round(x.L, 3) + ' ' + _round(x.a, 3) + ' ' + _round(x.b, 3) + tail + ')';
    }
    /** @param {RGBA} c */
    function formatLab(c) {
        var x = rgbToLab(c);
        var tail = c.a < 0.999 ? ' / ' + _round(c.a, 2) : '';
        return 'lab(' + _round(x.L, 1) + '% ' + _round(x.a, 1) + ' ' + _round(x.b, 1) + tail + ')';
    }
    /** @param {RGBA} c */
    function formatLch(c) {
        var x = rgbToLch(c);
        var tail = c.a < 0.999 ? ' / ' + _round(c.a, 2) : '';
        return 'lch(' + _round(x.L, 1) + '% ' + _round(x.C, 1) + ' ' + _round(x.h, 1) + tail + ')';
    }
    /** @param {RGBA} c */
    function formatCmyk(c) {
        var x = rgbToCmyk(c);
        return 'cmyk(' + Math.round(x.c) + '%, ' + Math.round(x.m) + '%, ' + Math.round(x.y) + '%, ' + Math.round(x.k) + '%)';
    }
    /** @param {RGBA} c @param {string} fmt */
    function formatColor(c, fmt) {
        switch (fmt) {
            case 'hex': return formatHex(c);
            case 'rgb': case 'rgba': return formatRgb(c);
            case 'hsl': case 'hsla': return formatHsl(c);
            case 'hsv': case 'hsb': return formatHsv(c);
            case 'hwb': return formatHwb(c);
            case 'oklch': return formatOklch(c);
            case 'oklab': return formatOklab(c);
            case 'lab': return formatLab(c);
            case 'lch': return formatLch(c);
            case 'cmyk': return formatCmyk(c);
            default: return formatHex(c);
        }
    }

    // ── Parser pojedynczego koloru ─────────────────────────────────────────────────
    /** @param {string} raw @param {{ allowSoloName?: boolean }} [opts] @returns {RGBA | null} */
    function parseColor(raw, opts) {
        var s = String(raw == null ? '' : raw).trim();
        if (!s) return null;
        var m;
        // HEX: #RGB, #RGBA, #RRGGBB, #RRGGBBAA
        if ((m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i))) {
            var h = m[1];
            if (h.length === 3 || h.length === 4) {
                return {
                    r: parseInt(h[0] + h[0], 16),
                    g: parseInt(h[1] + h[1], 16),
                    b: parseInt(h[2] + h[2], 16),
                    a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1,
                };
            }
            return {
                r: parseInt(h.slice(0, 2), 16),
                g: parseInt(h.slice(2, 4), 16),
                b: parseInt(h.slice(4, 6), 16),
                a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
            };
        }
        // Funkcje CSS: rgb(...), hsl(...), hsv(...), hwb(...), oklch(...), oklab(...), cmyk(...)
        if ((m = s.match(/^(rgba?|hsla?|hs[vb]|hwb|oklch|oklab|cmyk)\s*\(([^()]+)\)$/i))) {
            var fn = m[1].toLowerCase();
            var sp = _splitArgs(m[2]);
            var p = sp.parts;
            var alpha = sp.alphaStr != null ? _parseAlpha(sp.alphaStr) : 1;
            if (!isFinite(alpha)) return null;
            if (fn === 'rgb' || fn === 'rgba') {
                if (p.length !== 3 && p.length !== 4) return null;
                var r = _parsePctOrUnit(p[0], 255);
                var g = _parsePctOrUnit(p[1], 255);
                var b = _parsePctOrUnit(p[2], 255);
                if (p.length === 4) alpha = _parseAlpha(p[3]);
                if (!isFinite(r) || !isFinite(g) || !isFinite(b) || !isFinite(alpha)) return null;
                return { r: _clamp(r, 0, 255), g: _clamp(g, 0, 255), b: _clamp(b, 0, 255), a: alpha };
            }
            if (fn === 'hsl' || fn === 'hsla') {
                if (p.length !== 3 && p.length !== 4) return null;
                var hh = _parseAngleDeg(p[0]);
                var ss = _parsePctOrUnit(p[1], 100);
                var ll = _parsePctOrUnit(p[2], 100);
                if (p.length === 4) alpha = _parseAlpha(p[3]);
                if (!isFinite(hh) || !isFinite(ss) || !isFinite(ll) || !isFinite(alpha)) return null;
                return hslToRgb(hh, ss, ll, alpha);
            }
            if (fn === 'hsv' || fn === 'hsb') {
                if (p.length !== 3 && p.length !== 4) return null;
                var hv = _parseAngleDeg(p[0]);
                var sv = _parsePctOrUnit(p[1], 100);
                var vv = _parsePctOrUnit(p[2], 100);
                if (p.length === 4) alpha = _parseAlpha(p[3]);
                if (!isFinite(hv) || !isFinite(sv) || !isFinite(vv) || !isFinite(alpha)) return null;
                return hsvToRgb(hv, sv, vv, alpha);
            }
            if (fn === 'hwb') {
                if (p.length !== 3) return null;
                var hw = _parseAngleDeg(p[0]);
                var ww = _parsePctOrUnit(p[1], 100);
                var bw = _parsePctOrUnit(p[2], 100);
                if (!isFinite(hw) || !isFinite(ww) || !isFinite(bw)) return null;
                return hwbToRgb(hw, ww, bw, alpha);
            }
            if (fn === 'oklch') {
                if (p.length !== 3) return null;
                var L = _parsePctOrUnit(p[0], 1);
                var C = _parsePctOrUnit(p[1], 0.4);
                var H = _parseAngleDeg(p[2]);
                if (!isFinite(L) || !isFinite(C) || !isFinite(H)) return null;
                return oklchToRgb(L, C, H, alpha);
            }
            if (fn === 'oklab') {
                if (p.length !== 3) return null;
                var Lo = _parsePctOrUnit(p[0], 1);
                var ao = _parsePctOrUnit(p[1], 0.4);
                var bo = _parsePctOrUnit(p[2], 0.4);
                if (!isFinite(Lo) || !isFinite(ao) || !isFinite(bo)) return null;
                return oklabToRgb(Lo, ao, bo, alpha);
            }
            if (fn === 'cmyk') {
                if (p.length !== 4) return null;
                var c1 = _parsePctOrUnit(p[0], 100);
                var m1 = _parsePctOrUnit(p[1], 100);
                var y1 = _parsePctOrUnit(p[2], 100);
                var k1 = _parsePctOrUnit(p[3], 100);
                if (!isFinite(c1) || !isFinite(m1) || !isFinite(y1) || !isFinite(k1)) return null;
                return cmykToRgb(c1, m1, y1, k1, alpha);
            }
            return null;
        }
        // Nazwa koloru (CSS lub PL)
        var folded = _fold(s).replace(/\s+/g, '');
        if (/^[a-z]+$/.test(folded)) {
            if (opts && opts.allowSoloName === false && SOLO_BLOCK[folded]) return null;
            var hex = CSS_COLORS[folded] || PL_COLORS[folded];
            if (hex) return parseColor(hex);
        }
        return null;
    }

    // Dzielenie dwóch kolorów bez łącznika: „#fff #12F999”, „rgb(255 0 0) #000”, „red blue”
    function _splitTwoColors(str) {
        var s = String(str || '').trim();
        if (!s) return null;
        var tokens = [], depth = 0, start = 0;
        for (var i = 0; i <= s.length; i++) {
            var ch = i < s.length ? s.charAt(i) : ' ';
            if (ch === '(') depth++;
            else if (ch === ')' && depth > 0) depth--;
            else if (depth === 0 && /\s/.test(ch)) {
                var tok = s.slice(start, i).trim();
                if (tok) tokens.push(tok);
                start = i + 1;
            }
        }
        if (tokens.length === 2) {
            var a = parseColor(tokens[0]), b = parseColor(tokens[1]);
            if (a && b) return [a, b];
        }
        return null;
    }

    function _colorExplain(c, title) {
        return {
            title: title || 'Kolor',
            color: {
                type: 'swatch',
                css: formatRgb(c),
                hex: formatHex(c),
            },
            textRows: [
                ['HEX', formatHex(c)],
                ['RGB', formatRgb(c)],
                ['HSL', formatHsl(c)],
                ['OKLCH', formatOklch(c)],
                ['CMYK', formatCmyk(c)],
            ],
        };
    }

    function _makeColorResult(c, targetFmt, title) {
        var fmt = targetFmt || 'hex';
        var txt = formatColor(c, fmt);
        return {
            value: null,
            unit: null,
            text: txt,
            kind: 'color',
            exact: true,
            explain: _colorExplain(c, title),
        };
    }

    var FORMAT_RE = '(hex|rgba?|hsla?|hs[vb]|hwb|oklch|oklab|lab|lch|cmyk)';

    /**
     * Główny punkt wejścia dla smart-parser.js.
     * @param {string} raw
     */
    function evalColorExpression(raw) {
        var s = String(raw == null ? '' : raw).trim();
        if (!s) return null;
        var low = _fold(s).replace(/\s+/g, ' ');
        var m;

        // 1. Opcjonalna konwersja końcowa: „<operacja/kolor> as/na/w/to/in <format>”
        var targetFmt = null;
        var body = s;
        var mConv = s.match(new RegExp('^(.+?)\\s+(?:as|na|to|in|w|jako)\\s+' + FORMAT_RE + '\\s*$', 'i'));
        if (mConv) {
            targetFmt = mConv[2].toLowerCase();
            body = mConv[1].trim();
        }
        var bodyLow = _fold(body).replace(/\s+/g, ' ');

        // 2. Kontrast WCAG: „contrast #fff on #12F999”, „contrast #fff #12F999”, „kontrast biały na #2563eb”
        if (!targetFmt && (m = bodyLow.match(/^(?:contrast|kontrast)\s+(.+)$/))) {
            var restC = body.slice(body.search(/\s/) + 1).trim();
            var pairC = null;
            var sepC = restC.match(/^(.+?)\s+(?:on|na|and|i|z|vs|with|kontra)\s+(.+)$/i);
            if (sepC) {
                var c1 = parseColor(sepC[1]), c2 = parseColor(sepC[2]);
                if (c1 && c2) pairC = [c1, c2];
            }
            if (!pairC) pairC = _splitTwoColors(restC);
            if (pairC) {
                var ratio = contrastRatio(pairC[0], pairC[1]);
                var r2 = _round(ratio, 2);
                var lvl = wcagLevel(ratio);
                var ratioStr = r2.toFixed(2).replace('.', ',') + ':1';
                return {
                    value: r2,
                    unit: null,
                    text: ratioStr + ' (' + lvl + ')',
                    kind: 'color',
                    exact: true,
                    explain: {
                        title: 'Kontrast WCAG 2.1',
                        color: {
                            type: 'contrast',
                            fg: formatRgb(pairC[0]),
                            bg: formatRgb(pairC[1]),
                            ratio: ratioStr,
                            level: lvl,
                        },
                        textRows: [
                            ['Współczynnik', ratioStr],
                            ['Ocena WCAG', lvl],
                            ['Tekst / tło', formatHex(pairC[0]) + ' / ' + formatHex(pairC[1])],
                            ['Progi', 'AA 4,5:1 · AAA 7:1 · duży 3:1'],
                        ],
                    },
                };
            }
            return null;
        }

        // 3. Odczyt składowych: „hue of #12F999”, „luminance of #fff”, „red of tomato”, „barwa #12F999”
        if (!targetFmt && (m = bodyLow.match(/^(hue|barwa|saturation|nasycenie|lightness|jasnosc|luminance|luminancja|red|czerwony|green|zielony|blue|niebieski|alpha|opacity|przezroczystosc)\s+(?:of|z|dla|koloru)?\s*(.+)$/))) {
            var prop = m[1];
            var colRaw = body.slice(body.length - m[2].length).trim();
            // Upewnij się, że dopasowaliśmy prawdziwą składową, a nie kolor „czerwony na hex”
            var colP = parseColor(colRaw);
            if (colP) {
                var hslP = rgbToHsl(colP);
                var val = 0, unitP = null;
                if (prop === 'hue' || prop === 'barwa') { val = _round(hslP.h, 1); unitP = '°'; }
                else if (prop === 'saturation' || prop === 'nasycenie') { val = _round(hslP.s, 1); unitP = '%'; }
                else if (prop === 'lightness' || prop === 'jasnosc') { val = _round(hslP.l, 1); unitP = '%'; }
                else if (prop === 'luminance' || prop === 'luminancja') { val = _round(relativeLuminance(colP), 4); }
                else if (prop === 'red' || prop === 'czerwony') { val = Math.round(colP.r); }
                else if (prop === 'green' || prop === 'zielony') { val = Math.round(colP.g); }
                else if (prop === 'blue' || prop === 'niebieski') { val = Math.round(colP.b); }
                else { val = _round(colP.a * 100, 1); unitP = '%'; }
                return { value: val, unit: unitP, text: null, kind: 'number', exact: true };
            }
        }

        // 4. Mieszanie: „mix red and blue”, „mix red blue”, „mix 30% red and blue”, „zmieszaj 30% #fff z #000”
        if ((m = bodyLow.match(/^(?:mix|zmieszaj|mieszaj)\s+(.+)$/))) {
            var restM = body.slice(body.search(/\s/) + 1).trim();
            var weight = 0.5;
            var wPre = restM.match(/^([\d.,]+)\s*%\s+(.+)$/);
            if (wPre) {
                weight = _clamp(_parseNum(wPre[1]) / 100, 0, 1);
                restM = wPre[2].trim();
            } else {
                var wPost = restM.match(/^(.+?)\s+([\d.,]+)\s*%$/);
                if (wPost) {
                    weight = _clamp(_parseNum(wPost[2]) / 100, 0, 1);
                    restM = wPost[1].trim();
                }
            }
            var pairM = null;
            var sepM = restM.match(/^(.+?)\s+(?:and|i|z|\+|with)\s+(.+)$/i);
            if (sepM) {
                var m1 = parseColor(sepM[1]), m2 = parseColor(sepM[2]);
                if (m1 && m2) pairM = [m1, m2];
            }
            if (!pairM) pairM = _splitTwoColors(restM);
            if (pairM) {
                var aM = pairM[0], bM = pairM[1];
                var mixed = {
                    r: aM.r * weight + bM.r * (1 - weight),
                    g: aM.g * weight + bM.g * (1 - weight),
                    b: aM.b * weight + bM.b * (1 - weight),
                    a: aM.a * weight + bM.a * (1 - weight),
                };
                var pctA = Math.round(weight * 100);
                return _makeColorResult(mixed, targetFmt || 'hex', 'Mieszanka ' + pctA + '% / ' + (100 - pctA) + '%');
            }
            return null;
        }

        // 5. Modyfikacje: lighten / darken / saturate / desaturate (PL + EN)
        if ((m = bodyLow.match(/^(lighten|rozjasnij|darken|przyciemnij|saturate|nasyc|desaturate|odsyc)\s+(.+)$/))) {
            var op = m[1];
            var restOp = body.slice(body.search(/\s/) + 1).trim();
            var amount = 10;
            var mAmt = restOp.match(/^(.+?)\s+(?:by|o)\s+([\d.,]+)\s*%?$/i);
            if (mAmt) {
                amount = _parseNum(mAmt[2]);
                restOp = mAmt[1].trim();
            } else if ((mAmt = restOp.match(/^(?:by|o)\s+([\d.,]+)\s*%?\s+(.+)$/i))) {
                amount = _parseNum(mAmt[1]);
                restOp = mAmt[2].trim();
            }
            var baseOp = parseColor(restOp);
            if (baseOp && isFinite(amount)) {
                var hslOp = rgbToHsl(baseOp);
                if (op === 'lighten' || op === 'rozjasnij') hslOp.l = _clamp(hslOp.l + amount, 0, 100);
                else if (op === 'darken' || op === 'przyciemnij') hslOp.l = _clamp(hslOp.l - amount, 0, 100);
                else if (op === 'saturate' || op === 'nasyc') hslOp.s = _clamp(hslOp.s + amount, 0, 100);
                else hslOp.s = _clamp(hslOp.s - amount, 0, 100);
                return _makeColorResult(hslToRgb(hslOp.h, hslOp.s, hslOp.l, baseOp.a), targetFmt || 'hex', 'Kolor');
            }
            return null;
        }

        // 6. Invert / complementary (PL + EN)
        if ((m = bodyLow.match(/^(invert|odwroc|complementary|dopelniajacy|dopelnienie)\s+(.+)$/))) {
            var opInv = m[1];
            var restInv = body.slice(body.search(/\s/) + 1).trim();
            var baseInv = parseColor(restInv);
            if (baseInv) {
                if (opInv === 'invert' || opInv === 'odwroc') {
                    return _makeColorResult({ r: 255 - baseInv.r, g: 255 - baseInv.g, b: 255 - baseInv.b, a: baseInv.a }, targetFmt || 'hex', 'Kolor odwrócony');
                }
                var hslComp = rgbToHsl(baseInv);
                return _makeColorResult(hslToRgb(hslComp.h + 180, hslComp.s, hslComp.l, baseInv.a), targetFmt || 'hex', 'Kolor dopełniający');
            }
            return null;
        }

        // 7. Przezroczystość: „tomato at 50%”, „#12F999 z przezroczystością 50%”
        if ((m = body.match(/^(.+?)\s+(?:at|z\s+przezroczysto[sś]ci[aą]|alpha)\s+([\d.,]+)\s*%?\s*$/i))) {
            var baseA = parseColor(m[1]);
            var aVal = _parseAlpha(m[2] + (body.trim().slice(-1) === '%' ? '%' : ''));
            if (baseA && isFinite(aVal)) {
                var outA = { r: baseA.r, g: baseA.g, b: baseA.b, a: aVal };
                return _makeColorResult(outA, targetFmt || 'rgb', 'Kolor z przezroczystością');
            }
        }

        // 8. Konwersja lub samodzielny kolor („tomato as hex”, „#12F999 as oklch”, „rgb(18 249 153)”, „#12F999”)
        var solo = parseColor(body, { allowSoloName: !!targetFmt });
        if (solo) {
            // Jeśli wejście było już w HEX bez żądanego formatu — pokaż HEX + pełne explain z RGB/HSL/OKLCH/CMYK.
            // Jeśli wejście było nazwą lub rgb/hsl/oklch bez żądanego formatu — pokaż HEX jako główny wynik.
            return _makeColorResult(solo, targetFmt || 'hex', 'Kolor');
        }

        return null;
    }

    var API = {
        parseColor: parseColor,
        evalColorExpression: evalColorExpression,
        contrastRatio: contrastRatio,
        relativeLuminance: relativeLuminance,
        formatColor: formatColor,
        rgbToOklch: rgbToOklch,
        rgbToHsl: rgbToHsl,
        rgbToCmyk: rgbToCmyk,
    };

    if (typeof window !== 'undefined') window.MATM0_COLOR = API;
    if (typeof self !== 'undefined') self.MATM0_COLOR = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
