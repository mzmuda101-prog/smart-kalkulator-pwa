// [PL] Bramka ciągłości ruchu (plan docs/superpowers/plans/2026-12-08-animacje-ciaglosc-w1.md):
//      ekran „Licz” bez teleportów — rysunek nie wraca do tekstu przy pisaniu, wynik nie mruga „—”,
//      a napisy (wynik tekstowy, podpowiedź pola, przykłady) zmieniają się z animacją, nie w jednej klatce.
const { test, expect } = require('playwright/test');
const H = require('./calc-ui.helpers.js');
const D = require('./teleport-detector.js');

test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'ekran telefonu wystarczy (te same ścieżki kodu)');
});

async function typeSampling(page, text, delay, sample) {
    const out = [];
    for (const ch of text) {
        await page.keyboard.type(ch);
        await page.waitForTimeout(delay);
        out.push({ ch, v: await page.evaluate(sample) });
    }
    return out;
}

test('pole: niedokończony wzór zostaje rysunkiem (okienko □ zamiast powrotu do tekstu)', async ({ page }) => {
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    const seq = await typeSampling(page, 'x^2-5x+6=0', 120,
        () => document.querySelector('.calc-display').classList.contains('is-drawn'));
    const first = seq.findIndex((s) => s.v);
    expect(first, JSON.stringify(seq)).toBeGreaterThanOrEqual(0);
    expect(seq.slice(first).every((s) => s.v), JSON.stringify(seq)).toBe(true);
    // okienko-duch po operatorze
    await page.keyboard.press('Backspace');
    await expect(page.locator('#calcFormula .calc-slot--ghost')).toHaveCount(1);
});

test('wynik: niedokończony wpis nie mruga „—”, tylko przygasza ostatni wynik', async ({ page }) => {
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    const seq = await typeSampling(page, '100 zł + 23% vat', 90, () => document.getElementById('calcResult').textContent.trim());
    expect(seq.filter((s) => s.v === '—'), JSON.stringify(seq)).toEqual([]);
    await expect(page.locator('#calcResult')).toHaveText(/123,00/);
    await page.keyboard.type(' qq');
    await expect(page.locator('.calc-display')).toHaveClass(/is-stale/);
    await expect(page.locator('#calcResult')).toHaveText(/123,00/);
    // po chwili bez pisania: uczciwe „—”
    await expect(page.locator('#calcResult')).toHaveText('—', { timeout: 2000 });
    await expect(page.locator('.calc-display')).not.toHaveClass(/is-stale/);
});

test('wykrywacz: wynik, przykłady i podpowiedź zmieniają się z animacją', async ({ page }) => {
    await H.waitAppReady(page);
    await page.waitForTimeout(600);
    await D.installDetector(page, ['#calcResult', '.calc-start', '#calcPh', '#calcExplainTip']);
    const label = (l) => D.setLabel(page, l);

    await label('klawisze 12+3, =, AC');
    for (const k of ['1', '2', '+', '3', '=']) await H.tapKey(page, k);
    await page.waitForTimeout(500);
    await H.tapKey(page, 'AC');
    await page.waitForTimeout(600);

    await label('zdanie');
    await page.focus('#calcExpr');
    await page.keyboard.type('100 zł + 23% vat', { delay: 90 });
    await page.waitForTimeout(600);

    await label('równanie → wynik tekstowy');
    await page.keyboard.press('Meta+A');
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(500);
    await page.keyboard.type('x^2-5x+6=0', { delay: 90 });
    await page.waitForTimeout(600);
    await page.keyboard.press('Backspace');
    await page.keyboard.type('6', { delay: 90 });
    await page.waitForTimeout(600);

    await label('pusty ekran: rotacja podpowiedzi');
    await page.keyboard.press('Meta+A');
    await page.keyboard.press('Backspace');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(5200);

    const ev = await D.readEvents(page);
    expect(ev, JSON.stringify(ev, null, 1)).toEqual([]);
});
