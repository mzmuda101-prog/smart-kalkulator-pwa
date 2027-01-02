const { test } = require('playwright/test');
const { keyboardUnfocusedSuite } = require('./keyboard-unfocused.helpers');

test.use({ browserName: 'webkit', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg WebKit wystarczy'); });
keyboardUnfocusedSuite(test);
