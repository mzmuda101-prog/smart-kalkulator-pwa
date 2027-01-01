// @ts-check
const { test } = require('playwright/test');
const { keyboardFractionsSuite } = require('./keyboard-fractions.helpers');

test.use({ browserName: 'webkit', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg WebKit wystarczy'); });
keyboardFractionsSuite(test);
