// @ts-check
// ============================================================
//  AUDYT TESTERÓW AI — TURA 2, PACZKA A + B (#34–#54):
//   #34: round-trip temperatury (°C, °F) po „=”
//   #35: Notatnik pigułka „łącznie / 4” ma kontrastowy tekst (nie niebieski na niebieskim)
//   #36: Komenda canvas w trybie ciemnym ma ciemne tło (nie #ffffff)
//   #37: Podręcznik przycisk „Spróbuj” w trybie ciemnym ma wysoki kontrast
//   #38: podgląd wzoru nie rozbija „0,003 g/cm^3” na (0,003g/c)*m^3
//   #39: podpowiedzi na żywo nie psują „14:30 + 2 h 45 min” ani nie mylą wymiarów
//   #40: Warsztat „Do notatki” w Pokryciu wstawia obliczalną linię bez błędu „?”
//   #41: zapis czasu „3 h 25 min * 2” do Notatnika zachowuje „6 h 50 min”
//   #42: Tryb Zdanie na 390 px pokazuje widoczny przycisk „Kopiuj”
//   #43: Ściąga i Kroki nie skaczą w pionie przy filtrowaniu / przełączaniu Lista↔Odtwarzacz
//   #44: Warsztat „Objętość” dla małych wymiarów w cm nie pokazuje „0 m³”
//   #45: Wzory — wstawienie ∫ₐᵇ do licznika □/□ renderuje rysunek wzoru (nie surowy tekst)
//   #46: Kalkulator VAT — „brutto 1230 na netto” i „netto z 1230” + format wyniku „brutto 1230”
//   #47: Podręcznik — po „Wróć do kroków” i nowym równaniu znika martwy „Wróć do kroków”
//   #48: Fokus wraca do #calcExpr po zamknięciu Ustawień (desktop) i po AC w trybie Zdanie
//   #49: round-trip „145 mins to timespan” zachowuje „145 min”
//   #50: Notatnik — „Pamiątki 40 eur na zł” zachowuje etykietę w Same wyniki; pusta sekcja bez tła w marginesie
//   #54: Komenda — pusty pasek #graphResult ukryty przed komendą
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });

async function boot(page) {
  await page.route(/api\.nbp\.pl|api\.frankfurter\./i, (route) => route.abort());
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_HANDBOOK);
}

test('#34 #49 #46: round-trip temperatury, timespan i frazy VAT brutto/netto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);

  // #34 temperatura round-trip
  await page.locator('#calcExpr').fill('350 F to C');
  await expect(page.locator('#calcResult')).toContainText('176,666667');
  await page.locator('#calcGrid .calc-btn[data-action="="]').click();
  await expect(page.locator('#calcResult')).toContainText('176,666667');
  await expect(page.locator('#calcResult')).toContainText('°C');

  // #49 timespan round-trip
  await page.locator('#calcExpr').fill('145 mins to timespan');
  await expect(page.locator('#calcResult')).toHaveText('2 h 25 min');
  await page.locator('#calcGrid .calc-btn[data-action="="]').click();
  await expect(page.locator('#calcExpr')).toHaveValue(/145\s*min/);
  await expect(page.locator('#calcResult')).toHaveText('2 h 25 min');

  // #46 brutto 1230 na netto + netto z 1230
  await page.locator('#calcExpr').fill('brutto 1230 na netto');
  await expect(page.locator('#calcResult')).toContainText('1');
  await expect(page.locator('#calcResult')).toContainText('000');
  await page.locator('#calcExpr').fill('netto z 1230');
  await expect(page.locator('#calcResult')).toContainText('000');
});

test('#35 #50 #41: Notatnik — kontrast pigułki łącznie/4, etykieta walutowa w Same wyniki, pusta sekcja i czas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('matm0_fx_rates', JSON.stringify({ rates: { PLN: 1, EUR: 4.45, USD: 4.0 }, ts: Date.now(), date: '2026-12-10', source: 'NBP' }));
  });
  await boot(page);
  await page.locator('#bottomNav [data-nav="notes"]').click();

  const npArea = page.locator('#npEditor textarea.np-text');
  await expect(npArea).toBeVisible();
  await npArea.fill([
    '# Nocleg',
    'Nocleg: 3 * 180 zł',
    'Pamiątki 40 eur na zł',
    'Czas: 3 h 25 min * 2',
    '# Podsumowanie',
    'do podziału: łącznie / 4',
  ].join('\n'));

  // #41 czas 6 h 50 min (nie 6,833333 h)
  await expect(page.locator('#npEditor .np-gutter')).toContainText('6 h 50 min');

  // #35 pigułka do podziału: łącznie / 4 musi mieć inny kolor tekstu niż tło!
  // Gutter bywa przebudowywany po pojawieniu się wyniku: element złapany wcześniej jest już odpięty i ma pusty getComputedStyle
  // (tak padło na CI: color === backgroundColor === ''). Pytamy więc świeżo o element w każdej próbie i dopiero z niego czytamy kolory.
  await expect.poll(() => page.evaluate(() => {
    const el = document.querySelectorAll('#npEditor .np-gutter-row')[5]?.querySelector('.np-res');
    if (!el || !el.isConnected) return 'brak elementu';
    const cs = getComputedStyle(el);
    return cs.color && cs.backgroundColor && cs.color !== cs.backgroundColor ? 'ok' : JSON.stringify({ color: cs.color, bg: cs.backgroundColor });
  })).toBe('ok');

  // #50 pusta sekcja # Podsumowanie nie ma klasy np-k-head na gutter-wrap (brak pustej niebieskiej pigułki)
  const emptySecHasBg = await page.locator('#npEditor .np-gutter-wrap').nth(4).evaluate((el) => el.classList.contains('np-k-head'));
  expect(emptySecHasBg).toBe(false);

  // #50 Same wyniki zachowuje etykietę „Pamiątki” dla „Pamiątki 40 eur na zł”
  await page.locator('#npExportBtn').click();
  await page.locator('#npFoldBtn').click();
  await expect(page.locator('#npEditor .np-fold-layer')).toContainText('Pamiątki');
});

test('#36 #37 #54: Ciemny motyw — ciemny canvas Komendy, kontrast .hb-try i ukryty pusty #graphResult', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);
  await page.locator('#themeToggleBtn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // #37 Podręcznik .hb-try ma ciemny tekst na jasnoniebieskim tle (wysoki kontrast)
  await page.locator('.tab-btn[data-tab="podrecznik"]').click();
  await page.locator('#hbView').getByRole('button', { name: /Równania i nierówności/ }).click();
  await page.locator('#hbView').getByRole('button', { name: /Delta/ }).click();
  const tryBtn = page.locator('#hbView .hb-try');
  await expect(tryBtn).toBeVisible();
  const tryColors = await tryBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    const parse = (s) => (s.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return { fgLum: lum(parse(cs.color)), bgLum: lum(parse(cs.backgroundColor)), fg: cs.color, bg: cs.backgroundColor };
  });
  expect(Math.abs(tryColors.bgLum - tryColors.fgLum)).toBeGreaterThan(95);

  // #36 #54 Komenda w ciemnym motywie: pusty #graphResult ukryty + ciemne tło canvasu (nie białe)
  await page.locator('.tab-btn[data-tab="komenda"]').click();
  await settle(page);
  await expect(page.locator('#graphResult')).toBeHidden();

  const px = await page.locator('#graphCanvas').evaluate((c) => {
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(4, 4, 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  // Ciemne tło: średnia jasność < 80 (białe miałoby ~248–255)
  expect((px[0] + px[1] + px[2]) / 3).toBeLessThan(80);
});

test('#38 #39 #48: brak błędnego MathLive dla g/cm^3, trafne podpowiedzi i fokus po Ustawieniach', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);

  // #38 0,003 g/cm^3 nie aktywuje rysunku MathLive
  await page.locator('#calcExpr').fill('0,003 g/cm^3');
  await expect(page.locator('#calcResult')).toContainText('3 kg/m³');
  await expect(page.locator('#calcFormula')).toBeHidden();

  // #39 5 km * 5 km nie podpowiada długości
  await page.locator('#calcExpr').fill('5 km * 5 km');
  await expect(page.locator('#calcResult')).toContainText('25 km²');
  await expect(page.locator('#calcLiveHint')).toBeHidden();

  // #48 zamknięcie Ustawień na desktopie (non-touch) zwraca fokus do #calcExpr
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsModal')).toBeVisible();
  await page.locator('#settingsClose').click();
  const isCoarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  if (!isCoarse) {
    await expect(page.locator('#calcExpr')).toBeFocused();
  }
});

test('#40 #44: Warsztat — Do notatki bez błędu ? oraz małe objętości w cm nie pokazują 0 m³', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#bottomNav [data-nav="tools"]').click();
  await page.locator('#toolsSheet .tools-sheet-item[data-tab="warsztat"]').click();

  // #44 Objętość w cm nie pokazuje „0 m³”
  const volDetails = page.locator('#panel-warsztat details').filter({ hasText: 'Objętość' }).first();
  await volDetails.locator('summary').click();
  await page.locator('#wsVolDimUnitToggle .unit-btn[data-voldimunit="cm"]').click();
  await page.locator('#wsVolL').fill('4.5');
  await page.locator('#wsVolW').fill('3.2');
  await page.locator('#wsVolD').fill('0.08');
  await expect(page.locator('#wsVolResult')).not.toContainText('0 m³');
  await expect(page.locator('#wsVolResult')).toContainText('cm³');

  // #40 Pokrycie „Do notatki” daje obliczalną linię bez „?”
  const covDetails = page.locator('#panel-warsztat details').filter({ hasText: 'Ilość materiału' }).first();
  await covDetails.locator('summary').click();
  await page.locator('#wsCovArea').fill('50.94');
  await page.locator('#wsCovRate').fill('12');
  await page.locator('#wsCovLayers').fill('2');
  await expect(page.locator('#wsCovResult')).toContainText('9,34');
  await covDetails.locator('.ws-res-btn', { hasText: 'Do notatki' }).click();

  await page.locator('#bottomNav [data-nav="notes"]').click();
  await expect(page.locator('#npEditor .np-res-warn')).toHaveCount(0);
  await expect(page.locator('#npEditor .np-gutter')).toContainText('9,34');
});

test('#42 #43 #48: Tryb Zdanie Kopiuj na 390 px, brak skoku arkusza Ściągi i Kroków', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);

  // #42 Kopiuj widoczne w Trybie Zdanie na 390 px + #48 AC trzyma fokus w Trybie Zdanie
  await page.locator('.calc-layout-toggle:visible').first().click();
  await page.locator('#calcExpr').fill('15% napiwku od 180 zł');
  await expect(page.locator('#calcCopyBtn')).toBeVisible();
  await page.locator('.calc-key-bar-key.is-clear').click();
  await expect(page.locator('#calcExpr')).toBeFocused();

  // #43 Ściąga: filtrowanie nie zrzuca pola wyszukiwania w dół (skok < 20 px)
  await page.locator('#calcHelpOpen').click();
  const helpSearch = page.locator('#helpSearch');
  await expect(helpSearch).toBeVisible();
  await settle(page); // koniec animacji wysuwania
  const topBefore = (await helpSearch.boundingBox()).y;
  await helpSearch.fill('ml');
  await settle(page);
  const topAfter = (await helpSearch.boundingBox()).y;
  expect(Math.abs(topAfter - topBefore)).toBeLessThan(20);
  await page.locator('#commandHelpClose').click();

  // #43 Kroki: przełączenie Lista ↔ Odtwarzacz nie skacze wysokością arkusza
  await page.locator('#calcExpr').fill('uprość 1-cos(x)^2');
  await page.locator('#calcExplainTip').click();
  const drawer = page.locator('#commandHelpDrawer');
  await expect(drawer).toBeVisible();
  await settle(page);
  const dBefore = (await drawer.boundingBox()).y;
  await page.locator('#stepsView .steps-mode button', { hasText: 'Odtwarzacz' }).click();
  await settle(page);
  const dAfter = (await drawer.boundingBox()).y;
  expect(Math.abs(dAfter - dBefore)).toBeLessThan(20);
});

test('#45 #47: zagnieżdżona całka w ułamku i brak martwego „Wróć do kroków” w Podręczniku', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);
  await page.waitForFunction(() => !!window.MATM0_TEX);

  // #45 (całka □ od □ do □)/(□) rysuje wzór w #calcFormula
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { hasText: '□/□' }).first().click();
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="calc"]').click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn[aria-label^="całka oznaczona"]').click();
  await expect(page.locator('#calcFormula')).toBeVisible();

  // #47 Wróć do kroków znika po powrocie do kroków, zamknięciu kroków i wpisaniu nowego równania
  await page.locator('#calcExpr').fill('rozwiąż x^2 - 5x + 6 = 0');
  await page.locator('#calcExplainTip').click();
  await page.locator('#stepsView .steps-ink [data-formula="delta"]').first().click();
  await page.locator('#stepsView .steps-pop').getByRole('button', { name: /W podręczniku/ }).click();
  await expect(page.locator('#hbView .hb-back-steps')).toBeVisible();
  await page.locator('#hbView .hb-back-steps').click();
  await page.locator('#commandHelpClose').click();
  await page.locator('#calcExpr').fill('2+2');
  await page.locator('.tab-btn[data-tab="podrecznik"]').click();
  await expect(page.locator('#hbView .hb-back-steps')).toHaveCount(0);
});
