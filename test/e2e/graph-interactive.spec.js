// Paczka B: interaktywne wykresy 2D (Komenda) — trace (x; f(x)), punkty szczególne i dziury,
// suwaki parametrów na żądanie, nierówności y < f(x), dziedziny {a<=x<=b}, siatka π/2 i eksport PNG/SVG.
// Uruchom: npx playwright test test/e2e/graph-interactive.spec.js
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const H = require('./calc-ui.helpers');

async function openKomenda(page) {
  await H.waitAppReady(page);
  const topTab = page.locator('.tab-btn[data-tab="komenda"]');
  if (await topTab.isVisible()) {
    await topTab.click();
  } else {
    await page.locator('#bottomNav .bottom-nav-btn[data-nav="tools"]').click();
    await page.locator('#toolsSheet .tools-sheet-item[data-tab="komenda"]').click();
  }
  await page.waitForFunction(() => !!window.MATM0_GRAPH_ENGINE);
  const cmd = page.locator('#graphCommand');
  if (!(await cmd.isVisible())) await page.locator('#komendaInputCard > summary').click();
  return cmd;
}

async function runCmd(page, text) {
  const cmd = page.locator('#graphCommand');
  await cmd.fill(text);
  await page.locator('#graphDrawBtn').click();
  await settle(page);
  await page.locator('#graphCanvas').scrollIntoViewIfNeeded();
}

test('suwaki parametrów: ukryte dla sin(x), pokazane dla a*sin(b*x + c), edycja wartości i animacja ▶', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'główny test UI suwaków');
  await openKomenda(page);

  await runCmd(page, 'sin(x)');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  await expect(page.locator('#graphSliders')).toBeHidden();

  await runCmd(page, 'a*sin(b*x + c)');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  await expect(page.locator('#graphSliders')).toBeVisible();
  await expect(page.locator('#graphSliders .graph-slider-row')).toHaveCount(3);

  const firstRow = page.locator('#graphSliders .graph-slider-row').first();
  await firstRow.locator('button.graph-slider-val').click();
  const numInput = firstRow.locator('input.graph-slider-val');
  await numInput.fill('3.5');
  await numInput.press('Enter');
  await expect(firstRow.locator('button.graph-slider-val')).toContainText('a = 3,5');

  // Edycja wartością symboliczną „pi/2”
  await firstRow.locator('button.graph-slider-val').click();
  const symInput = firstRow.locator('input.graph-slider-val');
  await symInput.fill('pi/2');
  await symInput.press('Enter');
  await expect(firstRow.locator('button.graph-slider-val')).toContainText('a = 1,57');

  const playBtn = firstRow.locator('.graph-slider-play');
  await playBtn.click();
  await expect(playBtn).toHaveClass(/is-playing/);
  await page.locator('.tab-btn[data-tab="calculator"]').click();
  // pauza celowa: szybkie przełączenie kart w trakcie odtwarzania — krótki odstęp jest scenariuszem
  await page.waitForTimeout(80);
  await page.locator('.tab-btn[data-tab="komenda"]').click();
  await expect(playBtn).not.toHaveClass(/is-playing/);
});

test('nierówności y < x^2 - 1, półpłaszczyzna x >= 2 i dziedzina {0 <= x <= 2*pi}', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'kontrakt płótna');
  await openKomenda(page);

  // 1. Nierówność y < x^2 - 1 cieniuje wnętrze poniżej krzywej w oknie [-10, 10]
  await runCmd(page, 'y < x^2 - 1');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  await expect(page.locator('#graphResult')).toContainText('y < x^2 - 1');
  const hasShade = await page.evaluate(() => {
    const c = document.getElementById('graphCanvas');
    const ctx = c.getContext('2d');
    const px = Math.round(c.width * 0.5);
    const py = Math.round(c.height * 0.72); // (0, -5) leży poniżej paraboli y = x^2 - 1
    const d = ctx.getImageData(px - 2, py - 2, 4, 4).data;
    return d[2] > d[0] + 15;
  });
  expect(hasShade).toBe(true);

  // 2. Ograniczenie dziedziny sin(x) {0 <= x <= 2*pi}: lewa część x < 0 ma 0 niebieskich pikseli krzywej
  await runCmd(page, 'sin(x) {0 <= x <= 2*pi}');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  const leftCurvePixels = await page.evaluate(() => {
    const c = document.getElementById('graphCanvas');
    const ctx = c.getContext('2d');
    const x0 = Math.round(c.width * 0.12), y0 = Math.round(c.height * 0.35);
    const w = Math.round(c.width * 0.30), h = Math.round(c.height * 0.30);
    const data = ctx.getImageData(x0, y0, w, h).data;
    let hits = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] - data[i] > 90 && data[i + 2] > 170) hits++;
    return hits;
  });
  expect(leftCurvePixels).toBe(0);
});

test('trace (x; f(x)), punkty szczególne, siatka π/2 i eksport SVG', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'hover, download i toolbar');
  await openKomenda(page);

  await runCmd(page, 'x^2 - 4');
  const box = await page.locator('#graphCanvas').boundingBox();
  // Punkt (2; 0) na [-10, 10] × [-10, 10] przy GRAPH_PAD = 46 w pikselach logicznych canvasu
  const xZero = box.x + 46 + ((2 - (-10)) / 20) * (box.width - 92);
  const yZero = box.y + (box.height - 46) - ((0 - (-10)) / 20) * (box.height - 92);
  await page.mouse.move(xZero, yZero);
  const pill = page.locator('#graphTracePill');
  await expect(pill).toBeVisible();
  await expect(pill).toContainText(/Miejsce zerowe.*2;\s*0/);

  await page.mouse.click(xZero, yZero);
  await page.mouse.move(box.x + 10, box.y + 10);
  await expect(pill).toBeVisible();
  await page.mouse.click(box.x + 80, box.y + 80);
  await expect(pill).toBeHidden();

  const piBtn = page.locator('#graphPiBtn');
  await piBtn.click();
  await expect(piBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(piBtn).toHaveClass(/is-active/);

  await page.locator('#graphExportBtn').click();
  const exportMenu = page.locator('.graph-export-menu');
  await expect(exportMenu).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportMenu.locator('button', { hasText: 'Pobierz SVG' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^wizualizacja-.*\.svg$/);
});

test('mobile: brak poziomego przewijania przy przycisku π i suwakach (375px), tap na punkt otwiera trace', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'test responsywności i dotyku na telefonie');
  await openKomenda(page);

  await runCmd(page, 'x^2 - 4');
  await settle(page);
  // Tap nad (0; -4) otwiera pigułkę trace bez przewijania strony
  const box = await page.locator('#graphCanvas').boundingBox();
  const px = box.x + 46 + ((0 - (-10)) / 20) * (box.width - 92);
  const py = box.y + (box.height - 46) - ((-4 - (-10)) / 20) * (box.height - 92);
  await page.touchscreen.tap(px, py);
  await expect(page.locator('#graphTracePill')).toBeVisible();
  await expect(page.locator('#graphTracePill')).toContainText(/Minimum.*0;\s*[-−]?4/);

  await runCmd(page, 'a*x^2 - 4');
  await expect(page.locator('#graphSliders')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  // Pełny ekran na telefonie: #graphContainer zakrywa cały ekran nad nagłówkiem/nawigacją, ✕ w prawym górnym rogu
  await page.locator('#graphFsBtn').tap();
  const fsExitInfo = await page.evaluate(() => {
    const gc = document.getElementById('graphContainer');
    const btn = document.getElementById('graphFsExitBtn');
    const gr = gc.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    const cs = getComputedStyle(btn);
    const hit = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
    const topLeftHit = document.elementFromPoint(16, 16);
    const hdr = document.querySelector('.app-header');
    return {
      bodyFs: document.body.classList.contains('graph-fs-open'),
      hdrHidden: hdr ? getComputedStyle(hdr).visibility === 'hidden' : true,
      topLeftIsGraph: !!(topLeftHit && topLeftHit.closest('#graphContainer')),
      pos: cs.position,
      w: br.width,
      h: br.height,
      gcTop: gr.top,
      inView: br.right <= gr.right && br.bottom <= gr.bottom && br.top >= gr.top,
      hitOk: !!(hit && hit.closest('#graphFsExitBtn')),
    };
  });
  expect(fsExitInfo.bodyFs).toBe(true);
  expect(fsExitInfo.hdrHidden).toBe(true);
  expect(fsExitInfo.topLeftIsGraph).toBe(true);
  expect(fsExitInfo.pos).toBe('absolute');
  expect(fsExitInfo.w).toBeGreaterThanOrEqual(44);
  expect(fsExitInfo.h).toBeGreaterThanOrEqual(44);
  expect(Math.abs(fsExitInfo.gcTop)).toBeLessThanOrEqual(2);
  expect(fsExitInfo.inView).toBe(true);
  expect(fsExitInfo.hitOk).toBe(true);
  await page.locator('#graphFsExitBtn').tap();
  await expect(page.locator('#graphContainer')).not.toHaveClass(/fs-mode/);
  await expect(page.locator('body')).not.toHaveClass(/graph-fs-open/);
});

test('poprawki Komendy: y=1/2, |x|, błędy bez zawieszeń, blokada zoom/SVG na belce i otwarte pole na mobile', async ({ page }, info) => {
  if (info.project.name === 'mobile') {
    await H.waitAppReady(page);
    await page.locator('#bottomNav .bottom-nav-btn[data-nav="tools"]').click();
    await page.locator('#toolsSheet .tools-sheet-item[data-tab="komenda"]').click();
    await expect(page.locator('#graphCommand')).toBeVisible();
    return;
  }
  test.skip(info.project.name !== 'desktop', 'logika parsera i narzędzi');
  await openKomenda(page);

  await runCmd(page, 'y = 1/2');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  await expect(page.locator('#graphResult')).toContainText('f(x) = 1/2');

  await runCmd(page, 'f(x) = |x|');
  await expect(page.locator('#graphCommandError')).toHaveText('');

  await runCmd(page, 'siatka=100x100 ,, co=0x10');
  await expect(page.locator('#graphCommandError')).toContainText('większe od zera');

  await runCmd(page, 'sin(x');
  await expect(page.locator('#graphCommandError')).not.toHaveText('');

  // Belka 1D wyłącza zoom/π oraz blokuje eksport SVG
  await runCmd(page, 'x=120/4 ,, @edges');
  await expect(page.locator('#graphZoomInBtn')).toBeDisabled();
  await expect(page.locator('#graphPiBtn')).toBeDisabled();
  await page.locator('#graphExportBtn').click();
  await expect(page.locator('.graph-export-menu button', { hasText: /Pobierz SVG/ })).toBeDisabled();
});

test('Paczka C: uwikłane, parametryczne, biegunowe, eksport SVG oraz podgląd 2D w Komendzie', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pełne sprawdzenie krzywych 2D Paczki C');
  await openKomenda(page);

  await runCmd(page, 'x^2 + y^2 = 25');
  await expect(page.locator('#graphCommandError')).toHaveText('');
  await expect(page.locator('#graphCmdModeBadge')).toContainText('krzywa uwikłana');
  await expect(page.locator('#graphCmdPreview')).toBeVisible();
  await expect(page.locator('#graphCmdPreview .ML__mathit').first()).toBeVisible();

  await page.locator('#graphExportBtn').click();
  await expect(page.locator('.graph-export-menu button', { hasText: /Pobierz SVG/ })).toBeEnabled();
  await page.keyboard.press('Escape');

  await runCmd(page, '(2*cos(t); sin(t))');
  await expect(page.locator('#graphCmdModeBadge')).toContainText('krzywa parametryczna');
  await expect(page.locator('#graphResult')).toContainText('parametryczna');
  await expect(page.locator('#graphCmdPreview')).toBeVisible();

  await runCmd(page, 'r = 1 + cos(θ)');
  await expect(page.locator('#graphCmdModeBadge')).toContainText('wykres biegunowy');
  await expect(page.locator('#graphResult')).toContainText('biegunowa');
  await expect(page.locator('#graphCmdPreview')).toBeVisible();

  // Belka 1D chowa podgląd 2D
  await runCmd(page, 'x=120/4 ,, @edges');
  await expect(page.locator('#graphCmdPreview')).toBeHidden();
});
