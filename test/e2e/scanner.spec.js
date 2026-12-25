// ============================================================
//  SKANER — pobieranie modelu odczytu wzorów za zgodą (js/model-store.js)
// ============================================================
const { test, expect } = require('playwright/test');
const { settleBox } = require('./settle.helpers');

const NAME = 'formulanet-s';
const ENSURE = (n) => `window.__got = []; MATM0_MODELS.ensure('${n}', { onProgress: (g, t) => window.__got.push([g, t]) })
    .then(p => ({ ok: p.length })).catch(e => ({ err: e.message }))`;

async function open(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_MODELS);
  await page.evaluate(() => MATM0_MODELS.remove('formulanet-s'));
}
const partReqs = (reqs) => reqs.filter((u) => /model\.onnx\.part\d\.gz$/.test(u)).map((u) => u.match(/part\d/)[0]);

test.describe('model: pobieranie za zgodą', () => {
  // page.route nie widzi żądań wykonanych przez service worker, więc go blokujemy.
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz'));

  test('(a) odmowa: okno z rozmiarem pobrania, „Nie teraz” → declined, cache pusty', async ({ page }) => {
    await open(page);
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Odczyt wzorów ze zdjęć');
    const mbText = await page.evaluate(async () => {
      const m = await (await fetch('models/formulanet-s/manifest.json')).json();
      return (m.downloadBytes / 1e6).toFixed(1).replace('.', ',') + ' MB';
    });
    expect(mbText).toBe('52,9 MB');
    await expect(dlg).toContainText('Pobrać model do odczytu wzorów? ' + mbText + ', jednorazowo.');
    await dlg.getByRole('button', { name: 'Nie teraz' }).click();
    expect(await result).toEqual({ err: 'declined' });
    await expect(dlg).toHaveCount(0);
    const st = await page.evaluate(() => MATM0_MODELS.status('formulanet-s'));
    expect(st.ready).toBe(false);
    expect(st.haveBytes).toBe(0);
  });

  test('(b) zgoda: postęp rośnie do downloadBytes, status.ready', async ({ page }) => {
    await open(page);
    const result = page.evaluate(ENSURE(NAME));
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await expect(page.locator('dialog.model-dialog')).toHaveCount(0, { timeout: 60_000 });
    expect((await result).ok).toBe(6);
    const got = await page.evaluate(() => window.__got);
    const total = await page.evaluate(async () => (await (await fetch('models/formulanet-s/manifest.json')).json()).downloadBytes);
    expect(got[0][1]).toBe(total);
    expect(got[got.length - 1][0]).toBe(total);
    for (let i = 1; i < got.length; i++) expect(got[i][0]).toBeGreaterThanOrEqual(got[i - 1][0]);
    const st = await page.evaluate(() => MATM0_MODELS.status('formulanet-s'));
    expect(st).toMatchObject({ ready: true, haveBytes: total, gzBytes: 37428903 }); // haveBytes: kawałki + vocab + silnik
    // gotowy model: bez okna, bez sieci
    const again = await page.evaluate(ENSURE(NAME));
    expect(again.ok).toBe(6);
    await expect(page.locator('dialog.model-dialog')).toHaveCount(0);
  });

  test('(c) przerwanie: part3 = 500, part0-2 w cache, ponowienie bierze tylko brakujące', async ({ page }) => {
    await open(page);
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.route('**/model.onnx.part3.gz', (r) => r.fulfill({ status: 500, body: 'x' }));
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await dlg.getByRole('button', { name: 'Pobierz' }).click();
    await expect(dlg).toContainText('Nie udało się pobrać');
    await expect(dlg.getByRole('button', { name: 'Spróbuj ponownie' })).toBeVisible();
    const cached = await page.evaluate(async () => {
      const c = await caches.open('matm0-models-v1');
      return (await c.keys()).map((r) => r.url.split('/').pop());
    });
    expect(cached).toEqual(expect.arrayContaining(['model.onnx.part0.gz', 'model.onnx.part1.gz', 'model.onnx.part2.gz']));
    expect(cached).not.toContain('model.onnx.part3.gz');

    await page.unroute('**/model.onnx.part3.gz');
    reqs.length = 0;
    await dlg.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(dlg).toHaveCount(0, { timeout: 60_000 });
    expect((await result).ok).toBe(6);
    expect(partReqs(reqs)).toEqual(['part3', 'part4', 'part5']);
  });

  test('klik w padding okna nie zamyka, klik poza ramką tak', async ({ page }) => {
    await open(page);
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await expect(dlg).toBeVisible();
    await dlg.click({ position: { x: 4, y: 4 } });
    await expect(dlg).toBeVisible();
    await page.mouse.click(2, 2); // poza ramką (dialog jest wyśrodkowany)
    expect(await result).toEqual({ err: 'declined' });
  });

  test('serwer sam rozpakował part0 (Content-Encoding): ensure nadal działa', async ({ page }) => {
    await open(page);
    await page.route('**/model.onnx.part0.gz', async (r) => {
      const res = await r.fetch();
      await r.fulfill({ status: 200, body: require('zlib').gunzipSync(await res.body()) });
    });
    const result = page.evaluate(ENSURE(NAME));
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await expect(page.locator('dialog.model-dialog')).toHaveCount(0, { timeout: 60_000 });
    expect((await result).ok).toBe(6);
  });

  test('brak DecompressionStream: komunikat w oknie, bez ponawiania', async ({ page }) => {
    await page.addInitScript(() => { delete window.DecompressionStream; });
    await open(page);
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await dlg.getByRole('button', { name: 'Pobierz' }).click();
    await expect(dlg).toContainText('Ta przeglądarka nie obsługuje pobierania modelu. Zaktualizuj system lub przeglądarkę.');
    await expect(dlg.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveCount(0);
    await dlg.getByRole('button', { name: 'Zamknij' }).click();
    expect((await result).err).toContain('nie obsługuje');
  });

  test('(d) złe bajty: błąd sumy, part1 nie trafia do cache', async ({ page }) => {
    await open(page);
    await page.route('**/model.onnx.part1.gz', async (r) => {
      const zlib = require('zlib');
      await r.fulfill({ status: 200, body: zlib.gzipSync(Buffer.from('to nie jest model')) });
    });
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await dlg.getByRole('button', { name: 'Pobierz' }).click();
    await expect(dlg).toContainText('Suma kontrolna');
    await dlg.getByRole('button', { name: 'Zamknij' }).click();
    expect((await result).err).toContain('Suma kontrolna');
    const cached = await page.evaluate(async () => (await (await caches.open('matm0-models-v1')).keys()).map((r) => r.url.split('/').pop()));
    expect(cached).toContain('model.onnx.part0.gz');
    expect(cached).not.toContain('model.onnx.part1.gz');
  });
});

test('(e) offline: po pobraniu SW oddaje model i silnik z cache modeli', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
  await open(page);
  // na localhost apka sama wyrejestrowuje SW, więc rejestrujemy go ręcznie
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const result = page.evaluate(ENSURE(NAME));
  await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
  expect((await result).ok).toBe(6);
  await context.setOffline(true);
  const sizes = await page.evaluate(async () => {
    const a = await fetch('models/formulanet-s/model.onnx.part0.gz');
    const b = await fetch('vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm');
    return [(await a.arrayBuffer()).byteLength, (await b.arrayBuffer()).byteLength];
  });
  expect(sizes[0]).toBe(10_000_000); // rozpakowany kawałek
  expect(sizes[1]).toBeGreaterThan(1_000_000);
  // model w cache apki nie ląduje
  const appCaches = await page.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) if (k.startsWith('matm0-calc-')) out.push(...(await (await caches.open(k)).keys()).map((r) => r.url));
    return out;
  });
  expect(appCaches.filter((u) => /\/models\/|onnxruntime/.test(u))).toEqual([]);
});

// Wartości oczekiwane = run.py (ONNX w Pythonie) + latexToExpr na tych samych PNG.
const FIXTURES = [
  ['frac', 'lim n→∞ (2n+1)/(6n+5)'],
  ['sqrt-lim', 'lim x→5 (x-5)/(3-sqrt(x+4))'],
  ['power', 'lim n→∞ (1+1/(2n))^n'],
];

test.describe('odczyt wzoru w workerze', () => {
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz'));

  test('MATM0_OCR.read czyta trzy wzory, strona jest crossOriginIsolated, konsola bez błędów COEP/CSP', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = [];
    page.on('console', (m) => { if (/Cross-Origin-Embedder-Policy|Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    const readFixture = (name) => page.evaluate(async (n) => {
      const bmp = await createImageBitmap(await (await fetch(`test/fixtures/formulas/${n}.png`)).blob());
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
      return MATM0_OCR.read({ data: d.data, width: d.width, height: d.height });
    }, name);
    const first = readFixture(FIXTURES[0][0]);
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    const times = [];
    let res = await first;
    for (const [i, [name, expr]] of FIXTURES.entries()) {
      if (i) res = await readFixture(name);
      expect(res.error, name).toBeUndefined();
      expect(res.expr, name).toBe(expr);
      times.push(`${name}=${res.ms}ms`);
      if (i) expect(res.ms).toBeLessThan(3000); // pierwszy odczyt może liczyć rozgrzewkę
    }
    const dbg = await page.evaluate(async () => {
      const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
      const r = await MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }, { debug: true });
      return [r.img && r.img.width, r.img && r.img.height, d.width, d.height, r.img && r.img.data.length];
    });
    expect(dbg[0]).toBe(dbg[2]); expect(dbg[1]).toBe(dbg[3]); expect(dbg[4]).toBe(dbg[2] * dbg[3] * 4); // ?debug=1: obraz po obróbce wraca
    console.log('odczyt:', times.join(' '));
    expect(errors).toEqual([]);
  });

  test('nieudany start workera nie zostawia workera; ponowna próba działa', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page);
    const engine = '**/js/formula-ocr-worker.js';
    await page.route(engine, (r) => r.fulfill({ status: 404, body: '' }));
    const img = () => page.evaluate(async () => {
      const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
      return MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }).then((r) => ({ expr: r.expr }), (e) => ({ err: e.message }));
    });
    const first = img();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    expect((await first).err).toBeTruthy();
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(0);
    await page.unroute(engine);
    expect((await img()).expr).toBe(FIXTURES[0][1]);
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(1);
  });

  test('odczyt z oddanym (detached) buforem odrzuca się czysto, bez timera; następny odczyt działa', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page);
    const run = () => page.evaluate(async () => {
      const limit = MATM0_OCR._t.read;
      MATM0_OCR._t.read = 2000; // krótki limit: zostawiony timer zresetowałby worker w czasie testu
      const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
      structuredClone(d.data.buffer, { transfer: [d.data.buffer] }); // bufor oddany: data.length = 0
      const bad = await MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }).then(() => 'ok', (e) => e.name);
      await new Promise((r) => setTimeout(r, 2600)); // dłużej niż limit
      MATM0_OCR._t.read = limit; // pierwszy prawdziwy odczyt z rozgrzewką trwa na wolnej maszynie ponad 2 s
      const d2 = ctx.getImageData(0, 0, bmp.width, bmp.height);
      const good = await MATM0_OCR.read({ data: d2.data, width: d2.width, height: d2.height }).then((r) => r.expr, (e) => e.message);
      return { bad, good, workers: MATM0_OCR._workers() };
    });
    const res = run();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    const r = await res;
    expect(r.bad).toBe('DataCloneError');
    expect(r.good).toBe(FIXTURES[0][1]);
    expect(r.workers).toBe(1);
  });

  test('odmowa zgody: read odrzuca się z „declined”', async ({ page }) => {
    await open(page);
    const result = page.evaluate(() => MATM0_OCR.read({ data: new Uint8ClampedArray(16), width: 2, height: 2 }).then(() => 'ok', (e) => e.message));
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Nie teraz' }).click();
    expect(await result).toBe('declined');
  });

  test('ubity worker (także przy 1. odczycie): MATM0_OCR.read raz restartuje workera i kończy odczyt bez błędu', async ({ page }) => {
    await page.addInitScript(() => {
      window.__workerStarts = 0;
      let models;
      Object.defineProperty(window, 'MATM0_MODELS', {
        configurable: true,
        get: () => models,
        set: (x) => { if (x) x.ensure = async () => [new ArrayBuffer(4)]; models = x; },
      });
      window.Worker = class FakeWorker {
        constructor() { this.id = ++window.__workerStarts; this.reads = 0; }
        postMessage(msg) {
          if (msg.type === 'init') {
            setTimeout(() => this.onmessage && this.onmessage({ data: { type: 'ready' } }), 5);
          } else if (msg.type === 'read') {
            this.reads++;
            // Worker #1 umiera od razu przy 1. odczycie, worker #2 działa przy 1. i umiera przy 2. — oba razy restart ma zadziałać
            if ((this.id === 1 && this.reads === 1) || (this.id === 2 && this.reads === 2)) {
              setTimeout(() => this.onerror && this.onerror({ message: 'killed' }), 5);
            } else {
              setTimeout(() => this.onmessage && this.onmessage({ data: { id: msg.id, result: { latex: '2+2', expr: '2+2', ms: 1, w: msg.img.width } } }), 5);
            }
          }
        }
        terminate() {}
      };
    });
    await open(page);
    const res = await page.evaluate(async () => {
      const mk = () => ({ data: new Uint8ClampedArray(16).fill(123), width: 2, height: 2 });
      const r1 = await MATM0_OCR.read(mk());
      const r2 = await MATM0_OCR.read(mk());
      return { r1, r2, starts: window.__workerStarts, workers: MATM0_OCR._workers() };
    });
    expect(res.r1.expr).toBe('2+2');
    expect(res.r2.expr).toBe('2+2');
    expect(res.r2.w).toBe(2);
    expect(res.starts).toBe(3);
    expect(res.workers).toBe(1);
  });
});

// ============================================================
//  Ramka na zdjęciu: ikona w polu, okno, odczyt do #calcExpr
// ============================================================
const FRAC = `test/fixtures/formulas/frac.png`;
const fixtureBuf = (name) => require('fs').readFileSync(require('path').join(__dirname, '../fixtures/formulas', name + '.png'));

async function openScanner(page, url = 'index.html') {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_OCR && !!window.loadScanner);
  const icon = page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' });
  await icon.click();
  return { icon, dlg: page.locator('dialog.scanner-dialog') };
}
async function pickFile(page, buffer) {
  await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer });
  await expect(page.locator('.scanner-frame')).toBeVisible();
}

test.describe('ramka na zdjęciu', () => {
  test.use({ serviceWorkers: 'block' });

  test('ikona w polu ma cel co najmniej 44x44, Escape zamyka okno i oddaje fokus ikonie', async ({ page }) => {
    const { icon, dlg } = await openScanner(page);
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Stuknij we wzór albo ustaw ramkę');
    const box = await icon.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect(icon).toBeFocused();
  });

  test('przeciągnięcie uchwytu zmienia rozmiar ramki, przeciągnięcie ramki ją przesuwa, ramka zostaje na obrazie', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await pickFile(page, fixtureBuf('frac'));
    const frame = page.locator('.scanner-frame');
    const before = await frame.boundingBox();
    const h = await page.locator('.scanner-handle[data-corner="se"]').boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2 - 40, h.y + h.height / 2 - 6, { steps: 4 });
    await page.mouse.up();
    const after = await frame.boundingBox();
    expect(after.width).toBeLessThan(before.width - 30);
    expect(after.height).toBeLessThan(before.height);
    expect(after.x).toBeCloseTo(before.x, 0);
    // przesunięcie całej ramki
    const c = { x: after.x + after.width / 2, y: after.y + after.height / 2 };
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + 15, c.y + 5, { steps: 3 });
    await page.mouse.up();
    const moved = await frame.boundingBox();
    expect(moved.x).toBeGreaterThan(after.x + 10);
    // strzałka przesuwa ramkę o 8 px
    await frame.focus();
    await page.keyboard.press('ArrowLeft');
    const kb = await frame.boundingBox();
    expect(Math.round(moved.x - kb.x)).toBe(8);
    // poza obrazem: ciągnięcie w skrajny róg nie wypycha ramki
    await page.mouse.move(moved.x + 5, moved.y + 5);
    await page.mouse.down();
    await page.mouse.move(2000, 2000, { steps: 3 });
    await page.mouse.up();
    const img = await page.locator('.scanner-stage canvas[role=img]').boundingBox();
    const out = await frame.boundingBox();
    expect(out.x + out.width).toBeLessThanOrEqual(img.x + img.width + 1);
    expect(out.y + out.height).toBeLessThanOrEqual(img.y + img.height + 1);
  });

  test('obraz-śmieć: komunikat, pole bez zmian, okno zostaje; „Odczytaj” nie jest wyłączone w trakcie', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
    test.setTimeout(180_000);
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    await page.locator('#calcExpr').fill('2+2');
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    const noise = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 240; c.height = 120;
      const x = c.getContext('2d'); const d = x.createImageData(240, 120);
      let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; // stały szum: test powtarzalny
      for (let i = 0; i < d.data.length; i += 4) { const v = rnd() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0);
      const b = await new Promise((r) => c.toBlob(r, 'image/png'));
      return Array.from(new Uint8Array(await b.arrayBuffer()));
    });
    await pickFile(page, Buffer.from(noise));
    const read = page.getByRole('button', { name: 'Odczytaj', exact: true });
    await read.click();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    // drugi model (zdjęcie z galerii): „Nie” czyta jak dawniej i wyłącza „Dokładniejszy odczyt” w ⚙️
    await page.locator('dialog.model-dialog', { hasText: 'Dokładniejszy odczyt zdjęć' }).getByRole('button', { name: 'Nie', exact: true }).click();
    await expect(read).toHaveAttribute('aria-busy', 'true');
    await expect(read).toBeEnabled();
    await expect(page.locator('.scanner-error')).toContainText('Nie odczytałem wzoru. Ustaw ramkę ciaśniej wokół jednego wzoru.', { timeout: 90_000 });
    await expect(page.locator('dialog.scanner-dialog')).toBeVisible();
    await expect(page.locator('#calcExpr')).toHaveValue('2+2');
    expect(await page.evaluate(() => window.matm0ScannerSecond())).toBe(false);
  });

  test('odczyt frac.png: wartość trafia do pola i wynik się liczy', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
    test.setTimeout(180_000);
    const { dlg } = await openScanner(page);
    await pickFile(page, fixtureBuf('frac'));
    // domyślna ramka: krótki obraz z jednym wzorem dostaje go w całości
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    // drugi model głosuje: oba odczytały to samo, więc wynik idzie prosto do pola (bez „sprawdź”)
    await page.locator('dialog.model-dialog', { hasText: 'Dokładniejszy odczyt zdjęć' }).getByRole('button', { name: 'Pobierz' }).click({ timeout: 60_000 });
    await expect(dlg).toBeHidden({ timeout: 90_000 });
    await expect(page.locator('#calcExpr')).toHaveValue(FIXTURES[0][1]);
    await expect(page.locator('#calcResult')).not.toHaveText('0');
    await expect(page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' })).toBeFocused();
  });

  test('odmowa zgody zamyka okno po cichu, pole bez zmian', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    await page.evaluate(() => MATM0_MODELS.remove('formulanet-s'));
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Nie teraz' }).click();
    await expect(page.locator('dialog.scanner-dialog')).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue('');
  });

  test('„Zgłoś” także po odczycie zdjęcia z galerii i po powrocie do zdjęcia (bez ?debug=1)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await openScanner(page);
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '\\frac{1}{2', error: 'nawias', ms: 7 }); });
    const btn = page.locator('.scanner-report');
    await pickFile(page, fixtureBuf('frac'));
    await expect(btn).toBeHidden(); // nic jeszcze nie czytano
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toBeVisible();
    await expect(btn).toHaveText('Zgłoś');
    await btn.click();
    await expect(btn).toHaveText('Udostępnij');
    const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
    const png = require('fs').readFileSync(await dl.path());
    let meta = null;
    for (let o = 8; o < png.length;) {
      const len = png.readUInt32BE(o), type = png.subarray(o + 4, o + 8).toString('latin1');
      if (type === 'tEXt') { const t = png.subarray(o + 8, o + 8 + len).toString('latin1'); if (t.startsWith('matm0\0')) meta = JSON.parse(t.slice(6)); }
      if (type === 'IEND') break;
      o += 12 + len;
    }
    expect(meta).not.toBeNull();
    expect(meta.source).toBe('Zdjęcie z galerii');
    expect(meta.read).toMatchObject({ latex: '\\frac{1}{2', error: 'nawias' });
    expect(meta.box && meta.box.w).toBeGreaterThan(0);
    // zamknięcie i ponowne otwarcie: skaner wraca do zdjęcia razem z danymi do zgłoszenia
    await page.getByRole('button', { name: 'Zamknij' }).click();
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    await expect(page.locator('.scanner-stage canvas[role=img]')).toBeVisible();
    await expect(btn).toHaveText('Zgłoś');
  });

  for (const debug of [true, false]) test(`diagnostyka odczytu ${debug ? 'z ?debug=1: LaTeX, tłumacz, czas, zapis wycinka' : 'bez flagi: brak panelu'}`, async ({ page }) => {
    await openScanner(page, debug ? 'index.html?debug=1' : 'index.html');
    await page.evaluate(() => {
      window.MATM0_OCR.read = async (img, opt) => ({ latex: '\\frac{1}{2', error: 'nawias', ms: 42,
        ...(opt && opt.debug ? { img: { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height } } : {}) });
    });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toBeVisible();
    if (!debug) { await expect(page.locator('.scanner-debug')).toHaveCount(0); return; }
    const panel = page.locator('.scanner-debug');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('LaTeX: \\frac{1}{2');
    await expect(panel).toContainText('Tłumacz: błąd — nawias');
    await expect(panel).toContainText('Czas: 42 ms');
    const [dl] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Zapisz wycinek' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^wycinek-\d+\.png$/);
    // błąd odczytu (np. limit czasu) też trafia do panelu, zamiast starego odczytu
    await page.evaluate(() => { window.MATM0_OCR.read = async () => { throw new Error('timeout'); }; });
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(panel).toContainText('Odczyt nieudany: timeout');
    await expect(panel).not.toContainText('LaTeX:');
    await expect(panel.getByRole('button', { name: 'Zapisz wycinek' })).toBeHidden();
  });

  test('niepewny znak: komunikat bez zmiany pola, „Wstaw i popraw” wstawia i zaznacza „?”', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await page.evaluate(() => { document.getElementById('calcExpr').value = '2+2'; });
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '5n \\| 8', expr: 'lim n→∞ ((5n+7)/(5n ? 8))^n', uncertain: true, ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toContainText('Odczytałem z niepewnym miejscem (?)');
    await expect(page.locator('.scanner-error-expr')).toHaveText('lim n→∞ ((5n+7)/(5n ? 8))^n');
    await expect(page.locator('#calcExpr')).toHaveValue('2+2'); // nic do pola bez stuknięcia
    await page.getByRole('button', { name: 'Wstaw i popraw' }).click();
    await expect(dlg).toBeHidden();
    const field = page.locator('#calcExpr');
    await expect(field).toHaveValue('lim n→∞ ((5n+7)/(5n ? 8))^n');
    await expect(field).toBeFocused();
    expect(await field.evaluate((f) => f.value.slice(f.selectionStart, f.selectionEnd))).toBe('?');
  });

  test('okno „sprawdź” pokazuje odczyt rysunkiem wzoru, „?” jako okienko □, zapis dla czytnika ekranu', async ({ page }) => {
    await openScanner(page);
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '\\frac{2x+1}{x-3}', expr: '(2x+1)/(x-3)', uncertain: true, check: 'suspect', ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    const ink = page.locator('.scanner-error-expr');
    await expect(ink.locator('.ML__latex')).toBeVisible(); // rysunek, nie tekst „(2x+1)/(x-3)”
    await expect(ink).not.toHaveClass(/is-text/);
    await expect(page.locator('.scanner-error .sr-only')).toHaveText('(2x+1)/(x-3)');
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: 'x^{?}+1', expr: 'x^?+1', uncertain: true, ms: 1 }); });
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(ink.locator('.calc-slot')).toBeVisible(); // niepewne miejsce jako okienko
    await page.getByRole('button', { name: 'Wstaw i popraw' }).click();
    await expect(page.locator('#calcExpr')).toHaveValue('x^?+1'); // do pola idzie zapis z „?”, nie □
  });

  test('ucięty koniec (zgłoszenie 2026-11-29): komunikat „mógł się uciąć”, wstawia po stuknięciu z kursorem na końcu', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await page.evaluate(() => { document.getElementById('calcExpr').value = '2+2'; });
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '\\left( x \\right', expr: 'lim n→∞ (sqrt(3n+11)-sqrt(3n+2))', uncertain: true, cut: true, ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toContainText('koniec wzoru mógł się uciąć');
    await expect(page.locator('#calcExpr')).toHaveValue('2+2');
    await page.getByRole('button', { name: 'Wstaw i sprawdź' }).click();
    await expect(dlg).toBeHidden();
    const field = page.locator('#calcExpr');
    await expect(field).toHaveValue('lim n→∞ (sqrt(3n+11)-sqrt(3n+2))');
    expect(await field.evaluate((f) => f.selectionStart === f.value.length)).toBe(true);
  });

  test('słaby obraz (check weak): „Obraz słaby — sprawdź odczyt”, nic bez stuknięcia', async ({ page }) => {
    await openScanner(page);
    await page.evaluate(() => { document.getElementById('calcExpr').value = '2+2'; });
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: 'x', expr: 'lim x→3 (x-3)/(∜(x+1)-2)', uncertain: true, check: 'weak', ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toContainText('Obraz słaby — sprawdź odczyt:');
    await expect(page.locator('#calcExpr')).toHaveValue('2+2');
    await expect(page.getByRole('button', { name: 'Wstaw i sprawdź' })).toBeVisible();
  });

  test('krawędź karty przy wzorze: odczyt dostaje znacznik edge, a pewny wynik wymaga sprawdzenia', async ({ page }) => {
    await openScanner(page);
    await page.evaluate(() => window.loadScanner());
    const got = await page.evaluate(() => [60, 235].map((side) => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 500;
      const x = c.getContext('2d'); x.fillStyle = '#ebebeb'; x.fillRect(0, 0, 900, 500);
      x.fillStyle = `rgb(${side},${side},${side})`; x.fillRect(0, 0, 262, 500);
      x.fillStyle = '#191919'; x.font = '60px Arial'; x.fillText('25+37', 300, 270);
      const r = window.MATM0_SCANNER.readCrop(c, { x: 250, y: 205, w: 230, h: 90 });
      return [!!r.edge, r.width, r.height];
    }));
    expect(got[1]).toEqual([false, 230, 90]); // bez krawędzi wycinek jak dotąd
    expect(got[0][0]).toBe(true);
    expect(got[0][1]).toBeGreaterThan(195); // krawędź (12 px od lewej) odcięta, cyfry zostają
    expect(got[0][1]).toBeLessThan(218);
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '125+37', expr: '125+37', uncertain: true, check: 'edge', ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toContainText('Przy wzorze jest krawędź — sprawdź pierwszy i ostatni znak:');
    await expect(page.getByRole('button', { name: 'Wstaw i sprawdź' })).toBeVisible();
  });

  test('bramka składni: śmieć OCR nie zamyka okna po cichu, a poprawny (nawet nierozwiązywany) wzór wchodzi', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await page.evaluate(() => { document.getElementById('calcExpr').value = '2+2'; });
    // zepsuta składnia udająca „pewny” odczyt → zatrzymana w oknie skanera z „Wstaw i sprawdź”
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '4.x^2-5x+6=0', expr: '4.x^2-5x+6=0', ms: 1 }); });
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toContainText('zapis wygląda nietypowo');
    await expect(page.locator('#calcExpr')).toHaveValue('2+2');
    await expect(dlg).toBeVisible();
    // poprawna składnia (choć kalkulator jeszcze nie rozwiązuje równania wymiernego 1/x+1/2=1) → wchodzi normalnie
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '\\frac{1}{x}+\\frac{1}{2}=1', expr: '1/x+1/2=1', ms: 1 }); });
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue('1/x+1/2=1');
  });

  test('readCrop: jasny napis na ciemnym ekranie trafia do modelu odwrócony, ciemny na jasnym bez zmian', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    const r = await page.evaluate(async () => {
      await loadScanner();
      const run = (bg, ink) => {
        const c = document.createElement('canvas'); c.width = 900; c.height = 500;
        const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 900, 500); x.fillStyle = ink;
        for (let i = 0; i < 6; i++) { x.fillRect(250 + i * 60, 200, 10, 70); for (const y of [200, 230, 260]) x.fillRect(250 + i * 60, y, 44, 10); }
        const d = MATM0_SCANNER.readCrop(c, { x: 250, y: 200, w: 348, h: 70 });
        return [d.width, d.height, d.data[0], d.data[(35 * 348 + 55) * 4], d.data[3]]; // litera, tło, alfa
      };
      return { dark: run('#141414', '#f0f0f0'), light: run('#f0f0f0', '#141414') };
    });
    expect(r).toEqual({ dark: [348, 70, 15, 235, 255], light: [348, 70, 20, 240, 255] });
  });

  test('cropToImage: przycina w pikselach źródła i zmniejsza dłuższy bok do 2000', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    const r = await page.evaluate(async () => {
      await loadScanner();
      const c = document.createElement('canvas'); c.width = 4000; c.height = 1000;
      const x = c.getContext('2d'); x.fillStyle = '#00f'; x.fillRect(0, 0, 4000, 1000); x.fillStyle = '#f00'; x.fillRect(0, 0, 1000, 1000);
      const a = MATM0_SCANNER.cropToImage(c, { x: 0, y: 0, w: 1000, h: 500 });
      const b = MATM0_SCANNER.cropToImage(c, { x: 1000, y: 0, w: 4000, h: 1000 });
      return [a.width, a.height, a.data[0], a.data[2], b.width, b.height, b.data[0] < 30, b.data[2] > 225];
    });
    expect(r).toEqual([1000, 500, 255, 0, 2000, 667, true, true]);
  });

  test('„Zmień zdjęcie” w trakcie odczytu: przycisk wraca do normy, nowy odczyt działa', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await page.evaluate(() => { window.MATM0_OCR.read = () => new Promise(() => {}); }); // odczyt nigdy się nie kończy
    await pickFile(page, fixtureBuf('frac'));
    const read = page.getByRole('button', { name: 'Odczytaj', exact: true });
    await read.click();
    await expect(read).toHaveAttribute('aria-busy', 'true');
    await page.getByRole('button', { name: 'Zmień zdjęcie' }).click({ trial: true });
    await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: fixtureBuf('power') });
    await expect(read).not.toHaveAttribute('aria-busy', 'true');
    await expect(read).toBeEnabled();
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '', expr: '1+1', ms: 1 }); });
    await read.click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue('1+1');
  });
});

// ============================================================
//  Strona PDF jako obraz: miniatury -> strona -> ta sama ramka co przy zdjęciu
// ============================================================
const PDF = require('fs').readFileSync(require('path').join(__dirname, '../fixtures/formulas/two-pages.pdf'));
const FRAME_ON_PDF_FORMULA = [0.12, 0.43, 0.76, 0.14]; // formuła na środku A4; cała strona nie mieści się w regule „krótki obraz”
async function pickPdf(page, buffer = PDF, name = 'zadania.pdf') {
  await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name, mimeType: 'application/pdf', buffer });
}

test.describe('strona PDF', () => {
  test.use({ serviceWorkers: 'block' });

  test('pdf.js ładuje się dopiero przy PDF-ie; miniatury, „Strona 2”, „Inna strona”, uszkodzony plik', async ({ page }) => {
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    const { dlg } = await openScanner(page);
    expect(reqs.filter((u) => /\/vendor\/pdfjs\//.test(u))).toEqual([]);
    expect(await dlg.locator('input[type=file]').getAttribute('accept')).toBe('image/*,application/pdf');

    // uszkodzony PDF: komunikat, żadnej ramki
    await pickPdf(page, Buffer.from('to nie jest pdf'));
    await expect(page.locator('.scanner-error')).toHaveText('Nie mogę otworzyć tego PDF-u.');
    await expect(page.locator('.scanner-frame')).toBeHidden();

    await pickPdf(page);
    await expect(dlg.getByRole('heading', { name: 'Wybierz stronę' })).toBeVisible();
    const thumbs = dlg.locator('.scanner-page');
    await expect(thumbs).toHaveCount(2);
    await expect(thumbs.nth(1)).toHaveText('Strona 2');
    for (const t of await thumbs.all()) expect((await t.boundingBox()).height).toBeGreaterThanOrEqual(44);
    // miniatura faktycznie narysowana (nie biała): jest w niej czarny piksel
    await expect.poll(() => thumbs.nth(0).locator('canvas').evaluate((c) => c.width > 0 && Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data).some((v, i) => i % 4 === 0 && v < 100))).toBe(true);

    await dlg.getByRole('button', { name: 'Strona 2' }).click();
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'Stuknij we wzór albo ustaw ramkę' })).toBeVisible();
    await expect(dlg.locator('.scanner-page')).toHaveCount(0);
    const size = await page.evaluate(() => { const c = document.querySelector('.scanner-stage > canvas'); return [c.width, c.height]; });
    expect(Math.max(...size)).toBeLessThanOrEqual(3000);
    expect(Math.max(...size)).toBeGreaterThan(1600); // A4 = 842 pt, przy 2x ok. 1684 px
    expect(reqs.some((u) => /\/vendor\/pdfjs\/pdf\.min\.mjs/.test(u))).toBe(true);

    await dlg.getByRole('button', { name: 'Inna strona' }).click();
    await expect(dlg.locator('.scanner-page')).toHaveCount(2);
    await expect(page.locator('.scanner-frame')).toBeHidden();
    await expect(dlg.getByRole('button', { name: 'Odczytaj', exact: true })).toBeHidden();
  });

  // iPad 7. gen. (iPadOS 18, nowszego nie dostanie): pdf.js 6 woła funkcje, których Safari 18 nie ma.
  // Usuwamy je na stronie i w workerze (raz na świat — plik łatek ładuje się przed workerem i ma je przywrócić).
  test('stary Safari (iPadOS 18): PDF otwiera się dzięki łatkom', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'wystarczy raz');
    const kill = `if (!self.__oldSafari) { self.__oldSafari = 1;
for (const C of [Map, WeakMap]) { delete C.prototype.getOrInsertComputed; delete C.prototype.getOrInsert; }
delete Math.sumPrecise;
if (typeof ReadableStream !== "undefined") { delete ReadableStream.prototype.values; delete ReadableStream.prototype[Symbol.asyncIterator]; } }
`;
    await page.addInitScript(kill);
    await page.context().route(/\/(js\/pdfjs-polyfills\.js|vendor\/pdfjs\/pdf\.worker\.min\.mjs)/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: kill + (await res.text()) });
    });
    const { dlg } = await openScanner(page);
    await pickPdf(page);
    const thumbs = dlg.locator('.scanner-page');
    await expect(thumbs).toHaveCount(2);
    await expect.poll(() => thumbs.nth(0).locator('canvas').evaluate((c) => c.width > 0 && Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data).some((v, i) => i % 4 === 0 && v < 100))).toBe(true);
    await dlg.getByRole('button', { name: 'Strona 2' }).click();
    await expect(page.locator('.scanner-frame')).toBeVisible();
  });

  test('odczyt wzoru ze strony 2 PDF-u: wartość trafia do pola', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
    test.setTimeout(180_000);
    const { dlg } = await openScanner(page);
    await pickPdf(page);
    await dlg.getByRole('button', { name: 'Strona 2' }).click();
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await page.evaluate((f) => MATM0_SCANNER._setFrame(...f), FRAME_ON_PDF_FORMULA);
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await expect(dlg).toBeHidden({ timeout: 90_000 });
    await expect(page.locator('#calcExpr')).toHaveValue(FIXTURES[0][1]);
  });

  test('podwójne kliknięcie miniatury: jedna strona na scenie, odczyt działa', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await page.evaluate(() => { window.MATM0_OCR.read = async () => ({ latex: '', expr: '3+3', ms: 1 }); });
    await pickPdf(page);
    await dlg.getByRole('button', { name: 'Strona 2' }).evaluate((b) => { b.click(); b.click(); }); // dwa tapy w jednym takcie
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(dlg.locator('.scanner-page')).toHaveCount(0);
    await expect(page.locator('.scanner-stage > canvas:not([hidden])')).toHaveCount(1);
    await dlg.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue('3+3');
  });

  test('PDF z jedną stroną: bez listy, bez „Inna strona”, od razu ramka', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await pickPdf(page, require('fs').readFileSync(require('path').join(__dirname, '../fixtures/formulas/one-page.pdf')), 'jedna.pdf');
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(dlg.locator('.scanner-page')).toHaveCount(0);
    await expect(dlg.getByRole('button', { name: 'Inna strona' })).toBeHidden();
    await expect(dlg.getByRole('heading', { name: 'Stuknij we wzór albo ustaw ramkę' })).toBeVisible();
    await expect(page.locator('.scanner-stage > canvas:not([hidden])')).toHaveCount(1);
  });
});

test.describe('ustawienia: usuwanie modelu', () => {
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz'));

  test('wiersz ukryty bez modelu, po pobraniu pokazuje rozmiar, Usuń + potwierdzenie kasuje', async ({ page }) => {
    await open(page);
    const row = page.locator('#settingsModelRow');
    await page.evaluate(() => document.getElementById('settingsBtn').click());
    await expect(page.locator('#settingsModal')).toBeVisible();
    await expect(row).toBeHidden();
    await page.evaluate(() => document.getElementById('settingsClose').click());
    const result = page.evaluate(ENSURE(NAME));
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await expect(page.locator('dialog.model-dialog')).toHaveCount(0, { timeout: 60_000 });
    expect((await result).ok).toBe(6);
    await page.evaluate(() => document.getElementById('settingsBtn').click());
    await expect(row).toBeVisible();
    await expect(row).toContainText('52,9 MB');
    await row.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('settings-light.png') });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: test.info().outputPath('settings-dark.png') });
    await page.locator('#settingsModelRemove').click();
    await page.locator('#settingsModelConfirmYes').click();
    await expect(row).toBeHidden();
    expect((await page.evaluate(() => MATM0_MODELS.status('formulanet-s'))).ready).toBe(false);
  });
});

// ============================================================
//  Ścieżka produkcyjna: SW aktywny i kontroluje stronę (bez blokady), offline, czyszczenie cache
// ============================================================
test.describe('produkcja: service worker aktywny', () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz'));

  test('pobranie → odczyt; offline po przeładowaniu skaner z ikony czyta; „Wyczyść cache” zostawia model', async ({ page, context }) => {
    test.setTimeout(300_000);
    // apka na localhost wyrejestrowuje SW; ten znacznik każe jej zachować się jak w produkcji (sama rejestruje sw.js)
    await page.addInitScript(() => localStorage.setItem('matm0_sw_local', '1'));
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
    // druga wizyta online: skrypty strony (?v=…) przechodzą przez SW i trafiają do cache apki
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    // 1. zgoda → pobranie → odczyt w workerze, wszystko przez SW
    const first = page.evaluate(async () => {
      const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
      const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
      return MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }).then((r) => ({ expr: r.expr }), (e) => ({ err: e.message }));
    });
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    expect(await first).toEqual({ expr: FIXTURES[0][1] });
    // drugi model (głosuje przy zdjęciach) też ma działać offline
    const second = page.evaluate(() => MATM0_MODELS.ensure('texo-int8').then(() => 'ok', (e) => e.message));
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    expect(await second).toBe('ok');

    // 2. offline + przeładowanie: ikona aparatu ładuje skaner z cache, odczyt działa bez okna zgody
    const readViaIcon = async () => {
      await page.waitForFunction(() => !!window.MATM0_OCR && !!window.loadScanner, null, { timeout: 30_000 });
      await page.locator('#calcExpr').fill('');
      await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
      const dlg = page.locator('dialog.scanner-dialog');
      await expect(dlg).toBeVisible();
      await pickFile(page, fixtureBuf('frac'));
      await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
      await expect(dlg).toBeHidden({ timeout: 90_000 });
      await expect(page.locator('#calcExpr')).toHaveValue(FIXTURES[0][1]);
      await expect(page.locator('dialog.model-dialog')).toHaveCount(0);
    };
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await readViaIcon();

    // 3. „Wyczyść cache i przeładuj” (ta sama ścieżka co aktualizacja: purge-caches w SW + purgeAppCaches)
    await context.setOffline(false);
    const nav = page.waitForURL(/refresh=/, { timeout: 30_000 });
    await page.evaluate(() => document.getElementById('cacheRefreshBtn').click());
    await nav;
    await page.waitForFunction(() => !!window.MATM0_MODELS);
    expect(await page.evaluate(() => caches.keys())).toContain('matm0-models-v1');
    expect((await page.evaluate(() => MATM0_MODELS.status('formulanet-s'))).ready).toBe(true);
    expect((await page.evaluate(() => MATM0_MODELS.status('texo-int8'))).ready).toBe(true);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
    await context.setOffline(true);
    await readViaIcon();
  });
});

// ============================================================
//  Odporność: start workera z limitem, komunikaty błędów, ładowanie skanera, bezczynny worker
// ============================================================
const readFrac = (page) => page.evaluate(async () => {
  const bmp = await createImageBitmap(await (await fetch('test/fixtures/formulas/frac.png')).blob());
  const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  const d = ctx.getImageData(0, 0, bmp.width, bmp.height);
  return MATM0_OCR.read({ data: d.data, width: d.width, height: d.height }).then((r) => ({ expr: r.expr }), (e) => ({ err: e.message }));
});

test.describe('odporność skanera', () => {
  test.use({ serviceWorkers: 'block' });
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz'));

  test('zawieszony start workera: po limicie „timeout”, worker zamknięty, następny odczyt działa', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page);
    const engine = '**/js/formula-ocr-worker.js';
    await page.route(engine, (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      headers: { 'Cross-Origin-Embedder-Policy': 'require-corp' }, body: 'self.onmessage = () => {};' }));
    await page.evaluate(() => { MATM0_OCR._t.init = 1500; });
    const first = readFrac(page);
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    expect(await first).toEqual({ err: 'timeout' });
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(0);
    await page.unroute(engine);
    await page.evaluate(() => { MATM0_OCR._t.init = 60000; });
    expect(await readFrac(page)).toEqual({ expr: FIXTURES[0][1] });
  });

  test('model nie rusza (manifest 500): „Nie udało się uruchomić odczytu…”, nie komunikat o ramce', async ({ page }) => {
    await page.route('**/models/formulanet-s/manifest.json', (r) => r.fulfill({ status: 500, body: 'x' }));
    const { dlg } = await openScanner(page);
    await pickFile(page, fixtureBuf('frac'));
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('.scanner-error')).toHaveText('Nie udało się uruchomić odczytu. Sprawdź połączenie i spróbuj ponownie.');
    const detail = page.locator('.scanner-error-detail');
    await expect(detail).toBeVisible();
    await detail.locator('summary').click();
    await expect(detail.locator('.scanner-error-code')).toContainText('manifest: HTTP 500');
    await expect(dlg).toBeVisible();
  });

  test('skaner nie wczytał się: toast; potem ładuje się bez ?v (adres z precache SW)', async ({ page }) => {
    const reqs = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    await page.route('**/js/scanner.js*', (r) => r.abort());
    const icon = page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' });
    await icon.click();
    await expect(page.locator('#toast')).toContainText('Nie udało się wczytać skanera. Sprawdź połączenie.');
    await expect(page.locator('dialog.scanner-dialog')).toHaveCount(0);
    await page.unroute('**/js/scanner.js*');
    await icon.click();
    await expect(page.locator('dialog.scanner-dialog')).toBeVisible();
    const loaded = reqs.filter((u) => /\/js\/(scanner|formula-image)\.js/.test(u));
    expect(loaded.length).toBeGreaterThan(0);
    for (const u of loaded) expect(new URL(u).search).toBe('');
  });

  test('błąd wczytania formula-image.wasm: toast; ponowne kliknięcie wczytuje WASM i otwiera skaner', async ({ page }) => {
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    await page.route('**/js/wasm/formula-image.wasm*', (r) => r.abort());
    const icon = page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' });
    await icon.click();
    await expect(page.locator('#toast')).toContainText('Nie udało się wczytać skanera. Sprawdź połączenie.');
    await expect(page.locator('dialog.scanner-dialog')).toHaveCount(0);
    expect(await page.evaluate(() => !!window.MATM0_FIMG && !window.MATM0_FIMG.isWasmReady())).toBe(true);
    await page.unroute('**/js/wasm/formula-image.wasm*');
    await icon.click();
    await expect(page.locator('dialog.scanner-dialog')).toBeVisible();
    expect(await page.evaluate(() => window.MATM0_FIMG.isWasmReady())).toBe(true);
  });

  test('worker znika po zamknięciu skanera; ponowne otwarcie w czasie go trzyma; odczyt po zamknięciu startuje od nowa', async ({ page }) => {
    test.setTimeout(180_000);
    const { icon, dlg } = await openScanner(page);
    await page.evaluate(() => { MATM0_OCR._t.idle = 1000; });
    const readOnce = async () => {
      await pickFile(page, fixtureBuf('frac'));
      await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
      await expect(dlg).toBeHidden({ timeout: 90_000 });
      await expect(page.locator('#calcExpr')).toHaveValue(FIXTURES[0][1]);
    };
    const first = readOnce();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await page.locator('dialog.model-dialog', { hasText: 'Dokładniejszy odczyt zdjęć' }).getByRole('button', { name: 'Pobierz' }).click({ timeout: 60_000 });
    await first;
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(1);
    await page.waitForFunction(() => MATM0_OCR._workers() === 0, null, { timeout: 10_000 });
    await icon.click();
    await readOnce();
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(1);
    await icon.click(); // otwarte znowu przed upływem limitu: worker zostaje
    // pauza celowa: worker ma zostać po ponownym otwarciu przed upływem limitu — upływ czasu jest przedmiotem
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => MATM0_OCR._workers())).toBe(1);
  });

  test('przerwane pobieranie: wiersz w Ustawieniach pokazuje zajęte MB i pozwala je usunąć', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page);
    await page.route('**/model.onnx.part3.gz', (r) => r.fulfill({ status: 500, body: 'x' }));
    const result = page.evaluate(ENSURE(NAME));
    const dlg = page.locator('dialog.model-dialog');
    await dlg.getByRole('button', { name: 'Pobierz' }).click();
    await expect(dlg).toContainText('Nie udało się pobrać');
    await dlg.getByRole('button', { name: 'Zamknij' }).click();
    expect((await result).err).toBeTruthy();
    const st = await page.evaluate(() => MATM0_MODELS.status('formulanet-s'));
    expect(st.ready).toBe(false);
    expect(st.haveBytes).toBeGreaterThan(0);
    const row = page.locator('#settingsModelRow');
    await page.evaluate(() => document.getElementById('settingsBtn').click());
    await expect(row).toBeVisible();
    await expect(row).toContainText((st.haveBytes / 1e6).toFixed(1).replace('.', ',') + ' MB');
    await page.locator('#settingsModelRemove').click();
    await page.locator('#settingsModelConfirmYes').click();
    await expect(row).toBeHidden();
    expect(await page.evaluate(async () => (await (await caches.open('matm0-models-v1')).keys()).length)).toBe(0);
  });
});

// Lupa nad palcem (spec skanera 5.11b): dotyk na rogu albo w środku ramki pokazuje obraz spod palca nad palcem.
test.describe('lupa przy ramce', () => {
  test.use({ serviceWorkers: 'block', hasTouch: true });
  test.beforeEach(({}, testInfo) => test.skip(!/^(desktop|mobile)$/.test(testInfo.project.name), 'desktop + telefon'));

  async function touch(page, cdp, type, x, y) {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  }

  test('róg: lupa nad palcem, z obrazem, znika po puszczeniu; środek ramki też; mysz bez lupy', async ({ page }) => {
    await openScanner(page);
    await pickFile(page, fixtureBuf('frac'));
    const loupe = page.locator('.scanner-loupe');
    const cdp = await page.context().newCDPSession(page);
    const h = await page.locator('.scanner-handle[data-corner="se"]').boundingBox();
    const hx = h.x + h.width / 2, hy = h.y + h.height / 2;
    await touch(page, cdp, 'touchStart', hx, hy);
    await touch(page, cdp, 'touchMove', hx - 20, hy - 4);
    await expect(loupe).toBeVisible();
    const b = await loupe.boundingBox();
    expect(b.y + b.height).toBeLessThan(hy - 4); // cała nad palcem
    // w lupie jest obraz (nie sama jednolita plama)
    const colors = await loupe.evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, set = new Set();
      for (let i = 0; i < d.length; i += 16) set.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4);
      return set.size;
    });
    expect(colors).toBeGreaterThan(3);
    await touch(page, cdp, 'touchEnd');
    await expect(loupe).toBeHidden();

    const f = await page.locator('.scanner-frame').boundingBox();
    await touch(page, cdp, 'touchStart', f.x + f.width / 2, f.y + f.height / 2);
    await touch(page, cdp, 'touchMove', f.x + f.width / 2 + 6, f.y + f.height / 2 + 3);
    await expect(loupe).toBeVisible();
    await touch(page, cdp, 'touchEnd');
    await expect(loupe).toBeHidden();

    await page.mouse.move(hx - 20, hy - 4);
    await page.mouse.down();
    await page.mouse.move(hx - 30, hy - 8, { steps: 2 });
    await expect(loupe).toBeHidden();
    await page.mouse.up();
  });
});

// ============================================================
//  Powiększanie i przesuwanie (spec 2026-11-30-skaner-stuknij-i-zoom)
// ============================================================
// palce jako zdarzenia wskaźnika wysłane w element pod punktem (jak przeglądarka przy dotyku)
async function touch(page, type, id, x, y) {
  await page.evaluate(({ type, id, x, y }) => {
    const target = document.elementFromPoint(x, y) || document.body;
    target.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 1, button: 0 }));
  }, { type, id, x, y });
}
async function pinch(page, cx, cy, from, to, steps = 6) {
  await touch(page, 'pointerdown', 1, cx - from, cy); await touch(page, 'pointerdown', 2, cx + from, cy);
  for (let i = 1; i <= steps; i++) { const d = from + (to - from) * i / steps; await touch(page, 'pointermove', 1, cx - d, cy); await touch(page, 'pointermove', 2, cx + d, cy); }
  await touch(page, 'pointerup', 1, cx - to, cy); await touch(page, 'pointerup', 2, cx + to, cy);
}
const scan = (page, fn) => page.evaluate(fn);

test.describe('powiększanie', () => {
  test.use({ serviceWorkers: 'block' });

  test('dwa palce: strona rośnie, ramka zostaje na tym samym fragmencie; przesuwanie poza ramką; bez odczytu', async ({ page }) => {
    await openScanner(page); await pickFile(page, fixtureBuf('frac'));
    await page.evaluate(() => { window.__reads = 0; const r = window.MATM0_OCR.read; window.MATM0_OCR.read = (...a) => { window.__reads++; return r(...a); }; });
    await page.evaluate(() => window.MATM0_SCANNER._setFrame(0.4, 0.4, 0.2, 0.1)); // mała ramka: po powiększeniu zostaje miejsce poza nią
    const st = await page.locator('.scanner-stage').boundingBox();
    const f0 = await scan(page, () => window.MATM0_SCANNER._frame()), b0 = await page.locator('.scanner-frame').boundingBox();
    // poza ramką: róg sceny (przyciemnienie), nie środek, gdzie stoi ramka
    await pinch(page, st.x + st.width / 2, st.y + 40, 30, 90);
    const v = await scan(page, () => window.MATM0_SCANNER._view()), f1 = await scan(page, () => window.MATM0_SCANNER._frame());
    expect(v.z).toBeGreaterThan(2.5);
    expect(f1).toEqual(f0);
    const b1 = await page.locator('.scanner-frame').boundingBox();
    expect(b1.width / b0.width).toBeGreaterThan(2.5);
    // jeden palec poza ramką: przesuwa widok, ramka (ułamki) bez zmian
    // punkt sceny poza powiększoną ramką (nad nią albo pod nią; ruch poziomy zostaje poza ramką)
    const fb = await page.locator('.scanner-frame').boundingBox();
    // punkt na scenie (nie w pasku przycisków) i nie na ramce: róg sceny, a gdy tam stoi ramka — przeciwny róg
    const free = ([px, py]) => px < fb.x - 4 || px > fb.x + fb.width + 4 || py < fb.y - 4 || py > fb.y + fb.height + 4;
    const [x, y] = [[st.x + 30, st.y + st.height - 30], [st.x + 30, st.y + 100], [st.x + st.width - 30, st.y + st.height - 30]].find(free);
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).className, { x, y })).not.toContain('scanner-frame');
    await touch(page, 'pointerdown', 3, x, y); for (let i = 1; i <= 5; i++) await touch(page, 'pointermove', 3, x + i * 20, y - i * 15); await touch(page, 'pointerup', 3, x + 100, y - 75); // po skosie: wąski obraz nie przesuwa się w poziomie
    const v2 = await scan(page, () => window.MATM0_SCANNER._view());
    expect(Math.abs(v2.px - v.px) + Math.abs(v2.py - v.py)).toBeGreaterThan(20);
    expect(await scan(page, () => window.MATM0_SCANNER._frame())).toEqual(f0);
    expect(await page.evaluate(() => window.__reads)).toBe(0);
  });

  test('dwa palce zaczęte na ramce: powiększają, ramka (ułamki) się nie rusza', async ({ page }) => {
    await openScanner(page); await pickFile(page, fixtureBuf('frac'));
    const b = await page.locator('.scanner-frame').boundingBox(), f0 = await scan(page, () => window.MATM0_SCANNER._frame());
    await pinch(page, b.x + b.width / 2, b.y + b.height / 2, 10, 50);
    expect((await scan(page, () => window.MATM0_SCANNER._view())).z).toBeGreaterThan(1.5);
    expect(await scan(page, () => window.MATM0_SCANNER._frame())).toEqual(f0);
  });

  test('kółko myszy powiększa wokół kursora', async ({ page }) => {
    await openScanner(page); await pickFile(page, fixtureBuf('frac'));
    const st = await page.locator('.scanner-stage').boundingBox();
    await page.mouse.move(st.x + 40, st.y + 40);
    await page.mouse.wheel(0, -300);
    await expect.poll(() => scan(page, () => window.MATM0_SCANNER._view().z)).toBeGreaterThan(1.1); // ząbek zależy od urządzenia
  });
});

// ============================================================
//  Stuknij we wzór (spec 2026-11-30-skaner-stuknij-i-zoom)
// ============================================================
// trzy „wzory” jak w test/formula-image.js: lim + ułamek, etykieta 30 px w lewo; zwraca PNG i prostokąt środkowego (ułamki)
async function threeFormulas(page) {
  return page.evaluate(async () => {
    const W = 400, H = 220, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#000';
    const f = (y0) => { x.fillRect(80, y0 + 14, 26, 12); x.fillRect(82, y0 + 29, 22, 7); x.fillRect(150, y0, 120, 14); x.fillRect(112, y0 + 19, 190, 2); x.fillRect(125, y0 + 26, 170, 14); x.fillRect(40, y0 + 15, 10, 10); };
    [20, 84, 148].forEach(f);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    return { png: Array.from(new Uint8Array(await b.arrayBuffer())), mid: { x: 80 / W, y: 84 / H, w: 222 / W, h: 40 / H }, W, H };
  });
}
async function mockRead(page, slowFirst = 0) {
  await page.evaluate((slow) => {
    window.__calls = 0;
    window.MATM0_OCR.read = () => new Promise((r) => { const n = ++window.__calls; setTimeout(() => r({ expr: 'x+' + n }), n === 1 ? slow : 30); });
  }, slowFirst);
}
// punkt (ułamki obrazu) → px ekranu: obraz na scenie = canvas skanera
async function at(page, fx, fy) {
  const b = await page.locator('.scanner-stage canvas:not(.scanner-loupe):not(.scanner-preview)').first().boundingBox();
  return { x: b.x + fx * b.width, y: b.y + fy * b.height };
}

test.describe('stuknij we wzór', () => {
  test.use({ serviceWorkers: 'block' });

  test('stuknięcie w środkowy wzór: ramka na nim i od razu odczyt do pola', async ({ page }) => {
    const { dlg } = await openScanner(page);
    await expect(dlg).toContainText('Stuknij we wzór albo ustaw ramkę');
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const p = await at(page, 200 / t.W, 104 / t.H);
    await touch(page, 'pointerdown', 1, p.x, p.y); await touch(page, 'pointerup', 1, p.x, p.y);
    const f = await scan(page, () => window.MATM0_SCANNER._frame());
    for (const k of ['x', 'y', 'w', 'h']) expect(Math.abs(f[k] - t.mid[k])).toBeLessThan(0.05);
    await expect(page.locator('#calcExpr')).toHaveValue('x+1');
  });

  test('mały wzór na dużym zdjęciu: po stuknięciu widok płynnie przybliża ramkę do czytelnego rozmiaru; duży wzór — bez przybliżenia', async ({ page }) => {
    await openScanner(page);
    // zdjęcie 1200x900, wzór 150x40 poza środkiem (jak jedna linijka na całej kartce)
    const png = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 900); x.fillStyle = '#000';
      x.fillRect(800, 600, 40, 12); x.fillRect(850, 590, 100, 14); x.fillRect(850, 610, 100, 2); x.fillRect(855, 618, 90, 12);
      const b = await new Promise((r) => c.toBlob(r, 'image/png'));
      return Array.from(new Uint8Array(await b.arrayBuffer()));
    });
    await pickFile(page, Buffer.from(png)); await mockRead(page, 2500); // przybliżenie widać w trakcie odczytu (udany odczyt zamyka okno)
    expect((await scan(page, () => window.MATM0_SCANNER._view())).z).toBe(1); // pierwsza ramka: wzór daleko od środka, nic się nie rusza
    const p = await at(page, 900 / 1200, 610 / 900);
    await touch(page, 'pointerdown', 1, p.x, p.y); await touch(page, 'pointerup', 1, p.x, p.y);
    await expect.poll(() => scan(page, () => window.MATM0_SCANNER._view().z)).toBeGreaterThan(1.5);
    await settleBox(page, '.scanner-frame'); // koniec animacji (260 ms dojazd ramki + 300 ms)
    const s = await page.locator('.scanner-stage').boundingBox(), f = await page.locator('.scanner-frame').boundingBox();
    expect(f.width / s.width).toBeGreaterThan(0.3); expect(f.width / s.width).toBeLessThan(0.75);
    expect(f.x).toBeGreaterThanOrEqual(s.x); expect(f.x + f.width).toBeLessThanOrEqual(s.x + s.width); // ramka cała na ekranie
    expect(f.y).toBeGreaterThanOrEqual(s.y); expect(f.y + f.height).toBeLessThanOrEqual(s.y + s.height);
    await expect(page.locator('#calcExpr')).toHaveValue('x+1'); // odczyt jak zawsze
    // duży wzór (połowa szerokości obrazu) — widok zostaje 1x
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const q = await at(page, 200 / t.W, 104 / t.H);
    await touch(page, 'pointerdown', 1, q.x, q.y); await touch(page, 'pointerup', 1, q.x, q.y);
    // pauza celowa: asercja negatywna: stuknięcie poza wzorem nie zmienia zoomu
    await page.waitForTimeout(700);
    expect((await scan(page, () => window.MATM0_SCANNER._view())).z).toBe(1);
  });

  test('zdjęcie z galerii: pierwsza ramka od razu na wzorze przy środku, bez odczytu', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await mockRead(page);
    await pickFile(page, Buffer.from(t.png));
    const f = await scan(page, () => window.MATM0_SCANNER._frame());
    for (const k of ['x', 'y', 'w', 'h']) expect(Math.abs(f[k] - t.mid[k])).toBeLessThan(0.05);
    expect(await page.evaluate(() => window.__calls)).toBe(0);
  });

  test('okno skanera nie daje się zaznaczyć (iOS: przytrzymanie przy szczypaniu malowało całe okno na niebiesko)', async ({ page }) => {
    const { dlg } = await openScanner(page);
    const s = await dlg.evaluate((e) => { const c = getComputedStyle(e); return c.userSelect || c.webkitUserSelect; });
    expect(s).toBe('none');
  });

  test('stuknięcie w puste miejsce: podpowiedź, bez odczytu', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const p = await at(page, 390 / t.W, 6 / t.H);
    await touch(page, 'pointerdown', 1, p.x, p.y); await touch(page, 'pointerup', 1, p.x, p.y);
    await expect(page.locator('.scanner-hint')).toHaveText('Tu nie ma wzoru — stuknij w sam wzór');
    expect(await page.evaluate(() => window.__calls)).toBe(0);
  });

  test('drugie stuknięcie w trakcie odczytu: do pola trafia tylko jego wynik', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page, 800);
    const a = await at(page, 200 / t.W, 40 / t.H), b = await at(page, 200 / t.W, 168 / t.H);
    await touch(page, 'pointerdown', 1, a.x, a.y); await touch(page, 'pointerup', 1, a.x, a.y);
    await touch(page, 'pointerdown', 2, b.x, b.y); await touch(page, 'pointerup', 2, b.x, b.y);
    await expect(page.locator('#calcExpr')).toHaveValue('x+2');
    // pauza celowa: asercja negatywna: wartość pola nie zmienia się po czasie
    await page.waitForTimeout(900);
    await expect(page.locator('#calcExpr')).toHaveValue('x+2');
  });

  test('stuknięcie w uchwyt ramki nie czyta (uchwyt = zmiana rozmiaru)', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const h = await page.locator('.scanner-handle[data-corner="se"]').boundingBox();
    await touch(page, 'pointerdown', 1, h.x + h.width / 2, h.y + h.height / 2); await touch(page, 'pointerup', 1, h.x + h.width / 2, h.y + h.height / 2);
    // pauza celowa: asercja negatywna: stuknięcie w uchwyt nie uruchamia odczytu
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__calls)).toBe(0);
  });

  test('palec zostawiony przy zamknięciu okna nie udaje drugiego palca po ponownym otwarciu', async ({ page }) => {
    const { icon, dlg } = await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png));
    const p0 = await at(page, 0.5, 0.05);
    await touch(page, 'pointerdown', 7, p0.x, p0.y); // bez pointerup
    await page.keyboard.press('Escape'); await expect(dlg).toBeHidden();
    await icon.click();
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const p = await at(page, 200 / t.W, 104 / t.H);
    await touch(page, 'pointerdown', 1, p.x, p.y); await touch(page, 'pointerup', 1, p.x, p.y);
    await expect.poll(() => page.evaluate(() => window.__calls)).toBe(1);
    expect((await scan(page, () => window.MATM0_SCANNER._view())).z).toBe(1);
  });

  test('przeciągnięcie ramki nie czyta; stuknięcie w ramkę bez ruchu czyta', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png)); await mockRead(page);
    const fb = await page.locator('.scanner-frame').boundingBox(), cx = fb.x + fb.width / 2, cy = fb.y + fb.height / 2;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 30, cy + 5, { steps: 4 }); await page.mouse.up();
    expect(await page.evaluate(() => window.__calls)).toBe(0);
    const g = await page.locator('.scanner-frame').boundingBox();
    await page.mouse.click(g.x + g.width / 2, g.y + g.height / 2);
    await expect.poll(() => page.evaluate(() => window.__calls)).toBe(1);
  });
});

// ============================================================
//  Ostry PDF: ostra warstwa po powiększeniu (odczyt zostaje z obrazu 2× — pomiar w tap-bench)
// ============================================================
test.describe('ostry PDF', () => {
  test.use({ serviceWorkers: 'block' });
  const ONE = () => require('fs').readFileSync(require('path').join(__dirname, '../fixtures/formulas/one-page.pdf'));

  test('po powiększeniu pojawia się ostra warstwa, przy 1× znika', async ({ page }) => {
    await openScanner(page); await pickPdf(page, ONE(), 'jedna.pdf');
    await expect(page.locator('.scanner-frame')).toBeVisible();
    const st = await page.locator('.scanner-stage').boundingBox();
    await page.mouse.move(st.x + st.width / 2, st.y + 60);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -100);
    const sharp = page.locator('.scanner-stage canvas.scanner-sharp');
    await expect(sharp).toBeVisible();
    const sb = await sharp.boundingBox(), dpr = await page.evaluate(() => Math.min(3, devicePixelRatio));
    const w = await sharp.evaluate((c) => c.width);
    expect(w).toBeGreaterThan(sb.width * dpr * 0.9);
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 200);
    await expect(sharp).toBeHidden();
  });
});

// ============================================================
//  Powrót na to samo miejsce (spec 2026-11-30-skaner-stuknij-i-zoom)
// ============================================================
test.describe('powrót do PDF-u', () => {
  test.use({ serviceWorkers: 'block' });

  test('zamknięcie i ponowne otwarcie: ta sama strona, powiększenie i ramka; nowy plik zaczyna od zera', async ({ page }) => {
    const { icon, dlg } = await openScanner(page);
    await pickPdf(page);
    await dlg.getByRole('button', { name: 'Strona 2' }).click();
    await expect(page.locator('.scanner-frame')).toBeVisible();
    const st = await page.locator('.scanner-stage').boundingBox();
    await pinch(page, st.x + st.width / 2, st.y + 40, 20, 60);
    await expect.poll(() => scan(page, () => window.MATM0_SCANNER._view().z)).toBeGreaterThan(1.3);
    const v = await scan(page, () => window.MATM0_SCANNER._view()), f = await scan(page, () => window.MATM0_SCANNER._frame());
    await page.keyboard.press('Escape'); await expect(dlg).toBeHidden();
    await icon.click();
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(dlg.locator('.scanner-page')).toHaveCount(0);
    const v2 = await scan(page, () => window.MATM0_SCANNER._view()), f2 = await scan(page, () => window.MATM0_SCANNER._frame());
    expect(v2.z).toBeCloseTo(v.z, 3); expect(f2).toEqual(f);
    await pickFile(page, fixtureBuf('frac'));
    expect((await scan(page, () => window.MATM0_SCANNER._view())).z).toBe(1);
    const f3 = await scan(page, () => window.MATM0_SCANNER._frame());
    await page.keyboard.press('Escape'); await icon.click(); // zdjęcie też wraca: inny wzór albo szersza ramka bez nowego zdjęcia
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Zmień zdjęcie' })).toBeVisible();
    expect(await scan(page, () => window.MATM0_SCANNER._frame())).toEqual(f3);
  });
});

// ============================================================
//  Podpowiedź, gdzie są wzory (spec 2026-11-30-skaner-stuknij-i-zoom)
// ============================================================
test.describe('podpowiedź wzorów', () => {
  test.use({ serviceWorkers: 'block' });

  test('po pokazaniu zdjęcia: obramowania 3 wzorów (bez etykiet), znikają po ok. 1,3 s, nie łapią dotyku', async ({ page }) => {
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png));
    const hints = page.locator('.scanner-formula-hint');
    await expect(hints).toHaveCount(3);
    const img = await page.locator('.scanner-stage > canvas').first().boundingBox(), mid = await hints.nth(1).boundingBox();
    expect(Math.abs((mid.x - img.x) / img.width - t.mid.x)).toBeLessThan(0.05);
    expect(Math.abs((mid.y - img.y) / img.height - t.mid.y)).toBeLessThan(0.05);
    expect(await page.locator('.scanner-hints').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    await expect(hints).toHaveCount(0, { timeout: 2500 });
  });

  test('wyłączone w ustawieniach: brak obramowań', async ({ page }) => {
    await openScanner(page);
    await page.evaluate(() => { window.matm0ScannerHints = () => false; });
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png));
    // pauza celowa: asercja negatywna: podpowiedź nie może się pojawić
    await page.waitForTimeout(300);
    await expect(page.locator('.scanner-formula-hint')).toHaveCount(0);
  });

  test('prefers-reduced-motion: bez animacji', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openScanner(page);
    const t = await threeFormulas(page);
    await pickFile(page, Buffer.from(t.png));
    const h = page.locator('.scanner-formula-hint').first();
    await expect(h).toBeVisible();
    expect(await h.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });
});
