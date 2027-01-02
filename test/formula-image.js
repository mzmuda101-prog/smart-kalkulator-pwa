// Obróbka zdjęcia wzoru i dekodowanie tokenów (js/formula-image.js).
// Uruchom: node test/formula-image.js
'use strict';
const fs = require('fs');
const cpuMs = require('./_cpu-ms');
const zlib = require('zlib');
const path = require('path');
const root = path.join(__dirname, '..');
const F = require(path.join(root, 'js', 'formula-image.js'));
const { isWasmReady, releaseWasm, blurScore, BLUR_MIN, inkBlur, weakSuspect, WEAK_BLUR, WEAK_HARD, whitenBackground, cleanPaper, deskew, trimEdgeBlobs, keepCentralLine, lineCandidates, toTensor, decodeTokens, findFormulaAt, edgeCut, findAllFormulas, detectFormulaAt, detectAllFormulas, cutLabel, stripLeftLabel, stripLeadingNumLabel, inkBox } = F;
const vocab = require(path.join(root, 'models', 'formulanet-s', 'vocab.json'));

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
function blank(w, h, v = 255) { return { data: new Uint8ClampedArray(w * h * 4).fill(v), width: w, height: h }; }
function rect(img, x0, y0, rw, rh, v = 0) {
    for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) {
        const i = (y * img.width + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
}
const px = (img, x, y) => img.data[(y * img.width + x) * 4];


/** Kartka w kratkę jak w zgłoszeniach 2026-12-12: szaro-fioletowe kreski 3 px co 40 px, lekki przechył, blade przerwy,
 * dwie linijki „tuszu” między kreskami. */
function gridPage() {
    const w = 640, h = 400, im = { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const gy = (y + Math.floor(x / 120)) % 40, gx = (x + Math.floor(y / 150)) % 40;
        if ((gy < 3 && x % 97 > 5) || (gx < 3 && y % 89 > 6)) { const i = (y * w + x) * 4; im.data[i] = 166 + (x % 5); im.data[i + 1] = 156; im.data[i + 2] = 182; }
    }
    const ink = (x0, y0, bw, bh) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * w + x) * 4; im.data[i] = 20; im.data[i + 1] = 25; im.data[i + 2] = 90; } };
    for (let x = 90; x < 520; x += 34) ink(x, 92, 22, 46); // linijka 1
    for (let x = 90; x < 470; x += 34) ink(x, 252, 22, 46); // linijka 2
    return im;
}

// kratka w dowolnym kolorze (maska tuszu): szaro-fioletowa kratka sklejała linijki w jedną ramkę (zgłoszenia 2026-12-12)
{
    const g = whitenBackground(gridPage());
    const c = lineCandidates(g, 0.28);
    ok('szara kratka: lineCandidates rozdziela 2 linijki', c.length === 2, c.length);
    const f = findFormulaAt(g, 300, 270);
    ok('szara kratka: stuknięcie bierze jedną linijkę, nie stronę', !!f && f.y > 200 && f.h < 90, f);
    // bez kratki jasna, cienka kreska ułamka (rozmyte zdjęcie ekranu, klatka 47) zostaje i łączy licznik z mianownikiem
    const fr = { data: new Uint8ClampedArray(500 * 200 * 4).fill(255), width: 500, height: 200 };
    const box = (x0, y0, bw, bh, v) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * 500 + x) * 4; fr.data[i] = fr.data[i + 1] = fr.data[i + 2] = v; } };
    box(230, 40, 30, 45, 10); box(60, 98, 400, 2, 170); for (let x = 70; x < 450; x += 40) box(x, 110, 26, 45, 10);
    const ff = findFormulaAt(fr, 245, 60);
    ok('bez kratki: jasna kreska ułamka łączy licznik z mianownikiem', !!ff && ff.y <= 40 && ff.y + ff.h >= 150, ff);
}

// trimEdgeBlobs
{
    const im = blank(100, 40); rect(im, 20, 0, 10, 5); rect(im, 60, 15, 10, 10);
    const r = trimEdgeBlobs(im);
    ok('trim: górna plama wybielona', px(r, 25, 2) === 255, px(r, 25, 2));
    ok('trim: środkowa zostaje', px(r, 65, 20) === 0, px(r, 65, 20));
    ok('trim: wejście bez zmian', px(im, 25, 2) === 0);
    // ciasna ramka: wykładnik dotyka górnej krawędzi obok nawiasu (bez pustego pasa) — zostaje
    const t = blank(100, 40); rect(t, 10, 0, 4, 40); rect(t, 20, 15, 40, 10); rect(t, 64, 0, 8, 8);
    const rt = trimEdgeBlobs(t);
    ok('trim: wykładnik przy krawędzi zostaje', px(rt, 66, 2) === 0, px(rt, 66, 2));
    // ciasna ramka: wysoki pas przy krawędzi (licznik) nie jest skrawkiem — zostaje
    const n = blank(100, 40); rect(n, 40, 0, 10, 14); rect(n, 20, 22, 60, 3); rect(n, 40, 30, 10, 10);
    ok('trim: licznik zostaje', px(trimEdgeBlobs(n), 45, 5) === 0);
    const inkLeft = (r) => { let c = 0; for (let i = 0; i < r.data.length; i += 4) if (r.data[i] < 128) c++; return c; };
    // skrawek u góry + pas + wzór dotykający dołu (oba <= 25%): obie strony wyglądają na skrawek — wzór (wyższy) zostaje
    const a = blank(300, 80); rect(a, 20, 0, 200, 8); rect(a, 30, 64, 240, 16);
    const ra = trimEdgeBlobs(a);
    ok('trim: skrawek góra + wzór przy dole — wzór zostaje', px(ra, 100, 70) === 0 && px(ra, 100, 4) === 255, [px(ra, 100, 70), px(ra, 100, 4), inkLeft(ra)]);
    // lustrzanie: wzór przy górze, skrawek u dołu
    const b = blank(300, 80); rect(b, 30, 0, 240, 16); rect(b, 20, 72, 200, 8);
    const rb = trimEdgeBlobs(b);
    ok('trim: wzór przy górze + skrawek u dołu — wzór zostaje', px(rb, 100, 8) === 0 && px(rb, 100, 76) === 255, [px(rb, 100, 8), px(rb, 100, 76)]);
    // równe pasy: nie wiadomo, który jest wzorem — nic nie znika
    const e = blank(300, 80); rect(e, 20, 0, 200, 10); rect(e, 20, 70, 200, 10);
    ok('trim: równe pasy — bez cięcia', inkLeft(trimEdgeBlobs(e)) === inkLeft(e));
    // skrawki u góry i u dołu, wzór w środku: oba cięcia
    const c = blank(300, 80); rect(c, 20, 0, 200, 6); rect(c, 30, 25, 240, 30); rect(c, 20, 74, 200, 6);
    const rc = trimEdgeBlobs(c);
    ok('trim: skrawki góra i dół, wzór w środku', px(rc, 100, 3) === 255 && px(rc, 100, 77) === 255 && px(rc, 100, 40) === 0, [px(rc, 100, 3), px(rc, 100, 77), px(rc, 100, 40)]);
}

// keepCentralLine: dwa wzory w ramce → zostaje środkowy; ułamek (przerwy 3 px) się nie rozpada
{
    const ink = (r, y0, y1) => { let c = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < r.width; x++) if (r.data[(y * r.width + x) * 4] < 128) c++; return c; };
    const two = blank(300, 150); rect(two, 20, 10, 250, 38); rect(two, 20, 66, 260, 50);
    const rt = keepCentralLine(two);
    ok('środek: sąsiad nad wzorem znika', ink(rt, 0, 50) === 0 && ink(rt, 66, 116) > 0, [ink(rt, 0, 50), ink(rt, 66, 116)]);
    const fr = blank(200, 70); rect(fr, 80, 5, 40, 25); rect(fr, 60, 33, 80, 2); rect(fr, 80, 38, 40, 25);
    ok('środek: sam ułamek zostaje cały', ink(keepCentralLine(fr), 0, 70) === ink(fr, 0, 70));
    const one = blank(200, 60); rect(one, 10, 10, 180, 40);
    ok('środek: jeden wzór bez zmian', keepCentralLine(one) === one);
    // mały skrawek w środku nie wygrywa z wzorem obok
    const sc = blank(300, 160); rect(sc, 20, 72, 30, 8); rect(sc, 20, 100, 260, 50);
    const rs = keepCentralLine(sc);
    ok('środek: skrawek nie wygrywa', ink(rs, 100, 150) > 0 && ink(rs, 70, 82) === 0, [ink(rs, 100, 150), ink(rs, 70, 82)]);
    // zgłoszenie 2026-11-29: ramka na nagłówku, wzorze i skrawku — kandydaci od środka, każdy z jedną linią (worker próbuje po kolei)
    const three = blank(300, 180); rect(three, 20, 5, 200, 30); rect(three, 20, 60, 220, 30); rect(three, 20, 120, 260, 50);
    const cs = lineCandidates(three);
    ok('kandydaci: trzy linie, środkowa pierwsza', cs.length === 3 && ink(cs[0], 60, 90) > 0 && ink(cs[0], 120, 170) === 0, cs.length);
    ok('kandydaci: każdy z jedną linią', cs.every((c) => [[5, 35], [60, 90], [120, 170]].filter(([a, b]) => ink(c, a, b) > 0).length === 1));
    ok('kandydaci: keepCentralLine = pierwszy', ink(keepCentralLine(three), 0, 180) === ink(cs[0], 0, 180));
    ok('kandydaci: jedna linia = sam obraz', lineCandidates(one).length === 1 && lineCandidates(one)[0] === one);
    // zgłoszenie 2026-12-11 (zdjęcie z daleka: dwie linie w jednej ramce, krzyżyk na górnej, a dolna wyższa/bliżej środka):
    // lineCandidates(img, aimY) musi wybrać jako pierwszą linię spod krzyżyka, a nie środek kadru
    const stacked = blank(300, 140);
    rect(stacked, 20, 10, 220, 32); // górna linia [10, 42)
    rect(stacked, 20, 62, 240, 60); // dolna linia [62, 122) — wyższa i bliżej h/2=70
    const topPick = lineCandidates(stacked, 0.2);
    const botPick = lineCandidates(stacked, 0.7);
    ok('kandydaci(aimY=0.2): krzyżyk na górnej linii → wygrywa górna mimo wyższej dolnej', topPick.length === 2 && ink(topPick[0], 10, 42) > 0 && ink(topPick[0], 62, 122) === 0);
    ok('kandydaci(aimY=0.7): krzyżyk na dolnej linii → wygrywa dolna', botPick.length === 2 && ink(botPick[0], 62, 122) > 0 && ink(botPick[0], 10, 42) === 0);
}

// whitenBackground: szare tło z gradientem (zdjęcie ekranu / kartki w pokoju) → białe, kreski zostają ciemne
{
    const im = blank(300, 90);
    for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
        const i = (y * 300 + x) * 4, v = 115 + 64 * x / 299; // 0,45 → 0,7 jasności od lewej do prawej
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
    }
    for (const x0 of [30, 120, 210]) { rect(im, x0, 30, 40, 4, 20); rect(im, x0 + 18, 15, 4, 40, 20); } // trzy „plusy”
    const r = whitenBackground(im);
    const bgv = []; let inkMax = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
        const v = px(r, x, y), stroke = [30, 120, 210].some(x0 => (y >= 30 && y < 34 && x >= x0 && x < x0 + 40) || (x >= x0 + 18 && x < x0 + 22 && y >= 15 && y < 55));
        const nearStroke = [30, 120, 210].some(x0 => x >= x0 - 3 && x < x0 + 43 && y >= 12 && y < 58);
        if (stroke) inkMax = Math.max(inkMax, v); else if (!nearStroke) bgv.push(v);
    }
    ok('whiten: tło >= 240', Math.min(...bgv) >= 240, Math.min(...bgv));
    ok('whiten: kreski <= 60', inkMax <= 60, inkMax);
    // ciemny motyw: #121212 z białymi kreskami → negatyw, białe tło, ciemne kreski
    const dk = blank(300, 90, 0x12); for (let i = 3; i < dk.data.length; i += 4) dk.data[i] = 255;
    for (const x0 of [30, 120, 210]) { rect(dk, x0, 30, 40, 4, 255); rect(dk, x0 + 18, 15, 4, 40, 255); }
    const rd = whitenBackground(dk);
    let dBg = 255, dInk = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
        const v = px(rd, x, y), stroke = [30, 120, 210].some(x0 => (y >= 30 && y < 34 && x >= x0 && x < x0 + 40) || (x >= x0 + 18 && x < x0 + 22 && y >= 15 && y < 55));
        if (stroke) dInk = Math.max(dInk, v); else dBg = Math.min(dBg, v);
    }
    ok('whiten: ciemny motyw — tło >= 240', dBg >= 240, dBg);
    ok('whiten: ciemny motyw — kreski <= 60', dInk <= 60, dInk);
    // ciemne zdjęcie kartki (~95) z ciemnym tuszem (~20): BEZ negatywu, potem kartka >= 240, tusz <= 60
    const dim = blank(300, 90, 95); for (let i = 3; i < dim.data.length; i += 4) dim.data[i] = 255;
    for (const x0 of [30, 120, 210]) { rect(dim, x0, 30, 40, 4, 20); rect(dim, x0 + 18, 15, 4, 40, 20); }
    const rm = whitenBackground(dim);
    let mBg = 255, mInk = 0;
    for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
        const v = px(rm, x, y), stroke = [30, 120, 210].some(x0 => (y >= 30 && y < 34 && x >= x0 && x < x0 + 40) || (x >= x0 + 18 && x < x0 + 22 && y >= 15 && y < 55));
        if (stroke) mInk = Math.max(mInk, v); else mBg = Math.min(mBg, v);
    }
    ok('whiten: ciemna kartka — bez negatywu, tło >= 240', mBg >= 240, mBg);
    ok('whiten: ciemna kartka — tusz <= 60', mInk <= 60, mInk);
    // gęsty tusz (40% powierzchni) na szarym tle ~100 (mediana < 110): bez negatywu — tusz zostaje ciemniejszy od tła.
    // Tusz > 50% to już mediana w tuszu: statystycznie to samo co jasne kreski na ciemnym — tego nie rozstrzygamy.
    const dense = blank(120, 60, 100); for (let i = 3; i < dense.data.length; i += 4) dense.data[i] = 255;
    for (let x = 0; x < 120; x += 5) rect(dense, x, 0, 2, 60, 30);
    const rn = whitenBackground(dense);
    ok('whiten: gęsty tusz — bez negatywu', px(rn, 1, 30) < px(rn, 3, 30), [px(rn, 1, 30), px(rn, 3, 30)]);
    const clean = blank(200, 60); rect(clean, 20, 20, 100, 10, 0);
    const rc = whitenBackground(clean);
    ok('whiten: czysty skan bez zmian', rc.data.every((v, i) => v === clean.data[i]));
    ok('whiten: wejście bez zmian', px(im, 0, 0) === 115);
}

// toTensor
{
    const im = blank(768, 192); rect(im, 100, 50, 300, 90);
    const t = toTensor(im);
    ok('tensor: długość', t.length === 147456, t.length);
    ok('tensor: róg = czarne pole', Math.abs(t[0] - (0 - 0.7931) / 0.1738) < 1e-5, t[0]);
    const im2 = blank(60, 60); rect(im2, 10, 10, 40, 40);
    rect(im2, 25, 25, 2, 2, 255);
    const t2 = toTensor(im2);
    ok('tensor: jasny piksel', t2.some(v => Math.abs(v - (1 - 0.7931) / 0.1738) < 1e-3));
}

// kolor: wagi szarości jak w run.py (R*0.114 + G*0.587 + B*0.299 po normalizacji)
{
    const im = blank(60, 60); rect(im, 10, 10, 40, 40);
    for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) { const i = (y * 60 + x) * 4; im.data[i] = 200; im.data[i + 1] = 200; im.data[i + 2] = 40; }
    const want = ((0.114 * 200 + 0.587 * 200 + 0.299 * 40) / 255 - 0.7931) / 0.1738;
    const t = toTensor(im);
    ok('tensor: kolor wg wag run.py', t.some(v => Math.abs(v - want) < 0.03), want);
}

// decodeTokens
{
    const s = decodeTokens([0, 0, 82, 2646, 2, 99], vocab);
    ok('decode: zaczyna od \\operatorname', s.startsWith('\\operatorname'), s);
    ok('decode: ucina przed eos (bez „m”)', s === '\\operatorname', s);
    ok('decode: BigInt64Array', decodeTokens(BigInt64Array.from([0n, 0n, 82n, 2646n, 2n, 99n]), vocab) === s);
    ok('decode: Ġ → spacja', decodeTokens([243], vocab) === ' ', decodeTokens([243], vocab));
}

// parytet z Pythonem (lokalne fixtury poza gitem)
{
    const dir = path.join(__dirname, 'fixtures-local', 'tensors');
    if (!fs.existsSync(dir)) console.log('  (pomijam parytet z Pythonem: brak test/fixtures-local/tensors — scripts/formula-onnx/dump-tensors.py)');
    else for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.rgba')).sort()) {
        const id = f.slice(0, -5), meta = JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'));
        const rgba = fs.readFileSync(path.join(dir, f));
        const ref = new Float32Array(fs.readFileSync(path.join(dir, id + '.bin')).buffer.slice(0));
        const t = toTensor({ data: new Uint8ClampedArray(rgba), width: meta.width, height: meta.height });
        let sum = 0; for (let i = 0; i < ref.length; i++) sum += Math.abs(t[i] - ref[i]);
        const mean = sum / ref.length;
        console.log('  parytet', id, 'średnia |Δ| =', mean.toFixed(5));
        ok('parytet ' + id, mean < 0.02, mean);
    }
}
// blurScore: frac.png ostry vs rozmyty Gaussem sigma=3 (PNG dekodowany tu, bez bibliotek)
{
function png(buf){let p=8,idat=[],w,h;while(p<buf.length){const l=buf.readUInt32BE(p),t=buf.toString('ascii',p+4,p+8);if(t==='IHDR'){w=buf.readUInt32BE(p+8);h=buf.readUInt32BE(p+12);}if(t==='IDAT')idat.push(buf.slice(p+8,p+8+l));p+=12+l;}
const raw=zlib.inflateSync(Buffer.concat(idat)),bp=4,st=w*bp,out=Buffer.alloc(h*st);
for(let y=0;y<h;y++){const f=raw[y*(st+1)];for(let x=0;x<st;x++){const v=raw[y*(st+1)+1+x],a=x>=bp?out[y*st+x-bp]:0,b=y?out[(y-1)*st+x]:0,c=x>=bp&&y?out[(y-1)*st+x-bp]:0;let r=f===0?v:f===1?v+a:f===2?v+b:f===3?v+((a+b)>>1):v+(()=>{const pp=a+b-c,pa=Math.abs(pp-a),pb=Math.abs(pp-b),pc=Math.abs(pp-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c})();out[y*st+x]=r&255;}}
return{data:new Uint8ClampedArray(out),width:w,height:h};}
function blur(im,s){const r=Math.ceil(3*s),k=[];let t=0;for(let i=-r;i<=r;i++){const v=Math.exp(-i*i/(2*s*s));k.push(v);t+=v;}
const {width:w,height:h}=im;let src=Float64Array.from(im.data),tmp=new Float64Array(src.length);
for(const dir of [0,1]){for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<4;c++){let a=0;for(let i=-r;i<=r;i++){const xx=dir?x:Math.min(w-1,Math.max(0,x+i)),yy=dir?Math.min(h-1,Math.max(0,y+i)):y;a+=k[i+r]*src[(yy*w+xx)*4+c];}tmp[(y*w+x)*4+c]=a/t;}[src,tmp]=[tmp,src];}
return{data:new Uint8ClampedArray(src),width:w,height:h};}
    // prawdziwe klatki z telefonu (2026-12-06b, nr 39 i 52): gruba kreska ułamka 4–11 px przy „=”, przerwy 4–11 px — v1.07.94
    // dawał sam licznik / sam mianownik (h ≈ 47–61); ramka ma objąć cały ułamek (h ≈ 112–118)
    for (const [name, px, py] of [['klatka39-ulamek', 184, 110], ['klatka52-ulamek', 324, 110]]) {
        const fr = png(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', name + '.png')));
        const r = findFormulaAt(cleanPaper(whitenBackground(fr)), px, py);
        ok(`findFormulaAt(${name}): cały ułamek, nie sam licznik/mianownik`, !!r && r.y <= 65 && r.h >= 100 && r.h <= 130, r);
    }
    // klatka 47: pod wzorem (g) czarna ramka ekranu i tkanina — pełne ciemne plamy nie są tuszem; v1.07.96 brał wszystko do dołu
    {
        const fr = png(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', 'klatka47-ramka-ekranu.png')));
        const r = findFormulaAt(cleanPaper(whitenBackground(fr)), 324, 80);
        ok('findFormulaAt(klatka47-ramka-ekranu): sam wzór, bez ramki ekranu i tkaniny', !!r && r.y >= 40 && r.y + r.h <= 170 && r.h >= 80, r);
        // ścieżka apki (złączony potok z cięciem kontrastu): blade kreski ułamka ze zdjęcia ekranu to nie kratka — zostają
        const a = detectFormulaAt(fr, 324, 80);
        ok('detectFormulaAt(klatka47): cały ułamek, kreski ułamka nie znikają jak kratka', !!a && a.y >= 40 && a.y + a.h <= 170 && a.h >= 80 && a.w >= 500, a);
    }
    for (const [name, px, py] of [['klatka39-ulamek', 184, 110], ['klatka52-ulamek', 324, 110]]) {
        const r = detectFormulaAt(png(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', name + '.png'))), px, py);
        ok(`detectFormulaAt(${name}): cały ułamek`, !!r && r.y <= 65 && r.h >= 100 && r.h <= 130, r);
    }
    // removeSolid: celownik w środku pełnej plamy (zdjęcie ciemnego ekranu bez negatywu, klatka 23) — plama to tło, zostaje;
    // celownik na tekście obok — plama znika z maski
    {
        const W = 400, H = 300, im = { data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H };
        const box = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ bw, /** @type {number} */ bh) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = (y * W + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 0; } };
        box(150, 170, 120, 100); // pełna ciemna plama
        for (let y = 40; y < 140; y += 12) for (let x = 40; x < 360; x += 16) box(x, y, 12, 3); // dużo cienkich kresek (t = 3)
        const c = cleanPaper(whitenBackground(im)), inBlob = findFormulaAt(c, 210, 220), onText = findFormulaAt(c, 200, 88);
        ok('removeSolid: celownik w plamie — plama zostaje', !!inBlob && inBlob.y + inBlob.h >= 265, inBlob);
        ok('removeSolid: celownik na tekście — bez plamy', !!onText && onText.y + onText.h < 170, onText);
    }
    const im = png(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', 'frac.png')));
    const sharp = blurScore(im), soft = blurScore(blur(im, 3));
    ok('blur: ostry powyżej progu', sharp > BLUR_MIN, sharp);
    ok('blur: sigma=3 poniżej progu', soft < BLUR_MIN, soft);
    ok('blur: duży odstęp', sharp > 10 * soft, [sharp, soft]);
    // warstwa 2: słaby wycinek — ostrość prostokąta tuszu i reguła „sprawdź”
    const half = (/** @type {any} */ m) => { const w = m.width >> 1, h = m.height >> 1, o = blank(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let a = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) a += m.data[((2 * y + dy) * m.width + 2 * x + dx) * 4 + c]; o.data[(y * w + x) * 4 + c] = a / 4; }
        const u = blank(m.width, m.height); // z powrotem do pełnego rozmiaru (jak poziom down2): te same piksele, mniej szczegółów
        for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) for (let c = 0; c < 4; c++) u.data[(y * m.width + x) * 4 + c] = o.data[(Math.min(h - 1, y >> 1) * w + Math.min(w - 1, x >> 1)) * 4 + c];
        return u; };
    const crisp = inkBlur(im), soft2 = inkBlur(blur(im, 2)), soft1 = inkBlur(blur(half(im), 1));
    ok('inkBlur: ostry frac.png powyżej WEAK_BLUR', crisp >= WEAK_BLUR, crisp);
    ok('inkBlur: rozmyty sigma=2 poniżej WEAK_HARD', soft2 < WEAK_HARD, soft2);
    ok('inkBlur: pomniejszony 2x i rozmyty poniżej WEAK_BLUR', soft1 < WEAK_BLUR, soft1);
    ok('weakSuspect: ostry wycinek nigdy', !weakSuspect(crisp, 'lim x→3 (sqrt(x+6)-3)/(x-3)'));
    ok('weakSuspect: słaby z sqrt (∜ czytany jako sqrt)', weakSuspect(WEAK_BLUR - 1, 'lim x→3 (x-3)/(sqrt(x+13)-2)'));
    ok('weakSuspect: słaby bez sqrt zostaje pewny', !weakSuspect(WEAK_BLUR - 1, 'lim n→∞ (2n+1)/(6n+5)'));
    ok('weakSuspect: bardzo rozmyty — każdy odczyt', weakSuspect(WEAK_HARD - 1, 'lim n→∞ (2n+1)/(6n+5)'));
    ok('weakSuspect: ostre zdjęcie z aparatu z sqrt (~900) nie jest słabe', !weakSuspect(900, 'lim n→∞ (n-sqrt(n^2+6n))'));
    // wzory z fixtures: rozmyte sigma=1,5 po powiększeniu 2x = bardzo słabe; wszystkie ostre (w tym power.png) — nie słabe.
    const up2 = (/** @type {any} */ m) => { const W = m.width * 2, H = m.height * 2, o = blank(W, H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const fx = Math.min(m.width - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(m.height - 1, Math.max(0, (y + 0.5) / 2 - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(m.width - 1, x0 + 1), y1 = Math.min(m.height - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
            for (let c = 0; c < 3; c++) { const p = (/** @type {number} */ xx, /** @type {number} */ yy) => m.data[(yy * m.width + xx) * 4 + c]; o.data[(y * W + x) * 4 + c] = (p(x0, y0) * (1 - ax) + p(x1, y0) * ax) * (1 - ay) + (p(x0, y1) * (1 - ax) + p(x1, y1) * ax) * ay; } }
        return o; };
    for (const n of ['frac', 'power', 'sqrt-lim']) {
        const f = png(fs.readFileSync(path.join(root, 'test', 'fixtures', 'formulas', n + '.png'))), b2 = inkBlur(blur(up2(f), 1.5));
        ok(`inkBlur ${n}: 2x + rozmycie sigma=1,5 poniżej WEAK_HARD`, b2 < WEAK_HARD, b2);
        ok(`inkBlur ${n}: ostry, natywny — nie słaby`, inkBlur(f) >= WEAK_BLUR, inkBlur(f));
    }
}

// ── stuknij we wzór (spec 2026-11-30-skaner-stuknij-i-zoom): prostokąt wzoru wokół punktu ──
{
    // wzór: „lim” (z indeksem pod spodem) + ułamek (licznik, kreska, mianownik); etykieta „(a)” 30 px w lewo
    const formula = (im, y0) => {
        rect(im, 80, y0 + 14, 26, 12); rect(im, 82, y0 + 29, 22, 7);          // lim, n→∞
        rect(im, 150, y0, 120, 14); rect(im, 112, y0 + 19, 190, 2); rect(im, 125, y0 + 26, 170, 14); // licznik, kreska, mianownik
        rect(im, 40, y0 + 15, 10, 10);                                          // etykieta
    };
    const page = (gap) => { const im = blank(400, 3 * 40 + 2 * gap + 40); [0, 1, 2].forEach((k) => formula(im, 20 + k * (40 + gap))); return im; };
    for (const gap of [24, 7]) {
        const im = page(gap), y1 = 20 + 40 + gap, mid = y1 + 20;
        const r = findFormulaAt(im, 200, mid);
        const inside = r && r.x <= 80 && r.x + r.w >= 302 && r.y <= y1 && r.y + r.h >= y1 + 40;
        ok(`stuk: środkowy wzór w całości (przerwa ${gap})`, !!inside, r);
        ok(`stuk: bez sąsiadów (przerwa ${gap})`, !!r && r.y > y1 - gap && r.y + r.h < y1 + 40 + gap, r);
        ok(`stuk: daleka etykieta (30 px przy wzorze 40 px) odcięta (przerwa ${gap})`, !!r && r.x > 50, r);
        const l = findFormulaAt(im, 95, mid), p = findFormulaAt(im, 280, y1 + 33);
        const same = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 2);
        ok(`stuk: lewa i prawa część = ten sam prostokąt (przerwa ${gap})`, same(r, l) && same(r, p), [r, l, p]);
        const all = findAllFormulas(im);
        const big = all.filter((q) => q.w > 100);
        ok(`wszystkie: 3 wzory od góry (przerwa ${gap})`, big.length === 3 && big[0].y < big[1].y && big[1].y < big[2].y && big.every((q) => q.x > 50), all);
    }
    const lab = cutLabel({ x: 37, y: 81, w: 268, h: 46 }, [[38, 95, 52, 108, '(f)'], [80, 90, 110, 100, 'lim'], [10, 10, 60, 20, 'Zadania']]);
    ok('etykieta z warstwy tekstu odcięta', lab.x === 53 && lab.x + lab.w === 305 && lab.y === 81, lab);
    ok('bez etykiety — prostokąt bez zmian', cutLabel({ x: 37, y: 81, w: 268, h: 46 }, [[80, 90, 110, 100, 'lim']]).x === 37);
    const im = page(24);
    ok('stuk: puste miejsce z dala od tuszu = null', findFormulaAt(im, 380, 10) === null, findFormulaAt(im, 380, 10));
    const gapY = 20 + 40 + 16; // w przerwie, bliżej drugiego wzoru (zaczyna się na 84)
    const g = findFormulaAt(im, 200, gapY);
    ok('stuk: w przerwie — najbliższy wzór', !!g && g.y <= 84 && g.y + g.h >= 124 && g.y > 50, g);
}

// ── kilka wzorów w linii z ułamkami (podręcznik 2026-12-14: „dy/dz = 3z²,  dz/dx = −sin x”): przerwa ~0,5 wysokości ──
{
    const frac = (im, x) => { rect(im, x, 20, 40, 22); rect(im, x - 4, 46, 48, 3); rect(im, x, 53, 40, 22); }; // licznik, kreska, mianownik (linia 20–75)
    // dwa wzory: ułamek + „= 3z²” | przerwa 30 px (0,55 lh) | ułamek + „= −sin x”; mark = znak tuż przed przerwą
    const line = (/** @type {'comma'|'dot'|'crumb'|'none'} */ mark) => {
        const im = blank(420, 100);
        frac(im, 20); rect(im, 70, 40, 14, 3); rect(im, 70, 50, 14, 3); rect(im, 92, 36, mark === 'none' ? 49 : 40, 20); // „= 3z²” (bez znaku: do samej przerwy)
        if (mark === 'comma') rect(im, 136, 50, 5, 8); // przecinek: mały, wyższy niż szeroki, przy linii bazowej
        if (mark === 'dot') rect(im, 136, 44, 5, 5); // kropka mnożenia „·” (okrągła)
        if (mark === 'crumb') rect(im, 136, 46, 2, 4); // okruch litery na słabym zdjęciu (podręcznik s21: kawałek „x” 2×4 px)
        frac(im, 174); rect(im, 224, 40, 14, 3); rect(im, 224, 50, 14, 3); rect(im, 246, 36, 80, 20); // drugi wzór
        return im;
    };
    const L = line('comma'), a = findFormulaAt(L, 40, 47), b = findFormulaAt(L, 280, 47);
    ok('przecinek + przerwa 0,5 lh: lewy wzór bez prawego', !!a && a.x + a.w < 160, a);
    ok('przecinek + przerwa 0,5 lh: prawy wzór bez lewego', !!b && b.x > 140 && b.x + b.w >= 322, b);
    ok('przecinek: podpowiedzi = dwa wzory', findAllFormulas(L).length === 2, findAllFormulas(L));
    for (const mark of /** @type {const} */ (['dot', 'crumb', 'none'])) {
        const r = findFormulaAt(line(mark), 40, 47);
        ok(`bez przecinka (${mark}): ta sama przerwa nie rozcina linii`, !!r && r.x <= 20 && r.x + r.w >= 322, r);
    }
}

// ── trudne warunki: mocny cień (whitenBackground) i usuwanie kratki/kropek (cleanPaper) ──
{
    // mocny cień: lewa połowa jasność 105, prawa 240 — tło po obu stronach ma być >= 235, tusz <= 60
    const sh = blank(300, 90);
    for (let y = 0; y < 90; y++) for (let x = 0; x < 300; x++) {
        const i = (y * 300 + x) * 4, v = x < 150 ? 105 : 240;
        sh.data[i] = sh.data[i + 1] = sh.data[i + 2] = v;
    }
    rect(sh, 30, 35, 60, 6, 15); rect(sh, 190, 35, 60, 6, 20);
    const rs = whitenBackground(sh);
    ok('whiten cień: tło w cieniu >= 235', px(rs, 120, 15) >= 235 && px(rs, 60, 70) >= 235, [px(rs, 120, 15), px(rs, 60, 70)]);
    ok('whiten cień: tło w świetle >= 235', px(rs, 200, 15) >= 235, px(rs, 200, 15));
    ok('whiten cień: tusz w cieniu <= 60', px(rs, 50, 37) <= 60, px(rs, 50, 37));

    ok('cleanPaper istnieje', typeof cleanPaper === 'function');
    if (typeof cleanPaper === 'function') {
        // czysty czarno-biały wzór: bajt w bajt bez zmian
        const bw = blank(200, 60); rect(bw, 20, 20, 100, 8, 0);
        const cbw = cleanPaper(bw);
        ok('cleanPaper: czysty biało-czarny bez zmian', cbw.data.every((v, i) => v === bw.data[i]));

        // niebieska kratka (170,200,235) + czarny tusz + ciemnoniebieski długopis (20,40,140)
        const gr = blank(200, 80);
        for (let y = 0; y < 80; y += 20) for (let x = 0; x < 200; x++) { const i = (y * 200 + x) * 4; gr.data[i] = 170; gr.data[i + 1] = 200; gr.data[i + 2] = 235; }
        for (let x = 0; x < 200; x += 20) for (let y = 0; y < 80; y++) { const i = (y * 200 + x) * 4; gr.data[i] = 170; gr.data[i + 1] = 200; gr.data[i + 2] = 235; }
        rect(gr, 30, 30, 50, 6, 10); // czarny tusz
        for (let y = 30; y < 36; y++) for (let x = 110; x < 160; x++) { const i = (y * 200 + x) * 4; gr.data[i] = 20; gr.data[i + 1] = 40; gr.data[i + 2] = 140; } // ciemnoniebieski długopis
        const cgr = cleanPaper(gr);
        ok('cleanPaper: niebieska kratka usunięta', px(cgr, 5, 20) === 255 && px(cgr, 40, 5) === 255, [px(cgr, 5, 20), px(cgr, 40, 5)]);
        ok('cleanPaper: czarny tusz zachowany', px(cgr, 50, 32) <= 20, px(cgr, 50, 32));
        ok('cleanPaper: ciemnoniebieski długopis zachowany', cgr.data[(32 * 200 + 130) * 4] <= 30 && cgr.data[(32 * 200 + 130) * 4 + 2] >= 120, [cgr.data[(32 * 200 + 130) * 4], cgr.data[(32 * 200 + 130) * 4 + 2]]);
        const fg = findFormulaAt(cgr, 50, 32);
        ok('cleanPaper + findFormulaAt: kratka nie skleja całej strony', !!fg && fg.h < 40 && fg.y >= 20 && fg.y + fg.h <= 50, fg);

        // blade kropki tła (~195, 2x2 px) + ciemna kropka mnożenia (2x2 px, jasność 20)
        const dt = blank(200, 80);
        for (let y = 10; y < 80; y += 18) for (let x = 10; x < 200; x += 18) rect(dt, x, y, 2, 2, 195);
        rect(dt, 90, 38, 2, 2, 20); // ciemna kropka mnożenia
        rect(dt, 40, 30, 35, 16, 15); // wzór po lewej
        const cdt = cleanPaper(dt);
        ok('cleanPaper: blade kropki tła usunięte', px(cdt, 10, 10) === 255 && px(cdt, 154, 64) === 255, [px(cdt, 10, 10), px(cdt, 154, 64)]);
        ok('cleanPaper: ciemna kropka mnożenia zachowana', px(cdt, 90, 38) <= 30, px(cdt, 90, 38));
        const fd = findAllFormulas(cdt);
        ok('cleanPaper + findAllFormulas: kropki nie tworzą fałszywych wzorów', fd.length <= 2 && fd.every((r) => r.y >= 24 && r.y + r.h <= 52), fd);

        // ciemny motyw po whitenBackground + cleanPaper
        const dk = blank(200, 60, 0x12); for (let i = 3; i < dk.data.length; i += 4) dk.data[i] = 255;
        rect(dk, 40, 22, 100, 12, 250);
        const cdk = cleanPaper(whitenBackground(dk));
        ok('cleanPaper: ciemny motyw zachowany', px(cdk, 10, 10) >= 240 && px(cdk, 80, 26) <= 60, [px(cdk, 10, 10), px(cdk, 80, 26)]);

        // brak halo na ciągłym lekkim cieniu (tło 225): cleanPaper nie wycina pasów 225, nie tworzy ramek wokół liter
        const sh2 = blank(200, 60, 225); for (let i = 3; i < sh2.data.length; i += 4) sh2.data[i] = 255;
        rect(sh2, 40, 22, 100, 12, 15);
        const csh2 = cleanPaper(sh2);
        ok('cleanPaper: ciągłe szare tło 225 bez halo', px(csh2, 10, 10) === 225 && px(csh2, 39, 22) === 225, [px(csh2, 10, 10), px(csh2, 39, 22)]);

        // pusty papier w kropki (bez żadnego ciemnego tuszu): kropki usunięte, findFormulaAt → null
        const bdot = blank(120, 80);
        for (let y = 10; y < 80; y += 18) for (let x = 10; x < 120; x += 18) rect(bdot, x, y, 2, 2, 195);
        const cbdot = cleanPaper(bdot);
        ok('cleanPaper: pusty papier w kropki → białe i findFormulaAt=null', px(cbdot, 10, 10) === 255 && findFormulaAt(cbdot, 10, 10) === null, [px(cbdot, 10, 10), findFormulaAt(cbdot, 10, 10)]);

        // niebieski długopis (40,80,170) na niebieskiej kratce (170,200,235) PO whitenBackground (bez czarnego tuszu)
        const bgPen = blank(200, 80);
        for (let y = 0; y < 80; y += 20) for (let x = 0; x < 200; x++) { const i = (y * 200 + x) * 4; bgPen.data[i] = 170; bgPen.data[i + 1] = 200; bgPen.data[i + 2] = 235; }
        for (let x = 0; x < 200; x += 20) for (let y = 0; y < 80; y++) { const i = (y * 200 + x) * 4; bgPen.data[i] = 170; bgPen.data[i + 1] = 200; bgPen.data[i + 2] = 235; }
        for (let y = 30; y < 38; y++) for (let x = 40; x < 140; x++) { const i = (y * 200 + x) * 4; bgPen.data[i] = 40; bgPen.data[i + 1] = 80; bgPen.data[i + 2] = 170; }
        const cbgPen = cleanPaper(whitenBackground(bgPen));
        const gPx = (32 * 200 + 80) * 4, gLuma = 0.299 * cbgPen.data[gPx] + 0.587 * cbgPen.data[gPx + 1] + 0.114 * cbgPen.data[gPx + 2];
        ok('whiten + cleanPaper: niebieski długopis na niebieskiej kratce (kratka znika, długopis ciemny)', px(cbgPen, 5, 20) >= 245 && gLuma <= 110, [px(cbgPen, 5, 20), Math.round(gLuma)]);

        // gęsty kafelek z ciemnoniebieskim długopisem (20,40,140): whitenBackground nie zamienia go w jasny cyjan
        const dbTile = blank(120, 30);
        for (let y = 0; y < 30; y++) for (let x = 0; x < 14; x++) { const i = (y * 120 + x) * 4; dbTile.data[i] = 20; dbTile.data[i + 1] = 40; dbTile.data[i + 2] = 140; }
        const rdb = whitenBackground(dbTile);
        const dbi = (15 * 120 + 5) * 4, dbLuma = 0.299 * rdb.data[dbi] + 0.587 * rdb.data[dbi + 1] + 0.114 * rdb.data[dbi + 2];
        ok('whiten: gęsty ciemnoniebieski kafelek nie robi się cyjanem', dbLuma <= 120, [rdb.data[dbi], rdb.data[dbi + 1], rdb.data[dbi + 2]]);

        // czas O(N) na oknie 1000x600
        const big = blank(1000, 600); rect(big, 100, 250, 600, 40, 20);
        const ms = cpuMs(() => cleanPaper(big));
        ok('cleanPaper: szybki O(N) na 1000x600 (< 80 ms)', ms < 80, Math.round(ms));
    }

    // deskew: prostowanie obróconych zdjęć (0° i wąskie bez zmian; ±6° prostowane bez ucinania)
    ok('deskew istnieje', typeof deskew === 'function');
    if (typeof deskew === 'function') {
        const flat = blank(320, 80);
        rect(flat, 30, 14, 240, 12, 10); rect(flat, 20, 38, 280, 3, 10); rect(flat, 35, 50, 230, 12, 10);
        const d0 = deskew(flat);
        ok('deskew: prosty wzór (0°) nietknięty', d0.angle === 0 && d0.img === flat, d0.angle);

        const sq = blank(100, 100);
        for (let t = 0; t < 40; t++) rect(sq, 30 + t, 30 + Math.round(t * 0.1), 3, 40, 10);
        const dsq = deskew(sq);
        ok('deskew: wąski/kwadratowy nietknięty', dsq.angle === 0 && dsq.img === sq, dsq.angle);

        const rotImg = (src, deg) => {
            const rad = deg * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
            const W = src.width + 60, H = src.height + 60, out = blank(W, H);
            const cx = src.width / 2, cy = src.height / 2, ox = W / 2, oy = H / 2;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                const u = x - ox, v = y - oy, sx = Math.round(u * ca + v * sa + cx), sy = Math.round(-u * sa + v * ca + cy);
                if (sx >= 0 && sx < src.width && sy >= 0 && sy < src.height) {
                    const si = (sy * src.width + sx) * 4, di = (y * W + x) * 4;
                    out.data[di] = src.data[si]; out.data[di + 1] = src.data[si + 1]; out.data[di + 2] = src.data[si + 2];
                }
            }
            return out;
        };
        const { inkBox } = require(path.join(root, 'js', 'formula-image.js'));
        for (const deg of [6, -6]) {
            const r = rotImg(flat, deg);
            let d = null;
            const ms = cpuMs(() => { d = deskew(r); });
            ok(`deskew ${deg}°: wykrywa kąt w granicach ±1,2°`, Math.abs(Math.abs(d.angle) - 6) <= 1.2 && Math.sign(d.angle) === Math.sign(deg), d.angle);
            const bBefore = inkBox(r), bAfter = inkBox(d.img);
            ok(`deskew ${deg}°: po wyprostowaniu niższy i nie ucięty`, !!bAfter && bAfter.h < bBefore.h - 10 && bAfter.x > 0 && bAfter.y > 0 && bAfter.x + bAfter.w < d.img.width && bAfter.y + bAfter.h < d.img.height, [bBefore, bAfter]);
            ok(`deskew ${deg}°: szybki (< 50 ms)`, ms < 50, Math.round(ms));
        }
    }
}

// zrzut ekranu z kartą (zgłoszenie 2026-12-01): pionowa krawędź karty nie skleja dwóch wzorów w jeden blok
{
    const im = blank(400, 300);
    rect(im, 100, 60, 200, 20); rect(im, 100, 140, 200, 20); rect(im, 92, 20, 2, 260); // krawędź 6 px od wzoru: bliżej niż przerwa rozdzielająca
    const r = findFormulaAt(im, 200, 150);
    ok('karta: ramka tylko na wzorze pod palcem', r && r.y > 120 && r.y + r.h < 180, r);
    ok('karta: krótka pionowa kreska wzoru (|x|) zostaje', (() => { const q = blank(400, 300); rect(q, 100, 140, 3, 30); rect(q, 110, 145, 80, 20); const b = findFormulaAt(q, 150, 155); return b && b.x <= 100; })());
}
// ciasno złożone zadania (zgłoszenie 2026-12-01): przerwy ~11% między liniami — (e) osobno od skrawków (d) i (f) przy brzegach
{
    const im = blank(300, 122); rect(im, 40, 0, 200, 26); rect(im, 30, 33, 240, 68); rect(im, 140, 109, 10, 13); // przerwy 7 i 8 px przy linii 68 px
    const c = lineCandidates(im);
    ok('ciasno: pierwsza kandydatka to sama środkowa linia', px(c[0], 150, 10) === 255 && px(c[0], 100, 60) === 0 && px(c[0], 145, 115) === 255);
    // licznik „x” nad przechyloną (grubą) kreską ułamka: mały kawałek wewnątrz kadru wraca do ułamka, nie znika
    const r = blank(200, 80); rect(r, 95, 8, 12, 10); rect(r, 40, 24, 130, 12); rect(r, 50, 40, 110, 30);
    const cr = lineCandidates(r);
    ok('rot6: licznik zostaje z ułamkiem', cr.length === 1 && px(cr[0], 100, 12) === 0, cr.length);
    // dwie linie przechylone o ~7° (zgłoszenie 2026-12-01: nagłówek + równanie z ekranu laptopa): przed prostowaniem
    // zachodzą na siebie w pionie i lineCandidates skleja je w 1 blok; po deskew → osobno 2 linie
    const two = blank(420, 120); rect(two, 20, 18, 380, 20, 10); rect(two, 20, 74, 150, 20, 10);
    const rad = 7 * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
    const W = 460, H = 170, til = blank(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = x - W / 2, v = y - H / 2, sx = Math.round(u * ca + v * sa + two.width / 2), sy = Math.round(-u * sa + v * ca + two.height / 2);
        if (sx >= 0 && sx < two.width && sy >= 0 && sy < two.height) {
            const si = (sy * two.width + sx) * 4, di = (y * W + x) * 4;
            til.data[di] = two.data[si]; til.data[di + 1] = two.data[si + 1]; til.data[di + 2] = two.data[si + 2];
        }
    }
    const beforeDeskew = lineCandidates(til);
    const afterDeskew = lineCandidates(deskew(til).img);
    ok('przechylone 2 linie: przed deskew sklejone, po deskew osobno', beforeDeskew.length === 1 && afterDeskew.length === 2, [beforeDeskew.length, afterDeskew.length]);
}
// edgeCut: które boki dotykają brzegu okna (detectFormulaAt w skanerze poszerza wtedy okno)
{
    const e = edgeCut({ x: 0, y: 10, w: 50, h: 30 }, 100, 40);
    ok('edgeCut: lewy i dół', e.l && !e.r && !e.t && e.b, e);
    const f = edgeCut({ x: 5, y: 5, w: 90, h: 30 }, 100, 40);
    ok('edgeCut: w środku nic', !f.l && !f.r && !f.t && !f.b, f);
}

// toTensor sharpen: 0 = bez zmian; > 0 = ostrzejsze krawędzie (większa wariancja różnic sąsiadów), szare tło bez zmian
{
    const im = blank(200, 60); rect(im, 40, 20, 120, 4); rect(im, 98, 5, 4, 50);
    const t0 = toTensor(im), tz = toTensor(im, { sharpen: 0 }), ts = toTensor(im, { sharpen: 1 });
    ok('toTensor sharpen 0 = bez opcji', t0.every((v, i) => v === tz[i]));
    const edge = (t) => { let s = 0; for (let i = 1; i < t.length; i++) s += (t[i] - t[i - 1]) ** 2; return s; };
    ok('toTensor sharpen 1: ostrzejsze krawędzie', edge(ts) > edge(t0) * 1.05, [edge(t0), edge(ts)]);
    ok('toTensor sharpen 1: róg (tło) bez zmian', ts[0] === t0[0]);
}

// stripLeftLabel: fallback odcinania etykiety „(a)” / „a)” / „1.” po lewej na zdjęciu
{
    // „a)” (2 znaki z 2 px przerwą) + 36 px spacja + wzór 320x60
    const im = blank(420, 80);
    rect(im, 10, 20, 18, 36); rect(im, 30, 16, 10, 44); // „a)”
    rect(im, 76, 10, 320, 60); // wzór
    const st = stripLeftLabel(im);
    ok('stripLeftLabel: wybiela etykietę „a)” po lewej', !!st && px(st, 20, 35) === 255 && px(st, 35, 35) === 255);
    ok('stripLeftLabel: zostawia cały wzór po prawej', !!st && px(st, 76, 35) === 0 && px(st, 390, 35) === 0);
    ok('stripLeftLabel: wejście bez zmian', px(im, 20, 35) === 0);
    // sam wzór bez wyraźnej przerwy po lewej (tylko drobne spacje 4 px między znakami przy wysokości 60 px)
    const plain = blank(400, 80);
    for (let x = 20; x < 360; x += 24) rect(plain, x, 10, 20, 60);
    ok('stripLeftLabel: zwykły wzór bez etykiety → null', stripLeftLabel(plain) === null);
    // wąski / kwadratowy wzór → null
    const narrow = blank(120, 80);
    rect(narrow, 10, 10, 15, 60); rect(narrow, 45, 10, 60, 60);
    ok('stripLeftLabel: wąski wycinek → null', stripLeftLabel(narrow) === null);
    // dwa równe bloki (lewy > 28% szerokości) → null, nie tnie wzoru na pół
    const half = blank(400, 80);
    rect(half, 10, 10, 140, 60); rect(half, 190, 10, 190, 60);
    ok('stripLeftLabel: szeroki lewy blok → null', stripLeftLabel(half) === null);
    // numer zadania z podręcznika „6.106.” (zdjęcia 2026-12-14): etykieta ~1,6–2,4 wys. linii, przerwy w środku 1–2 px
    const num = blank(500, 60);
    rect(num, 10, 15, 12, 30); rect(num, 24, 40, 4, 5); rect(num, 30, 15, 12, 30); rect(num, 44, 15, 12, 30); rect(num, 58, 15, 12, 30); rect(num, 72, 40, 4, 5);
    rect(num, 92, 10, 390, 40); // wzór po przerwie 16 px
    ok('stripLeftLabel: szeroki numer „6.106.” zostaje przy zwykłej szerokości etykiety', stripLeftLabel(num) === null);
    const numSt = stripLeftLabel(num, 3);
    ok('stripLeftLabel(…, 3): wybiela cały numer „6.106.”', !!numSt && px(numSt, 15, 30) === 255 && px(numSt, 74, 42) === 255);
    ok('stripLeftLabel(…, 3): wzór zostaje', !!numSt && px(numSt, 92, 30) === 0 && px(numSt, 470, 30) === 0);
}

// stripLeadingNumLabel: odróżnienie numeru listy „5. 2x²” od ułamka dziesiętnego „5.2x²” po geometrii przerw wokół kropki
{
    ok('stripLeadingNumLabel istnieje', typeof stripLeadingNumLabel === 'function');
    if (typeof stripLeadingNumLabel === 'function') {
        // lista „5.   2x²”: cyfra 20×32, przerwa 4 px, kropka 6×5 przy dole, przerwa 18 px (0,56×h), dalej wzór
        const list = blank(320, 60);
        rect(list, 10, 14, 20, 32); // „5”
        rect(list, 34, 41, 6, 5);   // „.” przy podstawie
        rect(list, 58, 14, 200, 32); // wzór
        const sl = stripLeadingNumLabel(list, 1);
        ok('stripLeadingNumLabel: wybiela „5.” przy szerokiej przerwie listy', !!sl && px(sl, 20, 25) === 255 && px(sl, 36, 43) === 255 && px(sl, 62, 25) === 0);
        ok('stripLeadingNumLabel: wejście bez zmian', px(list, 20, 25) === 0);

        // lista ze sklejoną kropką („2.” jako jeden szeroki blok 32×32, potem przerwa 24 px = 0,75×h)
        const merged = blank(320, 60);
        rect(merged, 10, 14, 32, 32);
        rect(merged, 66, 14, 200, 32);
        const sm = stripLeadingNumLabel(merged, 1);
        ok('stripLeadingNumLabel: sklejone „2.” + duża przerwa → wybiela', !!sm && px(sm, 20, 25) === 255 && px(sm, 70, 25) === 0);

        // prawdziwy ułamek „5.2x²”: symetryczne małe przerwy po 5 px wokół kropki → null (nie rusza!)
        const dec = blank(320, 60);
        rect(dec, 10, 14, 20, 32); // „5”
        rect(dec, 35, 41, 6, 5);   // „.”
        rect(dec, 46, 14, 200, 32); // „2x²”
        ok('stripLeadingNumLabel: prawdziwy ułamek „5.2” → null', stripLeadingNumLabel(dec, 1) === null);

        // ręczny ułamek z lekko nierówną przerwą (7 px przed, 11 px po przy wysokości 32 px = 0,34×h) → null (ochrona pisma ręcznego!)
        const hwDec = blank(320, 60);
        rect(hwDec, 10, 14, 18, 32);
        rect(hwDec, 35, 40, 6, 6);
        rect(hwDec, 52, 14, 200, 32);
        ok('stripLeadingNumLabel: nierówny ręczny ułamek (11/32) → null', stripLeadingNumLabel(hwDec, 1) === null);

        // dwucyfrowy numer listy „12.   x+1”: dwie cyfry + kropka + szeroka przerwa
        const twoDig = blank(360, 60);
        rect(twoDig, 10, 14, 14, 32); // „1”
        rect(twoDig, 28, 14, 18, 32); // „2”
        rect(twoDig, 50, 41, 6, 5);   // „.”
        rect(twoDig, 74, 14, 220, 32); // „x+1”
        const s2 = stripLeadingNumLabel(twoDig, 2);
        ok('stripLeadingNumLabel: dwucyfrowe „12.” → wybiela', !!s2 && px(s2, 15, 25) === 255 && px(s2, 52, 43) === 255 && px(s2, 80, 25) === 0);
    }
}

// silnik Rust/WASM: synchroniczny start w Node, zwalnianie buforów i regresja skrawka przy krawędzi (v1.07.84)
{
    ok('WASM załadowany synchronicznie przy require()', isWasmReady());
    const sliver = blank(200, 100);
    rect(sliver, 50, 1, 70, 7);
    rect(sliver, 20, 35, 160, 45);
    const rsl = lineCandidates(sliver);
    ok('lineCandidates(skrawek przy krawędzi): wybiela skrawek i zostawia 1 obraz',
        rsl.length === 1 && inkBox(rsl[0]).y === 35, inkBox(rsl[0]));
    releaseWasm();
    const afterRel = inkBox(sliver);
    ok('releaseWasm: ponowne wywołanie WASM działa poprawnie', !!afterRel && afterRel.y === 1 && afterRel.h === 79, afterRel);

    // Złączone eksporty detectFormulaAt / detectAllFormulas: 100% zgodność ze ścieżką 3-krokową + obsługa podmiany w testach
    const scene = (() => {
        const w = 360, h = 240, data = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const sh = 148 + (x / w) * 60 + (y / h) * 20;
            let r = sh + 6, g = sh + 2, b = sh - 8;
            if (x % 24 === 0 || y % 24 === 0) { r = 168; g = 198; b = 235; }
            data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
        }
        const im = { data, width: w, height: h };
        rect(im, 40, 40, 120, 18, 18);
        rect(im, 210, 44, 110, 16, 20);
        rect(im, 50, 140, 220, 26, 15);
        for (let y = 12; y < h - 2; y += 31) for (let x = 12; x < w - 2; x += 31) rect(im, x, y, 2, 2, 195);
        return im;
    })();
    const snap = new Uint8ClampedArray(scene.data);
    const stepClean = cleanPaper(whitenBackground(scene));
    for (const [tx, ty] of [[100, 48], [260, 50], [160, 150], [340, 220]]) {
        const expected = findFormulaAt(stepClean, tx, ty);
        const fused = detectFormulaAt(scene, tx, ty);
        ok(`detectFormulaAt(${tx},${ty}) === 3-krokowy`, JSON.stringify(fused) === JSON.stringify(expected), [fused, expected]);
    }
    ok('detectFormulaAt nie mutuje obrazu wejściowego', scene.data.every((v, i) => v === snap[i]));

    // Tło to nie pismo (karty 2026-12-23): ciemna strona wokół jasnej karty i brzeg panelu tuż pod wzorem rozdmuchiwały ramkę na pół ekranu
    const near = (r, x, y, w, h) => !!r && Math.abs(r.x - x) <= 6 && Math.abs(r.y - y) <= 6 && Math.abs(r.x + r.w - x - w) <= 6 && Math.abs(r.y + r.h - y - h) <= 6;
    const steps3 = (im, x, y) => findFormulaAt(cleanPaper(whitenBackground(im)), x, y);
    // „cyfry” z kresek grubości t: prostokąt bez dolnego boku, co drugi z poprzeczką
    const digits = (im, x, y, n, dw, dh, t, v) => { for (let k = 0; k < n; k++) { const X = x + k * Math.round(1.4 * dw); rect(im, X, y, t, dh, v); rect(im, X + dw - t, y, t, dh, v); rect(im, X, y, dw, t, v); if (k % 2) rect(im, X, y + (dh >> 1), dw, t, v); } };
    {
        const im = blank(650, 600, 35);
        rect(im, 52, 92, 436, 336, 250); rect(im, 55, 95, 430, 330, 35); // biała obwódka karty
        rect(im, 60, 100, 420, 320, 240); digits(im, 120, 240, 10, 20, 34, 4, 30); // karta ze wzorem 120..392 × 240..274
        rect(im, 510, 100, 140, 320, 240); digits(im, 520, 236, 4, 20, 40, 4, 30); // sąsiednia karta, wzór na tej samej wysokości
        digits(im, 70, 450, 12, 14, 20, 3, 235); rect(im, 0, 500, 650, 100, 240); // podpis jasny na ciemnym i następna karta
        for (const x of [125, 200, 300, 390]) {
            const r = detectFormulaAt(im, x, 257);
            ok(`jasna karta na ciemnej stronie, stuknięcie x=${x}: sam wzór`, near(r, 120, 240, 272, 34), [r, steps3(im, x, 257)]);
        }
    }
    {
        // brzeg panelu 5 px pod wzorem: niżej odcień jest ciemniejszy, a po wybieleniu przy brzegu zostają same okruchy
        const im = blank(650, 500, 245);
        for (let y = 285; y < 500; y++) for (let x = 0; x < 650; x++) rect(im, x, y, 1, 1, Math.min(235, 195 + 0.3 * (y - 285)) - (y < 300 && (x * x * 7 + y * 131 + x * 29) % 23 === 0 ? 25 : 0));
        digits(im, 260, 240, 5, 20, 40, 5, 30);
        const r = detectFormulaAt(im, 320, 257), old = steps3(im, 320, 257);
        ok('brzeg panelu tuż pod wzorem: sam wzór', near(r, 260, 240, 132, 40), [r, old]);
        ok('brzeg panelu: scena odtwarza dawny błąd', !!old && old.w > 300, old);
    }
    // cień na kartce też jest „tłem bez kontrastu”, ale ma w sobie litery tego samego wzoru: ramka nie może się skrócić do jasnej części
    for (const [x0, step, max] of [[280, 2, 60], [420, 0.6, 95], [420, 0.6, 130], [420, 1, 95], [420, 1, 130], [420, 2, 95], [420, 2, 130]]) {
        const im = blank(900, 600, 235);
        for (let y = 0; y < 600; y++) for (let x = 0; x < x0; x++) rect(im, x, y, 1, 1, 235 - Math.min(max, Math.round((x0 - x) * step)));
        digits(im, 250, 280, 14, 20, 34, 4, 30);
        const r = detectFormulaAt(im, 470, 297), old = steps3(im, 470, 297);
        ok(`cień z początkiem wzoru (${x0}, ${step}, ${max}): ramka jak dawniej`, !!r && r.x <= old.x, [r, old]);
    }
    {
        // miękki cień na samym wzorze (jak przy grzbiecie książki): maska gubi w nim początek, więc ramka nie może objąć tylko reszty
        const bg = (x, y) => 236.21 - 181.3 * Math.exp(-(((x - 101.77 - 0.03 * (y - 300)) / 319.69) ** 2)), im = blank(900, 600, 235);
        for (let y = 0; y < 600; y++) for (let x = 0; x < 900; x++) rect(im, x, y, 1, 1, Math.round(bg(x, y)));
        for (let k = 0; k < 14; k++) for (const [dx, dy, w, h] of [[0, 0, 4, 34], [16, 0, 4, 34], [0, 0, 20, 4], ...(k % 2 ? [[0, 17, 20, 4]] : [])])
            for (let y = 280 + dy; y < 280 + dy + h; y++) for (let x = 250 + 32 * k + dx; x < 250 + 32 * k + dx + w; x++) rect(im, x, y, 1, 1, Math.round(0.39 * bg(x, y)));
        const r = detectFormulaAt(im, 539, 297);
        ok('wzór w miękkim cieniu: ramka ma cały początek', !!r && r.x <= 250 && r.x + r.w >= 684, r);
    }
    // kropka mnożenia 5×6 px to nie przecinek: wzór się na niej nie dzieli; przecinek tuż za znakiem dalej dzieli
    for (const [name, x, y, end] of /** @type {[string, number, number, number][]} */ ([['kropka', 238, 214, 367], ['przecinek', 228, 230, 236]])) {
        const im = blank(500, 400, 245);
        digits(im, 120, 200, 4, 20, 34, 4, 30); rect(im, x, y, 5, 6, 30); digits(im, x + 22, 200, 4, 20, 34, 4, 30);
        const r = detectFormulaAt(im, 150, 217);
        ok(`${name} przed przerwą 0,5 linii: ramka do x=${end}`, !!r && Math.abs(r.x + r.w - end) <= 3, r);
    }
    // gruba litera wygląda w środku jak tło: ramka ma zostać dokładnie taka jak dawniej, także obok cienkich znaków
    for (const [t, dw, dh] of [[20, 90, 130], [34, 120, 180], [48, 150, 220], [70, 200, 300]]) {
        const im = blank(900, 600, 245);
        digits(im, 60, 150, 3, dw, dh, t, 20); digits(im, 60 + Math.round(4.2 * dw), 150, 2, 18, 30, 4, 20);
        for (const x of [60 + (dw >> 1), 60 + Math.round(1.9 * dw), 70 + Math.round(4.2 * dw)]) {
            const r = detectFormulaAt(im, x, 150 + (dh >> 1)), old = steps3(im, x, 150 + (dh >> 1));
            ok(`gruba litera ${t} px, stuknięcie x=${x}: ramka bez zmian`, JSON.stringify(r) === JSON.stringify(old), [r, old]);
        }
    }
    // mała jasna karta na ciemnym tle: jasność się odwraca i „tuszem” jest karta, a pismem wydają się oczka cyfr 0, 6, 8 (recenzja PR 46)
    for (const [dw, dh, t, n, x0, y0] of [[26, 44, 5, 6, 222, 278], [32, 56, 6, 5, 222, 270]]) for (const edge of [0, 1]) {
        const im = blank(650, 600, 35), step = dw + 10, y1 = edge ? 500 : y0, end = x0 + (n - 1) * step + dw;
        rect(im, 162, y1 - 60, end - 162 + 60, edge ? 600 - y1 + 60 : dh + 120, 240); // edge: karta wychodzi za dolny brzeg okna
        for (let k = 0; k < n; k++) { const X = x0 + k * step; rect(im, X, y1, t, dh, 30); rect(im, X + dw - t, y1, t, dh, 30); rect(im, X, y1, dw, t, 30); rect(im, X, y1 + dh - t, dw, t, 30); }
        for (const x of [x0 + (dw >> 1), x0 + step + (dw >> 1), x0 + step + 2]) {
            const r = detectFormulaAt(im, x, y1 + (dh >> 1));
            ok(`stuknięcie w oczko cyfry ${dh} px na małej karcie (${edge}), x=${x}: cały wzór`, !!r && r.x <= x0 && r.x + r.w >= end && r.y <= y1 && r.y + r.h >= y1 + dh, r);
        }
    }
    // blady wykładnik ma mniej kontrastu niż FLAT_MIN, ale to dalej znak; otwarty gruby √ to nie karta
    {
        const im = blank(500, 300, 240); digits(im, 100, 140, 4, 20, 34, 4, 185); rect(im, 210, 128, 12, 14, 214);
        const r = detectFormulaAt(im, 130, 157); ok('bledszy wykładnik zostaje w ramce', !!r && r.x + r.w >= 222 && r.y <= 128, [r, steps3(im, 130, 157)]);
    }
    {
        const im = blank(600, 400, 245); rect(im, 100, 80, 36, 180, 30); rect(im, 100, 80, 200, 36, 30); digits(im, 180, 160, 1, 12, 16, 3, 30);
        const r = detectFormulaAt(im, 186, 168), old = steps3(im, 186, 168); ok('gruby √ z literą w środku: ramka bez zmian', JSON.stringify(r) === JSON.stringify(old), [r, old]);
    }
    // mianownik napisany już na panelu zlewa się z nim i wypada razem z tłem: ramka nie może zostać z samym licznikiem
    {
        const im = blank(650, 500, 245);
        for (let y = 285; y < 500; y++) for (let x = 0; x < 650; x++) rect(im, x, y, 1, 1, Math.min(235, 195 + 0.3 * (y - 285)) - (y < 300 && (x * x * 7 + y * 131 + x * 29) % 23 === 0 ? 25 : 0));
        digits(im, 260, 240, 4, 20, 30, 4, 30); rect(im, 254, 276, 110, 2, 30); digits(im, 270, 286, 3, 20, 30, 4, 30);
        const r = detectFormulaAt(im, 310, 255); ok('mianownik na brzegu panelu zostaje w ramce', !!r && r.y + r.h >= 316, r);
    }
    // drugie podejście nie podnosi szczytu pamięci: okno stuknięcia 2 MP na karcie tyle samo co na czystej kartce (wasm nie oddaje pamięci)
    {
        const peak = (/** @type {number} */ page) => {
            const im = blank(1600, 1250, page); if (page < 200) rect(im, 200, 300, 1200, 650, 240); digits(im, 500, 600, 12, 30, 50, 5, 30);
            const { memory, ...w } = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(path.join(root, 'js', 'wasm', 'formula-image.wasm')))).exports;
            const at = w.wasm_input_ptr(im.data.length); // powiększa pamięć, więc przed sięgnięciem po memory.buffer
            new Uint8Array(memory.buffer, at, im.data.length).set(im.data);
            ok('okno 2 MP: jest ramka', w.wasm_detect_formula_at(1600, 1250, 515, 620, 0.6) === 1);
            return memory.buffer.byteLength / 1e6;
        };
        const plain = peak(245), card = peak(35); ok('okno 2 MP: szczyt pamięci wasm najwyżej 24 MB', plain <= 24 && card <= 24, [plain, card]);
    }
    const expAll = findAllFormulas(stepClean);
    const fusAll = detectAllFormulas(scene);
    ok('detectAllFormulas === 3-krokowy', JSON.stringify(fusAll) === JSON.stringify(expAll) && fusAll.length === 3, [fusAll, expAll]);

    // Ciemny motyw w złączonym potoku
    const dkScene = blank(260, 120, 22);
    rect(dkScene, 30, 35, 160, 24, 240);
    const dkStep = findFormulaAt(cleanPaper(whitenBackground(dkScene)), 100, 45);
    ok('detectFormulaAt (ciemny motyw) === 3-krokowy', JSON.stringify(detectFormulaAt(dkScene, 100, 45)) === JSON.stringify(dkStep));

    // Bezpieczny fallback, gdy test podmienia findFormulaAt na API
    const origFind = F.findFormulaAt;
    let patchedHit = false;
    F.findFormulaAt = () => { patchedHit = true; return { x: 1, y: 2, w: 3, h: 4 }; };
    const patchedRes = F.detectFormulaAt(scene, 100, 48);
    F.findFormulaAt = origFind;
    ok('detectFormulaAt respektuje monkey-patch findFormulaAt', patchedHit && patchedRes && patchedRes.w === 3, patchedRes);
}

// ── inkOnWhite: obraz dla modelu bez kratki i linii zeszytu, tusz (też cienki) zostaje (zadanie „usuwanie kratki”, 2026-12-21) ──
{
    const { inkOnWhite } = F;
    ok('inkOnWhite istnieje', typeof inkOnWhite === 'function');
    /** Zdjęcie zeszytu 360×110: papier 185, kreski 2 px (jasność 150 i 165) co 24 px przechylone o ok. 3°, opcjonalnie cień z lewej.
     * Tusz (30): „cyfry”, minus leżący na linii kratki, „=”, kropka mnożenia, przecinek, wykładnik; ołówek (100). */
    function notebook({ grid = true, lines = false, dots = false, shadow = false } = {}) {
        const w = 360, h = 110, im = blank(w, h, 185);
        for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
        const set = (x, y, v) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) im.data[i + c] = Math.min(im.data[i + c], v); };
        const rowOf = (x) => Math.round(x / 20); // przechył ok. 3°
        for (let x = 0; x < w; x++) for (let y0 = 6; y0 < h + 20; y0 += 24) {
            if (grid || lines) { set(x, y0 - rowOf(x), 150); set(x, y0 + 1 - rowOf(x), 165); }
        }
        if (grid) for (let x0 = 10; x0 < w; x0 += 24) for (let y = 0; y < h; y++) { set(x0 + Math.round(y / 20), y, 150); set(x0 + 1 + Math.round(y / 20), y, 168); }
        if (dots) for (let y0 = 6; y0 < h; y0 += 24) for (let x0 = 10; x0 < w; x0 += 24) { set(x0, y0, 150); set(x0 + 1, y0, 160); set(x0, y0 + 1, 160); }
        const ink = (x0, y0, bw, bh, v = 30) => { for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) set(x, y, v); };
        ink(20, 35, 6, 40); ink(40, 35, 22, 6); ink(40, 69, 22, 6); ink(56, 35, 6, 40); // „1” i „0”
        const ly = 54 - rowOf(90); for (let x = 80; x < 104; x++) { set(x, 54 - rowOf(x), 30); set(x, 55 - rowOf(x), 30); } // minus na linii kratki
        ink(120, 47, 24, 3); ink(120, 58, 24, 3); // „=”
        ink(160, 52, 3, 3); // kropka mnożenia
        ink(176, 35, 6, 40); ink(188, 74, 3, 6); ink(196, 35, 6, 40); // cyfry z przecinkiem
        ink(214, 18, 8, 14); // wykładnik
        ink(240, 35, 5, 40, 100); ink(255, 52, 20, 4, 100); // ołówek: kreska i minus
        if (shadow) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, k = 0.6 + 0.4 * Math.min(1, x / 200); for (let c = 0; c < 3; c++) im.data[i + c] = Math.round(im.data[i + c] * k); }
        return { im, ly };
    }
    const lum = (img, x, y) => { const i = (y * img.width + x) * 4; return Math.round(0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]); };
    const prep = (img) => cleanPaper(inkOnWhite(whitenBackground(img)));
    for (const opt of [{ grid: true }, { grid: true, shadow: true }, { grid: false, lines: true }]) {
        const name = opt.lines ? 'linie zeszytu' : opt.shadow ? 'kratka w cieniu' : 'kratka';
        const { im, ly } = notebook(opt);
        const r = prep(im);
        // piksele kratki daleko od tuszu (poziome i pionowe kreski, środek pustych kratek)
        const paper = [[300, 30 - Math.round(300 / 20)], [340, 54 - 17], [150, 78 - 7], [10, 6], [300 - 15, 90]].filter(([x, y]) => y >= 0);
        ok(`inkOnWhite (${name}): kreski papieru białe`, paper.every(([x, y]) => lum(r, x, y) >= 250), paper.map(([x, y]) => lum(r, x, y)));
        const ink = { jedynka: [22, 50], minus_na_linii: [92, ly], 'równa się': [130, 48], 'równa się 2': [130, 59], kropka: [161, 53], przecinek: [189, 76], wykładnik: [217, 24] };
        ok(`inkOnWhite (${name}): cienki tusz zostaje (minus na linii, =, kropka, przecinek, wykładnik)`, Object.values(ink).every(([x, y]) => lum(r, x, y) <= 90), Object.fromEntries(Object.entries(ink).map(([k, [x, y]]) => [k, lum(r, x, y)])));
        ok(`inkOnWhite (${name}): ołówek zostaje`, lum(r, 242, 50) <= 170 && lum(r, 265, 53) <= 170, [lum(r, 242, 50), lum(r, 265, 53)]);
    }
    // bez linii papieru obraz wraca bez zmian (ta sama referencja): kropki, gładka kartka z cieniem, druk z jasną kreską ułamka
    for (const opt of [{ grid: false, dots: true }, { grid: false, shadow: true }]) {
        const g = whitenBackground(notebook(opt).im);
        ok(`inkOnWhite: ${opt.dots ? 'papier w kropki' : 'gładka kartka w cieniu'} bez zmian`, inkOnWhite(g) === g);
    }
    // ziarnisty papier bez linii: szum sam układa się w „linie”, czyszczenie wycinało wtedy kawałki cyfr (małe zdjęcia, pomiar 2027-01-02)
    for (let seed = 1; seed <= 12; seed++) {
        const g = blank(200, 44, 130); let q = seed * 7919;
        for (let i = 0; i < g.data.length; i += 4) { q = (q * 1103515245 + 12345) % 2147483648; g.data.fill(70 + Math.round(60 * (q / 2147483648)), i, i + 3); g.data[i + 3] = 255; }
        rect(g, 20, 8, 5, 28, 10); rect(g, 40, 20, 20, 4, 10); rect(g, 80, 8, 5, 28, 10); rect(g, 100, 8, 5, 28, 10);
        const wh = whitenBackground(g); ok(`inkOnWhite: ziarnisty papier bez zmian (${seed})`, inkOnWhite(wh) === wh);
    }
    const pr = blank(220, 60); rect(pr, 20, 10, 14, 16, 0); rect(pr, 20, 34, 14, 16, 0); rect(pr, 10, 29, 180, 1, 170); rect(pr, 60, 20, 1, 22, 200); rect(pr, 90, 24, 40, 2, 120);
    ok('inkOnWhite: druk z cienką jasną kreską ułamka bez zmian', inkOnWhite(pr) === pr);
    ok('inkOnWhite: pusty i maleńki obraz bez zmian', inkOnWhite(blank(0, 0)).width === 0 && inkOnWhite(blank(5, 5)).width === 5);
}

// Ciasna ramka na ciemnym ekranie: o negatywie decyduje otoczenie ramki, nie sam wycinek
{
    /** Pięć „liter” E o wysokości 28 px i grubości 4 px. */
    const word = (/** @type {any} */ im, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ v) => {
        for (let i = 0; i < 5; i++) { rect(im, x + i * 26, y, 4, 28, v); for (const dy of [0, 12, 24]) rect(im, x + i * 26, y + dy, 16, 4, v); }
        return { x, y, w: 120, h: 28 };
    };
    const screen = blank(400, 260, 22), tight = word(screen, 130, 110, 240);
    ok('lightOnDark: jasny napis w ciasnej ramce na ciemnym ekranie', F.lightOnDark(screen, tight));
    ok('lightOnDark: ramka z dużym zapasem zostaje dla whitenBackground', !F.lightOnDark(screen, { x: 115, y: 95, w: 160, h: 58 }));
    ok('lightOnDark: ramka przy brzegu obrazu, tła nie widać', !F.lightOnDark(screen, { ...tight, y: 20 }));
    const paper = blank(400, 260, 235);
    ok('lightOnDark: ciemny napis na kartce', !F.lightOnDark(paper, word(paper, 130, 110, 25)));
    // jasna karta na ciemnej stronie: sama treść i cała karta w ramce
    const card = blank(600, 400, 20); rect(card, 60, 60, 280, 120, 245); rect(card, 400, 260, 150, 80, 245);
    const text = word(card, 130, 104, 25);
    ok('lightOnDark: ciemny napis na jasnej karcie', !F.lightOnDark(card, text));
    ok('lightOnDark: cała jasna karta w ramce', !F.lightOnDark(card, { x: 55, y: 55, w: 290, h: 130 }));
    // dwie jasne karty zachodzące do ramki: mediana ciemna, ale otoczenie jasne
    const two = blank(600, 400, 20); rect(two, 0, 0, 260, 400, 245); rect(two, 440, 0, 160, 400, 245);
    ok('lightOnDark: ciemna przerwa między jasnymi kartami', !F.lightOnDark(two, { x: 220, y: 180, w: 260, h: 40 }));
    // cała karta, plama światła albo kafelki w ramce z ciemnym zapasem: otoczenie jest ciemne, ale jasne pola to nie litery
    const inFrame = blank(600, 400, 22); rect(inFrame, 210, 170, 164, 48, 235); word(inFrame, 230, 180, 25);
    ok('lightOnDark: karta z ciemnym zapasem w ramce', !F.lightOnDark(inFrame, { x: 195, y: 152, w: 194, h: 84 }));
    const tilted = blank(500, 400, 22), glyphs = blank(500, 400, 235); word(glyphs, 190, 186, 25);
    for (let y = 0; y < 400; y++) for (let x = 0; x < 500; x++) { // obrót o 12° wokół środka
        const c = Math.cos(0.21), s = Math.sin(0.21), u = Math.round((x - 250) * c + (y - 200) * s), v = Math.round((y - 200) * c - (x - 250) * s);
        if (Math.abs(u) < 90 && Math.abs(v) < 26) rect(tilted, x, y, 1, 1, px(glyphs, u + 250, v + 200));
    }
    ok('lightOnDark: przechylona karta w ramce', !F.lightOnDark(tilted, { x: 152, y: 152, w: 196, h: 96 }));
    const spot = blank(400, 260, 70); word(spot, 130, 110, 15); // cień i mocniejszy tusz
    for (let y = 0; y < 260; y++) for (let x = 0; x < 400; x++) if (Math.hypot((x - 190) / 48, (y - 124) / 26) < 1 && px(spot, x, y) === 70) rect(spot, x, y, 1, 1, 235);
    ok('lightOnDark: plama światła na zacienionej kartce', !F.lightOnDark(spot, { x: 126, y: 100, w: 128, h: 48 }));
    const tiles = blank(500, 260, 22);
    for (let i = 0; i < 5; i++) { rect(tiles, 120 + i * 52, 105, 34, 40, 235); rect(tiles, 133 + i * 52, 112, 6, 26, 25); }
    ok('lightOnDark: cyfry na jasnych kafelkach', !F.lightOnDark(tiles, { x: 110, y: 95, w: 262, h: 60 }));
}

// Krawędź karty przy wzorze: długa linia wyższa niż wzór = „sprawdź”; znaki, nawias, |x|, kratka i dalekie linie = bez zmian
{
    const box = { x: 194, y: 110, w: 132, h: 50 };
    /** Kartka ze słowem z pięciu liter 28 px w ramce `box`. */
    const page = (/** @type {number} */ bg, /** @type {(im: any) => void} */ under = () => {}) => {
        const im = blank(520, 270, bg); under(im);
        for (let i = 0; i < 4; i++) { rect(im, 212 + i * 26, 120, 4, 28, 25); for (const dy of [0, 12, 24]) rect(im, 212 + i * 26, 120 + dy, 16, 4, 25); }
        return im;
    };
    const edge = (/** @type {any} */ im, b = box) => F.edgeNear(im, b);
    ok('edgeNear: zwykła kartka', !edge(page(235)));
    const left = edge(page(235, (im) => rect(im, 0, 0, 201, 270, 60)));
    ok('edgeNear: brzeg panelu z lewej w ramce, wycinek zaczyna się między nim a pismem', left && left.x > 202 && left.x < 212 && left.x + left.w === box.x + box.w, left);
    ok('edgeNear: brzeg panelu z prawej w ramce', edge(page(235, (im) => rect(im, 320, 0, 200, 270, 190))));
    ok('edgeNear: ciemna linia na całą wysokość', edge(page(235, (im) => rect(im, 200, 0, 3, 270, 30))));
    ok('edgeNear: jasna karta na ciemnym tle, przechylona', edge(page(30, (im) => { for (let y = 0; y < 270; y++) rect(im, Math.round(196 + y * 0.04), y, 260, 1, 235); })));
    ok('edgeNear: brzeg panelu poza ramką', !edge(page(235, (im) => rect(im, 0, 0, 170, 270, 60))));
    ok('edgeNear: |x| i nawias nie wychodzą poza ramkę', !edge(page(235, (im) => { rect(im, 201, 113, 3, 44, 25); rect(im, 318, 113, 3, 44, 25); })));
    ok('edgeNear: kratka zeszytu', !edge(page(235, (im) => { for (let x = 14; x < 520; x += 31) rect(im, x, 0, 2, 270, 120); for (let y = 10; y < 270; y += 31) rect(im, 0, y, 520, 2, 120); })));
    ok('edgeNear: tabela wokół wzoru', edge(page(235, (im) => { for (const x of [60, 200, 322, 462]) rect(im, x, 90, 2, 90, 60); rect(im, 60, 90, 404, 2, 60); rect(im, 60, 180, 404, 2, 60); })));
    ok('edgeNear: ramka zgubiła pierwszą literę przy brzegu karty', edge(page(30, (im) => rect(im, 196, 0, 250, 270, 235)), { x: 236, y: 110, w: 90, h: 50 }));
    const card = edge(page(30, (im) => rect(im, 190, 80, 150, 110, 235)), { x: 184, y: 74, w: 162, h: 122 });
    ok('edgeNear: cała karta w ramce, wycinek to samo pismo na karcie', card && card.x > 190 && card.x + card.w < 340 && card.y > 80 && card.y < 120 && card.y + card.h > 148 && card.y + card.h < 190, card);
    ok('edgeNear: pusty albo znikomy wycinek nie wywraca odczytu', !edge(blank(20, 5, 255), { x: 2, y: 1, w: 10, h: 3 }) && !edge(blank(60, 40, 255), { x: 10, y: 10, w: 40, h: 20 }));
    const im = page(235, (q) => rect(q, 0, 0, 201, 270, 60)), snap = im.data.slice(); edge(im);
    ok('edgeNear nie zmienia obrazu', im.data.every((/** @type {number} */ v, /** @type {number} */ i) => v === snap[i]));
}

console.log(fail ? `❌ formula-image: ${fail} błędów (${pass} OK)` : `✅ formula-image: ${pass} OK`);
process.exit(fail ? 1 : 0);
