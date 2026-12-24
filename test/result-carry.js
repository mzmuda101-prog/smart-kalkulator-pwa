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

const kept = (next, caret, want) => assert.strictEqual(C.apply(C.move(c, next, caret, true), next), want, next);
const F = '0,03333333333333333';
kept('0,033333×3', 10, F + '×3');
kept('2+0,033333', 2, '2+' + F);
kept('(0,033333', 1, '(' + F);
kept('(0,033333)/(□)', 13, '(' + F + ')/(□)');
kept('0,033333²', 9, F + '²');
for (const [next, caret] of [['0,0333333', 9], ['0,03333', 7], ['30,033333', 1], ['0,0333335', 9], ['0,033 333', 6], ['1 0,033333', 2], ['0,033333 3', 10], ['0,033333,2', 10], ['0,044444', 8], ['', 0], ['0,043333', 4]]) {
  assert.strictEqual(C.move(c, next, caret), null, next);
}
// nowe działanie z tymi samymi cyframi to nie edycja obok wyniku: bez klawisza z szablonem liczba nie jest szukana w tekście
assert.strictEqual(C.move(c, '2+(0,033333)/(□)', 14), null);
const one = C.make('1', 0.9999996, '2499999÷2500000');
for (const next of ['1 km na mm', '1 GB na B']) assert.strictEqual(C.move(one, next, null), null, next);
// inna jednostka to inna liczba
const mm = C.make('28,333333\u202fmm', 85 / 3);
for (const [next, caret, stays] of [['28,333333\u202fmm×3', 14, true], ['28,333333\u202fmm na cale', 20, true], ['2×28,333333\u202fmm', 2, true], ['28,333333\u202fm', 11, false], ['28,333333', 9, false], ['28,333333\u202fcm', 12, false], ['28,333333\u202fmm²', 13, false], ['28,333333\u202fzł', 12, false]]) {
  assert.strictEqual(!!C.move(mm, next, caret), stays, next);
}
// wynik odjęty od siebie zostaje, jak widać; każde inne odejmowanie liczy się w całości
const sv = C.make('0,714286', 5 / 7, '5÷7'), neg = C.make('-0,714286', -5 / 7, '5÷7');
for (const f of ['0,714286−0,714286', '0,714286 - 0.714286']) assert.strictEqual(C.apply(C.move(sv, f, f.length), f, 'ratio'), f);
assert.strictEqual(C.apply(C.move(neg, '-0,714286+0,714286', 18), '-0,714286+0,714286'), '-0,714286+0,714286');
assert.strictEqual(C.apply(C.move(sv, '0,714286×2−0,714286', 19), '0,714286×2−0,714286', 'ratio'), '(5÷7)×2−0,714286');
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
assert.strictEqual(C.load({ ...sv, ratio: '5÷8' }, '0,714286').ratio, null, 'ułamek z pamięci musi pasować do liczby');
assert.strictEqual(C.load({ ...sv, ratio: '5÷7' }, '0,714286').ratio, '5÷7');
assert.strictEqual(C.make('0,000001', 0.0000014, '7÷5000000').digits, '0,0000014', 'najkrótszy zapis, bez ogona z floata');

// liczba, która po zaokrągleniu jest zerem, nie ma minusa — wspólne formatowanie pola, wyniku, historii, jednostek i kwot
/** @type {any} */ (globalThis).window = globalThis;
require('../js/format-pl.js');
const FMT = globalThis.window.MATM0_FMT;
for (const [v, max, min, want] of [[-2.9e-7, 6, undefined, '0'], [-0, 6, undefined, '0'], [-0.004, 2, 2, '0,00'], [-0.000001, 6, undefined, '-0,000001'], [-0.005, 2, 2, '-0,01'], [-10, 6, undefined, '-10'], [-2.9e-7, 15, undefined, '-0,00000029']]) {
  assert.strictEqual(FMT.formatLocaleNumber(v, max, min), want, String(v));
}
// łańcuchy po „=” z mnożnikami 10^-7…10^9 jak na ekranie: wynik → pole → dalsze działanie; wyrocznia: decimal.js
const D = require('decimal.js').clone({ precision: 60 });
for (const f of ['numeric-eval', 'smart-quantity', 'smart-parser']) require(`../js/${f}.js`);
const P = globalThis.window.MATM0_PARSER, N = globalThis.window.MATM0_NUMERIC, { formatLocaleNumber } = FMT;
let seed = 2026;
const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff, (seed >> 8) % n), pl = (x) => String(x).replace('.', ',');
const mult = () => { const e = rnd(17) - 7, m = 1 + rnd(9); return e >= 0 ? m + '0'.repeat(e) : '0,' + '0'.repeat(-e - 1) + m; };
let links = 0;
for (let i = 0; i < 400; i++) {
  let a = 1 + rnd(9999), b = 1 + rnd(97), exact = new D(a).div(10).div(b), r = P.evaluate(pl(a / 10) + '÷' + b, {}), path = pl(a / 10) + '÷' + b;
  for (let k = 0; k < 3; k++) {
    const field = formatLocaleNumber(r.value, 6), carry = C.make(field, r.value, r.ratio);
    const m = mult(), sub = rnd(3) ? '' : '−' + rnd(9999), next = field + '×' + m + sub;
    path += ' = ×' + m + sub;
    const moved = C.move(carry, next, next.length);
    assert.ok(moved || N.tryExactCalc(field), path);
    r = P.evaluate(C.apply(moved, next, 'ratio'), { fromRatio: true });
    exact = exact.mul(m.replace(',', '.')).sub(sub.slice(1) || 0);
    if (r.big || Math.abs(r.value) >= 1e15) break; // [EN] taki wynik zostaje w polu jako działanie
    assert.ok(exact.sub(r.value).abs().lte(exact.abs().mul('1e-14').add('1e-40')), path + ' → ' + r.value + ' zamiast ' + exact);
    assert.strictEqual(r.exact, exact.sub(new D(r.value).toDP(6)).abs().lte(exact.abs().mul('1e-40')), path + ': znak „≈”');
    links++;
  }
}
assert.ok(links > 700, String(links));
console.log('✅ result-carry: zapis pełnej wartości OK');
