// ============================================================
//  Audyt testerów Etap 2B (#85, #86, #87, #89b, #91, #92):
//  - #85: iPhone landscape 844×390 (Wzory + Liczby) bez scrolla, klawisze ≥ 44 px
//  - #86: d/dt (t²·x) pokazuje notkę o stałej x na ekraniku i w Krokach
//  - #87: chipy pod wynikiem bez ucięcia; chip Pochodna zachowuje f′(x); chip Wykres od razu pokazuje wykres
//  - #89b: paleta liter abc nie zasłania pola wzoru
//  - #91: równe rozmiary etykiet na sin cos (arctg/artgh == arcsin) i √□ bez ucięcia
//  - #92: spójne, wyraźne wskaźniki wariantów (w tym ctg²)
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function open(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
}

test('#85: iPhone landscape 844×390 — ekranik i cała klawiatura Wzory mieszczą się na ekranie, klawisze ≥ 44 px', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'test układu telefonu w poziomie 844×390');
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page);

  // Przełącz na Wzory
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForTimeout(300);

  const geo = await page.evaluate(() => {
    const disp = document.querySelector('.calc-display').getBoundingClientRect();
    const grid = document.getElementById('calcGrid').getBoundingClientRect();
    const btns = [...document.querySelectorAll('#calcGrid .calc-kb-keys .calc-btn')].map((b) => b.getBoundingClientRect());
    const minBtnH = Math.min(...btns.map((r) => r.height));
    const maxBottom = Math.max(disp.bottom, grid.bottom);
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      disp: { top: disp.top, bottom: disp.bottom, left: disp.left, right: disp.right, h: disp.height },
      grid: { top: grid.top, bottom: grid.bottom, left: grid.left, right: grid.right, h: grid.height },
      minBtnH,
      maxBottom,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });

  expect(geo.overflowX, 'brak poziomego przepełnienia').toBe(false);
  expect(geo.disp.top, 'ekranik widoczny od góry (nie uciekł w ujemne Y)').toBeGreaterThanOrEqual(0);
  expect(geo.disp.bottom, 'ekranik mieści się w 390 px').toBeLessThanOrEqual(391);
  expect(geo.grid.top, 'klawiatura widoczna od góry').toBeGreaterThanOrEqual(0);
  expect(geo.grid.bottom, 'klawiatura mieści się w 390 px bez przewijania').toBeLessThanOrEqual(391);
  expect(geo.minBtnH, 'klawisze Wzory w poziomie ≥ 44 px').toBeGreaterThanOrEqual(44);

  // Działanie w poziomie nadal liczy i pokazuje wynik obok klawiatury
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^7$/ }) }).first().click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^\+$/ }) }).first().click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^5$/ }) }).first().click();
  await expect(page.locator('#calcResult')).toHaveText('12');
});

test('#86: d/dt (t²·x) pokazuje notkę o stałej x na ekraniku', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'kontrakt ekranika na telefonie');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    el.value = 'd/dt (t²·x)';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#calcResult')).toContainText('2tx');
  await expect(page.locator('#calcStepsNote')).toBeVisible();
  await expect(page.locator('#calcStepsNote')).toContainText(/x.*stał/i);
});

test('#87: chipy pod wynikiem bez ucięcia, Pochodna zachowuje f′(x), Wykres od razu pokazuje płótno', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'test na ekranie telefonu 390×844');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);

  await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    el.value = 'f(x)=x^2-4';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(700);

  // 1. Żaden chip nie jest ucięty (pełny napis mieści się w pudełku chipa, bez zgniatania flex-shrink)
  const chips = await page.evaluate(() => {
    return [...document.querySelectorAll('#calcLiveHint .calc-hint-chip')].map((c) => {
      const rg = document.createRange();
      rg.selectNodeContents(c);
      const tr = rg.getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      return {
        text: c.textContent.trim(),
        textW: tr.width,
        chipW: cr.width,
        overR: tr.right - cr.right,
      };
    });
  });
  expect(chips.map((c) => c.text)).toEqual(['Pochodna', 'Dziedzina', 'Miejsca zerowe', 'Wykres']);
  for (const ch of chips) {
    expect(ch.overR, `napis chipa "${ch.text}" ucięty`).toBeLessThanOrEqual(0.5);
    expect(ch.chipW, `chip "${ch.text}" zgnieciony`).toBeGreaterThanOrEqual(ch.textW + 8);
  }

  // 2. Chip Pochodna dla f(x)=x^2-4 zachowuje f′(x) w rysunku i liczy 2x
  await page.locator('#calcLiveHint .calc-hint-chip', { hasText: 'Pochodna' }).click();
  await expect(page.locator('#calcExpr')).toHaveValue('pochodna f(x)=x^2-4');
  await expect(page.locator('#calcFormula')).toContainText("f");
  await expect(page.locator('#calcResult')).toContainText('2x');

  // 3. Chip Wykres przenosi do Komendy i od razu pokazuje narysowany wykres w polu widzenia
  await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    el.value = 'f(x)=x^2-4';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(700);
  await page.locator('#calcLiveHint .calc-hint-chip', { hasText: 'Wykres' }).click();
  await page.waitForTimeout(300);

  const graphVis = await page.evaluate(() => {
    const panel = document.getElementById('panel-komenda');
    const cont = document.getElementById('graphContainer').getBoundingClientRect();
    const res = document.getElementById('graphResult').textContent || '';
    return {
      active: panel.classList.contains('active'),
      contTop: cont.top,
      contBottom: cont.bottom,
      vh: window.innerHeight,
      hasFn: res.includes('x^2-4'),
    };
  });
  expect(graphVis.active, 'aktywna zakładka Komenda').toBe(true);
  expect(graphVis.hasFn, 'wykres funkcji wyrenderowany').toBe(true);
  expect(graphVis.contTop, 'płótno wykresu w polu widzenia bez scrollowania').toBeLessThan(graphVis.vh - 120);
});

test('#89b: paleta liter abc otwiera się pod paskiem narzędzi i nie zasłania pola wzoru', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'test na ekranie telefonu 390×844');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForTimeout(250);

  const abc = await page.locator('.calc-kb-util-btn[data-kb-util="abc"]').boundingBox();
  await page.mouse.move(abc.x + abc.width / 2, abc.y + abc.height / 2);
  await page.mouse.down();
  await expect(page.locator('.calc-abc-pop')).toBeVisible();
  await page.mouse.up();

  const overlap = await page.evaluate(() => {
    const pop = document.querySelector('.calc-abc-pop').getBoundingClientRect();
    const disp = document.querySelector('.calc-display').getBoundingClientRect();
    return { popTop: pop.top, popBottom: pop.bottom, dispBottom: disp.bottom, vh: window.innerHeight };
  });
  expect(overlap.popTop, 'paleta liter nie nachodzi na ekranik wzoru').toBeGreaterThanOrEqual(overlap.dispBottom - 2);
  expect(overlap.popBottom, 'paleta liter mieści się w viewporcie').toBeLessThanOrEqual(overlap.vh);
});

test('#91 i #92: równe rozmiary etykiet na sin cos, √□ nieucięte, ctg ma wariant ² i wyraźny wskaźnik', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'test na ekranie telefonu 390×844');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.waitForTimeout(250);

  // #91b: √□ bez poziomego/pionowego ucięcia w przycisku
  const rootFit = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#calcGrid .calc-kb-keys .calc-btn')];
    const b = btns.find((el) => el.textContent.includes('√'));
    const br = b.getBoundingClientRect();
    const lr = b.querySelector('.calc-btn-label').getBoundingClientRect();
    return { overL: br.left - lr.left, overR: lr.right - br.right, overT: br.top - lr.top, overB: lr.bottom - br.bottom };
  });
  expect(Math.max(rootFit.overL, rootFit.overR, rootFit.overT, rootFit.overB)).toBeLessThanOrEqual(0.5);

  // #91a i #92: karta sin cos — równe rozmiary arctg/artgh vs arcsin/arsinh oraz ctg ma wariant ²
  await page.locator('.calc-kb-tab[data-kb-tab="trig"]').click();
  await page.waitForTimeout(250);
  const trigCheck = await page.evaluate(() => {
    const find = (txt) => [...document.querySelectorAll('#calcGrid .calc-kb-page[data-kb-page="trig"] .calc-btn')]
      .find((b) => b.querySelector('.calc-btn-label').textContent.trim() === txt);
    const fs = (txt) => parseFloat(getComputedStyle(find(txt).querySelector('.calc-btn-label')).fontSize);
    const ctgBtn = find('ctg');
    const ctgAlt = ctgBtn ? ctgBtn.querySelector('.calc-btn-alt') : null;
    const altOpacity = ctgAlt ? parseFloat(getComputedStyle(ctgAlt).opacity) : 0;
    return {
      arcsin: fs('arcsin'), arctg: fs('arctg'),
      arsinh: fs('arsinh'), artgh: fs('artgh'),
      ctgAltText: ctgAlt ? ctgAlt.textContent.trim() : null,
      altOpacity,
    };
  });
  expect(Math.abs(trigCheck.arctg - trigCheck.arcsin), 'arctg ma ten sam rozmiar co arcsin').toBeLessThanOrEqual(0.5);
  expect(Math.abs(trigCheck.artgh - trigCheck.arsinh), 'artgh ma ten sam rozmiar co arsinh').toBeLessThanOrEqual(0.5);
  expect(trigCheck.ctgAltText, 'ctg ma wariant ² jak sin/cos/tg').toBe('²');
  expect(trigCheck.altOpacity, 'wskaźnik wariantu dobrze widoczny (opacity >= 0.7)').toBeGreaterThanOrEqual(0.7);
});
