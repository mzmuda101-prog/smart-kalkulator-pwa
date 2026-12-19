// [PL] Testy E2E flow naturalnego języka (naprzemienność szyku, podpowiedzi na żywo,
//      anulowanie zapytań w locie, brak rysunku LaTeX dla zdań NL oraz Instrukcja + #i-info).
const { test, expect } = require('playwright/test');
const H = require('./calc-ui.helpers.js');

const CITIES = {
    wroclaw: { name: 'Wrocław', latitude: 51.1079, longitude: 17.0385, country_code: 'PL', timezone: 'Europe/Warsaw' },
    warszawa: { name: 'Warszawa', latitude: 52.2297, longitude: 21.0122, country_code: 'PL', timezone: 'Europe/Warsaw' },
    gdansk: { name: 'Gdańsk', latitude: 54.352, longitude: 18.6466, country_code: 'PL', timezone: 'Europe/Warsaw' },
    krakow: { name: 'Kraków', latitude: 50.0647, longitude: 19.945, country_code: 'PL', timezone: 'Europe/Warsaw' },
};

function foldName(s) {
    return String(s || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ł/g, 'l');
}

function buildForecastPayload() {
    const hourlyTimes = [];
    const hourlyTemp = [];
    const hourlyFeels = [];
    const hourlyCode = [];
    const base = Date.UTC(2026, 11, 13, 0, 0, 0);
    for (let i = 0; i < 72; i++) {
        const d = new Date(base + i * 3600_000);
        hourlyTimes.push(d.toISOString().slice(0, 16));
        hourlyTemp.push(10 + (i % 8));
        hourlyFeels.push(8 + (i % 8));
        hourlyCode.push(1);
    }
    const dailyTimes = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(base + i * 86400_000);
        dailyTimes.push(d.toISOString().slice(0, 10));
    }
    return {
        current: {
            time: '2026-12-13T12:00',
            temperature_2m: 14.2,
            apparent_temperature: 12.6,
            relative_humidity_2m: 62,
            wind_speed_10m: 14.4,
            weather_code: 0,
        },
        hourly: {
            time: hourlyTimes,
            temperature_2m: hourlyTemp,
            apparent_temperature: hourlyFeels,
            weather_code: hourlyCode,
        },
        daily: {
            time: dailyTimes,
            temperature_2m_min: [5.1, 7.2, 8.4, 6.0, 5.5, 4.8, 6.1],
            temperature_2m_max: [14.2, 16.8, 18.1, 15.0, 13.4, 12.9, 14.0],
            apparent_temperature_min: [3.2, 5.4, 6.8, 4.1, 3.8, 2.9, 4.5],
            apparent_temperature_max: [12.6, 15.0, 16.5, 13.4, 11.9, 11.2, 12.5],
            weather_code: [0, 1, 2, 3, 1, 0, 1],
        },
    };
}

async function mockOnlineApis(page, opts = {}) {
    await page.route('**/*open-meteo.com/**', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname.includes('geocoding-api.open-meteo.com')) {
            const rawName = url.searchParams.get('name') || '';
            const key = foldName(rawName);
            if (opts.onGeocode) opts.onGeocode(key);
            const delay = (opts.delayByCity && opts.delayByCity[key]) || opts.geoDelayMs || 0;
            if (delay > 0) await new Promise((r) => setTimeout(r, delay));
            const isNotFound = opts.notFoundCities && opts.notFoundCities.includes(key);
            const hit = CITIES[key] || { name: rawName.trim() || 'Wrocław', latitude: 51.1, longitude: 17.03, country_code: 'PL', timezone: 'Europe/Warsaw' };
            const body = isNotFound ? { results: [] } : { results: [hit] };
            try {
                await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
            } catch (_) {
                // żądanie mogło zostać anulowane przez AbortController w trakcie opóźnienia
            }
            return;
        }
        try {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(buildForecastPayload()),
            });
        } catch (_) {}
    });

    await page.route('**/*project-osrm.org/**', async (route) => {
        try {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ code: 'Ok', routes: [{ distance: 495000, duration: 18000 }] }),
            });
        } catch (_) {}
    });
}

test('scenariusz NL na mobile (393x852): podpowiedzi, ładowanie bez ducha, naprzemienność szyku, brak is-drawn', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'scenariusz mobilny 393x852');
    await page.setViewportSize({ width: 393, height: 852 });
    await mockOnlineApis(page, { geoDelayMs: 250 });
    await H.waitAppReady(page);

    // 1a. „pogoda” + pauza 600 ms → chipy kontekstowe, zero „Nie rozumiem”
    await H.setExpression(page, 'pogoda');
    const hint = page.locator('#calcLiveHint');
    await expect(hint).toBeVisible();
    const chipsText = await hint.locator('.calc-hint-chip').allTextContents();
    expect(chipsText).toEqual(['Wrocław', 'Warszawa', 'jutro', 'za 4 h']);
    expect(await hint.textContent()).not.toContain('Nie rozumiem');
    await expect(page.locator('#calcEmptySuggest')).toBeHidden();

    // 1b. „pogoda wrocław” → w trakcie ładowania brak „Nie rozumiem” i brak nadpisania wyniku, po odpowiedzi °C, brak .is-loading i ducha Pobieram, chipy modyfikatorów
    await page.evaluate(() => {
        window.__tfGhostCount = 0;
        const el = document.getElementById('calcResult');
        if (!el) return;
        const obs = new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node.nodeType === 1 && (node.classList.contains('tf-ghost') || node.querySelector('.tf-ghost'))) {
                        window.__tfGhostCount++;
                    }
                }
            }
        });
        obs.observe(el, { childList: true, subtree: true });
        window.__tfGhostObs = obs;
    });
    await H.setExpression(page, 'pogoda wrocław');
    const result = page.locator('#calcResult');
    await expect(result).toHaveClass(/is-loading/);
    await expect(result).toContainText('Pobieram: Pogoda');
    // pauza celowa: asercja negatywna: po 500 ms ładowanie nadal trwa (bez ducha)
    await page.waitForTimeout(500);
    await expect(result).toHaveClass(/is-loading/);
    await expect(result).toContainText('Pobieram: Pogoda');
    await expect(hint).toBeVisible();
    expect(await hint.textContent()).not.toContain('Nie rozumiem');

    await expect(result).toContainText('°C', { timeout: 5000 });
    await expect(result).not.toHaveClass(/is-loading/);
    const tfGhosts = await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => {
            if (window.__tfGhostObs) window.__tfGhostObs.disconnect();
            resolve((window.__tfGhostCount || 0) + document.querySelectorAll('#calcResult .tf-ghost').length);
        });
    }));
    const afterLoadText = await result.textContent();
    expect(afterLoadText).not.toContain('Pobieram');
    expect(tfGhosts, 'W trakcie przejścia .is-loading → wynik pojawił się duch .tf-ghost').toBe(0);
    const modChips = await hint.locator('.calc-hint-chip').allTextContents();
    expect(modChips).toEqual(expect.arrayContaining(['jutro', 'pojutrze']));

    // 1c. Naprzemienność szyku: różne warianty pogody dla Wrocławia (konkretny zakres temperatur + tytuł, bez is-stale)
    const variants = [
        { q: 'pogoda wrocław jutro', range: '7…17 °C', titlePrefix: 'Pogoda jutro' },
        { q: 'pogoda jutro wrocław', range: '7…17 °C', titlePrefix: 'Pogoda jutro' },
        { q: 'jutro pogoda wrocław', range: '7…17 °C', titlePrefix: 'Pogoda jutro' },
        { q: 'pogoda wrocław pojutrze', range: '8…18 °C', titlePrefix: 'Pogoda pojutrze' },
    ];
    for (const v of variants) {
        await H.setExpression(page, v.q);
        await expect(result, `zapytanie "${v.q}" nie zwróciło oczekiwanego zakresu`).toContainText(v.range, { timeout: 5000 });
        await expect(result).not.toHaveClass(/is-loading/);
        await expect(page.locator('.calc-display'), `zapytanie "${v.q}" zostało w is-stale`).not.toHaveClass(/is-stale/);
        const txt = await result.textContent();
        expect(txt, `zapytanie "${v.q}" zwróciło błąd`).not.toContain('Nie znaleziono miejscowości');
        const tipEq = await page.locator('#calcExplainTip').getAttribute('data-eq');
        expect(tipEq, `zapytanie "${v.q}" nie ma oczekiwanego tytułu`).toContain(v.titlePrefix);
        expect(tipEq, `zapytanie "${v.q}" nie ma Wrocławia w wyjaśnieniu`).toContain('Wrocław');
    }

    // 1d. Zdania z przyimkami i zegarem zostają tekstem (bez .is-drawn)
    for (const q of ['pogoda na jutro wrocław', 'dojazd z gdańska do krakowa', 'od 8:00 do 16:30']) {
        await H.setExpression(page, q);
        // pauza celowa: asercja negatywna: .is-drawn nie może się włączyć po chwili
        await page.waitForTimeout(100);
        await expect(page.locator('.calc-display'), `"${q}" nie może włączać .is-drawn`).not.toHaveClass(/is-drawn/);
        await expect(page.locator('#calcFormula')).toBeHidden();
    }
});

test('wyłączone standardLiveHint = false + „pogoda” → łagodna wskazówka „Wpisz miasto”, zero „Nie rozumiem”', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'scenariusz mobilny 393x852');
    await page.setViewportSize({ width: 393, height: 852 });
    await page.addInitScript(() => {
        localStorage.setItem('matm0_settings', JSON.stringify({
            standardLiveHint: false,
            standardLiveHintDefaultV2: true,
        }));
    });
    await mockOnlineApis(page);
    await H.waitAppReady(page);

    await H.setExpression(page, 'pogoda');
    const hint = page.locator('#calcLiveHint');
    await expect(hint).toBeVisible();
    await expect(hint.locator('.calc-incomplete-hint')).toHaveText('Wpisz miasto');
    expect(await hint.textContent()).not.toContain('Nie rozumiem');
    await expect(page.locator('#calcEmptySuggest')).toBeHidden();
});

test('anulowanie w locie (debounce 650 ms + abortPending): „pogoda wroc” → „ław” daje Wrocław bez mignięcia błędu', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'scenariusz mobilny 393x852');
    await page.setViewportSize({ width: 393, height: 852 });
    const geoCalls = [];
    await mockOnlineApis(page, {
        delayByCity: { wroc: 400, wroclaw: 50 },
        notFoundCities: ['wroc'],
        onGeocode: (city) => geoCalls.push(city),
    });
    await H.waitAppReady(page);

    await page.evaluate(() => {
        window.__seenResultTexts = [];
        const el = document.getElementById('calcResult');
        const record = () => { if (el) window.__seenResultTexts.push(el.textContent || ''); };
        record();
        new MutationObserver(record).observe(el, { childList: true, characterData: true, subtree: true });
    });

    await page.focus('#calcExpr');
    await page.keyboard.type('pogoda wroc');
    // pauza celowa: po 650 ms debounce zapytanie dla „wroc” jest już w locie — czas debounce jest przedmiotem
    await page.waitForTimeout(750); // po 650 ms debounce: zapytanie dla „wroc” jest już w locie
    await page.keyboard.type('ław');

    const result = page.locator('#calcResult');
    await expect(result).toContainText('°C', { timeout: 5000 });
    await expect(result).not.toHaveClass(/is-loading/);
    // pauza celowa: asercja negatywna: spóźniony „wroc” nic nie nadpisuje
    await page.waitForTimeout(450); // upewnij się, że spóźniony „wroc” nic nie nadpisał

    await expect(result).toContainText('°C');
    const tipEq = await page.locator('#calcExplainTip').getAttribute('data-eq');
    expect(tipEq).toContain('Wrocław');
    expect(geoCalls).toContain('wroc');
    expect(geoCalls).toContain('wroclaw');

    const seen = await page.evaluate(() => window.__seenResultTexts || []);
    const bad = seen.filter((t) => /Nie znaleziono|Nie rozumiem/i.test(t));
    expect(bad, `Mignął błąd w wyniku: ${JSON.stringify(bad)}`).toEqual([]);
});

test('Instrukcja + #i-info + cele dotykowe na 320x568 SE i 393x852 iPhone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'scenariusz mobilny SE i iPhone');
    await mockOnlineApis(page);

    for (const vp of [{ width: 320, height: 568 }, { width: 393, height: 852 }]) {
        await page.setViewportSize(vp);
        await H.waitAppReady(page);

        const btn = page.locator('#calcHelpOpen');
        await expect(btn, `${vp.width}x${vp.height}: #calcHelpOpen niewidoczny`).toBeVisible();

        const metrics = await page.evaluate(() => {
            const b = document.getElementById('calcHelpOpen');
            const svg = b.querySelector('svg.ui-icon');
            const use = svg && svg.querySelector('use');
            const bRect = b.getBoundingClientRect();
            const svgRect = svg ? svg.getBoundingClientRect() : null;
            return {
                text: b.textContent.trim(),
                ariaLabel: b.getAttribute('aria-label') || '',
                useHref: use ? (use.getAttribute('href') || use.getAttribute('xlink:href')) : null,
                svgW: svgRect ? svgRect.width : 0,
                svgH: svgRect ? svgRect.height : 0,
                btnW: bRect.width,
                btnH: bRect.height,
                scrollW: document.body.scrollWidth,
                clientW: document.documentElement.clientWidth,
            };
        });

        expect(metrics.text, `${vp.width}x${vp.height}: #calcHelpOpen powinien być samą ikoną`).toBe('');
        expect(metrics.ariaLabel).toMatch(/Instrukcja/i);
        expect(metrics.useHref).toBe('#i-info');
        expect(metrics.svgW).toBeGreaterThan(0);
        expect(metrics.svgH).toBeGreaterThan(0);
        expect(metrics.btnW, `${vp.width}x${vp.height}: szerokość celu < 44 px`).toBeGreaterThanOrEqual(44);
        expect(metrics.btnH, `${vp.width}x${vp.height}: wysokość celu < 44 px`).toBeGreaterThanOrEqual(44);
        expect(metrics.scrollW, `${vp.width}x${vp.height}: poziomy scroll`).toBeLessThanOrEqual(metrics.clientW + 1);

        // Klik otwiera szufladę „Instrukcja — kalkulator” bez słowa „Ściąga”
        await btn.click();
        const drawer = page.locator('#commandHelpDrawer');
        await expect(drawer).toBeVisible();
        await expect(page.locator('#commandHelpTitle')).toHaveText('Instrukcja — kalkulator');
        const drawerText = await drawer.innerText();
        expect(drawerText).not.toMatch(/ściąg/i);
        await page.locator('#commandHelpClose').click();
        await expect(page.locator('body')).not.toHaveClass(/help-open/);

        // „abcdef” + pauza 650 ms → chip „…instrukcję” z nieuciętą ikoną .calc-info-icon
        await H.clearCalc(page);
        await H.setExpression(page, 'abcdef');

        const unknownChip = page.locator('#calcLiveHint .calc-hint-chip--suggest.is-unknown');
        await expect(unknownChip, `${vp.width}x${vp.height}: brak chipa is-unknown`).toBeVisible();
        await expect(unknownChip).toContainText('instrukcję');

        const iconMetrics = await page.evaluate(() => {
            const chip = document.querySelector('#calcLiveHint .calc-hint-chip--suggest.is-unknown');
            const icon = chip && chip.querySelector('svg.ui-icon.calc-info-icon');
            const use = icon && icon.querySelector('use');
            if (!chip || !icon) return null;
            const cr = chip.getBoundingClientRect();
            const ir = icon.getBoundingClientRect();
            return {
                href: use ? (use.getAttribute('href') || use.getAttribute('xlink:href')) : null,
                iconW: ir.width,
                iconH: ir.height,
                iconLeft: ir.left,
                iconRight: ir.right,
                chipLeft: cr.left,
                chipRight: cr.right,
            };
        });
        expect(iconMetrics).not.toBeNull();
        expect(iconMetrics.href).toBe('#i-info');
        expect(iconMetrics.iconW).toBeGreaterThan(0);
        expect(iconMetrics.iconH).toBeGreaterThan(0);
        expect(iconMetrics.iconLeft).toBeGreaterThanOrEqual(iconMetrics.chipLeft - 1);
        expect(iconMetrics.iconRight).toBeLessThanOrEqual(iconMetrics.chipRight + 1);
    }
});

test('scenariusz NL na desktopie (_calcAssistWide): chipy w #calcLiveHint, pogoda z mocka, instrukcja + .calc-info-icon w ekraniku', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'scenariusz desktopowy 1280x800');
    await mockOnlineApis(page, { geoDelayMs: 120 });
    await H.waitAppReady(page);

    const hint = page.locator('#calcLiveHint');
    const emptySuggest = page.locator('#calcEmptySuggest');
    const result = page.locator('#calcResult');

    // 1. „pogoda” → chipy w #calcLiveHint, zero „Nie rozumiem” w #calcEmptySuggest
    await H.setExpression(page, 'pogoda');
    await expect(hint).toBeVisible();
    expect(await hint.locator('.calc-hint-chip').allTextContents()).toEqual(['Wrocław', 'Warszawa', 'jutro', 'za 4 h']);
    await expect(emptySuggest).toBeHidden();

    // 2. „pogoda wrocław” → odpowiedź z mocka Open-Meteo + chipy modyfikatorów
    await H.setExpression(page, 'pogoda wrocław');
    await expect(result).toContainText('°C', { timeout: 5000 });
    await expect(result).not.toHaveClass(/is-loading/);
    const modChips = await hint.locator('.calc-hint-chip').allTextContents();
    expect(modChips).toEqual(expect.arrayContaining(['jutro', 'pojutrze']));

    // 3. „abcdef” → „instrukcję” + widoczna .calc-info-icon — od v1.09.45 (audyt #82) w ekraniku jak na telefonie,
    //    nie osobnym rzędem pod wynikiem (rząd dokładał wysokość i spychał klawisze)
    await H.setExpression(page, 'abcdef');
    // pauza celowa: podpowiedź „Nie rozumiem” po debounce — sprawdzamy, że nie ma osobnego rzędu
    await page.waitForTimeout(600);
    await expect(emptySuggest).toBeHidden();
    const unknownChip = hint.locator('.calc-hint-chip--suggest.is-unknown');
    await expect(unknownChip).toBeVisible();
    await expect(unknownChip).toContainText('instrukcję');
    const icon = unknownChip.locator('svg.ui-icon.calc-info-icon');
    await expect(icon).toBeVisible();
    const box = await icon.boundingBox();
    expect(box && box.width > 0 && box.height > 0).toBe(true);
});
