// @ts-check
const { test } = require('playwright/test');
const { keyboardFractionsSuite } = require('./keyboard-fractions.helpers');

// Fizyczna klawiatura: tylko komputer, reszta projektów pominięta.
test.skip(({ viewport }) => !viewport || viewport.width < 1024, 'klawiatura fizyczna — komputer');
test.use({ serviceWorkers: 'block' });
keyboardFractionsSuite(test);
