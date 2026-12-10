// @ts-check
// ============================================================
//  AUDYT TESTERÓW AI — TURA 2, PACZKA C QoL (#55–#60):
//   #55: Kuchnia PL-EN (cup, tbsp, tsp, fl oz, szklanka, łyżka, łyżeczka)
//   #56: Fizyka i elektryka (Pa, bar, psi, N, V, A, Ω) + komunikat o nieznanej jednostce
//   #57: Polski podział rachunku z napiwkiem w jednym zdaniu
//   #58: Notatnik QoL (eksport bieżącej .txt/.md, łącznie w {}, Duplikuj w ⋯, toast na + przy pustej)
//   #59: Ustawienia — Motyw na górze okna
//   #60: Warsztat (farba→litr, beton→worki) i Podręcznik (filtr poziomu, Poprzednie/Następne)
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });

async function boot(page) {
  await page.route(/api\.nbp\.pl|api\.frankfurter\./i, (route) => route.abort());
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_HANDBOOK);
}

test('#55 #56 #57: kuchnia PL-EN, fizyka/elektryka + nieznana jednostka, rachunek z napiwkiem na osoby', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);

  // #55 kuchnia PL-EN
  await page.locator('#calcExpr').fill('2 cups to ml');
  await expect(page.locator('#calcResult')).toContainText('473,176');
  await expect(page.locator('#calcResult')).toContainText('ml');

  await page.locator('#calcExpr').fill('2 szklanki na ml');
  await expect(page.locator('#calcResult')).toContainText('500');
  await expect(page.locator('#calcResult')).toContainText('ml');

  // #56 fizyka i elektryka
  await page.locator('#calcExpr').fill('12 V * 2.5 A');
  await expect(page.locator('#calcResult')).toContainText('30');
  await expect(page.locator('#calcResult')).toContainText('W');

  await page.locator('#calcExpr').fill('500 N / 2 m^2');
  await expect(page.locator('#calcResult')).toContainText('250');
  await expect(page.locator('#calcResult')).toContainText('Pa');

  await page.locator('#calcExpr').fill('2 bar na psi');
  await expect(page.locator('#calcResult')).toContainText('29,007');
  await expect(page.locator('#calcResult')).toContainText('psi');

  // #56 komunikat o nieznanej jednostce
  await page.locator('#calcExpr').fill('100 furlong na m');
  await expect(page.locator('#calcLiveHint')).toContainText('furlong', { timeout: 3000 });

  // #57 polski podział rachunku z napiwkiem w jednym zdaniu
  await page.locator('#calcExpr').fill('180 zł + 15% napiwku na 4 osoby');
  await expect(page.locator('#calcResult')).toContainText('51,75');
  await expect(page.locator('#calcResult')).toContainText('zł');

  await page.locator('#calcExpr').fill('15% napiwku od 180 zł na 4');
  await expect(page.locator('#calcResult')).toContainText('51,75');
});

test('#58: Notatnik QoL — toast na pustym +, Duplikuj, eksport bieżącej notatki i żeton łącznie w {}', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#bottomNav [data-nav="notes"]').click();

  // Toast przy kliknięciu + na już pustej notatce
  await page.locator('#npNewBtn').click();
  await expect(page.locator('#toast')).toContainText(/pusta/i);

  // Wpisz notatkę z sekcjami
  const ta = page.locator('#npEditor textarea.np-text');
  await ta.fill('# Nocleg\nHotel: 2 * 180 zł\nrazem\n# Jedzenie\nObiad: 90 zł');

  // Panel {} zawiera żeton łącznie i adnotację sekcji przy razem
  await expect(page.locator('#npVarsBtn')).toBeVisible();
  await page.locator('#npVarsBtn').click();
  await expect(page.locator('#npVarsPanel')).toBeVisible();
  await expect(page.locator('#npVarsPanel')).toContainText('łącznie');
  await expect(page.locator('#npVarsPanel')).toContainText(/sekcj/i);
  await page.locator('#npVarsPanel .np-var-chip[data-var="łącznie"]').click();
  await expect(ta).toHaveValue(/łącznie/);

  // Menu ⋯ zawiera Duplikuj notatkę oraz eksport bieżącej .txt / .md
  await page.locator('#npExportBtn').click();
  await expect(page.locator('#npExportMenu [data-np-action="duplicate"]')).toBeVisible();
  await expect(page.locator('#npExportMenu [data-export="current-txt"]')).toBeVisible();
  await expect(page.locator('#npExportMenu [data-export="current-md"]')).toBeVisible();

  // Duplikuj notatkę tworzy kopię
  await page.locator('#npExportMenu [data-np-action="duplicate"]').click();
  await expect(page.locator('#toast')).toContainText(/Zduplikowano/i);
});

test('#59: Ustawienia — sekcja Motyw jest na górze okna Ustawień', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);
  await page.locator('#settingsBtn').click();
  await expect(page.locator('#settingsModal')).toBeVisible();

  const firstFieldHasTheme = await page.locator('#settingsModal .settings-body > .settings-field').first().evaluate(
    (el) => !!el.querySelector('#settingTheme')
  );
  expect(firstFieldHasTheme).toBe(true);
});

test('#60: Warsztat (farba→litr, beton→worki) i Podręcznik (filtr poziomu, Poprzednie/Następne)', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await boot(page);

  // Warsztat: farba → domyślna jednostka litr
  await page.locator('.tab-btn[data-tab="warsztat"]').click();
  await page.locator('#wsSearch').fill('farba');
  await expect(page.locator('#wsCovUnit')).toHaveValue('litr');
  await page.locator('#wsSearch').fill('');

  // Warsztat: Objętość betonu na worki
  const volDetails = page.locator('#panel-warsztat details').filter({ hasText: 'Objętość' }).first();
  await volDetails.locator('summary').click();
  await page.locator('#wsVolL').fill('2');
  await page.locator('#wsVolW').fill('1');
  await page.locator('#wsVolD').fill('0.1');
  await page.locator('#wsVolPerBag').fill('13');
  await page.locator('#wsVolBagPrice').fill('25');
  // 0.2 m³ = 200 litrów → ceil(200 / 13) = 16 worków × 25 zł = 400,00 zł
  await expect(page.locator('#wsVolResult')).toContainText('Worki: 16');
  await expect(page.locator('#wsVolResult')).toContainText('400,00 zł');

  // Podręcznik: filtr poziomu + Poprzednie / Następne w dziale
  await page.locator('.tab-btn[data-tab="podrecznik"]').click();
  await expect(page.locator('#hbView .hb-level-bar')).toBeVisible();
  await page.locator('#hbView .hb-level-chip[data-level="st"]').click();
  await expect(page.locator('#hbView .hb-level-chip[data-level="st"]')).toHaveAttribute('aria-pressed', 'true');
  const chCountStudia = await page.locator('#hbView .hb-list .hb-row').count();
  await page.locator('#hbView .hb-level-chip[data-level="all"]').click();
  const chCountAll = await page.locator('#hbView .hb-list .hb-row').count();
  expect(chCountStudia).toBeGreaterThan(0);
  expect(chCountStudia).toBeLessThanOrEqual(chCountAll);

  // Wejdź w dział i pierwsze hasło → przycisk Następne zmienia hasło, pojawia się Poprzednie
  await page.locator('#hbView .hb-list .hb-row').first().click();
  await page.locator('#hbView .hb-list .hb-row').first().click();
  const nextBtn = page.locator('#hbView .hb-nav-next');
  await expect(nextBtn).toBeVisible();
  const firstTitle = (await page.locator('#hbView .hb-title').textContent()) || '';
  await nextBtn.click();
  await expect(page.locator('#hbView .hb-title')).not.toHaveText(firstTitle);
  const prevBtn = page.locator('#hbView .hb-nav-prev');
  await expect(prevBtn).toBeVisible();
  await prevBtn.click();
  await expect(page.locator('#hbView .hb-title')).toHaveText(firstTitle);
});
