// WebKit (silnik iPhone'a) zmniejsza obraz na canvasie bez uśredniania, jeśli imageSmoothingQuality nie jest 'high'.
// Miniatura ruchu w „łap sam” (js/scanner-auto.js thumbCtx) była przez to pełna szumu aparatu i nic się nie łapało
// (nagranie Mateusza 2026-11-30). Test: szum zmniejszony przez thumbCtx ma być wygładzony.
const { test, expect } = require('playwright/test');

test.use({ browserName: 'webkit', serviceWorkers: 'block' });

test('thumbCtx uśrednia przy zmniejszaniu (szum aparatu nie wygląda jak ruch)', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'jeden przebieg wystarczy');
  test.skip(process.platform === 'linux', 'WebKit na Linuksie (build Playwrighta) to nie Safari: ten test sprawdza zachowanie Safari (macOS/iOS), więc leci na macOS (job `webkit` w CI), a nie na ubuntu');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.addScriptTag({ url: 'js/scanner-auto.js' });
  const std = await page.evaluate(() => {
    const big = document.createElement('canvas'); big.width = 1080; big.height = 1920;
    const g = big.getContext('2d'), id = g.createImageData(1080, 1920);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 60; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    g.putImageData(id, 0, 0);
    const ctx = window.MATM0_SCAUTO.thumbCtx(64, 36);
    ctx.drawImage(big, 0, 0, 64, 36);
    const d = ctx.getImageData(0, 0, 64, 36).data; let m = 0, sq = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { m += d[i]; sq += d[i] * d[i]; n++; }
    m /= n; return Math.sqrt(sq / n - m * m);
  });
  expect(std).toBeLessThan(3); // bez 'high' w WebKit ok. 17 (jak na wejściu)
});
