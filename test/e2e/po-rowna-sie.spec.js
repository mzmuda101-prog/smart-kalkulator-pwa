// @ts-check
const { test } = require('playwright/test');
const { defineCarryTests, definePrevLineTests } = require('./po-rowna-sie.helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(!['mobile', 'desktop'].includes(info.project.name), 'telefon i komputer wystarczą'); });
defineCarryTests(test);
definePrevLineTests(test);
