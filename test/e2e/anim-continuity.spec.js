// [PL] Bramka ciągłości ruchu (plan docs/superpowers/plans/2026-12-08-animacje-ciaglosc-w1.md):
//      ekran „Licz” bez teleportów — rysunek nie wraca do tekstu przy pisaniu, wynik nie mruga „—”,
//      a napisy (wynik tekstowy, podpowiedź pola, przykłady) zmieniają się z animacją, nie w jednej klatce.
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const H = require('./calc-ui.helpers.js');
const D = require('./teleport-detector.js');

test.beforeEach(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'ekran telefonu wystarczy (te same ścieżki kodu)');
});

async function typeSampling(page, text, delay, sample) {
    const out = [];
    for (const ch of text) {
        await page.keyboard.type(ch);
        // pauza celowa: tempo pisania znak po znaku jest próbkowaniem w trakcie ruchu — nie wolno go zastąpić czekaniem na koniec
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

test('pole: operator w środku nawiasu (√(12 +)) też zostaje rysunkiem z okienkiem', async ({ page }) => {
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    await page.keyboard.type('sqrt(12)', { delay: 60 });
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('+');
    await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
    await expect(page.locator('#calcFormula .calc-slot--ghost')).toHaveCount(1);
    await page.keyboard.type('3');
    await expect(page.locator('#calcFormula .calc-slot--ghost')).toHaveCount(0);
    await expect(page.locator('.calc-display')).toHaveClass(/is-drawn/);
});

test('pole: niedomknięty nawias i sama nazwa funkcji też zostają rysunkiem (każdy znak z animacją)', async ({ page }) => {
    // [PL] 2026-12-09: urwany zapis rysujemy po dokończeniu (duch □ + domknięcia) — klawiatura systemowa = klawisze Wzorów
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    for (const s of ['(1+2)/(3+4)', 'sin(30)+cos(60)', 'sqrt(2)+sqrt(3)', '|x-3|+2', '(4646464)', '12+345*6789']) { // ostatnie dwa: zwykłe nawiasy i działania (2026-12-09)
        await page.keyboard.press('ControlOrMeta+A');
        await page.keyboard.press('Backspace');
        const seq = await typeSampling(page, s, 90, () => document.querySelector('.calc-display').classList.contains('is-drawn'));
        const first = seq.findIndex((x) => x.v);
        expect(first, s + ' ' + JSON.stringify(seq)).toBeGreaterThanOrEqual(0);
        expect(seq.slice(first).every((x) => x.v), s + ' ' + JSON.stringify(seq)).toBe(true);
    }
    // wpis w środku po domknięciu „)”: dalsze kawałki dojeżdżają (nie wchodzą od nowa)
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('1/(2+3)', { delay: 90 });
    await settle(page);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('4');
    const three = await page.evaluate(() => {
        const leaf = [...document.querySelectorAll('#calcFormula .ML__cmr')].find((e) => e.textContent === '3');
        return leaf ? leaf.getAnimations().map((a) => a.effect.getKeyframes()[0].opacity ?? 'move') : null;
    });
    expect(three).toEqual(['move']);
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
    await settle(page);
    await D.installDetector(page, ['#calcResult', '.calc-start', '#calcPh', '#calcExplainTip']);
    const label = (l) => D.setLabel(page, l);

    await label('klawisze 12+3, =, AC');
    for (const k of ['1', '2', '+', '3', '=']) await H.tapKey(page, k);
    await settle(page);
    await H.tapKey(page, 'AC');
    await settle(page);

    await label('zdanie');
    await page.focus('#calcExpr');
    await page.keyboard.type('100 zł + 23% vat', { delay: 90 });
    await settle(page);

    await label('równanie → wynik tekstowy');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Backspace');
    await settle(page);
    await page.keyboard.type('x^2-5x+6=0', { delay: 90 });
    await settle(page);
    await page.keyboard.press('Backspace');
    await page.keyboard.type('6', { delay: 90 });
    await settle(page);

    await label('pusty ekran: rotacja podpowiedzi');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Backspace');
    await page.evaluate(() => document.activeElement.blur());
    // pauza celowa: rotacja podpowiedzi na pustym ekranie trwa ~5 s — wykrywacz ma obserwować cały jej cykl
    await page.waitForTimeout(5200);

    const ev = await D.readEvents(page);
    expect(ev, JSON.stringify(ev, null, 1)).toEqual([]);
});

// ── Wydanie 2 (2026-12-08): rysunek goni cyfry, wolne x bez wartości, klawiatura, Notatnik ──

test('wzór: daszek √ goni wpisywane cyfry i na końcu je dogania', async ({ page }) => {
    await H.waitAppReady(page);
    await page.locator('.calc-keys-toggle:visible').first().click();
    const key = (lbl, exact) => page.locator(`#calcGrid .calc-btn${exact ? `[aria-label="${lbl}"]` : `[aria-label^="${lbl}"]`}:visible`).first().click();
    await key('pierwiastek kwadratowy');
    await key('1', true);
    await settle(page);
    await key('2', true);
    // tuż po cyfrze daszek jeszcze jedzie (animacja), po chwili sięga za ostatnią cyfrę
    const chasing = await page.evaluate(() => document.querySelector('#calcFormula .ML__sqrt-line').getAnimations().length);
    expect(chasing).toBeGreaterThan(0);
    await settle(page);
    const g = await page.evaluate(() => {
        const line = document.querySelector('#calcFormula .ML__sqrt-line').getBoundingClientRect();
        const r = document.createRange();
        const leaf = [...document.querySelectorAll('#calcFormula .ML__cmr')].find((e) => e.textContent === '12');
        r.selectNodeContents(leaf);
        return { line: line.right, digits: r.getBoundingClientRect().right };
    });
    expect(g.line).toBeGreaterThanOrEqual(g.digits - 1);
});

test('wzór: ta sama reguła działa dla każdego zapisu — kreska ułamka też goni mianownik', async ({ page }) => {
    // [PL] FormulaFlow rozpoznaje kawałki po tym, co rysują (tekst, malowana ramka, svg), nie po nazwach klas
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    await page.keyboard.type('1/23', { delay: 120 });
    await settle(page);
    await page.keyboard.type('4');
    const chasing = await page.evaluate(() => document.querySelector('#calcFormula .ML__frac-line').getAnimations().length);
    expect(chasing).toBeGreaterThan(0);
});

test('wynik: równanie w trakcie pisania nie pokazuje liczb (x nie jest zerem)', async ({ page }) => {
    await H.waitAppReady(page);
    await page.focus('#calcExpr');
    const seq = await typeSampling(page, 'x^2-5x+6=', 80, () => {
        const r = document.getElementById('calcResult');
        return r.closest('.calc-display').classList.contains('is-faded') ? '' : r.textContent.trim(); // [EN] stan ekranika: niewidoczny
    });
    expect(seq.filter((s) => s.v !== ''), JSON.stringify(seq)).toEqual([]);
    await page.keyboard.type('0');
    await expect(page.locator('#calcResult')).toHaveText(/x₁\s*=\s*2,\s*x₂\s*=\s*3/);
    await expect(page.locator('.calc-display')).not.toHaveClass(/is-faded/);
});

test('klawiatura: Liczby ↔ Wzory i napis przycisku zmieniają się z animacją', async ({ page }) => {
    await H.waitAppReady(page);
    await settle(page);
    await D.installDetector(page, ['.calc-keys-toggle--tools']);
    const toggle = page.locator('.calc-keys-toggle--tools');
    await toggle.click();
    const fading = await page.evaluate(() => document.getElementById('calcGrid').getAnimations().length);
    expect(fading).toBeGreaterThan(0);
    await settle(page);
    await expect(toggle).toHaveText('Liczby');
    await toggle.click();
    await settle(page);
    await expect(toggle).toHaveText('Wzory');
    const ev = await D.readEvents(page);
    expect(ev, JSON.stringify(ev, null, 1)).toEqual([]);
});

test('Notatnik: „?” nie mruga przy pisaniu, pojawia się dopiero po chwili', async ({ page }) => {
    const NP = require('./notepad-caret.helpers.js');
    await NP.waitAppReady(page);
    await NP.openNotepad(page);
    await page.locator('textarea.np-text').focus();
    const chip = () => page.evaluate(() => {
        const c = document.querySelector('.np-gutter-row .np-res:not(.np-res--out)');
        return c ? (c.classList.contains('is-stale') ? 'stale:' : '') + c.textContent.trim() : '';
    });
    const seq = [];
    // pauza celowa: tempo pisania 90 ms/znak jest próbkowaniem w trakcie ruchu chipa
    for (const ch of 'kawa 12 zł') { await page.keyboard.type(ch); await page.waitForTimeout(90); seq.push(await chip()); }
    expect(seq.filter((v) => v === '?'), JSON.stringify(seq)).toEqual([]);
    await expect.poll(chip).toMatch(/12/);
    await page.keyboard.type(' + kawa');
    await settle(page);
    expect(await chip()).not.toBe('?');
    await expect.poll(chip, { timeout: 2000 }).toBe('?');
});
