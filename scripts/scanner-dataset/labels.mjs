// @ts-check
// Normalizacja etykiet LaTeX i zakres apki (etap B, B3a): jeden zapis dla \times/\cdot, \div/:, spacji i {,} (to samo co miara znaków
// w score.mjs), luki słownika tokenów modelu (Texo, 687 tokenów; \\to i \\infty są pod nazwami \\rarr i \\infin) i odrzucenie wzorów spoza zakresu apki (macierze, litery greckie, całki…).
// Użycie jako moduł: normalizeLabel, inScope. Z wiersza poleceń (wybór próbki ze zbioru):
//   node scripts/scanner-dataset/labels.mjs filter <wejście.json: [{id,label}]> <wyjście.json> [--max=1000] [--seed=1] [--maxTokens=60]
//   node scripts/scanner-dataset/labels.mjs stats <wejście.json>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { tokens } from './score.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
/** @type {{ latexToExpr: (s: string) => { expr?: string, error?: string } }} */
const { latexToExpr } = require(path.join(ROOT, 'js/latex-to-expr.js'));
// słownik po tej samej normalizacji co etykiety (\\rightarrow → \\to, \\% → %), inaczej poprawne tokeny wyglądałyby na obce
export const VOCAB_LIST = /** @type {string[]} */ (JSON.parse(fs.readFileSync(path.join(ROOT, 'models/texo-int8/vocab.json'), 'utf8')));
// Texo zna \\to i \\infty pod nazwami \\rarr i \\infin (worker apki zamienia je z powrotem), więc to nie są luki
export const VOCAB_ALIAS = /** @type {Record<string, string>} */ ({ '\\to': '\\rarr', '\\infty': '\\infin' });
const VOCAB = new Set(VOCAB_LIST.flatMap((v) => tokens(v)).concat(Object.keys(VOCAB_ALIAS).filter((k) => VOCAB_LIST.includes(VOCAB_ALIAS[k]))));

/** Etykieta → kanoniczny zapis tokenów oddzielonych spacją (cel dla modelu). @param {string} latex */
export function normalizeLabel(latex) { return tokens(latex).join(' '); }

/**
 * Czy wzór mieści się w zakresie apki: tłumacz apki go rozumie (bez błędu), nie jest pusty ani za długi (macierze, litery greckie, całki odpadają w tłumaczu).
 * @param {string} latex @param {number} [maxTokens]
 * @returns {{ ok: boolean, why: string }}
 */
export function inScope(latex, maxTokens = 60) {
    const t = tokens(latex);
    if (!t.length) return { ok: false, why: 'pusty' };
    if (t.length > maxTokens) return { ok: false, why: 'za długi' };
    const r = latexToExpr(t.join(' '));
    if (!r || r.error || !r.expr) return { ok: false, why: 'tłumacz: ' + (r && r.error || 'brak') };
    return { ok: true, why: '' };
}

/** Tokeny etykiety, których nie ma w słowniku Texo (np. \\vert, \\ldots): model musi je dostać w słowniku przed douczaniem. @param {string} latex */
export function vocabGaps(latex) { return [...new Set(tokens(latex).filter((x) => !VOCAB.has(x)))]; }

/** Deterministyczne tasowanie (mulberry32). @param {number} seed */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function main() {
    const [cmd, inp, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
    const arg = (/** @type {string} */ k, /** @type {number} */ d) => Number((process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] ?? d) || d;
    if (!inp || (cmd !== 'filter' && cmd !== 'stats')) { console.error('Użycie: labels.mjs filter <w.json> <wy.json> [--max=N --seed=S --maxTokens=T] | stats <w.json>'); process.exit(2); }
    /** @type {{ id: string, label: string }[]} */ const rows = JSON.parse(fs.readFileSync(inp, 'utf8'));
    /** @type {Record<string, number>} */ const why = {};
    const good = rows.filter((r) => { const s = inScope(r.label, arg('maxTokens', 60)); if (!s.ok) { const k = s.why.split(':')[0]; why[k] = (why[k] || 0) + 1; } return s.ok; });
    /** @type {Record<string, number>} */ const gaps = {};
    for (const r of good) for (const g of vocabGaps(r.label)) gaps[g] = (gaps[g] || 0) + 1;
    console.log('luki słownika Texo w wybranych: ' + JSON.stringify(Object.entries(gaps).sort((a, b) => b[1] - a[1]).slice(0, 15)));
    console.log(`w zakresie apki: ${good.length}/${rows.length} (${(100 * good.length / rows.length).toFixed(1)}%); odrzucone: ${JSON.stringify(why)}`);
    if (cmd === 'stats') return;
    const rand = rng(arg('seed', 1));
    const pick = good.map((r) => ({ r, k: rand() })).sort((a, b) => a.k - b.k).slice(0, arg('max', 1000)).map((x) => x.r);
    fs.writeFileSync(out, JSON.stringify(pick.map((r) => ({ id: r.id, label: r.label, norm: normalizeLabel(r.label) })), null, 0));
    console.log(`wybrane: ${pick.length} → ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
