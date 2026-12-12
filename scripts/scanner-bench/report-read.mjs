// @ts-check
// Ponowny odczyt zgłoszeń „Zgłoś” (PNG z blokiem tEXt matm0) KODEM APKI: ta sama ramka (box) i ten sam celownik (aimY),
// co na telefonie. Zapisuje obraz, który widział model, żeby porównać z zapisanym odczytem.
// --tap: ramka liczona od nowa bieżącym kodem (klatka w skanerze jak zdjęcie z galerii, stuknięcie w zapisany celownik,
// to samo detectFormulaAt co po „Zrób”) — sprawdza wykrywanie ramki, nie tylko odczyt.
// Użycie: node scripts/scanner-bench/report-read.mjs <zgłoszenie.png>... [--tap] [--out=KATALOG] [--second] [--port=7934]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (/** @type {string} */ k, /** @type {string} */ d = '') =>
    (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const outDir = arg('out');
const second = process.argv.includes('--second');
const tap = process.argv.includes('--tap');
const PORT = Number(arg('port', '7934'));
if (!files.length) { console.error('Użycie: report-read.mjs <zgłoszenie.png>... [--out=KATALOG] [--second]'); process.exit(2); }

/** @param {string} p */
function meta(p) {
    const buf = fs.readFileSync(p);
    for (let i = 8; i < buf.length;) {
        const n = buf.readUInt32BE(i), typ = buf.toString('latin1', i + 4, i + 8);
        if (typ === 'tEXt') {
            const body = buf.toString('latin1', i + 8, i + 8 + n);
            if (body.startsWith('matm0\0')) return JSON.parse(Buffer.from(body.slice(6), 'latin1').toString('utf8'));
        }
        i += 12 + n;
    }
    return null;
}

const srv = spawn(process.execPath, [path.join(ROOT, 'scripts/dev-server.mjs'), String(PORT)], { cwd: ROOT, stdio: 'ignore' });
const base = `http://127.0.0.1:${PORT}/`;
try {
    for (let k = 0; k < 50; k++) { if (await fetch(base + 'index.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
    const browser = await chromium.launch();
    const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
    await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.MATM0_OCR && !!window.MATM0_MODELS);
    for (const name of ['formulanet-s', ...(second ? ['texo-int8'] : [])]) {
        await page.evaluate((n) => { window.__init = window.MATM0_MODELS.ensure(n).then(() => 'ok', (e) => e.message); }, name);
        const consent = page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' });
        if (await consent.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await consent.click();
        const got = await page.evaluate(() => window.__init);
        if (got !== 'ok') throw new Error('Model ' + name + ': ' + got);
    }
    const dlg = page.locator('dialog.scanner-dialog');
    for (const f of files) {
        const m = meta(f);
        let box = m && (m.box || m.frameBefore);
        if (!m || !box) { console.log(`${path.basename(f)}: brak metadanych/ramki`); continue; }
        const cv = m.canvas || null; // PNG zgłoszenia jest wyższy od klatki (pasek z opisem pod spodem)
        if (tap && m.aim) {
            const frame = await page.evaluate(async ({ s, cv }) => { // sama klatka, bez paska z opisem
                const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0))], { type: 'image/png' }));
                const W = cv ? cv.w : bmp.width, H = cv ? cv.h : bmp.height, c = new OffscreenCanvas(W, H);
                /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(bmp, 0, 0, W, H, 0, 0, W, H);
                const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
                let bin = ''; for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
                return btoa(bin);
            }, { s: fs.readFileSync(f).toString('base64'), cv });
            if (!(await dlg.isVisible())) await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
            await page.evaluate(() => { const c = document.querySelector('.scanner-stage > canvas'); if (c) c.width = 1; }); // znacznik: czekamy na nowe zdjęcie
            await dlg.locator('input[type=file]').setInputFiles({ name: 'klatka.png', mimeType: 'image/png', buffer: Buffer.from(frame, 'base64') });
            await page.waitForFunction((w) => { const c = /** @type {HTMLCanvasElement|null} */ (document.querySelector('.scanner-stage > canvas')); return !!c && !c.hidden && c.width === w; }, cv ? cv.w : 0);
            box = await page.evaluate(([x, y]) => window.MATM0_SCANNER._detectAt(x, y), [m.aim.x, m.aim.y]);
            if (!box) { console.log(`${path.basename(f, '.png')}: --tap nie znalazł wzoru w celowniku`); continue; }
        }
        const aimY = m.aim && box.h > 0 ? Math.min(1, Math.max(0, (m.aim.y - box.y) / box.h)) : 0.5;
        const r = await page.evaluate(async ({ s, box, aimY, second, cv }) => {
            const bytes = Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
            const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const W = cv ? cv.w : bmp.width, H = cv ? cv.h : bmp.height;
            const x0 = Math.round(box.x * W), y0 = Math.round(box.y * H);
            const w = Math.max(1, Math.round(box.w * W)), h = Math.max(1, Math.round(box.h * H));
            const ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(w, h).getContext('2d'));
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, x0, y0, w, h, 0, 0, w, h);
            const d = ctx.getImageData(0, 0, w, h);
            const x = await window.MATM0_OCR.read({ data: d.data, width: w, height: h }, { debug: true, aimY, second });
            let png = '';
            if (x.img) {
                const c = new OffscreenCanvas(x.img.width, x.img.height);
                /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(x.img.data), x.img.width, x.img.height), 0, 0);
                const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
                let bin = ''; for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
                png = btoa(bin);
            }
            return { latex: x.latex || '', expr: x.expr || '', error: x.error || '', uncertain: !!x.uncertain, check: x.check || '', retry: x.retry || 0, otherLine: !!x.otherLine, second: x.second || x.secondError || '', png };
        }, { s: fs.readFileSync(f).toString('base64'), box, aimY, second, cv });
        const name = path.basename(f, '.png');
        if (outDir && r.png) { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, name + '-model.png'), Buffer.from(r.png, 'base64')); }
        const px = (/** @type {any} */ b) => cv ? [b.x * cv.w, b.y * cv.h, b.w * cv.w, b.h * cv.h].map(Math.round).join(',') : '';
        console.log(`${name}  ramka ${px(box)}${tap ? ' (--tap, telefon: ' + (m.box ? px(m.box) : '—') + ')' : ''}  aimY=${aimY.toFixed(3)}\n  telefon: ${m.read ? m.read.latex + '  →  ' + m.read.expr : '(brak odczytu)'}\n  teraz:   ${r.latex}  →  ${r.expr || r.error}  ${r.uncertain ? '(' + (r.check || 'niepewne') + ')' : ''}${r.retry ? ' pad=' + r.retry : ''}${r.otherLine ? ' inna linia' : ''}${second ? '\n  drugi:   ' + JSON.stringify(r.second) : ''}`);
    }
    await browser.close();
} finally { srv.kill(); }
