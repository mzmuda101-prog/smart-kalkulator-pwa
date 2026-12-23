// ============================================================
//  QoL — motyw systemowy (K4) i „Cofnij” w dymku po usunięciu (K6/K7).
// ============================================================
const { test, expect } = require('playwright/test');
const NP = require('./notepad-caret.helpers.js');

// Na desktopie historia jest zadokowana obok kalkulatora — przycisk bywa ukryty.
async function openHistory(page) {
  const btn = page.locator('#openHistory');
  if (await btn.isVisible().catch(() => false)) await btn.click();
}

test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'kontrakt logiki — jeden przebieg wystarcza');
});

test('motyw: Systemowy usuwa ręczny wybór i znów śledzi system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await NP.waitAppReady(page);
  await page.locator('#themeToggleBtn').click(); // ciemny → ręcznie jasny
  expect(await page.evaluate(() => localStorage.getItem('matm0_theme'))).toBe('light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingTheme [data-val="light"]')).toHaveClass(/active/);
  await page.locator('#settingTheme [data-val="auto"]').click();
  expect(await page.evaluate(() => localStorage.getItem('matm0_theme'))).toBeNull();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#settingTheme [data-val="auto"]')).toHaveClass(/active/);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('historia: Wyczyść → Cofnij przywraca wpisy, pusta lista = przycisk nieaktywny', async ({ page }) => {
  await NP.waitAppReady(page);
  for (const expr of ['1 + 1', '2 + 2']) {
    await page.locator('#calcExpr').fill(expr);
    await page.locator('#calcExpr').press('Enter');
  }
  await openHistory(page);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_calc_history')).length);
  expect(before).toBeGreaterThanOrEqual(2);

  await page.locator('#clearHistory').click();
  await expect(page.locator('#clearHistory')).toBeDisabled();
  await page.locator('#toast.show .toast-action').click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_calc_history')).length);
  expect(after).toBe(before);
  await expect(page.locator('#clearHistory')).toBeEnabled();
});

test('historia: usunięty wpis wraca na swoje miejsce po Cofnij', async ({ page }) => {
  await NP.waitAppReady(page);
  for (const expr of ['3 + 3', '4 + 4', '5 + 5']) {
    await page.locator('#calcExpr').fill(expr);
    await page.locator('#calcExpr').press('Enter');
  }
  await openHistory(page);
  const exprs = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('matm0_calc_history')).map((it) => it.text));
  const original = await exprs();
  // Potwierdzenie usunięcia siedzi pod warstwą swipe — wywołujemy je bezpośrednio.
  await page.evaluate(() => document.querySelectorAll('.history-item .history-confirm-btn.yes')[1].click());
  expect((await exprs()).length).toBe(original.length - 1);
  await page.locator('#toast.show .toast-action').click();
  expect(await exprs()).toEqual(original);
});

test('notatnik: usunięcie jedynej notatki → Cofnij przywraca ją bez pustej zastępczej', async ({ page }) => {
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Notatka do przywrócenia: 2 + 2');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.locator('#npListBtn').click();
  await page.evaluate(() => document.querySelector('.np-note-item .history-confirm-btn.yes').click());
  await page.locator('#toast.show .toast-action').click();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_notepads')));
  expect(saved.notes.length).toBe(1);
  const current = saved.notes.find((n) => n.id === saved.currentId);
  expect(current && current.text).toBe('Notatka do przywrócenia: 2 + 2');
});

// ── K8 — AC/Esc nie kasują bezpowrotnie wpisanego działania ──
const LONG_EXPR = '1250 zł + 23% vat - 120 zł';

test('pole: Esc czyści, a ⌘/Ctrl+Z przywraca tekst', async ({ page }) => {
  await NP.waitAppReady(page);
  const field = page.locator('#calcExpr');
  await field.click();
  await page.keyboard.type(LONG_EXPR);
  await page.keyboard.press('Escape');
  await expect(field).toHaveValue('');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue(LONG_EXPR);
});

test('pad i Wzory: ⌘/Ctrl+Z cofa wpisy z przycisków i „=”, a Shift+⌘/Ctrl+Z ponawia', async ({ page }) => {
  await NP.waitAppReady(page);
  const field = page.locator('#calcExpr');

  // 1. Klawiatura 4x5 (bez fokusu na polu) + '=' → Cofnij / Ponów
  await page.locator('#calcGrid [data-action="2"]').click();
  await page.locator('#calcGrid [data-action="+"]').click();
  await page.locator('#calcGrid [data-action="3"]').click();
  await expect(field).toHaveValue('2+3');
  await page.locator('#calcGrid [data-action="="]').click();
  await expect(field).toHaveValue('5');

  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue('2+3');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue('2+');
  await page.keyboard.press('Shift+ControlOrMeta+z');
  await expect(field).toHaveValue('2+3');
  await page.keyboard.press('Shift+ControlOrMeta+z');
  await expect(field).toHaveValue('5');

  // 2. Klawiatura Wzory: ułamek + cyfra → ⌘/Ctrl+Z cofa krok po kroku
  await page.locator('.calc-keys-toggle').first().click();
  await page.locator('#calcGrid [data-kb-util="ac"]').click();
  await expect(field).toHaveValue('');
  await page.locator('#calcGrid .calc-btn', { hasText: '□/□' }).first().click();
  await expect(field).toHaveValue('(□)/(□)');
  await page.locator('#calcGrid .calc-btn', { hasText: /^7$/ }).first().click();
  await expect(field).toHaveValue('(7)/(□)');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue('(□)/(□)');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue('');
});

test('pad: AC przy dłuższym działaniu → Cofnij w dymku, krótkie czyści po cichu', async ({ page }) => {
  await NP.waitAppReady(page);
  const field = page.locator('#calcExpr');
  const setUnfocused = (v) => page.evaluate((val) => {
    const el = document.getElementById('calcExpr');
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.blur();
  }, v);
  const ac = page.locator('#calcGrid [data-action="AC"]');

  await setUnfocused(LONG_EXPR);
  await ac.click();
  await expect(field).toHaveValue('');
  await page.locator('#toast.show .toast-action').click();
  await expect(field).toHaveValue(LONG_EXPR);

  await setUnfocused('2 + 2');
  await page.evaluate(() => document.getElementById('toast').classList.remove('show'));
  await ac.click();
  await expect(field).toHaveValue('');
  await expect(page.locator('#toast.show')).toHaveCount(0);
});

// ── K9 — ↑/↓ przeglądają historię jak w terminalu ──
test('pole: ↑/↓ przywołują poprzednie działania i wracają do szkicu', async ({ page }) => {
  await NP.waitAppReady(page);
  const field = page.locator('#calcExpr');
  for (const expr of ['7 + 1', '9 + 1']) {
    await field.fill(expr);
    await field.press('Enter');
  }
  await field.press('Escape');
  await page.keyboard.type('12');
  await field.press('ArrowUp');
  await expect(field).toHaveValue('9 + 1');
  await field.press('ArrowUp');
  await expect(field).toHaveValue('7 + 1');
  await field.press('ArrowDown');
  await expect(field).toHaveValue('9 + 1');
  await field.press('ArrowDown');
  await expect(field).toHaveValue('12');
});

// ── K10 — ⚙️ „Jednostki w wyniku”: jak wpisano / skróty / pełne nazwy ──
test('jednostki w wyniku: przełączenie w ⚙️ zmienia wynik w kalkulatorze i notatniku', async ({ page }) => {
  await NP.waitAppReady(page);
  const field = page.locator('#calcExpr');
  const result = page.locator('#calcResult');
  await field.fill('2 kg na lb');
  await expect(result).toContainText('lb');           // domyślnie: jak wpisano

  const pick = async (mode) => {
    await page.locator('#settingsBtn').click();
    await page.locator('#settingUnitNames').selectOption(mode);
    await page.locator('#settingsClose').click(); // nie Esc — w polu Esc = AC
  };
  await pick('long');
  await expect(result).toContainText('funta');         // 4,41 → dopełniacz lp.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_settings')).unitNames)).toBe('long');

  await pick('short');
  await field.fill('10 kg na funty');
  await expect(result).toContainText('lb');

  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Bagaż: 10 kg na funty');
  await expect(page.locator('.np-res').first()).toContainText('lb');
});

// ── K13 — kopiowanie bieżącej notatki z wynikami ──
test('notatnik: ⋯ → Kopiuj tę notatkę z wynikami daje tekst z wynikami tylko tej notatki', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Bilety: 2 * 45 zł');
  await page.locator('#npExportBtn').click();
  await page.locator('[data-export="copy-current"]').click();
  await expect(page.locator('#toast.show')).toContainText('Skopiowano');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain('Bilety: 2 * 45 zł');
  expect(clip).toMatch(/90/);
  expect(clip).not.toContain('---'); // bez nagłówków innych notatek
});

// ── K27 — uszkodzony klucz nie kasuje reszty ──
test('start: uszkodzona historia nie blokuje notatek i ustawień, kopia trafia do _corrupt', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('matm0_calc_history', '{to nie json');
    localStorage.setItem('matm0_notepads', JSON.stringify({ notes: [{ id: 'k27', text: 'Zostaję 7 zł', updatedAt: 1 }], currentId: 'k27' }));
    localStorage.setItem('matm0_settings', JSON.stringify({ unitNames: 'long' }));
  });
  await NP.waitAppReady(page);
  const st = await page.evaluate(() => ({
    notes: JSON.parse(localStorage.getItem('matm0_notepads')).notes.map((n) => n.text),
    unitNames: window.__matm0 && window.__matm0.state ? window.__matm0.state.settings.unitNames : null,
    corrupt: Object.keys(localStorage).filter((k) => k.indexOf('matm0_calc_history_corrupt_') === 0)
      .map((k) => localStorage.getItem(k)),
  }));
  expect(st.notes).toEqual(['Zostaję 7 zł']);
  expect(st.corrupt).toEqual(['{to nie json']);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingUnitNames')).toHaveValue('long');
});

// ── K14 — kopia zapasowa: zapis i wczytanie ──
test('kopia zapasowa: zapisany plik wczytany po wyczyszczeniu przywraca notatki', async ({ page }, testInfo) => {
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Kopia: 3 * 4');
  await page.locator('#notepadClose').click();
  await page.locator('#settingsBtn').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#settingsBackupSave').click(),
  ]);
  const file = testInfo.outputPath('kopia.json');
  await download.saveAs(file);

  await page.evaluate(() => localStorage.setItem('matm0_notepads', JSON.stringify({ notes: [{ id: 'x', text: 'inne', updatedAt: 1 }], currentId: 'x' })));
  await page.locator('#settingsBackupFile').setInputFiles(file);
  await expect(page.locator('#settingsBackupConfirm')).toBeVisible();
  await expect(page.locator('#settingsBackupConfirmText')).toContainText('notatki: 1');
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#settingsBackupConfirmYes').click(),
  ]);
  await NP.waitAppReady(page);
  const texts = await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_notepads')).notes.map((n) => n.text));
  expect(texts).toEqual(['Kopia: 3 * 4']);
});

test('kopia zapasowa: obcy plik daje czytelny błąd, nic nie zmienia', async ({ page }, testInfo) => {
  await NP.waitAppReady(page);
  await page.locator('#settingsBtn').click();
  const file = testInfo.outputPath('obcy.json');
  require('fs').writeFileSync(file, JSON.stringify({ hello: 1 }));
  await page.locator('#settingsBackupFile').setInputFiles(file);
  await expect(page.locator('#toast.show')).toContainText('To nie jest kopia');
  await expect(page.locator('#settingsBackupConfirm')).toBeHidden();
});

// ── K15 — po ubiciu apki wraca wyrażenie i ostatni widok ──
test('sesja: po przeładowaniu wraca wpisane wyrażenie i otwarty notatnik', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('12 * 7');
  await NP.openNotepad(page);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await NP.waitAppReady(page);
  await expect(page.locator('#calcExpr')).toHaveValue('12 * 7');
  await expect(page.locator('body')).toHaveClass(/notepad-open/);
});

// ── K20 — wyszukiwanie bez polskich znaków ──
test('szukanie: „zl” w historii i „zywnosc” na liście notatek trafiają mimo ogonków', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('100 zł + 50 zł');
  await page.locator('#calcExpr').press('Enter');
  await openHistory(page);
  await page.locator('#historySearch').fill('zl');
  await expect(page.locator('#historyList .history-item')).toHaveCount(1);

  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Żywność na wyjazd: 3 * 40 zł');
  await page.locator('#npListBtn').click();
  await page.locator('#npListSearch').fill('zywnosc');
  await expect(page.locator('.np-note-item')).toHaveCount(1);
});

// ── K18 — długa liczba zostaje cała, a wynik ponad 15 cyfr ma „≈” (dawniej pole ucinało ją do 15 cyfr) ──
test('pole: długa liczba zostaje cała, kwota liczona w przybliżeniu ma „≈”', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('1234567890123456789 zł');
  await expect(page.locator('#calcExpr')).toHaveValue('1234567890123456789 zł');
  await expect(page.locator('#calcApprox')).toBeVisible();
});

// ── K12 — menu pozycji i klawiatura na listach ──
test('historia: prawy klik → Usuń usuwa wpis (z Cofnij)', async ({ page }) => {
  await NP.waitAppReady(page);
  for (const expr of ['6 + 6', '8 + 8']) {
    await page.locator('#calcExpr').fill(expr);
    await page.locator('#calcExpr').press('Enter');
  }
  await openHistory(page);
  await page.locator('.history-item .history-item-content').first().click({ button: 'right' });
  const menu = page.locator('.item-ctx-menu:not([hidden])');
  await expect(menu).toContainText('Przypnij');
  await menu.getByRole('menuitem', { name: 'Usuń' }).click();
  await expect(page.locator('#historyList .history-item')).toHaveCount(1);
  await expect(page.locator('#toast.show .toast-action')).toHaveText('Cofnij');
});

test('lista notatek: klawiatura otwiera (Enter), duplikuje (menu) i usuwa (Delete)', async ({ page }) => {
  await NP.waitAppReady(page);
  await NP.openNotepad(page);
  await NP.setNotepadText(page, 'Remont: 12 m2 * 80 zł');
  await page.locator('#npListBtn').click();
  const row = page.locator('.np-note-item .np-note-content').first();
  await row.focus();
  await page.keyboard.press('Shift+F10');
  await page.locator('.item-ctx-menu:not([hidden])').getByRole('menuitem', { name: 'Duplikuj' }).click();
  await expect(page.locator('.np-note-item')).toHaveCount(2);
  await expect(page.locator('.np-note-item').filter({ hasText: '(kopia)' })).toHaveCount(1);

  const copyRow = page.locator('.np-note-item').filter({ hasText: '(kopia)' }).locator('.np-note-content');
  await copyRow.focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('.np-note-item')).toHaveCount(1);

  await page.locator('.np-note-item .np-note-content').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#npListPanel')).not.toHaveClass(/open/);
});

// ── K19 — historia: bez powtórek, z nagłówkami dni ──
test('historia: to samo działanie drugi raz wraca na górę zamiast się dublować', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded19')) return;
    sessionStorage.setItem('seeded19', '1');
    localStorage.setItem('matm0_calc_history', JSON.stringify([{ text: 'stary wpis = 1', pinned: false }]));
  });
  await NP.waitAppReady(page);
  for (const expr of ['2 + 3', '4 + 4', '2 + 3']) {
    await page.locator('#calcExpr').fill(expr);
    await page.locator('#calcExpr').press('Enter');
  }
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_calc_history')));
  expect(hist.map((h) => h.text.split(' = ')[0])).toEqual(['2 + 3', '4 + 4', 'stary wpis']);
  expect(typeof hist[0].ts).toBe('number');
  await openHistory(page);
  await expect(page.locator('#historyList .history-day')).toHaveText(['Dziś', 'Wcześniej']);
});

// ── K21 — dymki: ikona wg typu zamiast emoji, kopiowanie mówi co ──
test('dymek: sukces ma ikonę SVG, tekst bez emoji, kopiowanie podaje wartość', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('20 + 22');
  await page.locator('#calcExpr').press('ControlOrMeta+Enter');
  const toast = page.locator('#toast.show');
  await expect(toast).toContainText('Skopiowano: 42');
  await expect(toast.locator('svg.toast-icon')).toHaveCount(1);
  await expect(page.locator('#toast')).toHaveAttribute('aria-live', 'polite');
  await page.evaluate(() => window.__matm0 && document.dispatchEvent(new Event('noop')));
});

// ── K23 — ustawienia: fold jako checkbox, odśwież kursy ──
test('ustawienia: „Same wyniki” to checkbox zsynchronizowany z menu notatnika', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#settingsBtn').click();
  const fold = page.locator('#settingNotepadFold');
  await expect(fold).not.toBeChecked();
  await fold.check();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('matm0_settings')).notepadFold)).toBe(true);
  await expect(page.locator('#npFoldBtn')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#settingsFxRefresh')).toBeVisible();
});

// ── K24 — fokus w oknach z klawiatury ──
test('⚙️ z klawiatury: fokus w oknie, Tab krąży w środku, Esc wraca na przycisk', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#settingsBtn').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#settingsClose')).toBeFocused();
  for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.getElementById('settingsModal').contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#settingsBtn')).toBeFocused();
});

// ── K26 — wynik: prawy klik = menu formatów, „Kopiuj” znika przy „—” ──
test('wynik: prawy klik otwiera menu formatów; przy braku wyniku nie ma „Kopiuj”', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('2 kg na g');
  await page.locator('#calcResult').click({ button: 'right' });
  await expect(page.locator('.calc-copy-menu:not(.item-ctx-menu):not([hidden])')).toContainText('Z jednostką');
  await page.keyboard.press('Escape');
  await page.locator('#calcExpr').fill('qwerty zyx');
  await expect(page.locator('#calcCopyBtn')).toHaveClass(/is-unavailable/);
});

// Klawiatura kalkulatora nie może działać „pod” oknem ani przy skrótach z modyfikatorem.
test('klawiatura: Esc w ⚙️ nie czyści działania, ⌘/Ctrl+C nie robi AC', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('7 * 6');
  await page.locator('#calcExpr').blur();
  await page.keyboard.press('ControlOrMeta+c');
  await expect(page.locator('#calcExpr')).toHaveValue('7 * 6');
  await page.locator('#settingsBtn').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/settings-open/);
  await expect(page.locator('#calcExpr')).toHaveValue('7 * 6');
});

test('klawiatura: otwarty <dialog> Skanera blokuje skróty kalkulatora (Backspace, c, cyfry, Escape)', async ({ page }) => {
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('7 * 6');
  await page.locator('#calcExpr').blur();
  await expect(page.locator('#calcExpr')).toHaveValue('7 * 6');

  // Otwórz Skaner (bez kamery w headless przechodzi w tryb wyboru zdjęcia)
  await page.locator('.calc-scan-btn--bar').click();
  const dlg = page.locator('dialog.scanner-dialog');
  await expect(dlg).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('dialog[open]')).toHaveCount(1);

  // Skróty kalkulatora nie mogą przeciekać pod otwarty dialog
  for (const key of ['Backspace', 'c', '9', '2', '+']) {
    await page.keyboard.press(key);
  }
  await expect(dlg).toBeVisible();
  await expect(page.locator('#calcExpr')).toHaveValue('7 * 6');

  // Escape zamyka natywnie <dialog> Skanera i nie kasuje #calcExpr pod spodem
  await page.keyboard.press('Escape');
  await expect(dlg).not.toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('#calcExpr')).toHaveValue('7 * 6');
});

test('toast: zmiana komunikatu na widocznym dymku płynnie zmienia szerokość i sprząta inline width', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await NP.waitAppReady(page);
  await page.locator('#calcExpr').fill('2+2');
  await page.locator('#calcCopyBtn').click();
  const toast = page.locator('#toast.show');
  await expect(toast).toContainText('Skopiowano: 4');
  // druga zmiana, gdy dymek już wisi — znacznie dłuższy wynik
  await page.locator('#calcExpr').fill('123456 * 1000');
  await page.locator('#calcCopyBtn').click();
  await expect(toast).toContainText('123 456 000');
  await expect.poll(() => toast.evaluate((e) => ({ w: e.style.width, morph: e.classList.contains('is-morphing') }))).toEqual({ w: '', morph: false });
});

// ── audyt 2026-12-05 — wczytanie kopii wszystko albo nic ──
test('kopia zapasowa: brak miejsca przy wczytaniu — błąd, stare dane zostają', async ({ page }, testInfo) => {
  await NP.waitAppReady(page);
  await page.locator('#settingsBtn').click();
  const file = testInfo.outputPath('kopia-duza.json');
  require('fs').writeFileSync(file, JSON.stringify({ app: 'smart-kalkulator', createdAt: Date.now(), data: {
    matm0_notepads: JSON.stringify({ notes: [{ id: 'n', text: 'z kopii', updatedAt: 1 }], currentId: 'n' }),
    matm0_calc_history: JSON.stringify([{ expr: 'z kopii', result: '1' }]),
  } }));
  await page.evaluate(() => {
    localStorage.setItem('matm0_notepads', JSON.stringify({ notes: [{ id: 'x', text: 'stare', updatedAt: 1 }], currentId: 'x' }));
    localStorage.setItem('matm0_calc_history', '[]');
  });
  await page.locator('#settingsBackupFile').setInputFiles(file);
  await expect(page.locator('#settingsBackupConfirm')).toBeVisible();
  await page.evaluate(() => { // pełna pamięć: zapis notatek z kopii się nie mieści
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'matm0_notepads' && String(v).includes('z kopii')) throw new DOMException('full', 'QuotaExceededError'); return orig.call(this, k, v); };
  });
  await page.locator('#settingsBackupConfirmYes').click();
  await expect(page.locator('#toast.show')).toContainText('kopia nie została wczytana');
  const st = await page.evaluate(() => ({ notes: JSON.parse(localStorage.getItem('matm0_notepads')).notes.map((n) => n.text), hist: localStorage.getItem('matm0_calc_history') }));
  expect(st).toEqual({ notes: ['stare'], hist: '[]' });
});

test('start: najwyżej 3 kopie uszkodzonego klucza (starsze sprzątnięte)', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (let i = 1; i <= 4; i++) localStorage.setItem('matm0_calc_history_corrupt_' + i, 'stara ' + i);
    localStorage.setItem('matm0_calc_history', '{zepsute');
  });
  await NP.waitAppReady(page);
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('matm0_calc_history_corrupt_') === 0)
    .map((k) => localStorage.getItem(k)).sort());
  expect(left).toEqual(['stara 3', 'stara 4', '{zepsute'].sort());
});
