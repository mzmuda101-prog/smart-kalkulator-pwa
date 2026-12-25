// Długie działanie w polu na dwie linijki — silnik iPhone'a i iPada. Lista miejsc i testów: dwie-linijki.helpers.js.
const { test } = require('playwright/test');
const { defineTwoLineTests } = require('./dwie-linijki.helpers');

test.use({ browserName: 'webkit', serviceWorkers: 'block', hasTouch: true, viewport: { width: 390, height: 844 } });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy: ekrany ustawia sam test'); });
defineTwoLineTests(test);
