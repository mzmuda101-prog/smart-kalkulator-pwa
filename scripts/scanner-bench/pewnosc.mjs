// @ts-check
// Sygnał niepewności z prawdopodobieństw samego modelu (wyniki przebiegów --solo z polem `probs`, opis: texo-route.mjs).
// Próg wybierają WYŁĄCZNIE zbiory walidacji: statystyka z najlepszym AUC, potem najmniej oznaczeń, przy których średnia po zbiorach cicho złych ≤ --cel (w % odczytów, które dają wynik; druk z latex-ocr to w większości wzory, których tłumacz apki nie bierze).
// Zbiory z --test dostają gotowy próg. „Dobry” = ta sama matematyka po tłumaczu apki; „sprawdź”, które apka daje dziś bez drugiego modelu, zostaje.
// Użycie: node scripts/scanner-bench/pewnosc.mjs --valid=a.json,b.json --test=c.json,d.json [--cel=5]   (pliki z run.mjs, doc.mjs albo read-set.mjs)
//   node scripts/scanner-bench/pewnosc.mjs --porownaj=apka.json,solo-mix.json@0.9732   przebiegi tego samego zbioru jedną miarą; @próg = oznacz odczyty o średniej znaków poniżej progu; pary wobec pierwszego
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

/** Wszystkie wzory przebiegu, w kolejności zbioru (ok: odczyt daje wynik). @param {string} file */
export function rowsOf(file) {
    const d = JSON.parse(fs.readFileSync(file, 'utf8')), name = path.basename(path.dirname(file)) + '/' + path.basename(file, '.json');
    const rows = d.items
        ? d.items.map((/** @type {any} */ r) => ({ id: r.id, ok: !!r.expr && !r.error, good: r.cat === 'ok' || r.cat === 'niepewneDobre', unsure: r.uncertain, probs: r.probs }))
        : d.rows.map((/** @type {any} */ r) => {
            if ('stage' in r) return { id: r.id, ok: !!r.got && !r.err, good: r.stage === 'ok', unsure: r.unsure, probs: r.probs };
            const want = latexToExpr(r.latex);
            return { id: r.id, ok: !!r.expr && !r.error, good: !!want.expr && sameMath(want.expr, r.expr || ''), unsure: r.unsure, probs: r.probs };
        });
    return { name, rows };
}

/** @param {string} file @returns {Run} */
function load(file) {
    const { name, rows } = rowsOf(file);
    return { name, n: rows.length, reads: rows.filter((/** @type {any} */ r) => r.ok).map((/** @type {any} */ r) => { if (!r.probs?.length) throw new Error(name + ': brak probs (przebieg bez --solo?)'); return r; }) };
}

/** Dokładny dwustronny test znaków (McNemar): a i b = wzory, które trafił tylko jeden z przebiegów. @param {number} a @param {number} b */
export function signTest(a, b) {
    const n = a + b;
    let term = 0.5 ** n, sum = 0;
    for (let k = 0; k <= Math.min(a, b); k++) { sum += term; term *= (n - k) / (k + 1); }
    return Math.min(1, 2 * sum);
}

/** @param {string[]} specs plik albo plik@próg */
function compare(specs) {
    const f = STATS['średnia znaków'];
    const runs = specs.map((x) => {
        const [file, t] = x.split('@'), { name, rows } = rowsOf(file);
        const cat = rows.map((/** @type {any} */ r) => {
            if (t && r.ok && !r.probs?.length) throw new Error(name + ': próg wymaga probs (przebieg --solo)');
            return !r.ok ? 'błąd' : (r.good ? 'dobre' : 'złe') + (r.unsure || (t && f(r.probs) < Number(t)) ? '?' : '');
        });
        return { name: name + (t ? ' próg ' + t : ''), ids: rows.map((/** @type {any} */ r) => r.id).join(), cat };
    });
    console.log('| przebieg | n | dobre pewne | dobre „sprawdź” | cicho złe | złe „sprawdź” | bez wyniku | dobre pewne tylko tu / tylko w 1. (p) | cicho złe tylko tu / tylko w 1. (p) |\n|---|---|---|---|---|---|---|---|---|');
    for (const r of runs) {
        if (r.ids !== runs[0].ids) throw new Error(r.name + ': inne wzory niż w ' + runs[0].name);
        const c = (/** @type {string} */ k) => r.cat.filter((/** @type {string} */ x) => x === k).length;
        const pair = (/** @type {string} */ k) => {
            const a = r.cat.filter((/** @type {string} */ x, /** @type {number} */ i) => x === k && runs[0].cat[i] !== k).length, b = runs[0].cat.filter((/** @type {string} */ x, /** @type {number} */ i) => x === k && r.cat[i] !== k).length;
            return r === runs[0] ? '' : `${a} / ${b} (${signTest(a, b).toPrecision(2)})`;
        };
        console.log(`| ${r.name} | ${r.cat.length} | ${c('dobre')} | ${c('dobre?')} | ${c('złe')} | ${c('złe?')} | ${c('błąd')} | ${pair('dobre')} | ${pair('złe')} |`);
    }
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
    for (const t of cand) if (runs.reduce((s, r) => s + r.reads.filter((x) => !x.unsure && !x.good && f(x.probs) >= t).length / (r.reads.length || 1), 0) / runs.length <= cel) return t;
    return Infinity;
}

function main() {
    const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
    if (arg('porownaj')) return compare(arg('porownaj').split(','));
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
