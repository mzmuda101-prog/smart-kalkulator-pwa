// @ts-check
// Zestawienie przeglądu workera: node scripts/scanner-bench/ablate-report.mjs [prefiks=abl-]
// Czyta output/scanner-bench/<prefiks><krok>.json (bench --full) i output/scanner-doc/wyklad/<prefiks><krok>.json (wykład),
// porównuje z <prefiks>base: każdy krok obróbki z liczbami — co daje (dobre, cicho złe) i ile kosztuje (czas).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pre = process.argv[2] || 'abl-';
const B = path.join(ROOT, 'output/scanner-bench'), D = path.join(ROOT, 'output/scanner-doc/wyklad');
const names = fs.readdirSync(B).filter((f) => f.startsWith(pre) && f.endsWith('.json')).map((f) => f.slice(pre.length, -5)).filter((n) => n !== 'base2');
const load = (/** @type {string} */ dir, /** @type {string} */ n) => { const f = path.join(dir, pre + n + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const row = (/** @type {string} */ n) => {
    const b = load(B, n), d = load(D, n);
    const s = b && b.summary.RAZEM, r = b && b.summary.reczne, p = b && b.summary['druk-ogolne'], l = b && b.summary['listy-i-ekran'];
    // odczyty modelu na obraz (koszt na telefonie): log przebiegu z pamięcią odczytów, dla obecnego workera „base2”
    const logf = path.join(ROOT, 'output/worker-audit', 'bench-' + (n === 'base' ? 'base2' : n) + '.log');
    const calls = fs.existsSync(logf) ? Number((/Odczyty modelu: (\d+)/.exec(fs.readFileSync(logf, 'utf8')) || [])[1]) : NaN;
    const dsure = d ? d.rows.filter((/** @type {any} */ x) => x.stage === 'ok' && !x.unsure).length : null;
    return { n, ok: s?.ok, cz: s?.cichoZle, nd: s?.niepewneDobre, bl: s?.blad, ms: s?.avgMs, rd: Number.isFinite(calls) && s ? Math.round((100 * calls) / s.n) / 100 : null, rok: r?.ok, rcz: r?.cichoZle, pok: p?.ok, pcz: p?.cichoZle, lok: l?.ok,
        dok: dsure, dtap: d?.sum.stuknij_ok, dcz: d?.sum.cicho_zle };
};
const base = row('base');
const cols = /** @type {const} */ ([['ok', 'pewne dobre'], ['cz', 'cicho złe'], ['nd', 'sprawdź-dobre'], ['bl', 'błąd'], ['rd', 'odczyty/obraz'], ['rok', 'ręczne ok'], ['rcz', 'ręczne cz'],
    ['pok', 'druk ok'], ['pcz', 'druk cz'], ['lok', 'listy ok'], ['dok', 'wykład pewne'], ['dtap', 'wykład dobre'], ['dcz', 'wykład cz']]);
const cell = (/** @type {any} */ v, /** @type {any} */ b) => (v == null ? '—' : b != null && v !== b ? `${v} (${v - b > 0 ? '+' : ''}${Math.round((v - b) * 100) / 100})` : String(v));
console.log('| bez kroku | ' + cols.map((c) => c[1]).join(' | ') + ' |');
console.log('|---|' + cols.map(() => '---:').join('|') + '|');
for (const n of ['base', ...names.filter((x) => x !== 'base').sort()]) {
    const r = /** @type {any} */ (row(n));
    console.log(`| ${n === 'base' ? '**obecny worker**' : n} | ` + cols.map(([k]) => (n === 'base' ? String(r[k] ?? '—') : cell(r[k], /** @type {any} */ (base)?.[k]))).join(' | ') + ' |');
}
console.log('\n(bench --full 756: pewne dobre / cicho złe / dobre, ale „sprawdź” / błąd / ile razy model czyta jeden obraz (koszt na telefonie); wykład 140: pewne dobre, dobre razem z „sprawdź”, cicho złe.' +
    ' Liczba w nawiasie = zmiana po wyłączeniu kroku: spadek „pewne dobre” albo wzrost „cicho złe” = krok pomaga.)');
