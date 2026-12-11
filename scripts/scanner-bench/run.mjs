// @ts-check
// Benchmark skanera wzorów (prawdziwy kod apki w Chromium: worker ONNX + WASM + latexToExpr + bramka składni)
// z oceną równoważności matematycznej dla granic, równań, nierówności i wyrażeń (druk + pismo ręczne).
//
// Użycie:
//   npm run bench:scanner:setup                         buduje bazę domyślną (~205 wzorów)
//   npm run bench:scanner:setup -- --full               buduje bazę rozszerzoną (~800–950 wzorów)
//   npm run bench:scanner                               domyślny przebieg (~205 wzorów, ~1,5 min)
//   npm run bench:scanner -- --quick                    szybki przekrój (~52 wzory, ~20 s)
//   npm run bench:scanner -- --full                     pełny przebieg (~800–950 wzorów, ~5–6 min)
//   npm run bench:scanner -- --only=listy-i-ekran,reczne
//   npm run bench:scanner -- --save=v1.08.66            zapisuje wynik w output/scanner-bench/v1.08.66.json
//   npm run bench:scanner -- --compare=v1.08.66         porównuje bieżący kod z zapisaną wersją (delty + regresje)
//   npm run bench:scanner -- --verbose                  wypisuje szczegóły każdego błędu / cicho złego
import { chromium } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '../..');
const BENCH_DIR = path.join(ROOT, 'test/fixtures-local/scanner-bench');
const MANIFEST = path.join(BENCH_DIR, 'manifest.json');
const OUT_DIR = path.join(ROOT, 'output/scanner-bench');

const S = require(path.join(ROOT, 'js/math-steps.js'));
const C = require(path.join(ROOT, 'js/math-calculus.js'))._core;
require(path.join(ROOT, 'js/math-limits.js'));

const arg = (/** @type {string} */ k, /** @type {string} */ d = '') =>
    (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const flag = (/** @type {string} */ k) => process.argv.includes('--' + k);

const quick = flag('quick');
const full = flag('full');
const verbose = flag('verbose') || flag('v');
const only = arg('only') ? new Set(arg('only').split(',')) : null;
const saveName = arg('save');
const compareName = arg('compare');
const PORT = Number(arg('port', '7933'));

/** @typedef {{ id: string, bucket: string, file: string, expected: string, quick?: boolean, tier?: 'default'|'full' }} BenchItem */
/** @typedef {'ok'|'niepewneDobre'|'niepewneZle'|'blad'|'cichoZle'} Cat */
/** @typedef {{ id: string, bucket: string, expected: string, expr: string, latex: string, error: string, uncertain: boolean, check: string, cat: Cat, ms: number }} ItemRes */

// ── Równoważność matematyczna (granice, równania, nierówności, wyrażenia z dowolną liczbą zmiennych) ──
const LIM_RE = /^lim\s*([a-z])\s*→\s*(\S+?)\s+(.*)$/;
const REL_RE = /(<=|>=|[=<>≤≥])/;
const FLIP_REL = { '=': '=', '<': '>', '>': '<', '≤': '≥', '≥': '≤', '<=': '≥', '>=': '≤' };
const NORM_REL = (/** @type {string} */ r) => (r === '<=' ? '≤' : r === '>=' ? '≥' : r);

/** @param {string} s */
function prepForParse(s) {
    return String(s || '').trim()
        .replace(/(\d+(?:[.,]\d+)?)%/g, '($1/100)')
        .replace(/,/g, '.');
}

/** Zbiera zmienne z AST (pomija stałe e/pi). @param {any} ast @param {Set<string>} out */
function collectVars(ast, out) {
    if (!ast || typeof ast !== 'object') return;
    if (ast.k === 'var' && ast.v) out.add(ast.v);
    if (ast.a) collectVars(ast.a, out);
    if (ast.b) collectVars(ast.b, out);
}

/** Bezpieczna ewaluacja wyrażenia z js/math-steps + js/math-calculus. @param {string} body */
function compileExpr(body) {
    try {
        const ast = S._core.parse(prepForParse(body), { calculus: true });
        const vars = new Set();
        collectVars(ast, vars);
        const fn = C.fromAst(ast);
        return { fn, vars: [...vars].sort() };
    } catch { return null; }
}

const SAMPLE_BASES = [1.37, 2.71, 3.89, 5.13, 7.43, 11.29];
const close = (/** @type {number} */ a, /** @type {number} */ b) =>
    a === b || Math.abs(a - b) <= 1e-7 * (1 + Math.abs(a));

/** @param {string} aStr @param {string} bStr @param {string} [limAt] */
function sameExpr(aStr, bStr, limAt = '') {
    const a = compileExpr(aStr), b = compileExpr(bStr);
    if (!a || !b) return false;
    if (a.vars.join(',') !== b.vars.join(',')) return false;
    if (!a.vars.length) {
        const va = C.evalExpr(a.fn, {}), vb = C.evalExpr(b.fn, {});
        return Number.isFinite(va) && Number.isFinite(vb) && close(va, vb);
    }
    const ptsSets = limAt === '∞'
        ? [[13.3, 23.7, 41.1, 77.9, 124.4, 301.7], [1.53, 1.95, 2.64, 4.12, 5.98, 13.07]]
        : limAt === '-∞'
            ? [[-13.3, -23.7, -41.1, -77.9, -124.4, -301.7], [-1.53, -1.95, -2.64, -4.12, -5.98, -13.07]]
            : limAt !== ''
                ? [[0.13, 0.37, -0.21, 0.29, -0.43, 0.61].map((d) => +limAt + d)]
                : [SAMPLE_BASES, [0.41, 0.83, -0.57, 1.91, -2.33, 4.17]];
    let cmp = 0;
    for (const xs of ptsSets) {
        if (cmp >= 3) break;
        for (let k = 0; k < xs.length; k++) {
            /** @type {Record<string, number>} */ const env = {};
            a.vars.forEach((v, vi) => { env[v] = xs[(k + vi * 2) % xs.length] + vi * 0.31; });
            const va = C.evalExpr(a.fn, env), vb = C.evalExpr(b.fn, env);
            if (Number.isNaN(va) && Number.isNaN(vb)) continue;
            if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
            cmp++;
            if (!close(va, vb)) return false;
        }
    }
    return cmp >= 3;
}

/** Sprawdza, czy dwa zapisy kalkulatora (granica, równanie, nierówność, wyrażenie) są matematycznie równoważne.
 * @param {string} expected @param {string} got @returns {boolean} */
function sameMath(expected, got) {
    if (!expected || !got) return false;
    const norm = (/** @type {string} */ x) => x.replace(/\s+/g, '').replace(/,/g, '.').replace(/<=/g, '≤').replace(/>=/g, '≥');
    if (norm(expected) === norm(got)) return true;

    const le = LIM_RE.exec(expected), lg = LIM_RE.exec(got);
    if (le || lg) {
        if (!le || !lg || le[1] !== lg[1] || le[2] !== lg[2]) return false;
        return sameExpr(le[3], lg[3], le[2]);
    }

    const re = expected.split(REL_RE), rg = got.split(REL_RE);
    if (re.length === 3 || rg.length === 3) {
        if (re.length !== 3 || rg.length !== 3) return false;
        const opE = NORM_REL(re[1]), opG = NORM_REL(rg[1]);
        const direct = opE === opG;
        const flipped = FLIP_REL[/** @type {keyof typeof FLIP_REL} */ (opE)] === opG;
        if (!direct && !flipped) return false;
        const diffE = compileExpr(`(${re[0]})-(${re[2]})`);
        const diffG = compileExpr(direct ? `(${rg[0]})-(${rg[2]})` : `(${rg[2]})-(${rg[0]})`);
        if (!diffE || !diffG || diffE.vars.join(',') !== diffG.vars.join(',')) return false;
        // równania: L-R proporcjonalne (skalar != 0); nierówności: skalar > 0
        /** @type {number[]} */ const ratios = [];
        const vars = diffE.vars;
        for (let k = 0; k < SAMPLE_BASES.length; k++) {
            /** @type {Record<string, number>} */ const env = {};
            vars.forEach((v, vi) => { env[v] = SAMPLE_BASES[(k + vi * 2) % SAMPLE_BASES.length] + vi * 0.29; });
            const ve = C.evalExpr(diffE.fn, env), vg = C.evalExpr(diffG.fn, env);
            if (!Number.isFinite(ve) || !Number.isFinite(vg)) continue;
            if (Math.abs(ve) < 1e-11 && Math.abs(vg) < 1e-11) { ratios.push(1); continue; }
            if (Math.abs(ve) < 1e-11 || Math.abs(vg) < 1e-11) return false;
            ratios.push(vg / ve);
        }
        if (ratios.length < 3) return false;
        const r0 = ratios[0];
        if (opE !== '=' && r0 <= 0) return false;
        return ratios.every((r) => close(r, r0));
    }

    return sameExpr(expected, got);
}

/** @param {ItemRes[]} rows */
function summarize(rows) {
    /** @type {Record<string, { n: number, ok: number, niepewneDobre: number, niepewneZle: number, blad: number, cichoZle: number, avgMs: number }>} */
    const by = {};
    const add = (/** @type {string} */ k, /** @type {ItemRes} */ r) => {
        const b = by[k] || (by[k] = { n: 0, ok: 0, niepewneDobre: 0, niepewneZle: 0, blad: 0, cichoZle: 0, avgMs: 0 });
        b.n++; b[r.cat]++; b.avgMs += r.ms;
    };
    for (const r of rows) { add(r.bucket, r); add('RAZEM', r); }
    for (const b of Object.values(by)) b.avgMs = b.n ? Math.round(b.avgMs / b.n) : 0;
    return by;
}

const fmtDelta = (/** @type {number} */ d) => (d > 0 ? '+' + d : String(d));

/** @param {Record<string, any>} cur @param {Record<string, any>|null} prev */
function printTable(cur, prev) {
    const buckets = Object.keys(cur).filter((k) => k !== 'RAZEM').concat(cur.RAZEM ? ['RAZEM'] : []);
    const head = 'koszyk'.padEnd(16) + ['n', 'ok', 'niep.OK', 'niep.ZŁE', 'błąd', 'CICHO ZŁE', 'śr.ms'].map((x) => x.padStart(10)).join('');
    console.log('\n' + head);
    console.log('-'.repeat(head.length));
    for (const k of buckets) {
        const s = cur[k], p = prev && prev[k];
        const cell = (/** @type {number} */ v, /** @type {number|null|undefined} */ pv) =>
            (pv == null || v === pv ? String(v) : `${v}(${fmtDelta(v - pv)})`).padStart(10);
        const pct = s.n ? Math.round((100 * s.ok) / s.n) : 0;
        const line = k.padEnd(16)
            + String(s.n).padStart(10)
            + cell(s.ok, p && p.ok)
            + cell(s.niepewneDobre, p && p.niepewneDobre)
            + cell(s.niepewneZle, p && p.niepewneZle)
            + cell(s.blad, p && p.blad)
            + cell(s.cichoZle, p && p.cichoZle)
            + cell(s.avgMs, p && p.avgMs)
            + `   (${pct}% ok)`;
        console.log(line);
    }
}

/** Ranga kategorii (wyższa = lepiej) do wykrywania popraw / regresji między wersjami. */
const RANK = { cichoZle: 0, blad: 1, niepewneZle: 2, niepewneDobre: 3, ok: 4 };

async function waitServer(/** @type {string} */ url) {
    for (let i = 0; i < 60; i++) {
        try { const r = await fetch(url); if (r.ok) return; } catch { /* czeka na start */ }
        await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error('Serwer dev nie wystartował na ' + url);
}

async function main() {
    if (!fs.existsSync(MANIFEST)) {
        console.error('Brak bazy benchmarkowej. Uruchom najpierw: npm run bench:scanner:setup');
        process.exit(2);
    }
    /** @type {BenchItem[]} */ let items = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    if (full && !items.some((x) => x.tier === 'full')) {
        console.warn('Uwaga: baza nie ma jeszcze trybu --full — uruchom: npm run bench:scanner:setup -- --full');
    }
    if (only) items = items.filter((x) => only.has(x.bucket));
    if (quick) items = items.filter((x) => x.quick);
    else if (!full) items = items.filter((x) => x.tier !== 'full');
    if (!items.length) { console.error('Brak wzorów spełniających filtr.'); process.exit(2); }

    const base = process.env.CALC_URL || `http://127.0.0.1:${PORT}/`;
    const srv = process.env.CALC_URL
        ? null
        : spawn(process.execPath, [path.join(ROOT, 'scripts/dev-server.mjs'), String(PORT)], { stdio: 'ignore' });
    let browser = null;
    try {
        if (srv) await waitServer(base + 'index.html');
        browser = await chromium.launch();
        const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.MATM0_OCR && !!window.MATM0_MODELS && !!window.MATM0_STEPS);
        // pobierz/sprawdź model (okno zgody pojawia się raz)
        await page.evaluate(() => { window.__benchInit = window.MATM0_MODELS.ensure('formulanet-s').then(() => 'ok', (e) => e.message); });
        const consent = page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' });
        if (await consent.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await consent.click();
        const got = await page.evaluate(() => window.__benchInit);
        if (got !== 'ok') throw new Error('Model: ' + got);

        const tier = quick ? 'quick' : full ? 'full' : 'default';
        console.log(`Mierzę ${items.length} wzorów (${tier}) kodem apki…`);
        /** @type {ItemRes[]} */ const results = [];
        for (let idx = 0; idx < items.length; idx++) {
            const it = items[idx];
            const b64 = fs.readFileSync(path.join(BENCH_DIR, it.file)).toString('base64');
            const r = await page.evaluate(async (s) => {
                const bytes = Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
                const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'));
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, bmp.width, bmp.height); ctx.drawImage(bmp, 0, 0);
                const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
                const x = await window.MATM0_OCR.read({ data: d.data, width: d.width, height: d.height });
                // ta sama bramka składni co w js/scanner.js (MATM0_STEPS._core.parse)
                let badSyntax = false;
                if (x && x.expr && !x.error && !x.uncertain && window.MATM0_STEPS && window.MATM0_STEPS._core) {
                    const parse = window.MATM0_STEPS._core.parse;
                    const check = (/** @type {string} */ expr) => {
                        let body = String(expr).trim().replace(/\blim\s+[a-z]\s*→\s*-?(?:[\d.]+|∞)[+-]?\s+/g, '');
                        const sm = /^Σ\(([a-z])=([^)]+)\.\.([^)]+)\)\s*(.*)$/.exec(body);
                        if (sm) return check(sm[2]) && check(sm[3]) && (!sm[4].trim() || check(sm[4]));
                        body = body.replace(/\bC\(([^;()]+);([^;()]+)\)/g, '(($1)+($2))').replace(/(\d+(?:[.,]\d+)?)%/g, '($1/100)');
                        const parts = body.split(/<=|>=|[=<>≤≥]/);
                        if (parts.length > 2) return false;
                        for (const p of parts) { if (!p.trim()) return false; try { parse(p, { calculus: true }); } catch { return false; } }
                        return true;
                    };
                    badSyntax = !check(x.expr);
                }
                return {
                    latex: x.latex || '',
                    expr: x.expr || '',
                    error: x.error || '',
                    uncertain: !!(x.uncertain || badSyntax),
                    check: x.check || (badSyntax ? 'suspect' : ''),
                    ms: x.ms || 0,
                };
            }, b64);

            const same = !!r.expr && !r.error && sameMath(it.expected, r.expr);
            /** @type {Cat} */
            const cat = !r.expr || r.error ? 'blad'
                : r.uncertain ? (same ? 'niepewneDobre' : 'niepewneZle')
                    : same ? 'ok' : 'cichoZle';
            results.push({ id: it.id, bucket: it.bucket, expected: it.expected, ...r, cat });
            if ((idx + 1) % 25 === 0 || idx + 1 === items.length) process.stdout.write(`  ${idx + 1}/${items.length}\r`);
        }
        process.stdout.write('\n');

        const summary = summarize(results);
        let prevData = null;
        if (compareName) {
            const pFile = path.join(OUT_DIR, compareName + '.json');
            if (!fs.existsSync(pFile)) { console.error('Brak zapisanego wyniku do porównania: ' + pFile); process.exit(2); }
            prevData = JSON.parse(fs.readFileSync(pFile, 'utf8'));
            console.log(`Porównanie z: ${compareName} (${prevData.version || '?'}, ${prevData.at || '?'})`);
        }
        printTable(summary, prevData && prevData.summary);

        if (prevData && prevData.items) {
            /** @type {Record<string, ItemRes>} */ const prevById = Object.fromEntries(prevData.items.map((/** @type {ItemRes} */ x) => [x.id, x]));
            const better = [], worse = [];
            for (const r of results) {
                const p = prevById[r.id];
                if (!p || p.cat === r.cat) continue;
                const entry = `${r.id} [${r.bucket}]: ${p.cat} → ${r.cat} (${p.expr || p.error} → ${r.expr || r.error})`;
                if (RANK[r.cat] > RANK[p.cat]) better.push(entry); else worse.push(entry);
            }
            console.log(`\nZmiany względem ${compareName}: +${better.length} lepiej, -${worse.length} regresji`);
            if (better.length) console.log('  POPRAWIONE:\n    ' + better.slice(0, 20).join('\n    '));
            if (worse.length) console.log('  REGRESJE:\n    ' + worse.slice(0, 20).join('\n    '));
        }

        if (verbose) {
            for (const c of ['cichoZle', 'niepewneZle', 'blad']) {
                const list = results.filter((r) => r.cat === c);
                if (!list.length) continue;
                console.log(`\n[${c}] (${list.length}):`);
                for (const r of list) console.log(`  ${r.id} (${r.bucket}) | dostałem: ${r.expr || 'BŁĄD: ' + r.error} | chcę: ${r.expected}`);
            }
        }

        if (saveName) {
            fs.mkdirSync(OUT_DIR, { recursive: true });
            const ver = (fs.readFileSync(path.join(ROOT, 'version.js'), 'utf8').match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1] || '';
            let sha = '';
            try { sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { /* poza gitem */ }
            const outPath = path.join(OUT_DIR, saveName + '.json');
            fs.writeFileSync(outPath, JSON.stringify({ name: saveName, version: ver, gitSha: sha, at: new Date().toISOString(), tier, quick, summary, items: results }, null, 1));
            console.log('\nZapisano wynik: ' + path.relative(ROOT, outPath));
        }
    } finally {
        if (browser) await browser.close();
        if (srv) srv.kill();
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
