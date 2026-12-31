// ============================================================
//  RYSUNEK WZORU (spec 5.9, etap 1): wzór w wierszu wyniku jak na kartce
//  — pojawia się dla wzorów, nie dla prostych działań i pieniędzy,
//  — nie zmienia układu (wynik się nie zawija, klawisze się nie ruszają).
// ============================================================
const { test, expect } = require('playwright/test');
const { settle, waitLoupeOpen } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });

async function type(page, q) {
  await page.locator('#calcExpr').fill(q);
  await settle(page);
}
const formula = (page) => page.locator('#calcFormula');

test('wzór i proste działanie rysowane, pieniądze bez rysunku', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim x→0 sin x/x');
  await expect(formula(page)).toBeVisible();
  await expect(formula(page).locator('.ML__latex, .ML__base').first()).toBeAttached();
  await expect(formula(page)).toHaveAttribute('aria-hidden', 'true'); // ten sam zapis co pole — czytnik nie czyta dwa razy
  // 2026-12-09: w polu cała matma jest rysunkiem (2+2 też) — tekstem zostają pieniądze, zdania i puste pole
  await type(page, '2+2');
  await expect(formula(page)).toBeVisible();
  for (const q of ['100 zł + 23% vat', '']) {
    await type(page, q);
    await expect(formula(page)).toBeHidden();
  }
});

const geoOf = (page) => page.evaluate(() => {
  const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; };
  return { disp: r('.card .calc-display'), grid: r('#calcGrid'), wrap: document.querySelector('.card .calc-display').classList.contains('calc-result-wrap'), sw: document.documentElement.scrollWidth, iw: innerWidth };
});
const roomMax = (page) => page.evaluate(() => innerWidth >= 640 || innerHeight < 700 ? 0 : innerHeight >= 780 ? 56 : 40);
// wzorzec układu: ten sam zapis bez rysunku
async function bezRysunku(page, q) {
  await type(page, q);
  await page.evaluate(() => { window.MATM0_TEX = null; });
  await type(page, q + ' ');
  await settle(page);
  const g = await geoOf(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  return g;
}

test('płaski wzór nie zmienia układu: wynik bez zawijania, klawisze w miejscu', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  const q = 'lim n→∞ (2n+1)/(6n+5)';
  const bez = await bezRysunku(page, q);
  await type(page, q + ' ');
  await expect(formula(page)).toBeVisible();
  await settle(page);
  const z = await geoOf(page);
  expect(z.wrap).toBe(false);
  expect(z.disp).toEqual(bez.disp);
  expect(z.grid).toEqual(bez.grid);
  expect(z.sw).toBeLessThanOrEqual(z.iw);
});

test('wysoki wzór: okienko stałe (od v1.06.64 jedna wersja), rysunek bez zmniejszania', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  if (await roomMax(page) === 0) test.skip(); // tablet, komputer, niski telefon — bez dopłaty miejsca
  const q = 'lim n→∞ ((5n+7)/(5n-8))^n';
  const bez = await bezRysunku(page, q);
  await type(page, q + ' ');
  await expect(formula(page)).toBeVisible();
  await settle(page);
  const z = await geoOf(page);
  expect(z.disp).toEqual(bez.disp); // okienko nie rośnie ani nie skacze przy wzorze
  expect(z.grid).toEqual(bez.grid);
  expect(z.wrap).toBe(false);
  expect(z.sw).toBeLessThanOrEqual(z.iw);
  await expect(page.locator('#calcResult')).toHaveText('e³');
  const scale = await page.locator('.calc-formula-ink').evaluate(el => +getComputedStyle(el).getPropertyValue('--fx-scale'));
  if (await page.evaluate(() => innerWidth < 640)) expect(scale).toBeGreaterThanOrEqual(0.95); // dopłata miejsca mieści rysunek
  // rysunek kończy się przed wynikiem, a „Kroki” stoi spłaszczone pod wynikiem po prawej (bez nachodzenia)
  const [f, res, row, tip, disp] = await Promise.all([
    formula(page).boundingBox(),
    page.locator('#calcResult').boundingBox(),
    page.locator('.calc-result-row').boundingBox(),
    page.locator('#calcExplainTip').boundingBox(),
    page.locator('.calc-display').boundingBox(),
  ]);
  expect(f.y + f.height).toBeLessThanOrEqual(res.y + 1); // A1: rysunek nad wynikiem, nie obok
  expect(tip.y).toBeGreaterThanOrEqual(res.y + res.height - 2);
  expect(tip.y + tip.height).toBeLessThanOrEqual(disp.y + disp.height + 1);
  expect(Math.abs((tip.x + tip.width) - (row.x + row.width))).toBeLessThanOrEqual(4);
  // wzór usunięty → okienko to samo
  await type(page, '2+2');
  await settle(page);
  expect((await geoOf(page)).disp[1]).toBe(bez.disp[1]);
});

test('pusty ekran z miejscem na wzór: przykłady w dwóch rzędach, nic nie ucięte', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  if (await page.evaluate(() => innerWidth >= 1024)) test.skip(); // komputer ma panel „Spróbuj”
  if (await roomMax(page) < 40) test.skip(); // niski ekran: mało miejsca, jeden przewijany rząd (jak dawniej)
  await type(page, '');
  await settle(page);
  const r = await page.evaluate(() => {
    const st = document.querySelector('#calcStart'), b = st.getBoundingClientRect();
    const chips = [...st.querySelectorAll('.calc-start-chip')].map(c => c.getBoundingClientRect()).filter(c => c.top < b.bottom - 0.5);
    return { rows: new Set(chips.map(c => Math.round(c.top))).size, cut: chips.filter(c => c.bottom > b.bottom + 0.5 || c.right > b.right + 0.5).length };
  });
  expect(r.rows).toBe(2);
  expect(r.cut).toBe(0);
});

// ===== A1 „Kartka” (spec 2026-12-02-ekranik-kartka): jeden zapis od lewej, rysunek w miejscu pola =====
const isDrawn = (page) => page.evaluate(() => document.querySelector('#panel-calculator .calc-display').classList.contains('is-drawn'));
// lim n→∞ to wariant pod przytrzymaniem klawisza lim_{x→□} na karcie Analiza (układ K1)
async function limNInf(page, k) {
  const b = await k('lim_{x→□}').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const o = page.locator('.calc-alt-opt', { hasText: /n→∞/ });
  await o.waitFor();
  const ob = await o.boundingBox();
  await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2, { steps: 4 });
  await page.mouse.up();
}

async function focusEnd(page) {
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('select')); });
  await settle(page);
}

test('A1: przy wzorze widać jeden zapis (pole przezroczyste, rysunek w jego miejscu)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim n→∞ ((5n+7)/(5n-8))^n');
  await expect(formula(page)).toBeVisible();
  await focusEnd(page);
  expect(await isDrawn(page)).toBe(true);
  const r = await page.evaluate(() => {
    const ex = document.getElementById('calcExpr'), f = document.getElementById('calcFormula');
    const ink = f.querySelector('.calc-formula-ink').getBoundingClientRect(), wrap = ex.parentElement.getBoundingClientRect();
    const res = document.getElementById('calcResult').getBoundingClientRect(), row = document.querySelector('.calc-result-row').getBoundingClientRect();
    return { color: getComputedStyle(ex).color, inWrap: f.parentElement === ex.parentElement, inkLeft: ink.left - wrap.left, resRight: res.left + res.width / 2 > row.left + row.width / 2 };
  });
  expect(r.color).toMatch(/rgba\(.*,\s*0\)|transparent/);
  expect(r.inWrap).toBe(true);
  expect(r.inkLeft).toBeLessThanOrEqual(8); // lewy margines 6 px na widoczną kreskę na poz. 0 i poświatę aktywnego klocka
  expect(r.resRight).toBe(true); // wynik po prawej (na szerokich ekranach obok stoi jeszcze „Kopiuj”)
  await expect(page.locator('#calcResult')).toHaveText('e³');
});

test('A1: przełączanie tekst ↔ rysunek nie zmienia wysokości ekranika ani klawiszy', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '2+2'); await settle(page);
  const a = await geoOf(page);
  await type(page, 'sqrt(2)'); await expect(formula(page)).toBeVisible(); await settle(page);
  const b = await geoOf(page);
  await type(page, '2+2'); await settle(page);
  const c = await geoOf(page);
  expect(b.disp).toEqual(a.disp); expect(b.grid).toEqual(a.grid);
  expect(c.disp).toEqual(a.disp); expect(c.grid).toEqual(a.grid);
});

test('A1: zwykły tekst od lewej, czcionką proporcjonalną, wynik po prawej', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await type(page, '125*8+40');
  const r = await page.evaluate(() => { const cs = getComputedStyle(document.getElementById('calcExpr')); return { align: cs.textAlign, font: cs.fontFamily }; });
  expect(['left', 'start']).toContain(r.align);
  expect(r.font.toLowerCase()).not.toMatch(/mono|menlo|courier/);
  await expect(page.locator('#calcResult')).toHaveText(/1\s?040/);
});

// Od v1.09.65 (drzewo Wzorów, app.js: „w drzewie każdy slot jest edytowalny w rysunku”) kursor w środku wzoru zostaje w rysunku;
// tekst w środku wzoru jest tylko w opcji „tekst przy poprawianiu” (testy niżej).
test('A1: kursor w środku wzoru i na końcu zostaje w rysunku', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim n→∞ (2n+1)/(6n+5)');
  await expect(formula(page)).toBeVisible();
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(3, 3); el.dispatchEvent(new Event('select')); });
  await settle(page);
  expect(await isDrawn(page)).toBe(true);
  await focusEnd(page);
  expect(await isDrawn(page)).toBe(true);
});

test('A1: stuknięcie w rysunek zostawia fokus w polu', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim n→∞ (2n+1)/(6n+5)');
  await expect(formula(page)).toBeVisible();
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const b = await formula(page).boundingBox();
  await page.mouse.click(b.x + 20, b.y + b.height / 2);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('calcExpr');
});

test('A1: szeroki wzór nie wychodzi poza ekranik, widać koniec zapisu', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(1/2+1/3+1/4+1/5+1/6+1/7+1/8+1/9+1/10+1/11)/(1/8+1/9+1/10)');
  await expect(formula(page)).toBeVisible();
  await focusEnd(page);
  await settle(page);
  const r = await page.evaluate(() => {
    const f = document.getElementById('calcFormula'), wrap = f.getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, atEnd: f.scrollWidth <= f.clientWidth + 1 || Math.abs(f.scrollLeft + f.clientWidth - f.scrollWidth) <= 2, inside: wrap.right <= document.querySelector('.calc-display').getBoundingClientRect().right + 1 };
  });
  expect(r.sw).toBeLessThanOrEqual(r.iw);
  expect(r.atEnd).toBe(true);
  expect(r.inside).toBe(true);
});

// ===== A1: pasek „Kroki/Rozpisz” i podpowiedź niepełnego zapisu pod zapisem (pierwsza znika) =====
const boxOf = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, vis: cs.visibility !== 'hidden' && cs.display !== 'none' && !e.hidden }; }, sel);
const cross = (a, b) => a && b && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;

test('pasek Kroki: pełna szerokość ekranika na telefonie, w środku ekranika, pod wynikiem', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  if (await page.evaluate(() => innerWidth >= 600)) test.skip(); // szerokie ekrany: rozpisanie/kroki w panelu
  await type(page, 'lim n→∞ ((5n+7)/(5n-8))^n');
  await expect(page.locator('#calcExplainTip')).toBeVisible();
  const [tip, disp, res, draw] = await Promise.all([boxOf(page, '#calcExplainTip'), boxOf(page, '.card .calc-display'), boxOf(page, '#calcResult'), boxOf(page, '#calcResultDraw')]);
  expect(tip.w).toBeGreaterThanOrEqual(disp.w - 32);
  expect(tip.b).toBeLessThanOrEqual(disp.b);
  expect(cross(tip, res)).toBeFalsy();
  expect(cross(tip, draw)).toBeFalsy(); // [PL] od v1.09.50 wynik ze strukturą jest rysunkiem
});

for (const vp of [{ width: 393, height: 852 }, { width: 375, height: 667 }]) {
  test(`podpowiedź „Uzupełnij” nie zasłania zapisu ani wyniku (${vp.width}×${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto('index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.MATM0_TEX);
    await type(page, 'lim n→∞ □(n+2)/(2n+1)');
    await expect(formula(page)).toBeVisible();
    await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(8, 9); el.dispatchEvent(new Event('select')); });
    await settle(page);
    const [hint, ink, res] = await Promise.all([boxOf(page, '#calcLiveHint .calc-incomplete-hint'), boxOf(page, '.calc-formula-ink'), boxOf(page, '#calcResult')]);
    if (hint && hint.vis) {
      expect(cross(hint, ink)).toBeFalsy();
      expect(cross(hint, res)).toBeFalsy();
    }
    expect(ink && ink.vis).toBeTruthy(); // zapis zostaje
    expect(res && res.vis).toBeTruthy(); // wynik zostaje
  });
}

// ===== Poprawki po recenzji wydania 1 =====
test('tryb „Zdanie”: wzór nie włącza trybu rysunku (pole widoczne, podpowiedź w ekraniku)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.evaluate(() => { if (!document.body.classList.contains('calc-sentence')) document.querySelector('.calc-layout-toggle').click(); });
  await expect(page.locator('body')).toHaveClass(/calc-sentence/);
  await type(page, 'lim n→∞ □(n+2)');
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(8, 9); el.dispatchEvent(new Event('select')); });
  await settle(page);
  expect(await isDrawn(page)).toBe(false);
  const top = await page.evaluate(() => { const h = document.querySelector('#calcLiveHint'); return h && !h.hidden ? h.getBoundingClientRect().top - document.querySelector('.card .calc-display').getBoundingClientRect().top : 0; });
  expect(top).toBeGreaterThanOrEqual(0);
});

test('⌫ systemowe, którego nie da się anulować (IME Androida), nie kasuje drugi raz', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS);
  const v = await page.evaluate(() => {
    const el = document.getElementById('calcExpr'); el.focus(); el.value = '2+(□)/(□)'; el.setSelectionRange(3, 4);
    el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: false, bubbles: true }));
    return el.value;
  });
  expect(v).toBe('2+(□)/(□)'); // natywne kasowanie zrobi przeglądarka — nasz kod nie może dołożyć swojego
});

test('szeroki wzór: aktywne okienko □ na początku jest widoczne (przewinięcie do niego, nie do końca)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(□)/(3)+1/2+1/3+1/4+1/5+1/6+1/7+1/8+1/9+1/10+1/11+1/12+1/13+1/14');
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(1, 2); el.dispatchEvent(new Event('select')); });
  await settle(page);
  expect(await isDrawn(page)).toBe(true);
  const r = await page.evaluate(() => { const s = document.querySelector('#calcFormula .calc-slot--active').getBoundingClientRect(), f = document.getElementById('calcFormula').getBoundingClientRect(); return { l: s.left - f.left, r: f.right - s.right }; });
  expect(r.l).toBeGreaterThanOrEqual(-1);
  expect(r.r).toBeGreaterThanOrEqual(-1);
});

test('przełączanie tekst ↔ rysunek bez przenikania (jeden zapis naraz, zero podwójnego obrazu)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  const d = await page.evaluate(() => getComputedStyle(document.getElementById('calcFormula')).transitionDuration);
  expect(d.split(',').every(x => parseFloat(x) === 0)).toBe(true);
});

// ===== v1.07.03: poprawki trybu „tekst przy poprawianiu” (nagranie z iPhone'a 2026-12-02) =====
test('kursor przed samymi domknięciami „)” liczy się jako koniec — rysunek nie skacze w trakcie pisania', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(546)/(6)');
  await expect(formula(page)).toBeVisible();
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); const n = el.value.length - 1; el.setSelectionRange(n, n); el.dispatchEvent(new Event('select')); });
  await settle(page);
  expect(await isDrawn(page)).toBe(true);
  // wydanie 2: kreska w rysunku (nie doklejona na końcu) — widać, że pisze się w mianowniku
  expect(await page.evaluate(() => { const c = document.querySelector('#calcFormula .calc-caret'); return !!c && !c.hidden; })).toBe(true);
  expect(await page.evaluate(() => document.getElementById('calcFormula').classList.contains('has-caret-end'))).toBe(false);
});

test('przy rysunku pole jest całkiem niewidoczne (iOS nie rysuje zaznaczenia □ na rysunku)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(□)/(□)');
  await expect(formula(page)).toBeVisible();
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(1, 2); el.dispatchEvent(new Event('select')); });
  await settle(page);
  expect(await isDrawn(page)).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('calcExpr')).opacity)).toBe('0');
});

test('pusty ułamek □/□: podpowiedź nie nachodzi na żadne okienko □ (393×852)', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(□)/(□)');
  await expect(formula(page)).toBeVisible();
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(1, 2); el.dispatchEvent(new Event('select')); });
  await settle(page);
  const r = await page.evaluate(() => {
    const h = document.querySelector('#calcLiveHint .calc-incomplete-hint');
    if (!h || !h.getClientRects().length || getComputedStyle(document.getElementById('calcLiveHint')).visibility === 'hidden') return { shown: false, hits: 0 };
    const a = h.getBoundingClientRect();
    const hits = [...document.querySelectorAll('#calcFormula .calc-slot')].map(s => s.getBoundingClientRect())
      .filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).length;
    return { shown: true, hits };
  });
  expect(r.hits).toBe(0);
});

test('Wzory: stuknięcie palcem w zapis zostawia klawiaturę kalkulatora (bez systemowej)', async ({ page }) => {
  test.skip(!(await page.evaluate(() => 'ontouchstart' in window || navigator.maxTouchPoints > 0)), 'tylko ekrany dotykowe');
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^□\/□$/ }) }).first().click();
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');
  await page.locator('#calcExpr').tap({ force: true }); // [EN] wydanie 2: palec trafia w rysunek nad polem
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');
  await expect(page.locator('#calcExpr')).toBeFocused();
});

test('Wzory: stuknięcie palcem w zwykły tekst albo puste pole (bez rysunku) przełącza inputmode="text" i robi blur przed świeżym fokusem', async ({ page }) => {
  await openWzory(page);
  // Wpis zmiennej x przez Wzory → #calcExpr sfokusowane z inputmode="none", bez rysunku wzoru (od 2026-12-09 gołe liczby są już rysunkiem)
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^x$/ }) }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('x');
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');
  expect(await isDrawn(page)).toBe(false);

  // Dotknięcie palcem w #calcExpr (zwykły tekst, brak rysunku) → inputmode="text" i blur z pointerdown (iOS otworzy klawiaturę OS)
  const st = await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 3, pointerType: 'touch' }));
    return { im: el.getAttribute('inputmode'), blurred: document.activeElement !== el };
  });
  expect(st).toEqual({ im: 'text', blurred: true });

  // A przy narysowanym wzorze (□)/(□) dotknięcie palcem dalej zostawia inputmode="none"
  await util(page, 'ac').click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^□\/□$/ }) }).first().click();
  await expect(formula(page)).toBeVisible();
  expect(await isDrawn(page)).toBe(true);
  const stDrawn = await page.evaluate(() => {
    const el = document.getElementById('calcExpr');
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 4, pointerType: 'touch' }));
    return { im: el.getAttribute('inputmode'), active: document.activeElement === el };
  });
  expect(stDrawn).toEqual({ im: 'none', active: true });
});

// ===== Wydanie 2 + v1.07.16: kursor w rysunku domyślnie, tryb tekstowy jako opcja =====
async function enableTextWhileEditing(page) {
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('matm0_settings') || '{}');
    s.calcTextWhileEditing = true; s.calcTextWhileEditingDefaultV3 = true;
    localStorage.setItem('matm0_settings', JSON.stringify(s));
  });
}
async function caretAt(page, s, e = s) {
  await page.evaluate(([a, b]) => { const el = document.getElementById('calcExpr'); el.focus(); el.setSelectionRange(a, b); el.dispatchEvent(new Event('select')); }, [s, e]);
  await settle(page);
}
const caretBox = (page) => page.evaluate(() => {
  const c = document.querySelector('#calcFormula .calc-caret');
  if (!c || c.hidden || !c.getClientRects().length) return null;
  const b = c.getBoundingClientRect(); return { x: b.left + b.width / 2, top: b.top, h: b.height };
});
// r: zakres „a-b” (data-at, wzory poza drzewem Wzorów) albo nazwa miejsca w drzewie MATM0_FTREE:
// 'num' / 'den' (data-scope licznika i mianownika), 'ink' (cały rysunek), 'blk:N' (N-ty klocek najwyższego poziomu), 'deg'/'rad' itd. (data-scope), 'slot:N' (N-te pole wizualnie, od 0, także puste □).
// Od v1.09.65 wzory z ułamkiem i □ rysuje drzewo slotów (data-id/data-slot), bez data-at.
const atBox = (page, r) => page.evaluate((r) => {
  let el;
  if (/^\d+-\d+$/.test(r)) el = document.querySelector('#calcFormula [data-at="' + r + '"]');
  else if (r.startsWith('blk:')) el = document.querySelectorAll('#calcFormula .ML__base > [data-id]')[+r.slice(4)]; // N-ty klocek najwyższego poziomu
  else if (r === 'ink') el = document.querySelector('#calcFormula .calc-formula-ink');
  else if (r.startsWith('slot:')) { // kolejność wizualna: od góry, potem od lewej (w DOM mianownik bywa przed licznikiem)
    el = [...document.querySelectorAll('#calcFormula [data-slot]')].map((e) => [e, e.getBoundingClientRect()])
      .sort((a, b) => a[1].top - b[1].top || a[1].left - b[1].left).map((x) => x[0])[+r.slice(5)];
  }
  else el = document.querySelector('#calcFormula [data-scope="' + r + '"]');
  if (!el) return null;
  let a = el.getBoundingClientRect(), L = a.left, R = a.right, T = a.top, B = a.bottom;
  el.querySelectorAll('*').forEach(x => { const q = x.getBoundingClientRect(); if (q.width && q.height) { L = Math.min(L, q.left); R = Math.max(R, q.right); T = Math.min(T, q.top); B = Math.max(B, q.bottom); } });
  return { l: L, r: R, t: T, b: B, h: B - T };
}, r);

test('kursor przed „)” stoi w mianowniku, za „)” — za całym ułamkiem (nagranie 17:40)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(526)/(654)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 10);
  expect(await isDrawn(page)).toBe(true);
  const inDen = await caretBox(page), den = await atBox(page, 'den'), all = await atBox(page, 'ink');
  expect(inDen).not.toBeNull();
  expect(Math.abs(inDen.x - den.r)).toBeLessThanOrEqual(4);
  expect(inDen.top).toBeGreaterThanOrEqual(den.t - 3); // w dolnej części — przy mianowniku
  expect(inDen.h).toBeLessThan(all.h * 0.75);
  await caretAt(page, 11);
  const after = await caretBox(page);
  expect(after).not.toBeNull();
  expect(after.h).toBeGreaterThan(all.h * 0.75); // wysokość całego ułamka — widać, że pisze się poza nim
});

test('kursor w środku liczby stoi między cyframi; w □ nie ma kreski', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(546)/(7)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 3);
  expect(await isDrawn(page)).toBe(true);
  const c = await caretBox(page), n = await atBox(page, 'num');
  expect(c.x).toBeGreaterThan(n.l + 3);
  expect(c.x).toBeLessThan(n.r - 3);
  await type(page, '(□)/(7)');
  await caretAt(page, 1, 2);
  expect(await isDrawn(page)).toBe(true);
  expect(await caretBox(page)).toBeNull();
  await expect(page.locator('#calcFormula .calc-slot--active')).toHaveCount(1);
});

test('kursor w nagłówku granicy zostaje w rysunku (drzewo Wzorów); zaznaczenie kilku znaków → tekst', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim n→∞ (2n+1)/(6n+5)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 2);
  expect(await isDrawn(page)).toBe(true);
  await caretAt(page, 12);
  expect(await isDrawn(page)).toBe(true);
  await caretAt(page, 9, 14);
  expect(await isDrawn(page)).toBe(false);
});

test('opcja „tekst przy poprawianiu”: kursor w środku = tekst, przed domknięciem przy pisaniu = rysunek', async ({ page }) => {
  await enableTextWhileEditing(page);
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(546)/(7)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 3);
  expect(await isDrawn(page)).toBe(false);
  await caretAt(page, 8); // przed samym „)” przy pisaniu — nadal rysunek, kreska w mianowniku
  expect(await isDrawn(page)).toBe(true);
  const c = await caretBox(page), d = await atBox(page, 'den');
  expect(Math.abs(c.x - d.r)).toBeLessThanOrEqual(4);
});

// ===== Wydanie 2, krok 3: stuknięcie w rysunek stawia kursor w tym miejscu =====
async function tapDrawing(page, fx, fy, r) { // fx, fy — ułamek szerokości/wysokości elementu data-at=r
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const b = await atBox(page, r);
  await page.mouse.click(b.l + (b.r - b.l) * fx, b.t + (b.b - b.t) * fy);
  await settle(page);
}
const selOf = (page) => page.evaluate(() => { const el = document.getElementById('calcExpr'); return [el.selectionStart, el.selectionEnd, document.activeElement === el]; });

test('stuknięcie w rysunek: kursor przy cyfrze, w liczbie, za wzorem i na □', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(526)/(654)');
  await expect(formula(page)).toBeVisible();
  await tapDrawing(page, 0.92, 0.5, 'den'); // prawy brzeg mianownika
  expect(await selOf(page)).toEqual([10, 10, true]);
  expect(await isDrawn(page)).toBe(true);
  await tapDrawing(page, 0.08, 0.5, 'num'); // lewy brzeg licznika
  expect(await selOf(page)).toEqual([1, 1, true]);
  await tapDrawing(page, 0.36, 0.5, 'num'); // między 5 a 2
  expect(await selOf(page)).toEqual([2, 2, true]);
  const ink = await atBox(page, 'ink');
  await page.mouse.click(ink.r + 40, (ink.t + ink.b) / 2); // za wzorem
  await settle(page);
  expect(await selOf(page)).toEqual([11, 11, true]);
  await type(page, '(□)/(□)');
  await tapDrawing(page, 0.5, 0.5, 'slot:1');
  expect(await selOf(page)).toEqual([5, 6, true]);
});

test('stuknięcie w rysunek nie zmienia klawiatury (Wzory: inputmode none)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!document.querySelector('.calc-keys-toggle'));
  await page.locator('.calc-keys-toggle:visible').first().click();
  await type(page, '(526)/(654)');
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.setAttribute('inputmode', 'none'); });
  await tapDrawing(page, 0.92, 0.5, 'den');
  expect(await selOf(page)).toEqual([10, 10, true]);
  await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'none');
});

test('opcja „tekst przy poprawianiu”: stuknięcie gdziekolwiek we wzór przełącza od razu na tekst w trafionym miejscu', async ({ page }) => {
  await enableTextWhileEditing(page);
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(526)/(654)');
  await expect(formula(page)).toBeVisible();
  // stuknięcie w prawy brzeg mianownika (przed „)”) — od razu tekst i kursor dokładnie w miejscu stuknięcia
  await tapDrawing(page, 0.92, 0.5, 'den');
  expect(await selOf(page)).toEqual([10, 10, true]);
  expect(await isDrawn(page)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('calcExpr')).pointerEvents)).not.toBe('none');
  // wyjście z pola (blur) → znów rysunek
  await page.evaluate(() => document.getElementById('calcExpr').blur());
  await settle(page);
  expect(await isDrawn(page)).toBe(true);
  // stuknięcie w środek licznika → od razu tekst między 5 a 2
  await tapDrawing(page, 0.36, 0.5, 'num');
  expect(await selOf(page)).toEqual([2, 2, true]);
  expect(await isDrawn(page)).toBe(false);
  // stuknięcie w okienko □ zostaje przy rysunku
  await type(page, '(□)/(□)');
  await page.evaluate(() => document.getElementById('calcExpr').blur());
  await settle(page);
  await tapDrawing(page, 0.5, 0.5, 'slot:1');
  expect(await selOf(page)).toEqual([5, 6, true]);
  expect(await isDrawn(page)).toBe(true);
});

test('przełącznik „Przy poprawianiu pokazuj zapis tekstowy” działa od razu i zostaje po odświeżeniu', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  const box = page.locator('#settingCalcTextEdit');
  await expect(box).toHaveCount(1);
  await expect(box).not.toBeChecked();
  await type(page, '(546)/(7)');
  await caretAt(page, 3);
  expect(await isDrawn(page)).toBe(true);
  await page.evaluate(() => { const b = document.getElementById('settingCalcTextEdit'); b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); });
  await caretAt(page, 3);
  expect(await isDrawn(page)).toBe(false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_settings') || '{}').calcTextWhileEditing)).toBe(true);
  await type(page, '(546)/(7)');
  await caretAt(page, 3);
  expect(await isDrawn(page)).toBe(false); // ustawienie działa po odświeżeniu
});

test('kursor na końcu zapisu z ogonem („′”, „dx”) stoi za całym rysunkiem', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  for (const q of ["(x^3+1)'", 'całka x^2 dx']) {
    await type(page, q);
    await expect(formula(page)).toBeVisible();
    await caretAt(page, q.length);
    expect(await isDrawn(page)).toBe(true);
    const r = await page.evaluate(() => {
      const c = document.querySelector('#calcFormula .calc-caret'), f = document.getElementById('calcFormula');
      const ink = f.firstElementChild.getBoundingClientRect();
      const cb = c && !c.hidden ? c.getBoundingClientRect() : null;
      return {
        bar: !!cb,
        afterWhole: !!cb && cb.left >= ink.right - 2,
        end: f.classList.contains('has-caret-end')
      };
    });
    expect(r.bar ? r.afterWhole : r.end).toBe(true);
  }
});

// ===== v1.07.11: strzałki bez „martwych” naciśnięć, granica jednym klockiem (zgłoszenie Mateusza) =====
async function openWzory(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_TEX && !!document.querySelector('.calc-keys-toggle'));
  await page.locator('.calc-keys-toggle:visible').first().click();
}
const util = (page, id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');

test('strzałka ← zawsze przesuwa kreskę w widoczne nowe miejsce', async ({ page }) => {
  await openWzory(page);
  await type(page, '(526)/(654)');
  await caretAt(page, 11);
  const seen = [JSON.stringify(await caretBox(page))];
  for (let i = 0; i < 12; i++) {
    const before = await selOf(page);
    if (before[0] === 0) break;
    await util(page, 'left').click();
    await settle(page);
    const s = await selOf(page);
    if (s[0] === 0) break;
    const c = JSON.stringify(await caretBox(page));
    expect(c).not.toBe(seen[seen.length - 1]);
    seen.push(c);
  }
  expect((await selOf(page))[0]).toBe(0);
});

// Od v1.09.65 lim to klocek z polami (zmienna, cel, ciało — drzewo MATM0_FTREE), a nie jeden niepodzielny klocek: stuknięcie w „lim”
// stawia kursor w polu zmiennej/celu, strzałki chodzą po polach i (audyt #90) nigdy nie wychodzą przed „lim” (inaczej wpisana litera dawałaby „nlim”).
test('granica jako klocek z polami: stuknięcie w „lim” trafia w pole, strzałki chodzą po polach i nie wychodzą przed „lim”', async ({ page }) => {
  await openWzory(page);
  await type(page, 'lim n→∞ (2n+1)/(6n+5)');
  await expect(formula(page)).toBeVisible();
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const activeScope = () => page.evaluate(() => document.querySelector('#calcFormula [data-scope].is-active-scope')?.getAttribute('data-scope') ?? null);
  const lim = await page.evaluate(() => { const r = [...document.querySelectorAll('#calcFormula .ML__cmr')].find((e) => e.textContent === 'lim').getBoundingClientRect(); return { l: r.left, r: r.right, y: (r.top + r.bottom) / 2 }; });
  await page.mouse.click(lim.l + (lim.r - lim.l) * 0.2, lim.y); // lewy skraj napisu „lim” → pole zmiennej
  await settle(page);
  expect(await activeScope()).toBe('var');
  expect(await isDrawn(page)).toBe(true);
  await page.mouse.click(lim.l + (lim.r - lim.l) * 0.85, lim.y); // prawy skraj → pole celu
  await settle(page);
  expect(await activeScope()).toBe('target');
  await caretAt(page, 0);
  await util(page, 'right').click();
  expect((await selOf(page)).slice(0, 2)).toEqual([4, 4]); // przed „lim ” wchodzi w zmienną, nie przeskakuje całej granicy
  expect(await activeScope()).toBe('var');
  for (let i = 0; i < 8; i++) { // ← w kółko: kursor nie wychodzi przed pole zmiennej
    await util(page, 'left').click();
    expect((await selOf(page))[0]).toBeGreaterThanOrEqual(4);
  }
  expect(await isDrawn(page)).toBe(true);
});

test('strzałki z klawiatury w rysunku: bez martwych naciśnięć, lim nie wypuszcza kursora przed siebie', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, '(526)/(654)');
  await caretAt(page, 11);
  let prev = JSON.stringify(await caretBox(page));
  for (let i = 0; i < 12 && (await selOf(page))[0] > 0; i++) {
    await page.keyboard.press('ArrowLeft');
    await settle(page);
    if ((await selOf(page))[0] === 0) break;
    const c = JSON.stringify(await caretBox(page));
    expect(c).not.toBe(prev);
    prev = c;
  }
  expect((await selOf(page))[0]).toBe(0);
  // lim ma pola (v1.09.65): ← z początku ciała wchodzi w pole celu (poz. 7), a w żadnym kroku nie wychodzi przed „lim” (audyt #90)
  await type(page, 'lim n→∞ (2n+1)/(6n+5)');
  await caretAt(page, 8);
  await page.keyboard.press('ArrowLeft');
  expect((await selOf(page))[0]).toBe(7);
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('ArrowLeft');
    expect((await selOf(page))[0]).toBeGreaterThanOrEqual(4);
  }
});

test('⌫ z klawiatury systemowej na ostatnim znaku w mianowniku przywraca □ (nagranie 18:21)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_TEX);
  await type(page, '(5)/(i)');
  await caretAt(page, 6);
  await page.keyboard.press('Backspace');
  await expect(page.locator('#calcExpr')).toHaveValue('(5)/(□)');
  expect((await selOf(page)).slice(0, 2)).toEqual([5, 6]);
});

// ===== v1.07.16: przytrzymanie (~0,28 s) + przesuwanie kursora 1:1 z lupką (styl Photomath) =====
test('przytrzymanie na rysunku otwiera lupkę i przesuwa kreskę 1:1 (licznik → mianownik), puszczenie zamyka lupkę', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '(526)/(654)');
  await expect(formula(page)).toBeVisible();
  const num = await atBox(page, 'num'), den = await atBox(page, 'den');
  // krótkie stuknięcie NIE otwiera lupki
  await page.mouse.click(num.l + (num.r - num.l) * 0.36, (num.t + num.b) / 2);
  // Pauza celowa: sprawdzamy, że krótkie stuknięcie NIE otwiera lupki, a „nie otworzyła się” widać dopiero po czasie przytrzymania (~280 ms).
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => { const l = document.querySelector('.calc-loupe'); return !l || l.hidden; })).toBe(true);
  expect(await selOf(page)).toEqual([2, 2, true]);
  // przytrzymanie 340 ms na lewym brzegu licznika → lupka otwarta i kreska w liczniku
  await page.mouse.move(num.l + (num.r - num.l) * 0.08, (num.t + num.b) / 2);
  await page.mouse.down();
  await waitLoupeOpen(page);
  const opened = await page.evaluate(() => {
    const l = document.querySelector('.calc-loupe'), c = document.querySelector('.calc-loupe-caret');
    const b = l ? l.getBoundingClientRect() : null;
    return {
      open: !!(l && !l.hidden && l.classList.contains('is-open')),
      dragging: document.querySelector('#panel-calculator .calc-display').classList.contains('is-dragging'),
      caret: !!(c && !c.hidden),
      inView: !!(b && b.left >= 7 && b.top >= 7 && b.right <= innerWidth - 7)
    };
  });
  expect(opened).toEqual({ open: true, dragging: true, caret: true, inView: true });
  expect((await selOf(page)).slice(0, 2)).toEqual([1, 1]);
  // przeciągnięcie w dół na prawy brzeg mianownika → kursor 1:1 przeskakuje do 10
  await page.mouse.move(den.l + (den.r - den.l) * 0.92, (den.t + den.b) / 2, { steps: 6 });
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([10, 10]);
  expect(await isDrawn(page)).toBe(true);
  // puszczenie → lupka znika, kursor zostaje na 10
  await page.mouse.up();
  await settle(page);
  expect(await page.evaluate(() => { const l = document.querySelector('.calc-loupe'); return !l || l.hidden; })).toBe(true);
  expect(await page.evaluate(() => document.querySelector('#panel-calculator .calc-display').classList.contains('is-dragging'))).toBe(false);
  expect(await selOf(page)).toEqual([10, 10, true]);
});

test('przeciąganie z lupką na okienko □ zaznacza je i chowa kreskę w lupce', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '(□)/(□)');
  await expect(formula(page)).toBeVisible();
  const s1 = await atBox(page, 'slot:0'), s2 = await atBox(page, 'slot:1');
  await page.mouse.move((s1.l + s1.r) / 2, (s1.t + s1.b) / 2);
  await page.mouse.down();
  await waitLoupeOpen(page);
  await page.mouse.move((s2.l + s2.r) / 2, (s2.t + s2.b) / 2, { steps: 4 });
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([5, 6]);
  const st = await page.evaluate(() => ({
    loupeCaretHidden: !!document.querySelector('.calc-loupe-caret')?.hidden,
    loupeActiveSlots: document.querySelectorAll('.calc-loupe .calc-slot--active').length
  }));
  expect(st).toEqual({ loupeCaretHidden: true, loupeActiveSlots: 1 });
  await page.mouse.up();
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([5, 6]);
});

test('wieloliniowy niepełny zapis (zrzut 20:16): chip nie wchodzi na tekst i nie wini słowa „lim”', async ({ page }) => {
  await enableTextWhileEditing(page);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await type(page, 'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3)');
  await caretAt(page, 25); // tryb tekstowy (jak na zrzucie)
  expect(await isDrawn(page)).toBe(false);
  // Pauza celowa: podpowiedź pojawia się z opóźnieniem — sprawdzamy, że po tym czasie nie nachodzi na tekst ani nie wini słowa „lim”.
  await page.waitForTimeout(1400);
  const st = await page.evaluate(() => {
    const h = document.getElementById('calcLiveHint');
    if (!h || h.hidden) return { vis: false, text: '' };
    const cs = getComputedStyle(h), ex = document.getElementById('calcExpr');
    const ecs = getComputedStyle(ex);
    const vis = cs.display !== 'none' && cs.visibility !== 'hidden' && !h.classList.contains('is-noroom');
    // rzeczywista wysokość tekstu przez kopię lustrzaną o tej samej szerokości (bez min-height)
    const m = document.createElement('div');
    m.style.cssText = 'position:fixed;left:-9999px;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;box-sizing:border-box;width:' + ex.clientWidth + 'px;font:' + ecs.font + ';letter-spacing:' + ecs.letterSpacing + ';line-height:' + ecs.lineHeight + ';padding:' + ecs.padding + ';';
    m.textContent = ex.value;
    document.body.appendChild(m);
    const textBottom = ex.getBoundingClientRect().top + m.getBoundingClientRect().height;
    m.remove();
    return { vis, text: h.textContent || '', top: h.getBoundingClientRect().top, textBottom };
  });
  expect(st.text).not.toContain('Nie rozumiem słowa „lim”');
  if (st.vis) expect(st.top).toBeGreaterThanOrEqual(st.textBottom - 4);
});

// ===== v1.07.17: kreska przy potędze wyraźnie mniejsza + palec niżej pod wzorem nie przeskakuje potęg (nagrania 20:35 / iPad) =====
test('potęga bez nawiasów (4n^4+5n^3): kreska za 4 i za 3 jest mała przy wykładniku, a palec poniżej linii łapie wykładnik', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const q = 'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))';
  await type(page, q);
  await expect(formula(page)).toBeVisible();
  // 4n^4|: indeks 18 (tuż po wykładniku „4”), 5: indeks 19 (linia główna po „+”)
  await caretAt(page, 18);
  const cExp = await caretBox(page);
  await caretAt(page, 19);
  const cBase = await caretBox(page);
  expect(cExp).not.toBeNull();
  expect(cBase).not.toBeNull();
  expect(cExp.h).toBeLessThan(cBase.h * 0.85);
  expect(cExp.top).toBeLessThan(cBase.top);
  // potęga z nawiasem n^(3): przed „)” mała kreska w wykładniku, za „)” wysoka poza potęgą
  await type(page, 'n^(3)+1');
  await caretAt(page, 4);
  const inExp = await caretBox(page);
  await caretAt(page, 5);
  const outExp = await caretBox(page);
  expect(inExp.h).toBeLessThan(outExp.h * 0.85);
  // przeciąganie z palcem 22 px PONIŻEJ linii wzoru łapie wykładnik „4” zamiast przeskakiwać do „5”
  await type(page, q);
  await expect(formula(page)).toBeVisible();
  await page.waitForSelector('#calcFormula [data-at="17-18"]');
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await settle(page);
  await caretAt(page, 0); // znaki nie maleją poniżej 17 px, więc na telefonie ten wzór się przewija; widok na początek, bo przy brzegu lupa sama przesuwa wzór
  const b4 = await atBox(page, '17-18'), bn = await atBox(page, '15-16');
  await page.mouse.move((bn.l + bn.r) / 2, (bn.t + bn.b) / 2);
  await page.mouse.down();
  await waitLoupeOpen(page);
  await page.mouse.move((b4.l + b4.r) / 2, bn.b + 22, { steps: 4 });
  await settle(page);
  const posAtExp = (await selOf(page))[0];
  expect([17, 18]).toContain(posAtExp);
  await page.mouse.up();
});

// ===== v1.07.18: ogólny model przystanków — wyjście palcem/strzałką z potęgi, ułamka, √ i ⁿ√ =====
test('wyjście z potęgi bez nawiasów (5n^3): pociągnięcie lekko w prawo albo → daje wysoki kursor i cyfra wpisuje ×5 zamiast 35', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '5n^3');
  await expect(formula(page)).toBeVisible();
  // najpierw mały kursor w wykładniku 3 (indeks 4)
  await caretAt(page, 4);
  const smallCaret = await caretBox(page);
  // jedno naciśnięcie → wychodzi z wykładnika na wysoki kursor za 5n^3
  await util(page, 'right').click();
  await settle(page);
  const tallCaret = await caretBox(page);
  expect(tallCaret.h).toBeGreaterThan(smallCaret.h * 1.2);
  // wpis cyfry „5” po wyjściu z wykładnika wstawia ×5 (nie dokleja 5n^35!)
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^5$/ }) }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('5n^3×5');
  // przeciągnięcie lupką lekko za prawy brzeg 5n^3 też wchodzi na wysoki kursor
  await type(page, '5n^3+1');
  await expect(formula(page)).toBeVisible();
  const b3 = await atBox(page, '3-4');
  await page.mouse.move(b3.l + 2, (b3.t + b3.b) / 2);
  await page.mouse.down();
  await waitLoupeOpen(page);
  const cIn = await caretBox(page);
  await page.mouse.move(b3.r + 5, (b3.t + b3.b) / 2, { steps: 4 });
  await settle(page);
  const cOut = await caretBox(page);
  expect(cOut.h).toBeGreaterThan(cIn.h * 1.2);
  await page.mouse.up();
});

test('wyjście palcem z pierwiastków √, ∛ i ⁿ√ oraz ułamka w środku wyrażenia', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  // 1) pierwiastek n-tego stopnia ∛(x+1) + 2 — palec łapie stopień 3, środek x+1 i wyjście za cały pierwiastek (13)
  await type(page, '(x+1)^(1/(3))+2');
  await expect(formula(page)).toBeVisible();
  const deg = await atBox(page, 'deg'), wholeRoot = await atBox(page, 'blk:0');
  await page.mouse.click((deg.l + deg.r) / 2, (deg.t + deg.b) / 2);
  await settle(page);
  expect([10, 11]).toContain((await selOf(page))[0]);
  // stuknięcie tuż za prawym brzegiem całego ∛(x+1) wychodzi na indeks 13 (przed „+2”)
  await page.mouse.click(wholeRoot.r + 4, (wholeRoot.t + wholeRoot.b) / 2);
  await settle(page);
  expect((await selOf(page))[0]).toBe(13);
  // 2) pierwiastek kwadratowy sqrt(x+1) + 2 — wyjście na indeks 9 (przed „+2”)
  await type(page, 'sqrt(x+1)+2');
  await expect(formula(page)).toBeVisible();
  const sq = await atBox(page, 'blk:0');
  await page.mouse.click(sq.r + 4, (sq.t + sq.b) / 2);
  await settle(page);
  expect((await selOf(page))[0]).toBe(9);
  // 3) ułamek (1)/(2) + 3 — wyjście na indeks 7 (przed „+3”)
  await type(page, '(1)/(2)+3');
  await expect(formula(page)).toBeVisible();
  const fr = await atBox(page, 'blk:0');
  await page.mouse.click(fr.r + 4, (fr.t + fr.b) / 2);
  await settle(page);
  expect((await selOf(page))[0]).toBe(7);
});

// ===== v1.07.19: piętrowy wynik ułamkowy (−1/8) na silniku <number-flow>, 0 px skoku i bez psucia jednostek =====
test('wynik ułamkowy (-1/8, 1/3 → 1/4) rysuje się piętrowo z <number-flow>, bez skoku wysokości i z wiernym textContent', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_NF);
  await type(page, '125');
  await settle(page);
  const plainGeo = await geoOf(page);
  await type(page, 'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))');
  await settle(page); // po _guardResultDomFit — nie może zmniejszyć fontu wyniku z 40 px do 19 px
  await expect(page.locator('#calcResult')).toHaveText('−1/8');
  const fracInfo = await page.evaluate(() => {
    const r = document.getElementById('calcResult');
    const f = r.querySelector('.nf-frac'), num = r.querySelector('.nf-frac-num'), den = r.querySelector('.nf-frac-den'), bar = r.querySelector('.nf-frac-bar-line');
    if (!f || !num || !den || !bar) return null;
    const nb = num.getBoundingClientRect(), db = den.getBoundingClientRect(), bb = bar.getBoundingClientRect();
    return {
      stacked: nb.bottom <= bb.top + 2 && bb.bottom <= db.top + 2,
      numFlow: !!num.querySelector('number-flow'),
      denFlow: !!den.querySelector('number-flow'),
      barW: bb.width,
      resFs: parseFloat(getComputedStyle(r).fontSize),
      numFs: parseFloat(getComputedStyle(num).fontSize)
    };
  });
  expect(fracInfo).not.toBeNull();
  expect(fracInfo.stacked).toBe(true);
  expect(fracInfo.numFlow).toBe(true);
  expect(fracInfo.denFlow).toBe(true);
  expect(fracInfo.barW).toBeGreaterThan(8);
  expect(fracInfo.resFs).toBeGreaterThanOrEqual(32);
  expect(fracInfo.numFs).toBeGreaterThanOrEqual(18);
  const fracGeo = await geoOf(page);
  expect(Math.abs(fracGeo.disp[1] - plainGeo.disp[1])).toBeLessThanOrEqual(1);
  expect(fracGeo.grid).toEqual(plainGeo.grid);
  // zmiana ułamka (1/3 → 2/3) reużywa istniejący .nf-frac w miejscu (płynne toczenie licznika bez przebudowy)
  await type(page, 'lim n→∞ n/(3n+1)');
  await settle(page);
  await expect(page.locator('#calcResult')).toHaveText('1/3');
  await page.evaluate(() => { document.querySelector('#calcResult .nf-frac').__kept = true; });
  await type(page, 'lim n→∞ (2n)/(3n+1)');
  await settle(page);
  await expect(page.locator('#calcResult')).toHaveText('2/3');
  expect(await page.evaluate(() => !!document.querySelector('#calcResult .nf-frac')?.__kept)).toBe(true);
  // jednostki z „/” (km/h) NIE zamieniają się w ułamek piętrowy
  await type(page, '36 m/s na km/h');
  await settle(page);
  expect(await page.evaluate(() => !!document.querySelector('#calcResult .nf-frac'))).toBe(false);
});

// ===== v1.07.20: poprawki Android (Samsung) i iPad — fokus ←/→, blokada contextmenu i brak wysuwania klawiatury przy lupce =====
test('Android/iPad: strzałka ← po zamknięciu klawiatury pokazuje kreskę (przycisk nie kradnie fokusu), a lupka w Liczby nie wysuwa klawiatury OS i blokuje contextmenu', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '(6n^2+1)/(3n+2)');
  await expect(formula(page)).toBeVisible();
  // symulacja zamknięcia klawiatury Androida (blur) → klik ← musi zostawić fokus na #calcExpr i pokazać kreskę
  await page.evaluate(() => document.getElementById('calcExpr').blur());
  await settle(page);
  await util(page, 'left').click();
  await settle(page);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('calcExpr');
  expect(await caretBox(page)).not.toBeNull();
  // przełączenie do Liczby, blur → przytrzymanie lupki NIE wysuwa klawiatury OS (inputmode="none") i blokuje contextmenu
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.evaluate(() => { const el = document.getElementById('calcExpr'); el.setAttribute('inputmode', 'text'); el.blur(); });
  await settle(page);
  const b = await atBox(page, '1-2');
  await page.mouse.move((b.l + b.r) / 2, (b.t + b.b) / 2);
  await page.mouse.down();
  await waitLoupeOpen(page);
  const st = await page.evaluate(() => {
    const w = document.getElementById('calcExpr').parentElement;
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    w.dispatchEvent(ev);
    return {
      inputmode: document.getElementById('calcExpr').getAttribute('inputmode'),
      ctxBlocked: ev.defaultPrevented,
      loupeOpen: !!document.querySelector('.calc-loupe.is-open')
    };
  });
  expect(st).toEqual({ inputmode: 'none', ctxBlocked: true, loupeOpen: true });
  await page.mouse.up();
  await settle(page);
  // zwykłe krótkie stuknięcie w Liczby przywraca inputmode="text"
  // Po puszczeniu lupki apka przez 350 ms ignoruje stuknięcia (obrona przed „duchem” kliknięcia), więc stukamy do skutku.
  await expect(async () => {
    await page.mouse.click((b.l + b.r) / 2, (b.t + b.b) / 2);
    await expect(page.locator('#calcExpr')).toHaveAttribute('inputmode', 'text', { timeout: 500 });
  }).toPass({ timeout: 5000 });
});

test('Wzory: szybkie nakładające się stuknięcie (× + 5 przed puszczeniem ×) nie gubi operatora', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '7');
  const val = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#calcGrid .calc-btn')];
    const bMul = btns.find((b) => b.querySelector('.calc-btn-label')?.textContent.trim() === '×');
    const b5 = btns.find((b) => b.querySelector('.calc-btn-label')?.textContent.trim() === '5');
    bMul.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 }));
    b5.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2 }));
    bMul.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 }));
    b5.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 2 }));
    return document.getElementById('calcExpr').value;
  });
  expect(val).toBe('7×5');
});

// ===== v1.07.21: ⌫ na widocznym „)” granicy kasuje „)” (z przygaszonym duchem), a za niewidocznym „)” √ wchodzi do środka =====
test('⌫ za widocznym „)” granicy kasuje „)” z duchem, a za niewidocznym „)” √ wchodzi do środka', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const q = 'lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3))';
  await type(page, q);
  await expect(formula(page)).toBeVisible();
  await expect(page.locator('#calcFormula .calc-ghost-close')).toHaveCount(0);
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue(q.slice(0, -1));
  await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
  await expect(page.locator('#calcFormula .calc-ghost-close')).toHaveText(')');
  // Niewidoczne domknięcie „)” pierwiastka √(…): ⌫ wchodzi do środka, nie psuje składni
  const r = 'sqrt(4n^4+n^3)';
  await type(page, r);
  await expect(formula(page)).toBeVisible();
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue(r);
  expect((await selOf(page)).slice(0, 2)).toEqual([r.length - 1, r.length - 1]);
});

test('Σ(k=1..5) k^2: strzałka ← na początek wzoru (poz. 0) zostawia rysunek z kreską po lewej (nie wraca do tekstu)', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, 'Σ(k=1..5) k^2');
  await expect(formula(page)).toBeVisible();
  // krok ← od końca aż do poz. 0 — w każdym kroku ma zostać rysunek i kreska
  await caretAt(page, 4); // przed „1” w dolnej granicy k=1
  expect(await isDrawn(page)).toBe(true);
  await util(page, 'left').click();
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([0, 0]);
  expect(await isDrawn(page)).toBe(true);
  const c0 = await caretBox(page);
  const head = await atBox(page, '0-10');
  expect(c0).not.toBeNull();
  expect(head).not.toBeNull();
  expect(c0.x).toBeLessThanOrEqual(head.l + 2);
  // krok → z poz. 0 wraca do „1” (poz. 4), nadal w rysunku
  await util(page, 'right').click();
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([4, 4]);
  expect(await isDrawn(page)).toBe(true);
  // tak samo dla C(5; 2): poz. 0 zostaje w rysunku
  await type(page, 'C(5; 2)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 2);
  await util(page, 'left').click();
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([0, 0]);
  expect(await isDrawn(page)).toBe(true);
  expect(await caretBox(page)).not.toBeNull();
});

test('Wzory: po zamknięciu klawiatury OS (blur) kursor zostaje widoczny w ostatniej pozycji (is-resting), a w Liczby znika', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '(526)/(654)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 3); // między 2 a 6 w liczniku
  const before = await caretBox(page);
  expect(before).not.toBeNull();

  // Symulacja zamknięcia klawiatury iOS („Gotowe” → blur): kreska zostaje w tym samym miejscu z klasą is-resting
  await page.evaluate(() => document.getElementById('calcExpr').blur());
  await settle(page);
  const afterBlur = await caretBox(page);
  expect(afterBlur).not.toBeNull();
  expect(Math.abs(afterBlur.x - before.x)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.querySelector('#calcFormula .calc-caret')?.classList.contains('is-resting'))).toBe(true);

  // Klawisz z Wzorów wstawia dokładnie w tej pozycji (bez klikania ←/→)
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^9$/ }) }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('(5296)/(654)');
  expect(await page.evaluate(() => document.querySelector('#calcFormula .calc-caret')?.classList.contains('is-resting'))).toBe(false);

  // W trybie Liczby po blur kreska znika jak dotychczas
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.evaluate(() => document.getElementById('calcExpr').blur());
  await settle(page);
  expect(await caretBox(page)).toBeNull();
});

test('Wzory: klawisz ułamka z kursorem w pierwiastku zostaje w środku, nawiasy zbalansowane', async ({ page }) => {
  await openWzory(page);
  await type(page, 'sqrt(123456)');
  await caretAt(page, 11); // [EN] za „6”, przed „)” pierwiastka (było sqrt(123456)/(□)) — nadmiarowy nawias)
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^□\/□$/ }) }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue('sqrt((123456)/(□))'); // drzewo Wzorów zapisuje ułamek zawsze z nawiasami (test/formula-tree.js: 1/sqrt(x) → (1)/(sqrt(x))); ważne, że zostaje w √ i nawiasy się domykają
});

// [EN] Regresja (nagranie iPhone 2026-12-09 21:55): 2 × (□) 5 + 5 — nawiasy muszą być widoczne od razu, a 2*(5+) nie może pokazywać „Nie rozumiem”
test('Wzory: 2 × (□) 5 + 5 pokazuje nawiasy na każdym kroku i nie pokazuje „Nie rozumiem” przy 2*(5+)', async ({ page }) => {
  await openWzory(page);
  const key = (txt) => page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + txt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).first();
  const parens = () => page.evaluate(() => {
    const f = document.getElementById('calcFormula');
    const opens = [...f.querySelectorAll('.ML__open')].filter(e => !e.classList.contains('ML__nulldelimiter')).map(e => e.textContent.trim());
    const closes = [...f.querySelectorAll('.ML__close')].filter(e => !e.classList.contains('ML__nulldelimiter')).map(e => e.textContent.trim());
    return { opens, closes };
  });

  await key('2').click();
  await key('×').click();
  await key('(□)').click();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(□)');
  await expect(formula(page)).toBeVisible();
  expect(await parens()).toEqual({ opens: ['('], closes: [')'] });

  await key('5').click();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(5)');
  expect(await parens()).toEqual({ opens: ['('], closes: [')'] });
  await expect(page.locator('#calcResult')).toHaveText('10');

  await key('+').click();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(5+)');
  expect(await parens()).toEqual({ opens: ['('], closes: [')'] });
  // [EN] pauza dłuższa niż EMPTY_SUGGEST_MS_UNKNOWN (450 ms): duch □ wystarczy, „Nie rozumiem” nie może się pojawić
  await page.waitForTimeout(650); // pauza celowa: upływ czasu jest tu przedmiotem testu (próg podpowiedzi „Nie rozumiem”)
  const errText = await page.evaluate(() => {
    const h = document.getElementById('calcLiveHint');
    const s = document.getElementById('calcEmptySuggest');
    return ((h && !h.hidden ? h.textContent : '') + ' ' + (s && !s.hidden ? s.textContent : '')).trim();
  });
  expect(errText).not.toContain('Nie rozumiem');

  await key('5').click();
  await expect(page.locator('#calcExpr')).toHaveValue('2×(5+5)');
  expect(await parens()).toEqual({ opens: ['('], closes: [')'] });
  await expect(page.locator('#calcResult')).toHaveText('20');
});

// [EN] Regresja (nagranie iPhone 2026-12-10 19:05): kasowanie zwykłego „)”, wyrównanie tekst ↔ rysunek, chipy przy dole ekranika
test('Wzory: ⌫ za nawiasem „)” w (65×6) wchodzi do środka, potem kasuje znak; tekst i rysunek stoją na tej samej linii, chipy trzymają się dołu', async ({ page }) => {
  await openWzory(page);
  await type(page, '(65×6)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 6);
  // Drzewo Wzorów (js/formula-tree.js, backspace — „reguła Photomatha”): ⌫ za domkniętym klockiem najpierw wchodzi do jego środka,
  // dopiero kolejny kasuje znak. Zwykły nawias jest klockiem, więc „)” nie znika sam (zob. test/formula-tree.js).
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('(65×6)');
  expect((await selOf(page)).slice(0, 2)).toEqual([5, 5]);
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue('(65×)');

  // Wyrównanie linii rysunku z linią normalnego tekstu i placeholdera
  const inkY = await page.evaluate(() => {
    const w = document.querySelector('.calc-expr-wrap').getBoundingClientRect();
    const ink = document.querySelector('#calcFormula .calc-formula-ink').getBoundingClientRect();
    return Math.round(ink.top - w.top);
  });
  await type(page, '100 zł');
  await expect(formula(page)).toBeHidden();
  const exprY = await page.evaluate(() => {
    const w = document.querySelector('.calc-expr-wrap').getBoundingClientRect();
    const ex = document.getElementById('calcExpr').getBoundingClientRect();
    return Math.round(ex.top - w.top);
  });
  expect(Math.abs(inkY - exprY)).toBeLessThanOrEqual(4);

  // Na telefonie (< 600 px) chip „Uzupełnij pole □” przy (□) trzyma się dołu ekranika
  if (await page.evaluate(() => innerWidth < 600)) {
    await util(page, 'ac').click();
    await type(page, '(□)');
    await settle(page);
    const chipGeo = await page.evaluate(() => {
      const disp = document.querySelector('.calc-display').getBoundingClientRect();
      const hint = document.getElementById('calcLiveHint').getBoundingClientRect();
      return { bottomGap: Math.round(disp.bottom - hint.bottom), topGap: Math.round(hint.top - disp.top) };
    });
    expect(chipGeo.bottomGap).toBeLessThanOrEqual(24);
    expect(chipGeo.topGap).toBeGreaterThan(chipGeo.bottomGap);
  }
});

// ===== v1.08.69: kreska tam, gdzie wpadnie następny znak — klasa „kursor za grupą, a cyfra trafia do środka”
//       (nagranie Mateusza 2026-12-11: log₃|□ i kolejna cyfra dawała log₃₃). Każdy indeks, wykładnik i mianownik.
test('kreska po ostatniej cyfrze podstawy logarytmu, wykładnika i mianownika jest w tej grupie (mała), nie za nią', async ({ page }) => {
  await openWzory(page);
  for (const [q, inPos, mainPos] of [['log_3(x)+1', 5, 9], ['log_35(x)+1', 6, 10], ['x^23+1', 4, 6], ['1/23+1', 4, 6], ['2^10+1', 4, 6]]) {
    await type(page, q);
    await expect(formula(page)).toBeVisible();
    await caretAt(page, inPos);
    const inside = await caretBox(page);
    await caretAt(page, mainPos);
    const main = await caretBox(page);
    expect(inside, q).not.toBeNull();
    // [EN] w grupie = mniejsza (indeks, wykładnik) albo niżej (piętro mianownika ma pełną wysokość cyfr)
    const inGroup = inside.h < main.h * 0.85 || inside.top > main.top + main.h * 0.3;
    expect(inGroup, q + ': kreska w grupie, nie na linii ' + JSON.stringify({ inside, main })).toBe(true);
  }
});

// v1.08.88: wysoki wzór (piętrowy ułamek, lim/∫ z ułamkiem) dostaje miejsce jak klamra (fx-rows: wynik ×0,75);
// zwykły ułamek i działanie zostają bez zmian — próg z naturalnej wysokości (2em), więc bez migania przy pisaniu
test('wysoki wzór bierze miejsce wyniku, zwykły ułamek nie', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  const rows = () => page.evaluate(() => document.querySelector('#calcFormula').closest('.calc-display').classList.contains('fx-rows'));
  for (const q of ['(1/2)/(3/4)', 'lim x→0 (1/x)/(2/x)']) {
    await type(page, q);
    await expect.poll(rows, { message: q }).toBe(true);
  }
  for (const q of ['2*(1/2+3)', '1/2', '2+2', '']) {
    await type(page, q);
    await expect.poll(rows, { message: q }).toBe(false);
  }
});

// ===== v1.09: model drzewa kontenerów (formula-model.js) — wyjście o 1 poziom, podświetlenie aktywnego klocka, zadanie 2(c) z nagrania =====
test('zadanie 2(c) z nagrania: wyjście z √ w liczniku (przy □ w mianowniku) i w mianowniku, podświetlenie aktywnego klocka i wynik 2/5', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const k = (txt) => page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + txt.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }) }).first();
  const tab = (id) => page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]');
  const activeScope = () => page.evaluate(() => {
    const el = document.querySelector('#calcFormula [data-scope].is-active-scope');
    return el ? el.getAttribute('data-scope') : null;
  });

  // Wpisujemy od zera całe zadanie: lim n→∞ (2n√n + 3n + 5) / (√(4n³ + 5) + 3n√n + n + 7) = 2/5
  await tab('calc').click();
  await limNInf(page, k);
  await tab('basic').click();
  await k('□/□').click();
  await k('2').click();
  await k('n').click();
  await k('√□').click();
  await k('n').click();
  // Kursor wewnątrz √n w liczniku, w mianowniku jeszcze wisi □
  expect(await activeScope()).toBe('rad');
  // 1. → wychodzi TYLKO z √n (zostaje w liczniku — podświetlenie zmienia się z rad na num!)
  await util(page, 'right').click();
  expect(await activeScope()).toBe('num');
  await k('+').click(); await k('3').click(); await k('n').click(); await k('+').click(); await k('5').click();
  // 2. → z końca licznika wpada w □ mianownika
  await util(page, 'right').click();
  await k('√□').click();
  await k('4').click(); await k('n').click(); await k('□^□').click(); await k('3').click();
  // Wyjście z wykładnika 3 → nadal pod pierwiastkiem!
  expect(await activeScope()).toBe('exp');
  await util(page, 'right').click();
  expect(await activeScope()).toBe('rad');
  await k('+').click(); await k('5').click();
  // Kluczowy moment z nagrania: → wychodzi z √(4n³+5), ale ZOSTAJE w mianowniku!
  await util(page, 'right').click();
  expect(await activeScope()).toBe('den');
  await k('+').click(); await k('3').click(); await k('n').click(); await k('√□').click(); await k('n').click();
  await util(page, 'right').click();
  expect(await activeScope()).toBe('den');
  await k('+').click(); await k('n').click(); await k('+').click(); await k('7').click();
  // → za cały ułamek; lim to od v1.09.65 klocek z polami (zmienna, cel, ciało), więc kursor za ułamkiem zostaje w ciele granicy
  await util(page, 'right').click();
  expect(await activeScope()).toBe('body');

  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ (2nsqrt(n)+3n+5)/(sqrt(4n^(3)+5)+3nsqrt(n)+n+7)'); // drzewo nie wstawia spacji przed sqrt; parser rozdziela „nsqrt”, o czym świadczy wynik 2/5 niżej
  await expect(page.locator('#calcResult')).toHaveText('2/5');
  // Brak fałszywego komunikatu „Nie rozumiem jednostki nsqrt”
  const hint = await page.locator('#calcLiveHint').textContent();
  expect(hint || '').not.toContain('nsqrt');
});

test('ułamek (1+2)/(3+4) i ułamek w ułamku (1)/((2)/(3)): brak przystanków-pułapek i wyjście o 1 poziom także strzałkami z klawiatury fizycznej', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, '(1+2)/(3+4)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 4); // (1+2|)/(3+4)
  await util(page, 'right').click();
  // Przeskakuje od razu do wnętrza mianownika (poz. 7), nigdy na pułapki 5 ani 6
  expect((await selOf(page)).slice(0, 2)).toEqual([7, 7]);
  await util(page, 'left').click();
  expect((await selOf(page)).slice(0, 2)).toEqual([4, 4]);

  // Ułamek w mianowniku: z „3” → wyjście z wewnętrznego ułamka (nadal w zewnętrznym mianowniku!) → za cały ułamek
  await type(page, '(1)/((2)/(3))');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 11); // (1)/((2)/(3|))
  await page.keyboard.press('ArrowRight');
  expect((await selOf(page)).slice(0, 2)).toEqual([12, 12]);
  await page.keyboard.press('ArrowRight');
  expect((await selOf(page)).slice(0, 2)).toEqual([13, 13]);
});

test('nagrania 2026-12-13 03:29 i 03:33: kursor na poz. 0 przed ułamkiem jest widoczny (nie ścięty), wpis „6” i „lim n→∞” nie wpadają do licznika, a FormulaFlow animuje kawałki', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  const k = (txt) => page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: new RegExp('^' + txt.replace(/[()^$+*?.|\\[\]{}]/g, '\\$&') + '$') }) }).first();
  const tab = (id) => page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]');
  const F = '(2n sqrt(n)+3n+5)/(sqrt(4n^3+5)+3n sqrt(n)+n+7)';

  await type(page, F);
  await expect(formula(page)).toBeVisible();

  // 1. Strzałkami ← dochodzimy do samego początku przed ułamkiem (poz. 0)
  await caretAt(page, 1); // (|2n …) w liczniku
  await util(page, 'left').click();
  expect((await selOf(page)).slice(0, 2)).toEqual([0, 0]);
  const c0 = await page.evaluate(() => {
    const f = document.getElementById('calcFormula').getBoundingClientRect();
    const c = document.querySelector('#calcFormula .calc-caret');
    const r = c ? c.getBoundingClientRect() : null;
    const sc = document.querySelector('#calcFormula [data-scope].is-active-scope');
    return {
      hidden: !c || c.hidden,
      inBounds: !!(r && r.left >= f.left && r.right <= f.right && r.top >= f.top && r.height >= 12),
      leftDelta: r ? Math.round(r.left - f.left) : -99,
      scope: sc ? sc.getAttribute('data-scope') : null,
    };
  });
  expect(c0.hidden).toBe(false);
  expect(c0.inBounds).toBe(true);
  expect(c0.leftDelta).toBeGreaterThanOrEqual(0);
  expect(c0.scope).toBeNull();

  // 1b. Przytrzymanie + przeciągnięcie z lupką w lewo do poz. 0 i puszczenie (dokładny gest z nagrania 03:29)
  const fBox = await page.locator('#calcFormula').boundingBox();
  await page.mouse.move(fBox.x + fBox.width * 0.5, fBox.y + 30);
  await page.mouse.down();
  await waitLoupeOpen(page);
  await page.mouse.move(fBox.x + 2, fBox.y + 30, { steps: 8 });
  await settle(page);
  await page.mouse.up();
  await settle(page);
  expect((await selOf(page)).slice(0, 2)).toEqual([0, 0]);
  const cLoupe = await page.evaluate(() => {
    const f = document.getElementById('calcFormula').getBoundingClientRect();
    const c = document.querySelector('#calcFormula .calc-caret');
    const r = c ? c.getBoundingClientRect() : null;
    return { hidden: !c || c.hidden, inBounds: !!(r && r.left >= f.left && r.right <= f.right && r.top >= f.top) };
  });
  expect(cLoupe).toEqual({ hidden: false, inBounds: true });

  // 2. Wpis „6” na poz. 0 NIE wpada do licznika: dostajemy 6(F), bez podświetlenia licznika
  await k('6').click();
  await expect(page.locator('#calcExpr')).toHaveValue('6(' + F + ')');
  const after6 = await page.evaluate(() => {
    const sc = document.querySelector('#calcFormula [data-scope].is-active-scope');
    return {
      scope: sc ? sc.getAttribute('data-scope') : null,
      text: (document.querySelector('#calcFormula .calc-formula-ink') || {}).textContent || '',
    };
  });
  expect(after6.scope).toBeNull();
  expect(after6.text.startsWith('6')).toBe(true);

  // 3. Dopisanie „+” zdejmuje osłonę → 6+F, a dwa ⌫ wracają czysto do F na poz. 0
  await k('+').click();
  await expect(page.locator('#calcExpr')).toHaveValue('6+' + F);
  await util(page, 'bksp').click();
  await util(page, 'bksp').click();
  await expect(page.locator('#calcExpr')).toHaveValue(F);
  expect((await selOf(page)).slice(0, 2)).toEqual([0, 0]);

  // 4. „lim n→∞” na poz. 0 przed ułamkiem obejmuje go bez □ i od razu daje wynik 2/5
  await tab('calc').click();
  await limNInf(page, k);
  await expect(page.locator('#calcExpr')).toHaveValue('lim n→∞ ' + F);
  await expect(page.locator('#calcResult')).toHaveText('2/5');

  // 5. FormulaFlow animuje przesuwające się znaki także na długim (32-kawałkowym) ułamku
  const animCount = await page.evaluate(async () => {
    const inp = document.getElementById('calcExpr');
    const ink = document.querySelector('#calcFormula .calc-formula-ink');
    // Wpisz „+1” w liczniku (przed „)/”) przez zdarzenie input
    const idx = inp.value.indexOf(')/(');
    inp.value = inp.value.slice(0, idx) + '+1' + inp.value.slice(idx);
    inp.setSelectionRange(idx + 2, idx + 2);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // klatki, nie 60 ms: pod obciążeniem zegar spóźnia się i animacje zdążyłyby się skończyć
    return ink ? ink.getAnimations({ subtree: true }).length : 0;
  });
  expect(animCount).toBeGreaterThanOrEqual(10);

  // 6. Klawiatura fizyczna / beforeinput: wpis „6” i „+” przed (1)/(2) też nie wpada do licznika
  await type(page, '(1)/(2)');
  await expect(formula(page)).toBeVisible();
  await caretAt(page, 0);
  await page.keyboard.type('6');
  // drzewo Wzorów zapisuje 6 · ułamek bez dodatkowych nawiasów; liczy się, że ułamek został cały i 6 · 1/2 = 3
  await expect(page.locator('#calcExpr')).toHaveValue('6(1)/(2)');
  await expect(page.locator('#calcResult')).toHaveText('3');
  await page.keyboard.type('+');
  await expect(page.locator('#calcExpr')).toHaveValue('6+(1)/(2)');
});

test('lupka ma identyczną geometrię jak pole (data-unit przy lim n→∞ i okienka □ — 0 px rozjazdu kursora)', async ({ page }) => {
  await openWzory(page);
  await page.waitForFunction(() => { const sp = document.getElementById('appSplash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).pointerEvents === 'none' && !sp.classList.contains('is-hiding'); });
  await type(page, 'lim n→∞ (log_3(3n+1)-log_3(9n+7))');
  await expect(formula(page)).toBeVisible();

  const b3 = await page.evaluate(() => {
    const r = document.querySelector('#calcFormula [data-scope="base"]').getBoundingClientRect();
    return { x: r.right, y: (r.top + r.bottom) / 2 };
  });
  await page.mouse.move(b3.x, b3.y);
  await page.mouse.down();
  await waitLoupeOpen(page);

  const drift = await page.evaluate(() => {
    const fInk = document.querySelector('#calcFormula .calc-formula-ink');
    const lInk = document.querySelector('.calc-loupe-ink');
    const f3 = fInk.querySelector('[data-scope="base"]').getBoundingClientRect();
    const l3 = lInk.querySelector('[data-scope="base"]').getBoundingClientRect();
    const fC = document.querySelector('#calcFormula .calc-caret').getBoundingClientRect();
    const lC = document.querySelector('.calc-loupe-caret').getBoundingClientRect();
    const fRel = fC.left - f3.right;
    const lRel = (lC.left - l3.right) / 1.45;
    return {
      offsetDiff: Math.abs(fInk.offsetWidth - lInk.offsetWidth),
      caretDriftPx: Math.abs(fRel - lRel),
    };
  });
  await page.mouse.up();
  expect(drift.offsetDiff).toBeLessThanOrEqual(1);
  expect(drift.caretDriftPx).toBeLessThanOrEqual(1);
});
