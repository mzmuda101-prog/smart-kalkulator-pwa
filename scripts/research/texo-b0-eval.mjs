// @ts-check
// B0: ocena Texo na zrzucie workera i głosowania dwóch modeli (reguła Mateusza 2026-12-12).
// node scripts/research/texo-b0-eval.mjs <katalog zrzutu> <texo.json> <bench|doc>
// Głosowanie: zgoda = pewny; różne = nasz + „sprawdź”; nasz bez wyniku, Texo z wynikiem = Texo + „sprawdź”.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { sameMath } from '../scanner-bench/same-math.mjs';

const [dumpDir, texoFile, kind] = process.argv.slice(2);
const { latexToExpr } = createRequire(import.meta.url)('../../js/latex-to-expr.js');
const items = JSON.parse(fs.readFileSync(path.join(dumpDir, 'items.json'), 'utf8'));
const texo = JSON.parse(fs.readFileSync(texoFile, 'utf8'));
// słownik Texo → zwykły LaTeX (jak scripts/research/eval.mjs na gałęzi badania)
const adapt = (/** @type {string} */ l) => String(l || '').replace(/\\rarr\b/g, '\\to ').replace(/\\infin\b/g, '\\infty ').replace(/~/g, ' ');

// dopasowanie wzorca wykładu: kopia z scripts/scanner-bench/doc.mjs (tam nie jest eksportowane)
const norm1 = (/** @type {string} */ s) => String(s || '').replace(/\s+/g, '').replace(/⁻/g, '-').replace(/⁺/g, '+').replace(/,/g, '.').replace(/[·*]/g, '').replace(/\.$/, '')
    .replace(/sqrt\(/g, '√(').replace(/cbrt\(/g, '∛(').replace(/arctan/g, 'arctg');
const norm = (/** @type {string} */ s) => { let a = norm1(s), b; do { b = a; a = a.replace(/(\((-?[a-z0-9πe]+(\^[a-z0-9]+)?!?)\))/gi, '$2'); } while (a !== b); return a; };
const safeSame = (/** @type {string} */ a, /** @type {string} */ b) => { try { return sameMath(a, b); } catch { return false; } };
function docMatches(/** @type {string[]} */ alts, /** @type {string} */ got) {
    const g = norm(got);
    const links = alts.flatMap((a) => a.split(/=|≈|<|>|≤|≥/).map((x) => x.trim()).filter((x) => /[+\-*/^√∛'(]|lim/.test(x) && !/^[a-zA-Z](_\w+)?(\(\w*\))?$/.test(x)));
    if (links.some((l) => norm(l) === g)) return true;
    return alts.some((a) => { const n = norm(a); return g === n || g.startsWith(n + '=') || g.startsWith(n + '≈') || safeSame(a, got); });
}
const good = (/** @type {any} */ it, /** @type {string} */ expr) => !!expr && (kind === 'doc' ? docMatches(it.alts, expr) : safeSame(it.expected, expr));
const same = (/** @type {string} */ a, /** @type {string} */ b) => norm(a) === norm(b) || safeSame(a, b);

/** @typedef {{ expr: string, sure: boolean } | null} R */
const ours = (/** @type {any} */ it) => /** @type {R} */ (it.expr && !it.error ? { expr: it.expr, sure: !it.uncertain } : null);
const tex = (/** @type {any} */ it) => {
    const t = texo[it.id];
    if (!t || !t.ended) return null; // brak końca = zapętlenie, jak w workerze
    const r = latexToExpr(adapt(t.latex));
    return /** @type {R} */ (r.error ? null : { expr: r.expr, sure: !r.uncertain });
};
/** @param {(it: any) => R} pick */
function score(pick) {
    /** @type {Record<string, number[]>} */ const st = {}; // [pewny dobry, cicho złe, sprawdź-ale-dobry, n]
    for (const it of items) {
        if (kind === 'doc' && !it.tap) continue; // brak ramki: żaden model nic nie widział
        const r = pick(it), ok = !!r && good(it, r.expr);
        for (const k of ['RAZEM', it.bucket || 'wyklad']) {
            const s = st[k] || (st[k] = [0, 0, 0, 0]);
            s[3]++;
            if (r && r.sure) s[ok ? 0 : 1]++; else if (ok) s[2]++;
        }
    }
    return st;
}
const vote = (/** @type {boolean} */ lift) => (/** @type {any} */ it) => {
    const a = ours(it), b = tex(it);
    if (a && b && same(a.expr, b.expr)) return { expr: a.expr, sure: lift || a.sure }; // zgoda
    if (a) return { expr: a.expr, sure: false };
    if (b) return { expr: b.expr, sure: false };
    return null;
};
const rows = { 'nasz sam': score(ours), 'Texo samo': score(tex), 'głos: zgoda=pewny': score(vote(true)), 'głos: zgoda nie podnosi': score(vote(false)) };
const keys = Object.keys(rows['nasz sam']).sort((a, b) => (a === 'RAZEM') - (b === 'RAZEM') || a.localeCompare(b));
const pct = (/** @type {number} */ a, /** @type {number} */ n) => (n ? Math.round((100 * a) / n) : 0) + '%';
const ms = Object.values(texo).map((/** @type {any} */ x) => x.ms).sort((a, b) => a - b);
console.log(`n=${items.length}  Texo mediana ${ms[ms.length >> 1]} ms, p90 ${ms[Math.floor(ms.length * 0.9)]} ms`);
console.log('wariant'.padEnd(26) + keys.map((k) => k.slice(0, 14).padStart(18)).join(''));
for (const [name, st] of Object.entries(rows))
    console.log(name.padEnd(26) + keys.map((k) => { const s = st[k]; return `${pct(s[0], s[3])} / ${s[1]} / +${s[2]}`.padStart(18); }).join(''));
console.log('(komórka: pewny i dobry % / cicho złe / dobry, ale „sprawdź”)');
