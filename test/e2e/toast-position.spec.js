// ============================================================
//  DYMKI NA TELEFONIE — nie mogą zasłaniać dolnej nawigacji.
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const NP = require('./notepad-caret.helpers.js');

// Co dymek zasłania: wynik, klawisze, narzędzia i dolny pasek mają być wolne.
const covered = (page) => page.evaluate(() => {
  const t = document.getElementById('toast').getBoundingClientRect();
  return [...document.querySelectorAll('.calc-display, #calcGrid .calc-btn, .calc-tools > *, .bottom-nav-btn')]
    .filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < t.right && b.right > t.left && b.top < t.bottom && b.bottom > t.top; })
    .map((e) => e.className);
});

for (const width of [390, 320]) {
  test(`dymek w kalkulatorze nie zasłania wyniku ani klawiszy (${width} px, długi tekst)`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy telefonu');
    await page.setViewportSize(width === 320 ? { width, height: 568 } : { width, height: 844 });
    await NP.waitAppReady(page);
    await page.locator('#calcExpr').fill('0.5*sin(123456789012345');
    await page.locator('#calcGrid .calc-btn', { hasText: '7' }).first().click();
    await expect(page.locator('#toast.show')).toContainText('najwyżej 15 cyfr');
    // przez cały czas wysuwania, nie tylko na końcu
    for (let i = 0; i < 4; i++) { expect(await covered(page)).toEqual([]); await page.waitForTimeout(80); }
    const box = await page.locator('#toast').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  });
}

// Regresja z iPhone'a: pomiar pozycji przy schowanym dymku liczył też translateY
// chowania, więc pusty dymek stawał nad paskiem jako czarna pigułka.
test('schowany dymek jest niewidoczny po zmianie rozmiaru okna', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy dolnej nawigacji telefonu');
  await NP.waitAppReady(page);
  const vp = page.viewportSize();
  await page.setViewportSize({ width: vp.width, height: vp.height - 40 });
  await settle(page);
  const st = await page.evaluate(() => {
    const t = document.getElementById('toast');
    return { visibility: getComputedStyle(t).visibility, top: t.getBoundingClientRect().top,
             navTop: document.getElementById('bottomNav').getBoundingClientRect().top };
  });
  expect(st.visibility).toBe('hidden');
  expect(st.top).toBeGreaterThan(st.navTop);
});
