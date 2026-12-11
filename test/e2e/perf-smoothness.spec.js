// ============================================================
//  PŁYNNOŚĆ (etap 2026-12-11, pomiar scripts/perf): mechanizmy, które usuwają zacięcia, i to, że nic nie psują.
//  - rozgrzewka po starcie: MathLive wczytany przed pierwszym klawiszem, po niej nie zostaje żaden ślad
//  - przełącznik Liczby/Wzory: stała szerokość (bez animacji width), klawiatury trzymane w pamięci (te same węzły) i działające
//  - Kroki: treść przełącza się na ściągę dopiero po zjeździe szuflady; ściąga i ponowne kroki pokazują właściwą treść
// ============================================================
const { test, expect } = require('playwright/test');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile', 'mechanizmy niezależne od szerokości — jeden przebieg'));

const toggle = (page) => page.locator('.calc-keys-toggle:visible').first();
const boot = async (page) => {
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.MATM0_FKEYS && !!window.MATM0_TEX && !!document.querySelector('.calc-keys-toggle'));
};

test('rozgrzewka: MathLive gotowy przed pierwszym dotykiem, bez śladu na ekranie i bez ruszania ans', async ({ page }) => {
  await boot(page);
  await expect.poll(() => page.evaluate(() => !!document.querySelector('link[href*="mathlive-static.css"]')), { timeout: 10000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => document.querySelectorAll('.calc-formula').length), { timeout: 10000 }).toBe(1); // kopia sprzątnięta
  const st = await page.evaluate(() => ({
    hidden: document.getElementById('calcFormula').hidden,
    expr: document.getElementById('calcExpr').value,
    lastResult: window.__matm0.state.calc.lastResult, // rachunki „na podgląd” nie ruszają ans
  }));
  expect(st).toEqual({ hidden: true, expr: '', lastResult: null });
  await page.locator('#calcGrid .calc-btn[data-action="7"]').click();
  await expect(page.locator('#calcFormula')).not.toHaveAttribute('hidden', '');
  await expect(page.locator('#calcResult')).toHaveText('7');
});

test('przełącznik Liczby/Wzory: stała szerokość, te same przyciski po powrocie i działają', async ({ page }) => {
  await boot(page);
  await page.waitForTimeout(600); // rozgrzewka w wolnej chwili
  const width = () => toggle(page).evaluate((b) => Math.round(b.getBoundingClientRect().width * 10) / 10);
  const w0 = await width();
  await page.evaluate(() => { window.__seven = document.querySelector('#calcGrid .calc-btn[data-action="7"]'); });
  await toggle(page).click();
  await expect(toggle(page)).toHaveText('Liczby');
  expect(await width()).toBe(w0);
  await page.evaluate(() => { window.__frac = document.querySelector('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-fk="6"]'); });
  // klawisz zmiennej w odłożonej klawiaturze odświeża się po powrocie (lim n→ … → n)
  await toggle(page).click();
  await expect(toggle(page)).toHaveText('Wzory');
  expect(await width()).toBe(w0);
  expect(await page.evaluate(() => document.querySelector('#calcGrid .calc-btn[data-action="7"]') === window.__seven)).toBe(true);
  await page.locator('#calcGrid .calc-btn[data-action="7"]').click();
  await expect(page.locator('#calcExpr')).toHaveValue('7');
  await page.locator('#calcExpr').fill('lim n→');
  await toggle(page).click();
  expect(await page.evaluate(() => document.querySelector('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-fk="6"]') === window.__frac)).toBe(true);
  await expect(page.locator('#calcGrid .calc-kb-page[data-kb-page="basic"] .calc-btn[data-var]')).toHaveAttribute('data-var', 'n');
});

test('Kroki: po zamknięciu treść zostaje do końca zjazdu; potem ściąga albo znowu kroki', async ({ page }) => {
  await boot(page);
  await page.locator('#calcExpr').fill('lim x->0 sin(3x)/x');
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await page.keyboard.press('Escape');
  const mid = await page.evaluate(() => ({ steps: !document.getElementById('stepsView').hidden, cls: document.getElementById('commandHelpDrawer').classList.contains('is-steps') }));
  expect(mid).toEqual({ steps: true, cls: true }); // zjeżdża z krokami, nie ze ściągą
  await expect.poll(() => page.evaluate(() => document.getElementById('stepsView').hidden), { timeout: 3000 }).toBe(true);
  // ponowne kroki w trakcie zjazdu — odłożone przełączenie nie chowa ich
  await page.locator('#calcExplainTip').click();
  await expect(page.locator('#stepsView .steps-ink.is-drawn').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#calcExplainTip').click();
  await page.waitForTimeout(700);
  await expect(page.locator('#stepsView')).toBeVisible();
  await expect(page.locator('#commandHelpDrawer')).toHaveClass(/is-steps/);
  // ściąga zaraz po zamknięciu kroków: od razu ściąga, bez kroków
  await page.keyboard.press('Escape');
  await page.locator('#calcHelpOpen').click();
  await expect(page.locator('#stepsView')).toBeHidden();
  await expect(page.locator('#commandHelpDrawer')).not.toHaveClass(/is-steps/);
  await expect(page.locator('#commandHelpDrawer .help-section:visible').first()).toBeVisible();
});
