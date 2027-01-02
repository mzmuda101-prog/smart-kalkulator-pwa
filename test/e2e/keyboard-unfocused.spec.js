const { test, devices } = require('playwright/test');
const { keyboardUnfocusedSuite } = require('./keyboard-unfocused.helpers');

// Fizyczna klawiatura: tylko komputer, reszta projektów pominięta.
test.skip(({ viewport }) => !viewport || viewport.width < 1024, 'klawiatura fizyczna — komputer');
test.use({ serviceWorkers: 'block' });
keyboardUnfocusedSuite(test);
