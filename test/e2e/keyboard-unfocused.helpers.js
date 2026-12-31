// [EN] Pisanie z fizycznej klawiatury bez kursora w #calcExpr (#135): ma dać to samo co pisanie w polu.
const { expect } = require('playwright/test');
const { waitAppReady, tapKey } = require('./calc-ui.helpers');

const CASES = [
    ['(1+2)/3', '1'],
    ['2*(3+4)', '14'],
    ['(1+2)*(3+4)', '21'],
    ['2^3+1', '9'],
    ['1,5+2', '3,5'],
    ['5!', '120'],
    ['cos(0)+1', '2'],
    ['100 zł+23%', '123'],
];

const blur = (page) => page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).blur());
const value = (page) => page.locator('#calcExpr').inputValue();
const result = (page) => page.evaluate(() => document.getElementById('calcResult').textContent.replace(/\s+/g, ''));

async function typeExpr(page, expr, focused) {
    await blur(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#calcExpr')).toHaveValue('');
    if (focused) await page.locator('#calcExpr').focus();
    else await blur(page);
    await page.keyboard.type(expr, { delay: 20 });
}

function keyboardUnfocusedSuite(test) {
    test.beforeEach(async ({ page }) => { await waitAppReady(page); });

    for (const [expr, want] of CASES) {
        test(`bez fokusu: ${expr} = ${want}`, async ({ page }) => {
            await typeExpr(page, expr, true);
            const focusedValue = await value(page);
            await typeExpr(page, expr, false);
            expect(await value(page)).toBe(focusedValue);
            await expect.poll(() => result(page)).toContain(want);
        });
    }

    test('po „=”: cyfra i nawias zaczynają nowe działanie, operator kontynuuje', async ({ page }) => {
        for (const [next, want] of [['(', '('], ['7', '7'], ['+', '5+']]) {
            await typeExpr(page, '2+3', false);
            await blur(page);
            await page.keyboard.press('Enter');
            await page.keyboard.type(next);
            expect((await value(page)).replace(/[□)]/g, '')).toBe(want);
        }
    });

    test('po klawiszu ekranowym znak trafia na koniec działania', async ({ page }) => {
        await tapKey(page, '2');
        await blur(page);
        await page.keyboard.type('*(3+4)');
        await expect.poll(() => result(page)).toContain('14');
    });

    test('skróty z Ctrl/Cmd i inne pola nie trafiają do działania', async ({ page }) => {
        await blur(page);
        for (const k of ['a', 'c', 'v']) await page.keyboard.press(`ControlOrMeta+${k}`);
        await expect(page.locator('#calcExpr')).toHaveValue('');
        await expect(page.locator('#calcExpr')).not.toBeFocused();
        await page.evaluate(() => {
            const i = document.createElement('input');
            i.id = 'otherField';
            document.body.appendChild(i);
            i.focus();
        });
        await page.keyboard.type('(a)');
        await expect(page.locator('#otherField')).toHaveValue('(a)');
        await expect(page.locator('#calcExpr')).toHaveValue('');
    });

    test('Alt: polska litera to pisanie, inny skrót nie', async ({ page }) => {
        const press = (key) => page.evaluate((k) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, altKey: true, bubbles: true })), key);
        await blur(page);
        await press('k');
        await expect(page.locator('#calcExpr')).not.toBeFocused();
        await press('ł');
        await expect(page.locator('#calcExpr')).toBeFocused();
    });

    test('otwarte Ustawienia: klawisze nie trafiają do kalkulatora', async ({ page }) => {
        await page.evaluate(() => document.body.classList.add('settings-open'));
        await blur(page);
        await page.keyboard.type('(1+2)');
        await expect(page.locator('#calcExpr')).toHaveValue('');
    });
}

module.exports = { keyboardUnfocusedSuite };
