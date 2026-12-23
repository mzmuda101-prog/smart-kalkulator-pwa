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
    await page.locator('#calcExpr').fill('0.5*sin(' + '1234567890'.repeat(3));
    await page.locator('#calcGrid .calc-btn', { hasText: '7' }).first().click();
    await expect(page.locator('#toast.show')).toContainText('najwyżej 30 cyfr');
    // przez cały czas wysuwania, nie tylko na końcu
    for (let i = 0; i < 4; i++) { expect(await covered(page)).toEqual([]); await page.waitForTimeout(80); }
    const box = await page.locator('#toast').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  });

  test(`dymek o za długim działaniu nie zasłania wyniku ani klawiszy (${width} px)`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy telefonu');
    await page.setViewportSize(width === 320 ? { width, height: 568 } : { width, height: 844 });
    await NP.waitAppReady(page);
    await page.locator('#calcExpr').fill('1+'.repeat(130) + '1');
    await expect(page.locator('#toast.show')).toContainText('240 znaków');
    for (let i = 0; i < 4; i++) { expect(await covered(page)).toEqual([]); await page.waitForTimeout(80); }
  });

  test(`dymek z „Cofnij” nie przejmuje motywu i Ustawień, a po przejściu do Notatnika schodzi na dół (${width} px)`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'kontrakt dotyczy telefonu');
    await page.setViewportSize(width === 320 ? { width, height: 568 } : { width, height: 844 });
    await NP.waitAppReady(page);
    await page.locator('#calcExpr').fill('1234567+7654321');
    await page.locator('#calcExpr').blur(); // „Cofnij” po AC jest tylko bez klawiatury systemowej
    await page.locator('#calcGrid .calc-btn', { hasText: 'AC' }).first().click();
    const undo = page.locator('#toast.show .toast-action');
    await expect(undo).toBeVisible();
    await settle(page);
    expect(await covered(page)).toEqual([]);
    // cała powierzchnia przycisków nagłówka należy do nich
    const stolen = await page.evaluate(() => ['themeToggleBtn', 'settingsBtn'].filter((id) => {
      const el = document.getElementById(id), b = el.getBoundingClientRect();
      return [[0.05, 0.5], [0.5, 0.5], [0.95, 0.5], [0.5, 0.1], [0.5, 0.9]].some(([x, y]) => !el.contains(document.elementFromPoint(b.left + b.width * x, b.top + b.height * y)));
    }));
    expect(stolen).toEqual([]);
    // tekst dymka przepuszcza stuknięcie
    expect(await page.evaluate(() => { const b = document.querySelector('.toast-msg').getBoundingClientRect(); return !!document.elementFromPoint(b.left + 8, b.top + b.height / 2).closest('#toast'); })).toBe(false);

    await page.locator('.bottom-nav-btn', { hasText: 'Notatki' }).click();
    await expect(page.locator('body')).toHaveClass(/notepad-open/);
    const gap = () => page.evaluate(() => document.getElementById('bottomNav').getBoundingClientRect().top - document.getElementById('toast').getBoundingClientRect().bottom);
    await expect.poll(gap).toBeGreaterThanOrEqual(12);
    expect(await gap()).toBeLessThanOrEqual(24);
    await undo.click();
    await page.locator('.bottom-nav-btn', { hasText: 'Licz' }).click();
    await expect(page.locator('#calcExpr')).toHaveValue('1234567+7654321');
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
