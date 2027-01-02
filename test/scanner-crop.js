// Wycinek dla modelu (readCrop w js/scanner.js): wzór bez krawędzi ma dać co do bajtu to samo, co bez szukania krawędzi.
// Uruchom: node test/scanner-crop.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const F = require('../js/formula-image.js');

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    if (fail <= 40) console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}

/** Canvas z tym, czego używa cropToImage (zmniejszanie = średnia po polu). */
class Canvas {
    constructor(w = 0, h = 0) { this.width = w; this.height = h; this.d = new Uint8ClampedArray(0); }
    getContext() {
        return {
            fillRect: () => { this.d = new Uint8ClampedArray(this.width * this.height * 4).fill(255); },
            drawImage: (s, sx, sy, sw, sh, _x, _y, tw, th) => {
                if (!s.width || !s.height) return;
                const fx = sw / tw, fy = sh / th;
                for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
                    const x0 = sx + x * fx, y0 = sy + y * fy, sum = [0, 0, 0];
                    let n = 0;
                    for (let v = Math.floor(y0); v < y0 + fy - 1e-9 && v < s.height; v++) for (let u = Math.floor(x0); u < x0 + fx - 1e-9 && u < s.width; u++) {
                        const q = (Math.min(v + 1, y0 + fy) - Math.max(v, y0)) * (Math.min(u + 1, x0 + fx) - Math.max(u, x0)), i = (v * s.width + u) * 4;
                        for (let c = 0; c < 3; c++) sum[c] += q * s.d[i + c];
                        n += q;
                    }
                    if (n) for (let c = 0; c < 3; c++) this.d[(y * tw + x) * 4 + c] = sum[c] / n;
                }
            },
            getImageData: () => ({ data: new Uint8ClampedArray(this.d) }),
        };
    }
}
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'scanner.js'), 'utf8');
function scanner(fimg) {
    const win = { MATM0_FIMG: fimg, addEventListener() {} };
    vm.runInNewContext(code, { window: win, document: { createElement: () => new Canvas(), addEventListener() {} }, location: { search: '' }, navigator: {}, console, URLSearchParams, Uint8ClampedArray, setTimeout, clearTimeout });
    return win.MATM0_SCANNER;
}
const S = scanner(F), plain = scanner({ ...F, edgeNear: () => null }); // plain: ten sam skaner bez szukania krawędzi

function paper(w, h, v = 240) { const c = new Canvas(w, h); c.d = new Uint8ClampedArray(w * h * 4).fill(255); for (let i = 0; i < c.d.length; i++) if (i % 4 < 3) c.d[i] = v; return c; }
function rect(c, x0, y0, w, h, v) {
    for (let y = Math.max(0, y0); y < Math.min(c.height, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(c.width, x0 + w); x++) c.d.fill(v, (y * c.width + x) * 4, (y * c.width + x) * 4 + 3);
}
/** Kreska o grubości t z gładkim brzegiem. */
function stroke(c, x0, y0, x1, y1, t, v) {
    const L = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - t)); y <= Math.min(c.height - 1, Math.ceil(Math.max(y0, y1) + t)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - t)); x <= Math.min(c.width - 1, Math.ceil(Math.max(x0, x1) + t)); x++) {
        const q = Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / L)), a = Math.min(1, Math.max(0, t / 2 + 0.5 - Math.hypot(x - x0 - q * (x1 - x0), y - y0 - q * (y1 - y0))));
        if (a) { const i = (y * c.width + x) * 4; for (let k = 0; k < 3; k++) c.d[i + k] = c.d[i + k] * (1 - a) + v * a; }
    }
}
const arc = (cx, cy, rx, ry, a, b) => Array.from({ length: 13 }, (_, i) => { const q = (a + (b - a) * i / 12) * Math.PI / 180; return [cx + rx * Math.cos(q), cy + ry * Math.sin(q)]; });
/** Znaki z kresek: szerokość i łamane, wysokość cyfry = 1. @type {Record<string, [number, number[][][]]>} */
const GLYPHS = {
    0: [0.6, [arc(0.3, 0.5, 0.27, 0.48, 0, 360)]], 1: [0.45, [[[0.05, 0.25], [0.28, 0.02], [0.28, 0.98]]]], 2: [0.6, [[...arc(0.3, 0.27, 0.26, 0.25, 190, 380), [0.04, 0.98], [0.56, 0.98]]]],
    3: [0.6, [arc(0.28, 0.26, 0.25, 0.24, 200, 450), arc(0.28, 0.74, 0.27, 0.25, 270, 510)]], 5: [0.6, [[[0.52, 0.02], [0.1, 0.02], [0.07, 0.45]], arc(0.28, 0.68, 0.27, 0.3, 235, 500)]],
    7: [0.6, [[[0.04, 0.02], [0.56, 0.02], [0.2, 0.98]]]], x: [0.6, [[[0.05, 0.35], [0.55, 0.98]], [[0.55, 0.35], [0.05, 0.98]]]], l: [0.2, [[[0.1, 0], [0.1, 0.98]]]],
    '+': [0.7, [[[0.06, 0.55], [0.64, 0.55]], [[0.35, 0.26], [0.35, 0.84]]]], '-': [0.6, [[[0.06, 0.55], [0.54, 0.55]]]], '=': [0.7, [[[0.06, 0.42], [0.64, 0.42]], [[0.06, 0.68], [0.64, 0.68]]]],
    '|': [0.25, [[[0.12, -0.12], [0.12, 1.12]]]], '/': [0.5, [[[0.45, -0.05], [0.05, 1.05]]]], '(': [0.35, [arc(0.45, 0.5, 0.38, 0.62, 100, 260)]], ')': [0.35, [arc(-0.1, 0.5, 0.38, 0.62, -80, 80)]],
    '[': [0.35, [[[0.3, -0.12], [0.1, -0.12], [0.1, 1.12], [0.3, 1.12]]]], ']': [0.35, [[[0.05, -0.12], [0.25, -0.12], [0.25, 1.12], [0.05, 1.12]]]], ' ': [0.3, []],
};
const width = (text) => [...text].reduce((n, ch) => n + GLYPHS[ch][0] + 0.12, -0.12);
/** Pismo: h wysokość cyfry, t grubość (część h), slant pochylenie, stick: jedynka jako sama kreska. */
function write(c, text, x, y, { h, t, slant = 0, stick = false }, v = 25) {
    for (const ch of text) {
        for (const line of stick && ch === '1' ? [[[0.2, 0.02], [0.2, 0.98]]] : GLYPHS[ch][1]) for (let i = 1; i < line.length; i++) {
            const at = ([px, py]) => [x + (px + slant * (0.5 - py)) * h, y + py * h];
            stroke(c, ...at(line[i - 1]), ...at(line[i]), Math.max(1, t * h), v);
        }
        x += (GLYPHS[ch][0] + 0.12) * h;
    }
}
/** Rozmiar i rysowanie wzoru; „;” oddziela wiersze, znaki przed i po „:” to kreski na całą wysokość (wyznacznik, macierz). */
function formula(spec, f) {
    const m = /^([|[]):(.*):([|\]])$/.exec(spec), rows = (m ? m[2] : spec).split(';'), inner = Math.max(...rows.map(width)) * f.h, H = (rows.length * 1.5 - 0.5) * f.h, over = /[|[\]()/]/.test(spec) ? 0.14 * f.h : 0;
    const side = m ? 0.45 * f.h : 0, lean = Math.abs(f.slant || 0) * f.h / 2, tt = Math.max(1, f.t * f.h);
    return {
        w: Math.ceil(inner + 2 * side + 2 * lean + tt), h: Math.ceil(H + 2 * over + tt),
        draw: (c, x, y, v = 25) => {
            const top = y + over + tt / 2, bot = top + H, l = x + tt / 2, r = x + Math.ceil(inner + 2 * side + 2 * lean + tt) - tt / 2 - 1;
            rows.forEach((row, i) => write(c, row, x + side + lean + tt / 2, top + i * 1.5 * f.h, f, v));
            if (m) for (const [q, d] of [[l, 1], [r, -1]]) {
                stroke(c, q, top - over, q, bot + over, tt, v);
                if (m[1] === '[') for (const yy of [top - over, bot + over]) stroke(c, q, yy, q + d * 0.2 * f.h, yy, tt, v);
            }
        },
    };
}
const same = (a, b) => Object.is(a.width, b.width) && Object.is(a.height, b.height) && !a.edge && Buffer.compare(Buffer.from(a.data.buffer), Buffer.from(b.data.buffer)) === 0;
const sizes = (a, b) => ({ jest: [a.width, a.height, a.edge], ma: [b.width, b.height] });
/** Bez zmian co do bajtu i bez znacznika. */
const untouched = (name, c, r) => { const a = S.readCrop(c, r), b = plain.readCrop(c, r); ok(name, same(a, b), sizes(a, b)); };
/** Nic nie ucięte; znacznik „sprawdź” dozwolony. */
const whole = (name, c, r) => { const a = S.readCrop(c, r), b = plain.readCrop(c, r); ok(name, a.width === b.width && a.height === b.height, sizes(a, b)); };

// 1. Zrzut wycięty tuż przy wzorze: ramką jest cały obraz
for (const spec of ['|x-3|', '[2+x]', '[0,1)'.replace(',', ' '), '1+2+x', '2+x+1', '25+31', '125+37', '|2+x|', '|:1 2;3 5:|', '[:1 2;3 5:]', 'l/1']) for (const h of [14, 28, 60, 110]) for (const t of [0.05, 0.13]) for (const pad of [0, 0.02, 0.05]) {
    const f = formula(spec, { h, t, stick: true }), m = Math.round(pad * f.h), c = paper(f.w + 2 * m, f.h + 2 * m, 245);
    f.draw(c, m, m);
    untouched(`ciasny zrzut ${spec}, pismo ${h}, grubość ${t}, margines ${pad}`, c, { x: 0, y: 0, w: c.width, h: c.height });
}
// zapas tylko z jednej strony (wzór przy górnym albo dolnym brzegu obrazu) to też brak zapasu
for (const top of [true, false]) {
    const f = formula('|x-3|', { h: 40, t: 0.08 }), c = paper(f.w + 200, f.h + 100);
    f.draw(c, 100, top ? 0 : 100);
    untouched('zapas tylko ' + (top ? 'pod' : 'nad') + ' wzorem', c, { x: 95, y: top ? 0 : 100, w: f.w + 10, h: f.h });
}

// 2. Ramka ciasna w pionie: kreski wyznacznika, macierzy i modułu wystają ponad nią i pod nią
for (const spec of ['|:1 2;3 5:|', '[:1 2;3 5:]', '|:x+1;x-2:|', '|x-3|']) for (const h of [20, 40, 70]) for (const t of [0.05, 0.13]) for (const out of [0.1, 0.16, 0.25, 0.4]) {
    const f = formula(spec, { h, t }), P = 3 * f.h, c = paper(f.w + 2 * P, f.h + 2 * P), fh = Math.round(f.h / (1 + 2 * out)), y = P + Math.round((f.h - fh) / 2);
    f.draw(c, P, P);
    whole(`ramka ciasna w pionie ${spec}, pismo ${h}, grubość ${t}, kreski wystają ${out}`, c, { x: P - 6, y, w: f.w + 12, h: fh });
    const d = paper(c.width, c.height, 22); f.draw(d, P, P, 235);
    whole(`to samo na ciemnym ekranie ${spec}, pismo ${h}, grubość ${t}, kreski wystają ${out}`, d, { x: P - 6, y, w: f.w + 12, h: fh });
}

// 3. Rzadka kratka (w otoczeniu najwyżej 4 linie): znak stojący na linii zostaje
for (const [spec, at] of [['25+31', 'r'], ['-5+3', 'l'], ['|x-3|', 'r'], ['|x-3|', 'l'], ['125+37', 'l']]) for (const h of [28, 60]) for (const grey of [150, 185]) for (const thick of [2, 4]) {
    const f = formula(spec, { h, t: 0.08, stick: true }), P = 4 * f.h, c = paper(f.w + 2 * P, f.h + 2 * P), cell = Math.round(1.02 * f.w + 0.2 * h), m = Math.round(0.15 * f.h);
    const line = at === 'r' ? P + f.w - Math.round(0.24 * h) : P + Math.round(0.24 * h);
    for (let x = line % cell; x < c.width; x += cell) rect(c, x, 0, thick, c.height, grey);
    for (let y = (P + f.h + 3) % cell; y < c.height; y += cell) rect(c, 0, y, c.width, thick, grey);
    f.draw(c, P, P);
    whole(`rzadka kratka ${grey}/${thick} px, ${spec}, linia z ${at === 'r' ? 'prawej' : 'lewej'}, pismo ${h}`, c, { x: P - m, y: P - m, w: f.w + 2 * m, h: f.h + 2 * m });
}

// brzeg karty i samotna długa linia (margines zeszytu) dalej są odcinane, krótsza kreska tylko daje „sprawdź”
for (const [name, len, cutOff] of [['margines przez całą kartkę', 9, true], ['kreska trochę wyższa niż ramka', 0.3, false], ['brzeg panelu', 0, true]]) for (const text of ['25+37', '|x-3|', '1+2']) for (const h of [28, 60]) {
    const f = formula(text, { h, t: 0.08 }), P = 4 * f.h, c = paper(f.w + 2 * P, f.h + 2 * P), m = Math.round(0.2 * f.h) + 12, fh = f.h + 2 * m;
    if (len) rect(c, P - m + 2, Math.round(P - m - len * fh), 2, Math.round(fh * (1 + 2 * len)), 90); else rect(c, 0, 0, P - m + 4, c.height, 60);
    f.draw(c, P, P);
    const r = { x: P - m, y: P - m, w: f.w + 2 * m, h: fh }, a = S.readCrop(c, r);
    ok(`${name}, ${text}, pismo ${h}`, a.edge && a.height === fh && (cutOff ? a.width < r.w - 3 && a.width >= f.w + m : a.width === r.w), [a.width, a.height, r.w, f.w, a.edge]);
}

// 4. Ramka poza obrazem i obraz bez wymiarów: jak bez szukania krawędzi, bez wyjątku
{
    const c = paper(400, 300); write(c, '2+x', 140, 20, { h: 40, t: 0.1 });
    const edge = paper(400, 200); rect(edge, 0, 0, 120, 200, 50); write(edge, '2+x', 140, 175, { h: 20, t: 0.12 });
    const video = Object.assign(paper(0, 0), { videoWidth: 0, videoHeight: 0 });
    for (const [name, src, r] of [
        ['pod obrazem', c, { x: 100, y: 310, w: 100, h: 50 }], ['wystaje górą', c, { x: 100, y: -20, w: 160, h: 100 }], ['wystaje dołem przy krawędzi', edge, { x: 100, y: 169, w: 200, h: 100 }],
        ['wideo 0×0', video, { x: 10, y: 100, w: 50, h: 50 }], ['zerowa szerokość', c, { x: 140, y: 10, w: 0, h: 60 }], ['zerowa wysokość', c, { x: 140, y: 40, w: 60, h: 0 }],
        ['NaN', c, { x: NaN, y: 10, w: 100, h: 60 }], ['z prawej za obrazem', c, { x: 500, y: 100, w: 80, h: 50 }],
    ]) {
        let a = null, b = null, err = '';
        try { b = plain.readCrop(src, r); } catch (e) { err = 'wzorzec: ' + e.message; }
        try { a = S.readCrop(src, r); } catch (e) { err += ' ' + e.message; }
        ok('ramka ' + name, a && b ? same(a, b) : !a && !b, err || (a && b && sizes(a, b)));
    }
    // pusta, jednolita ramka obok brzegu karty: nic w niej nie stoi, więc nie ma czego gubić (próg pisma spadał do zera i każdy piksel był „pismem”)
    const empty = paper(400, 200, 240); rect(empty, 0, 0, 100, 200, 60);
    ok('pusta ramka obok krawędzi karty', F.edgeNear({ data: empty.d, width: 400, height: 200 }, { x: 120, y: 70, w: 100, h: 40 }) === null);
    // ramka wystająca w lewo: ucięcie liczone od widocznej części, pismo zostaje
    const side = paper(400, 300); rect(side, 0, 0, 40, 300, 50); write(side, '2+x', 60, 130, { h: 40, t: 0.1 });
    const cut = S.readCrop(side, { x: -30, y: 120, w: 230, h: 60 });
    ok('ramka wystaje w lewo za brzeg karty: odcięty sam brzeg', cut.edge && cut.width > 172 && cut.width < 190 && cut.height === 60, [cut.width, cut.height, cut.edge]);
    for (const box of [{ x: 20, y: 60, w: 100, h: 40 }, { x: 0, y: -10, w: 100, h: 40 }, { x: NaN, y: NaN, w: NaN, h: NaN }]) ok('edgeNear: ramka poza obrazem ' + JSON.stringify(box), (() => { try { return F.edgeNear({ data: paper(200, 50).d, width: 200, height: 50 }, box) === null; } catch { return false; } })());
}

// 5. Ogólnie: dowolny wzór bez krawędzi, margines 0–20%, różne pismo = wycinek co do bajtu bez zmian
{
    let seed = 20261225;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
    const pick = (list) => list[Math.floor(rnd() * list.length)], from = (a, b) => a + rnd() * (b - a);
    const specs = ['1+2', '125+37', '25+31', '|x-3|', '|x-3|=5', '[0 1)', '(x+1)(x-1)', '-5+3', '111-11', '1/l', 'l+l', '2|7', '|:1 2;3 5:|', '[:1 2 3;5 7 0;3 1 2:]', '|:1 2 3;5 7 0;3 1 2:|', '[:x;1:]', 'x+x=3;x-x=1', '|', '1'];
    for (let i = 0; i < 700; i++) {
        const spec = pick(specs), f = { h: Math.round(from(12, 110)), t: from(0.04, 0.17), slant: pick([0, 0, 0.12, 0.2]), stick: rnd() < 0.5 }, form = formula(spec, f), dark = rnd() < 0.25, bg = dark ? from(8, 45) : from(170, 255), ink = dark ? from(190, 250) : from(0, 70);
        const mx = Math.round(from(0, 0.2) * form.h), my = Math.round(from(0, 0.2) * form.h), page = rnd() < 0.5, P = page ? Math.round(from(0.3, 2) * form.h) : 0, noise = pick([0, 0, 4, 9]);
        const c = paper(form.w + 2 * (mx + P), form.h + 2 * (my + P), bg);
        form.draw(c, mx + P, my + P, ink);
        if (noise) for (let k = 0; k < c.d.length; k += 4) { const q = (rnd() + rnd() - 1) * noise; for (let j = 0; j < 3; j++) c.d[k + j] += q; }
        untouched(`wzór bez krawędzi nr ${i}: ${spec} ${JSON.stringify({ ...f, mx, my, P, dark, noise })}`, c, { x: P, y: P, w: form.w + 2 * mx, h: form.h + 2 * my });
    }
}

console.log(fail ? `❌ scanner-crop: ${fail} błędów (${pass} OK)` : `✅ scanner-crop: ${pass} OK`);
process.exit(fail ? 1 : 0);
