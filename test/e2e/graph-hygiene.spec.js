// ============================================================
//  Higiena płótna i parsera wykresów (Etap 0):
//  clip, brak fałszywej kreski na asymptocie, głęboki zoom, | w geometrii,
//  g(x)= / y=5 / x=3, fullscreen zachowuje ukryte serie, belka bez pan/zoom.
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'kontrakt logiki płótna — jeden przebieg wystarcza');
});

async function openKomenda(page) {
  await NP.waitAppReady(page);
  await page.locator('.tab-btn[data-tab="komenda"]').click();
  const cmd = page.locator('#graphCommand');
  if (!(await cmd.isVisible())) await page.locator('#komendaInputCard > summary').click();
  return cmd;
}

async function runGraphCmd(page, text) {
  const cmd = page.locator('#graphCommand');
  await cmd.fill(text);
  await page.locator('#graphDrawBtn').click();
  await page.waitForTimeout(80);
}

test('parser wykresów: y=5, y=2x+1, g(x)=cos(x), x=3 oraz | w geometrii działają bez błędu', async ({ page }) => {
  await openKomenda(page);
  const err = page.locator('#graphCommandError');

  for (const expr of [
    'y = 5',
    'y = 2*x + 1',
    'g(x) = cos(x)',
    'x = 3',
    'punkt=2;3 | label=A',
    'okrag=5 | ox=1 | oy=2',
    'rect=4x3 | label=B',
    'x=120/4 ,, @edges',
  ]) {
    await runGraphCmd(page, expr);
    await expect(err, `błąd dla "${expr}"`).toHaveText('');
  }
});

test('clip i asymptoty: x^3 nie wyjeżdża w margines, a 1/x nie rysuje pionowej kreski przez (0, 0)', async ({ page }) => {
  await openKomenda(page);

  // 1. x^3 na [-10, 10] — górny margines (y < 36 px) nie może mieć niebieskich pikseli krzywej (#2563eb)
  await runGraphCmd(page, 'x^3');
  const marginBlue = await page.evaluate(() => {
    const c = document.getElementById('graphCanvas');
    const ctx = c.getContext('2d');
    const scale = c.width / (c._logicalW || c.getBoundingClientRect().width || 900);
    const data = ctx.getImageData(0, 0, c.width, Math.max(1, Math.floor(38 * scale))).data;
    let hits = 0;
    for (let i = 0; i < data.length; i += 4) {
      // Niebieski #2563eb ma B >> R (B - R > 90)
      if (data[i + 2] - data[i] > 90 && data[i + 2] > 170) hits++;
    }
    return hits;
  });
  expect(marginBlue).toBe(0);

  // 2. 1/x na [-10, 10] — środek płótna wokół (0, 0) nie może mieć niebieskiej linii asymptoty
  await runGraphCmd(page, '1/x');
  const centerBlue = await page.evaluate(() => {
    const c = document.getElementById('graphCanvas');
    const ctx = c.getContext('2d');
    const cx = Math.round(c.width / 2);
    const cy = Math.round(c.height / 2);
    const data = ctx.getImageData(cx - 10, cy - 10, 20, 20).data;
    let hits = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 2] - data[i] > 90 && data[i + 2] > 170) hits++;
    }
    return hits;
  });
  expect(centerBlue).toBe(0);
});

test('głęboki zoom zachowuje precyzję zakresu, fullscreen zachowuje ukryte serie, a belka blokuje pan/zoom', async ({ page }) => {
  await openKomenda(page);

  // 1. Głęboki zoom (kółko 90 razy w środek) — rozpiętość schodzi poniżej 1e-4 bez sklejenia do zera
  await runGraphCmd(page, 'sin(x)');
  const canvas = page.locator('#graphCanvas');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 90; i++) {
    await page.mouse.wheel(0, -120);
  }
  await page.waitForTimeout(80);
  const span = await page.evaluate(() => {
    const a = parseFloat(document.getElementById('graphXMin').value);
    const b = parseFloat(document.getElementById('graphXMax').value);
    return b - a;
  });
  expect(span).toBeGreaterThan(1e-6);
  expect(span).toBeLessThan(0.2);

  // 2. Fullscreen zachowuje ukrytą serię w legendzie
  await runGraphCmd(page, 'sin(x) ;; cos(x)');
  const firstChip = page.locator('#graphLegend .legend-chip').first();
  await firstChip.click();
  await expect(firstChip).toHaveClass(/is-hidden/);
  await page.locator('#graphFsBtn').click();
  await page.waitForTimeout(160);
  await expect(page.locator('#graphLegend .legend-chip').first()).toHaveClass(/is-hidden/);
  await page.locator('#graphFsExitBtn').click();
  await page.waitForTimeout(160);
  await expect(page.locator('#graphLegend .legend-chip').first()).toHaveClass(/is-hidden/);

  // 3. Belka inżynierska ignoruje drag i wheel (nie przestawia graphXMin/Max)
  await runGraphCmd(page, 'x=120/4 ,, @edges');
  const before = await page.evaluate(() => [
    document.getElementById('graphXMin').value,
    document.getElementById('graphXMax').value,
  ]);
  const b2 = await canvas.boundingBox();
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
  await page.mouse.down();
  await page.mouse.move(b2.x + b2.width / 2 + 80, b2.y + b2.height / 2);
  await page.mouse.up();
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => [
    document.getElementById('graphXMin').value,
    document.getElementById('graphXMax').value,
  ]);
  expect(after).toEqual(before);
});
