// @ts-check
// ============================================================
//  AUDYT TESTERÓW AI — PACZKA 4 (QoL #26–#33):
//   #26: stały przycisk „=” na wszystkich 4 zakładkach klawiatury Wzory
//   #27: Moje Stałe — przycisk edycji istniejącej stałej
//   #28: paleta koloru — klikalne kopiowanie pojedynczego formatu (HEX, RGB, HSL, OKLCH, CMYK)
//   #29: Warsztat — tryb „Pokój (4 ściany + sufit)” w Pole powierzchni + przeniesienie do pokrycia
//   #30: Podręcznik — okruszki, ponowny klik zakładki resetuje do spisu, pamięć ostatniego hasła
//   #31: Notatnik — suma na liście notatek, rozróżnienie szablonów wyjazdowych, toast eksportu,
//        widoczny placeholder po fokusie, suma kwot na końcu zdania bez dwukropka
//   #32: Komenda — podpowiedź wielu funkcji (;;) + historia komend w jednym przewijanym pasku
//   #33: Tryb Zdanie — rozpisanie kwoty napiwku dla „15% napiwku od 180 zł”
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function boot(page) {
  await page.route(/api\.nbp\.pl|api\.frankfurter\./i, (route) => route.abort());
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_HANDBOOK);
}

test('#26 Wzory: stały przycisk „=” na zakładkach Podstawowa, Funkcje i Analiza; trig zostaje na swojej karcie (#93)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('.calc-keys-toggle:visible').first().click();

  // trig: od audytu #93 (decyzja CEO) funkcja (sin) NIE wraca na basic — karta zostaje, bo kursor ma zostać w nawiasie (sin(30° + 15°))
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="trig"]').click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn', { has: page.locator('.calc-btn-label', { hasText: /^sin$/ }) }).first().click();
  await expect(page.locator('#calcGrid .calc-kb-tab[data-kb-tab="trig"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#calcExpr')).toHaveValue(/^sin/);
  await page.locator('#calcExpr').fill('');

  for (const id of ['basic', 'fn', 'calc']) {
    await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="' + id + '"]').click();
    const eqBtn = page.locator('#calcGrid .calc-kb-keys .calc-btn--equals').last();
    await expect(eqBtn).toBeVisible();
    await expect(eqBtn.locator('.calc-btn-label')).toHaveText('=');
  }

  // Wpisanie całki oznaczonej na zakładce Analiza i zatwierdzenie „=” bez powrotu na zakładkę 1
  await page.locator('#calcExpr').fill('całka x^2 od 0 do 3');
  await expect(page.locator('#calcResult')).toHaveText('9');
  await page.locator('#calcGrid .calc-kb-keys .calc-btn--equals').last().click();
  await expect(page.locator('#calcExpr')).toHaveValue('9');
  await expect(page.locator('#historyCount')).toHaveText('1');
});

test('#27 Moje Stałe: edycja istniejącej stałej aktualizuje wartość i przelicza kalkulator', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);
  await page.locator('.tab-btn[data-tab="constants"]').click();

  await page.locator('#constName').fill('marza');
  await page.locator('#constValue').fill('1.2');
  await page.locator('#addConstBtn').click();
  await expect(page.locator('#constList .const-item')).toHaveCount(1);

  // Edytuj stałą w miejscu
  await page.locator('#constList .edit-const').first().click();
  await expect(page.locator('#constName')).toHaveValue('marza');
  await expect(page.locator('#constValue')).toHaveValue('1.2');
  await expect(page.locator('#cancelConstEditBtn')).toBeVisible();

  await page.locator('#constValue').fill('1.35');
  await page.locator('#addConstBtn').click();

  await expect(page.locator('#constList .const-item')).toHaveCount(1);
  await expect(page.locator('#constList .const-item .detail')).toContainText('1,35');
  await expect(page.locator('#cancelConstEditBtn')).toBeHidden();

  // Kalkulator korzysta z nowej wartości
  await page.locator('.tab-btn[data-tab="calculator"]').click();
  await page.locator('#calcExpr').fill('marza * 100');
  await expect(page.locator('#calcResult')).toHaveText('135');
});

test('#28 Paleta koloru: każdy format w rozpisaniu ma przycisk kopiowania', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);
  await page.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } },
      configurable: true,
    });
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_COLOR);

  await page.locator('#calcExpr').fill('#3b82f6');
  const copyBtns = page.locator('#calcExplain .calc-explain-copy');
  await expect(copyBtns.first()).toBeVisible();
  expect(await copyBtns.count()).toBeGreaterThanOrEqual(4);

  const rgbBtn = copyBtns.filter({ hasText: /rgb\(/i }).first();
  await expect(rgbBtn).toBeVisible();
  await rgbBtn.click();
  await expect(page.locator('#toast')).toContainText('Skopiowano');
  const copied = await page.evaluate(() => window.__copied);
  expect(copied.some((x) => /rgb\(59,\s*130,\s*246\)/i.test(x))).toBe(true);
});

test('audyt #75 Warsztat: pole liczbowe z wartością startową zaznacza całość — wpis zastępuje (3, nie 33)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#bottomNav [data-nav="tools"]').click();
  await page.locator('#toolsSheet .tools-sheet-item[data-tab="warsztat"]').click();
  const cols = page.locator('#wsGridCols');
  await cols.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; });
  await expect(cols).not.toHaveValue('');
  await cols.click();
  await page.keyboard.type('5');
  await expect(cols).toHaveValue('5');
});

test('#29 Warsztat: tryb Pokój (4 ściany + opcjonalnie sufit) i przeniesienie do pokrycia', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#bottomNav [data-nav="tools"]').click();
  await page.locator('#toolsSheet .tools-sheet-item[data-tab="warsztat"]').click();

  const areaDetails = page.locator('#panel-warsztat details').filter({ hasText: 'Pole powierzchni' }).first();
  await areaDetails.locator('summary').click();

  const roomBtn = page.locator('#wsShapeToggle .unit-btn[data-shape="room"]');
  await expect(roomBtn).toBeVisible();
  await roomBtn.click();

  await page.locator('#wsRoomL').fill('5');
  await page.locator('#wsRoomW').fill('4');
  await page.locator('#wsRoomH').fill('2.6');
  // 2 * (5 + 4) * 2.6 = 46.8 m²
  await expect(page.locator('#wsAreaResult')).toContainText('46,8 m²');

  // Dolicz sufit (+ 5 * 4 = 20 m² → 66.8 m²)
  await page.locator('#wsRoomCeiling').check();
  await expect(page.locator('#wsAreaResult')).toContainText('66,8 m²');
  await expect(page.locator('#wsAreaResult')).toContainText('sufit');

  // Przenieś do pokrycia
  await page.locator('#wsAreaToCoverageBtn').click();
  await expect(page.locator('#wsCovArea')).toHaveValue('66.8');
});

test('#30 Podręcznik: okruszki, reset po ponownym kliknięciu zakładki i pamięć hasła po odświeżeniu', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);
  const hbTab = page.locator('.tab-btn[data-tab="podrecznik"]');
  await hbTab.click();

  const view = page.locator('#hbView');
  await view.getByRole('button', { name: /Pochodne/ }).click();
  await expect(view.locator('.hb-crumbs')).toContainText('Wszystkie działy');
  await expect(view.locator('.hb-crumbs')).toContainText('Pochodne');

  await view.locator('.hb-list .hb-row').first().click();
  await expect(view.locator('h2')).not.toHaveText('Pochodne');
  const entryTitle = (await view.locator('h2').textContent() || '').trim();
  expect(entryTitle.length).toBeGreaterThan(2);

  // Odświeżenie strony na zakładce Podręcznik wraca od razu do ostatnio czytanego hasła
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_HANDBOOK);
  await expect(page.locator('#hbView h2')).toHaveText(entryTitle);

  // Powrót na Kalkulator + odświeżenie + ponowne wejście do Podręcznika także pamięta hasło
  await page.locator('.tab-btn[data-tab="calculator"]').click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_HANDBOOK);
  await page.locator('.tab-btn[data-tab="podrecznik"]').click();
  await expect(page.locator('#hbView h2')).toHaveText(entryTitle);

  // Kliknięcie okruszka działu wraca do działu
  await page.locator('#hbView .hb-crumbs button', { hasText: 'Pochodne' }).click();
  await expect(page.locator('#hbView h2')).toHaveText('Pochodne');

  // Ponowne kliknięcie aktywnej zakładki „Podręcznik” wraca do spisu działów
  await page.locator('.tab-btn[data-tab="podrecznik"]').click();
  await expect(page.locator('#hbView h2')).toHaveText('Podręcznik');
  await expect(page.locator('#hbView .hb-crumbs')).toHaveCount(0);
});

test('#31 Notatnik: suma na liście, szablony bez duplikatu, toast eksportu i zdanie bez dwukropka', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await boot(page);
  await page.locator('#notepadBtn').click();

  // Widoczny placeholder w pustej skupionej notatce
  const npArea = page.locator('#npEditor textarea.np-text');
  await expect(npArea).toBeVisible();
  const phColor = await npArea.evaluate((el) => getComputedStyle(el, '::placeholder').webkitTextFillColor || getComputedStyle(el, '::placeholder').color);
  expect(phColor).not.toBe('rgba(0, 0, 0, 0)');

  // Suma kwot na końcu zdania bez dwukropka
  await npArea.fill('Zakupy na kolację i śniadanie w markecie 145 zł + 32 zł\nPaliwo: 200 zł\n');
  await expect(page.locator('#npEditor .np-gutter')).toContainText('177');
  await expect(page.locator('#npTotalVal')).toContainText('377');

  // Lista notatek: podgląd Łącznie + brak dwóch szablonów „Wyjazd”
  await page.locator('#npListBtn').click();
  await expect(page.locator('#npListUl .np-note-total').first()).toContainText('377');
  const tplTexts = await page.locator('#npTemplateList .np-template-btn').allTextContents();
  expect(tplTexts.filter((t) => /wyjazd/i.test(t)).length).toBe(1);
  await page.locator('#npListBtn').click();

  // Toast po eksporcie .txt
  await page.locator('#npExportBtn').click();
  await page.locator('#npExportMenu [data-export="txt"]').click();
  await expect(page.locator('#toast')).toHaveClass(/\bshow\b/);
  await expect(page.locator('#toast')).toContainText(/Zapisano.*\.txt/i);
});

test('#32 Komenda: podpowiedź wielu funkcji (;;) i historia komend w jednym poziomo przewijanym pasku', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);
  await page.locator('.tab-btn[data-tab="komenda"]').click();

  // Otwórz kartę Komenda (na < 1024 px może być zwinięta)
  const cmdInput = page.locator('#graphCommand');
  if (!(await cmdInput.isVisible())) {
    await page.locator('#komendaInputCard > summary').click();
  }
  await expect(cmdInput).toBeVisible();

  // Chip z dwoma wykresami (separator ;;) dostępny i rysuje dwie funkcje
  const multiChip = page.locator('.graph-examples .example-chip', { hasText: /;;|2 wykresy/i }).first();
  await expect(multiChip).toBeVisible();
  await multiChip.click();
  await expect(cmdInput).toHaveValue(/;;/);

  // Historia komend: 4 różne komendy mieszczą się w jednym rzędzie (flex-wrap: nowrap, overflow-x: auto)
  for (const c of ['f(x)=sin(x)', 'f(x)=cos(x)', 'f(x)=x^2-4', 'x=120/4 ,, @edges']) {
    await cmdInput.fill(c);
    await page.locator('#graphDrawBtn').click();
  }
  const recent = page.locator('#graphRecentCommands');
  await expect(recent).toBeVisible();
  const layout = await recent.evaluate((el) => {
    const cs = getComputedStyle(el);
    const btns = Array.from(el.querySelectorAll('.recent-command-btn')).map((b) => {
      const r = b.getBoundingClientRect();
      return { top: Math.round(r.top), h: Math.round(r.height) };
    });
    return { flexWrap: cs.flexWrap, overflowX: cs.overflowX, btns };
  });
  expect(layout.flexWrap).toBe('nowrap');
  expect(['auto', 'scroll']).toContain(layout.overflowX);
  expect(layout.btns.length).toBeGreaterThanOrEqual(3);
  const tops = new Set(layout.btns.map((b) => b.top));
  expect(tops.size).toBe(1);
  expect(layout.btns[0].h).toBeGreaterThanOrEqual(34);
});

test('#33 Tryb Zdanie: rozpisanie kwoty napiwku pod wynikiem dla „15% napiwku od 180 zł”', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);

  await page.locator('.calc-layout-toggle:visible').first().click();
  await page.locator('#calcExpr').fill('15% napiwku od 180 zł');
  await expect(page.locator('#calcResult')).toContainText('207');
  await expect(page.locator('#calcExplain')).toBeVisible();
  await expect(page.locator('#calcExplain')).toContainText('180,00 zł');
  await expect(page.locator('#calcExplain')).toContainText('27,00 zł');
  await expect(page.locator('#calcExplain')).toContainText('207,00 zł');
});
