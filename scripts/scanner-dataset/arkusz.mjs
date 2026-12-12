// @ts-check
// Arkusz do przepisania ręcznie (etap B skanera): wzory z szablonów (ziarno = powtarzalnie), wzorzec JSON do pomiaru
// i strona HTML/PDF do przepisania w zeszycie. Każdy wzór sprawdzony: tłumacz apki z czystego LaTeX-u daje oczekiwany
// zapis — błąd w pomiarze to wina modelu albo ramki, nie tłumacza.
//
// Użycie: node scripts/scanner-dataset/arkusz.mjs [--name=arkusz-01] [--seed=1] [--pages=15] [--no-pdf] [--no-fixed]
//   → scripts/scanner-dataset/<name>.json (wzorzec, w gicie), output/scanner-dataset/<name>.html i .pdf
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sameMath } from '../scanner-bench/same-math.mjs';

const require = createRequire(import.meta.url);
const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '../..');
const { latexToExpr } = require(path.join(ROOT, 'js/latex-to-expr.js'));

const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const NAME = arg('name', 'arkusz-01');
const SEED = Number(arg('seed', '1'));
const PAGES = Number(arg('pages', '15'));
const PER_PAGE = 8;

/** mulberry32: mały, powtarzalny generator liczb (to samo ziarno = ten sam arkusz). */
function rng(/** @type {number} */ seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const rand = rng(SEED);
const int = (/** @type {number} */ lo, /** @type {number} */ hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = (/** @type {any[]} */ xs) => xs[Math.floor(rand() * xs.length)];
// cyfry, które model myli w tym piśmie (zgłoszenia 2026-12-12: otwarta 4, 7/2/9, 1 z daszkiem) — częściej
const HARD = '47192';
/** Liczba z [lo, hi]; z trzech losowań wygrywa ta z największą liczbą „trudnych” cyfr. */
function n(/** @type {number} */ lo, /** @type {number} */ hi) {
    let best = int(lo, hi), score = -1;
    for (let k = 0; k < 3; k++) {
        const c = k ? int(lo, hi) : best, s = [...String(c)].filter((d) => HARD.includes(d)).length;
        if (s > score) { best = c; score = s; }
    }
    return best;
}
const dec = () => `${n(1, 19)},${n(1, 9)}`; // ułamek dziesiętny z przecinkiem (jak w polskiej szkole)
const L = (/** @type {string} */ s) => s.replace(/(\d),(\d)/g, '$1{,}$2'); // przecinek w LaTeX-u bez odstępu

/** @typedef {{ latex: string, expr: string }} Wzor */
/** @type {Record<string, { name: string, tpl: (() => Wzor)[] }>} */
const CATS = {
    A: { name: 'kolejność działań z „:” i „·”', tpl: [
        () => { const b = n(2, 9), c = n(1, 9), a = (b + c) * n(2, 9), d = n(2, 9), e = n(2, 6), f = n(10, 49); return { latex: String.raw`${a}:(${b}+${c})\cdot ${d}-${e}^{2}+${f}`, expr: `${a}/(${b}+${c})*${d}-${e}^2+${f}` }; },
        () => { const b = n(2, 9), a = b * n(2, 9), c = n(6, 15), d = n(1, c - 1), s = n(2, 12), e = n(2, 4); return { latex: String.raw`${a}:${b}\cdot(${c}-${d})+\sqrt{${s * s}}-${e}^{3}`, expr: `${a}/${b}*(${c}-${d})+sqrt(${s * s})-${e}^3` }; },
        () => { const a = n(2, 9), c = n(2, 4), b = n(c * c + 1, c * c + 12), d = n(2, 5), r = d * n(1, 4), e = n(1, 9); return { latex: String.raw`${a}(${b}-${c}^{2})+\sqrt{${r * r}}:${d}-${e}`, expr: `${a}(${b}-${c}^2)+sqrt(${r * r})/${d}-${e}` }; },
        () => { const a = n(2, 29), b = n(2, 29), c = n(2, 9), e = n(2, 9), d = e * n(2, 9); return { latex: String.raw`(${a}+${b})\cdot ${c}-${d}:${e}`, expr: `(${a}+${b})*${c}-${d}/${e}` }; },
        () => { const a = n(20, 99), b = n(2, 9), c = n(2, 9), e = n(6, 15), f = n(1, e - 1), d = (e - f) * n(2, 9); return { latex: String.raw`${a}-${b}\cdot ${c}+${d}:(${e}-${f})`, expr: `${a}-${b}*${c}+${d}/(${e}-${f})` }; },
    ] },
    B: { name: 'ułamek piętrowy', tpl: [
        () => { const b = n(6, 15), c = n(1, b - 1), a = (b - c) * n(2, 12), d = n(2, 9), e = n(2, 4), s = n(2, 9); return { latex: String.raw`\frac{${a}}{${b}-${c}}+${d}\cdot ${e}^{2}-\sqrt{${s * s}}`, expr: `${a}/(${b}-${c})+${d}*${e}^2-sqrt(${s * s})` }; },
        () => { const b = n(2, 9), a = n(1, b - 1), d = n(2, 9), c = n(1, d - 1); return { latex: String.raw`\frac{${a}}{${b}}+\frac{${c}}{${d}}`, expr: `${a}/${b}+${c}/${d}` }; },
        () => { const b = n(2, 9), a = n(1, b - 1), d = n(2, 9), c = n(1, d - 1); return { latex: String.raw`\left(\frac{${a}}{${b}}\right)^{2}-\frac{${c}}{${d}}`, expr: `(${a}/${b})^2-${c}/${d}` }; },
        () => { const a = n(2, 49), b = n(2, 49), c = n(2, 9), d = n(2, 9); return { latex: String.raw`\frac{${a}+${b}}{${c}}\cdot ${d}`, expr: `(${a}+${b})/${c}*${d}` }; },
        () => { const a = n(2, 19), b = n(2, 9), c = n(6, 19), d = n(1, c - 1); return { latex: String.raw`\frac{${a}\cdot ${b}}{${c}-${d}}`, expr: `${a}*${b}/(${c}-${d})` }; },
    ] },
    C: { name: 'potęgi i pierwiastki', tpl: [
        () => { const s = n(2, 12), t = n(2, 5); return { latex: String.raw`\sqrt{${s * s}}+\sqrt[3]{${t ** 3}}`, expr: `sqrt(${s * s})+∛(${t ** 3})` }; },
        () => { const a = n(2, 9), b = n(2, 5); return { latex: String.raw`(-${a})^{2}-(-${b})^{3}`, expr: `(-${a})^2-(-${b})^3` }; },
        () => { const a = n(2, 7), b = n(2, 9), c = n(2, 9); return { latex: String.raw`${a}^{3}-${b}^{2}\cdot ${c}`, expr: `${a}^3-${b}^2*${c}` }; },
        () => { const [a, b] = pick([[3, 4], [6, 8], [5, 12], [8, 15], [9, 12], [12, 16], [7, 24]]); return { latex: String.raw`\sqrt{${a}^{2}+${b}^{2}}`, expr: `sqrt(${a}^2+${b}^2)` }; },
        () => { const a = n(2, 9), b = pick([2, 3, 5, 7, 11]); return { latex: String.raw`${a}\sqrt{${b}}\cdot\sqrt{${b}}`, expr: `${a}sqrt(${b})*sqrt(${b})` }; },
        () => { const a = n(2, 9), c = n(2, 5), b = c + n(1, 4); return { latex: String.raw`${a}^{${b}}:${a}^{${c}}`, expr: `${a}^${b}/${a}^${c}` }; },
    ] },
    D: { name: 'przecinek, minus, procent', tpl: [
        () => { const a = dec(), c = n(2, 9), d = dec(); return { latex: L(String.raw`${a}\cdot ${c}-${d}`), expr: `${a}*${c}-${d}` }; },
        () => { const a = dec(), b = dec(); return { latex: L(String.raw`-${a}+${b}`), expr: `-${a}+${b}` }; },
        () => { const p = pick([5, 10, 15, 20, 25, 30, 40, 50, 75]), k = n(2, 40) * 4; return { latex: String.raw`${p}\%\cdot ${k}`, expr: `${p}%*${k}` }; },
        () => { const a = n(2, 19), b = dec(), d = n(2, 9); return { latex: L(String.raw`(${a}-${b})\cdot(-${d})`), expr: `(${a}-${b})*(-${d})` }; },
        () => { const a = dec(), c = n(2, 9); return { latex: L(String.raw`${a}:${c}`), expr: `${a}/${c}` }; },
        () => { const a = n(2, 19), b = n(2, 19), c = n(2, 9), d = n(2, 9); return { latex: String.raw`-${a}-(-${b})+${c}\cdot(-${d})`, expr: `-${a}-(-${b})+${c}*(-${d})` }; },
    ] },
    E: { name: 'równanie', tpl: [
        () => { const a = n(2, 9), x = n(1, 9), b = n(1, 19); return { latex: String.raw`${a}x+${b}=${a * x + b}`, expr: `${a}x+${b}=${a * x + b}` }; },
        () => { const a = n(2, 7), b = n(1, 9), c = n(2, 9), d = n(1, 19); return { latex: String.raw`${a}(x-${b})=${c}x+${d}`, expr: `${a}(x-${b})=${c}x+${d}` }; },
        () => { const r = n(1, 7), s = n(1, 9); return { latex: String.raw`x^{2}-${r + s}x+${r * s}=0`, expr: `x^2-${r + s}x+${r * s}=0` }; },
        () => { const a = n(2, 9), b = n(1, 9), c = b + n(1, 9); return { latex: String.raw`\frac{x}{${a}}+${b}=${c}`, expr: `x/${a}+${b}=${c}` }; },
        () => { const a = n(1, 19), b = n(2, 9); return { latex: String.raw`\sqrt{x+${a}}=${b}`, expr: `sqrt(x+${a})=${b}` }; },
        () => { const a = n(2, 9), b = n(1, 19), c = n(1, 29), d = n(2, 9); return { latex: String.raw`${a}x-${b}=${c}-${d}x`, expr: `${a}x-${b}=${c}-${d}x` }; },
    ] },
    F: { name: 'nierówność', tpl: [
        () => { const a = n(2, 9), b = n(1, 19), c = n(1, 29); return { latex: String.raw`${a}x-${b}<${c}`, expr: `${a}x-${b}<${c}` }; },
        () => { const a = n(4, 9), c = n(2, a - 1), b = n(1, 19), d = n(1, 19); return { latex: String.raw`${a}x+${b}\geq ${c}x-${d}`, expr: `${a}x+${b}≥${c}x-${d}` }; },
        () => { const a = n(2, 9), b = n(1, 19), c = n(1, 29); return { latex: String.raw`-${a}x+${b}>${c}`, expr: `-${a}x+${b}>${c}` }; },
        () => { const a = n(1, 9), b = n(2, 9), c = n(1, 9); return { latex: String.raw`\frac{x-${a}}{${b}}\leq ${c}`, expr: `(x-${a})/${b}≤${c}` }; },
        () => { const s = n(2, 9); return { latex: String.raw`x^{2}-${s * s}<0`, expr: `x^2-${s * s}<0` }; },
    ] },
    G: { name: 'wartość bezwzględna, logarytm, funkcja', tpl: [
        () => { const a = n(2, 9), b = n(2, 9), c = n(1, 9); return { latex: String.raw`f(x)=${a}x^{2}-${b}x+${c}`, expr: `f(x)=${a}x^2-${b}x+${c}` }; },
        () => { const a = n(2, 9), b = n(1, 19), c = n(1, 19); return { latex: String.raw`|${a}x-${b}|=${c}`, expr: `|${a}x-${b}|=${c}` }; },
        () => { const b = pick([2, 3, 5]), k = n(2, b === 2 ? 6 : 3), c = pick([2, 3, 4, 7, 9]), m = n(1, 2); return { latex: String.raw`\log_{${b}}${b ** k}+\log_{${c}}${c ** m}`, expr: `log_${b}(${b ** k})+log_${c}(${c ** m})` }; },
        () => { const a = n(1, 19), b = n(1, 29), c = n(2, 9); return { latex: String.raw`\left|${a}-${b}\right|\cdot ${c}`, expr: `|${a}-${b}|*${c}` }; },
    ] },
    H: { name: 'granica i suma', tpl: [
        () => { const a = n(1, 9); return { latex: String.raw`\lim_{x\to ${a}}\frac{x^{2}-${a * a}}{x-${a}}`, expr: `lim x→${a} (x^2-${a * a})/(x-${a})` }; },
        () => { const a = n(1, 9), b = n(1, 9), c = n(1, 9), d = n(1, 9); return { latex: String.raw`\lim_{x\to\infty}\frac{${a}x^{2}+${b}}{${c}x^{2}-${d}x}`, expr: `lim x→∞ (${a}x^2+${b})/(${c}x^2-${d}x)` }; },
        () => { const a = n(2, 9); return { latex: String.raw`\lim_{x\to 0}\frac{\sin ${a}x}{x}`, expr: `lim x→0 (sin${a}x)/x` }; },
        () => { const a = n(2, 9); return { latex: String.raw`\lim_{n\to\infty}\left(1+\frac{1}{n}\right)^{${a}n}`, expr: `lim n→∞ (1+1/n)^(${a}n)` }; },
        () => { const k = n(4, 19); return { latex: String.raw`\sum_{k=1}^{${k}}k^{2}`, expr: `Σ(k=1..${k}) k^2` }; },
        () => { const N = n(4, 19), a = n(2, 9), b = n(1, 9); return { latex: String.raw`\sum_{n=1}^{${N}}(${a}n-${b})`, expr: `Σ(n=1..${N}) (${a}n-${b})` }; },
    ] },
};
// ze zgłoszeń 2026-12-12 (kartka na szaro-fioletowej kratce): te same linijki, nowe pismo
const FIXED = [
    { latex: String.raw`36:(4+2)\cdot 3-5^{2}+14`, expr: '36/(4+2)*3-5^2+14' },
    { latex: String.raw`48:6\cdot(7-4)+\sqrt{64}-2^{3}=`, expr: '48/6*(7-4)+sqrt(64)-2^3' },
    { latex: String.raw`5(15-3^{2})+\sqrt{81}:3-4`, expr: '5(15-3^2)+sqrt(81)/3-4' },
    { latex: String.raw`\frac{72}{11-3}+4\cdot 3^{2}-\sqrt{49}`, expr: '72/(11-3)+4*3^2-sqrt(49)' },
];
// „=” na końcu jak w zeszycie („…=” = policz) — tylko przy samych liczbach
const EQ_END = new Set(['A', 'B', 'C', 'D']);

/** Sprawdza wzór tłumaczem apki; zwraca opis kłopotu albo ''. @param {Wzor} w */
function check(w) {
    const r = latexToExpr(w.latex);
    if (r.error || !r.expr) return 'tłumacz: ' + (r.error || 'pusto');
    if (!sameMath(w.expr, r.expr)) return `tłumacz daje ${r.expr}, chcemy ${w.expr}`;
    return '';
}

/** @typedef {{ id: string, page: number, pos: number, cat: string, latex: string, expr: string, unsure: boolean }} Item */
/** @returns {Item[]} */
function build() {
    const cats = Object.keys(CATS);
    const turn = Object.fromEntries(cats.map((c) => [c, int(0, CATS[c].tpl.length - 1)])); // szablony po kolei: każdy się pojawi
    /** @type {Item[]} */ const items = [];
    const seen = new Set();
    for (let p = 1; p <= PAGES; p++) {
        /** @type {{ cat: string, w: Wzor }[]} */ const page = [];
        const useFixed = p === 1 && !process.argv.includes('--no-fixed');
        if (useFixed) FIXED.forEach((w) => page.push({ cat: 'zgłoszenie', w }));
        for (const c of useFixed ? cats.slice(-PER_PAGE + FIXED.length) : cats) {
            const tpl = CATS[c].tpl[turn[c]++ % CATS[c].tpl.length];
            let w = tpl(), tries = 0;
            while ((seen.has(w.latex) || check(w)) && tries++ < 30) w = tpl();
            const bad = check(w);
            if (bad) throw new Error(`szablon ${c}: ${w.latex} — ${bad}`);
            if (EQ_END.has(c) && rand() < 0.25) w = { ...w, latex: w.latex + '=' };
            page.push({ cat: c, w });
        }
        // kolejność na stronie losowa (pozycja nie zdradza rodzaju), zgłoszenia zostają na górze
        const head = useFixed ? page.splice(0, FIXED.length) : [];
        for (let i = page.length - 1; i > 0; i--) { const j = int(0, i); [page[i], page[j]] = [page[j], page[i]]; }
        [...head, ...page].forEach(({ cat, w }, i) => {
            const bad = check(w);
            if (bad) throw new Error(`${w.latex} — ${bad}`);
            seen.add(w.latex);
            items.push({ id: `s${p}w${i + 1}`, page: p, pos: i + 1, cat, latex: w.latex, expr: w.expr, unsure: !!latexToExpr(w.latex).uncertain });
        });
    }
    return items;
}

// znaki na stronę dodatkową: z nich generator sztucznych wzorów może składać nowe linijki w tym samym piśmie
const GLYPHS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '−', ':', '=', '(', ')', 'x', '√'];

/** @param {Item[]} items @param {(latex: string) => string} tex */
function html(items, tex) {
    const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const pages = [];
    for (let p = 1; p <= PAGES; p++) {
        const rows = items.filter((it) => it.page === p).map((it) =>
            `<li><span class="nr">${it.pos}</span><span class="wz">${tex(it.latex)}</span></li>`).join('\n');
        pages.push(`<section class="strona"><h2>Strona ${p}</h2><ol>${rows}</ol></section>`);
    }
    const glyphRows = GLYPHS.map((g) => `<li><span class="wz znak">${esc(g)}</span><span class="raz">× 10</span></li>`).join('');
    pages.push(`<section class="strona dodatkowa"><h2>Strona ${PAGES + 1} (dodatkowa): pojedyncze znaki</h2>
<p>Każdy znak 10 razy w jednym wierszu, co dwie kratki, wiersz pod wierszem co drugą linijkę. √ pisz z kreską u góry nad dwiema kratkami.</p>
<ol class="znaki">${glyphRows}</ol></section>`);
    const css = path.relative(path.join(ROOT, 'output/scanner-dataset'), path.join(ROOT, 'vendor/mathlive/mathlive-static.css'));
    return `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${NAME}: wzory do przepisania</title>
<link rel="stylesheet" href="${css}">
<style>
  body { font: 15px/1.45 -apple-system, system-ui, sans-serif; color: #1d1d1f; max-width: 760px; margin: 24px auto; padding: 0 16px; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 0 0 10px; }
  .instr { background: #f5f5f7; border-radius: 10px; padding: 12px 16px; margin: 12px 0 20px; }
  .instr li { margin: 3px 0; }
  .strona { border: 1px solid #d2d2d7; border-radius: 10px; padding: 14px 18px; margin: 0 0 18px; break-inside: avoid; }
  .strona ol { list-style: none; margin: 0; padding: 0; }
  .strona li { display: flex; align-items: center; gap: 14px; min-height: 52px; border-top: 1px solid #f0f0f2; }
  .strona li:first-child { border-top: 0; }
  .nr { color: #86868b; font-size: 12px; width: 16px; text-align: right; flex: none; }
  .wz { font-size: 26px; }
  .znaki li { min-height: 36px; } .znak { font-family: -apple-system, system-ui, sans-serif; width: 40px; } .raz { color: #86868b; }
  .meta { color: #86868b; font-size: 12px; }
  @media print { body { margin: 0 auto; } .strona { margin-bottom: 12px; } }
</style></head><body>
<h1>Wzory do przepisania (skaner, etap B)</h1>
<div class="meta">${NAME}, ziarno ${SEED}, ${items.length} wzorów. Z tych zdjęć zrobimy stały test skanera na Twoim piśmie.</div>
<div class="instr"><ol>
  <li>Pisz w zwykłym zeszycie w kratkę, tym długopisem co zawsze, swoim zwykłym pismem. Nie staraj się pisać ładniej niż na co dzień.</li>
  <li>Jedna „Strona” z arkusza = jedna strona zeszytu. Nawet jeśli zostanie miejsce, następną stronę arkusza zacznij na nowej.</li>
  <li>Wzory po kolei, każdy w osobnej linijce, między wzorami jedna pusta linijka kratki. Ułamki pisz piętrowo, tak jak tu.</li>
  <li>Nie pisz numerów ani niczego więcej na stronie. Gdy się pomylisz, przekreśl całą stronę i napisz ją od nowa obok.</li>
  <li>Zdjęcia zwykłym aparatem telefonu, cała strona w kadrze, z odległości jak przy skanowaniu. Każda strona 3 razy, po kolei:
    (1) z góry, dobre światło; (2) pod kątem ok. 30°; (3) słabsze światło albo z cieniem telefonu na kartce.</li>
  <li>Kolejność zdjęć: strona 1 (trzy zdjęcia), strona 2 (trzy zdjęcia) i tak dalej. Potem AirDrop na Maca i daj znać, w którym folderze są.</li>
  <li>Strona ${PAGES + 1} jest dodatkowa: z pojedynczych znaków generator złoży tysiące nowych linijek w Twoim piśmie.</li>
</ol></div>
${pages.join('\n')}
</body></html>`;
}

async function main() {
    const items = build();
    const ml = await import(pathToFileURL(path.join(ROOT, 'vendor/mathlive/mathlive-ssr.min.mjs')).href);
    const out = path.join(ROOT, 'output/scanner-dataset');
    fs.mkdirSync(out, { recursive: true });
    const gt = { name: NAME, seed: SEED, pages: PAGES, perPage: PER_PAGE, photosPerPage: 3, glyphs: GLYPHS, items };
    fs.writeFileSync(path.join(DIR, NAME + '.json'), JSON.stringify(gt, null, 1) + '\n');
    const htmlFile = path.join(out, NAME + '.html');
    fs.writeFileSync(htmlFile, html(items, (t) => ml.convertLatexToMarkup(t)));
    const hard = [...HARD].map((d) => d + ':' + items.reduce((s, it) => s + (it.latex.split(d).length - 1), 0)).join(' ');
    console.log(`${items.length} wzorów, niepewne z czystego zapisu: ${items.filter((i) => i.unsure).length}, trudne cyfry ${hard}`);
    console.log('wzorzec: ' + path.relative(ROOT, path.join(DIR, NAME + '.json')) + '\nstrona:  ' + path.relative(ROOT, htmlFile));
    if (process.argv.includes('--no-pdf')) return;
    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.pdf({ path: htmlFile.replace(/\.html$/, '.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
        await page.setViewportSize({ width: 800, height: 1100 });
        await page.screenshot({ path: htmlFile.replace(/\.html$/, '-podglad.png'), fullPage: true });
        console.log('PDF:     ' + path.relative(ROOT, htmlFile.replace(/\.html$/, '.pdf')));
    } finally { await browser.close(); }
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
