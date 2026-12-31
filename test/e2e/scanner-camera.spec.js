// Aparat na żywo w oknie skanera (js/scanner.js). Osobny plik: fałszywa kamera Chromium wymaga launchOptions na poziomie pliku.
const { test, expect } = require('playwright/test');
const { settleBox } = require('./settle.helpers');
const fs = require('fs'), path = require('path');
const FRAC_EXPR = 'lim n→∞ (2n+1)/(6n+5)';
const fixtureBuf = (name) => fs.readFileSync(path.join(__dirname, '../fixtures/formulas', name + '.png'));
async function openScanner(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_OCR && !!window.loadScanner);
  await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
  return { dlg: page.locator('dialog.scanner-dialog') };
}

// ============================================================
//  Aparat na żywo: fałszywa kamera Chromium gra frac.y4m (frac.png na białym tle 640x360)
// ============================================================
const Y4M = path.resolve(__dirname, '../fixtures/formulas/frac.y4m');
// Ramka obejmująca cały wzór w klatce 640x360 (ułamki klatki: wzór 376x172 na środku).
const FRAME_ON_FORMULA = [0.19, 0.24, 0.62, 0.52];

test.use({
  serviceWorkers: 'block',
  // launchOptions nie wolno ustawić w describe (wymusza nowy worker), dlatego osobny plik
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${Y4M}`] },
});
test.describe('aparat na żywo', () => {
  test.beforeEach(async ({ page }) => {
    // zapisuje każdy strumień, żeby sprawdzić, że ścieżki naprawdę stoją
    await page.addInitScript(() => {
      const md = navigator.mediaDevices, orig = md.getUserMedia.bind(md);
      window.__streams = [];
      // „Łap sam” jest opcjonalne w ⚙️ (domyślnie tryb hybrydowy): w tym bloku włączamy je jawnie dla testów trybu auto
      if (!localStorage.getItem('matm0_settings')) {
        localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      }
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: !window.__modelNotReady }); } models = x; } });
      md.getUserMedia = async (c) => { const s = await orig(c); window.__streams.push(s); return s; };
    });
  });
  const live = (page) => page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length);
  async function openCamera(page) {
    const o = await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    return o;
  }

  test('podgląd gra, ramka jest na scenie, ścieżka żywa; Escape zatrzymuje ścieżki', async ({ page }) => {
    await page.addInitScript(() => { window.__modelNotReady = true; }); // testuje domyślną ramkę 80%×25%, zanim celownik dociągnie ją do wzoru
    const { dlg } = await openCamera(page);
    const v = page.locator('.scanner-stage video');
    await expect(v).toBeVisible();
    await expect.poll(() => v.evaluate((e) => e.readyState >= 2 && !e.paused && e.videoWidth)).toBe(640);
    expect(await live(page)).toBe(1);
    const stage = await page.locator('.scanner-stage').boundingBox(), f = await page.locator('.scanner-frame').boundingBox();
    expect(f.x).toBeGreaterThanOrEqual(stage.x); expect(f.x + f.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    expect(f.y).toBeGreaterThanOrEqual(stage.y); expect(f.y + f.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
    expect(Math.abs(f.width / stage.width - 0.8)).toBeLessThan(0.02);
    expect(Math.abs(f.height / stage.height - 0.25)).toBeLessThan(0.02);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    expect(await live(page)).toBe(0);
  });

  test('„Zrób”: ścieżki stoją przed odczytem, wycinek ma proporcje ramki mimo przycięcia cover', async ({ page }) => {
    await openCamera(page);
    await page.evaluate(() => {
      window.__seen = null;
      MATM0_OCR.read = async (img) => { window.__seen = { w: img.width, h: img.height, live: window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length }; return { latex: '', expr: '', ms: 1 }; };
    });
    // ręczne ruszenie ramki: „Zrób” ma wtedy zachować dokładne proporcje tej ramki (bez auto-dociągania)
    await page.locator('.scanner-frame').focus();
    await page.keyboard.press('ArrowRight');
    const f = await page.locator('.scanner-frame').boundingBox();
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__seen)).not.toBeNull();
    const seen = await page.evaluate(() => window.__seen);
    expect(seen.live).toBe(0);
    expect(Math.abs(seen.w / seen.h / (f.width / f.height) - 1)).toBeLessThan(0.03);
    // odczyt nic nie dał: okno zostaje na zrobionym zdjęciu, można zrobić ponownie
    await expect(page.locator('.scanner-error')).toBeVisible();
    await expect(page.locator('.scanner-stage video')).toBeHidden();
    await page.getByRole('button', { name: 'Zrób ponownie' }).click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    expect(await live(page)).toBe(1);
  });

  test('„Zrób” na rozmazanym kadrze: podpowiedź, ale odczyt i tak leci', async ({ page }) => {
    await openCamera(page);
    await page.evaluate(() => {
      MATM0_FIMG.blurScore = () => 1;
      window.__read = 0; MATM0_OCR.read = async () => { window.__read++; return { latex: '', expr: '1+1', ms: 1 }; };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__read)).toBe(1);
    await expect(page.locator('#calcExpr')).toHaveValue('1+1');
  });

  test('za ciemno: podpowiedź w pasku, znika po rozjaśnieniu', async ({ page }) => {
    await page.addInitScript(() => {
      const g = CanvasRenderingContext2D.prototype.getImageData;
      window.__dark = true;
      CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h) {
        if (w === 64 && h === 36 && window.__dark) { const d = new ImageData(w, h); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; return d; }
        return g.call(this, x, y, w, h);
      };
    });
    await openCamera(page);
    const hint = page.locator('.scanner-hint');
    await expect(hint).toHaveText('Za ciemno — włącz światło');
    await expect(hint).toHaveAttribute('aria-live', 'polite');
    await page.evaluate(() => { window.__dark = false; });
    await expect(hint).toBeHidden();
  });

  test('visibilitychange: ukryta karta zatrzymuje ścieżki, powrót wznawia jeden strumień', async ({ page }) => {
    await openCamera(page);
    const vis = (s) => page.evaluate((s) => { Object.defineProperty(document, 'visibilityState', { get: () => s, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, s);
    await vis('hidden');
    await expect.poll(() => live(page)).toBe(0);
    await vis('visible');
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    expect(await live(page)).toBe(1);
  });

  test('powrót do zdjęcia z „Zrób”: po „Wstaw” ponowne otwarcie pokazuje to zdjęcie i ramkę; „Aparat” wraca do podglądu na stałe', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'logika wspólna dla wszystkich ekranów');
    await page.addInitScript(() => { window.__modelNotReady = true; }); // „Łap sam” uśpione: czyta tylko „Zrób”
    const { dlg } = await openCamera(page);
    await page.evaluate((f) => { MATM0_OCR.read = async () => ({ latex: '2+3', expr: '2+3', ms: 1 }); MATM0_SCANNER._setFrame(...f); }, FRAME_ON_FORMULA);
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue('2+3');
    expect(await live(page)).toBe(0);
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    await expect(dlg.getByRole('button', { name: 'Aparat' })).toBeVisible();
    await expect(page.locator('.scanner-stage > canvas').first()).toBeVisible();
    const f = await page.evaluate(() => MATM0_SCANNER._frame());
    FRAME_ON_FORMULA.forEach((v, i) => expect(Math.abs([f.x, f.y, f.w, f.h][i] - v)).toBeLessThan(0.01));
    expect(await live(page)).toBe(0); // powrót do zdjęcia nie włącza aparatu
    await dlg.getByRole('button', { name: 'Aparat' }).click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.keyboard.press('Escape'); await expect(dlg).toBeHidden();
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click(); // po „Aparat” bez zdjęcia: zwykły start z aparatem
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
  });

  test('odczyt frac z kamery: wartość trafia do pola, ścieżki zatrzymane', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'model testujemy raz');
    test.setTimeout(180_000);
    const { dlg } = await openCamera(page);
    await page.evaluate((f) => MATM0_SCANNER._setFrame(...f), FRAME_ON_FORMULA);
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await page.locator('dialog.model-dialog', { hasText: 'Dokładniejszy odczyt zdjęć' }).getByRole('button', { name: 'Pobierz' }).click({ timeout: 60_000 });
    await expect(dlg).toBeHidden({ timeout: 90_000 });
    await expect(page.locator('#calcExpr')).toHaveValue(FRAC_EXPR);
    expect(await live(page)).toBe(0);
  });

  test('łap sam: krzyżyk widoczny, ramka dociąga się do wzoru', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await openCamera(page);
    await expect(page.locator('.scanner-cross')).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const f = MATM0_SCANNER._frame(), t = [0.2484, 0.3306, 0.4969, 0.3306]; // sam tusz wzoru (319x119 px z 640x360); FRAME_ON_FORMULA to tusz z marginesem obrazka
      return Math.max(Math.abs(f.x - t[0]), Math.abs(f.y - t[1]), Math.abs(f.w - t[2]), Math.abs(f.h - t[3]));
    }), { timeout: 3000 }).toBeLessThan(0.05);
  });

  test('łap sam: nieruchoma klatka — wykrywanie i ostrość nie powtarzają się co tick', async ({ page }) => {
    await page.addInitScript(() => { window.__scannerAutoStats = {}; });
    await openCamera(page);
    // pauza celowa: ~8 ticków pętli „Łap sam” na stojącej klatce — upływ czasu jest przedmiotem testu
    await page.waitForTimeout(4000); // ~8 ticków na stojącej klatce
    const s = await page.evaluate(() => window.__scannerAutoStats);
    expect(s.detect).toBeGreaterThanOrEqual(1); expect(s.detect).toBeLessThanOrEqual(2);
    expect(s.blur).toBeLessThanOrEqual(2);
  });

  test('tryb ze spustem (domyślny, styl Photomath): spokojna ramka w podglądzie, ZERO auto-OCR; dopiero „Zrób” przycina i czyta raz', async ({ page }, testInfo) => {
    await page.addInitScript(() => { localStorage.removeItem('matm0_settings'); }); // czysta instalacja = domyślny tryb ze spustem (scannerAuto=false)
    await openCamera(page);
    await expect(page.locator('.scanner-cross')).toBeVisible();
    await page.evaluate(() => { window.__read = 0; MATM0_OCR.read = async () => { window.__read++; return { latex: '', expr: '', ms: 1 }; }; });
    // pauza celowa: asercja negatywna: przez 2 s nie może wystartować żaden odczyt w tle
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => window.__read)).toBe(0); // brak auto-OCR w tle
    let previewFrame = null;
    if (testInfo.project.name === 'desktop') {
      // przed „Zrób” ramka NIE skacze i nie ściska się do wzoru (zostaje spokojnym oknem celownika ~0.80)
      previewFrame = await page.evaluate(() => MATM0_SCANNER._frame());
      expect(previewFrame.w).toBeGreaterThan(0.7);
    }
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__read)).toBe(1);
    if (previewFrame) {
      // dopiero po „Zrób” ramka precyzyjnie przycięła wzór na wybranej klatce
      const shotFrame = await page.evaluate(() => MATM0_SCANNER._frame());
      expect(shotFrame.w).toBeLessThan(0.6);
    }
  });

  test('łap sam: rozmazany nieruchomy kadr — ostrość sprawdzana ponownie co ~0,5 s, nie co tick', async ({ page }) => {
    await page.addInitScript(() => {
      window.__scannerAutoStats = {};
      let v; // blurScore zawsze „rozmazane”, zanim skaner cokolwiek policzy
      Object.defineProperty(window, 'MATM0_FIMG', { configurable: true, get: () => v, set: (x) => { if (x) x.blurScore = () => 1; v = x; } });
    });
    await openCamera(page);
    // pauza celowa: ticki pętli „Łap sam” — upływ czasu jest przedmiotem testu
    await page.waitForTimeout(4200);
    const s = await page.evaluate(() => window.__scannerAutoStats);
    expect(s.blur).toBeGreaterThanOrEqual(4); expect(s.blur).toBeLessThanOrEqual(10);
    await expect(page.locator('.scanner-hint')).toHaveText('Nieostro — odsuń trochę telefon');
  });

  // Fałszywy odczyt (bez pobierania modelu): każdy tick z read:true dostaje ten sam wzór, więc dwa odczyty są zgodne.
  const mockOcr = (page, delay = 0) => page.evaluate(([expr, delay]) => {
    window.__started = 0; window.__reads = 0; window.__delay = delay; window.__seen = null;
    MATM0_OCR.read = async (img) => {
      window.__started++; window.__seen = { w: img.width, h: img.height };
      if (window.__delay) await new Promise((r) => setTimeout(r, window.__delay));
      window.__reads++;
      return { latex: '', expr, ms: 1 };
    };
  }, [FRAC_EXPR, delay]);
  const desktopOnly = (testInfo) => test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');

  test('łap sam: bez „Zrób” pojawia się karta z wzorem, pole bez zmian; „Wstaw” wstawia i zamyka okno', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    const { dlg } = await openCamera(page);
    await mockOcr(page);
    const card = page.locator('.scanner-caught');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card.locator('.scanner-caught-ink > *').first()).toBeAttached(); // wzór narysowany
    await expect(page.locator('#calcExpr')).toHaveValue('');
    // wymiary dopiero po animacji wejścia karty (w trakcie skali < 1 przycisk bywa niższy niż 44 px)
    await card.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
    const b = await card.getByRole('button', { name: 'Wstaw', exact: true }).boundingBox();
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect((await card.getByRole('button', { name: 'Jeszcze raz' }).boundingBox()).height).toBeGreaterThanOrEqual(44);
    await card.getByRole('button', { name: 'Wstaw', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue(FRAC_EXPR);
    expect(await live(page)).toBe(0);
  });

  test('łap sam, niepewny odczyt: karta podaje powód i ma zwykłe „Wstaw”, po wstawieniu jest znaczek „?” bez „Pokaż zdjęcie”', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await openCamera(page);
    await page.evaluate((expr) => { MATM0_OCR.read = async () => ({ latex: '', expr, ms: 1, uncertain: true, check: 'weak' }); }, FRAC_EXPR);
    const card = page.locator('.scanner-caught');
    await expect(card).toContainText('Obraz słaby', { timeout: 10_000 });
    await card.getByRole('button', { name: 'Wstaw', exact: true }).click();
    await expect(page.locator('#calcExpr')).toHaveValue(FRAC_EXPR);
    await page.locator('#calcDoubt').click();
    await expect(page.locator('.calc-doubt-pop button')).toHaveText(['Jest dobrze']); // podgląd na żywo nie zostawia zdjęcia
  });

  test('łap sam z prawdziwym modelem: karta pokazuje wzór z dwóch odczytów, „Zrób” wyłączone, „Wstaw” wstawia', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    test.setTimeout(180_000);
    const { dlg } = await openCamera(page);
    await page.evaluate(() => { // liczy prawdziwe odczyty (bez podmiany MATM0_OCR.read)
      window.__real = 0; const o = MATM0_OCR.read; MATM0_OCR.read = (...a) => { window.__real++; return o.apply(MATM0_OCR, a); };
    });
    await page.locator('dialog.model-dialog').getByRole('button', { name: 'Pobierz' }).click();
    await page.locator('dialog.model-dialog', { hasText: 'Dokładniejszy odczyt zdjęć' }).getByRole('button', { name: 'Pobierz' }).click({ timeout: 60_000 });
    const card = page.locator('.scanner-caught');
    await expect(card).toBeVisible({ timeout: 120_000 });
    await expect(card).toHaveAttribute('aria-label', 'Złapany wzór: ' + FRAC_EXPR);
    expect(await page.evaluate(() => window.__real)).toBeGreaterThanOrEqual(2);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeDisabled();
    // pauza celowa: asercja negatywna: pętla przy otwartej karcie nic nie pokazuje
    await page.waitForTimeout(1500); // pętla przy otwartej karcie nic nie pokazuje
    await expect(page.locator('.scanner-hint')).toBeHidden();
    await card.getByRole('button', { name: 'Wstaw', exact: true }).click();
    await expect(dlg).toBeHidden();
    await expect(page.locator('#calcExpr')).toHaveValue(FRAC_EXPR);
  });

  test('„Jeszcze raz”: podgląd wraca, ta sama nieruchoma klatka nie łapie się ponownie przez 4 s', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await openCamera(page);
    await mockOcr(page);
    const card = page.locator('.scanner-caught');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeDisabled(); // karta decyduje
    await card.getByRole('button', { name: 'Jeszcze raz' }).click();
    await expect(card).toBeHidden();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(page.locator('.scanner-preview')).toBeVisible();
    const n = await page.evaluate(() => window.__started);
    // pauza celowa: asercja negatywna: karta ma nie wrócić przez 4 s
    await page.waitForTimeout(4000);
    await expect(card).toBeHidden();
    expect(await page.evaluate(() => window.__started)).toBe(n);
    await expect(page.locator('#calcExpr')).toHaveValue('');
  });

  test('łap sam: Escape w trakcie odczytu — okno zamknięte, żadnej karty, ścieżki zatrzymane, pole bez zmian', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    const { dlg } = await openCamera(page);
    await mockOcr(page, 1500);
    await expect.poll(() => page.evaluate(() => window.__started), { timeout: 8000 }).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    // pauza celowa: spóźnione odczyty dochodzą po zamknięciu — sprawdzamy, że nic nie wraca
    await page.waitForTimeout(3500); // spóźnione odczyty dochodzą po zamknięciu
    await expect(page.locator('.scanner-caught')).toBeHidden();
    expect(await live(page)).toBe(0);
    await expect(page.locator('#calcExpr')).toHaveValue('');
    expect(await page.evaluate(() => window.__started)).toBeLessThanOrEqual(2); // nic nie czyta po zamknięciu
  });

  test('łap sam: ręczne przeciągnięcie ramki w trakcie — łapanie wstrzymane, „Zrób” czyta ręczną ramkę', async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    await openCamera(page);
    await mockOcr(page, 1500);
    await expect.poll(() => page.evaluate(() => window.__started), { timeout: 8000 }).toBeGreaterThan(0);
    const f0 = await page.locator('.scanner-frame').boundingBox(), cx = f0.x + f0.width / 2, cy = f0.y + f0.height / 2;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 40, cy + 12, { steps: 6 }); await page.mouse.up();
    // pauza celowa: odczyt w locie kończy się, a jego wynik ma odpaść — sprawdzamy brak skutku po czasie
    await page.waitForTimeout(3500); // odczyt w locie kończy się, ale jego wynik odpada
    await expect(page.locator('.scanner-caught')).toBeHidden();
    const n = await page.evaluate(() => window.__started);
    // pauza celowa: asercja negatywna: bez ruchu obrazu nie startują nowe odczyty
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => window.__started)).toBe(n); // wstrzymane do ruchu obrazu
    const f = await page.locator('.scanner-frame').boundingBox();
    await page.evaluate(() => { window.__delay = 0; });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect(page.locator('#calcExpr')).toHaveValue(FRAC_EXPR);
    const seen = await page.evaluate(() => window.__seen);
    expect(Math.abs(seen.w / seen.h / (f.width / f.height) - 1)).toBeLessThan(0.05);
  });

  test('łap sam bez pobranego modelu: uśpione, bez zgody, krzyżyka i karty; „Zrób” pokazuje zgodę', async ({ page }) => {
    await page.addInitScript(() => { window.__modelNotReady = true; });
    await openCamera(page);
    // pauza celowa: asercja negatywna: dialog modelu nie może się otworzyć w ciągu 4 s
    await page.waitForTimeout(4000);
    await expect(page.locator('dialog.model-dialog[open]')).toHaveCount(0);
    await expect(page.locator('.scanner-caught')).toBeHidden();
    await expect(page.locator('.scanner-cross')).toBeHidden();
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect(page.locator('dialog.model-dialog[open]')).toBeVisible();
  });

  test('łap sam wyłączone: po 4 s brak karty i odczytów', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: false })));
    await openCamera(page);
    await mockOcr(page);
    // pauza celowa: asercja negatywna: wynik nie może się pojawić w ciągu 4 s
    await page.waitForTimeout(4000);
    await expect(page.locator('.scanner-caught')).toBeHidden();
    expect(await page.evaluate(() => window.__started)).toBe(0);
  });

  test('reduced motion: ramka staje bez przejścia', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openCamera(page);
    await page.locator('.scanner-frame').evaluate((e) => e.classList.add('is-snapping'));
    expect(await page.locator('.scanner-frame').evaluate((e) => getComputedStyle(e).transitionDuration)).toMatch(/^0s(, 0s)*$/);
  });

  test('odmowa dostępu: widok zapasowy w czasie krótszym niż 2 s, przycisk otwiera wybór pliku', async ({ page }) => {
    // Nadpisanie getUserMedia (NotAllowedError) jest deterministyczne; flagi Chromium i uprawnienia kontekstu zachowują się różnie w trybie headless.
    await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')); });
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.loadScanner);
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    const dlg = page.locator('dialog.scanner-dialog');
    await expect(dlg).toContainText('Nie mam dostępu do aparatu.', { timeout: 2000 });
    expect(Date.now() - t0).toBeLessThan(2000);
    const pick = dlg.getByRole('button', { name: 'Wybierz zdjęcie lub PDF' });
    await expect(pick).toBeVisible();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), pick.click()]);
    await chooser.setFiles({ name: 'w.png', mimeType: 'image/png', buffer: fixtureBuf('frac') });
    await expect(page.locator('.scanner-frame')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Odczytaj', exact: true })).toBeEnabled();
  });

  test('odmowa dostępu: „Zapytaj ponownie o aparat” ponawia próbę i po zgodzie otwiera podgląd', async ({ page }) => {
    await page.addInitScript(() => {
      const md = navigator.mediaDevices, orig = md.getUserMedia.bind(md);
      window.__camTries = 0;
      md.getUserMedia = async (c) => {
        window.__camTries++;
        if (window.__camTries === 1) throw new DOMException('denied', 'NotAllowedError');
        return orig(c);
      };
    });
    const { dlg } = await openScanner(page);
    await expect(dlg).toContainText('Nie mam dostępu do aparatu.');
    const retry = dlg.getByRole('button', { name: 'Zapytaj ponownie o aparat' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(page.locator('.scanner-empty')).toBeHidden();
    expect(await page.evaluate(() => window.__camTries)).toBe(2);
    expect(await live(page)).toBe(1);
  });

  test('ponowna odmowa dostępu: pokazuje instrukcję odblokowania (w tym dla iOS PWA)', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15' });
      Object.defineProperty(navigator, 'standalone', { get: () => true });
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
    });
    const { dlg } = await openScanner(page);
    const hint = dlg.locator('.scanner-empty-hint');
    await expect(hint).toContainText('Jeśli odmówiono przypadkiem');
    await dlg.getByRole('button', { name: 'Zapytaj ponownie o aparat' }).click();
    await expect(hint).toContainText('Ustawienia → Safari → Aparat');
    await expect(hint).toContainText('Zrób zdjęcie');
  });

  test('„Wybierz zdjęcie” z podglądu przełącza na plik i zatrzymuje kamerę', async ({ page }) => {
    await openCamera(page);
    await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: fixtureBuf('frac') });
    await expect(page.locator('.scanner-stage canvas[role=img]')).toBeVisible();
    await expect(page.locator('.scanner-stage video')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeHidden();
    expect(await live(page)).toBe(0);
  });

  test('obrót w trakcie podglądu: ramka zostaje w widocznej scenie, wycinek ma proporcje ramki', async ({ page }) => {
    await openCamera(page);
    await page.evaluate(() => {
      window.__seen = null;
      MATM0_OCR.read = async (img) => { window.__seen = { w: img.width, h: img.height }; return { latex: '', expr: '', ms: 1 }; };
    });
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await settleBox(page, '.scanner-stage');
    const stage = await page.locator('.scanner-stage').boundingBox();
    await page.locator('.scanner-frame').focus();
    await page.keyboard.press('ArrowRight');
    const f = await page.locator('.scanner-frame').boundingBox();
    expect(f.x).toBeGreaterThanOrEqual(stage.x - 1); expect(f.x + f.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    expect(f.y).toBeGreaterThanOrEqual(stage.y - 1); expect(f.y + f.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
    await page.evaluate(() => { window.__seen = null; }); // wyczyść ewentualny szybki auto-odczyt sprzed ArrowRight
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__seen)).not.toBeNull();
    const seen = await page.evaluate(() => window.__seen);
    expect(Math.abs(seen.w / seen.h / (f.width / f.height) - 1)).toBeLessThan(0.03);
  });
});

// ============================================================
//  Strumień pionowy i poziomy (jak z iPhone'a): podgląd kryje scenę, ramka leży na widocznym obrazie
// ============================================================
test.describe('podgląd kryje scenę', () => {
  for (const [W, H] of [[720, 1280], [1280, 720]]) {
    test(`strumień ${W}x${H}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'mobile', 'telefon');
      await page.addInitScript(([W, H]) => {
        // klatka: szare tło, czarny kwadrat na środku; podmiana zamiast fałszywej kamery Chromium (ta gra 640x360)
        navigator.mediaDevices.getUserMedia = async () => {
          const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
          const draw = () => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, W, H); g.fillStyle = '#000'; g.fillRect(W / 4, H / 4, W / 2, H / 2); };
          draw(); setInterval(draw, 100);
          return c.captureStream(10);
        };
      }, [W, H]);
      await openScanner(page);
      await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
      const box = (sel) => page.locator(sel).boundingBox();
      const s = await box('.scanner-stage'), p = await box('.scanner-preview'), v = await box('.scanner-stage video'), f = await box('.scanner-frame');
      for (const r of [p, v]) { // podgląd i samo wideo nie zostawiają pustej sceny
        expect(r.x).toBeLessThanOrEqual(s.x + 1); expect(r.y).toBeLessThanOrEqual(s.y + 1);
        expect(r.x + r.width).toBeGreaterThanOrEqual(s.x + s.width - 1); expect(r.y + r.height).toBeGreaterThanOrEqual(s.y + s.height - 1);
      }
      // ramka w całości na widocznym obrazie (podgląd = scena)
      expect(f.x).toBeGreaterThanOrEqual(p.x - 1); expect(f.x + f.width).toBeLessThanOrEqual(p.x + p.width + 1);
      expect(f.y).toBeGreaterThanOrEqual(p.y - 1); expect(f.y + f.height).toBeLessThanOrEqual(p.y + p.height + 1);
      // podgląd naprawdę rysuje klatkę z cover: środek sceny = czarny środek klatki, róg sceny = szare tło (dla pionowej) lub dalej czarny/szary
      await expect.poll(() => page.evaluate(() => {
        const c = document.querySelector('.scanner-preview'), d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
        return d[3] === 255 && d[0] < 40;
      })).toBe(true);
      // cover, nie contain: róg sceny też jest klatką (nieprzezroczysty, szare tło klatki), nie pustym polem
      const corner = await page.evaluate(() => {
        const c = document.querySelector('.scanner-preview'), g = c.getContext('2d');
        return [[1, 1], [c.width - 2, c.height - 2]].map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data));
      });
      for (const px of corner) { expect(px[3]).toBe(255); expect(Math.abs(px[0] - 0xc8)).toBeLessThan(12); }
    });
  }

  test('łap sam: za mały wzór pokazuje „Podejdź bliżej”, nie czyta, „Zrób” działa; zbliżenie łapie od nowa', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: true }); } models = x; } });
      window.__boxH = 14; // < SMALL_H (28 px)
      window.__boxW = 120;
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          const bw = window.__boxW, bh = window.__boxH, x0 = (640 - bw) >> 1, y0 = (360 - bh) >> 1;
          // gęsty wzór pionowych i poziomych kresek, żeby blurScore był wysoki (ostry!)
          for (let x = x0; x < x0 + bw; x += 6) g.fillRect(x, y0, 2, bh);
          g.fillRect(x0, y0 + (bh >> 1), bw, 2);
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__reads = 0;
      MATM0_OCR.read = async () => { window.__reads++; return { latex: '', expr: '1+1', ms: 1 }; };
    });
    await expect(page.locator('.scanner-hint')).toHaveText('Podejdź bliżej', { timeout: 5000 });
    // pauza celowa: asercja negatywna: bez migotania i bez 3-sekundowej pauzy po FAIL_PAUSE tickach
    await page.waitForTimeout(2600); // bez migotania / 3-sekundowej pauzy po FAIL_PAUSE tickach
    await expect(page.locator('.scanner-hint')).toHaveText('Podejdź bliżej');
    expect(await page.evaluate(() => window.__reads)).toBe(0);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    // przybliżenie: wzór rośnie (diff < MOVE_BIG, bo to dalej biała kartka) → podpowiedź znika i karta się pojawia
    await page.evaluate(() => { window.__boxW = 260; window.__boxH = 72; });
    await expect(page.locator('.scanner-caught')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('.scanner-hint')).toBeHidden();
  });

  test('łap sam: zmiana rozmiaru wzoru przy powolnym ruchu odblokowuje ramkę (fix nagrania 2026-12-01)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: true }); } models = x; } });
      window.__boxW = 150; window.__boxH = 44; window.__shift = 0;
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          const bw = window.__boxW, bh = window.__boxH, x0 = ((640 - bw) >> 1) + window.__shift, y0 = (360 - bh) >> 1;
          for (let x = x0; x < x0 + bw; x += 6) g.fillRect(x, y0, 2, bh);
          g.fillRect(x0, y0 + (bh >> 1), bw, 2);
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      MATM0_OCR.read = async () => ({ latex: '', error: 'brak', ms: 1 });
    });
    // 1. ramka dociąga się do mniejszego wzoru (~150/640 = 0.234 szerokości)
    await expect.poll(() => page.evaluate(() => MATM0_SCANNER._frame().w), { timeout: 4000 }).toBeLessThan(0.32);
    // 2. powolny ruch (krótkie szarpnięcie ponad STILL_DIFF, ale poniżej MOVE_BIG) + nowy większy wzór (~320/640 = 0.50)
    await page.evaluate(() => { window.__shift = 40; window.__boxW = 320; window.__boxH = 96; });
    // pauza celowa: powolny ruch obrazu trwa określony czas — czas jest częścią scenariusza
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.__shift = 0; });
    // ramka ma urosnąć do nowego wzoru zamiast zostać zamrożona na 0.23
    await expect.poll(() => page.evaluate(() => MATM0_SCANNER._frame().w), { timeout: 6000 }).toBeGreaterThan(0.42);
  });

  test('„Zrób” bez złapanej ramki (wzór w środku): dociąga ramkę do wzoru ze środka zdjęcia i czyta go', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      // model niegotowy → „Łap sam” uśpione, więc snapRect jest null w chwili kliknięcia „Zrób”
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: false }); } models = x; } });
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          // zwarty wzór 220x56 dokładnie na środku (0.344 x 0.156 — wyraźnie mniejszy niż domyślne 0.8 x 0.25)
          for (let x = 210; x < 430; x += 6) g.fillRect(x, 152, 2, 56);
          g.fillRect(210, 179, 220, 2);
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__seen = null;
      MATM0_OCR.read = async (img) => { window.__seen = { w: img.width, h: img.height }; return { latex: '', error: 'brak', ms: 1 }; };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__seen)).not.toBeNull();
    const f = await page.evaluate(() => MATM0_SCANNER._frame());
    expect(f.w).toBeGreaterThan(0.28); expect(f.w).toBeLessThan(0.45);
    expect(f.h).toBeGreaterThan(0.11); expect(f.h).toBeLessThan(0.24);
  });

  test('„Zrób” bez złapanej ramki (pusto w środku, wzór obok): nie czyta na ślepo, zostawia stałe podświetlenia do stuknięcia', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: false }); } models = x; } });
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          // dwa wzory na górze i na dole, środek (y=120..240) zupełnie pusty
          for (const y0 of [32, 280]) {
            for (let x = 180; x < 440; x += 6) g.fillRect(x, y0, 2, 46);
            g.fillRect(180, y0 + 22, 260, 2);
          }
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__reads = 0;
      MATM0_OCR.read = async () => { window.__reads++; return { latex: '', expr: '2+2', ms: 1 }; };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    const hints = page.locator('.scanner-formula-hint.is-persistent');
    await expect(hints).toHaveCount(2, { timeout: 3000 });
    await expect(page.locator('.scanner-hint')).toHaveText('Stuknij we wzór albo ustaw ramkę');
    expect(await page.evaluate(() => window.__reads)).toBe(0);
    // nie gasną po standardowym 1,3 s
    // pauza celowa: asercja negatywna: podpowiedzi nie gasną po standardowym 1,3 s
    await page.waitForTimeout(1600);
    await expect(hints).toHaveCount(2);
    expect(await hints.first().evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    // stuknięcie w pierwszy podświetlony wzór: czyści podpowiedzi, dociąga ramkę i czyta
    const box = await hints.first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.locator('#calcExpr')).toHaveValue('2+2');
    expect(await page.evaluate(() => window.__reads)).toBe(1);
  });

  test('„Zrób” bez złapanej ramki (pusta kartka): nie czyta na ślepo, ręczne „Odczytaj” dalej działa', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: false }); } models = x; } });
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
        setInterval(() => { g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360); }, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__reads = 0;
      MATM0_OCR.read = async () => { window.__reads++; return { latex: '', expr: '3+3', ms: 1 }; };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect(page.locator('.scanner-hint')).toHaveText('Nie widzę wzoru — ustaw ramkę ręcznie', { timeout: 3000 });
    expect(await page.evaluate(() => window.__reads)).toBe(0);
    // przesunięcie ramki strzałką gasi podpowiedź; ręczne „Odczytaj” wywołuje odczyt
    await page.locator('.scanner-frame').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.scanner-hint')).toBeHidden();
    await page.getByRole('button', { name: 'Odczytaj', exact: true }).click();
    await expect(page.locator('#calcExpr')).toHaveValue('3+3');
    expect(await page.evaluate(() => window.__reads)).toBe(1);
  });

  test('animacje skanera: .is-reading podczas odczytu, krzyżyk gaśnie przy karcie, tło ramki nie mruga przy .is-caught', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: true }); } models = x; } });
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          for (let x = 200; x < 440; x += 6) g.fillRect(x, 145, 2, 70);
          g.fillRect(200, 179, 240, 2);
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      MATM0_OCR.read = () => new Promise((ok) => setTimeout(() => ok({ latex: '2+2', expr: '2+2', ms: 1 }), 500));
    });
    const frame = page.locator('.scanner-frame');
    await expect(frame).toHaveClass(/is-reading/, { timeout: 4000 });
    await expect(page.locator('.scanner-caught')).toBeVisible({ timeout: 6000 });
    await expect(frame).not.toHaveClass(/is-reading/);
    await expect(frame).toHaveClass(/is-caught/);
    // błysk idzie po ::after, więc sama ramka i jej ciemne tło (box-shadow) mają stałe opacity 1
    expect(await frame.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    await expect(page.locator('.scanner-cross')).toHaveClass(/is-gone/);
    await page.locator('.scanner-caught').getByRole('button', { name: 'Jeszcze raz' }).click();
    await expect(page.locator('.scanner-cross')).not.toHaveClass(/is-gone/);
  });

  test('płynna szerokość .scanner-hint sprząta inline width, a reduced-motion wyłącza animacje skanera', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: true }); } models = x; } });
      window.__mode = 'small';
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = window.__mode === 'dark' ? '#101010' : '#fff'; g.fillRect(0, 0, 640, 360);
          if (window.__mode === 'small') {
            g.fillStyle = '#000';
            for (let x = 260; x < 380; x += 6) g.fillRect(x, 173, 2, 14);
            g.fillRect(260, 179, 120, 2);
          }
        };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    });
    await openScanner(page);
    const hint = page.locator('.scanner-hint');
    await expect(hint).toHaveText('Podejdź bliżej', { timeout: 5000 });
    // zmiana na dłuższy komunikat: pigułka przechodzi szerokością, a po 350 ms sprząta inline style.width
    await page.evaluate(() => { window.__mode = 'dark'; });
    await expect(hint).toHaveText('Za ciemno — włącz światło', { timeout: 4000 });
    await expect.poll(() => hint.evaluate((e) => ({ w: e.style.width, morph: e.classList.contains('is-morphing') }))).toEqual({ w: '', morph: false });
    // reduced motion: brak animacji linii skanu i dialogu
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.scanner-frame').evaluate((e) => e.classList.add('is-reading'));
    expect(await page.locator('.scanner-scan').evaluate((e) => getComputedStyle(e, '::before').animationName)).toBe('none');
    expect(await page.locator('dialog.scanner-dialog').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });
});

// ============================================================
//  Android (atrapa): możliwości aparatu w ?debug=1, „Zrób” przez ImageCapture.takePhoto, ponowne ostrzenie przy rozmyciu
// ============================================================
test.describe('aparat Androida (atrapa)', () => {
  // scena: biała kartka, zwarty „wzór” na środku; opcje: blur (px), caps (getCapabilities), photo: 'same'|'other'|'reject'
  const fakeCamera = (opt) => {
    window.__applied = [];
    const scene = (W, H, dx, blur) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const k = W / 640;
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = opt.ink || '#000'; if (blur) g.filter = `blur(${blur}px)`;
      for (let x = 210; x < 430; x += 6) g.fillRect((x + dx) * k, 152 * k, 2 * k, 56 * k);
      g.fillRect((210 + dx) * k, 179 * k, 220 * k, 2 * k);
      return c;
    };
    if (opt.auto) localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
    let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: !!opt.auto }); } models = x; } });
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
      const draw = () => g.drawImage(scene(640, 360, 0, opt.blur || 0), 0, 0);
      draw(); setInterval(draw, 100);
      const s = c.captureStream(10), t = s.getVideoTracks()[0];
      t.getCapabilities = () => opt.caps || {};
      t.applyConstraints = async (x) => { window.__applied.push(x); };
      return s;
    };
    window.ImageCapture = class {
      constructor(track) { this.track = track; }
      async getPhotoCapabilities() { return { fillLightMode: ['off', 'flash'] }; }
      async takePhoto() {
        if (opt.photo === 'reject') throw new Error('zajęta');
        // zdjęcie 4:3 i 2x większe (jak sensor), środek 16:9 to ta sama scena; „other” = przesunięty wzór
        const W = 1280, H = 960, img = scene(W, 720, opt.photo === 'other' ? 180 : 0, 0), c = document.createElement('canvas');
        c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 120);
        return new Promise((ok) => c.toBlob(ok, 'image/png'));
      }
    };
  };
  async function shootAndRead(page) {
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => { window.__seen = null; MATM0_OCR.read = async (img) => { window.__seen = { w: img.width, h: img.height }; return { latex: '', error: 'brak', ms: 1 }; }; });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__seen)).not.toBeNull();
    return page.evaluate(() => ({ seen: window.__seen, canvas: document.querySelector('.scanner-stage canvas:not(.scanner-preview)').width }));
  }

  test('?debug=1 pokazuje możliwości aparatu', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { caps: { focusMode: ['continuous', 'single-shot'], zoom: { min: 1, max: 4 } } });
    await page.goto('index.html?debug=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.MATM0_OCR && !!window.loadScanner);
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    const out = page.locator('.scanner-debug-out');
    await expect(out).toContainText('focusMode=continuous,single-shot');
    await expect(out).toContainText('zoom=1–4');
    await expect(out).toContainText('takePhoto=tak');
  });

  test('„Zgłoś” po „Zrób” (bez ?debug=1): dwa stuknięcia dają JEDEN PNG: pełna klatka + pasek danych + JSON w tEXt', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { photo: 'reject' });
    await openScanner(page);
    const btn = page.locator('.scanner-report');
    await expect(btn).toBeHidden(); // podgląd na żywo: jeszcze nie ma zdjęcia
    await shootAndRead(page);
    await expect(btn).toHaveText('Zgłoś');
    const names = [];
    page.on('download', (dl) => names.push(dl.suggestedFilename()));
    await btn.click(); // pierwsze: przygotowanie pliku, bez pobierania
    await expect(btn).toHaveText('Udostępnij');
    expect(names).toHaveLength(0);
    const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
    // pauza celowa: asercja negatywna: drugi plik nie może dojść po czasie
    await page.waitForTimeout(300);
    expect(names).toHaveLength(1); // jeden plik: iPhone przy „Zapisz obraz” gubił osobny .json
    expect(names[0]).toMatch(/^klatka-.*\.png$/);
    const fs = require('fs');
    const png = fs.readFileSync(await dl.path());
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(640); // pełna szerokość klatki
    expect(png.readUInt32BE(20)).toBeGreaterThan(360); // klatka 360 px + pasek z danymi
    // bloki PNG: tEXt „matm0” z JSON-em, każdy z poprawną sumą CRC
    const crc = (buf) => { let c = -1; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return (c ^ -1) >>> 0; };
    let meta = null;
    for (let o = 8; o < png.length;) {
      const len = png.readUInt32BE(o), type = png.subarray(o + 4, o + 8).toString('latin1');
      expect(png.readUInt32BE(o + 8 + len)).toBe(crc(png.subarray(o + 4, o + 8 + len)));
      if (type === 'tEXt') { const t = png.subarray(o + 8, o + 8 + len).toString('latin1'); if (t.startsWith('matm0\0')) meta = JSON.parse(t.slice(6)); }
      if (type === 'IEND') break;
      o += 12 + len;
    }
    expect(meta).not.toBeNull();
    expect(meta.canvas).toEqual({ w: 640, h: 360 });
    expect(meta.aim.x).toBeGreaterThan(0.3); expect(meta.aim.x).toBeLessThan(0.7); // środek ramki podglądu
    expect(meta.box && meta.box.w).toBeGreaterThan(0.1); // ramka po wykrywaniu
    expect(meta.read).toMatchObject({ error: 'brak' });
    expect(meta.source).toContain('Zdjęcie'); // polskie znaki wracają z \uXXXX
    expect(meta.png).toBeUndefined();
    // „Zrób ponownie” i zamknięcie okna: ostatnie zdjęcie dalej do zgłoszenia (pewny odczyt zamyka okno od razu)
    await page.getByRole('button', { name: 'Zrób ponownie' }).click();
    await expect(btn).toBeVisible();
    await page.getByRole('button', { name: 'Zamknij' }).click();
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    await expect(btn).toHaveText('Udostępnij');
    // zdjęcie z galerii zastępuje płótno: zgłaszać nie ma czego
    await page.locator('dialog.scanner-dialog input[type=file]').setInputFiles({ name: 'w.png', mimeType: 'image/png', buffer: fixtureBuf('frac') });
    await expect(page.locator('.scanner-stage canvas[role=img]')).toBeVisible();
    await expect(btn).toBeHidden();
  });

  test('„Zgłoś” po stuknięciu w zdjęcie z „Zrób”: celownik i ramka tego odczytu, nie z „Zrób” (zgłoszenie 2026-12-12)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { photo: 'reject' });
    await openScanner(page);
    await shootAndRead(page);
    // drugi odczyt (ucięty: okno zostaje) po stuknięciu w lewą część wzoru
    await page.evaluate(() => { MATM0_OCR.read = async () => ({ latex: 'x', expr: 'x', uncertain: true, cut: true, ms: 1 }); });
    const fr = await page.locator('.scanner-frame').boundingBox();
    await page.mouse.click(fr.x + fr.width * 0.2, fr.y + fr.height / 2);
    const btn = page.locator('.scanner-report');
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
    expect(meta.read).toMatchObject({ latex: 'x' });
    expect(meta.aim.x).toBeLessThan(meta.frameBefore.x + meta.frameBefore.w / 2 - 0.05); // stuknięcie, nie środek ramki podglądu
    expect(meta.box && meta.box.w).toBeGreaterThan(0.1); // ramka wzoru z tego stuknięcia
  });

  for (const [photo, want] of [['same', 1280], ['reject', 640], ['other', 640]]) {
    test(`„Zrób” z takePhoto (${photo}): ${want === 640 ? 'zostaje klatka podglądu' : 'odczyt ze zdjęcia w pełnej rozdzielczości'}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
      await page.addInitScript(fakeCamera, { photo });
      await openScanner(page);
      const r = await shootAndRead(page);
      expect(r.canvas).toBe(want);
      // ten sam wzór ze środka: wycinek rośnie razem z rozdzielczością, proporcje bez zmian
      expect(r.seen.w).toBeGreaterThan(want === 1280 ? 300 : 150);
      expect(r.seen.w).toBeLessThan(want === 1280 ? 600 : 300);
      expect(r.seen.w / r.seen.h).toBeGreaterThan(2.5);
    });
  }

  // zdjęcie z „Zrób” koduje się po zamknięciu okna; tu trzymamy je, aż test powie
  for (const reopen of [false, true]) test(`„Zrób”, niepewny odczyt: „Pokaż zdjęcie” dochodzi po zapisie zdjęcia, ${reopen ? 'także gdy skaner otwarto ponownie wcześniej' : 'także do otwartego dymka'}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, {});
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      MATM0_OCR.read = async () => ({ latex: 'x', expr: '125+37', uncertain: true, check: 'weak', ms: 1 });
      const orig = HTMLCanvasElement.prototype.toBlob;
      window.__held = [];
      HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { orig.call(this, (b) => window.__held.push(() => cb(b)), ...a); };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    const badge = page.locator('#calcDoubt'), buttons = page.getByRole('dialog', { name: 'Niepewny odczyt' }).getByRole('button'), dlg = page.locator('dialog.scanner-dialog');
    await expect(badge).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.__held.length)).toBeGreaterThan(0);
    const release = () => page.evaluate(() => window.__held.splice(0).forEach((f) => f()));
    if (reopen) {
      await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
      await expect(dlg).toBeVisible();
      await release();
      await page.keyboard.press('Escape');
      await expect(dlg).toBeHidden();
      await badge.click();
    } else {
      await badge.click();
      await expect(buttons).toHaveText(['Jest dobrze']);
      await release();
    }
    await expect(buttons).toHaveText(['Pokaż zdjęcie', 'Jest dobrze']);
    await buttons.first().click();
    await expect(dlg).toBeVisible();
    await expect(page.locator('.scanner-frame')).toBeVisible();
  });

  // słaby aparat (Samsung M21): obraz stoi, ale nie dochodzi do progu ostrości — ramka i tak ma pokazać, że widzi wzór pod krzyżykiem
  test('lekko nieostry, nieruchomy obraz: podpowiedź „Nieostro” i ramka dociąga się do wzoru', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(fakeCamera, { auto: true, blur: 1.5, ink: '#808080' }); // blurScore szerokiej ramki ~67: między BLUR_SNAP a BLUR_MIN
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => { MATM0_OCR.read = async () => ({ latex: '', error: 'brak', ms: 1 }); });
    await expect(page.locator('.scanner-hint')).toHaveText('Nieostro — odsuń trochę telefon', { timeout: 5000 });
    // wzór 220/640 = 0.34; potem ostrość liczona już na ciasnej ramce (bez marginesu), więc odczyt może ruszyć — to poprawne
    await expect.poll(() => page.evaluate(() => MATM0_SCANNER._frame().w), { timeout: 5000 }).toBeLessThan(0.5);
  });

  // bardzo rozmyty podgląd (M21, zrzut 2026-12-02): rozlany tusz dawał złą ramkę, a „Zrób” jej ufał — ramka stoi, „Zrób” szuka na zdjęciu
  test('bardzo rozmyty obraz: ramka nie skacze; „Zrób” szuka wzoru na zdjęciu', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(fakeCamera, { auto: true, blur: 6, photo: 'same' });
    await openScanner(page);
    await expect(page.locator('.scanner-hint')).toHaveText('Nieostro — odsuń trochę telefon', { timeout: 6000 });
    // pauza celowa: dwa pomiary ostrości (co ~0,8 s) — czas jest przedmiotem testu
    await page.waitForTimeout(1700); // dwa pomiary ostrości
    expect((await page.evaluate(() => MATM0_SCANNER._frame())).w).toBeGreaterThan(0.7); // domyślna ramka
    const r = await shootAndRead(page); // zdjęcie z atrapy jest ostre: ramka dociągnięta na nim
    expect(r.canvas).toBe(1280);
    const f = await page.evaluate(() => MATM0_SCANNER._frame());
    expect(f.w).toBeGreaterThan(0.28); expect(f.w).toBeLessThan(0.45);
  });

  // regresja v1.06.64 (Samsung M21): przełączanie focusMode restartowało autofokus i podgląd nigdy się nie wyostrzał
  test('rozmyty obraz, aparat z focusMode: podgląd nie rusza ustawień ostrości', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { auto: true, blur: 6, caps: { focusMode: ['continuous', 'single-shot'] } });
    await openScanner(page);
    await expect(page.locator('.scanner-hint')).toHaveText('Nieostro — odsuń trochę telefon', { timeout: 6000 });
    // pauza celowa: dawniej prośba szła co 3 s — sprawdzamy, że przez 3,5 s nie poszła
    await page.waitForTimeout(3500); // dawniej prośba szła co 3 s
    expect(await page.evaluate(() => window.__applied.length)).toBe(0);
  });

  // v1.07.87: wieloobiektywowy iPhone (zoom=0.5–10) startuje na 1,5× (główny obiektyw bez makro), przycisk przełącza 1,5× → 2× → 1×
  test('zoom aparatu (0.5–10): startuje na 1,5× i przełącza 1,5× → 2× → 1×', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { caps: { zoom: { min: 0.5, max: 10 } } });
    await openScanner(page);
    const zbtn = page.locator('.scanner-zoom');
    await expect(zbtn).toBeVisible();
    await expect(zbtn).toHaveText('1,5×');
    await expect.poll(() => page.evaluate(() => window.__applied.map((c) => c.advanced && c.advanced[0] && c.advanced[0].zoom))).toEqual([1.5]);
    await zbtn.click();
    await expect(zbtn).toHaveText('2×');
    await zbtn.click();
    await expect(zbtn).toHaveText('1×');
    await expect.poll(() => page.evaluate(() => window.__applied.map((c) => c.advanced && c.advanced[0] && c.advanced[0].zoom))).toEqual([1.5, 2, 1]);
  });

  // v1.07.89: po dociągnięciu ramki w „Łap sam” wzór lekko się przesuwa przed kliknięciem „Zrób” —
  // shoot() przelicza ramkę bezpośrednio na wybranej zamrożonej klatce zamiast ufać starej snapRect.
  test('„Zrób” przelicza ramkę na wybranej klatce po przesunięciu wzoru', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'pionowa scena telefonu/tabletu pokazuje tylko wąski pas klatki');
    await page.addInitScript(() => {
      localStorage.setItem('matm0_settings', JSON.stringify({ scannerAuto: true, scannerAutoDefaultV2: true }));
      window.__dx = 0;
      let models; Object.defineProperty(window, 'MATM0_MODELS', { configurable: true, get: () => models, set: (x) => { if (x) { x.status = () => Promise.resolve({ ready: true }); } models = x; } });
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
        const draw = () => {
          g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
          g.fillStyle = '#000';
          const x0 = 210 + window.__dx;
          for (let x = x0; x < x0 + 220; x += 6) g.fillRect(x, 152, 2, 56);
          g.fillRect(x0, 179, 220, 2);
        };
        draw(); setInterval(draw, 80);
        return c.captureStream(15);
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__seen = null;
      MATM0_OCR.read = async (img) => { window.__seen = { w: img.width, h: img.height }; return { latex: '', error: 'brak', ms: 1 }; };
    });
    // czekamy, aż „Łap sam” dociągnie ramkę do wzoru w pozycji początkowej (x ≈ 210/640 = 0.328)
    await expect.poll(() => page.evaluate(() => MATM0_SCANNER._frame().w), { timeout: 4000 }).toBeLessThan(0.5);
    const before = await page.evaluate(() => MATM0_SCANNER._frame());
    // przesuwamy wzór w lewo o 60 px (~0.094 szerokości) i od razu klikamy „Zrób”
    await page.evaluate(() => { window.__seen = null; window.__dx = -60; });
    // pauza celowa: 2 klatki strumienia (rysowanie co 80 ms) w nowej pozycji — czas źródła obrazu jest przedmiotem testu
    await page.waitForTimeout(160); // 2 klatki strumienia w nowej pozycji
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    // nie „jakikolwiek odczyt”: „Łap sam” czyta w tle i jego spóźniony odczyt sprzed „Zrób” bywał brany za odczyt zdjęcia
    // (test padał 4/10). Czekamy na stan po „Zrób”: zdjęcie stoi, a ramka siedzi na wzorze w nowej pozycji.
    await expect(page.getByRole('button', { name: 'Zrób ponownie' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => MATM0_SCANNER._frame().x)).toBeLessThan(before.x - 0.05);
    await expect.poll(() => page.evaluate(() => window.__seen)).not.toBeNull();
    const after = await page.evaluate(() => MATM0_SCANNER._frame());
    expect(after.w).toBeGreaterThan(0.28); expect(after.w).toBeLessThan(0.45);
  });

  test('celownik nad górnym wzorem w dwuwierszowej ramce przekazuje aimY < 0.35 do OCR', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(fakeCamera, { photo: 'reject' });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await page.evaluate(() => {
      window.__opt = null;
      // Atrapa: wykrywanie złapało wysoki blok od y=0.45 do y=0.85, a celownik był w środku klatki (y=0.50 -> aimY ≈ 0.125)
      const origFind = MATM0_FIMG.findFormulaAt;
      MATM0_FIMG.findFormulaAt = (img) => ({ x: Math.round(img.width * 0.2), y: Math.round(img.height * 0.42), w: Math.round(img.width * 0.6), h: Math.round(img.height * 0.52) });
      MATM0_OCR.read = async (_img, opt) => {
        MATM0_FIMG.findFormulaAt = origFind;
        window.__opt = opt;
        return { latex: '', error: 'brak', ms: 1 };
      };
    });
    await page.getByRole('button', { name: 'Zrób', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.__opt)).not.toBeNull();
    const opt = await page.evaluate(() => window.__opt);
    expect(typeof opt.aimY).toBe('number');
    expect(opt.aimY).toBeLessThan(0.35);
    expect(opt.aimY).toBeGreaterThanOrEqual(0);
  });

  test('iOS (zoom 0.5–10): pojedynczy tylny obiektyw na 1,5×, przycisk Makro przełącza na ultraszeroki 1× i wraca', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15' });
      window.__gumCalls = [];
      window.__tracks = [];
      const mkStream = (id, label, zmin) => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
        const s = c.captureStream(10), t = s.getVideoTracks()[0];
        Object.defineProperty(t, 'label', { get: () => label });
        t.getSettings = () => ({ deviceId: id, width: 640, height: 360 });
        t.getCapabilities = () => ({ zoom: { min: zmin, max: 10 }, torch: true, facingMode: ['environment'] });
        t.applyConstraints = async () => {};
        window.__tracks.push({ id, track: t });
        return s;
      };
      navigator.mediaDevices.getUserMedia = async (c) => {
        const id = c && c.video && c.video.deviceId && c.video.deviceId.exact;
        window.__gumCalls.push(id || 'env');
        if (id === 'back-wide') return mkStream('back-wide', 'Tylny aparat', 1);
        if (id === 'back-ultra') return mkStream('back-ultra', 'Tylny aparat ultraszerokokątny', 1);
        return mkStream('back-triple', 'Potrójny tylny aparat', 0.5);
      };
      navigator.mediaDevices.enumerateDevices = async () => [
        { kind: 'videoinput', deviceId: 'front', label: 'Przedni aparat' },
        { kind: 'videoinput', deviceId: 'back-triple', label: 'Potrójny tylny aparat' },
        { kind: 'videoinput', deviceId: 'back-ultra', label: 'Tylny aparat ultraszerokokątny' },
        { kind: 'videoinput', deviceId: 'back-tele', label: 'Tylny aparat z teleobiektywem' },
        { kind: 'videoinput', deviceId: 'back-wide', label: 'Tylny aparat' },
      ];
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(page.locator('.scanner-zoom')).toHaveText('1,5×');
    const macro = page.locator('.scanner-macro');
    await expect(macro).toBeVisible();
    await expect(macro).toHaveAttribute('aria-pressed', 'false');
    const mb = await macro.boundingBox();
    const zb = await page.locator('.scanner-zoom').boundingBox();
    const tb = await page.locator('.scanner-torch').boundingBox();
    expect(mb && mb.height).toBeGreaterThanOrEqual(44);
    expect(mb && mb.width).toBeGreaterThanOrEqual(44);
    expect(zb && mb && zb.x + zb.width).toBeLessThan(mb.x);
    expect(mb && tb && mb.x + mb.width).toBeLessThan(tb.x);
    const st1 = await page.evaluate(() => ({
      calls: window.__gumCalls,
      stoppedTriple: window.__tracks.find((x) => x.id === 'back-triple')?.track.readyState,
      liveWide: window.__tracks.find((x) => x.id === 'back-wide')?.track.readyState,
    }));
    expect(st1.calls).toEqual(['env', 'back-wide']);
    expect(st1.stoppedTriple).toBe('ended');
    expect(st1.liveWide).toBe('live');

    // Włączenie Makro: przełącza na fizyczny ultraszerokokątny 1×
    await macro.click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(macro).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.scanner-zoom')).toHaveText('1×');
    expect(await page.evaluate(() => window.__gumCalls)).toEqual(['env', 'back-wide', 'back-ultra']);

    // Wyłączenie Makro: wraca na główny 1,5×
    await macro.click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(macro).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.scanner-zoom')).toHaveText('1,5×');
    expect(await page.evaluate(() => window.__gumCalls)).toEqual(['env', 'back-wide', 'back-ultra', 'back-wide']);

    // Zamknięcie i ponowne otwarcie: pamięta back-wide i zaczyna z wyłączonym Makro
    await page.getByRole('button', { name: 'Zamknij' }).click();
    await page.getByRole('button', { name: 'Odczytaj wzór ze zdjęcia' }).click();
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(macro).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.scanner-zoom')).toHaveText('1,5×');
    expect(await page.evaluate(() => window.__gumCalls)).toEqual(['env', 'back-wide', 'back-ultra', 'back-wide', 'back-wide']);
  });

  test('zoom startowy 1,5× (bez pojedynczego obiektywu): kończy się przed pokazaniem podglądu', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'jedna przeglądarka wystarczy');
    await page.addInitScript(() => {
      window.__events = [];
      navigator.mediaDevices.getUserMedia = async () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 360);
        const s = c.captureStream(10), t = s.getVideoTracks()[0];
        t.getCapabilities = () => ({ zoom: { min: 0.5, max: 10 } });
        t.applyConstraints = async () => {
          const prev = document.querySelector('.scanner-preview');
          window.__events.push({ at: 'applyZoom-start', previewHidden: prev ? prev.hidden : true });
          await new Promise((r) => setTimeout(r, 120));
          window.__events.push({ at: 'applyZoom-done', previewHidden: prev ? prev.hidden : true });
        };
        return s;
      };
    });
    await openScanner(page);
    await expect(page.getByRole('button', { name: 'Zrób', exact: true })).toBeEnabled();
    await expect(page.locator('.scanner-preview')).toBeVisible();
    const ev = await page.evaluate(() => window.__events);
    expect(ev).toEqual([
      { at: 'applyZoom-start', previewHidden: true },
      { at: 'applyZoom-done', previewHidden: true },
    ]);
  });
});
