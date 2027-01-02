// Wielkie i długie liczby (przegląd „oko” 2026-12-23: W1, W2, W3, błędy 2 i 3, P3). WebKit: duze-liczby-webkit.spec.js.
const { test } = require('playwright/test');
const { defineBigNumberTests } = require('./duze-liczby.helpers');

test.use({ serviceWorkers: 'block' });
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'mobile' && info.project.name !== 'desktop', 'telefon i komputer wystarczą'); });
defineBigNumberTests(test);
