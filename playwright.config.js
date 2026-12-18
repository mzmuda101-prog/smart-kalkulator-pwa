// [EN] E2E UI tests — local: auto-start static server; prod: CALC_URL=https://host/... npm run test:e2e
const { defineConfig, devices } = require('playwright/test');
const path = require('path');

const PORT = Number(process.env.CALC_E2E_PORT) || 7920;
const BASE_URL = (process.env.CALC_URL || `http://127.0.0.1:${PORT}/`).replace(/\/?$/, '/');

module.exports = defineConfig({
    testDir: path.join(__dirname, 'test/e2e'),
    timeout: 90_000,
    expect: { timeout: 10_000 },
    // [EN] Bez tych dwóch limitów pojedyncza akcja (np. click w zasłoniętym przycisku)
    // czeka BEZ KOŃCA i zjada cały timeout testu, a potem drugie tyle w afterEach —
    // stąd przebiegi kończące się po 1.5 min / 3 min bez żadnej diagnozy.
    actionTimeout: 20_000,
    navigationTimeout: 45_000,
    // Testy są niezależne (każdy ma świeży kontekst przeglądarki i pusty localStorage),
    // więc lecą równolegle: 4 workery ≈ 4× szybciej niż dawne workers: 1 (~11 min).
    // CALC_E2E_WORKERS=1 przywraca tryb szeregowy (np. do śledzenia flaka).
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    // CI (ubuntu-latest) ma 2 rdzenie: 4 workery przeładowują je i testy z zegarem (OCR, animacje, przeciąganie) padają na czasie, nie na błędzie
    workers: Number(process.env.CALC_E2E_WORKERS) || (process.env.CI ? 2 : 4),
    // Gdy apka w ogóle nie startuje, każdy test czekał 90 s → przebieg 25–30 min.
    // Po 10 porażkach przerywamy: diagnoza jest w pierwszych, reszta to ten sam błąd.
    maxFailures: process.env.CI ? 0 : 10,
    reporter: [
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ],
    use: {
        baseURL: BASE_URL,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        locale: 'pl-PL',
    },
    projects: [
        { name: 'mobile', use: { browserName: 'chromium', ...devices['iPhone 13'] } },
        { name: 'tablet', use: { browserName: 'chromium', viewport: { width: 768, height: 1024 } } },
        { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
        { name: 'desktop-low', use: { browserName: 'chromium', viewport: { width: 1280, height: 720 } } },
    ],
    webServer: process.env.CALC_URL
        ? undefined
        : {
            command: `node scripts/dev-server.mjs ${PORT}`,
            cwd: __dirname,
            url: `${BASE_URL}index.html`,
            reuseExistingServer: !process.env.CI,
            timeout: 120_000,
        },
});
