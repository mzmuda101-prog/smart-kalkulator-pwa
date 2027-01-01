// @ts-check
// Przegląd „ludzkie oko” v1.09.90: rzeczy, które było widać gołym okiem na telefonie 320 px, 390 px i komputerze.
const { test, expect } = require('playwright/test');
const { open, put, look } = require('./dwie-linijki.helpers');

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'mobile', 'rozmiar ekranu ustawia test'); });
const box = (/** @type {import('playwright/test').Page} */ page, /** @type {string} */ sel) => page.locator(sel).first().evaluate((/** @type {Element} */ e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });

test('320 px: długi ułamek i nawias widać od początku, w dwóch linijkach', async ({ page }) => {
  await open(page, 320, 568);
  for (const v of ['(125+375)*(48-12)-(1250/5+371)', '3*(1200+350+480+275+640+125+980+415+333+218+777)', '(125+348+77*3+1250/4+999+18*24+640)/(12+34+56+78+90+123+45*2)+15']) {
    await put(page, v);
    const k = await look(page);
    expect(k.lines, v).toBe(2);
    expect(k.over, v).toBeLessThanOrEqual(0);
    expect(k.ink[0], v).toBeGreaterThanOrEqual(k.field[0]);
    expect(k.ink[3], v + ': nie wchodzi na wynik').toBeLessThanOrEqual(k.resTop + 1);
    expect(k.px, v).toBeGreaterThanOrEqual((v.startsWith('3') ? 16 : 11) - 0.01); // tylko długi ułamek schodzi poniżej 16 px
  }
});

test('320 px: komunikat „Nie rozumiem” cały, wynik nie leży na „Krokach”', async ({ page }) => {
  await open(page, 320, 568);
  await put(page, 'blabla 5');
  const txt = page.locator('.calc-suggest-text');
  await expect(txt).toHaveText('Nie rozumiem „blabla”');
  expect(await txt.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await put(page, 'H2 + O2 -> H2O');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  await expect.poll(async () => (await box(page, '#calcExplainTip')).t - (await box(page, '#calcResult')).b).toBeGreaterThanOrEqual(3);
});

test('„wykres x^2-3” w kalkulatorze: jedno stuknięcie rysuje w „Wykresy i komendy”', async ({ page }) => {
  await open(page);
  await put(page, 'wykres x^2-3');
  await page.locator('.calc-hint-chip', { hasText: 'Narysuj w „Wykresy i komendy”' }).click();
  await expect(page.locator('#panel-komenda')).toHaveClass(/active/);
  await expect(page.locator('#panel-komenda')).toContainText('f(x) = x^2-3');
  await page.locator('#komendaInputCard > summary').click();
  const podpowiedz = page.locator('#graphCmdSyntax .cs-head');
  for (const v of ['sin(x)', 'wykres sin(x)']) {
    await page.locator('#graphCommand').fill(v);
    await expect(podpowiedz, v).toHaveText('f(x)=');
  }
});

test('historia pokazuje 10/4, a nie (10)/(4)', async ({ page }) => {
  await open(page);
  await put(page, '(10)/(4)');
  await page.locator('.calc-btn[data-action="="]').click();
  await page.locator('#openHistory').click();
  await expect(page.locator('#historyDrawer')).toContainText('10/4');
  await expect(page.locator('#historyDrawer')).not.toContainText('(10)');
});

test('komputer: trzy przyciski paska w jednej grupie, „0” i wynik na tej samej prawej krawędzi, karty wykresów równe', async ({ page }) => {
  await open(page, 1440, 900);
  const b = await page.locator('.calc-workspace-bar > button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.height]; }));
  expect(b.length).toBe(3);
  expect(new Set(b.map((x) => Math.round(x[2]))).size).toBe(1);
  expect(b[0][2]).toBeGreaterThanOrEqual(40);
  expect([b[1][0] - b[0][1], b[2][0] - b[1][1]].map(Math.round)).toEqual([8, 8]);
  const edge = (await box(page, '.calc-result-row')).r;
  expect(Math.abs((await box(page, '#calcResult')).r - edge)).toBeLessThanOrEqual(1);
  await put(page, '19/12');
  await expect(page.locator('#calcCopyBtn')).toBeVisible();
  expect(Math.abs((await box(page, '#calcResult')).r - edge)).toBeLessThanOrEqual(1);
  expect((await box(page, '#calcCopyBtn')).r).toBeLessThan((await box(page, '#calcResult')).l);

  await page.locator('.tab-btn[data-tab="komenda"]').click();
  const card = (/** @type {string} */ sel) => page.locator(sel).evaluate((e) => [Math.round(e.getBoundingClientRect().top), getComputedStyle(e).borderRadius]);
  expect(await card('#komendaInputCard')).toEqual(await card('.komenda-graph-card'));
  const p = await page.locator('.panels').evaluate((e) => e.scrollHeight - e.clientHeight);
  expect(p, 'bez pustego przewijania pod kartami').toBeLessThan(100);
});

test('szeroka czcionka: wybrana zakładka widać w całości na każdej szerokości', async ({ page }) => {
  await open(page, 660, 844);
  await page.addStyleTag({ content: 'html { font-size: 24px !important } .tab-btn { font-family: Arial !important }' });
  for (const w of [640, 660, 680]) {
    await page.setViewportSize({ width: w, height: 844 });
    for (const t of ['calculator', 'constants', 'komenda']) {
      const btn = page.locator(`.tab-btn[data-tab="${t}"]`);
      await btn.evaluate((/** @type {HTMLElement} */ b) => b.click());
      await expect(btn, `${w} ${t}`).toBeInViewport({ ratio: 0.99 });
    }
  }
});
