// @ts-check
// To samo co po-rowna-sie.spec.js w silniku iPhone'a i iPada.
const { test } = require('playwright/test');
const { defineCarryTests, definePrevLineTests } = require('./po-rowna-sie.helpers');

test.use({ browserName: 'webkit', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy'); });
defineCarryTests(test);
definePrevLineTests(test);
