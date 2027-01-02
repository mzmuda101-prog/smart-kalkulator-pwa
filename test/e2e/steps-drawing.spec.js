// ============================================================
//  KROKI JAK NA KARTCE (spec 5.12, etap 3): szuflada kroków rysuje każdy krok,
//  krok „Wzór na e” zniknął — wzór jest podkreślony w kroku, w którym działa,
//  stuknięcie → dymek, „Więcej” → widok, „Wróć” → to samo miejsce w krokach.
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });
// [EN] karta kroku po etykiecie — także kroku schowanego pod „Pokaż, jak” (karta główna zawiera karty podkroków, więc etykieta bezpośrednio w karcie)
const stepItem = (/** @type {any} */ page, /** @type {string} */ text) => page.locator('#stepsView .steps-item', { has: page.locator(':scope > .steps-head > .steps-co', { hasText: text }) });
// [EN] karta sposobu u góry (nowy ekran kroków, makieta 3): nazwa w <b>, pod nią tagi i liczba kroków
const way = (/** @type {any} */ page, /** @type {string} */ name) => page.locator('#stepsView .steps-way', { has: page.locator('b', { hasText: name }) });

test('lim n→∞ (1 − π/n)^n (stary krok przez adapter): kroki narysowane, wzór na e w dymku i w „Więcej”', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('lim n→∞ (1-π/n)^n'); // π: poza klasą natywną, zostaje adapter
  await page.locator('#calcExplainTip').click();
  await expect(way(page, 'Dorabianie jedynki')).toHaveAttribute('aria-pressed', 'true'); // polecany pierwszy (spec 2026-12-05)
  const steps = page.locator('#stepsView .steps-item');
  await expect(steps).toHaveCount(4);
  await expect(page.locator('#stepsView .steps-ink.is-drawn')).toHaveCount(4);
  // to, co widać, nie ma zapisu z klawiatury
  const visible = await page.locator('#stepsView .steps-ink').allInnerTexts();
  for (const t of visible) expect(t).not.toMatch(/sqrt\(|\^\(/);
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Wzór na e' })).toHaveCount(0);
  // czytnik ekranu dostaje zapis kroku, rysunek jest ukryty
  await expect(page.locator('#stepsView .steps-ink').first()).toHaveAttribute('aria-hidden', 'true');

  // „dlaczego” pod każdym krokiem poza „Wynik” (plan kroków 3c), wzory w zdaniu narysowane
  await expect(page.locator('#stepsView .steps-why')).toHaveCount(3);
  await expect(page.locator('#stepsView .steps-item').first().locator('.steps-why')).toContainText('zbliża się do 1');
  await expect(page.locator('#stepsView .steps-why .steps-tex .ML__latex, #stepsView .steps-why .steps-tex .ML__base').first()).toBeAttached();
  await expect(page.locator('#stepsView .steps-item.is-final .steps-why')).toHaveCount(0);

  const hit = page.locator('#stepsView .steps-ink [data-formula="e"]');
  await expect(hit).toHaveCount(1);
  await hit.click();
  const pop = page.locator('#stepsView .steps-pop');
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('Wzór na liczbę e');
  await expect(page.locator('#stepsView .steps-formula-sr[data-formula="e"]')).toHaveAttribute('aria-expanded', 'true');

  await pop.getByRole('button', { name: /W podręczniku/ }).click(); // „Więcej” = to samo hasło w podręczniku
  await expect(page.locator('#panel-podrecznik')).toBeVisible();
  await expect(page.locator('#hbView h2')).toHaveText('Wzór na liczbę e');
  await expect(page.locator('#hbView .hb-back')).toBeFocused();
  await expect(page.locator('#hbView .hb-back')).toContainText('Wróć do kroków');
  await page.locator('#hbView .hb-back').click();
  await expect(steps).toHaveCount(4);
  await expect(pop).toBeVisible(); // wracamy do tego samego miejsca, dymek dalej otwarty
  await expect(page.locator('#stepsView .steps-formula-sr[data-formula="e"]')).toBeFocused();

  await hit.click(); // drugie stuknięcie zamyka
  await expect(pop).toHaveCount(0);

  // w tym samym kroku (Kolorowa potęga dąży do e): klik w czarną resztę wzoru tylko zamyka dymek — „Pokaż, jak” rozwija
  // łącze albo widoczny fioletowy fragment, nie niewidoczne pole obok niebieskiej reguły (Mateusz 2026-12-05)
  await hit.click();
  await expect(pop).toBeVisible();
  const eStep = stepItem(page, 'Kolorowa potęga dąży do e');
  const eHow = eStep.locator(':scope > .steps-links > .steps-how');
  await expect(eHow).toHaveAttribute('aria-expanded', 'false');
  const limLoc = eStep.locator(':scope > .steps-math .steps-ink .steps-chunk').first();
  // click() sam przewija krok na widok i czeka, aż nic go nie zasłania (arkusz kroków przewija się, dymek bywa nad wzorem);
  // klik we współrzędne z boundingBox mierzonego wcześniej trafiał pod obciążeniem w dymek albo pasek sposobów
  await limLoc.click({ position: { x: 6, y: 8 } }); // „lim” na początku wzoru
  await expect(pop).toHaveCount(0);
  await expect(eHow).toHaveAttribute('aria-expanded', 'false');
  await eHow.click();
  await expect(eHow).toHaveAttribute('aria-expanded', 'true');
});

test('„dlaczego” zależy od kroku obok: po sprzężeniu mówi o pierwiastkach', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_WHY);
  // [EN] sposób natywny (od v1.08.00 ∛ natywnie): ∛ w liczniku, √ w mianowniku, redukcja po każdej stronie osobno
  await page.locator('#calcExpr').fill('lim x→2 (∛(2x-3)-1)/(sqrt(x+2)-2)');
  await page.locator('#calcExplainTip').click();
  await page.getByRole('button', { name: 'Wszystkie szczegóły' }).click(); // [EN] redukcja jest pod „Pokaż, jak”
  // [EN] 2x − 3 − 1 i x + 2 − 4: przed nawiasem nie ma minusa, więc zdanie mówi o pierwiastkach, które już zniknęły (S138)
  const red = stepItem(page, 'Redukujemy wyrazy podobne');
  await expect(red).toHaveCount(2);
  await expect(red.nth(0).locator(':scope > .steps-why')).toContainText('Pierwiastki już zniknęły, więc w liczniku');
  await expect(red.nth(1).locator(':scope > .steps-why')).toContainText('Pierwiastki już zniknęły, więc w mianowniku');
  await expect(red.locator(':scope > .steps-why', { hasText: 'nawias' })).toHaveCount(0);
});

test('wspólny mianownik: pary w dwóch kolorach, nic nie wychodzi poza kartę na 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('lim n→∞ ((6n^2+1)/(3n+2)-(4n^2+3)/(2n+1))');
  await page.locator('#calcExplainTip').click();
  await page.getByRole('button', { name: 'Wszystkie szczegóły' }).click(); // [EN] rozwinięte „Pokaż, jak” i szczegóły mnożenia
  // sposób natywny (E2b): podkrok „Wymnażamy nawiasy” barwi dwa iloczyny na dwa kolory (ścieżki zmiana.gdzie: a, b)
  const item = stepItem(page, 'Wymnażamy nawiasy w liczniku');
  await expect(item.locator('[data-pair="a"]').first()).toBeVisible();
  await expect(item.locator('[data-pair="b"]').first()).toBeVisible();
  const color = (/** @type {string} */ p) => item.locator(`[data-pair="${p}"]`).first().evaluate(el => getComputedStyle(el).color);
  expect(await color('a')).not.toBe(await color('b'));
  await expect(item.locator('.steps-sr')).not.toContainText(/[⦃⦄⦅⦆]/);
  const over = await page.locator('#stepsView .steps-item').evaluateAll(els => els.filter(el => [...el.querySelectorAll('.steps-chunk')]
    .some(c => c.getBoundingClientRect().left + (c.classList.contains('is-wide') ? c.clientWidth : c.scrollWidth) > el.getBoundingClientRect().right)).length);
  expect(over).toBe(0);
});

test('sprzężenie w mianowniku: długi krok nie wychodzi poza kartę na 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('lim n→∞ 1/(sqrt(4n+5sqrt(n))-sqrt(4n-3sqrt(n)))');
  await page.locator('#calcExplainTip').click();
  await page.getByRole('button', { name: 'Wszystkie szczegóły' }).click(); // [EN] sprzężenie jest pod „Pokaż, jak”
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Mnożymy przez sprzężenie' })).toBeVisible();
  const over = await page.locator('#stepsView .steps-item').evaluateAll(els => els.filter(el => [...el.querySelectorAll('.steps-chunk')]
    .some(c => c.getBoundingClientRect().left + (c.classList.contains('is-wide') ? c.clientWidth : c.scrollWidth) > el.getBoundingClientRect().right)).length);
  expect(over).toBe(0);
});

test('klawiatura: Tab do wzoru, Enter otwiera dymek', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('lim n→∞ (1 + 1/n)^n');
  await page.locator('#calcExplainTip').click();
  const btn = page.locator('#stepsView .steps-formula-sr[data-formula="e"]');
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#stepsView .steps-pop')).toBeVisible();
});

test('sposoby: 0/0 — rozkład albo de l\'Hospital, karty sposobów nad krokami', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('lim x→4 (x^2-6x+8)/(3x^2-10x-8)');
  await page.locator('#calcExplainTip').click();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Rozkład na czynniki', "de l'Hospital"]); // polecany, potem reszta; Horner to wariant rozkładu
  await expect(ways.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(ways.nth(0).locator('i')).toContainText('polecany');
  await way(page, "de l'Hospital").click();
  await expect(page.locator('#stepsView .steps-co').nth(1)).toContainText("Stosujemy regułę de l'Hospitala"); // sposób natywny (E2b)
  await expect(way(page, "de l'Hospital")).toBeFocused();
  await way(page, 'Rozkład na czynniki').click();
  const horner = page.locator('#stepsView .steps-fork .steps-fork-btn', { hasText: 'Schemat Hornera' }); // rządek w miejscu rozwidlenia
  await horner.click();
  // [EN] Horner to rachunek na liczniku i mianowniku: schowany pod „Pokaż, jak” kroku z całą granicą (spec 2026-12-01-kroki-kontekst)
  await expect(page.locator('#stepsView .steps-co').nth(1)).toContainText('Rozkładamy na czynniki');
  await expect(stepItem(page, 'Dzielimy schematem Hornera w liczniku')).toHaveClass(/is-sub/); // natywnie (E2c): osobno licznik i mianownik
  await expect(page.locator('#stepsView .steps-horner')).toHaveCount(2);
  await expect(horner).toHaveAttribute('aria-pressed', 'true');
  await expect(horner).toBeFocused();
  await expect(page.locator('#stepsView .steps-item.is-final')).toContainText('1');
  // jedno rozwiązanie — bez przełącznika
  await page.keyboard.press('Escape');
  await page.locator('#calcExpr').fill('lim x→2 (x+1)/(x+3)');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-item').first()).toBeVisible();
  await expect(page.locator('#stepsView .steps-ways')).toHaveCount(0);
});

test('dymek: liczby z zadania, przycisk „W podręczniku”, Esc zamyka dymek, nie szufladę', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('rozwiąż 2x^2 - 10x + 12 = 0');
  await page.locator('#calcExplainTip').click();
  await page.locator('#stepsView .steps-ink [data-formula="delta"]').first().click();
  const pop = page.locator('#stepsView .steps-pop');
  await expect(pop.locator('.steps-pop-here')).toContainText('W tym zadaniu');
  await expect(pop.locator('.steps-pop-here .ML__latex, .steps-pop-here .ML__base').first()).toBeAttached(); // narysowane, nie tekst
  await expect(pop.locator('.steps-pop-here .steps-sr')).toHaveText('a = 2, b = −10, c = 12'); // czytnik ekranu: liczby jako tekst
  await expect(pop.getByRole('button', { name: /W podręczniku/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(page.locator('#commandHelpDrawer')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#stepsView .steps-formula-sr[data-formula="delta"]').first()).toBeFocused();
});

test('sposoby: polecany pierwszy (1^∞ → dorabianie jedynki), bez polecanego najkrótszy (układ → przeciwne współczynniki, nie wyznaczniki)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  const open = async (q) => {
    await page.locator('#calcExpr').fill(q);
    await page.locator('#calcExplainTip').click();
    await expect(page.locator('#stepsView .steps-ways')).toBeVisible();
  };
  const active = page.locator('#stepsView .steps-way[aria-pressed="true"] b');
  await open('lim n→∞ ((3n^2+4n+1)/(3n^2-2n+5))^(4n+3)');
  await expect(active).toHaveText('Dorabianie jedynki');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Wyciągamy jedynkę z ułamka' })).toHaveCount(1); // sposób natywny (E2)
  await way(page, 'Wzór skrócony').click();
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Używamy wzoru dla typu' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await open('rozwiąż 2x + y = 7, x - y = 2');
  await expect(active).toHaveText('Przeciwne współczynniki');
  await expect(page.locator('#stepsView .steps-way b').last()).toHaveText('Wyznaczniki');
});

test('schemat Hornera: tabelka pod krokiem (współczynniki, iloczyny po skosie, sumy), delta domyślnie (polecana)', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('rozwiąż x^3 - 6x^2 + 11x - 6 = 0');
  await page.locator('#calcExplainTip').click();
  const t = page.locator('#stepsView .steps-horner');
  await expect(t).toHaveCount(1);
  await expect(t).toHaveAttribute('aria-label', /Schemat Hornera/);
  const rows = t.locator('tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('td')).toHaveText(['', '1', '−6', '11', '−6']);
  await expect(rows.nth(1).locator('td')).toHaveText(['1', '', '1', '−5', '6']);
  await expect(rows.nth(2).locator('td')).toHaveText(['', '1', '−5', '6', '0']);
  await expect(rows.nth(1).locator('svg')).toHaveCount(3); // strzałka po skosie przy każdym iloczynie
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await page.locator('#calcExpr').fill('rozwiąż x^2 - 5x + 6 = 0');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-way[aria-pressed="true"] b')).toHaveText('Delta'); // polecany (spec 2026-12-05, 9.2)
});

test('schemat Hornera stopnia 5 na wąskim ekranie: tabelka przewija się w swoim pudełku, strona nie', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('rozwiąż x^5-15x^4+85x^3-225x^2+274x-120=0');
  await page.locator('#calcExplainTip').click();
  const box = page.locator('#stepsView .steps-horner-wrap').first();
  await expect(box).toBeVisible();
  const r = await box.evaluate((el) => ({ ox: getComputedStyle(el).overflowX, fits: el.getBoundingClientRect().right <= el.closest('.steps-item').getBoundingClientRect().right + 0.5, scrolls: el.scrollWidth > el.clientWidth }));
  expect(r.ox).toBe('auto');
  expect(r.fits).toBe(true); // tabelka nie wychodzi poza kartę, przewija się w swoim pudełku
  expect(r.scrolls).toBe(true); // shortcut: długi zapis dzielenia nad tabelką wciąż rozpycha kartę — etap 4 (długie wzory)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  await expect(page.locator('#stepsView .steps-horner').first()).toHaveAttribute('aria-label', /iloraz .*; reszta 0/);
});

test('granica 0/0: dwie tabelki Hornera z podpisami, mieszczą się na 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('lim x→2 (x^4-13x^2+36)/(x^3-2x^2+x-2)');
  await page.locator('#calcExplainTip').click();
  await expect(way(page, 'Rozkład na czynniki')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#stepsView .steps-fork .steps-fork-btn', { hasText: 'Schemat Hornera' }).click(); // tabelki są w wariancie „Schemat Hornera”
  await expect(page.locator('#stepsView .steps-horner')).toHaveCount(2);
  await expect(page.locator('#stepsView .steps-horner-name')).toHaveText(['Licznik', 'Mianownik']);
  await expect(page.locator('#stepsView .steps-horner-name').first()).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#stepsView .steps-horner').first()).toHaveAttribute('aria-label', /^Licznik: Schemat Hornera dla r = 2/);
  const fits = await page.locator('#stepsView .steps-horner-wrap').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right <= el.closest('.steps-item').getBoundingClientRect().right + 0.5));
  expect(fits).toEqual([true, true]);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test('karty sposobów: 0/0 — „Rozkład na czynniki” pierwszy (polecany) i wciśnięty', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  for (const expr of ['lim x→2 (x^2-4)/(x^2-5x+6)', 'lim x→4 (x^2-6x+8)/(3x^2-10x-8)']) {
    await page.locator('#calcExpr').fill(expr);
    await page.locator('#calcExplainTip').click();
    const ways = page.locator('#stepsView .steps-way');
    await expect(ways.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(ways.nth(0).locator('b')).toHaveText('Rozkład na czynniki');
    await page.keyboard.press('Escape');
  }
});

test('krok z regułą bez koloru: pogrubione łącze „Reguła” otwiera kartę, Esc oddaje fokus', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('rozwiąż x^2-5x+6=0');
  await page.locator('#calcExplainTip').click();
  await expect(way(page, 'Delta')).toHaveAttribute('aria-pressed', 'true');
  const item = stepItem(page, 'Liczę pierwiastek z delty');
  const btn = item.locator(':scope > .steps-links button.steps-rule-link');
  await expect(btn).toHaveCount(1);
  await expect(btn).toContainText(/^Reguła:/);
  await expect(item.locator('.steps-formula-sr')).toHaveCount(0); // jedna kontrolka na dymek
  const box = await btn.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(24);
  expect(box.height).toBeGreaterThanOrEqual(24);
  await btn.click();
  const pop = page.locator('#stepsView .steps-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('.steps-pop-name')).not.toBeEmpty();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(pop).toHaveCount(0);
  await expect(btn).toBeFocused();
  // krok z kolorowym fragmentem nie ma takiego przycisku
  await expect(page.locator('#stepsView .steps-item:has(> .steps-math .steps-ink [data-formula]) > .steps-links .steps-rule-link')).toHaveCount(0);
});

test('Pokaż, jak: licznik i mianownik w kolorach, rachunek zwinięty i zachowuje przycisk reguły', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_FORMULAS);
  await page.locator('#calcExpr').fill('lim n→∞ (sqrt(3n+7)-sqrt(3n-2))/(∛(n+4)-∛(n+1))'); // stary sposób (adapter): ze √ na dole to już natywne „Sprzężenie”
  await page.locator('#calcExplainTip').click();
  const top = stepItem(page, 'W liczniku: pozbywamy się różnicy pierwiastków');
  await expect(top).toBeVisible();
  await expect(top.locator(':scope > .steps-why')).not.toContainText('Pokaż, jak');
  const pairs = top.locator(':scope > .steps-math [data-pair="a"]');
  await expect(pairs).toHaveCount(2);
  const how = top.locator(':scope > .steps-links > .steps-how');
  await expect(how).toHaveAttribute('aria-expanded', 'false');
  await expect(how).toContainText('Pokaż, jak');
  const sub = top.locator('.steps-sublist > .steps-item');
  await expect(sub.first()).toBeHidden();
  // stuknięcie bezpośrednio w kolorowy wyraz rozwija podkroki (jak w Photomath)
  await pairs.first().click();
  await expect(how).toHaveAttribute('aria-expanded', 'true');
  await expect(top).toHaveClass(/is-how-open/);
  await expect(how).toContainText('Zwiń');
  await expect(sub).toHaveCount(1);
  await expect(sub.first()).toBeVisible();
  await expect(sub.first().locator(':scope > .steps-head > .steps-num')).toHaveText('2.1');
  // uproszczony wynik (9) jest od razu w 2.1, a po kliknięciu rozwija się redukcja wyrazów podobnych
  const redTrig = sub.first().locator(':scope > .steps-math [data-detail="2"]');
  const redBox = sub.first().locator(':scope > .steps-math .steps-details[data-for="2"]');
  await expect(redTrig).toBeVisible();
  await expect(redBox).not.toHaveClass(/is-open/);
  await redTrig.click();
  await expect(redBox).toHaveClass(/is-open/);
  await redTrig.click();
  await expect(redBox).not.toHaveClass(/is-open/);
  // klikalny kolorowy fragment: lekkie tło ~7% (makieta 3), nie mocne zakreślenie
  // tło leży pod fragmentem jako jedna warstwa .steps-hl (markBoxes) — wspólne dla wszystkich części fragmentu
  const pairBgOpen = await pairs.first().evaluate((el) => getComputedStyle(el.closest('.steps-chunk').querySelector(':scope > .steps-hl.is-how')).backgroundColor);
  expect(pairBgOpen).not.toBe('rgba(0, 0, 0, 0)');
  expect(Number((/[,/]\s*([\d.]+)\)$/.exec(pairBgOpen) || [0, 1])[1])).toBeLessThan(0.15); // rgba(…, a) albo color(srgb … / a)
  // stuknięcie w kolorowy wyraz po prawej stronie „=” zwija z powrotem
  await pairs.nth(1).click();
  await expect(how).toHaveAttribute('aria-expanded', 'false');
  await expect(top).not.toHaveClass(/is-how-open/);
  await expect(sub.first()).toBeHidden();
  // przycisk „Pokaż, jak” dalej działa tak samo
  await how.click();
  await expect(how).toHaveAttribute('aria-expanded', 'true');
  await expect(sub.first()).toBeVisible();
  const den = stepItem(page, 'W mianowniku: pozbywamy się różnicy pierwiastków');
  const denPairs = den.locator(':scope > .steps-math [data-pair="b"]');
  await expect(denPairs).toHaveCount(2);
  // kliknięcie w kolorowy mianownik pod kreską ułamkową musi naprawdę otwierać „Pokaż, jak” (bez blokady .ML__vlist)
  const denHow = den.locator(':scope > .steps-links > .steps-how');
  await denPairs.first().click();
  await expect(denHow).toHaveAttribute('aria-expanded', 'true');
  await expect(den.locator('.steps-sublist > .steps-item')).toHaveCount(1);
  await expect(den.locator('.steps-sublist > .steps-item').first().locator(':scope > .steps-math [data-detail="2"]')).toBeVisible();
  await denPairs.nth(1).click();
  await expect(denHow).toHaveAttribute('aria-expanded', 'false');
  // krok zmieniający całość (wyłączanie przed nawias): fioletowe wyrażenie klikalne „na czuja”, samo lim czarne, klik w podkrok nie zwija
  const pull = stepItem(page, 'Wyłączamy najwyższe potęgi przed nawias');
  await expect(pull).toHaveClass(/has-how-whole/);
  const pullHow = pull.locator(':scope > .steps-links > .steps-how');
  const pullInk = pull.locator(':scope > .steps-math .steps-ink');
  const pullChunk = pullInk.locator('> .steps-chunk').first();
  await expect(pullHow).toHaveAttribute('aria-expanded', 'false');
  await pullChunk.click();
  await expect(pullHow).toHaveAttribute('aria-expanded', 'true');
  await expect(pull.locator('.steps-sublist > .steps-item').first().locator(':scope > .steps-links .steps-rule-link')).toHaveCount(1); // podkrok ma swoje łącze do reguły
  const pullInkColor = await pullInk.evaluate((el) => getComputedStyle(el).color);
  const pullHowColor = await pullHow.evaluate((el) => getComputedStyle(el).color);
  const pullLimColor = await pullInk.locator('.ML__op-group:has(.ML__vlist-t)').first().evaluate((el) => getComputedStyle(el).color);
  expect(pullInkColor).toBe(pullHowColor);
  expect(pullLimColor).not.toBe(pullHowColor);
  await pull.locator('.steps-sublist > .steps-item').first().locator(':scope > .steps-math .steps-ink > .steps-chunk').first().click();
  await expect(pullHow).toHaveAttribute('aria-expanded', 'true'); // klik w podkrok nie zwija rodzica
  await pullChunk.click();
  await expect(pullHow).toHaveAttribute('aria-expanded', 'false');
  // ciągłość koloru: przycisk „Pokaż, jak” dziedziczy kolor kawałka (licznik ≠ mianownik)
  const topHowColor = await how.evaluate((el) => getComputedStyle(el).color);
  const topPairColor = await pairs.first().evaluate((el) => getComputedStyle(el).color);
  const denHowColor = await denHow.evaluate((el) => getComputedStyle(el).color);
  const denPairColor = await denPairs.first().evaluate((el) => getComputedStyle(el).color);
  expect(topHowColor).toBe(topPairColor);
  expect(denHowColor).toBe(denPairColor);
  expect(topHowColor).not.toBe(denHowColor);
  await how.click();
  await expect(how).toHaveAttribute('aria-expanded', 'false');
  await expect(sub.first()).toBeHidden();

  // w kroku has-how-whole z funkcją trygonometryczną: lim czarne, ale cos zostaje fioletowy (nie łapie go reguła na lim)
  await page.keyboard.press('Escape');
  await page.locator('#calcExpr').fill('lim x→0 1/(1-cos(x))');
  await page.locator('#calcExplainTip').click();
  const trigStep = stepItem(page, 'Granice jednostronne są równe');
  const trigInk = trigStep.locator(':scope > .steps-math .steps-ink');
  const trigColor = await trigInk.evaluate((el) => getComputedStyle(el).color);
  const trigLimColor = await trigInk.locator('.ML__op-group:has(.ML__vlist-t)').first().evaluate((el) => getComputedStyle(el).color);
  const trigCosColor = await trigInk.locator('.ML__op-group:not(:has(.ML__vlist-t))').first().evaluate((el) => getComputedStyle(el).color);
  expect(trigLimColor).not.toBe(trigColor);
  expect(trigCosColor).toBe(trigColor);

  // dwa fragmenty z przerywaną linią (⟪…⟫) w jednym kroku dostają różne kolory pary (a ≠ b)
  await page.keyboard.press('Escape');
  await page.locator('#calcExpr').fill('lim x→-∞ (sqrt(4x^4+5x^3)-2sqrt(4x^4+3x^3)+sqrt(4x^4+x^3))'); // adapter (przy +∞ natywne „Sprzężenie całości”)
  await page.locator('#calcExplainTip').click();
  const d1 = page.locator('#stepsView .steps-ink [data-detail="1"]').first();
  const d2 = page.locator('#stepsView .steps-ink [data-detail="2"]').first();
  await expect(d1).toBeVisible();
  await expect(d2).toBeVisible();
  const b1 = await d1.evaluate((el) => getComputedStyle(el).borderBottomColor);
  const b2 = await d2.evaluate((el) => getComputedStyle(el).borderBottomColor);
  expect(b1).not.toBe(b2);
  // trzy pierwiastki mają 3 różne kolory bez skrótów a+b / b+c, a rozwinięte linie ↳2 łamią się w osobnych wierszach
  const s3 = stepItem(page, 'Mnożymy przez sprzężenie').first();
  await expect(s3.locator('.steps-sr')).not.toContainText(/a \+ b|b \+ c/);
  const colors = await Promise.all(['a', 'b', 'c'].map((p) => s3.locator(`[data-pair="${p}"]`).first().evaluate((el) => getComputedStyle(el).color)));
  expect(new Set(colors).size).toBe(3);
  await d2.click();
  const det2 = s3.locator('.steps-details[data-for="2"] .steps-details-in');
  await expect(s3.locator('.steps-details[data-for="2"]')).toHaveClass(/is-open/);
  const rowTops = await det2.locator('> .steps-br').evaluateAll((brs) => brs.map((br) => Math.round(br.getBoundingClientRect().top)));
  expect(rowTops.length).toBeGreaterThanOrEqual(1);
  const firstTop = await det2.locator('> .steps-chunk').first().evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const lastTop = await det2.locator('> .steps-chunk').last().evaluate((el) => Math.round(el.getBoundingClientRect().top));
  expect(lastTop).toBeGreaterThan(firstTop);
  // przewijany wzór ma wygaszanie krawędzi tylko po stronie, w którą jest co przewinąć
  const wide = s3.locator(':scope > .steps-math .steps-chunk.is-wide').first();
  await wide.evaluate((el) => { el.scrollLeft = 0; el.dispatchEvent(new Event('scroll')); });
  await expect(wide).toHaveClass(/can-scroll-end/);
  await expect(wide).not.toHaveClass(/can-scroll-start/);
  await wide.evaluate((el) => { el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2); el.dispatchEvent(new Event('scroll')); });
  await expect(wide).toHaveClass(/can-scroll-start/);
  await expect(wide).toHaveClass(/can-scroll-end/);
  await wide.evaluate((el) => { el.scrollLeft = el.scrollWidth; el.dispatchEvent(new Event('scroll')); });
  await expect(wide).toHaveClass(/can-scroll-start/);
  await expect(wide).not.toHaveClass(/can-scroll-end/);
  // dymek „W tym zadaniu” przy grupowaniu 3 pierwiastków pokazuje a i b każdej różnicy (środkowy pierwiastek jest w obu) bez surowych znaczników w .steps-sr
  const s2 = stepItem(page, 'Grupujemy w dwie różnice');
  await s2.locator(':scope > .steps-links .steps-rule-link').click();
  const pop = page.locator('#stepsView .steps-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('.steps-pop-here-ink [data-pair="a"]')).toHaveCount(1);
  await expect(pop.locator('.steps-pop-here-ink [data-pair="b"]')).toHaveCount(2);
  await expect(pop.locator('.steps-pop-here-ink [data-pair="c"]')).toHaveCount(1);
  await expect(pop.locator('.steps-pop-here .steps-sr')).not.toContainText(/[⦃⦄⦅⦆⦇⦈]/);
});

test('warianty: rządek w miejscu rozwidlenia podmienia kroki poniżej, wyżej nic się nie zmienia', async ({ page }) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX);
  await page.locator('#calcExpr').fill('lim x→-∞ (sqrt(x^2-7x)+sqrt(x^2-3x)+2x)'); // adapter (przy +∞ natywne)
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ways')).toHaveCount(0); // jeden pomysł (sprzężenie) — bez górnego przełącznika
  const fork = page.locator('#stepsView .steps-fork');
  await expect(fork).toHaveCount(1);
  const opts = fork.locator('.steps-fork-btn');
  await expect(opts).toHaveCount(2);
  await expect(opts.nth(0)).toHaveAttribute('aria-pressed', 'true'); // domyślnie mniej widocznych kroków: rozbicie na pary
  await expect(opts.nth(0)).toContainText('Rozbijamy na dwie różnice');
  await expect(stepItem(page, 'Liczymy pierwszą różnicę')).toBeVisible();
  const first = await page.locator('#stepsView .steps-list > .steps-item').first().textContent();
  await opts.nth(1).click();
  await expect(fork.locator('[aria-pressed="true"]')).toContainText('Sprzężenie całości');
  await expect(fork.locator('[aria-pressed="true"]')).toBeFocused();
  await expect(page.locator('#stepsView .steps-list > .steps-item').first()).toHaveText(first || '');
  await expect(stepItem(page, 'Liczymy pierwszą różnicę')).toHaveCount(0);
  await expect(page.locator('#stepsView .steps-item.is-final')).toContainText('5');
  await page.locator('#stepsView .steps-fork .steps-fork-btn').nth(0).click(); // i z powrotem
  await expect(stepItem(page, 'Liczymy pierwszą różnicę')).toBeVisible();
});
