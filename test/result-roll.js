// [EN] Toczenie cyfr wyniku (_rollSeq/_flowOps w app.js): kolumna mijanych cyfr, parowanie cyfr i kierunek.
const assert = require('assert');
const { api } = require('./_bootstrap');
const eq = (a, b) => assert.deepStrictEqual(a, b);
eq(api.rollSeq(1, 6, 1), [1, 2, 3, 4, 5]);          // w górę: nad cyfrą docelową, od startowej
eq(api.rollSeq(7, 3, 1), [7, 8, 9, 0, 1, 2]);       // zawinięcie 9→0 przy wzroście
eq(api.rollSeq(7, 3, -1), [4, 5, 6, 7]);            // w dół: pod cyfrą docelową, rosnąco
eq(api.rollSeq(2, 8, -1), [9, 0, 1, 2]);            // zawinięcie 0→9 przy spadku
const f = (p, n) => api.flowOps(p, n);
eq({ ops: f('17', '69').ops, dir: f('17', '69').dir, ghosts: f('17', '69').ghosts }, { ops: [1, 7], dir: 1, ghosts: [] });
eq(f('69', '17').dir, -1);
eq(f('−5', '−7').dir, -1);                          // ujemna: większa cyfra = mniejsza wartość
eq(f('1 234,50 zł', '1 234,90 zł').ops, ['keep', 'keep', 'keep', 'keep', 'keep', 5, 'keep', 'keep', 'keep']);
// zmiana długości: całkowite od prawej, nowa cyfra wjeżdża (999 → 1 000)
eq({ ops: f('999', '1 000').ops, dir: f('999', '1 000').dir, ghosts: f('999', '1 000').ghosts }, { ops: ['new', 9, 9, 9], dir: 1, ghosts: [] });
// stabilne klucze cyfr od prawej (część całkowita) i od lewej (ułamek) — dla poziomego FLIP-a
eq(f('520', '5 525').keys, ['i3', 'i2', 'i1', 'i0']);
eq(f('12,5', '123,45').keys, ['i2', 'i1', 'i0', 'dec', 'f0', 'f1']);
// w drugą stronę: „1” z przodu gaśnie (duch przed pierwszą cyfrą)
eq(f('1 000', '999').ghosts, [{ at: 0, text: '1', side: 'lead' }]);
eq(f('1 000', '999').dir, -1);
// po przecinku: nadmiarowe końcowe cyfry gasną za ostatnią
eq(f('2,375', '2,4').ghosts, [{ at: 3, text: '75', side: 'trail' }]);
eq(f('864 192', '9 629 568').ops, ['new', 8, 6, 4, 1, 9, 2]);
// spacje i łamanie wiersza nie zmieniają parowania
eq(f('12 345 678', '12 345\n679').ops.slice(-1), [8]);
// całkowite od prawej, po przecinku od lewej: 12,5 → 123,45
eq(f('12,5', '123,45').ops, ['new', 1, 2, 'keep', 5, 'new']); // 4 i 5: wyrównanie od przecinka
// zmiana znaku (5 ↔ −5): minus wchodzi/gaśnie, cyfra zostaje i płynie poziomo
eq(f('5', '−5').ops, ['new', 'keep']);
eq(f('5', '−5').keys, ['sign', 'i0']);
eq(f('5', '−5').dir, -1);
eq(f('−5', '5').ghosts, [{ at: 0, text: '−', side: 'lead' }]);
eq(f('−5', '5').ops, ['keep']);
eq(f('−5', '5').dir, 1);
// pojawienie/znikanie części ułamkowej (520 ↔ 520,5; 12,5 → 100)
eq(f('520', '520,5').ops, ['keep', 'keep', 'keep', 'new', 'new']);
eq(f('520', '520,5').keys, ['i2', 'i1', 'i0', 'dec', 'f0']);
eq(f('520,5', '520').ghosts, [{ at: 3, text: ',5', side: 'trail' }]);
eq(f('12,5', '100').ops, ['new', 1, 2]);
eq(f('12,5', '100').ghosts, [{ at: 3, text: ',5', side: 'trail' }]);
// pojawienie/znikanie jednostki (100 ↔ 123 zł)
eq(f('100', '123 zł').ops, ['keep', 0, 0, 'new', 'new']);
eq(f('100', '123 zł').keys, ['i2', 'i1', 'i0', 'suf0', 'suf1']);
eq(f('123 zł', '100').ghosts, [{ at: 3, text: 'zł', side: 'trail' }]);
// data: dzień się toczy, inny dzień tygodnia wjeżdża od pierwszej różnej litery
const d = f('13.11.2026 (piątek)', '16.11.2026 (poniedziałek)');
eq(d.ops.slice(0, 2), ['keep', 3]);
eq(d.dir, 1);
eq(d.ops.slice(10, 13), ['keep', 'keep', 'new']);  // „(p” zostaje, „oniedziałek)” wjeżdża
// brak cyfr (kreska → data, nieskończoność → liczba) → zwykłe pojawianie
eq(f('—', '13.11.2026 (piątek)'), null);
eq(f('∞', '5'), null);
// duch nadmiarowych cyfr przy znaku minus stoi PRZED znakiem (at: 0), nigdy na minusie
eq(f('-26 000,00 zł', '-6 000,00 zł').ghosts, [{ at: 0, text: '2', side: 'lead' }]);
eq(f('19 000,00 zł', '-1 000,00 zł').ghosts, [{ at: 0, text: '1', side: 'lead' }]);
eq(f('-26 000', '6 000').ghosts, [{ at: 0, text: '-2', side: 'lead' }]);
// skok między zwykłą liczbą a wynikiem z pierwiastkiem (√3) nie toczy cyfr na przełaj; √3 → √5 dalej się toczy
eq(f('978', '√3'), null);
eq(f('√3', '162 754,791419'), null);
eq(f('√3', '√5').ops, ['keep', 3]);

// Oficjalny mostek NumberFlow (js/nf-bridge.js): parsowanie polskich liczb i pierwiastków
const nf = require('../js/nf-bridge.js');
const d1 = nf.parseData('1 234,50\u00a0zł');
eq(d1.value, 1234.5);
eq(d1.integer.map((p) => p.key), ['integer:3', 'group:0', 'integer:2', 'integer:1', 'integer:0']);
eq(d1.fraction.map((p) => p.key), ['decimal:0', 'fraction:0', 'fraction:1']);
eq(d1.post.map((p) => p.value), ['\u00a0', 'zł']);
const dRad = nf.parseData('√8985');
eq(dRad.pre, [{ type: 'radical', value: '√', key: 'radical:0' }]);
eq(Math.round(dRad.value * 100), Math.round(Math.sqrt(8985) * 100));
const dCoefRad = nf.parseData('2√22');
eq(dCoefRad.pre, [{ type: 'coef', value: '2', key: 'coef:0' }, { type: 'radical', value: '√', key: 'radical:0' }]);
eq(dCoefRad.integer.map((p) => p.value), [2, 2]);
eq(Math.round(dCoefRad.value * 100), Math.round(2 * Math.sqrt(22) * 100));
const dNeg = nf.parseData('− 7 000,00 zł');
eq(dNeg.value, -7000);
eq(dNeg.pre[0], { type: 'sign', value: '−', key: 'sign:0' });
eq(nf.parseData('13.11.2026 (piątek)'), null);
eq(nf.parseData('0xFF'), null);
eq(nf.parseData('12\n34'), null);
eq(nf.parseData('—'), null);
// Regresja: uprość √8985 zachowuje znak pierwiastka (wcześniej _normalizeResultFlat zjadało „√” → „8 985”)
eq(api.evalCalcExpression('uprość √8985').text, '√8985');
// Ułamki piętrowe w wyniku (v1.07.19): czyste ułamki matematyczne rozpoznane, jednostki/daty/równania odrzucone
eq(nf.parseFraction('-1/8'), { pre: '', sign: '-', signGap: '', whole: '', wholeGap: '', num: '1', den: '8', valueAsString: '-1/8' });
eq(nf.parseFraction('− 3/4'), { pre: '', sign: '−', signGap: ' ', whole: '', wholeGap: '', num: '3', den: '4', valueAsString: '− 3/4' });
eq(nf.parseFraction('1 1/2'), { pre: '', sign: '', signGap: '', whole: '1', wholeGap: ' ', num: '1', den: '2', valueAsString: '1 1/2' });
eq(nf.parseFraction('2√3/5').num, '2√3');
eq(nf.parseFraction('1/e⁶').den, 'e⁶');
eq(nf.parseFraction('π/2').num, 'π');
eq(nf.parseFraction('100 km/h'), null);
eq(nf.parseFraction('5:00 min/km'), null);
eq(nf.parseFraction('12/05/2026'), null);
eq(nf.parseFraction('x = 1/2'), null);
eq(nf.parseFraction('0,125'), null);
// Krzywa sprężyny bez nagłego schodka na końcu (.9989 → 1 dawało 11× skok prędkości w ostatniej klatce)
const springPts = nf.SPRING_EASING.replace(/^linear\(|\)$/g, '').split(',').map(Number);
assert.strictEqual(springPts[0], 0);
assert.strictEqual(springPts[springPts.length - 1], 1);
const lastStep = springPts[springPts.length - 1] - springPts[springPts.length - 2];
const prevStep = springPts[springPts.length - 2] - springPts[springPts.length - 3];
assert.ok(lastStep <= prevStep + 0.00011 && lastStep <= 0.0002, `tail cliff: prev=${prevStep}, last=${lastStep}`);
// 2026-12-09: <number-flow> — klucze cyfr względem poprzedniej liczby (js/nf-bridge.js alignIntegerKeys)
{
    const NF = require('../js/nf-bridge.js');
    const keys = (prevTxt, nextTxt) => {
        const nf = {}, p = NF.parseData(prevTxt), n = NF.parseData(nextTxt);
        NF.alignIntegerKeys(p, n, nf);
        const pk = new Map(p.integer.filter((x) => x.type === 'integer').map((x) => [x.key, x.value]));
        // dla każdej nowej cyfry: 'new' (wchodzi), '=' (ta sama cyfra, tylko się przesuwa) albo 'roll' (toczy się)
        return n.integer.filter((x) => x.type === 'integer').map((x) => !pk.has(x.key) ? 'new' : pk.get(x.key) === x.value ? '=' : 'roll');
    };
    eq(keys('4 646', '46 464'), ['=', '=', '=', '=', 'new']);          // dopisana cyfra: reszta się przesuwa, wchodzi tylko nowa
    eq(keys('46 464', '4 646'), ['=', '=', '=', '=']);                 // skasowana: zostaje reszta, ostatnia schodzi
    eq(keys('999', '1 000'), ['new', 'roll', 'roll', 'roll']);         // prawdziwa zmiana wartości: rzędy jak licznik
    eq(keys('520', '525'), ['=', '=', 'roll']);
    // 280 204 032 → ≈ 2,399849 · 10⁹⁴: mimo wspólnego prefiksu „2” parujemy jedności (nie lewą cyfrę), żeby wjazd z prawej nie kolidował
    const p280 = NF.parseData('280\u00a0204\u00a0032'), nSci = NF.parseData('≈\u00a02,399849\u00a0·\u00a010⁹⁴');
    NF.alignIntegerKeys(p280, nSci, {});
    eq(nSci.integer[0].key, p280.integer[p280.integer.length - 1].key);
}
// 2026-12-09 (nagranie 19:54): ujednolicone spacje (group/space) i formatKind (plain ↔ sci ↔ radical)
{
    const NF = require('../js/nf-bridge.js');
    const sci = NF.parseData('≈\u00a0−2,399849\u00a0·\u00a010⁹⁴');
    const plain = NF.parseData('−380\u00a0161\u00a0522');
    const rad = NF.parseData('2√22');
    eq(NF.formatKind(plain), 'plain');
    eq(NF.formatKind(sci), 'sci');
    eq(NF.formatKind(rad), 'radical');
    assert.ok(sci.value < plain.value, 'ujemna notacja naukowa < zwykła ujemna');
    eq(sci.pre.map((p) => [p.type, p.value]), [['prefix', '≈'], ['group', '\u00a0'], ['sign', '−']]);
    eq(sci.post.slice(0, 4).map((p) => [p.type, p.value]), [['group', '\u00a0'], ['literal', '·'], ['group', '\u00a0'], ['literal', '10']]);
    // spacje w pre (≈\u00a0) nie przesuwają kluczy separatorów tysięcy w części całkowitej
    const withPre = NF.parseData('≈\u00a01\u00a0234');
    eq(withPre.integer.filter((p) => p.type === 'group').map((p) => p.key), ['group:0']);
    // zwykła spacja dostaje type: 'space' (::part(space) = --calc-txt-sep), \u00a0 dostaje 'group' (--calc-num-grp-sep)
    const currSp = NF.parseData('− 7 000,00 zł');
    eq(currSp.pre.filter((p) => p.type === 'space').length, 1);
    eq(currSp.post[0].type, 'space');
}
console.log('✓ result-roll: PASS');
process.exit(0); // _bootstrap zostawia timery aplikacji — bez tego proces wisi
