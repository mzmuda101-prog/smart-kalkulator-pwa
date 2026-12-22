// @ts-check
// Układ „próba 2 czyta pierwsza, FormulaNet tylko gdy niepewna” wobec apki: próg z walidacji i porównanie z przedziałami niepewności.
//   node scripts/scanner-bench/uklad.mjs prog
//     próg z walidacji: przebiegi read-set.mjs --uklad=1.01 --save=uklad-pyta oraz --second --pewnosc --save=apka24 na zbiorach val-*
//   node scripts/scanner-bench/uklad.mjs porownaj PLAN.json
//     PLAN: [{ name, set?, cluster?, runs: { kolumna: plik albo "plik@próg" } }]; pierwsza kolumna = punkt odniesienia; @próg: pewność drugiego modelu z --pewnosc
//     set = zbiór z test/fixtures-local (etykiety z jego manifestu, liczy CER); cluster: true = losowanie po wzorach arkusza (id bez „-k1”), bez SKIP
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { STATS, signTest } from './pewnosc.mjs';
import { sameMath } from './same-math.mjs';
import { tokenEdits } from '../scanner-dataset/score.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { latexToExpr } = createRequire(import.meta.url)('../../js/latex-to-expr.js');
const conf = STATS['średnia znaków'];
const SKIP = new Set(['s14w5', 's8w8']); // etykiety nierozstrzygnięte (decyzja Mateusza)
const GROUPS = [['val-pismo', 'val-crohme', 'val-druk', 'val-zdjecia'], ['val-zera', 'val-stopnie']];

/** @typedef {{ has: boolean, good: boolean, sure: boolean }} Verdict has: jest wynik, sure: bez „sprawdź” */
/** Wynik wiersza przy progu t. Nowy układ pytany zawsze (uklad-pyta): poniżej progu rozstrzyga zgoda FormulaNet. @param {any} r @param {number} t @param {boolean} layout */
export function sureAt(r, t, layout) {
    if (layout) return !r.unsure || (r.check === 'second' && !r.fromSecond && conf(r.probs) >= t);
    return !r.unsure && (t <= 0 || conf(r.texoProbs || r.second.probs) >= t);
}

/** Najniższy próg z cand, przy którym silent(t) ≤ cel; funkcja maleje z progiem, więc wystarczy połowienie. @param {number[]} cand @param {(t: number) => boolean} fits */
export function lowest(cand, fits) {
    let lo = 0, hi = cand.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (fits(cand[m])) hi = m; else lo = m + 1; }
    return lo < cand.length ? cand[lo] : Infinity;
}

const readRows = (/** @type {string} */ f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); return d.items || d.rows; };

function pickLimits() {
    /** @type {Record<string, Record<string, any[]>>} */ const D = {};
    for (const run of ['uklad-pyta', 'apka24']) {
        D[run] = {};
        for (const s of GROUPS.flat()) D[run][s] = readRows(path.join(ROOT, 'output/scanner-set', s, run + '.json')).map((/** @type {any} */ r) => {
            const want = latexToExpr(r.latex).expr, has = !!r.expr && !r.error;
            return { ...r, has, good: has && !!want && sameMath(want, r.expr) };
        });
    }
    /** Cicho złe w % odczytów z wynikiem, średnio po grupie. */
    const silent = (/** @type {string} */ run, /** @type {number} */ t) => GROUPS.map((g) => g.reduce((s, k) => { const R = D[run][k].filter((r) => r.has); return s + 100 * R.filter((r) => !r.good && sureAt(r, t, run !== 'apka24')).length / R.length; }, 0) / g.length);
    const cands = (/** @type {string} */ run) => [0, ...new Set(Object.values(D[run]).flat().filter((r) => r.has).map((r) => (run === 'apka24' ? r.texoProbs : r.probs)).filter((p) => p?.length).map((p) => conf(p)))].sort((a, b) => a - b);
    const fit = (/** @type {string} */ run, /** @type {number[]} */ cel) => lowest(cands(run), (t) => silent(run, t).every((v, i) => v <= cel[i]));
    const T = fit('uklad-pyta', [2, 2]), T0 = fit('apka24', [2, 2]), T1 = fit('apka24', silent('uklad-pyta', T));
    for (const [name, run, t] of /** @type {[string, string, number][]} */ ([['nowy układ bez progu', 'uklad-pyta', 0], ['nowy układ', 'uklad-pyta', T], ['nowy układ, zgoda zawsze', 'uklad-pyta', 1.01], ['apka po #24', 'apka24', 0], ['apka po #24, reguła 2%', 'apka24', T0], ['apka po #24, cisza jak w nowym', 'apka24', T1]])) {
        console.log(`\n${name}: próg ${t}; cicho złe średnio ${silent(run, t).map((x) => x.toFixed(2) + '%').join(' i ')}`);
        for (const s of GROUPS.flat()) {
            const R = D[run][s], S = R.filter((r) => r.has && sureAt(r, t, run !== 'apka24'));
            const ask = run === 'apka24' ? '' : `, FormulaNet rusza ${Math.round(100 * R.filter((r) => !r.has || r.fromSecond || ((!r.unsure || r.check === 'second') && conf(r.probs) < t)).length / R.length)}%`;
            console.log(`  ${s.padEnd(12)} n=${R.length} dobre pewne ${S.filter((r) => r.good).length}, cicho złe ${S.filter((r) => !r.good).length}, ma wynik ${R.filter((r) => r.has).length}${ask}`);
        }
    }
}

/** Losowanie całych grup: przedziały 95% dla sumy a / suma b. @param {number[]} a @param {number[]} b @param {string[]} g */
export function boot(a, b, g, B = 4000) {
    const ids = [...new Set(g)], ix = new Map(ids.map((k, i) => [k, i])), A = new Float64Array(ids.length), N = new Float64Array(ids.length);
    g.forEach((k, i) => { const j = /** @type {number} */ (ix.get(k)); A[j] += a[i]; N[j] += b[i]; });
    let seed = 1; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // mulberry32: powtarzalne
    const v = Float64Array.from({ length: B }, () => { let x = 0, n = 0; for (let i = 0; i < ids.length; i++) { const j = Math.floor(rnd() * ids.length); x += A[j]; n += N[j]; } return 100 * x / n; }).sort();
    return [100 * a.reduce((s, x) => s + x, 0) / b.reduce((s, x) => s + x, 0), v[Math.floor(0.025 * B)], v[Math.floor(0.975 * B)]];
}

/** Test znaków na grupach: ile grup ma więcej / mniej niż punkt odniesienia. @param {number[]} d @param {string[]} g */
function clusterSign(d, g) {
    /** @type {Record<string, number>} */ const by = {};
    d.forEach((x, i) => { by[g[i]] = (by[g[i]] || 0) + x; });
    const v = Object.values(by), up = v.filter((x) => x > 0).length, down = v.filter((x) => x < 0).length;
    return `+${up}/−${down}, p=${signTest(up, down).toPrecision(2)}`;
}

function compare(/** @type {string} */ planFile) {
    /** @type {{ name: string, set?: string, cluster?: boolean, runs: Record<string, string> }[]} */ const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
    const f = (/** @type {number[]} */ v, d = 1) => `${v[0].toFixed(d)} [${v[1].toFixed(d)}; ${v[2].toFixed(d)}]`;
    /** @type {any[]} */ const out = [];
    for (const p of plan) {
        const labels = p.set ? new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures-local', p.set, 'manifest.json'), 'utf8')).map((/** @type {any} */ x) => [x.id, x.latex])) : null;
        const cols = Object.entries(p.runs).map(([col, spec]) => {
            const [file, t] = spec.split('@');
            const rows = readRows(path.resolve(ROOT, file)).filter((/** @type {any} */ r) => !p.cluster || !SKIP.has(r.id.split('-')[0])).map((/** @type {any} */ r) => {
                if ('stage' in r) return { id: r.id, has: !!r.got && !r.err, good: r.stage === 'ok', sure: !r.unsure && (!t || conf(r.second.probs) >= Number(t)), asked: !!r.second };
                const has = !!r.expr && !r.error, want = labels ? latexToExpr(/** @type {string} */ (labels.get(r.id))).expr : r.expected;
                return { id: r.id, has, good: has && !!want && sameMath(want, r.expr), sure: has && !(r.unsure ?? r.uncertain) && (!t || sureAt({ ...r, unsure: false }, Number(t), false)), asked: !!(r.secondMs || r.second?.ms),
                    e: labels ? tokenEdits(/** @type {string} */ (labels.get(r.id)), r.got || '') : null };
            });
            return { col, rows };
        });
        const ids = cols[0].rows.map((/** @type {any} */ r) => r.id), g = ids.map((/** @type {string} */ id) => (p.cluster ? id.split('-')[0] : id)), one = ids.map(() => 1);
        console.log(`\n## ${p.name} (n=${ids.length}${p.cluster ? `, ${new Set(g).size} wzorów` : ''})`);
        const vec = (/** @type {any[]} */ rows, /** @type {boolean} */ good) => rows.map((r) => Number(r.has && r.sure && r.good === good));
        for (const { col, rows } of cols) {
            if (rows.map((/** @type {any} */ r) => r.id).join() !== ids.join()) throw new Error(p.name + '/' + col + ': inne wzory');
            const a = vec(rows, true), b = vec(rows, false), sum = (/** @type {number[]} */ v) => v.reduce((s, x) => s + x, 0), base = cols[0].rows;
            const line = [`dobre pewne ${sum(a)} = ${f(boot(a, one, g))}%`, `cicho złe ${sum(b)} = ${f(boot(b, one, g))}%`, `„sprawdź” ${rows.filter((/** @type {any} */ r) => r.has && !r.sure).length} (dobre ${rows.filter((/** @type {any} */ r) => r.has && !r.sure && r.good).length})`, `bez wyniku ${rows.filter((/** @type {any} */ r) => !r.has).length}`];
            /** @type {any} */ const rec = { zbior: p.name, kolumna: col, n: ids.length, dobre: sum(a), ciche: sum(b), wszystkieDobre: rows.filter((/** @type {any} */ r) => r.good).length };
            if (rows[0].e) { rec.cer = boot(rows.map((/** @type {any} */ r) => r.e.dist), rows.map((/** @type {any} */ r) => r.e.n), g); line.push(`CER ${f(rec.cer)}`); }
            if (rows !== base) {
                for (const [k, x, y] of /** @type {[string, number[], number[]][]} */ ([['dobre pewne', a, vec(base, true)], ['cicho złe', b, vec(base, false)]])) {
                    const d = x.map((v, i) => v - y[i]); line.push(`Δ ${k} ${f(boot(d, one, g))} pp (${clusterSign(d, g)})`);
                }
                if (rows[0].e) line.push(`Δ CER ${f(boot(rows.map((/** @type {any} */ r, /** @type {number} */ i) => r.e.dist - base[i].e.dist), rows.map((/** @type {any} */ r) => r.e.n), g))}`);
            }
            line.push(`drugi model rusza ${Math.round(100 * rows.filter((/** @type {any} */ r) => r.asked).length / rows.length)}%`);
            console.log(`- ${col}: ${line.join(' | ')}`);
            out.push(rec);
        }
    }
    fs.writeFileSync(planFile.replace(/\.json$/, '') + '-wynik.json', JSON.stringify(out, null, 1));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    if (process.argv[2] === 'prog') pickLimits();
    else if (process.argv[2] === 'porownaj' && process.argv[3]) compare(process.argv[3]);
    else { console.error('Użycie: uklad.mjs prog | porownaj PLAN.json'); process.exit(2); }
}
