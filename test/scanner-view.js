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
// fitView: mała ramka → przybliżenie i ramka na środku; duża albo ręcznie przybliżony widok → bez zmian; ramka poza ekranem → tylko przesunięcie
{
    const B = { bw: 360, bh: 480, sw: 400, sh: 600, pad: 10 };
    const v1 = { z: 1, px: 0, py: 0 };
    const small = { x: 0.6, y: 0.7, w: 0.2, h: 0.05 };
    const f = V.fitView(v1, B, small), r = V.rectOf(f, B);
    const fw = small.w * r.w, fcx = r.x + (small.x + small.w / 2) * r.w, fcy = r.y + (small.y + small.h / 2) * r.h;
    ok('fitView: mała ramka przybliża', f.z > 1.5, f);
    ok('fitView: ramka ~70% szerokości sceny (lub mniej przez limit)', fw <= 0.7 * B.sw + 0.5 && fw >= 0.4 * B.sw, fw);
    ok('fitView: ramka na środku (o ile pozwala brzeg)', Math.abs(fcx - B.sw / 2) < 40 && Math.abs(fcy - B.sh / 2) < 40, [fcx, fcy]);
    ok('fitView: nie dalej niż Z_MAX', V.fitView(v1, B, { x: 0.5, y: 0.5, w: 0.01, h: 0.005 }).z === V.Z_MAX);
    ok('fitView: duża ramka bez zmian', V.fitView(v1, B, { x: 0.1, y: 0.3, w: 0.8, h: 0.2 }) === v1);
    const zoomed = { z: 2, px: 0, py: 0 };
    ok('fitView: ręczne przybliżenie, ramka widoczna → bez zmian', V.fitView(zoomed, B, { x: 0.45, y: 0.45, w: 0.1, h: 0.05 }) === zoomed);
    const moved = V.fitView(zoomed, B, { x: 0.02, y: 0.9, w: 0.1, h: 0.05 });
    ok('fitView: ramka poza ekranem → to samo z, inne przesunięcie', moved.z === 2 && (moved.px !== 0 || moved.py !== 0), moved);
}

console.log(fail ? `❌ scanner-view: ${fail} błędów (${pass} OK)` : `✅ scanner-view: ${pass} OK`);
process.exit(fail ? 1 : 0);
