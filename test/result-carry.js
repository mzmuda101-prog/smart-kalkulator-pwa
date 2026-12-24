// Pełna wartość pod wynikiem po „=” (js/result-carry.js): idzie razem z liczbą, znika przy każdej innej liczbie.
const assert = require('assert');
const C = require('../js/result-carry.js');
const T = 0.1 / 3, c = C.make('0,033333', T);

assert.strictEqual(C.apply(c, '0,033333'), '0,03333333333333333');
assert.strictEqual(C.apply(c, '0,033334'), '0,033334', 'inne pole: bez podmiany');
// co nie dostaje zapisu
for (const [f, v] of [['0,1', 0.1], ['2', 2.0000000000000004], ['0', 1.2e-16], ['3/4', 0.75], ['3 min 20 s', 200], ['-0,5', 0.5000004], ['0,5', 0.7], ['0,5', Infinity], [null, 1], ['0,5', null]]) {
  assert.strictEqual(C.make(f, v), null, `${f} | ${v}`);
}
assert.strictEqual(C.apply(C.make('1\u00a0234,567891\u202fcm', 1234.56789123), '1\u00a0234,567891\u202fcm'), '1234,56789123\u202fcm');
assert.strictEqual(C.apply(C.make('0,000001', 1.2345e-6), '0,000001'), '0,0000012345', 'bez zapisu z „e”');
assert.strictEqual(C.make('-0,033333', -T).at, 1);
// zaokrąglenie do 6 miejsc przy dużych liczbach to nie szum
for (const [f, v] of [['666\u00a0666,666667', 2e6 / 3], ['333\u00a0333\u00a0333,333333', 1e9 / 3]]) assert.strictEqual(C.apply(C.make(f, v), f), String(v).replace('.', ','), f);

const kept = (next, caret, want) => assert.strictEqual(C.apply(C.move(c, next, caret), next), want, next);
const F = '0,03333333333333333';
kept('0,033333×3', 10, F + '×3');
kept('2+0,033333', 2, '2+' + F);
kept('(0,033333', 1, '(' + F);
kept('(0,033333)/(□)', 13, '(' + F + ')/(□)');
kept('0,033333²', 9, F + '²');
for (const [next, caret] of [['0,0333333', 9], ['0,03333', 7], ['30,033333', 1], ['0,0333335', 9], ['0,033 333', 6], ['1 0,033333', 2], ['0,033333 3', 10], ['0,033333,2', 10], ['0,044444', 8], ['', 0], ['0,043333', 4]]) {
  assert.strictEqual(C.move(c, next, caret), null, next);
}
// dwie takie same liczby: o tym, która jest wynikiem, decyduje kursor
const two = C.move(c, '0,033333+0,033333', 17);
assert.strictEqual(two.at, 0);
assert.strictEqual(C.move(two, '0,033333', 0), null, 'skasowany wynik, została liczba wpisana ręcznie');
assert.strictEqual(C.move(two, '0,033333', 8).at, 0, 'skasowana liczba wpisana ręcznie');
// zapis z pamięci: tylko pasujący do liczby
assert.ok(C.load(JSON.parse(JSON.stringify(c)), '0,033333×3'));
for (const [x, f] of [[c, '0,033334×3'], [c, '0,0333339'], [{ ...c, digits: '5' }, '0,033333'], [{ ...c, digits: '0,0333333)+1' }, '0,033333'], [{ ...c, at: 'x' }, '0,033333'], [null, '0,033333'], [7, '0,033333']]) {
  assert.strictEqual(C.load(x, f), null, JSON.stringify(x) + ' | ' + f);
}
// liczba, która po zaokrągleniu jest zerem, nie ma minusa — wspólne formatowanie pola, wyniku, historii, jednostek i kwot
/** @type {any} */ (globalThis).window = globalThis;
require('../js/format-pl.js');
const FMT = globalThis.window.MATM0_FMT;
for (const [v, max, min, want] of [[-2.9e-7, 6, undefined, '0'], [-0, 6, undefined, '0'], [-0.004, 2, 2, '0,00'], [-0.000001, 6, undefined, '-0,000001'], [-0.005, 2, 2, '-0,01'], [-10, 6, undefined, '-10'], [-2.9e-7, 15, undefined, '-0,00000029']]) {
  assert.strictEqual(FMT.formatLocaleNumber(v, max, min), want, String(v));
}
console.log('✅ result-carry: zapis pełnej wartości OK');
