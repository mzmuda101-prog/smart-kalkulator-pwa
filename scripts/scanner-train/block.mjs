// @ts-check
// B3c: kontrola wycieku. Lista zabronionych wzorów = wszystko, na czym mierzymy (arkusz-01, zgłoszenia, obce-01, MathWriting-test-1000,
// LaTeX-OCR ręczne i druk, bench:scanner, bench:scanner-doc). Wzór z treningu odpada, gdy po normalizacji tokenów ALBO po tłumaczu apki
// (latexToExpr, więc inny zapis tej samej matematyki też) jest na liście. Zbiory zdjęć leżą poza gitem: szukam ich w tym katalogu i w głównym repo.
// Użycie: node scripts/scanner-train/block.mjs filter <wejście.json: [{id,label}]> <wyjście.json> [--maxTokens=60]
//         (--maxDup=N: do N próbek tego samego wzoru, domyślnie 1; ręczne pismo od różnych osób to różnorodność, nie duplikat)
//         node scripts/scanner-train/block.mjs stats
import fs from 'node:fs';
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

/** Token po normalizacji → numer w słowniku Texo (z aliasami \\to → \\rarr). */
const ID = new Map();
VOCAB_LIST.forEach((v, i) => { const t = tokens(v); if (t.length === 1 && !ID.has(t[0])) ID.set(t[0], i); });
for (const [k, v] of Object.entries(VOCAB_ALIAS)) if (VOCAB_LIST.includes(v)) ID.set(k, VOCAB_LIST.indexOf(v));
/** @param {string} norm @returns {number[] | null} null, gdy jakiegoś tokenu nie ma w słowniku */
export function toIds(norm) { const o = []; for (const t of norm.split(' ')) { const i = ID.get(t); if (i === undefined) return null; o.push(i); } return o; }

/** @param {string} e */ const exprKey = (e) => e.replace(/\s+/g, '');

/** @returns {{ norm: Set<string>, expr: Set<string>, sources: Record<string, number> }} */
export function buildBlock(/** @type {string[]} */ roots = fixtureRoots()) {
    const norm = new Set(), expr = new Set(), sources = /** @type {Record<string, number>} */ ({});
    /** @param {string} src @param {string} latex */
    const addLatex = (src, latex) => {
        const n = normalizeLabel(latex);
        if (!n) return;
        norm.add(n);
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
    return { norm, expr, sources };
}

/**
 * @param {{ norm: Set<string>, expr: Set<string> }} block @param {string} latex
 * @returns {{ ok: boolean, why: string, norm: string, expr: string }}
 */
export function check(block, latex, maxTokens = 60) {
    const n = normalizeLabel(latex);
    const s = inScope(latex, maxTokens);
    if (!s.ok) return { ok: false, why: s.why.split(':')[0], norm: n, expr: '' };
    if (!toIds(n)) return { ok: false, why: 'poza słownikiem', norm: n, expr: '' };
    const e = exprKey(latexToExpr(n).expr || '');
    if (block.norm.has(n)) return { ok: false, why: 'wyciek: etykieta', norm: n, expr: e };
    if (e && block.expr.has(e)) return { ok: false, why: 'wyciek: ta sama matematyka', norm: n, expr: e };
    return { ok: true, why: '', norm: n, expr: e };
}

function main() {
    const [cmd, inp, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const block = buildBlock();
    if (cmd === 'stats') { console.log(JSON.stringify({ etykiet: block.norm.size, matematyk: block.expr.size, zrodla: block.sources })); return; }
    if (cmd !== 'filter' || !inp || !out) { console.error('Użycie: block.mjs filter <w.json> <wy.json> [--maxTokens=N] | stats'); process.exit(2); }
    const mt = Number((process.argv.find((a) => a.startsWith('--maxTokens=')) || '').split('=')[1]) || 60;
    /** @type {{ id: string, label: string }[]} */ const rows = JSON.parse(fs.readFileSync(inp, 'utf8'));
    /** @type {Record<string, number>} */ const why = {};
    const maxDup = Number((process.argv.find((a) => a.startsWith('--maxDup=')) || '').split('=')[1]) || 1;
    const seen = new Map(), good = [];
    for (const r of rows) {
        const c = check(block, r.label, mt);
        if (c.ok && (seen.get(c.norm) || 0) >= maxDup) { c.ok = false; c.why = 'duplikat'; }
        if (!c.ok) { why[c.why] = (why[c.why] || 0) + 1; continue; }
        seen.set(c.norm, (seen.get(c.norm) || 0) + 1);
        good.push({ id: r.id, label: r.label, norm: c.norm, ids: toIds(c.norm) });
    }
    fs.writeFileSync(out, JSON.stringify(good));
    console.log(`zostało ${good.length}/${rows.length}; odpadło: ${JSON.stringify(why)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
