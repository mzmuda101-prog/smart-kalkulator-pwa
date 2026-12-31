// To samo co duze-liczby.spec.js w silniku iPhone'a i iPada.
const { test } = require('playwright/test');
const { defineBigNumberTests } = require('./duze-liczby.helpers');

test.use({ browserName: 'webkit', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy'); });
defineBigNumberTests(test);
