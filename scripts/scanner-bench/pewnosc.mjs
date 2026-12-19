// @ts-check
// Sygnał niepewności z prawdopodobieństw samego modelu (wyniki przebiegów --solo z polem `probs`, opis: texo-route.mjs).
// Próg wybierają WYŁĄCZNIE zbiory walidacji: statystyka z najlepszym AUC, potem najmniej oznaczeń, przy których średnia po zbiorach cicho złych ≤ --cel (w % odczytów).
// Zbiory z --test dostają gotowy próg. „Dobry” = ta sama matematyka po tłumaczu apki; „sprawdź”, które apka daje dziś bez drugiego modelu, zostaje.
// Użycie: node scripts/scanner-bench/pewnosc.mjs --valid=a.json,b.json --test=c.json,d.json [--cel=5]   (pliki z run.mjs, doc.mjs albo read-set.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { sameMath } from './same-math.mjs';

const { latexToExpr } = createRequire(import.meta.url)('../../js/latex-to-expr.js');

/** @typedef {{ good: boolean, unsure: boolean, probs: number[] }} Read odczyt, który daje wynik (błędy i puste apka i tak odrzuca) */
/** @typedef {{ name: string, n: number, reads: Read[] }} Run */

/** Niżej = mniej pewny. @type {Record<string, (p: number[]) => number>} */
export const STATS = {
    'najsłabszy znak': (p) => Math.min(...p),
    'cały odczyt (iloczyn)': (p) => Math.exp(p.reduce((s, x) => s + Math.log(Math.max(x, 1e-9)), 0)),
    'średnia znaków': (p) => Math.exp(p.reduce((s, x) => s + Math.log(Math.max(x, 1e-9)), 0) / p.length),
};

/** @param {string} file @returns {Run} */
function load(file) {
    const d = JSON.parse(fs.readFileSync(file, 'utf8')), name = path.basename(path.dirname(file)) + '/' + path.basename(file, '.json');
    const rows = d.items
        ? d.items.map((/** @type {any} */ r) => ({ ok: !!r.expr && !r.error, good: r.cat === 'ok' || r.cat === 'niepewneDobre', unsure: r.uncertain, probs: r.probs }))
        : d.rows.map((/** @type {any} */ r) => {
            if ('stage' in r) return { ok: !!r.got && !r.err, good: r.stage === 'ok', unsure: r.unsure, probs: r.probs };
            const want = latexToExpr(r.latex);
            return { ok: !!r.expr && !r.error, good: !!want.expr && sameMath(want.expr, r.expr || ''), unsure: r.unsure, probs: r.probs };
        });
    return { name, n: rows.length, reads: rows.filter((/** @type {any} */ r) => r.ok).map((/** @type {any} */ r) => { if (!r.probs?.length) throw new Error(name + ': brak probs (przebieg bez --solo?)'); return r; }) };
}

/** Szansa, że dobry pewny odczyt ma wyższą statystykę niż zły pewny. @param {Read[]} reads @param {(p: number[]) => number} f */
export function auc(reads, f) {
    const sure = reads.filter((r) => !r.unsure), a = sure.filter((r) => r.good).map((r) => f(r.probs)), b = sure.filter((r) => !r.good).map((r) => f(r.probs));
    let s = 0;
    for (const x of a) for (const y of b) s += x > y ? 1 : x === y ? 0.5 : 0;
    return s / (a.length * b.length);
}

/** Najniższy próg (najmniej oznaczeń), przy którym średni udział cicho złych ≤ cel. @param {Run[]} runs @param {(p: number[]) => number} f @param {number} cel ułamek */
export function pickThreshold(runs, f, cel) {
    const cand = [0, ...new Set(runs.flatMap((r) => r.reads.map((x) => f(x.probs))))].sort((a, b) => a - b);
    for (const t of cand) if (runs.reduce((s, r) => s + r.reads.filter((x) => !x.unsure && !x.good && f(x.probs) >= t).length / r.n, 0) / runs.length <= cel) return t;
    return Infinity;
}

function main() {
    const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
    const valid = arg('valid').split(',').map(load), test = arg('test').split(',').filter(Boolean).map(load), cel = Number(arg('cel', '5')) / 100;
    const mean = (/** @type {(r: Run) => number} */ f) => valid.reduce((s, r) => s + f(r), 0) / valid.length;
    console.log('AUC na walidacji (średnia po zbiorach; 0,5 = rzut monetą):');
    const a = Object.entries(STATS).map(([k, f]) => /** @type {const} */ ([k, mean((r) => auc(r.reads, f))])).sort((x, y) => y[1] - x[1]);
    for (const [k, v] of a) console.log(`  ${k}: ${v.toFixed(3)}`);
    const best = a[0][0], f = STATS[best];
    for (const c of [cel, ...[0.1, 0.07, 0.03, 0.02].filter((x) => x !== cel)]) {
        const t = pickThreshold(valid, f, c);
        console.log(`\n### ${best} < ${t.toPrecision(4)} (cel walidacji: cicho złe ≤ ${100 * c}%)${c === cel ? ' ← WYBRANY' : ''}\n| zbiór | n | dobre pewne: bez progu → z progiem | dobre oznaczone niepotrzebnie | cicho złe: bez progu → z progiem | złapane |\n|---|---|---|---|---|---|`);
        for (const r of [...valid, ...test]) {
            const s = r.reads.filter((x) => !x.unsure), g = s.filter((x) => x.good), b = s.filter((x) => !x.good), gf = g.filter((x) => f(x.probs) < t).length, bf = b.filter((x) => f(x.probs) < t).length;
            console.log(`| ${r.name}${valid.includes(r) ? ' (walidacja)' : ''} | ${r.n} | ${g.length} → ${g.length - gf} | ${gf} (${Math.round(100 * gf / (g.length || 1))}%) | ${b.length} → ${b.length - bf} | ${Math.round(100 * bf / (b.length || 1))}% |`);
        }
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
