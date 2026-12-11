// @ts-check
// Pomiar płynności palcem (iPhone 13) w WebKicie i Chromium — przed i po zmianach animacji/wydajności.
//   npm run perf                          oba silniki, wszystkie scenariusze (Chromium 4× wolniej = średni Android)
//   npm run perf -- --engine=webkit --only=liczby-pisanie,przelacz-na-wzory --repeat=3
//   npm run perf -- --save=przed   …zmiany…   npm run perf -- --compare=przed
//   npm run perf -- --detail             + wymuszone układy z miejscem w kodzie, zmienne CSS, animacje nie na GPU, stuknięcia
//   npm run perf -- --engine=chromium --profile   + najdroższe funkcje (profil CPU) w każdym scenariuszu
//   PERF_TOTAL=1 npm run perf -- --engine=chromium --profile   + czas łączny funkcji (z wywołanymi), np. ile zabiera fit wyniku
// Wyniki: output/perf/<nazwa>-<silnik>.json. Czasy z Maca to porównanie, nie czas na telefonie.
import { chromium, webkit, devices } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFinger } from './finger.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, '../..');
const OUT = path.join(ROOT, 'output/perf'); // [EN] nie test-results/ — Playwright czyści go przed każdym przebiegiem
const arg = (/** @type {string} */ k, /** @type {string} */ d = '') => (process.argv.find((a) => a.startsWith('--' + k + '=')) || '').split('=')[1] || d;
const flag = (/** @type {string} */ k) => process.argv.includes('--' + k);
const engines = arg('engine', 'webkit,chromium').split(',');
const cpu = Number(arg('cpu', '4'));
const only = arg('only') ? arg('only').split(',') : null;
const repeat = Math.max(1, Number(arg('repeat', '1')));
const detail = flag('detail');
const profile = flag('profile'); // Chromium: profil CPU każdego scenariusza (czas własny funkcji)
const save = arg('save'), compare = arg('compare');
const PORT = Number(arg('port', '7931'));
const GAP = 140; // ms między stuknięciami — szybkie pisanie

/** @typedef {ReturnType<typeof makeFinger>} Finger */
/** @typedef {{ page: import('playwright').Page, f: Finger, sleep: (ms:number)=>Promise<void>, mark: (n:string)=>Promise<void>,
 *   at: (sel:string)=>Promise<{x:number,y:number,w:number,h:number}>, tap: (sel:string, gap?:number)=>Promise<void>,
 *   hold: (sel:string, ms?:number)=>Promise<void>, drag: (sel:string, dx:number, dy:number, o?:{hold?:number,steps?:number})=>Promise<void>,
 *   typeExpr: (s:string)=>Promise<void> }} U */

const key = (/** @type {string} */ a) => `.calc-btn[data-action="${a}"]`;
const fk = (/** @type {string} */ p, /** @type {number} */ i) => `.calc-kb-page[data-kb-page="${p}"] .calc-btn[data-fk="${i}"]`;
const util = (/** @type {string} */ u) => `.calc-kb-util-btn[data-kb-util="${u}"]`;
const tab = (/** @type {string} */ t) => `.calc-kb-tab[data-kb-tab="${t}"]`;

/** Przygotowanie przed pomiarem (poza oknem czasu): właściwa klawiatura i pole — każdy scenariusz mierzy się sam, także z --only. */
const onKeys = async (/** @type {U} */ u, /** @type {'calc'|'wzory'} */ want) => {
    const wzory = await u.page.evaluate(() => !!document.querySelector('#calcGrid.calc-grid--wzory'));
    if (wzory !== (want === 'wzory')) { await u.f.tap(await u.at('.calc-keys-toggle')); await u.sleep(700); }
};
const clear = async (/** @type {U} */ u) => { await u.f.tap(await u.at(`${key('AC')}, ${util('ac')}`)); await u.sleep(500); };
const prep = (/** @type {'calc'|'wzory'} */ keys, /** @type {string} */ expr = '') => async (/** @type {U} */ u) => {
    await onKeys(u, keys); await clear(u);
    if (keys === 'wzory') { await u.f.tap(await u.at(tab('basic'))); await u.sleep(300); }
    if (expr) await u.typeExpr(expr);
};
/** @type {Record<string, (u: U) => Promise<void>>} */
const SETUP = {
    'liczby-pisanie': prep('calc'), 'liczby-kasuj': prep('calc', '12345678'), 'liczby-nawiasy-procent': prep('calc'),
    'liczby-rowna-sie': prep('calc', '12+3'), 'liczby-przytrzymaj-rowna': prep('calc', '12'), 'liczby-AC': prep('calc', '12+3'),
    'wynik-1-linia': prep('calc', '12×'), 'wynik-dlugi': prep('calc', '123456789012×'), 'wynik-2-linie': prep('calc', '123456789012345×3456'),
    'przelacz-na-wzory': prep('calc'), 'wzory-zakladki': prep('wzory'), 'wzory-pisanie': prep('wzory'),
    'wzory-kasuj': prep('wzory', '√(2)+1/3×4^2'), 'wzory-trygonometria': prep('wzory'), 'wzory-wariant-przytrzymaj': prep('wzory', '12'),
    'wzory-rowna-sie': prep('wzory', '12+3'), 'wzory-AC': prep('wzory', '12+3'), 'kroki-otworz': prep('wzory'), 'przelacz-na-liczby': prep('wzory'), 'przelaczanie-4x': prep('calc'),
};

/** Scenariusze kroki-* i nawigacja idą po sobie (szuflada otwarta przez kroki-otworz). @type {Record<string, (u: U) => Promise<void>>} */
const SCENARIOS = {
    'start-pierwszy-klawisz': async (u) => { await u.tap(key('7'), 400); await u.tap(key('AC'), 600); },
    'liczby-pisanie': async (u) => { for (const a of '1234567+89×3−456÷7') await u.tap(key(a)); },
    'liczby-kasuj': async (u) => { for (let i = 0; i < 8; i++) await u.tap(key('⌫')); },
    'liczby-nawiasy-procent': async (u) => { for (const a of ['()', '1', '2', '+', '3', '()', '×', '4', '%']) await u.tap(key(a)); },
    'liczby-rowna-sie': async (u) => { await u.tap(key('='), 1200); await u.tap(key('+')); await u.tap(key('5')); await u.tap(key('='), 1200); },
    'liczby-przytrzymaj-rowna': async (u) => { await u.hold(key('='), 700); await u.sleep(300); await u.tap(key('⌫'), 400); },
    'liczby-AC': async (u) => { await u.tap(key('AC'), 600); },
    // [EN] toczenie wyniku: krótki, długi (zmniejszany font) i złamany na 2 linie — ta sama liczba stuknięć
    'wynik-1-linia': async (u) => { for (const a of '345678') await u.tap(key(a), 260); },
    'wynik-dlugi': async (u) => { for (const a of '345678') await u.tap(key(a), 260); },
    'wynik-2-linie': async (u) => { for (const a of '789012') await u.tap(key(a), 260); },
    'przelacz-na-wzory': async (u) => { await u.tap('.calc-keys-toggle', 700); },
    'wzory-zakladki': async (u) => { for (const t of ['fn', 'trig', 'calc', 'basic']) await u.tap(tab(t), 350); },
    'wzory-pisanie': async (u) => {
        // √2 + ⅓ × 4²
        for (const s of [fk('basic', 7), fk('basic', 15), util('right'), fk('basic', 23), fk('basic', 6), fk('basic', 14), util('right'), fk('basic', 16), util('right'), fk('basic', 11), fk('basic', 8), fk('basic', 12), fk('basic', 15)]) await u.tap(s);
    },
    'wzory-kasuj': async (u) => { for (let i = 0; i < 8; i++) await u.tap(util('bksp')); },
    'wzory-trygonometria': async (u) => {
        for (const s of [tab('trig'), fk('trig', 0), tab('basic'), fk('basic', 16), fk('basic', 20), util('right'), fk('basic', 23), tab('trig'), fk('trig', 1), tab('basic'), fk('basic', 10), fk('basic', 20), util('right')]) await u.tap(s);
    },
    'wzory-wariant-przytrzymaj': async (u) => { await u.drag(fk('basic', 5), 0, -56, { hold: 450, steps: 6 }); await u.sleep(400); await u.tap(util('bksp'), 400); },
    'wzory-rowna-sie': async (u) => { await u.tap(fk('basic', 22), 1500); },
    'wzory-AC': async (u) => { await u.tap(util('ac'), 600); },
    'kroki-otworz': async (u) => { await u.typeExpr('lim x->0 sin(3x)/x'); await u.tap(fk('basic', 22), 900); await u.tap('#calcExplainTip', 1500); },
    'kroki-przewin-palcem': async (u) => {
        for (let i = 0; i < 2; i++) { await u.drag('#commandHelpDrawer .command-help-content', 0, -260, { steps: 10 }); await u.sleep(300); }
        await u.drag('#commandHelpDrawer .command-help-content', 0, 400, { steps: 10 }); await u.sleep(300);
    },
    'kroki-zamknij-palcem': async (u) => { await u.drag('#commandHelpDrawer .history-header h3', 0, 420, { steps: 10 }); await u.sleep(700); },
    'przelacz-na-liczby': async (u) => { await u.tap('.calc-keys-toggle', 700); },
    'przelaczanie-4x': async (u) => { for (let i = 0; i < 4; i++) await u.tap('.calc-keys-toggle', 700); }, // [EN] stabilniejsza liczba niż jedno stuknięcie
    'historia-otworz-przewin-zamknij': async (u) => {
        await u.tap('#openHistory', 700);
        await u.drag('#historyDrawer .history-list, #historyDrawer .history-items, #historyDrawer', 0, -200, { steps: 10 }); await u.sleep(300);
        await u.drag('#historyDrawer .history-header h3', 0, 420, { steps: 10 }); await u.sleep(700);
    },
    'nawigacja-notatki': async (u) => { await u.tap('#bottomNav [data-nav="notes"]', 900); },
    'notatki-pisanie': async (u) => {
        await u.tap('#npEditor', 300);
        for (const line of ['kawa 12 zł', 'obiad 3 × 28,50 zł', '100 km w mi']) { await u.page.keyboard.type(line, { delay: 90 }); await u.page.keyboard.press('Enter'); await u.sleep(150); }
    },
    'nawigacja-licz': async (u) => { await u.tap('#bottomNav [data-nav="calc"]', 900); },
    'wykres-szczypanie-przesuwanie': async (u) => {
        await u.tap('#bottomNav [data-nav="tools"]', 500); await u.tap('#toolsSheet [data-tab="komenda"]', 900);
        await u.tap('#komendaInputCard summary', 500);
        await u.page.locator('#graphCommand').fill('y=sin(x)'); await u.tap('#graphDrawBtn', 900);
        await u.page.locator('#graphContainer').scrollIntoViewIfNeeded(); await u.sleep(400);
        const g = await u.at('#graphContainer');
        await u.mark('szczypanie');
        await u.f.pinch({ x: g.x, y: g.y }, 80, 220, { steps: 14 }); await u.sleep(300);
        await u.f.pinch({ x: g.x, y: g.y }, 220, 100, { steps: 14 }); await u.sleep(300);
        await u.mark('przesuwanie');
        await u.f.drag({ x: g.x - 60, y: g.y }, { x: g.x + 60, y: g.y + 30 }, { steps: 14 }); await u.sleep(400);
        await u.tap('#bottomNav [data-nav="calc"]', 700);
    },
};

async function ensureServer() {
    const url = `http://127.0.0.1:${PORT}/index.html`;
    const ok = () => fetch(url).then((r) => r.ok, () => false);
    if (await ok()) return null;
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts/dev-server.mjs'), String(PORT)], { stdio: 'ignore' });
    for (let i = 0; i < 50 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 100));
    return child;
}

/** Najdroższe funkcje profilu CPU (czas własny, bez bezczynności). @param {any} prof */
function topSelf(prof) {
    const byId = new Map(prof.nodes.map((/** @type {any} */ n) => [n.id, n]));
    /** @type {Record<string, number>} */ const self = {};
    prof.samples.forEach((/** @type {number} */ id, /** @type {number} */ i) => {
        const cf = byId.get(id).callFrame;
        const k = (cf.functionName || '(anonim.)') + ' ' + (cf.url || '').split('/').pop().split('?')[0] + ':' + (cf.lineNumber + 1);
        self[k] = (self[k] || 0) + (prof.timeDeltas[i + 1] || 0) / 1000;
    });
    const top = Object.entries(self).filter(([k]) => !k.startsWith('(idle)')).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(1).padStart(6)} ms  ${k}`);
    if (!process.env.PERF_TOTAL) return top;
    const parent = new Map(); for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
    const tot = {};
    prof.samples.forEach((id, i) => { const seen = new Set(); for (let x = id; x != null; x = parent.get(x)) { const cf = byId.get(x).callFrame; if (!cf.url) continue; const k = (cf.functionName || '(anonim.)') + ' ' + cf.url.split('/').pop().split('?')[0] + ':' + (cf.lineNumber + 1); if (seen.has(k)) continue; seen.add(k); tot[k] = (tot[k] || 0) + (prof.timeDeltas[i + 1] || 0) / 1000; } });
    return top.concat(Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `RAZEM ${v.toFixed(1).padStart(6)} ms  ${k}`));
}

/** Każde stuknięcie (znacznik → następny znacznik): najdłuższa przerwa między klatkami, JS i wymuszony układ. */
function stukniecia(/** @type {any} */ W, /** @type {number} */ t0, /** @type {number} */ t1) {
    const ms = W.marks.filter((/** @type {any} */ m) => m.t >= t0 && m.t <= t1);
    return ms.map((/** @type {any} */ m, /** @type {number} */ i) => {
        const end = i + 1 < ms.length ? ms[i + 1].t : t1;
        const fr = W.frames.filter((/** @type {number} */ t) => t >= m.t && t <= end + 1);
        let gap = 0; for (let j = 1; j < fr.length; j++) gap = Math.max(gap, fr[j] - fr[j - 1]);
        const sum = (/** @type {any[]} */ l) => Math.round(l.filter((x) => x.t >= m.t && x.t < end).reduce((a, x) => a + x.d, 0));
        const name = m.name.replace(/\.calc-kb-page\[data-kb-page="(\w+)"\] \.calc-btn\[data-fk="(\d+)"\]/, '$1#$2').replace(/\.calc-btn\[data-action="(.+?)"\]/, '$1').replace(/\.calc-kb-(?:util-btn\[data-kb-util|tab\[data-kb-tab)="(\w+)"\]/, '$1');
        return `${name.slice(0, 14)}:${Math.round(gap)}/${sum(W.slow)}/${sum(W.forced)}`;
    });
}

/** Statystyki okna [t0, t1] z danych zebranych w stronie. */
function summarize(/** @type {any} */ W, /** @type {number} */ t0, /** @type {number} */ t1) {
    const fr = W.frames.filter((/** @type {number} */ t) => t >= t0 && t <= t1);
    const gaps = fr.slice(1).map((/** @type {number} */ t, /** @type {number} */ i) => t - fr[i]);
    const sg = gaps.slice().sort((a, b) => a - b);
    const base = Math.max(6, sg[Math.floor(sg.length / 2)] || 16.7); // 8,3 ms w Chromium (120 Hz), 16,7 w WebKicie
    const inp = W.inp.filter((/** @type {any} */ x) => x.t >= t0 && x.t <= t1).map((/** @type {any} */ x) => x.d).sort((a, b) => a - b);
    const q = (/** @type {number[]} */ a, /** @type {number} */ p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0);
    const slow = W.slow.filter((/** @type {any} */ s) => s.t >= t0 && s.t <= t1);
    const r = {
        zaciecia: gaps.filter((g) => g > base * 1.5).length,
        zgubione: gaps.reduce((s, g) => s + Math.max(0, Math.round(g / base) - 1), 0),
        maxPrzerwa: Math.round(Math.max(0, ...gaps)),
        dotykMed: Math.round(q(inp, 0.5)), dotykP90: Math.round(q(inp, 0.9)), dotykMax: Math.round(q(inp, 1)),
        jsWolne: Math.round(slow.reduce((s, x) => s + x.d, 0)),
    };
    if (!detail) return r;
    const group = (/** @type {any[]} */ list, /** @type {(x:any)=>string} */ k, /** @type {(x:any)=>number} */ v, unit = ' ms') => {
        /** @type {Record<string, {n:number, sum:number}>} */ const o = {};
        for (const x of list) { const kk = k(x); (o[kk] ||= { n: 0, sum: 0 }); o[kk].n++; o[kk].sum += v(x); }
        return Object.entries(o).sort((a, b) => b[1].sum - a[1].sum).slice(0, 6).map(([kk, x]) => `${(unit === ' ms' ? x.sum.toFixed(1) : String(x.n)).padStart(6)}${unit} ×${x.n}  ${kk}`);
    };
    const forced = W.forced.filter((/** @type {any} */ s) => s.t >= t0 && s.t <= t1);
    return { ...r, uklad: Math.round(forced.reduce((s, x) => s + x.d, 0)),
        gdzieUklad: group(forced, (x) => x.api + ' @ ' + x.at, (x) => x.d),
        gdzieJs: group(slow, (x) => x.kind + ' :: ' + x.fn.slice(0, 90), (x) => x.d),
        zmienneCss: group(W.vars.filter((/** @type {any} */ s) => s.t >= t0 && s.t <= t1), (x) => x.n + ' @ ' + x.at, () => 1, ' razy'),
        stukniecia: stukniecia(W, t0, t1) };
}

async function runEngine(/** @type {string} */ name) {
    const browser = await (name === 'webkit' ? webkit : chromium).launch();
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'pl-PL', serviceWorkers: 'block' });
    if (detail) await ctx.addInitScript('window.__PERF_DETAIL = true;');
    await ctx.addInitScript({ path: path.join(DIR, 'instrument.js') });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('  błąd strony:', e.message));
    const cdp = name === 'chromium' ? await ctx.newCDPSession(page) : null;
    if (cdp && cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#calcExpr', { state: 'visible' });
    await page.waitForTimeout(2500); // ekran startowy, czcionki, rozgrzewka apki w wolnej chwili
    const f = makeFinger(page, cdp);
    const sleep = (/** @type {number} */ ms) => page.waitForTimeout(ms);
    const mark = (/** @type {string} */ n) => page.evaluate((n) => /** @type {any} */ (window).__perf.mark(n), n);
    const at = async (/** @type {string} */ sel) => {
        const r = await page.evaluate((s) => {
            for (const one of s.split(',')) {
                const el = [...document.querySelectorAll(one.trim())].find((e) => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && b.bottom > 0 && b.top < innerHeight; });
                if (el) { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; }
            }
            return null;
        }, sel);
        if (!r) throw new Error('brak widocznego elementu: ' + sel);
        return r;
    };
    /** @type {U} */
    const u = {
        page, f, sleep, mark, at,
        tap: async (sel, gap = GAP) => { await mark(sel); await f.tap(await at(sel)); await sleep(gap); },
        hold: async (sel, ms = 600) => { await mark(sel); await f.hold(await at(sel), ms); },
        drag: async (sel, dx, dy, o = {}) => { await mark(sel); const p = await at(sel); await f.drag(p, { x: p.x + dx, y: p.y + dy }, o); },
        typeExpr: (s) => page.evaluate((s) => { const t = /** @type {HTMLTextAreaElement} */ (document.getElementById('calcExpr')); t.value = s; t.dispatchEvent(new Event('input', { bubbles: true })); }, s).then(() => sleep(800)),
    };
    /** @type {Record<string, any>} */ const res = {};
    for (const [sc, fn] of Object.entries(SCENARIOS)) {
        if (only && !only.includes(sc)) continue;
        try { if (SETUP[sc]) await SETUP[sc](u); } catch (e) { res[sc] = { blad: 'przygotowanie: ' + String(/** @type {Error} */ (e).message).split('\n')[0] }; continue; }
        await sleep(300);
        const t0 = await page.evaluate(() => performance.now());
        if (cdp && profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start'); }
        try { await fn(u); } catch (e) {
            res[sc] = { blad: String(/** @type {Error} */ (e).message).split('\n')[0] };
            await page.screenshot({ path: path.join(OUT, `blad-${sc}-${name}.png`) }).catch(() => {});
            continue;
        }
        await sleep(500);
        const t1 = await page.evaluate(() => performance.now());
        res[sc] = summarize(await page.evaluate(() => /** @type {any} */ (window).__perf), t0, t1);
        if (cdp && profile) res[sc].profil = topSelf((await cdp.send('Profiler.stop')).profile);
    }
    if (detail) res.__animacje = await page.evaluate(() => /** @type {any} */ (window).__perf.anims);
    await browser.close();
    return res;
}

const median = (/** @type {number[]} */ a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const server = await ensureServer();
fs.mkdirSync(OUT, { recursive: true });
try {
    for (const eng of engines) {
        const runs = [];
        for (let i = 0; i < repeat; i++) runs.push(await runEngine(eng));
        /** @type {Record<string, any>} */ const res = {};
        for (const sc of Object.keys(runs[0])) {
            if (sc.startsWith('__') || runs[0][sc].blad) { res[sc] = runs[0][sc]; continue; }
            res[sc] = { ...runs[0][sc] };
            for (const k of Object.keys(res[sc])) if (typeof res[sc][k] === 'number') res[sc][k] = median(runs.map((r) => (r[sc] && r[sc][k]) || 0));
        }
        const label = `${eng}${eng === 'chromium' && cpu > 1 ? ' (CPU ×' + cpu + ')' : ''}${repeat > 1 ? ', mediana z ' + repeat : ''}`;
        const old = compare ? JSON.parse(fs.readFileSync(path.join(OUT, `${compare}-${eng}.json`), 'utf8')) : null;
        console.log(`\n== ${label}   zacięcia / zgubione klatki / max przerwa ms / dotyk→klatka med p90 max ms / JS wolne ms${detail ? ' / układ wymuszony ms' : ''}`);
        for (const [sc, r] of Object.entries(res)) {
            if (sc.startsWith('__')) continue;
            if (r.blad) { console.log(`  ${sc.padEnd(32)} BŁĄD: ${r.blad}`); continue; }
            const o = old && old[sc];
            const d = (/** @type {string} */ k) => (o && typeof o[k] === 'number' && o[k] !== r[k] ? `(${o[k]})` : '');
            console.log(`  ${sc.padEnd(32)} ${String(r.zaciecia).padStart(3)}${d('zaciecia').padEnd(6)} ${String(r.zgubione).padStart(4)}${d('zgubione').padEnd(6)} ${String(r.maxPrzerwa).padStart(4)}${d('maxPrzerwa').padEnd(6)}` +
                ` ${String(r.dotykMed).padStart(4)}${d('dotykMed').padEnd(6)}${String(r.dotykP90).padStart(4)}${d('dotykP90').padEnd(6)}${String(r.dotykMax).padStart(4)}${d('dotykMax').padEnd(6)} ${String(r.jsWolne).padStart(5)}${d('jsWolne').padEnd(7)}` +
                (detail ? ` ${String(r.uklad).padStart(4)}` : ''));
            if (r.profil) for (const line of r.profil) console.log(`      CPU   ${line}`);
            if (detail && r.stukniecia && r.stukniecia.length > 1) console.log(`      stuknięcia (przerwa/JS/układ ms): ${r.stukniecia.join('  ')}`);
            if (detail) for (const kk of ['gdzieUklad', 'gdzieJs', 'zmienneCss']) for (const line of r[kk] || []) console.log(`      ${kk === 'gdzieUklad' ? 'układ' : kk === 'gdzieJs' ? 'JS   ' : 'zmCSS'} ${line}`);
        }
        if (detail && res.__animacje) {
            const gpu = new Set(['transform', 'opacity', 'translate', 'scale', 'rotate', 'transformOrigin', 'offset', 'composite', '']);
            const bad = Object.entries(res.__animacje).filter(([k]) => (/\[(.*?)\]/.exec(k)?.[1] || '').split(',').some((p) => !gpu.has(p.trim())));
            console.log('  animacje poza GPU (właściwość inna niż transform/opacity):');
            for (const [k, n] of bad.sort((a, b) => b[1] - a[1])) console.log(`    ×${String(n).padEnd(4)} ${k}`);
        }
        if (save) fs.writeFileSync(path.join(OUT, `${save}-${eng}.json`), JSON.stringify(res, null, 1));
    }
    if (save) console.log(`\nzapisano: output/perf/${save}-<silnik>.json`);
} finally {
    if (server) server.kill();
}
