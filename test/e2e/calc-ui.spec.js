// [EN] E2E UI — klawiatura, długie wyniki cyfra-po-cyfra, dziwne wyrażenia, layout multi-viewport
const { test, expect } = require('playwright/test');
const { settle } = require('./settle.helpers');
const cases = require('./smoke-cases.data.js');
const H = require('./calc-ui.helpers.js');

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
    await H.waitAppReady(page);
    await H.clearCalc(page);
});

test('apka startuje — Standard, wyrażenie i wynik (albo przykłady) widoczne', async ({ page }) => {
    const st = await H.readResultState(page);
    expect(st.text.replace(/\s/g, '')).toMatch(/^0$/);
    await expect(page.locator('#calcExpr')).toBeVisible();
    // < 1024 px pusty ekran pokazuje przykłady zamiast „0”; szerzej — „0” (przykłady są w panelu obok)
    const wide = (page.viewportSize() || { width: 0 }).width >= 1024;
    await expect(page.locator(wide ? '#calcResult' : '#calcStart')).toBeVisible();
    expect(st.bodyPanel || st.bodySplit).toBeTruthy();
});

test('cyfry po kolei (22×9) — max 2 linie wyniku, bez clipu ekranika', async ({ page }) => {
    const digits = '9'.repeat(22);
    const log = await H.typeDigitsSequentially(page, digits, 60);
    H.assertMaxTwoLines(log, '22×9');
    H.assertNoDisplayClip(log.filter((e) => e.phase === 'after'), '22×9');
    H.assertWrapUsesPre(log.filter((e) => e.hasWrapClass), '22×9');

    const last = log[log.length - 1];
    // [PL] Od 2026-12-15 (Mateusz) jedna zasada RESULT_SHRINK: wynik może zmaleć o 20%, zanim się złamie (wcześniej 12%).
    // Na szerokiej karcie (658 px) 22 cyfry mieszczą się w jednej linii przy ~43 px; na tablecie przy ~29 px zamiast 2 linii ~34 px.
    if (!(last.hasWrapClass || last.logicalLines >= 2)) {
        const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize));
        expect(fs, '1 linia tylko przy czytelnym foncie').toBeGreaterThan(27);
    }
    expect(last.expr.replace(/\s/g, '').length).toBe(22);
});

test('cyfry po kolei (1 + 19 zer) — wynik rośnie, bez błędu UI', async ({ page }) => {
    const digits = '1' + '0'.repeat(19);
    const log = await H.typeDigitsSequentially(page, digits, 50);
    H.assertMaxTwoLines(log, 'bigint typing');
    const last = log[log.length - 1];
    expect(last.expr).toBe(digits);
    expect(last.text.replace(/[\s\u00a0]/g, '')).toMatch(/^10000000000000000000$/);
});

test('wrap — stabilny font po wejściu w 2 linie (kolejne cyfry)', async ({ page }) => {
    // [PL] 24, nie 18: od przebudowy szerokiej karty (1.5fr, ~650 px na wynik) 18 dziewiątek
    // mieści się na desktopie w JEDNEJ linii i wrap słusznie nie startuje. Zmierzone (v1.04.40):
    // wrap od 13. cyfry na telefonie/tablecie, od 19. na 1280 px; +3 kroki zapasu na pomiar fontu.
    const log = await H.typeDigitsSequentially(page, '9'.repeat(24), 55);
    const wrapStart = log.findIndex((e) => e.phase === 'after' && (e.hasWrapClass || e.logicalLines > 1));
    // [PL] Od 2026-11-14 łamanie dopiero, gdy 2 linie dają wyraźnie większe cyfry. Na szerokiej karcie
    // (≥1024 px, ~650 px na wynik) nawet 30 cyfr (limit wpisywania) mieści się w 1 linii przy ~32 px,
    // więc wrapu z klawiatury nie ma — sprawdzamy wtedy tylko czytelny font jednej linii.
    if (wrapStart === -1 && (page.viewportSize() || { width: 0 }).width >= 1024) {
        const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('calcResult')).fontSize));
        expect(fs, '24 cyfry w 1 linii na szerokiej karcie — font czytelny').toBeGreaterThan(30);
        return;
    }
    expect(wrapStart, 'powinien wejść w wrap przy długim wyniku').toBeGreaterThan(-1);
    const wrapStep = log[wrapStart].step;
    const fonts = H.uniqueFontSizesAfterWrap(log, wrapStep + 3);
    expect(fonts.length, `font skacze w wrap: ${fonts.join(', ')}`).toBeLessThanOrEqual(2);
});

test('wyrażenia standard — silnik vs UI (subset smoke)', async ({ page }) => {
    for (const c of cases.standard) {
        await H.setExpression(page, c.expr);
        const evalRes = await H.evalExpr(page, c.expr);
        const st = await H.readResultState(page);
        expect(evalRes, `eval null: ${c.expr}`).not.toBeNull();
        expect(evalRes.value, `value null: ${c.expr}`).not.toBeNull();
        const tol = c.tol ?? 1e-6;
        expect(Math.abs(evalRes.value - c.value), `${c.expr} value`).toBeLessThanOrEqual(tol);
        expect(st.text.length, `${c.expr} pusty wynik w DOM`).toBeGreaterThan(0);
        expect(st.displayBottom).toBeGreaterThan(0);
    }
});

test('dziwne wyrażenia — brak crashu, sensowny stan UI', async ({ page }) => {
    for (const c of cases.weird) {
        await H.setExpression(page, c.expr);
        const evalRes = await H.evalExpr(page, c.expr);
        const st = await H.readResultState(page);
        if (c.expectResultText != null) {
            expect(st.text.replace(/\s/g, ''), c.expr).toBe(c.expectResultText);
            continue;
        }
        if (c.noNumeric) {
            expect(evalRes?.value, `${c.expr} nie powinno dawać liczby`).toBeNull();
            continue;
        }
        if (c.allowInfinity) {
            expect(Number.isFinite(evalRes?.value) || evalRes?.error, c.expr).toBeTruthy();
            continue;
        }
        if (c.value != null) {
            const tol = c.tol ?? 1e-6;
            expect(Math.abs((evalRes?.value ?? NaN) - c.value)).toBeLessThanOrEqual(tol);
        }
        H.assertMaxTwoLines([st], c.expr);
    }
});

test('klawisz po klawiszu — łańcuchy keypad (% i działania)', async ({ page }) => {
    for (const chain of cases.keypadChains) {
        await H.clearCalc(page);
        for (const tap of chain.taps) await H.tapKey(page, tap);
        await H.waitResultStable(page);
        const st = await H.readResultState(page);
        const evalRes = await H.evalExpr(page, st.expr);
        expect(evalRes?.value, `keypad ${chain.taps.join('')}`).not.toBeNull();
        expect(Math.abs(evalRes.value - chain.expectValue)).toBeLessThanOrEqual(1e-6);
    }
});

test('pad nie otwiera focusu expr — brak mignięcia klawiatury (mobile)', async ({ page }, testInfo) => {
    test.skip(!['mobile', 'tablet'].includes(testInfo.project.name), 'regresja mobile/tablet');
    await page.locator('#calcExpr').evaluate((el) => el.blur());
    await settle(page);
    await H.tapKey(page, '7');
    await H.waitResultStable(page);
    const activeId = await page.evaluate(() => document.activeElement && document.activeElement.id);
    expect(activeId, 'tap pada nie powinien zostawiać focus na calcExpr').not.toBe('calcExpr');
    const st = await H.readResultState(page);
    expect(st.expr).toBe('7');
});

test('pad z aktywnym polem — wstawia w pozycji kursora', async ({ page }) => {
    const field = page.locator('#calcExpr');
    await field.click();
    await field.fill('12');
    await field.dispatchEvent('input', { bubbles: true });
    await field.evaluate((el) => { el.focus(); el.setSelectionRange(1, 1); });
    await H.tapKey(page, '9');
    await H.waitResultStable(page);
    const st = await H.readResultState(page);
    expect(st.expr.replace(/\s/g, '')).toBe('192');
});

test('⌫ i AC — edycja i reset', async ({ page }) => {
    await H.typeDigitsSequentially(page, '12345', 40);
    await H.tapKey(page, '⌫');
    await H.waitResultStable(page);
    let st = await H.readResultState(page);
    expect(st.expr).toBe('1234');
    await H.tapKey(page, 'AC');
    await H.waitResultStable(page);
    st = await H.readResultState(page);
    expect(st.expr).toBe('');
    expect(st.text.replace(/\s/g, '')).toBe('0');
});

test('resize viewport w trakcie długiego wyniku — nadal max 2 linie', async ({ page }) => {
    await H.typeDigitsSequentially(page, '9'.repeat(16), 40);
    await page.setViewportSize({ width: 390, height: 844 });
    await H.waitResultStable(page, { timeoutMs: 600 });
    let st = await H.readResultState(page);
    H.assertMaxTwoLines([st], 'po resize mobile');
    await page.setViewportSize({ width: 1280, height: 720 });
    await H.waitResultStable(page, { timeoutMs: 600 });
    await H.typeDigitsSequentially(page, '99', 40);
    const st2 = await H.readResultState(page);
    H.assertMaxTwoLines([st2], 'po resize desktop-low');
});

test('in-app runCalcSmokeTests — PASS w przeglądarce', async ({ page }) => {
    await page.addScriptTag({ url: 'test/smoke-browser-runner.js' });
    const res = await page.evaluate(() => {
        if (!window.__matm0?.runCalcSmokeTests) return { error: 'brak API' };
        const rows = window.__matm0.runCalcSmokeTests();
        const fail = rows.filter((r) => !r.pass);
        return { total: rows.length, fail: fail.length, samples: fail.slice(0, 5) };
    });
    expect(res.error).toBeUndefined();
    expect(res.fail, JSON.stringify(res.samples, null, 2)).toBe(0);
    expect(res.total).toBeGreaterThan(50);
});

test.describe('desktop-only', () => {
    test.beforeEach(async ({ }, testInfo) => {
        test.skip(!['desktop', 'desktop-low'].includes(testInfo.project.name), 'tylko desktop');
    });

    test('historia zadokowana + długi wynik — max 2 linie, expr nie znika', async ({ page }) => {
        await H.openHistoryIfDesktop(page);
        const log = await H.typeDigitsSequentially(page, '9'.repeat(20), 55);
        H.assertMaxTwoLines(log, 'historia+długi wynik');
        const after = log.filter((e) => e.phase === 'after' && e.step >= 14);
        H.assertNoDisplayClip(after, 'historia+długi wynik');
        const minExpr = Math.min(...after.map((e) => e.exprH).filter((h) => h > 0));
        expect(minExpr, 'expr zbyt niski przy wąskiej karcie').toBeGreaterThanOrEqual(20);
    });
});

// [EN] Regresja: podpowiedź „Nie rozumiem…" MUSI zniknąć, gdy wyrażenie zaczyna się liczyć —
// inaczej komunikat wisi nad POPRAWNYM wynikiem. Od v1.04.82 na telefonie to chip w panelu
// (#calcLiveHint.is-inline), nie dymek cursor-hint nad kartą.
test('mobile: „Nie rozumiem…" znika, gdy wyrażenie zaczyna się liczyć', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'podpowiedź w panelu tylko przy <600px');
    await H.clearCalc(page);
    const inlineText = () => page.evaluate(() => {
        const h = document.getElementById('calcLiveHint');
        return h && !h.hidden ? h.textContent.trim() : '';
    });
    const setExpr = (v) => page.evaluate((val) => {
        const el = document.getElementById('calcExpr');
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);

    await setExpr('100 u');
    await page.waitForFunction(() => /Nie rozumiem/.test((document.getElementById('calcLiveHint') || {}).textContent || ''), null, { timeout: 4000 });
    expect(await page.evaluate(() => !!document.querySelector('.cursor-hint.is-visible'))).toBe(false); // żadnego dymka nad kartą

    await setExpr('100 usd');
    // pauza celowa: asercja negatywna: po debounce stara podpowiedź nie może wisieć nad policzonym wynikiem
    await page.waitForTimeout(600);
    // [PL] Po „100 usd” mogą słusznie pojawić się chipy na żywo („na zł · + 10%”) — byle nie stara podpowiedź.
    expect(await inlineText(), 'stara podpowiedź wisi nad policzonym wynikiem').not.toMatch(/Nie rozumiem|Czy chodziło o|Rozumiem to jako/);
});


// [EN] v1.08.69 (nagranie Mateusza 2026-12-11): sama funkcja z x to zadanie bez polecenia — chipy poleceń zamiast „Nie rozumiem”
test('sama funkcja z x: chipy Pochodna · Wykres · Dziedzina, bez „Nie rozumiem”, chip liczy', async ({ page }) => {
    await H.clearCalc(page);
    const setExpr = (v) => page.evaluate((val) => {
        const el = document.getElementById('calcExpr');
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
    const visibleChips = () => page.evaluate(() => [...document.querySelectorAll('.calc-hint-chip')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
    const P = 'Pochodna', W = 'Wykres', Z = 'Zapisz f(x)', D = 'Dziedzina', M = 'Miejsca zerowe';
    for (const [q, want] of [
        ['log_3(x-1)', [P, W, D, M]], ['sin(x)', [P, W, D, M]], ['x^2-1', [P, W, D, M]], ['f(x) = √(cos x)', [P, W, Z]],
        ['f(x) = x^2√(x∛x)', [P, W, Z]], ['f(x) = log₂ x', [P, W, Z, D, M]], ['f(x) = sin 3x cos 7x', [P, W, Z, D]],
    ]) {
        await setExpr(q);
        expect(await visibleChips(), q).toEqual(want);
    }
    await setExpr('f(x) = √(cos x)');
    await page.locator('.calc-hint-chip', { hasText: 'Pochodna' }).first().click();
    await expect(page.locator('#calcExpr')).toHaveValue('pochodna f(x) = √(cos x)');
    await expect(page.locator('#calcResult')).toContainText('f′(x)');
    await setExpr('log_3(x-1)');
    await page.locator('.calc-hint-chip', { hasText: 'Dziedzina' }).first().click();
    await expect(page.locator('#calcExpr')).toHaveValue('dziedzina log_3(x-1)');
    await expect(page.locator('#calcResult')).toContainText('(1, +∞)');
});

// [EN] Regresja czasów podpowiedzi. Jeden debounce 300 ms dla wszystkiego oznaczał,
// że przy normalnym tempie pisania (~220 ms/znak) timer resetował się przy każdym
// znaku i podpowiedź „czy chodziło o…" nie pojawiała się NIGDY — tylko przy
// przypadkowej pauzie. Podpowiedź DO KLIKNIĘCIA ma się mieścić między znakami,
// a nieklikalne „Nie rozumiem…" ma NIE przerywać pisania.
test('podpowiedzi: klikalna zdąża w trakcie pisania, „Nie rozumiem" czeka na pauzę', async ({ page }) => {
    await H.clearCalc(page);

    const readHint = () => page.evaluate(() => {
        const bubble = [...document.querySelectorAll('.cursor-hint')]
            .find((x) => Number(getComputedStyle(x).opacity) > 0.5 && x.textContent.trim());
        if (bubble) return bubble.textContent.trim();
        const row = document.getElementById('calcEmptySuggest');
        if (row && !row.hidden) return row.textContent.trim();
        const inl = document.getElementById('calcLiveHint'); // telefon od v1.04.82: chip w panelu
        return inl && !inl.hidden && inl.classList.contains('is-inline') ? inl.textContent.trim() : null;
    });
    const setExpr = (v) => page.evaluate((val) => {
        const el = document.getElementById('calcExpr');
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);

    // 1) pisanie „100 usd" znak po znaku w normalnym tempie — klikalna podpowiedź MUSI zdążyć
    const seen = [];
    for (const step of ['1', '10', '100', '100 ', '100 u', '100 us']) {
        await setExpr(step);
        // pauza celowa: 220 ms/znak to tempo pisania — scenariusz testu
        await page.waitForTimeout(220);
        const h = await readHint();
        if (h) seen.push(h);
    }
    expect(seen.join(' | '), 'klikalna podpowiedź nie zdążyła przy 220 ms/znak').toContain('Czy chodziło o');
    expect(seen.join(' | '), '„Nie rozumiem" przerwało pisanie').not.toContain('Nie rozumiem');

    // 2) gdy człowiek UTKNIE (przestaje pisać) — „Nie rozumiem…" ma się jednak pokazać
    await H.clearCalc(page);
    await setExpr('abcdef');
    await page.waitForFunction(() => {
        const all = [...document.querySelectorAll('.cursor-hint')]
            .filter((x) => Number(getComputedStyle(x).opacity) > 0.5)
            .map((x) => x.textContent || '');
        const row = document.getElementById('calcEmptySuggest');
        if (row && !row.hidden) all.push(row.textContent || '');
        const inl = document.getElementById('calcLiveHint');
        if (inl && !inl.hidden) all.push(inl.textContent || '');
        return all.some((t) => /Nie rozumiem/.test(t));
    }, { timeout: 3000 });
});

// [EN] Historia: wiersz ma DWIE połowy i każda robi co innego.
// Wcześniej cały wiersz wstawiał tylko wynik — i dla daty był to martwy tekst
// („30.1 = 30.1.2026 (piątek)" → w polu „30.1.2026(piątek)" i wynik „—").
test('historia: lewa połowa wraca do działania, prawa użyje wyniku', async ({ page }) => {
    await H.clearCalc(page);

    const calc = (expr) => page.evaluate((v) => {
        const el = document.getElementById('calcExpr');
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        const eq = document.querySelector('.calc-btn[data-action="="]');
        eq.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
        eq.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true })); // „=” liczy przy puszczeniu (przytrzymanie wstawia znak =)
    }, expr);
    const clickHalf = (sel) => page.evaluate((s) => {
        const open = document.getElementById('openHistory');
        if (open) open.click();
        const row = document.querySelector('.history-item .history-item-content');
        const half = row && row.querySelector(s);
        if (half) half.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return !!half;
    }, sel);
    const state = () => page.evaluate(() => ({
        field: document.getElementById('calcExpr').value,
        result: document.getElementById('calcResult').textContent.trim().replace(/\n/g, ' '),
    }));

    // data — najbardziej newralgiczny rodzaj wyniku (opisowy nawias z dniem tygodnia)
    await calc('30.1.2026'); // [EN] pełna data: samo „30.1” jest teraz liczbą 30,1 (sens wyników, v1.05.56)
    await settle(page);

    expect(await clickHalf('.expr'), 'brak lewej połowy wiersza historii').toBeTruthy();
    await settle(page);
    let st = await state();
    expect(st.field, 'lewa połowa ma wrócić do WPISANEGO działania').toBe('30.1.2026');
    expect(st.result, 'przywrócone działanie musi się liczyć').not.toBe('—');

    expect(await clickHalf('.result')).toBeTruthy();
    await settle(page);
    st = await state();
    expect(st.field, 'prawa połowa ma wstawić WYNIK').toContain('30.1.2026');
    expect(st.result, 'wstawiony wynik musi dać się policzyć').not.toBe('—');
});
