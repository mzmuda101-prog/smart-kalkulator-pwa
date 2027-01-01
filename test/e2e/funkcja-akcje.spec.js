// @ts-check
const { test } = require('playwright/test');
const { functionActionsSuite } = require('./funkcja-akcje.helpers');

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'mobile', 'test na ekranie telefonu'); });
functionActionsSuite(test);
