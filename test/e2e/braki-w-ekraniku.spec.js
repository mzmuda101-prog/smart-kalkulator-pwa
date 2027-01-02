// @ts-check
// Usterki znalezione przy włączaniu checkJs (v1.09.89): kod sięgał po coś, czego nie ma, i rzucał błąd w trakcie czynności.
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');

test.use({ serviceWorkers: 'block', hasTouch: true, viewport: { width: 390, height: 844 } });

/** @type {string[]} */
let bledy = [];
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy: ekran ustawia sam test');
  bledy = [];
  page.on('pageerror', (e) => bledy.push(e.message));
  await page.goto('index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const sp = document.getElementById('appSplash'), cs = sp && getComputedStyle(sp);
    return !!window['MATM0_TEX'] && (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0');
  });
});

const SUMA = '4.498+4.502+4.499+4.501+4.500+4.497+4.503';
/** Klawisz z klawiatury Wzory. @param {import('playwright/test').Page} page @param {string} karta @param {string} opis początek aria-label */
async function klawisz(page, karta, opis) {
  await page.locator(`#calcGrid .calc-kb-tab[data-kb-tab="${karta}"]`).click();
  await page.locator(`#calcGrid .calc-kb-keys .calc-btn[aria-label^="${opis}"]:visible`).first().click();
}
for (const wLiczniku of [true, false]) {
  test(`↑ ↓ przy C(5;2) w złamanym ${wLiczniku ? 'liczniku' : 'mianowniku'}: symbol Newtona nie ma kreski ułamka`, async ({ page }) => {
    const e = page.locator('#calcExpr');
    await page.locator('.calc-keys-toggle:visible').first().click();
    await klawisz(page, 'basic', 'ułamek');
    await e.focus();
    if (!wLiczniku) { await page.keyboard.type('10'); await page.keyboard.press('Tab'); }
    await klawisz(page, 'fn', 'symbol Newtona');
    await e.focus();
    await page.keyboard.type('5'); await page.keyboard.press('Tab'); await page.keyboard.type('2');
    await page.keyboard.press('ArrowRight'); await page.keyboard.type('+' + SUMA);
    if (wLiczniku) { await page.keyboard.press('Tab'); await page.keyboard.type('10'); }
    await settle(page);
    await expect(page.locator('#calcFormula .fx-br')).toHaveCount(1);
    const y = () => page.evaluate(() => {
      const c = document.querySelector('.calc-caret:not([hidden])'), br = document.querySelector('#calcFormula .fx-br');
      if (!c || !br) throw new Error('brak kreski kursora albo złamania');
      const a = c.getBoundingClientRect(), b = br.getBoundingClientRect();
      return (a.top + a.bottom) / 2 > (b.top + b.bottom) / 2;
    });
    const v = await e.inputValue(), p = v.indexOf('4.498') + 3;
    await e.evaluate((/** @type {HTMLTextAreaElement} */ el, at) => { el.setSelectionRange(at, at); document.dispatchEvent(new Event('selectionchange')); }, p);
    await settle(page);
    expect(await y(), 'start w pierwszej linijce').toBe(false);
    await page.keyboard.press('ArrowDown'); await settle(page);
    expect(bledy).toEqual([]);
    expect(await y(), '↓ do drugiej linijki').toBe(true);
    await page.keyboard.press('ArrowUp'); await settle(page);
    expect(await y(), '↑ z powrotem').toBe(false);
    // z góry symbolu Newtona ↓ idzie najpierw do jego dołu, a nie od razu do drugiej linijki
    await e.evaluate((/** @type {HTMLTextAreaElement} */ el, at) => { el.setSelectionRange(at, at); document.dispatchEvent(new Event('selectionchange')); }, v.indexOf('C(5') + 3);
    await settle(page);
    await page.keyboard.press('ArrowDown'); await settle(page);
    expect(await e.evaluate((/** @type {HTMLTextAreaElement} */ el) => el.selectionStart), '↓ z 5 do 2').toBe(v.indexOf('; 2') + 3);
    expect(bledy).toEqual([]);
  });
}

test('Enter w macierzy przechodzi do następnego pustego okienka', async ({ page }) => {
  await page.locator('.calc-keys-toggle:visible').first().click();
  await page.locator('#calcGrid .calc-kb-tab[data-kb-tab="calc"]').click();
  await page.locator('#calcGrid .calc-kb-keys .calc-btn[aria-label^="macierz 2 na 2"]:visible').first().click();
  const e = page.locator('#calcExpr');
  await expect(e).toHaveValue('[[□, □], [□, □]]');
  await e.focus();
  for (const cyfra of ['1', '2', '3', '4']) {
    await page.keyboard.type(cyfra); await settle(page);
    if (cyfra !== '4') { await page.keyboard.press('Enter'); await settle(page); }
  }
  expect(bledy).toEqual([]);
  await expect(e).toHaveValue('[[1, 2], [3, 4]]');
});

test('duża czcionka: zakładki się nie mieszczą, a przełączenie i tak kończy się w całości', async ({ page }) => {
  await page.setViewportSize({ width: 660, height: 844 });
  await page.addStyleTag({ content: 'html { font-size: 24px !important }' });
  const pasek = page.locator('.tab-btn[data-tab="constants"]').locator('..');
  expect(await pasek.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeGreaterThan(2);
  await page.locator('.tab-btn[data-tab="constants"]').evaluate((/** @type {HTMLElement} */ b) => b.click());
  await settle(page);
  expect(bledy).toEqual([]);
  await expect(page.locator('#panel-constants')).toBeVisible();
  await expect(page.locator('.tab-btn[data-tab="constants"]')).toBeInViewport({ ratio: 0.99 });
});
