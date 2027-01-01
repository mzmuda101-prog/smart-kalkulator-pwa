// Ściąga z działami i szukaniem (spec 2026-11-29-sciaga-dzialy-i-szukanie).
const { test, expect } = require('playwright/test');
const H = require('./calc-ui.helpers.js');

async function openCalcHelp(page) {
  await H.waitAppReady(page);
  await page.evaluate(() => { document.querySelector('#calcHelpOpen, #calcHelpOpenWide').click(); });
  await expect(page.locator('#helpChips .help-chip').first()).toBeVisible();
}
const visibleRows = (page) => page.locator('.help-section[data-help="calculator"] section:not([hidden]) p.help-command:not([hidden])');

test('start: karty działów; chip i „Wszystkie” pokazują tylko dział', async ({ page }) => {
  await openCalcHelp(page);
  const chips = page.locator('#helpChips .help-chip');
  await expect(chips).toHaveText(['Start', 'Podstawy', 'Procenty i pieniądze', 'Równania', 'Jednostki', 'Daty i czas', 'Liczby', 'Kolory', 'Online', 'Moje stałe']);
  await expect(page.locator('.help-card')).toHaveCount(9);
  await expect(visibleRows(page)).toHaveCount(0); // na starcie tylko karty
  await page.locator('#helpChips .help-chip', { hasText: 'Równania' }).click();
  await expect(page.locator('.help-start')).toBeHidden();
  const titles = await page.locator('.help-section[data-help="calculator"] section:not([hidden]) h4').allTextContents();
  // kolejność jak w command-definitions.js (grupa 'Równania'); nowy dział z kroków dopisz tutaj
  expect(titles).toEqual([
    'Równania i algebra — krok po kroku',
    'Liczby zespolone — krok po kroku',
    'Macierze i wyznaczniki — krok po kroku',
    'Szeregi i wzór Taylora — krok po kroku',
    'Równania różniczkowe — krok po kroku',
    'Chemia: reakcje krok po kroku',
  ]);
  await page.locator('#helpChips .help-chip', { hasText: 'Start' }).click();
  await page.locator('.help-card-all').filter({ hasText: 'Wszystkie' }).nth(1).click(); // Procenty i pieniądze
  await expect(page.locator('#helpChips .help-chip[aria-pressed="true"]')).toHaveText('Procenty i pieniądze');
});

test('szukanie: słowa w dowolnej kolejności, bez ogonków, z nazwy sekcji; pusto = podpowiedź', async ({ page }) => {
  await openCalcHelp(page);
  const search = page.locator('#helpSearch');
  await search.fill('vat netto');
  await expect(visibleRows(page).first()).toBeVisible();
  for (const t of await visibleRows(page).allTextContents()) expect(t.toLowerCase()).toMatch(/netto|vat/);
  await search.fill('wynagrodzenie'); // słowo kluczowe sekcji PIT i pensja
  await expect(visibleRows(page).filter({ hasText: 'pensja' }).first()).toBeVisible();
  await search.fill('pierwiastek');
  await expect(visibleRows(page).first()).toBeVisible();
  await search.fill('kwadratowy pierwiastek');
  await expect(visibleRows(page)).toHaveCount(1);
  await expect(page.locator('.help-highlight').first()).toBeVisible();
  await search.fill('zl podziel');
  await expect(visibleRows(page)).toHaveCount(1);
  await search.fill('qqqzzz');
  await expect(page.locator('#helpEmpty')).toBeVisible();
  await expect(page.locator('#helpEmpty')).toContainText('Nic nie ma');
  await search.fill('');
  await expect(page.locator('.help-start')).toBeVisible();
});

test('klik w przykład z karty wstawia go do kalkulatora', async ({ page }) => {
  await openCalcHelp(page);
  await page.locator('.help-card p.help-command', { hasText: /^pensja/ }).first().click();
  await expect(page.locator('#calcExpr')).toHaveValue(/^pensja \d/);
});

test('instrukcja Komendy i Notatnika: ikony info, brak słowa Ściąga i działające szukanie', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'pełne sprawdzenie szuflad instrukcji');
  await H.waitAppReady(page);
  await expect(page.locator('#calcHelpOpen use')).toHaveAttribute('href', '#i-info');
  await expect(page.locator('#calcHelpOpenWide')).toContainText('Instrukcja');

  // Komenda: przycisk Instrukcja + 5 działów + szukanie przeszukuje wszystkie działy (np. „kamera”, „trace”)
  await page.locator('.tab-btn[data-tab="komenda"]').click();
  const cmdHelpBtn = page.locator('#graphCommandHelpOpen');
  await expect(cmdHelpBtn).toContainText('Instrukcja');
  await cmdHelpBtn.click();
  await expect(page.locator('#commandHelpTitle')).toHaveText('Instrukcja — wykresy i komendy');
  const cmdChips = page.locator('#helpChips .help-chip');
  await expect(cmdChips).toHaveCount(5);

  const search = page.locator('#helpSearch');
  await search.fill('kamera');
  await expect(page.locator('#helpEmpty')).toBeHidden();
  await expect(page.locator('.help-section[data-help="graph"] section:not([hidden])').first()).toBeVisible();
  await search.fill('trace');
  await expect(page.locator('#helpEmpty')).toBeHidden();
  await page.locator('#commandHelpClose').click();

  // Notatnik: przycisk w panelu listy ma „Instrukcja”, a wyszukiwarka znajduje hasła z innych działów
  await page.locator('#notepadBtn').click();
  await expect(page.locator('#npListBtn')).toBeVisible();
  await page.locator('#npListBtn').click();
  await expect(page.locator('#npHelpOpen')).toContainText('Instrukcja');
  await page.locator('#npHelpOpen').click();
  await expect(page.locator('#commandHelpTitle')).toHaveText('Instrukcja — notatnik');
  await search.fill('zmienna');
  await expect(page.locator('#helpEmpty')).toBeHidden();
  await expect(page.locator('.help-section[data-help="notepad"] section:not([hidden])').first()).toBeVisible();
});
