// @ts-check
const { test } = require('playwright/test');
const { functionActionsSuite } = require('./funkcja-akcje.helpers');

test.use({ browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'mobile', 'jeden przebieg WebKit wystarczy'); });
functionActionsSuite(test);
