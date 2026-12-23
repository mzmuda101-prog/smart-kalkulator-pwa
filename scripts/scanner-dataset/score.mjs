// @ts-check
// Miara znaków skanera na zbiorze z arkusza (etap B): obok kategorii bench:scanner-doc liczy na tokenach LaTeX-u
// odległość edycyjną (CER), wzory bez błędu znaku i tabelę pomyłek („2→9: 7×”, zgubione „\cdot”), osobno na ujęcie i rodzaj wzoru.
// Wejście: wynik `npm run bench:scanner-doc -- --name=<arkusz> --save=<przebieg>` + wzorzec scripts/scanner-dataset/<arkusz>.json.
// Użycie: node scripts/scanner-dataset/score.mjs --name=arkusz-01 --run=v1.08.98 [--top=15]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '../..');

const SPACING = new Set(['\\,', '\\;', '\\:', '\\!', '\\ ', '~', '\\quad', '\\qquad', '\\left', '\\right', '\\big', '\\Big', '\\bigg', '\\Bigg', '\\displaystyle', '\\limits', '\\nolimits']);
const SAME = /** @type {Record<string, string>} */ ({ '\\div': ':', '÷': ':', '\\times': '\\cdot', '×': '\\cdot', '·': '\\cdot', '\\ge': '\\geq', '≥': '\\geq', '\\le': '\\leq', '≤': '\\leq',
    '\\dfrac': '\\frac', '\\tfrac': '\\frac', '\\%': '%', '\\rightarrow': '\\to', '\\lbrace': '\\{', '\\rbrace': '\\}', '−': '-', '\\vert': '|', '\\lvert': '|', '\\rvert': '|' });

const KEEP = /** @type {Record<string, string>} */ ({ '\\times': '\\times', '×': '\\times', '\\div': '\\div', '÷': '\\div' });

/** LaTeX → tokeny po normalizacji (zapis modelu ze spacjami i zapis etykiety dają to samo). keepOps: \\times i \\div zostają, bo to cel treningu (model pisze to, co widać); miara CER nadal je utożsamia. @param {string} latex @param {boolean} [keepOps] @returns {string[]} */
export function tokens(latex, keepOps = false) {
    const s = String(latex || '')
        // \operatorname*{l i m}, \mathrm{sin} → \lim, \sin (model pisze nazwy funkcji na kilka sposobów)
        .replace(/\\(?:operatorname\*?|mathrm|mathop)\s*\{([^{}]*)\}/g, (_m, t) => { const w = t.replace(/\s+/g, ''); return /^(lim|sin|cos|tan|tg|ctg|cot|log|ln|exp)$/.test(w) ? '\\' + w : w; })
        .replace(/\\(?:left|right)\s*\./g, ' ')
        // „:div”/„div” bez ukośnika = dzielenie (zapis modelu, jak w js/latex-to-expr.js)
        .replace(/(^|[^\\a-zA-Z]):?\s*div(?![a-zA-Z])/g, '$1 : ');
    let t = (s.match(/\\\\|\\[a-zA-Z]+\*?|\\.|\S/g) || []).map((x) => (keepOps && KEEP[x]) || SAME[x] || x).filter((x) => !SPACING.has(x));
    t = t.flatMap((x, i) => (x === '{' && t[i + 1] === ',' && t[i + 2] === '}' ? [] : x === '}' && t[i - 1] === ',' && t[i - 2] === '{' ? [] : [x])); // {,} → ,
    /** @type {string[]} */ const out = [];
    for (let i = 0; i < t.length; i++) { // ^2 → ^{2}: wykładnik zawsze w klamrach, jak u modelu
        out.push(t[i]);
        if ((t[i] === '^' || t[i] === '_') && t[i + 1] && t[i + 1] !== '{') { out.push('{', t[++i], '}'); }
    }
    return out;
}

const FONT = new Set(['\\mathrm', '\\mathbf', '\\mathit', '\\mathsf', '\\mathtt', '\\mathcal', '\\mathbb', '\\mathfrak', '\\mathscr', '\\boldsymbol', '\\pmb',
    '\\bf', '\\rm', '\\it', '\\cal', '\\textbf', '\\textrm', '\\textit', '\\text', '\\mbox', '\\hbox', '\\operatorname', '\\operatorname*', '\\mathop']);
const ALIAS = /** @type {Record<string, string>} */ ({ '\\ne': '\\neq', '\\dag': '\\dagger', '\\geqslant': '\\geq', '\\leqslant': '\\leq', '\\ldots': '\\dots', '\\infin': '\\infty' });
const ARGS = /** @type {Record<string, number>} */ ({ '^': 1, '_': 1, '\\sqrt': 1, '\\frac': 2, '\\binom': 2, '\\overline': 1, '\\underline': 1, '\\hat': 1, '\\widehat': 1,
    '\\tilde': 1, '\\widetilde': 1, '\\bar': 1, '\\vec': 1, '\\dot': 1, '\\ddot': 1, '\\overrightarrow': 1 });

/**
 * Tokeny jednego zapisu tej samej treści, tylko do miary (audyt testów 2026-12-21, propozycja 3): „\frac 1 2” = „\frac{1}{2}”,
 * „\sqrt 2” = „\sqrt{2}”, „f'” = „f^{\prime}”, zbędne klamry i nazwy czcionek nie są błędem. Klamra argumentu zostaje zawsze.
 * @param {string[]} t tokeny z tokens() @returns {string[]}
 */
export function sameTokens(t) {
    /** @type {string[]} */ const s = [];
    for (let i = 0; i < t.length; i++) {
        if (t[i] === "'") { // f'' = f^{\prime\prime}
            let k = 0; while (t[i + k] === "'") k++;
            s.push('^', '{', ...Array(k).fill('\\prime'), '}'); i += k - 1;
        } else if (!FONT.has(t[i])) s.push(ALIAS[t[i]] || t[i]);
    }
    let i = 0;
    /** @returns {string[]} */ const seq = (/** @type {string} */ stop) => { const o = []; while (i < s.length && s[i] !== stop) o.push(...item(false)); i++; return o; };
    /** @returns {string[]} */ const item = (/** @type {boolean} */ arg) => {
        const x = s[i++];
        if (x === '{') { const g = seq('}'); return arg || (g.length > 1 && (s[i] === '^' || s[i] === '_')) ? ['{', ...g, '}'] : g; }
        if (x === '}') return [];
        const o = [x];
        if (x === '\\sqrt' && s[i] === '[') { i++; o.push('[', ...seq(']'), ']'); }
        for (let k = 0; k < (ARGS[x] || 0) && i < s.length && s[i] !== '}'; k++) { const a = item(true); o.push(...(a[0] === '{' ? a : ['{', ...a, '}'])); }
        return o;
    };
    /** @type {string[]} */ const out = [];
    while (i < s.length) out.push(...item(false));
    return out;
}

/** @typedef {{ dist: number, n: number, subs: string[][], del: string[], ins: string[] }} Edits */
/** Odległość edycyjna na tokenach (etykieta → odczyt) z listą zamian, usunięć i wstawień; zapis równoważny (sameTokens) nie jest błędem. @returns {Edits} */
export function tokenEdits(/** @type {string} */ label, /** @type {string} */ read) {
    const a = sameTokens(tokens(label)), b = sameTokens(tokens(read)), n = a.length, m = b.length;
    const d = Array.from({ length: n + 1 }, (_, i) => Int32Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    /** @type {Edits} */ const e = { dist: d[n][m], n, subs: [], del: [], ins: [] };
    // przy remisie zamiana w obrębie klasy (cyfra↔cyfra) przed usunięciem/wstawieniem: „4·3” → „9 3” = 4→9 i zgubiona „·”
    const cls = (/** @type {string} */ x) => (x.startsWith('\\') ? 'c' : /\d/.test(x) ? 'd' : /[a-z]/i.test(x) ? 'l' : 's');
    for (let i = n, j = m; i > 0 || j > 0;) {
        const diag = i && j && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
        if (diag && (a[i - 1] === b[j - 1] || cls(a[i - 1]) === cls(b[j - 1]) || !(d[i][j] === d[i - 1][j] + 1 || (j && d[i][j] === d[i][j - 1] + 1)))) {
            if (a[i - 1] !== b[j - 1]) e.subs.unshift([a[i - 1], b[j - 1]]);
            i--; j--;
        } else if (i && d[i][j] === d[i - 1][j] + 1) { e.del.unshift(a[i - 1]); i--; }
        else { e.ins.unshift(b[j - 1]); j--; }
    }
    return e;
}

/** Zlicza pomyłki z wielu odczytów. @param {Edits[]} list */
export function confusion(list) {
    /** @type {{ subs: Record<string, number>, del: Record<string, number>, ins: Record<string, number> }} */
    const c = { subs: {}, del: {}, ins: {} };
    for (const e of list) {
        for (const [x, y] of e.subs) c.subs[x + '→' + y] = (c.subs[x + '→' + y] || 0) + 1;
        for (const x of e.del) c.del[x] = (c.del[x] || 0) + 1;
        for (const x of e.ins) c.ins[x] = (c.ins[x] || 0) + 1;
    }
    return c;
}

/** @typedef {{ n: number, ok: number, okSprawdz: number, zleSprawdz: number, blad: number, cicho: number, bezBledu: number, edits: number, labelTokens: number }} Bucket */
/**
 * Wiersze z doc.mjs (--save) + wzorce arkusza → kategorie i miara znaków, razem i w podziale na ujęcie (k1/k2/k3) i rodzaj.
 * @param {any[]} rows wiersze `rows` z output/scanner-doc/<name>/<run>.json (note = „<id wzoru> k<ujęcie>”)
 * @param {{ id: string, cat: string, latex: string }[]} items
 * @param {'tap' | 'ideal'} [stage] 'tap' = odczyt po stuknięciu (ramka z apki), 'ideal' = odczyt z idealnej ramki (sama zdolność czytania; wymaga doc.mjs --ideal-all)
 */
export function scoreRows(rows, items, stage = 'tap') {
    const byId = new Map(items.map((it) => [it.id, it]));
    /** @type {Record<string, Bucket>} */ const by = {};
    /** @type {Edits[]} */ const all = [];
    for (const r of rows) {
        const [id, take] = String(r.note || '').split(' ');
        const it = byId.get(id);
        if (!it) throw new Error('wiersz z nieznanym wzorem: ' + JSON.stringify(r.note));
        const ideal = stage === 'ideal';
        const good = ideal ? !!r.idealOk : r.stage === 'ok', read = ideal ? !!r.idealLatex : !!r.got && !r.err, unsure = ideal ? r.idealUnsure : r.unsure;
        const cat = good ? (unsure ? 'okSprawdz' : 'ok') : !read ? 'blad' : unsure ? 'zleSprawdz' : 'cicho';
        const e = tokenEdits(it.latex, (ideal ? r.idealLatex : r.latex) || '');
        all.push(e);
        for (const k of ['RAZEM', 'ujęcie ' + (take || '?'), 'rodzaj ' + it.cat]) {
            const b = by[k] || (by[k] = { n: 0, ok: 0, okSprawdz: 0, zleSprawdz: 0, blad: 0, cicho: 0, bezBledu: 0, edits: 0, labelTokens: 0 });
            b.n++; b[cat]++; b.edits += e.dist; b.labelTokens += e.n; if (!e.dist) b.bezBledu++;
        }
    }
    return { by, confusion: confusion(all) };
}

function main() {
    const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
    const name = arg('name', 'arkusz-01'), run = arg('run'), top = Number(arg('top', '15')), stage = arg('stage', 'tap') === 'ideal' ? 'ideal' : 'tap';
    if (!run) { console.error('Użycie: score.mjs --name=arkusz-01 --run=<nazwa z --save> [--stage=ideal]'); process.exit(2); }
    const res = JSON.parse(fs.readFileSync(path.join(ROOT, 'output/scanner-doc', name, run + '.json'), 'utf8'));
    const gt = JSON.parse(fs.readFileSync(path.join(DIR, name + '.json'), 'utf8'));
    // wzory, które Mateusz napisał inaczej niż w arkuszu: wzorcem jest jego pismo (test/fixtures-local/scanner-doc/<name>.latex.json: { id: latex })
    const ov = path.join(ROOT, 'test/fixtures-local/scanner-doc', name + '.latex.json');
    if (fs.existsSync(ov)) { const o = JSON.parse(fs.readFileSync(ov, 'utf8')); for (const it of gt.items) if (o[it.id]) it.latex = o[it.id]; }
    const s = scoreRows(res.rows, gt.items, stage);
    const head = 'grupa'.padEnd(26) + ['n', 'ok', 'spr.OK', 'spr.ZŁE', 'błąd', 'CICHO', 'bez bł.', 'CER'].map((x) => x.padStart(8)).join('');
    console.log(`\n${name} / ${run} (${stage})\n${head}\n${'-'.repeat(head.length)}`);
    const keys = Object.keys(s.by).sort((a, b) => (a === 'RAZEM' ? 1 : b === 'RAZEM' ? -1 : a.localeCompare(b)));
    for (const k of keys) {
        const b = s.by[k];
        console.log(k.padEnd(26) + [b.n, b.ok, b.okSprawdz, b.zleSprawdz, b.blad, b.cicho, b.bezBledu].map((x) => String(x).padStart(8)).join('')
            + ((b.labelTokens ? (100 * b.edits / b.labelTokens).toFixed(1) : '-') + '%').padStart(8));
    }
    const list = (/** @type {Record<string, number>} */ o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, top).map(([k, v]) => `${k} ${v}×`).join(', ') || '—';
    console.log(`\nzamiany:    ${list(s.confusion.subs)}\nzgubione:   ${list(s.confusion.del)}\ndopisane:   ${list(s.confusion.ins)}`);
    const out = path.join(ROOT, 'output/scanner-doc', name, run + (stage === 'ideal' ? '-ideal' : '') + '-znaki.json');
    fs.writeFileSync(out, JSON.stringify(s, null, 1));
    console.log('\n' + path.relative(ROOT, out));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
