// Powrót z tła — silnik iPhone'a i iPada. Lista zagrożeń i testów: powrot-z-tla.helpers.js.
const { test } = require('playwright/test');
const { defineReturnTests } = require('./powrot-z-tla.helpers');

test.use({ browserName: 'webkit', serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'desktop', 'jeden przebieg wystarczy: ekrany ustawia sam test'); });
defineReturnTests(test);
