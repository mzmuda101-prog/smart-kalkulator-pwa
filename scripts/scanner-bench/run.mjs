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
import { chromium, webkit } from 'playwright';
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
const TEXO = texoArgs(); // --texo=KATALOG, --solo, --jeden-watek: opis w texo-route.mjs
const second = flag('second') || TEXO.solo; // --second: też drugi model (Texo) na tym samym wycinku, wynik w items[].second
const dumpDir = arg('dump'); // --dump=KATALOG: obraz, który widział model (PNG) + odczyt — do pomiaru innych modeli na tym samym wejściu

/** @typedef {{ id: string, bucket: string, file: string, expected: string, quick?: boolean, tier?: 'default'|'full' }} BenchItem */
/** @typedef {'ok'|'niepewneDobre'|'niepewneZle'|'blad'|'cichoZle'} Cat */
/** @typedef {{ id: string, bucket: string, expected: string, expr: string, latex: string, error: string, uncertain: boolean, check: string, cat: Cat, ms: number }} ItemRes */

import { sameMath } from './same-math.mjs';
import { routeAblation } from './ablate.mjs';
import { routeTexo, texoArgs } from './texo-route.mjs';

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
        browser = await (flag('webkit') ? webkit : chromium).launch(); // --webkit: czas w silniku Safari
        const ctx = await browser.newContext({ serviceWorkers: 'block' });
        await routeAblation(ctx, arg('ablate')); // --ablate=krok,…: przegląd workera (scripts/scanner-bench/ablate.mjs)
        await routeTexo(ctx, TEXO);
        const page = await ctx.newPage();
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.MATM0_OCR && !!window.MATM0_MODELS && !!window.MATM0_STEPS);
        // pobierz/sprawdź model (okno zgody pojawia się raz)
        for (const name of ['formulanet-s', ...(second ? ['texo-int8'] : [])]) {
            await page.evaluate((n) => { window.__benchInit = window.MATM0_MODELS.ensure(n).then(() => 'ok', (e) => e.message); }, name);
            const consent = page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' });
            if (await consent.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await consent.click();
            const got = await page.evaluate(() => window.__benchInit);
            if (got !== 'ok') throw new Error('Model ' + name + ': ' + got);
        }

        const tier = quick ? 'quick' : full ? 'full' : 'default';
        console.log(`Mierzę ${items.length} wzorów (${tier}) kodem apki…`);
        /** @type {ItemRes[]} */ const results = [];
        // --pewne=PLIK: czyta tylko wzory pewne w tamtym przebiegu (ten sam kod apki), resztę przepisuje; do dołożenia --pewnosc
        const old = arg('pewne') ? new Map(JSON.parse(fs.readFileSync(arg('pewne'), 'utf8')).items.map((/** @type {ItemRes} */ r) => [r.id, r])) : null;
        let changed = 0;
        for (let idx = 0; idx < items.length; idx++) {
            const it = items[idx], was = old && old.get(it.id);
            if (was && (was.uncertain || was.error || !was.expr)) { results.push(was); continue; }
            const b64 = fs.readFileSync(path.join(BENCH_DIR, it.file)).toString('base64');
            const r = await page.evaluate(async ({ s, dump, second }) => {
                const bytes = Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
                const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'));
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, bmp.width, bmp.height); ctx.drawImage(bmp, 0, 0);
                const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
                const x = await window.MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }, { debug: dump, second });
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
                    ...(x.probs ? { probs: x.probs } : {}),
                    ...(second ? { second: x.second || { error: x.secondError || 'brak' } } : {}),
                    png: dump && x.img ? await (async () => {
                        const c = new OffscreenCanvas(x.img.width, x.img.height);
                        /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(x.img.data), x.img.width, x.img.height), 0, 0);
                        const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
                        let bin = ''; for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
                        return btoa(bin);
                    })() : '',
                };
            }, { s: b64, dump: !!dumpDir, second });
            if (dumpDir && r.png) { fs.mkdirSync(dumpDir, { recursive: true }); fs.writeFileSync(path.join(dumpDir, it.id + '.png'), Buffer.from(r.png, 'base64')); }
            delete r.png;

            const same = !!r.expr && !r.error && sameMath(it.expected, r.expr);
            /** @type {Cat} */
            const cat = !r.expr || r.error ? 'blad'
                : r.uncertain ? (same ? 'niepewneDobre' : 'niepewneZle')
                    : same ? 'ok' : 'cichoZle';
            if (was && (was.expr !== r.expr || r.uncertain)) changed++;
            results.push({ id: it.id, bucket: it.bucket, expected: it.expected, ...r, cat });
            if ((idx + 1) % 25 === 0 || idx + 1 === items.length) process.stdout.write(`  ${idx + 1}/${items.length}\r`);
        }
        process.stdout.write('\n');
        if (old) console.log(`--pewne: odczytane od nowa inaczej: ${changed}`);
        if (dumpDir) fs.writeFileSync(path.join(dumpDir, 'items.json'), JSON.stringify(results, null, 1));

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
