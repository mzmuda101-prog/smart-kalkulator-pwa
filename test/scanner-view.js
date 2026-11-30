// Widok skanera: powiększanie, przesuwanie, stuknięcie (js/scanner-view.js).
'use strict';
const path = require('path');
const V = require(path.join(__dirname, '..', 'js', 'scanner-view.js'));
let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) pass++; else { fail++; console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got)); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const b = { bw: 300, bh: 400, sw: 360, sh: 600, pad: 22 }, one = { z: 1, px: 0, py: 0 };

{ // punkt pod palcem zostaje w miejscu
    const v = V.zoomAt(one, 2, 200, 250, b), r0 = V.rectOf(one, b), r1 = V.rectOf(v, b);
    ok('zoom 2x', near(v.z, 2), v);
    ok('punkt pod palcem zostaje', near((200 - r0.x) / r0.w, (200 - r1.x) / r1.w) && near((250 - r0.y) / r0.h, (250 - r1.y) / r1.h), [r0, r1]);
}
ok('granica 6x', near(V.zoomAt(one, 50, 180, 300, b).z, 6));
ok('granica 1x: wycentrowane', (() => { const v = V.zoomAt({ z: 2, px: 40, py: -30 }, 0.1, 10, 10, b); return v.z === 1 && v.px === 0 && v.py === 0; })());
{ // przesuwanie: obraz nie odsłania tła dalej niż pad
    const v = V.pan({ z: 3, px: 0, py: 0 }, 10000, -10000, b), r = V.rectOf(v, b);
    ok('pan: lewa krawędź przy pad', near(r.x, b.pad), r);
    ok('pan: dolna krawędź przy pad', near(r.y + r.h, b.sh - b.pad), r);
    ok('pan przy 1x nic nie robi', (() => { const q = V.pan(one, 50, 50, b); return q.px === 0 && q.py === 0; })());
}
ok('stuk: 7 px / 300 ms', V.classify({ x: 0, y: 0, t: 0 }, { x: 7, y: 0, t: 300 }) === 'tap');
ok('przeciąganie: 9 px', V.classify({ x: 0, y: 0, t: 0 }, { x: 9, y: 0, t: 100 }) === 'drag');
ok('przeciąganie: 400 ms', V.classify({ x: 0, y: 0, t: 0 }, { x: 1, y: 0, t: 400 }) === 'drag');
console.log(fail ? `❌ scanner-view: ${fail} błędów (${pass} OK)` : `✅ scanner-view: ${pass} OK`);
process.exit(fail ? 1 : 0);
