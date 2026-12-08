// TextFlow (js/text-flow.js): które litery zostają i dojeżdżają, a które wymieniamy.
// Uruchom: node test/text-flow.js
'use strict';
const assert = require('assert');
const { match } = require('../js/text-flow.js');

const cases = [
    // [prev, next, pre, suf]
    ['x₁ = 2', 'x₁ = 2, x₂ = 3', 6, 0],              // dopisany koniec: cały stary napis zostaje
    ['np. 100 zł + 23% vat', 'np. ile dni do 25.12', 4, 0],
    ['wtorek, 25 grudnia', 'środa, 25 grudnia', 0, 12],
    ['aa', 'aaa', 2, 0],                             // koniec nie zachodzi na początek
    ['aaa', 'aa', 2, 0],
    ['', 'abc', 0, 0],
    ['abc', '', 0, 0],
    ['x₁ = 2, x₂ = 3', 'x₁ = 0, x₂ = 5', 5, 0],
];
for (const [a, b, pre, suf] of cases) {
    assert.deepStrictEqual(match(a, b), { pre, suf }, JSON.stringify([a, b]));
    const m = match(a, b);
    assert.ok(m.pre + m.suf <= Math.min(a.length, b.length), 'bez nakładania: ' + JSON.stringify([a, b]));
}
console.log('✅ text-flow: ' + cases.length + ' ok');
