// @ts-check
// B3c: kontrola wycieku. Lista zabronionych wzorów = wszystko, na czym mierzymy (arkusz-01, zgłoszenia, obce-01, obce-02, MathWriting-test-1000,
// LaTeX-OCR ręczne i druk, bench:scanner, bench:scanner-doc). Wzór z treningu odpada, gdy po normalizacji tokenów ALBO po tłumaczu apki
// (latexToExpr, więc inny zapis tej samej matematyki też) jest na liście. Zbiory zdjęć leżą poza gitem: szukam ich w tym katalogu i w głównym repo.
// Użycie: node scripts/scanner-train/block.mjs filter <wejście.json: [{id,label}]> <wyjście.json> [--maxTokens=60]
//         (--block=etykiety.json: dodatkowo zabronione wzory, np. walidacja; --noScope: wzór nie musi być w zakresie tłumacza apki; --maxDup=N: do N próbek tego samego wzoru, domyślnie 1; ręczne pismo od różnych osób to różnorodność, nie duplikat)
//         node scripts/scanner-train/block.mjs stats
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inScope, normalizeLabel, VOCAB_LIST, VOCAB_ALIAS } from '../scanner-dataset/labels.mjs';
import { tokens } from '../scanner-dataset/score.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
/** @type {{ latexToExpr: (s: string) => { expr?: string, error?: string } }} */
const { latexToExpr } = require(path.join(ROOT, 'js/latex-to-expr.js'));

/** Katalogi z test/fixtures-local: ten worktree i główne repo (worktree nie kopiuje plików spoza gita). */
function fixtureRoots() {
    const roots = [path.join(ROOT, 'test/fixtures-local')];
    try {
        const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim();
        roots.push(path.join(path.resolve(ROOT, common), '..', 'test/fixtures-local'));
    } catch { /* bez gita: tylko ten katalog */ }
    return [...new Set(roots)].filter((r) => fs.existsSync(r));
}

/** Token po normalizacji → numer w słowniku Texo (z aliasami \\to → \\rarr). Gdy kilka tokenów znaczy to samo, wygrywa ten o nazwie po normalizacji
 * (\\geq, nie \\ge: tak pisze baza; próba 1 przeuczała ją na \\ge). */
const ID = new Map();
VOCAB_LIST.forEach((v, i) => { if (tokens(v, true).join(' ') === v) ID.set(v, i); });
VOCAB_LIST.forEach((v, i) => { const t = tokens(v, true); if (t.length === 1 && !ID.has(t[0])) ID.set(t[0], i); });
for (const [k, v] of Object.entries(VOCAB_ALIAS)) if (VOCAB_LIST.includes(v)) ID.set(k, VOCAB_LIST.indexOf(v));
// MathWriting pisze nazwy funkcji literami („s i n”) i \\ne; baza, szkolne linijki i apka mają \\sin i \\neq, więc cel treningu ma jeden zapis.
// „ln” bywa iloczynem l·n, ale w MathWriting to prawie zawsze logarytm.
const FUNCS = ['arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth', 'sin', 'cos', 'tan', 'cot', 'csc', 'log', 'exp', 'lim', 'ln'];
/** {\\bf H}, {\\cal L}: baza pisze \\mathbf { H }, więc te wzory odpadają zamiast uczyć drugiego zapisu. */
const OLD_FONT = /\\(?:bf|cal|rm|it|sf|tt|boldmath|scriptsize|footnotesize|small|tiny|large|Large|LARGE|huge|Huge|normalsize)(?![a-zA-Z])/;
/** Polecenia z jednym argumentem: klamra po nich coś znaczy. */
const ONE = new Set(['^', '_', '\\sqrt', '\\hat', '\\widehat', '\\tilde', '\\widetilde', '\\bar', '\\overline', '\\underline', '\\vec', '\\dot', '\\ddot', '\\check', '\\breve', '\\acute', '\\grave', '\\overrightarrow',
    '\\mathbb', '\\mathbf', '\\mathcal', '\\mathfrak', '\\mathrm', '\\mathit', '\\mathsf', '\\mathscr', '\\mathtt', '\\boldsymbol', '\\pmb', '\\text', '\\textrm', '\\operatorname', '\\operatorname*', '\\pmod', '\\boxed', '\\underbrace', '\\overbrace']);
const TWO = new Set(['\\frac', '\\cfrac', '\\binom', '\\stackrel', '\\overset', '\\underset']);
/** „\\frac 1 2” → klamry wokół argumentów; klamry, które nic nie grupują („{ \\frac … }” z latex-ocr, „{{x}}” z MathWriting), znikają. @param {string[]} t @returns {string[]} */
function tidyBraces(t) {
    let i = 0;
    /** @param {boolean} arg @returns {string[]} */
    const item = (arg) => {
        const x = t[i++];
        if (x === '{') {
            const inner = []; while (i < t.length && t[i] !== '}') inner.push(...item(false)); i++;
            return arg || (inner.length > 1 && (t[i] === '^' || t[i] === '_')) ? ['{', ...inner, '}'] : inner; // {a+b}^{2}: klamra niesie znaczenie
        }
        const out = [x];
        if (x === '\\sqrt' && t[i] === '[') { while (i < t.length && t[i] !== ']') out.push(t[i++]); if (i < t.length) out.push(t[i++]); }
        for (let k = ONE.has(x) ? 1 : TWO.has(x) ? 2 : 0; k > 0 && i < t.length && t[i] !== '}'; k--) { const a = item(true); out.push(...(a[0] === '{' ? a : ['{', ...a, '}'])); }
        return out;
    };
    const out = []; while (i < t.length) out.push(...item(false));
    return out;
}
/** Polskie nazwy, których słownik Texo nie ma: baza pisze je tak samo, a tłumacz apki z samych liter robi c·t·g. */
const PL_FUNCS = new Map(['\\tg', '\\ctg', '\\arctg', '\\arcctg'].map((f) => [f, ['\\operatorname', '{', ...f.slice(1), '}']]));
/** Etykieta → tokeny, które model ma napisać: to, co widać na obrazie (× to \\times, ÷ to \\div, a nie \\cdot i „:” jak w mierze). @param {string} latex @returns {string[]} */
export function trainTokens(latex) {
    const t = tidyBraces(tokens(latex, true).filter((x) => !/^\\(nonumber|[bB]igg?[lrm])$/.test(x)).map((x) => (x === '\\ne' ? '\\neq' : x))), /** @type {string[]} */ out = [];
    for (let i = 0; i < t.length;) {
        const f = FUNCS.find((n) => [...n].every((c, k) => t[i + k] === c));
        out.push(...(f ? ['\\' + f] : PL_FUNCS.get(t[i]) || [t[i]]));
        i += f ? f.length : 1;
    }
    return out;
}

/** @param {string} norm @returns {number[] | null} null, gdy jakiegoś tokenu nie ma w słowniku */
export function toIds(norm) { const o = []; for (const t of norm.split(' ')) { const i = ID.get(t); if (i === undefined) return null; o.push(i); } return o; }

/** @param {string} e */ const exprKey = (e) => e.replace(/\s+/g, '');
/** Cel treningu bez klamer i poleceń czcionki: łapie ten sam wzór w innym zapisie („s i n”, \\sin) tam, gdzie tłumacz apki go nie rozumie (fizyka z latex-ocr). @param {string} latex */
const looseKey = (latex) => trainTokens(latex).map((x) => (x === '\\times' ? '\\cdot' : x === '\\div' ? ':' : x)).join(' ').replace(/\\(?:mathrm|mathbf|mathcal|mathbb|mathit|mathsf|bf|cal|rm|it|boldmath|nonumber)(?![a-zA-Z])/g, '').replace(/[{}\s]|[.,]\s*$/g, '');

/** @returns {{ norm: Set<string>, loose: Set<string>, expr: Set<string>, sources: Record<string, number> }} */
export function buildBlock(/** @type {string[]} */ roots = fixtureRoots(), /** @type {string[]} */ extra = []) {
    const norm = new Set(), loose = new Set(), expr = new Set(), sources = /** @type {Record<string, number>} */ ({});
    /** @param {string} src @param {string} latex */
    const addLatex = (src, latex) => {
        const n = normalizeLabel(latex);
        if (!n) return;
        norm.add(n);
        loose.add(looseKey(latex));
        const r = latexToExpr(n);
        if (r && r.expr) expr.add(exprKey(r.expr));
        sources[src] = (sources[src] || 0) + 1;
    };
    /** @param {string} src @param {string} e */
    const addExpr = (src, e) => { for (const a of e.split('||')) if (a.trim()) { expr.add(exprKey(a)); sources[src] = (sources[src] || 0) + 1; } };
    const ds = path.join(ROOT, 'scripts/scanner-dataset');
    for (const f of ['arkusz-01.json', 'zgloszenia-01.json']) for (const it of JSON.parse(fs.readFileSync(path.join(ds, f), 'utf8')).items) { addLatex(f, it.latex); if (it.expr) addExpr(f, it.expr); }
    for (const r of roots) {
        for (const set of ['obce-01', 'mathwriting-test-1000', 'latexocr-reczne', 'latexocr-druk', 'arkusz-01-ramki']) {
            const m = path.join(r, set, 'manifest.json');
            if (fs.existsSync(m)) for (const it of JSON.parse(fs.readFileSync(m, 'utf8'))) addLatex(set, it.latex);
        }
        const bm = path.join(r, 'scanner-bench/manifest.json');
        if (fs.existsSync(bm)) for (const it of JSON.parse(fs.readFileSync(bm, 'utf8'))) addExpr('bench:scanner', it.expected);
        const sd = path.join(r, 'scanner-doc');
        if (fs.existsSync(sd)) {
            for (const f of fs.readdirSync(sd)) {
                const p = path.join(sd, f);
                if (f.endsWith('.tsv')) { for (const line of fs.readFileSync(p, 'utf8').split('\n')) if (line && !line.startsWith('#')) { const c = line.split('\t'); if (c[4]) addExpr('scanner-doc', c[4]); } }
                else if (f.endsWith('.latex.json')) for (const v of Object.values(JSON.parse(fs.readFileSync(p, 'utf8')))) addLatex('scanner-doc', String(v));
            }
        }
    }
    const obce2 = path.join(os.homedir(), 'datasets/hme100k/obce-02/img/manifest.json'); // zbiór sprawdzający ostatecznie, leży poza repo
    if (fs.existsSync(obce2)) for (const it of JSON.parse(fs.readFileSync(obce2, 'utf8'))) addLatex('obce-02', it.latex);
    for (const l of extra) addLatex('walidacja', l);
    return { norm, loose, expr, sources };
}

/**
 * @param {{ norm: Set<string>, loose: Set<string>, expr: Set<string> }} block @param {string} latex
 * @param {boolean} [scope] false = bez wymogu, żeby tłumacz apki rozumiał wzór (powtórka druku: stara umiejętność bazy jest szersza niż apka)
 * @returns {{ ok: boolean, why: string, norm: string, expr: string }}
 */
export function check(block, latex, maxTokens = 60, scope = true) {
    const n = normalizeLabel(latex);
    const len = tokens(latex).length;
    const s = scope ? inScope(latex, maxTokens) : { ok: len > 0 && len <= maxTokens, why: len ? 'za długi' : 'pusty' };
    if (!s.ok) return { ok: false, why: s.why.split(':')[0], norm: n, expr: '' };
    if (!toIds(trainTokens(latex).join(' '))) return { ok: false, why: 'poza słownikiem', norm: n, expr: '' };
    if (OLD_FONT.test(n)) return { ok: false, why: 'stary zapis czcionki', norm: n, expr: '' };
    const r = latexToExpr(n), e = exprKey((r && r.expr) || '');
    if (block.norm.has(n) || block.loose.has(looseKey(latex))) return { ok: false, why: 'wyciek: etykieta', norm: n, expr: e };
    if (e && block.expr.has(e)) return { ok: false, why: 'wyciek: ta sama matematyka', norm: n, expr: e };
    return { ok: true, why: '', norm: n, expr: e };
}

function main() {
    const [cmd, inp, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const ex = (process.argv.find((a) => a.startsWith('--block=')) || '').slice(8);
    const block = buildBlock(undefined, ex ? JSON.parse(fs.readFileSync(ex, 'utf8')) : []);
    if (cmd === 'stats') { console.log(JSON.stringify({ etykiet: block.norm.size, matematyk: block.expr.size, zrodla: block.sources })); return; }
    if (cmd !== 'filter' || !inp || !out) { console.error('Użycie: block.mjs filter <w.json> <wy.json> [--maxTokens=N] | stats'); process.exit(2); }
    const noScope = process.argv.includes('--noScope');
    const mt = Number((process.argv.find((a) => a.startsWith('--maxTokens=')) || '').split('=')[1]) || 60;
    /** @type {{ id: string, label: string }[]} */ const rows = JSON.parse(fs.readFileSync(inp, 'utf8'));
    /** @type {Record<string, number>} */ const why = {};
    const maxDup = Number((process.argv.find((a) => a.startsWith('--maxDup=')) || '').split('=')[1]) || 1;
    const seen = new Map(), good = [];
    for (const r of rows) {
        const c = check(block, r.label, mt, !noScope);
        if (c.ok && (seen.get(c.norm) || 0) >= maxDup) { c.ok = false; c.why = 'duplikat'; }
        if (!c.ok) { why[c.why] = (why[c.why] || 0) + 1; continue; }
        seen.set(c.norm, (seen.get(c.norm) || 0) + 1);
        const train = trainTokens(r.label).join(' ');
        good.push({ id: r.id, label: r.label, norm: train, ids: toIds(train) });
    }
    fs.writeFileSync(out, JSON.stringify(good));
    console.log(`zostało ${good.length}/${rows.length}; odpadło: ${JSON.stringify(why)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
