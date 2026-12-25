// @ts-check
// Skaner na prawdziwym dokumencie: strona PDF w oknie skanera apki (Chromium), potem trzy etapy osobno,
// żeby każdy błąd miał właściciela:
//   1. ZNAJDŹ   — czy podpowiedzi (wzory na całej stronie) obejmują wzór ze wzorca,
//   2. STUKNIJ  — ramka po stuknięciu w środek wzoru + odczyt; gdy źle, odczyt idealnej ramki ze wzorca mówi,
//                 czy winna ramka, czy odczyt,
//   3. POLICZ   — wzorcowe wyrażenie w kalkulatorze (Node, osobny proces z limitem czasu: część komend potrafi wisieć).
//
// Wzorzec: test/fixtures-local/scanner-doc/<nazwa>.tsv (poza gitem: dokumenty ze szkoły), wiersz na wzór, kolumny:
//   strona, x, y (środek wzoru, ułamki strony), ramka „x,y,w,h” albo „hN” (podpowiedź nr N z nakładki --overlay),
//   expr (zapis w kalkulatorze; alternatywy przez „||”), calc („-” = nie liczyć, puste = expr), want (oczekiwany wynik), notatka.
//   Pierwsza linia „# pdf: /ścieżka.pdf” albo --pdf=…, albo „# zdjecia: /folder” — wtedy strona N = N-te zdjęcie (jpg/png, po nazwie),
//   wczytane do skanera jak zdjęcie z galerii (zbiór z arkusza: scripts/scanner-dataset/import.mjs).
//
// Użycie:
//   npm run bench:scanner-doc -- --name=wyklad --overlay=1-93   strony z ponumerowanymi podpowiedziami (do budowy wzorca)
//   npm run bench:scanner-doc -- --name=wyklad                  pomiar całego wzorca → output/scanner-doc/<nazwa>/raport.html
//   npm run bench:scanner-doc -- --name=wyklad --pages=5-20     tylko te strony
//   npm run bench:scanner-doc -- --name=wyklad --save=X / --compare=X
//   npm run bench:scanner-doc -- --name=arkusz-01 --second         z głosowaniem drugiego modelu (Texo), jak w apce przy zdjęciach
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sameMath } from './same-math.mjs';
import { routeAblation } from './ablate.mjs';
import { routeTexo, texoArgs } from './texo-route.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (/** @type {string} */ k, d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=') || d;
const NAME = arg('name', 'wyklad');
const GT_FILE = path.join(ROOT, 'test/fixtures-local/scanner-doc', NAME + '.tsv');
const OUT = path.join(ROOT, 'output/scanner-doc', NAME);
const PORT = Number(arg('port', '7934'));
const IDEAL_ALL = process.argv.includes('--ideal-all');
const TEXO = texoArgs(); // --texo=KATALOG, --solo: opis w texo-route.mjs
const SECOND = process.argv.includes('--second') || TEXO.solo; // --second: głosowanie z drugim modelem (Texo), jak w apce przy zdjęciach
const FRAMES = process.argv.includes('--frames'); // --frames: tylko ramki (stuknięcie i podpowiedzi) wobec ręcznych ramek, bez modelu
const DUMP = arg('dump'); // --dump=KATALOG: obraz, który widział model po stuknięciu (PNG) + odczyt — do pomiaru innych modeli
const range = (/** @type {string} */ s) => {
    if (!s) return null;
    const out = new Set();
    for (const part of s.split(',')) { const [a, b] = part.split('-').map(Number); for (let n = a; n <= (b || a); n++) out.add(n); }
    return out;
};

/** @param {string} url */
async function waitServer(url) {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
    throw new Error('Serwer nie wstał: ' + url);
}

/** Kalkulator w prawdziwej apce (osobna karta): Node-owy bootstrap liczy granice inną ścieżką i daje inne wyniki niż apka. */
async function calcIn(/** @type {import('playwright').Page} */ page, /** @type {string} */ expr) {
    await page.fill('#calcExpr', '');
    await page.evaluate(() => { const r = document.querySelector('#calcResult'); if (r) r.textContent = ''; }); // bez tego stary wynik udaje nowy
    await page.fill('#calcExpr', expr);
    await page.press('#calcExpr', 'Enter');
    let last = '', same = 0;
    for (let i = 0; i < 40 && same < 3; i++) { // wynik stoi 3 × 150 ms = gotowy (granice liczą się asynchronicznie)
        await page.waitForTimeout(150);
        const t = await page.evaluate(() => (document.querySelector('#calcResult')?.textContent || '').trim());
        same = t && t === last ? same + 1 : 0; last = t;
    }
    return /nie rozwiążę|nie rozumiem|błąd|nieznan/i.test(last) || !last ? { error: last || 'brak wyniku' } : { text: last };
}

const inside = (/** @type {number[]} */ at, /** @type {{x:number,y:number,w:number,h:number}} */ b) => at[0] >= b.x && at[0] <= b.x + b.w && at[1] >= b.y && at[1] <= b.y + b.h;
/** IoU dwóch prostokątów w ułamkach strony */
function iou(/** @type {{x:number,y:number,w:number,h:number}} */ a, /** @type {{x:number,y:number,w:number,h:number}} */ b) {
    const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    const i = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    return i / (a.w * a.h + b.w * b.h - i);
}

/** TSV wzorca → pozycje; „hN” = ramka podpowiedzi N z output/…/pNN.json (nakładka --overlay). */
function loadGt() {
    if (!fs.existsSync(GT_FILE)) return null;
    const lines = fs.readFileSync(GT_FILE, 'utf8').split('\n');
    const pdfLine = lines.find((l) => l.startsWith('# pdf:'));
    const photoLine = lines.find((l) => l.startsWith('# zdjecia:'));
    const items = lines.filter((l) => l.trim() && !l.startsWith('#')).map((l, i) => {
        const [page, x, y, box, expr, calcCol, want, note] = l.split('\t');
        const n = Number(page);
        let b = null;
        if (/^h\d+$/.test(box)) {
            const f = path.join(OUT, `p${String(n).padStart(2, '0')}.json`);
            b = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8'))[Number(box.slice(1))] || null : null;
        } else if (box) b = box.split(',').map(Number);
        return { id: `s${n}-${i + 1}`, page: n, at: [Number(x), Number(y)], box: b, expr: expr.split('||'),
            calc: calcCol === '-' ? false : calcCol || expr.split('||').pop(), want: want || '', note: note || '' };
    });
    return { pdf: pdfLine ? pdfLine.slice(6).trim() : '', photos: photoLine ? path.resolve(ROOT, photoLine.slice(10).trim()) : '', items };
}

const norm1 = (/** @type {string} */ s) => String(s || '').replace(/·/g, '*').replace(/\s+/g, ' ').replace(/(?<!\d) | (?!\d)/g, '').replace(/⁻/g, '-').replace(/⁺/g, '+').replace(/,/g, '.').replace(/(?<!\d)\*|\*(?!\d)/g, '').replace(/\.$/, '')  // 7·2 to nie 72, a cos^2 2x to nie cos^22x; „x→2⁻” we wzorcu = „x→2-” z tłumacza
    .replace(/sqrt\(/g, '√(').replace(/cbrt\(/g, '∛(').replace(/\barc(sin|cos|tg|ctg)/g, 'arc$1').replace(/arctan/g, 'arctg')
    // nawias wokół jednego składnika nic nie zmienia: √(3)=√3, (n^2)=n^2, sin(x)=sinx, (-2)=-2
    .replace(/(?:)/, '');
const norm = (/** @type {string} */ s) => { let a = norm1(s), b; do { b = a; a = a.replace(/(\((-?[a-z0-9πe]+(\^[a-z0-9]+)?!?)\))/gi, '$2'); } while (a !== b); return a; };
/** Odczyt zgodny ze wzorcem: równoważny matematycznie, ten sam zapis albo łańcuch zaczynający się od wzorca („A = B = …”). */
export function matches(/** @type {string[]} */ alts, /** @type {string} */ got) {
    const g = norm(got);
    // ogniwo łańcucha ze wzorca („K_1=K+K·p=K·(1+p)” → „K+K·p”) też jest dobrym odczytem; same liczby i nazwy nie
    const links = alts.flatMap((a) => a.split(/=|≈|<|>|≤|≥/).map((x) => x.trim()).filter((x) => /[+\-*/^√∛'(]|lim/.test(x) && !/^[a-zA-Z](_\w+)?(\(\w*\))?$/.test(x)));
    if (links.some((l) => norm(l) === g)) return true;
    return alts.some((a) => { const n = norm(a); return g === n || g.startsWith(n + '=') || g.startsWith(n + '≈') || (() => { try { return sameMath(a, got); } catch { return false; } })(); });
}

/** Wynik liczbowy apki („0,166667”, „−∞”) zgodny z oczekiwanym (1/6, e^(-4), π/2)? */
function sameNumber(/** @type {string} */ want, /** @type {string} */ text) {
    const t = Number(String(text).replace(/\s|°/g, '').replace(/,/g, '.').replace(/−/g, '-'));
    if (!Number.isFinite(t)) return false;
    try {
        const js = want.replace(/−/g, '-').replace(/√\(/g, 'Math.sqrt(').replace(/π/g, '(Math.PI)').replace(/\be\b/g, '(Math.E)').replace(/\^/g, '**');
        const w = Number(Function('"use strict";return (' + js + ')')());
        return Number.isFinite(w) && Math.abs(w - t) <= 1e-4 * Math.max(1, Math.abs(w));
    } catch { return false; }
}

async function main() {
    const gt = loadGt();
    const pdf = arg('pdf') || (gt && gt.pdf);
    const photos = !arg('pdf') && gt && gt.photos && fs.existsSync(gt.photos)
        ? fs.readdirSync(gt.photos).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort().map((f) => path.join(gt.photos, f)) : null;
    if (!photos && (!pdf || !fs.existsSync(pdf))) { console.error('Brak PDF-u ani zdjęć: podaj --pdf=… albo "# pdf:"/"# zdjecia:" we wzorcu ' + GT_FILE); process.exit(2); }
    const overlay = range(arg('overlay'));
    const only = range(arg('pages'));
    fs.mkdirSync(OUT, { recursive: true });

    const base = `http://127.0.0.1:${PORT}/`;
    const srv = spawn(process.execPath, [path.join(ROOT, 'scripts/dev-server.mjs'), String(PORT)], { stdio: 'ignore' });
    const browser = await chromium.launch();
    try {
        await waitServer(base + 'index.html');
        const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
        await routeAblation(ctx, arg('ablate')); // --ablate=krok,…: przegląd workera (scripts/scanner-bench/ablate.mjs)
        await routeTexo(ctx, TEXO);
        const page = await ctx.newPage();
        await page.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.MATM0_OCR && !!window.MATM0_MODELS && !!window.loadScanner);
        if (process.argv.includes('--calc-only')) { // sam etap 3: szybko (bez modelu i skanera)
            if (!gt) throw new Error('Brak wzorca: ' + GT_FILE);
            let ok = 0, n = 0;
            for (const it of gt.items.filter((/** @type {any} */ x) => x.calc !== false && (!only || only.has(x.page)))) {
                const c = await calcIn(page, it.calc), text = c.text || '';
                const good = !!(text && (!it.want || matches([it.want], text.replace(/^.*=\s*/, '')) || norm(text.replace(/−/g, '-')).includes(norm(it.want)) || sameNumber(it.want, text.replace(/^.*=\s*/, ''))));
                n++; if (good) ok++; else console.log(`  ${it.id}  ${it.calc}  →  ${(c.text || c.error || '').slice(0, 70)}${it.want ? '   (chcemy ' + it.want + ')' : ''}`);
            }
            console.log(`Kalkulator liczy: ${ok}/${n}`);
            return;
        }
        if (!overlay && !FRAMES) {
            for (const name of ['formulanet-s', ...(SECOND ? ['texo-int8'] : [])]) {
                await page.evaluate((n) => { window.__init = window.MATM0_MODELS.ensure(n).then(() => 'ok', (e) => e.message); }, name);
                const consent = page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' });
                if (await consent.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await consent.click();
                const got = await page.evaluate(() => window.__init);
                if (got !== 'ok') throw new Error('Model ' + name + ': ' + got);
            }
        }
        await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
        const dlg = page.locator('dialog.scanner-dialog');
        // aparat w Chromium bez kamery = widok zapasowy z wyborem pliku; input jest ukryty, wystarczy setInputFiles
        if (!photos) {
            await dlg.locator('input[type=file]').setInputFiles(pdf);
            await dlg.locator('.scanner-page').first().waitFor();
        }
        const numPages = photos ? photos.length : await dlg.locator('.scanner-page').count();

        /** Otwiera stronę n w skanerze (lista miniatur → strona albo n-te zdjęcie), czeka na warstwę tekstu. */
        async function openPage(/** @type {number} */ n) {
            if (photos) {
                await page.evaluate(() => { const c = document.querySelector('.scanner-stage > canvas'); if (c) c.width = 1; }); // znacznik: czekamy na nowe zdjęcie
                await dlg.locator('input[type=file]').setInputFiles(photos[n - 1]);
                await page.waitForFunction(() => { const c = /** @type {HTMLCanvasElement|null} */ (document.querySelector('.scanner-stage > canvas')); return !!c && !c.hidden && c.width > 1; });
                return page.evaluate(() => window.MATM0_SCANNER._formulas());
            }
            if (!(await dlg.locator('.scanner-page').count())) await dlg.getByRole('button', { name: 'Inna strona' }).click();
            await dlg.getByRole('button', { name: 'Strona ' + n, exact: true }).click();
            await page.waitForFunction(() => !document.querySelector('.scanner-page') && !document.querySelector('.scanner-stage > canvas')?.hidden);
            return page.evaluate(() => window.MATM0_SCANNER._formulas());
        }

        if (overlay) {
            for (const n of [...overlay].filter((x) => x <= numPages)) {
                const boxes = await openPage(n);
                const jpg = await page.evaluate((bx) => {
                    const src = /** @type {HTMLCanvasElement} */ (document.querySelector('.scanner-stage > canvas'));
                    const k = 1400 / src.width, c = document.createElement('canvas'); c.width = 1400; c.height = Math.round(src.height * k);
                    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); g.drawImage(src, 0, 0, c.width, c.height);
                    // siatka co 0,1 strony: łatwiej podać środek wzoru we wzorcu
                    g.strokeStyle = 'rgba(0,120,255,0.25)'; g.fillStyle = 'rgba(0,120,255,0.8)'; g.font = '14px sans-serif'; g.lineWidth = 1;
                    for (let i = 1; i < 10; i++) {
                        g.beginPath(); g.moveTo(i * c.width / 10, 0); g.lineTo(i * c.width / 10, c.height); g.moveTo(0, i * c.height / 10); g.lineTo(c.width, i * c.height / 10); g.stroke();
                        g.fillText('.' + i, i * c.width / 10 + 2, 14); g.fillText('.' + i, 2, i * c.height / 10 - 2);
                    }
                    g.lineWidth = 2; g.font = 'bold 18px sans-serif';
                    bx.forEach((b, i) => {
                        g.strokeStyle = 'rgba(220,30,30,0.9)'; g.strokeRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
                        g.fillStyle = 'rgba(220,30,30,1)'; g.fillText(String(i), b.x * c.width - 4, b.y * c.height - 3);
                    });
                    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
                }, boxes);
                fs.writeFileSync(path.join(OUT, `p${String(n).padStart(2, '0')}.jpg`), Buffer.from(jpg, 'base64'));
                fs.writeFileSync(path.join(OUT, `p${String(n).padStart(2, '0')}.json`), JSON.stringify(boxes.map((b) => [b.x, b.y, b.w, b.h].map((v) => +v.toFixed(4)))));
                process.stdout.write(`  strona ${n}: ${boxes.length} podpowiedzi\n`);
            }
            console.log('Nakładki: ' + OUT);
            return;
        }

        if (!gt) { console.error('Brak wzorca: ' + GT_FILE); process.exit(2); }
        /** @type {any[]} */ const items = gt.items.filter((/** @type {any} */ it) => !only || only.has(it.page));
        const byPage = new Map();
        for (const it of items) { if (!byPage.has(it.page)) byPage.set(it.page, []); byPage.get(it.page).push(it); }
        /** @type {any[]} */ const rows = [];
        if (FRAMES) { await framesReport(byPage, openPage, page); return; }
        for (const [n, list] of [...byPage].sort((a, b) => a[0] - b[0])) {
            const hints = await openPage(n);
            for (const it of list) {
                const r = await page.evaluate(async ({ it, hints, dump, second }) => {
                    const S = window.MATM0_SCANNER, src = /** @type {HTMLCanvasElement} */ (document.querySelector('.scanner-stage > canvas'));
                    const read = async (/** @type {{x:number,y:number,w:number,h:number}} */ f) => {
                        const crop = S.readCrop(src, { x: f.x * src.width, y: f.y * src.height, w: f.w * src.width, h: f.h * src.height });
                        const aimY = Math.min(1, Math.max(0, (it.at[1] - f.y) / f.h));
                        const k = 900 / Math.max(crop.width, 1), c = document.createElement('canvas');
                        c.width = Math.min(900, crop.width); c.height = Math.max(1, Math.round(crop.height * Math.min(1, k)));
                        const t = document.createElement('canvas'); t.width = crop.width; t.height = crop.height;
                        /** @type {CanvasRenderingContext2D} */ (t.getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(crop.data), crop.width, crop.height), 0, 0);
                        /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')).drawImage(t, 0, 0, c.width, c.height);
                        const x = await window.MATM0_OCR.read(crop, { aimY, debug: dump, second }); // po miniaturze: read oddaje bufor workerowi
                        let seen = '';
                        if (dump && x.img) {
                            const m = document.createElement('canvas'); m.width = x.img.width; m.height = x.img.height;
                            /** @type {CanvasRenderingContext2D} */ (m.getContext('2d')).putImageData(new ImageData(new Uint8ClampedArray(x.img.data), x.img.width, x.img.height), 0, 0);
                            seen = m.toDataURL('image/png');
                        }
                        return { expr: x.expr || '', latex: x.latex || '', error: x.error || '', uncertain: !!x.uncertain, probs: x.probs, img: c.toDataURL('image/jpeg', 0.8), seen };
                    };
                    const tap = S._detectAt(it.at[0], it.at[1]);
                    const tapRead = tap ? await read(tap) : null;
                    const ideal = it.box ? { x: it.box[0], y: it.box[1], w: it.box[2], h: it.box[3] } : null;
                    return { hints, tap, tapRead, ideal };
                }, { it, hints, dump: !!DUMP, second: SECOND });
                if (DUMP && r.tapRead && r.tapRead.seen) { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, it.id + '.png'), Buffer.from(r.tapRead.seen.split(',')[1], 'base64')); }
                if (r.tapRead) delete r.tapRead.seen;
                rows.push({ it, ...r });
            }
            process.stdout.write(`  strona ${n}: ${list.length} wzorów\n`);
        }
        // idealna ramka czytana tylko tam, gdzie stuknięcie zawiodło (oszczędza czas)
        for (const row of rows) {
            const { it } = row;
            row.found = row.hints.some((/** @type {any} */ b) => inside(it.at, b));
            row.tapOk = !!(row.tapRead && row.tapRead.expr && !row.tapRead.error && matches(it.expr, row.tapRead.expr));
            row.tapIou = row.tap && row.ideal ? iou(row.tap, row.ideal) : null;
            row.unsure = !!(row.tapRead && row.tapRead.uncertain);
        }
        const needIdeal = rows.filter((r) => (IDEAL_ALL || !r.tapOk) && r.ideal); // --ideal-all: idealna ramka też tam, gdzie stuknięcie się udało (miara czystego odczytu)
        for (const n of [...new Set(needIdeal.map((r) => r.it.page))]) {
            await openPage(n);
            for (const row of needIdeal.filter((r) => r.it.page === n)) {
                row.idealRead = await page.evaluate(async ({ f, at, second }) => {
                    const src = /** @type {HTMLCanvasElement} */ (document.querySelector('.scanner-stage > canvas'));
                    const crop = window.MATM0_SCANNER.readCrop(src, { x: f.x * src.width, y: f.y * src.height, w: f.w * src.width, h: f.h * src.height });
                    const x = await window.MATM0_OCR.read(crop, { aimY: Math.min(1, Math.max(0, (at[1] - f.y) / f.h)), second });
                    return { expr: x.expr || '', latex: x.latex || '', error: x.error || '', uncertain: !!x.uncertain, probs: x.probs };
                }, { f: row.ideal, at: row.it.at, second: SECOND });
                row.idealOk = !!(row.idealRead.expr && !row.idealRead.error && matches(row.it.expr, row.idealRead.expr));
            }
        }
        const calcPage = await page.context().newPage();
        await calcPage.goto(base + 'index.html', { waitUntil: 'domcontentloaded' });
        await calcPage.waitForSelector('#calcExpr');
        for (const row of rows) {
            const { it } = row;
            row.calc = it.calc === false ? null : await calcIn(calcPage, it.calc);
            const text = row.calc && row.calc.text ? String(row.calc.text) : '';
            row.calcOk = row.calc ? !!(text && !row.calc.error && (!it.want || matches([it.want], text.replace(/^.*=\s*/, '')) || norm(text.replace(/−/g, '-')).includes(norm(it.want)) || sameNumber(it.want, text.replace(/^.*=\s*/, '')))) : null;
            row.stage = row.tapOk ? 'ok' : !row.tap ? 'ramka: brak' : row.idealRead ? (row.idealOk ? 'ramka' : 'odczyt') : 'odczyt?';
            row.silent = !row.tapOk && !!(row.tapRead && row.tapRead.expr && !row.tapRead.error && !row.tapRead.uncertain);
        }
        if (DUMP) fs.writeFileSync(path.join(DUMP, 'items.json'), JSON.stringify(rows.map((r) => ({ id: r.it.id, alts: r.it.expr, tap: !!r.tap, ...(r.tapRead || {}), img: undefined, tapOk: r.tapOk })), null, 1));
        report(rows);
    } finally {
        await browser.close(); srv.kill();
    }
}

/** Część wspólna dwóch prostokątów jako ułamek pola `b`. */
function cover(/** @type {{x:number,y:number,w:number,h:number}} */ a, /** @type {{x:number,y:number,w:number,h:number}} */ b) {
    const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    return (Math.max(0, x1 - x0) * Math.max(0, y1 - y0)) / (b.w * b.h);
}
/** Ręczna ramka bez marginesu wokół tuszu (15% wysokości z każdej strony): rdzeń wzoru. */
const core = (/** @type {{x:number,y:number,w:number,h:number}} */ b) => { const m = 0.15 * b.h; return { x: b.x + m, y: b.y + m, w: Math.max(1e-6, b.w - 2 * m), h: Math.max(1e-6, b.h - 2 * m) }; };
/** Ramka wobec ręcznej ramki wzoru i ramek sąsiadów ze strony: trafienie (cały rdzeń wzoru, bez sąsiadów i nie dużo większa)
 * / nic / kilka linijek / obok (ucięta albo za duża). */
function frameKind(/** @type {any} */ f, /** @type {any} */ ideal, /** @type {any[]} */ others) {
    if (!f) return 'nic';
    if (others.some((o) => cover(f, core(o)) >= 0.3)) return 'kilka';
    return cover(f, core(ideal)) >= 0.95 && iou(f, ideal) >= 0.5 ? 'trafienie' : 'obok';
}
/** --frames: szybki pomiar samego znajdowania wzoru (bez modelu) → output/scanner-doc/<nazwa>/ramki.json + nakładki. */
async function framesReport(/** @type {Map<number, any[]>} */ byPage, /** @type {(n:number)=>Promise<any[]>} */ openPage, /** @type {import('playwright').Page} */ page) {
    /** @type {any[]} */ const rows = [];
    const toR = (/** @type {number[]} */ b) => ({ x: b[0], y: b[1], w: b[2], h: b[3] });
    for (const [n, list] of [...byPage].sort((a, b) => a[0] - b[0])) {
        const hints = await openPage(n);
        const boxes = list.filter((it) => it.box).map((it) => toR(it.box));
        const taps = await page.evaluate((ats) => ats.map((at) => window.MATM0_SCANNER._detectAt(at[0], at[1])), list.map((it) => it.at));
        list.forEach((it, i) => {
            if (!it.box) { rows.push({ id: it.id, note: it.note, page: n, tap: taps[i], kind: '' }); return; } // bez ręcznej ramki: sama ramka do porównania przebiegów
            const ideal = toR(it.box), others = list.filter((x) => x !== it && x.box).map((x) => toR(x.box));
            rows.push({ id: it.id, note: it.note, page: n, tap: taps[i], kind: frameKind(taps[i], ideal, others),
                hint: hints.some((/** @type {any} */ h) => frameKind(h, ideal, others) === 'trafienie') });
        });
        if (process.argv.includes('--draw')) {
            const jpg = await page.evaluate(({ hints, taps, boxes }) => {
                const src = /** @type {HTMLCanvasElement} */ (document.querySelector('.scanner-stage > canvas'));
                const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
                const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); g.drawImage(src, 0, 0); g.lineWidth = 2;
                const rect = (/** @type {any} */ b, /** @type {string} */ col, /** @type {number} */ d) => { g.strokeStyle = col; g.strokeRect(b.x * c.width - d, b.y * c.height - d, b.w * c.width + 2 * d, b.h * c.height + 2 * d); };
                boxes.forEach((b) => rect(b, 'rgba(0,160,0,0.9)', 0));
                hints.forEach((b) => rect(b, 'rgba(0,90,255,0.8)', 3));
                taps.forEach((b) => b && rect(b, 'rgba(230,0,0,0.9)', 6));
                return c.toDataURL('image/jpeg', 0.8).split(',')[1];
            }, { hints, taps, boxes });
            fs.writeFileSync(path.join(OUT, `ramki-p${String(n).padStart(2, '0')}.jpg`), Buffer.from(jpg, 'base64'));
        }
    }
    const scored = rows.filter((r) => r.kind), n = scored.length, cnt = (/** @type {(r:any)=>boolean} */ f) => scored.filter(f).length;
    const sum = { wzory: n, trafienie: cnt((r) => r.kind === 'trafienie'), nic: cnt((r) => r.kind === 'nic'), kilka: cnt((r) => r.kind === 'kilka'), obok: cnt((r) => r.kind === 'obok'), podpowiedz: cnt((r) => r.hint) };
    console.log(`\nRamki (${n} wzorów): stuknięcie trafia ${sum.trafienie} (${Math.round(100 * sum.trafienie / n)}%), nic ${sum.nic}, kilka linijek ${sum.kilka}, obok ${sum.obok}; podpowiedź trafia ${sum.podpowiedz}`);
    for (const k of ['k1', 'k2', 'k3']) { const g = scored.filter((r) => r.note.includes(k)); if (g.length) console.log(`  ${k}: trafia ${g.filter((r) => r.kind === 'trafienie').length}/${g.length}`); }
    const save = arg('save');
    fs.writeFileSync(path.join(OUT, (save || 'ramki') + '.json'), JSON.stringify({ sum, rows }, null, 1));
    const cmp = arg('compare');
    if (cmp) {
        const prev = new Map(JSON.parse(fs.readFileSync(path.join(OUT, cmp + '.json'), 'utf8')).rows.map((/** @type {any} */ r) => [r.id, r]));
        let moved = 0;
        for (const r of rows) {
            const p = /** @type {any} */ (prev.get(r.id));
            if (p && p.kind === 'trafienie' && r.kind !== 'trafienie') console.log('  REGRESJA ' + r.id + ' ' + r.note + ': ' + r.kind);
            if (p && !(p.tap && r.tap ? iou(p.tap, r.tap) >= 0.9 : p.tap === r.tap)) moved++;
        }
        console.log(`  ramki inne niż w ${cmp} (IoU < 0,9): ${moved}/${rows.length}`);
    }
}

function report(/** @type {any[]} */ rows) {
    const n = rows.length, cnt = (/** @type {(r:any)=>boolean} */ f) => rows.filter(f).length;
    const calcRows = rows.filter((r) => r.calcOk !== null);
    const sum = {
        wzory: n,
        znalezione: cnt((r) => r.found),
        stuknij_ok: cnt((r) => r.tapOk),
        winna_ramka: cnt((r) => r.stage.startsWith('ramka')),
        winny_odczyt: cnt((r) => r.stage.startsWith('odczyt')),
        cicho_zle: cnt((r) => r.silent),
        do_policzenia: calcRows.length,
        policzone: calcRows.filter((r) => r.calcOk).length,
    };
    const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((100 * a) / b) + '%' : '-');
    console.log(`\nWzory: ${n}`);
    console.log(`  1. znalezione na stronie:   ${sum.znalezione} (${pct(sum.znalezione, n)})`);
    console.log(`  2. stuknięcie → dobry wynik: ${sum.stuknij_ok} (${pct(sum.stuknij_ok, n)}); winna ramka ${sum.winna_ramka}, winny odczyt ${sum.winny_odczyt}, CICHO ZŁE ${sum.cicho_zle}`);
    console.log(`  3. kalkulator liczy:        ${sum.policzone}/${sum.do_policzenia} (${pct(sum.policzone, sum.do_policzenia)})`);
    const save = arg('save'), cmp = arg('compare');
    const slim = rows.map((r) => ({ id: r.it.id, note: r.it.note, want: r.it.expr, stage: r.stage, found: r.found, silent: r.silent, calcOk: r.calcOk, got: r.tapRead && r.tapRead.expr, err: r.tapRead && r.tapRead.error, latex: r.tapRead && r.tapRead.latex, unsure: r.unsure, probs: r.tapRead && r.tapRead.probs, idealProbs: r.idealRead && r.idealRead.probs, ideal: r.idealRead && (r.idealRead.expr || r.idealRead.error), idealLatex: r.idealRead && r.idealRead.latex, idealUnsure: r.idealRead && r.idealRead.uncertain, idealOk: r.idealOk, calc: r.calc && (r.calc.text || r.calc.error) }));
    if (save) fs.writeFileSync(path.join(OUT, save + '.json'), JSON.stringify({ at: new Date().toISOString(), sum, rows: slim }, null, 1));
    if (cmp) {
        const prev = JSON.parse(fs.readFileSync(path.join(OUT, cmp + '.json'), 'utf8')), pm = new Map(prev.rows.map((/** @type {any} */ r) => [r.id, r]));
        console.log(`\nPorównanie z ${cmp}:`);
        for (const k of Object.keys(sum)) console.log(`  ${k}: ${prev.sum[k]} → ${/** @type {any} */ (sum)[k]}`);
        for (const r of slim) { const p = /** @type {any} */ (pm.get(r.id)); if (p && p.stage === 'ok' && r.stage !== 'ok') console.log('  REGRESJA ' + r.id + ': ' + r.got); }
    }
    const esc = (/** @type {any} */ s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[/** @type {'&'} */ (c)]);
    const order = (/** @type {any} */ r) => (r.silent ? 0 : r.stage === 'ok' ? 3 : 1) + (r.calcOk === false ? 0 : 0.5);
    const html = `<!doctype html><meta charset="utf-8"><title>Skaner na dokumencie: ${esc(NAME)}</title>
<style>body{font:14px system-ui;margin:24px;max-width:1100px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px;vertical-align:top;text-align:left}
img{max-width:420px;border:1px solid #ccc}.bad{color:#b00020;font-weight:600}.ok{color:#08722f}code{font-size:13px}</style>
<h1>Skaner na dokumencie: ${esc(NAME)}</h1><pre>${esc(JSON.stringify(sum, null, 1))}</pre>
<table><tr><th>wzór</th><th>wycinek po stuknięciu</th><th>odczyt</th><th>kalkulator</th></tr>
${[...rows].sort((a, b) => order(a) - order(b)).map((r) => `<tr><td>${esc(r.it.id)}<br><code>${esc(r.it.expr.join(' || '))}</code>${r.it.note ? '<br><small>' + esc(r.it.note) + '</small>' : ''}</td>
<td>${r.tapRead ? `<img src="${r.tapRead.img}">` : '<span class="bad">stuknięcie nie dało ramki</span>'}${r.tapIou != null ? '<br>IoU z wzorcem ' + r.tapIou.toFixed(2) : ''}${r.found ? '' : '<br><span class="bad">brak w podpowiedziach</span>'}</td>
<td class="${r.tapOk ? 'ok' : 'bad'}">${esc(r.stage)}${r.silent ? ' (CICHO ZŁE)' : ''}<br><code>${esc(r.tapRead && (r.tapRead.expr || r.tapRead.error))}</code>${r.idealRead ? '<br>idealna ramka: <code>' + esc(r.idealRead.expr || r.idealRead.error) + '</code>' : ''}</td>
<td class="${r.calcOk === false ? 'bad' : 'ok'}">${r.calc ? esc(r.calc.text || r.calc.error || '(brak wyniku)') : '<small>nie do liczenia</small>'}${r.it.want ? '<br><small>chcemy: ' + esc(r.it.want) + '</small>' : ''}</td></tr>`).join('\n')}
</table>`;
    fs.writeFileSync(path.join(OUT, 'raport.html'), html);
    console.log('\nRaport: ' + path.join(OUT, 'raport.html'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
