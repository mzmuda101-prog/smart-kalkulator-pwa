// ============================================================
//  CHEMIA K1 (plan docs/superpowers/plans/2026-12-13-chemia-k1.md): wpis reakcji → zbilansowany wynik, rysunek mhchem
//  w polu („Kartka”), Kroki dwoma sposobami z kolorowym współczynnikiem i dymkiem reguły; matematyka z „=” zostaje matematyką.
// ============================================================
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block' });

/** @param {any} page */
async function boot(page) {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_TEX && !!window.MATM0_STEPS_VIEW && !!window.MATM0_CHEM_STEPS);
}

test('reakcja: wynik, rysunek, kroki „Po kolei” i „Algebraicznie”, dymek reguły, 360 px bez przewijania w bok', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await boot(page);
  await page.locator('#calcExpr').fill('C3H8 + O2 -> CO2 + H2O');
  await expect(page.locator('#calcResult')).toHaveText('C₃H₈ + 5O₂ → 3CO₂ + 4H₂O');
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached(); // mhchem w MathLive, nie tekst
  expect(await page.locator('#calcFormula').textContent()).not.toMatch(/->/);

  // Reakcja bez redoksu: „Po kolei” (polecany) i „Algebraicznie” (decyzja 5 K2)
  await page.locator('#calcExpr').fill('H3PO4 + Ca(OH)2 -> Ca3(PO4)2 + H2O');
  await expect(page.locator('#calcResult')).toHaveText('2H₃PO₄ + 3Ca(OH)₂ → Ca₃(PO₄)₂ + 6H₂O');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  const ways = page.locator('#stepsView .steps-way');
  await expect(ways.locator('b')).toHaveText(['Po kolei', 'Algebraicznie']);
  await expect(ways.nth(0).locator('i')).toContainText('polecany');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Uzgadniamy atomy H (wodór)' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-bilans"]').first()).toBeAttached(); // kolorowy współczynnik
  await expect(page.locator('#stepsView .steps-formula-sr[data-formula="chem-bilans"]').first()).toBeAttached(); // dymek z klawiatury
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await ways.nth(1).click();
  await expect(ways.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Układamy równanie dla każdego pierwiastka' })).toBeVisible();
});

test('komunikat zamiast zgadywania; „=” z literami dalej jest równaniem', async ({ page }) => {
  await boot(page);
  await page.locator('#calcExpr').fill('Na + Cl2 -> NaBr');
  await expect(page.locator('#calcResult')).toHaveText('Nie da się zbilansować: Cl jest tylko po lewej stronie');
  await page.locator('#calcExpr').fill('x + 2 = 5');
  await expect(page.locator('#calcResult')).toHaveText('x = 3');
});

test('pisanie reakcji znak po znaku: rysunek zostaje także przy komunikacie „nie da się” w połowie prawej strony', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').click();
  await page.keyboard.type('C3H8 + O2 -> CO2', { delay: 15 });
  await expect(page.locator('#calcResult')).toContainText('Nie da się zbilansować'); // H jeszcze tylko po lewej
  await expect(page.locator('#calcFormula')).toBeVisible();
  await expect(page.locator('#calcFormula .ML__latex').first()).toBeAttached();
  await page.keyboard.type(' + H2O', { delay: 15 });
  await expect(page.locator('#calcResult')).toHaveText('C₃H₈ + 5O₂ → 3CO₂ + 4H₂O');
  await expect(page.locator('#calcFormula')).toBeVisible();
});

// ===== v1.09.12: „CO2+” na końcu to na razie jon (zgłoszenie Mateusza) — widać, gdzie stoi kursor, i jak zrobić plus =====
/** @param {any} page */
const caret = (page) => page.evaluate(() => {
  const c = document.querySelector('#calcFormula .calc-caret'), e = /** @type {HTMLTextAreaElement} */ (document.getElementById('calcExpr'));
  const r = c && !c.hidden ? c.getBoundingClientRect() : null;
  return { v: e.value, s: e.selectionStart, h: r ? Math.round(r.height) : 0, top: r ? Math.round(r.top) : 0, left: r ? Math.round(r.left) : 0 };
});
const pill = (/** @type {any} */ page) => page.locator('.calc-incomplete-hint:visible');

test('CO2+ na telefonie: mały kursor u góry, podpowiedź z klawiszem →, → robi plus między wzorami, ← chodzi po rysunku', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('.calc-keys-toggle:visible').first().click();
  const util = (/** @type {string} */ id) => page.locator('#calcGrid .calc-kb-util-btn[data-kb-util="' + id + '"]');
  await page.locator('#calcExpr').click();
  await page.keyboard.type('C3H8 + O2 -> CO2+', { delay: 10 });
  await expect(pill(page)).toHaveText('CO₂⁺ to jon. Plus: spacja przed +'); // sam tekst: nic w pigułce nie udaje przycisku
  await expect(page.locator('#calcResult')).not.toContainText('Nie da się'); // w trakcie pisania bez fałszywego alarmu
  await expect.poll(async () => (await caret(page)).h).toBeGreaterThan(0);
  const ion = await caret(page);
  const C = await page.locator('#calcFormula [data-at="13-14"]').first().boundingBox(); // litera C w CO₂ tego samego rysunku
  expect(ion.h).toBeLessThan(C.height * 0.85); // mały kursor: piszesz ładunek
  expect(ion.top + ion.h / 2).toBeLessThan(C.y + C.height / 2 - 3); // i stoi u góry (środek kreski wyżej)

  await util('right').click();
  await expect.poll(async () => (await caret(page)).v).toBe('C3H8 + O2 -> CO2 +');
  await expect(pill(page)).toHaveText('Wpisz następny wzór');
  await expect.poll(async () => (await caret(page)).h).toBeGreaterThan(ion.h); // plus między wzorami: zwykły kursor

  await page.locator('#calcExpr').focus();
  await page.keyboard.type('H2O', { delay: 10 });
  await expect(page.locator('#calcResult')).toHaveText('C₃H₈ + 5O₂ → 3CO₂ + 4H₂O');
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    await util('left').click();
    await settle(page);
    const c = await caret(page);
    expect(c.h).toBeGreaterThan(0); // kreska w rysunku, nie tylko w ukrytym tekście
    seen.add(c.left);
  }
  expect((await caret(page)).s).toBe(16);
  expect(seen.size).toBe(5); // każde naciśnięcie widać
});

test('CO2+ na komputerze: strzałka w prawo z klawiatury też robi plus; jon kompleksowy [Cu(NH3)4]2+', async ({ page }) => {
  await boot(page);
  await page.locator('#calcExpr').click();
  await page.keyboard.type('Na + Cl2 -> NaCl+', { delay: 10 });
  await expect(pill(page)).toContainText('NaCl⁺ to jon');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#calcExpr')).toHaveValue('Na + Cl2 -> NaCl +');
  await page.keyboard.press('Control+z');
  await expect(page.locator('#calcExpr')).toHaveValue('Na + Cl2 -> NaCl+'); // jedna zmiana = jedno Cofnij
  await page.locator('#calcExpr').fill('Cu2+ + NH3 -> [Cu(NH3)4]2+');
  await expect(page.locator('#calcResult')).toHaveText('Cu²⁺ + 4NH₃ → [Cu(NH₃)₄]²⁺');
});

// nagranie z iPhone'a 2026-12-13: wzór dopasowany do szerokości wystawał o 2–7 px, więc pole przewijało się w bok przy każdym znaku
// i włączało mgłę z lewej — WebKit na iPhonie gubił wtedy cały rysunek na czas animacji. Dopasowany wzór ma stać w miejscu.
test('pisanie reakcji: dopasowany wzór nie przewija się w bok i nie miga mgłą', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await boot(page);
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcExpr').click();
  await page.evaluate(() => {
    const f = document.getElementById('calcFormula');
    window.__fx = { maxSl: 0, fog: 0, frames: 0, fit: true };
    (function loop() {
      const ink = f.firstElementChild;
      window.__fx.frames++;
      if (ink && ink._fxScale > 0.55) { // [EN] wzór mieści się po skali (nie na podłodze 0,5×, gdzie przewijanie jest celowe)
        window.__fx.maxSl = Math.max(window.__fx.maxSl, f.scrollLeft);
        if (f.classList.contains('can-scroll-start') || f.classList.contains('can-scroll-end')) window.__fx.fog++;
      }
      if (window.__fx.frames < 100000) requestAnimationFrame(loop);
    })();
  });
  for (const part of ['H2S+HNO3 -> H2SO4 + NO + H2N', 'Backspace', 'O']) {
    if (part === 'Backspace') await page.keyboard.press('Backspace');
    else await page.keyboard.type(part, { delay: 40 });
    await settle(page);
  }
  await expect(page.locator('#calcResult')).toHaveText('3H₂S + 8HNO₃ → 3H₂SO₄ + 8NO + 4H₂O');
  const fx = await page.evaluate(() => window.__fx);
  expect(fx.maxSl).toBe(0);
  expect(fx.fog).toBe(0);
});

// ===== K2a (v1.09.15): stopnie utlenienia — wynik, Kroki z cyframi rzymskimi nad symbolami, rozpoznanie redoksu =====
test('stopnie utlenienia: wynik, Kroki „Z reguł” ze stopniami nad symbolami, rozpoznanie redoksu z utleniaczem', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await boot(page);
  await page.locator('#calcExpr').fill('stopnie utlenienia K2Cr2O7');
  await expect(page.locator('#calcResult')).toHaveText('K +I, Cr +VI, O −II');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-desc').first()).toHaveText('Reguły po kolei, reszta z sumy'); // jeden sposób: opis bez przełącznika
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Cr: +VI' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-stopnie"]').first()).toBeAttached(); // kolor reguły na pierwiastku
  expect(await page.locator('#stepsView .steps-ink').last().textContent()).toMatch(/VI/); // cyfry rzymskie nad symbolem
  await page.keyboard.press('Escape');

  await page.locator('#calcExpr').fill('stopnie utlenienia KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O');
  await expect(page.locator('#calcResult')).toContainText('Mn: +VII → +II (redukcja)');
  const lines = await page.locator('#calcResult').evaluate((e) => e.textContent.split('\n'));
  expect(lines.every((l) => !/:$/.test(l.trim()))).toBe(true); // linia łamie się po przecinku, nie po „Cl:”
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-co', { hasText: 'Utleniacz i reduktor' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-why', { hasText: 'Utleniaczem jest KMnO₄: atomy Mn się redukują' })).toBeVisible();
  await expect(page.locator('#stepsView .steps-ink [data-formula="chem-redoks"]').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
