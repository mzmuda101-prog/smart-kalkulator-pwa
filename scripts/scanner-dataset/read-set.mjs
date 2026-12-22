// @ts-check
// Czyta obrazy zbioru kontrolnego (cały obraz = idealna ramka) kodem apki i liczy miarę znaków (CER, wzory bez błędu, pomyłki).
// Zbiory z scripts/scanner-dataset/sets.py (test/fixtures-local/<zbiór>/manifest.json: obce-01, mathwriting-test-1000, latexocr-druk, latexocr-reczne).
// Użycie: node scripts/scanner-dataset/read-set.mjs --set=obce-01 [--second] [--both] [--limit=N] [--port=7936] [--save=nazwa] [--top=15]
// --both: oba modele czytają każdy obraz (w przeglądarce benchu worker pyta Texo zawsze, nie tylko przy pewnym odczycie FormulaNet) —
//   wynik osobno: FormulaNet-S sam, Texo sam i głosowanie (jak w apce). Apka się nie zmienia (podmiana workera tylko w benchu).
// --pewne=PLIK: czyta tylko wzory pewne w tamtym przebiegu (ten sam kod apki), resztę przepisuje; do dołożenia --pewnosc bez liczenia wszystkiego od nowa
// Wynik: output/scanner-set/<zbiór>/<nazwa>.json (odczyty) i tabela w konsoli.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenEdits, confusion } from './score.mjs';
import { routeTexo, texoArgs } from '../scanner-bench/texo-route.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const SET = arg('set'), BOTH = process.argv.includes('--both'), TEXO = texoArgs(), SECOND = BOTH || TEXO.solo || process.argv.includes('--second'), PORT = Number(arg('port', '7936')), LIMIT = Number(arg('limit', '0'));
const SAVE = arg('save', BOTH ? 'oba' : TEXO.solo ? 'texo-solo' : SECOND ? 'glos' : 'solo'), TOP = Number(arg('top', '15'));
if (!SET) { console.error('Użycie: read-set.mjs --set=<zbiór> [--second] [--limit=N] [--save=nazwa]'); process.exit(2); }
const DIR = path.join(ROOT, 'test/fixtures-local', SET), OUT = path.join(ROOT, 'output/scanner-set', SET);

async function waitServer(/** @type {string} */ url) {
    for (let i = 0; i < 60; i++) { try { const r = await fetch(url); if (r.ok) return; } catch { /* czeka na start */ } await new Promise((r) => setTimeout(r, 150)); }
    throw new Error('Serwer dev nie wystartował na ' + url);
}

/** @param {{ id: string, latex: string, got: string, error?: string, unsure: boolean }[]} rows */
export function summarize(rows) {
    const e = rows.map((r) => tokenEdits(r.latex, r.got));
    const n = rows.length, edits = e.reduce((s, x) => s + x.dist, 0), tok = e.reduce((s, x) => s + x.n, 0);
    const bez = e.filter((x) => !x.dist).length;
    const cat = { dobre: 0, sprawdzDobre: 0, sprawdzZle: 0, blad: 0, cicho: 0 };
    rows.forEach((r, i) => { const good = !e[i].dist; if (!r.got || r.error) cat.blad++; else if (good) cat[r.unsure ? 'sprawdzDobre' : 'dobre']++; else cat[r.unsure ? 'sprawdzZle' : 'cicho']++; });
    return { n, bezBledu: bez, cer: tok ? 100 * edits / tok : 0, cat, confusion: confusion(e) };
}

async function main() {
    /** @type {{ id: string, file: string, latex: string }[]} */ let items = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
    if (LIMIT) items = items.slice(0, LIMIT);
    const old = arg('pewne') ? new Map(JSON.parse(fs.readFileSync(arg('pewne'), 'utf8')).rows.map((/** @type {any} */ r) => [r.id, r])) : null;
    let changed = 0;
    const base = `http://127.0.0.1:${PORT}/`;
    const srv = spawn(process.execPath, [path.join(ROOT, 'scripts/dev-server.mjs'), String(PORT)], { stdio: 'ignore' });
    let browser = null;
    try {
        await waitServer(base + 'index.html');
        browser = await chromium.launch();
        const ctx = await browser.newContext({ serviceWorkers: 'block' });
        if (BOTH) {
            const w = fs.readFileSync(path.join(ROOT, 'js/formula-ocr-worker.js'), 'utf8'), a = 'if (m.second && (result.error || !result.uncertain)) {';
            if (w.split(a).length !== 2) throw new Error('worker zmieniony: zaktualizuj podmianę --both w read-set.mjs');
            await ctx.route('**/js/formula-ocr-worker.js*', async (r) => r.fulfill({ response: await r.fetch(), body: w.replace(a, 'if (m.second) {') }));
        }
        await routeTexo(ctx, TEXO); // --texo=KATALOG, --solo: opis w scanner-bench/texo-route.mjs
        const page = await ctx.newPage();
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.MATM0_OCR && !!window.MATM0_MODELS);
        for (const name of ['formulanet-s', ...(SECOND ? ['texo-int8'] : [])]) {
            await page.evaluate((n) => { window.__init = window.MATM0_MODELS.ensure(n).then(() => 'ok', (e) => e.message); }, name);
            const consent = page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' });
            if (await consent.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await consent.click();
            const got = await page.evaluate(() => window.__init);
            if (got !== 'ok') throw new Error('Model ' + name + ': ' + got);
        }
        console.log(`Czytam ${items.length} obrazów (${SET}${SECOND ? ', z głosowaniem' : ''})…`);
        const t0 = Date.now();
        /** @type {any[]} */ const rows = [];
        for (let i = 0; i < items.length; i++) {
            const it = items[i], was = old && old.get(it.id);
            if (old && !was) throw new Error('--pewne: brak ' + it.id);
            if (was && (was.unsure || was.error || !was.expr)) { rows.push({ ...was, latex: it.latex }); continue; }
            const b64 = fs.readFileSync(path.join(DIR, it.file)).toString('base64');
            const r = await page.evaluate(async ({ s, second }) => {
                const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]));
                const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'));
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, bmp.width, bmp.height); ctx.drawImage(bmp, 0, 0);
                const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
                const x = await window.MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }, { second });
                const t = x.second || {};
                return { got: x.latex || '', expr: x.expr || '', error: x.error || '', unsure: !!x.uncertain, probs: x.probs, ms: x.ms || 0, fromSecond: !!x.fromSecond, texo: t.latex || '', texoError: t.error || (x.secondError || ''), ...(t.probs ? { texoProbs: t.probs } : {}), check: x.check || '', secondMs: t.ms || 0, secondUnsure: !!t.uncertain, secondExpr: t.expr || '' };
            }, { s: b64, second: SECOND });
            rows.push({ id: it.id, latex: it.latex, ...r });
            if (was && (was.expr !== r.expr || r.unsure)) changed++;
            if ((i + 1) % 50 === 0 || i + 1 === items.length) process.stdout.write(`  ${i + 1}/${items.length} (${Math.round((Date.now() - t0) / 1000)} s)\r`);
        }
        process.stdout.write('\n');
        if (old) console.log(`--pewne: odczytane od nowa inaczej niż w ${arg('pewne')}: ${changed}`);
        fs.mkdirSync(OUT, { recursive: true });
        const per = BOTH
            ? [['FormulaNet-S sam', rows.map((r) => (r.fromSecond ? { ...r, got: '', error: 'brak' } : r))], ['Texo sam', rows.map((r) => ({ ...r, got: r.texo, error: r.texoError, unsure: false }))], ['głosowanie (jak w apce)', rows]]
            : [[TEXO.solo ? 'samo Texo' : SECOND ? 'z głosowaniem' : 'sam model', rows]];
        fs.writeFileSync(path.join(OUT, SAVE + '.json'), JSON.stringify({ at: new Date().toISOString(), set: SET, second: SECOND, both: BOTH, sec: Math.round((Date.now() - t0) / 1000), summary: Object.fromEntries(per.map(([k, v]) => [k, summarize(/** @type {any} */ (v))])), rows }, null, 1));
        const list = (/** @type {Record<string, number>} */ o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, v]) => `${k} ${v}×`).join(', ') || '—';
        for (const [name, v] of per) {
            const s = summarize(/** @type {any} */ (v)), pct = (/** @type {number} */ a) => (100 * a / s.n).toFixed(1) + '%';
            console.log(`\n${SET} — ${name}: n=${s.n}, bez błędu znaku ${s.bezBledu} (${pct(s.bezBledu)}), CER ${s.cer.toFixed(1)}%`);
            console.log(`  dobre ${s.cat.dobre}, sprawdź-dobre ${s.cat.sprawdzDobre}, sprawdź-złe ${s.cat.sprawdzZle}, błąd ${s.cat.blad}, cicho złe ${s.cat.cicho}`);
            console.log(`  zamiany: ${list(s.confusion.subs)}\n  zgubione: ${list(s.confusion.del)}\n  dopisane: ${list(s.confusion.ins)}`);
        }
        console.log(`czas: ${Math.round((Date.now() - t0) / 1000)} s, ${((Date.now() - t0) / 1000 / rows.length).toFixed(2)} s/obraz (oba modele razem w trybie --both)`);
    } finally {
        if (browser) await browser.close();
        srv.kill();
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
