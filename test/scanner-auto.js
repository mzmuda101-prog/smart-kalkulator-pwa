// Logika „łap sam” (js/scanner-auto.js): ruch, hamulec ramki, zgodność odczytów.
// Uruchom: node test/scanner-auto.js
'use strict';
const path = require('path');
const A = require(path.join(__dirname, '..', 'js', 'scanner-auto.js'));

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}

// frameDiff
const flat = new Float32Array(64 * 36).fill(100);
ok('frameDiff identycznych = 0', A.frameDiff(flat, flat) === 0);
const half = new Float32Array(64 * 36); for (let i = 0; i < half.length; i++) half[i] = i % 2 ? 255 : 0;
const shifted = new Float32Array(64 * 36); for (let i = 0; i < shifted.length; i++) shifted[i] = i % 2 ? 0 : 255;
ok('frameDiff przesuniętej > MOVE_BIG', A.frameDiff(half, shifted) > A.MOVE_BIG, A.frameDiff(half, shifted));
const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
const lt = A.lumaThumb(rgba);
ok('lumaThumb: biały 255, czarny 0', lt.length === 2 && Math.abs(lt[0] - 255) < 0.01 && lt[1] === 0, Array.from(lt));

// keepRect
const R = { x: 100, y: 100, w: 200, h: 50 };
ok('keepRect w środku', A.keepRect(R, { x: 205, y: 125 }, 3) === true);
ok('keepRect poza', A.keepRect(R, { x: 400, y: 125 }, 3) === false);
ok('keepRect duży ruch', A.keepRect(R, { x: 205, y: 125 }, 40) === false);
ok('keepRect old=null', A.keepRect(null, { x: 205, y: 125 }, 3) === false);
ok('keepRect margines 10%', A.keepRect(R, { x: 85, y: 125 }, 3) === true);
// nagranie 2026-12-01-15-03: powolne przesunięcie na inny wzór (cross nadal w środku, diff < MOVE_BIG), ale nowy rect ma inny rozmiar → aktualizujemy ramkę!
ok('keepRect inny rozmiar wzoru (next) → false', A.keepRect(R, { x: 200, y: 125 }, 3, { x: 80, y: 90, w: 280, h: 75 }) === false);
ok('keepRect ten sam wzór (drobne drgnięcie next) → true', A.keepRect(R, { x: 200, y: 125 }, 3, { x: 103, y: 99, w: 196, h: 51 }) === true);
// dokładne proporcje z nagrania iPhone 2026-12-01-15-03 (IoU 0.775 i 0.746): szerszy 4(a) i wyższy 3(b) nie mogą zostać przycięte
const R3c = { x: 360, y: 1376, w: 434, h: 91 };
ok('keepRect nagranie 3c→4a (szerszy o 29%) → false', A.keepRect(R3c, { x: 577, y: 1421 }, 3, { x: 297, y: 1376, w: 560, h: 91 }) === false);
ok('keepRect nagranie 3c→3b (wyższy o 34%) → false', A.keepRect(R3c, { x: 577, y: 1421 }, 3, { x: 360, y: 1360, w: 434, h: 122 }) === false);

// tooSmall („Podejdź bliżej”)
ok('SMALL_H jest liczbą dodatnią', typeof A.SMALL_H === 'number' && A.SMALL_H >= 20, A.SMALL_H);
ok('tooSmall istnieje', typeof A.tooSmall === 'function');
if (typeof A.tooSmall === 'function') {
    ok('tooSmall poniżej progu → true', A.tooSmall({ x: 10, y: 10, w: 100, h: A.SMALL_H - 1 }) === true);
    ok('tooSmall na progu → false', A.tooSmall({ x: 10, y: 10, w: 100, h: A.SMALL_H }) === false);
    ok('tooSmall powyżej progu → false', A.tooSmall({ x: 10, y: 10, w: 100, h: A.SMALL_H + 20 }) === false);
}

// touchesEdge
ok('touchesEdge przy lewej', A.touchesEdge({ x: 2, y: 50, w: 100, h: 20 }, 640, 360) === true);
ok('touchesEdge w środku', A.touchesEdge({ x: 50, y: 50, w: 100, h: 20 }, 640, 360) === false);
ok('touchesEdge przy prawej', A.touchesEdge({ x: 50, y: 50, w: 588, h: 20 }, 640, 360) === true);

// sameRead
ok('sameRead spacje', A.sameRead({ expr: 'lim n→∞ (2n+1)/(6n+5)' }, { expr: 'lim n→∞ (2n+1)/(6n +5)' }) === true);
ok('sameRead błąd', A.sameRead({ expr: 'a' }, { expr: 'a', error: 'x' }) === false);
ok('sameRead różne', A.sameRead({ expr: 'a' }, { expr: 'b' }) === false);

// pickSharpest / averageImgs
const mk = v => ({ data: new Uint8ClampedArray(4).fill(v), width: 1, height: 1 });
ok('pickSharpest', A.pickSharpest([mk(10), mk(50), mk(30)], im => im.data[0]).data[0] === 50);
const av = A.averageImgs([mk(0), mk(255)]);
ok('averageImgs 127/128', av.data[0] === 127 || av.data[0] === 128, av.data[0]);

// łapacz
function fresh() { const t = { v: 0 }; return { t, c: A.createCatcher(() => t.v) }; }
const still = { diff: 1, sharp: true, dark: false };
{
    const { c } = fresh();
    c.tick(still);
    ok('2 spokojne ticki → read', c.tick(still).read === true);
    ok('result(A) → null', c.result({ expr: 'x+1' }).caught === null);
    c.tick(still);
    const r = c.result({ expr: 'x +1', cut: false });
    ok('result(A\') → caught', !!r.caught && r.caught.expr === 'x+1' || !!r.caught && r.caught.expr === 'x +1', r);
    ok('caught nie uncertain', r.caught && r.caught.uncertain === false, r);
}
{
    const { c } = fresh();
    c.tick(still); c.tick(still);
    c.result({ expr: 'a' }); c.tick(still); c.result({ expr: 'a' });
    c.retry();
    ok('po retry spokojny nie czyta', c.tick(still).read === false);
    ok('po retry diff 10 nie czyta', c.tick({ diff: 10, sharp: true }).read === false);
    c.tick(still);
    ok('po ruchu i 2 spokojnych czyta', c.tick(still).read === true);
}
{
    const { c } = fresh();
    let last = { caught: null };
    for (let i = 0; i < 8 && !last.caught; i++) { c.tick(still); c.tick(still); last = c.result({ expr: i % 2 ? 'b' : 'a' }); }
    ok('3 niezgodne → uncertain', !!last.caught && last.caught.uncertain === true, last);
}
{
    const { t, c } = fresh();
    for (let i = 0; i < A.FAIL_PAUSE; i++) { c.tick(still); c.tick(still); c.result({ error: 'e' }); }
    ok('po błędach pauza', c.tick(still).read === false);
    t.v += A.PAUSE_MS - 1;
    ok('w pauzie dalej nie czyta', c.tick(still).read === false);
    t.v += 2;
    c.tick(still);
    ok('po pauzie czyta', c.tick(still).read === true);
}
{
    const { t, c } = fresh();
    const mv = { diff: 20, sharp: true, dark: false };
    c.tick(mv); t.v += 1000;
    ok('ruch < 1500 ms → bez hintu', c.tick(mv).hint === '');
    t.v += 600;
    ok('ruch ≥ 1500 ms → move', c.tick(mv).hint === 'move');
    ok('dark ma priorytet', c.tick({ diff: 20, sharp: true, dark: true }).hint === 'dark');
    ok('blur gdy stoi i nieostry', (c.tick({ diff: 1, sharp: false }), c.tick({ diff: 1, sharp: false }).hint === 'blur'));
}
{
    const { c } = fresh();
    c.tick(still); c.tick(still);
    c.result({ expr: 'a' });
    c.reset();
    c.tick(still);
    ok('reset: po resecie czyta', c.tick(still).read === true);
    ok('reset czyści pierwszy odczyt', c.result({ expr: 'a' }).caught === null);
}
{ // spóźniony wynik po reset() jest ignorowany
    const { c } = fresh();
    c.tick(still); ok('tick → read', c.tick(still).read === true);
    c.reset();
    ok('spóźniony wynik po reset ignorowany', c.result({ expr: 'a' }).caught === null);
    c.tick(still); c.tick(still); c.result({ expr: 'b' });
    c.tick(still); const r = c.result({ expr: 'b' });
    ok('po resecie nowa para łapie', !!r.caught && r.caught.expr === 'b', r);
}
{ // zgodne, ale oba niepewne → uncertain
    const { c } = fresh();
    c.tick(still); c.tick(still); c.result({ expr: 'a', uncertain: true, check: 'k' });
    c.tick(still); const r = c.result({ expr: 'a', uncertain: true, cut: true });
    ok('oba niepewne → uncertain, cut, check', !!r.caught && r.caught.uncertain === true && r.caught.cut === true && r.caught.check === 'k', r);
}
{ // seria niezgodnych: wygrywa wcześniejszy pewny odczyt
    const { c } = fresh();
    const seq = [{ expr: 'a' }, { expr: 'b', uncertain: true }, { expr: 'c', uncertain: true }, { expr: 'd', uncertain: true }];
    let last = { caught: null };
    c.tick(still);
    for (const r of seq) { c.tick(still); last = c.result(r); }
    ok('najlepszy odczyt serii', !!last.caught && last.caught.expr === 'a' && last.caught.uncertain === true, last);
}

{ // chooseCrop: średnia tylko gdy nie rozmywa
    const sc = (im) => { let t = 0; for (let i = 4; i < im.data.length; i += 4) t += (im.data[i] - im.data[i - 4]) ** 2; return t; }; // kwadrat różnic: rozmycie obniża
    const strip = (shift) => { const d = new Uint8ClampedArray(64 * 4).fill(255); for (let x = 20; x < 24; x++) { const o = (x + shift) * 4; d[o] = d[o + 1] = d[o + 2] = 0; } return { data: d, width: 64, height: 1 }; };
    const ent = (ims) => ims.map((img) => ({ img, score: sc(img) }));
    const eq = ent([strip(0), strip(0), strip(0)]);
    ok('chooseCrop równe klatki → średnia', A.chooseCrop(eq, true, sc) !== eq[0].img);
    const sh = ent([strip(0), strip(0), strip(3)]);
    ok('chooseCrop przesunięta o 3 px → najostrzejszy', sh.some((e) => e.img === A.chooseCrop(sh, true, sc)));
    const sh2 = ent([strip(0), strip(0), strip(3)]);
    ok('chooseCrop bez zgody na średnią → najostrzejszy', sh2.some((e) => e.img === A.chooseCrop(sh2, false, sc)));
    // wysłane wpisy nie wracają: dwa kolejne wybory z rosnącego bufora to różne obrazy
    const buf = ent([strip(0)]);
    const c1 = A.chooseCrop(buf, false, sc);
    ok('chooseCrop: bez nowych wpisów → null (nie czytaj ponownie)', A.chooseCrop(buf, false, sc) === null);
    buf.push(...ent([strip(0)]));
    const c2 = A.chooseCrop(buf, false, sc);
    ok('chooseCrop: nowy wpis → inny obraz niż poprzednio', c2 && c2 !== c1 && c2 === buf[1].img);
    const b2 = ent([strip(0), strip(0)]);
    const a1 = A.chooseCrop(b2, true, sc);
    ok('chooseCrop: średnia oznacza cały bufor jako wysłany', b2.every((e) => e.sent) && A.chooseCrop(b2, true, sc) === null);
    b2.push(...ent([strip(0)]));
    const a2 = A.chooseCrop(b2, true, sc);
    ok('chooseCrop: świeża średnia po nowym wpisie to nowy obraz', a2 && a2 !== a1);
}

// thumbCorr: czy zdjęcie z takePhoto pokazuje to samo co klatka podglądu (inna jasność nie przeszkadza, przesunięcie tak)
{
    const W = 32, H = 32, scene = (dx, gain, off) => { const t = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = off + gain * ((x - dx >= 10 && x - dx < 22 && y >= 12 && y < 20) ? 0 : 200);
        return t; };
    const a = scene(0, 1, 30);
    ok('thumbCorr: ta sama scena jaśniej/ciemniej ~1', A.thumbCorr(a, scene(0, 0.7, 60)) > 0.99, A.thumbCorr(a, scene(0, 0.7, 60)));
    ok('thumbCorr: przesunięta scena < PHOTO_MATCH', A.thumbCorr(a, scene(9, 1, 30)) < A.PHOTO_MATCH, A.thumbCorr(a, scene(9, 1, 30)));
    ok('thumbCorr: pusta (płaska) miniatura = 0', A.thumbCorr(new Float32Array(W * H).fill(200), a) === 0);
}

console.log(fail ? `❌ scanner-auto: ${fail} błędów (${pass} OK)` : `✅ scanner-auto: ${pass} OK`);
process.exit(fail ? 1 : 0);
