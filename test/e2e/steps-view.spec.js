// ============================================================
//  NOWY EKRAN KROKÓW (spec 2026-12-05-przebudowa-krokow, makieta 3): ścieżka ucznia przez całe rozwiązanie —
//  karty sposobów, rozwidlenie, „Pokaż przejście”, „Pokaż, jak”, karta reguły, pojęcie, Dopytaj „Pokaż na liczbach”,
//  odtwarzacz (Dalej, strzałki), sprawdzenie (tabela, dotyk wykresu), przybliżenie e, Esc po kolei, 360 px bez przewijania w bok.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

/** @param {any} page @param {string} q */
async function openSteps(page, q) {
  await page.locator('#calcExpr').fill(q);
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
}
/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_STEPS_VIEW);
}

test('1^∞: karty sposobów, Dopytaj na liczbach, przejście, sprawdzenie z wykresem, odtwarzacz', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await boot(page);
  await openSteps(page, 'lim n→∞ ((n+3)/(n+1))^(2n)');
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Dorabianie jedynki', 'Dwie granice z e', 'Wzór skrócony', "Logarytm i de l'Hospital", 'Logarytm i ln(1+t)/t']); // polecany → najkrótszy → reszta (sposoby natywne E2)
  await expect(ways.nth(0).locator('i')).toContainText('polecany');
  await expect(ways.nth(1).locator('i')).toContainText('najkrótszy');

  // Dopytaj: „Pokaż na liczbach” liczone przez silnik, odpowiedź dopisana jak wiadomość, pytanie raz
  const q = page.locator('#stepsView .steps-q', { hasText: 'Pokaż na liczbach' }).first();
  await q.click();
  const ans = page.locator('#stepsView .steps-ba').first();
  await expect(ans).toContainText('Wychodzi to samo');
  await expect(ans.locator('.ML__latex, .ML__base').first()).toBeAttached();
  await expect(q).toBeDisabled();

  // „Pokaż przejście”: wzór przed pokazuje się w miejscu wzoru po
  const morph = page.locator('#stepsView .steps-link[data-act="morph"]').first();
  await morph.click();
  await expect(page.locator('#stepsView .steps-math.is-morph')).toHaveCount(1);

  // sprawdzenie na końcu: tabela 4 wierszy i wykres, dotyk zmienia podpis
  const check = page.locator('#stepsView .steps-check');
  await expect(check.locator('.steps-check-ok')).toContainText('54,59815');
  await expect(check.locator('tbody tr')).toHaveCount(4);
  const fig = check.locator('.steps-fig');
  await fig.scrollIntoViewIfNeeded();
  const before = await fig.locator('.steps-fig-val').textContent();
  const box = await fig.boundingBox();
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2);
  await expect(fig.locator('.steps-fig-val')).not.toHaveText(before || '');

  // nic nie wychodzi w bok na 360 px
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // inny sposób: karta wciśnięta, kroki inne
  await ways.nth(2).click();
  await expect(ways.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Używamy wzoru dla typu' })).not.toHaveCount(0);

  // odtwarzacz: Dalej, strzałki klawiatury, ostatni krok „Od początku”; wybór zapamiętany
  await page.locator('#stepsView .steps-mode-btn', { hasText: 'Odtwarzacz' }).click();
  const next = page.locator('#stepsView .steps-next');
  await expect(next).toContainText('Dalej (2 z');
  await next.click();
  await expect(next).toContainText('Dalej (3 z');
  await page.keyboard.press('ArrowLeft');
  await expect(next).toContainText('Dalej (2 z');
  await expect(page.locator('#stepsView .steps-player-card > .steps-item')).toHaveCount(1);
  const saved = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(' '));
  expect(saved).toContain('"stepsMode":"player"');
  await page.locator('#stepsView .steps-mode-btn', { hasText: 'Lista' }).click();
  await expect(page.locator('#stepsView .steps-player')).toHaveCount(0);
});

test('rozwidlenie, karta reguły, pojęcie i Esc po kolei', async ({ page }) => {
  await boot(page);
  await openSteps(page, 'rozwiąż x^2 - 5x + 6 = 0');
  // pojęcie w „dlaczego”: pogrubione, klik rozwija przypomnienie, Esc zwija i oddaje fokus
  const cpt = page.locator('#stepsView .steps-cpt', { hasText: 'deltę' }).first();
  await cpt.click();
  await expect(page.locator('#stepsView .steps-cbox')).toContainText('Przypomnienie: delta');
  await expect(cpt).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#stepsView .steps-cbox')).toHaveCount(0);
  await expect(cpt).toBeFocused();
  // karta reguły pod wzorem; Esc zamyka kartę, drugi Esc dopiero szufladę
  await page.locator('#stepsView .steps-ink [data-formula="delta"]').first().click();
  await expect(page.locator('#stepsView .steps-pop')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#stepsView .steps-pop')).toHaveCount(0);
  await expect(page.locator('#commandHelpDrawer')).toHaveAttribute('aria-hidden', 'false');
  await page.keyboard.press('Escape');
  await expect(page.locator('#commandHelpDrawer')).not.toHaveAttribute('aria-hidden', 'false');

  // rozwidlenie: wariant podmienia kroki poniżej, liczba kroków przy wariancie
  await openSteps(page, 'lim x→-∞ (sqrt(x^2-7x)+sqrt(x^2-3x)+2x)'); // adapter (przy +∞ natywne)
  const opts = page.locator('#stepsView .steps-fork-btn');
  await expect(opts.nth(0).locator('.steps-fork-n')).toContainText(/krok/);
  await opts.nth(1).click();
  await expect(opts.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(opts.nth(1)).toBeFocused();
});

test('przybliżenie wyniku z e: stuknięcie we wzór wyniku pokazuje „≈”', async ({ page }) => {
  await boot(page);
  await openSteps(page, 'lim n→∞ (n/(n+5))^(2n+3)');
  const fin = page.locator('#stepsView .steps-list:not(.steps-sublist) > .steps-item.is-final');
  await fin.locator(':scope > .steps-math .steps-ink').click();
  await expect(fin.locator(':scope > .steps-approx')).toHaveText(/^≈ 0,0000453999/);
  await fin.locator(':scope > .steps-math .steps-ink').click();
  await expect(fin.locator(':scope > .steps-approx')).toHaveCount(0);
});

test('fragment reguły to jedna całość: jedno tło pod podstawą i wykładnikiem, jedno stuknięcie (zrzut Mateusza 2026-12-05)', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 });
  await boot(page);
  // sposób natywny: niebieski fragment z drzewa (regułaGdzie) = cała potęga (1 + 1/aₙ)^aₙ
  await openSteps(page, 'lim n→∞ ((n^2+5n+1)/(n^2+2n+1))^(4n-3)');
  const item = page.locator('#stepsView .steps-item', { has: page.locator(':scope > .steps-head > .steps-co', { hasText: 'Mnożymy wykładnik przez 1' }) });
  const hl = item.locator('.steps-hl:not(.is-how)');
  await expect(hl).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  const covers = await item.evaluate((li) => {
    const box = li.querySelector('.steps-hl:not(.is-how)').getBoundingClientRect();
    const f = li.querySelector('.steps-ink [data-formula]');
    const out = [f, ...f.querySelectorAll('*')].filter((x) => { const q = x.getBoundingClientRect(); return !(q.width < 0.5 || q.height < 0.5
      || (q.left >= box.left - 0.5 && q.right <= box.right + 0.5 && q.top >= box.top - 0.5 && q.bottom <= box.bottom + 0.5)); });
    return out.length ? out.map((x) => x.className + ' ' + JSON.stringify(x.getBoundingClientRect()) + ' box ' + JSON.stringify(box)).join('\n') : true;
  });
  expect(covers).toBe(true); // tło obejmuje każdą część (także wysoki wykładnik)
  await hl.scrollIntoViewIfNeeded();
  const hb = await hl.boundingBox();
  await page.mouse.click(hb.x + 4, hb.y + 4); // róg tła, poza samym wzorem — prawdziwe trafienie palcem
  await expect(page.locator('#stepsView .steps-pop')).toContainText('Wzór na liczbę e');
  // Dopytaj z tekstów reguły: pytanie z wiązaniem kroku, odpowiedź z narysowanym wzorem
  await item.locator('.steps-q', { hasText: 'Co tu jest aₙ?' }).click();
  await expect(item.locator('.steps-ba').first().locator('.ML__latex, .ML__base').first()).toBeAttached();
  await page.keyboard.press('Escape');
  // stary krok (adapter): kolor pod potęgą zostaje w nawiasie, jedno tło
  await page.keyboard.press('Escape');
  await openSteps(page, 'lim n→∞ ((2n+sqrt(2n))/(2n+7sqrt(2n)))^(2+sqrt(2n))'); // √(2n) zostaje adapterowi
  const old = page.locator('#stepsView .steps-item', { has: page.locator(':scope > .steps-head > .steps-co', { hasText: 'Kolorowa potęga dąży do e' }) });
  await expect(old.locator('.steps-hl:not(.is-how)')).toHaveCount(1);
  await expect(old.locator('.steps-ink [data-formula]')).toHaveCount(1);
});

test('mgła wszędzie, gdzie coś chowa się w bok: karty sposobów (js/scroll-fade.js)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await boot(page);
  await openSteps(page, 'lim n→∞ ((n+3)/(n+1))^(2n)');
  const ways = page.locator('#stepsView .steps-ways');
  await expect(ways).toHaveClass(/h-fade/);
  await expect(ways).toHaveClass(/can-scroll-end/);
  await expect(ways).not.toHaveClass(/can-scroll-start/);
  await ways.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
  await expect(ways).toHaveClass(/can-scroll-start/);
  await expect(ways).not.toHaveClass(/can-scroll-end/);
  expect(await ways.evaluate((e) => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage)).toContain('linear-gradient');
});
