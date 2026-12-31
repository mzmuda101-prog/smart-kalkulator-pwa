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
kept('0,033333²', 9, F + '²');
for (const [next, caret] of [['0,0333333', 9], ['0,03333', 7], ['30,033333', 1], ['0,0333335', 9], ['0,033 333', 6], ['1 0,033333', 2], ['0,033333 3', 10], ['0,033333,2', 10], ['0,044444', 8], ['', 0], ['0,043333', 4]]) {
  assert.strictEqual(C.move(c, next, caret), null, next);
}
// takich samych cyfr nikt w nowym tekście nie szuka: miejsce wyniku mówi kursor albo szablon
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
for (const f of ['0,714286−0,714286', '0,714286 - 0.714286']) assert.strictEqual(C.open(C.move(sv, f, f.length), f), null, f);
assert.strictEqual(C.apply(C.move(neg, '-0,714286+0,714286', 18), '-0,714286+0,714286'), '-0,714286+0,714286');
assert.strictEqual(C.open({ ...neg, field: '0,714286−0,714286', at: 0 }, '0,714286−0,714286'), null, 'skasowany minus przed wynikiem');
const ov = C.open(C.move(sv, '0,714286×2−0,714286', 19), '0,714286×2−0,714286');
assert.ok(/^0,714285714285714\d*00×2−0,714286$/.test(ov.text) && ov.literals[0].ratio === '5÷7' && ov.text.startsWith(ov.literals[0].text), JSON.stringify(ov));
// ujemny wynik widoczny jako 0: minus jest w zapisie, a do działania wchodzi w nawiasie
const tiny = C.make('0', -1e-7, '1÷10000000'), tm = C.move(tiny, '0^2', 3);
assert.strictEqual(tiny.digits, '-0,0000001');
assert.strictEqual(C.apply(tm, '0^2'), '(-0,0000001)^2');
assert.strictEqual(C.value(C.load(JSON.parse(JSON.stringify(tiny)), '0')), -1e-7);
assert.strictEqual(C.load({ ...c, digits: '-0,0333333' }, '0,033333'), null, 'minus tylko pod widocznym zerem');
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
// wynik po „=” i dalsze działanie, jak _evalWithCarry w app.js
const next = (carry, field) => {
  const o = C.open(carry, field), run = (x) => P.evaluate(x.text, { literals: x.literals });
  if (!o) return P.evaluate(field, {});
  const res = run(o);
  return res._exactKnown ? res : C.settle(res, run(C.open(carry, field, true)));
};
const shown = (r) => (r.big ? r.text : formatLocaleNumber(r.value, 6));
for (let i = 0; i < 400; i++) {
  let a = 1 + rnd(9999), b = 1 + rnd(97), sg = rnd(3) ? '' : '-', exact = new D(sg + a).div(10).div(b), r = P.evaluate(sg + pl(a / 10) + '÷' + b, {}), path = sg + pl(a / 10) + '÷' + b;
  for (let k = 0; k < 3; k++) {
    const field = shown(r), carry = C.make(field, r.value, r.ratio, r.exact);
    const m = mult(), p = [5, 10, 20, 25][rnd(4)], long = '1' + rnd(1e6) + '5' + rnd(1e6) + ',' + (1 + rnd(9));
    const [step, calc] = [['×' + m, (v) => v.mul(m.replace(',', '.'))], ['×' + m + '−' + a, (v) => v.mul(m.replace(',', '.')).sub(a)], ['+' + p + '%', (v) => v.mul(100 + p).div(100)], ['×' + p + '%', (v) => v.mul(p).div(100)], ['+' + long, (v) => v.add(long.replace(',', '.'))]][rnd(5)];
    const f = field + step;
    path += ' = ' + step;
    r = next(C.move(carry, f, f.length), f);
    exact = calc(exact);
    if (r.big || Math.abs(r.value) >= 1e15) { // [EN] taki wynik zostaje w polu jako działanie
      assert.ok(exact.sub(r.big ? r.bigStr : r.value).abs().lte(exact.abs().mul('1e-14')), path + ' → ' + shown(r));
      break;
    }
    assert.ok(exact.sub(r.value).abs().lte(exact.abs().mul('1e-14').add('1e-40')), path + ' → ' + r.value + ' zamiast ' + exact);
    assert.strictEqual(r.exact, exact.sub(new D(r.value).toDP(6)).abs().lte(exact.abs().mul('1e-40')), path + ': znak „≈”');
    links++;
  }
}
assert.ok(links > 700, String(links));
// ułamek i „dokładne” tylko z dokładnych liczb; przybliżenie na 15 cyfrach dochodzi do prawdziwej liczby albo zostaje przybliżeniem
for (const [chain, want, exact] of [
  [['3^0,5', '×2', '^2−12'], '0', true], [['2^0,5', '×2', '^2−8'], '0', true], [['sin(45)', '×2', '^2−2'], '0', true], [['cos(30)', '×2', '^2−3'], '0', true], [['cbrt(2)', '×2', '^3−16'], '0', true],
  [['3^0,5', '×2'], '3,464102', false], [['pi', '×10^16'], '31 415 926 535 897 900', false], [['3^0,5', '+123456789012345,1'], '123 456 789 012 346,832051', false],
  [['0,1÷3', '+123456789012345,1'], '123 456 789 012 345,133333', false], [['0,1÷3', '+12345678901234,56'], '12 345 678 901 234,593333', false], [['1÷3', '×3+12345678901234567890'], '12 345 678 901 234 567 891', true],
  [['1÷3', '×10%', '×3000000000000000'], '100 000 000 000 000', true], [['1÷3', '×10%', '×30−1'], '0', true], [['100÷3', '+20%'], '40', true], [['10÷3', '+50%'], '5', true], [['1000000÷3', ' tys', '×3'], '1 000 000 000', true],
  [['-1÷10000000', '×10000000'], '-1', true], [['1÷10000000', '×10000000'], '1', true], [['-1÷3000000', '×3000000'], '-1', true], [['-0,0000004', '×10000000'], '-4', true], [['100−100,0000001', '×10000000'], '-1', true],
  [['-1÷10000000', '^2×100000000000000'], '1', true], [['-1÷10000000', '+20%', '×10000000'], '-1,2', true], [['5÷7', '−0,714286', '×10000000'], '0', true],
]) {
  let r = P.evaluate(chain[0], {});
  for (const step of chain.slice(1)) { const field = shown(r), f = field + step; r = next(C.move(C.make(field, r.value, r.ratio, r.exact), f, f.length), f); }
  assert.strictEqual(shown(r).replace(/\s/g, ' '), want, chain.join(' = '));
  assert.strictEqual(r.exact, exact, chain.join(' = ') + ': znak „≈”');
}
// powyżej zakresu floata (1,797·10^308) zostaje wielka liczba z silnika, z „≈”: nie Infinity ani 0
for (const [e, step, head, digits] of [['pi', '×10^310', '314159265358979', 311], ['-pi', '×10^310', '-314159265358979', 312], ['2^0,5', '×10^310', '141421356237', 311], ['3^0,5', '×10^400', '173205080756', 401]]) {
  const r = P.evaluate(e, {}), field = shown(r), f = field + step, big = next(C.move(C.make(field, r.value, r.ratio, r.exact), f, f.length), f);
  assert.deepStrictEqual([big.big, big.exact, big.bigStr.startsWith(head), big.bigStr.length], [true, false, true, digits], e + ' = ' + step);
}
const huge = (h) => ({ big: true, bigStr: h + '0'.repeat(293), text: h, exact: false });
for (const [v, w] of [['1797693134862310', '1797693134862320'], ['-1797693134862310', '-1797693134862320'], ['1797693134862320', '1797693134862310']]) {
  const edge = C.settle(huge(v), huge(w)); // na samej granicy: jedna z liczb jeszcze się mieści, druga już nie
  assert.deepStrictEqual([edge.big, edge.bigStr, edge.exact], [true, huge(v).bigStr, false], v);
}
for (const [v, w] of [[1.7e308, Infinity], [1.7e308, -1.7e308], [5, NaN]]) {
  const r = C.settle({ value: v, unit: null, exact: true }, { value: w, unit: null });
  assert.deepStrictEqual([r.value, r.exact], [v, false], v + ' ' + w);
}
// ans: ułamek, przybliżenie albo dokładnie to, co w zapisie
for (const [e, ans, ratio, want, exact] of [['ans×3', 0.333333333333333, '1÷3', 1, true], ['ans×2', 1.73205080756888, null, 3.46410161513776, false], ['ans×2', 0.25, null, 0.5, true], ['ans+1', 123456789012345, '', 123456789012346, true], ['ans+1', 123456789012345, undefined, 123456789012346, true]]) {
  const r = P.evaluate(e, { lastAnswer: ans, lastAnswerRatio: ratio });
  assert.deepStrictEqual([r.value, r.exact, !!r.ratio], [want, exact, false], e + ' ' + ans);
}

// Każdy klawisz z szablonem i ⌫, z każdym zaznaczeniem: wynik jest tam, gdzie trafiły jego cyfry, a zastąpiony znika. Wzorzec: to samo z wynikiem o cyfrach, których nie ma nigdzie indziej.
const FK = require('../js/formula-keys.js'), FT = require('../js/formula-tree.js');
const keys = [...Object.values(FK.PAGES).flat().flatMap((k) => [k, ...(k.alts || [])]).filter((k) => k && (k.tpl || k.smart || k.ins)), { label: '√□', tpl: '√(□)' }, { label: 'log₂', tpl: 'log_2(□)' }, { label: '1/□', tpl: '1/(□)' }, { label: '□/□', smart: 'frac' }, { label: '^', smart: 'pow' }, { label: '2', ins: '2' }, { label: '3', ins: '3' }, { label: '(□)', tpl: '(□)' }, { label: '÷', ins: '÷' }];
let tried = 0, stayed = 0;
for (const [pre, post] of [['', ''], ['2+', ''], ['2×', '+3'], ['2×(', '+2)'], ['√(', ')'], ['(2)/(', ')'], ['', '^(2)']]) {
  for (const [token, unique] of [['2', '9'], ['0,033333', '0,099999']]) {
    const field = pre + token + post, mark = pre + unique + post, cc = { ...C.make(token, token === '2' ? 1.9999996 : T, token === '2' ? '4999999÷2500000' : '1÷30'), field, src: token, at: pre.length };
    const edits = [];
    for (let s0 = 0; s0 <= field.length; s0++) for (let e0 = s0; e0 <= field.length; e0++) {
      for (const k of keys) edits.push(['klawisz ' + k.label, (v) => FK.insertTemplate(v, s0, e0, k).value, s0, e0]);
      edits.push(['⌫', (v) => FK.smartBackspace(v, s0, e0).value, s0, e0]);
    }
    for (const [name, edit, s0, e0] of edits) {
      const m = edit(mark), at = m.indexOf(unique), got = C.follow(cc, edit), a = edit(field);
      const alone = at >= 0 && !/[\d.,]\s*$/.test(m.slice(0, at)) && !/^(?:[.,]|\s*\d)/.test(m.slice(at + unique.length));
      assert.strictEqual(got ? got.at : -1, alone ? at : -1, `${field} [${s0},${e0}] ${name} → ${a}`);
      tried++; if (got) stayed++;
    }
    const tree = FT.fromExpr(field);
    if (!tree || FT.toExpr(tree) !== field) continue;
    const st = FT.createState(tree, FT.cursorFromRange(tree, field.length, field.length)), at0 = pre.length + token.length - 1;
    for (const [op, want] of [[FT.insertNode(st, 'frac'), true], [FT.insertNode(st, 'pow'), true], [FT.insertChar(st, '+'), true], [FT.insertTemplate(st, '√(□)'), true]]) {
      const pos = FT.trackPos(tree, op.tree, at0);
      assert.strictEqual(pos >= 0, want, field);
      assert.ok(C.place(cc, FT.toExpr(op.tree), pos - token.length + 1), field + ' → ' + FT.toExpr(op.tree));
    }
    if (!post) assert.strictEqual(FT.trackPos(tree, FT.insertChar(FT.backspace(st), token.slice(-1)).tree, at0), -1, 'ta sama cyfra wpisana od nowa to już nie wynik');
  }
}
assert.ok(tried > 5000 && stayed > 1000, tried + ' ' + stayed);

// ── Znaczek „?”: znaki niepewnego odczytu nadal stoją w polu w tej samej kolejności ──
for (const [read, on, off] of [
  ['125+37', ['125+37', '125+(37)/(5)', '125*2+37', '(125+37)/5', '125+37+5', '5+125+37', '−125+37', '√(125+37)', '(125+37)^(2)', '125 + 37', '125,+37', 'lim x→0 125+37', 'd^2/dx^2 125+37'], ['125+375', '125-37', '5125+37', '125+38', '125+3', '1925+37', '37+125', '125,5+37', '']],
  ['162', ['162+5', '162×2', '(162)/(□)', '162 zł'], ['1625', '1162', '16', '167']],
  ['7?2', ['7?2', '7?2+1'], ['7*2', '7+2', '72']],
  ['12+12+12', ['12+12+(12)/(5)', '12+(12)^(2)+12'], ['12+12', '12+1212']],
  ['-5', ['-(5)/(2)', '−5×2', '-5'], ['5', '-52']],
  ['1/3+1/7', ['(1)/(3)+(1)/(7)', '1÷3+1:7', '((1)/(3)+(1)/(7))²'], ['1/3−1/7', '1/3+1/17']],
  ['17 911,03', ['17 911.03+2', '(17 911,03)/(2)'], ['17 911,035', '17 912,03']],
  ['2·x−sin(x)', ['2*x-sin(x)', '2×x−3sin(x)'], ['2·xy−sin(x)', '2·x−cos(x)']],
  [',5', ['.5', ',5+1'], ['5', ',55']],
]) {
  for (const f of on) assert.ok(C.stands(read, f), `${read} → ${f}: znaczek ma być`);
  for (const f of off) assert.ok(!C.stands(read, f), `${read} → ${f}: znaczka ma nie być`);
}
/** Ta sama reguła napisana drugi raz inaczej: czytnik znak po znaku i najdłuższy wspólny podciąg. */
const SAME = { '·': '*', '×': '*', '⋅': '*', '−': '-', '–': '-', ':': '/', '÷': '/' };
function pieces(s) {
  const out = [], dig = (c) => c >= '0' && c <= '9', sep = (c) => c === ',' || c === '.', let_ = (c) => !!c && c.toLowerCase() !== c.toUpperCase();
  for (let i = 0; i < s.length;) {
    if (dig(s[i]) || (sep(s[i]) && dig(s[i + 1]))) {
      let t = '';
      while (dig(s[i])) t += s[i++];
      if (sep(s[i]) && dig(s[i + 1])) { t += '.'; i++; while (dig(s[i])) t += s[i++]; }
      out.push(t);
    } else if (let_(s[i])) { let t = ''; while (let_(s[i])) t += s[i++]; out.push(t); }
    else { if (!' ()[]'.includes(s[i])) out.push(SAME[s[i]] || s[i]); i++; }
  }
  return out;
}
function rule(read, field) {
  const a = pieces(read), b = pieces(field), t = a.map(() => b.map(() => 0));
  a.forEach((x, i) => b.forEach((y, j) => { t[i][j] = x === y ? 1 + (i && j ? t[i - 1][j - 1] : 0) : Math.max(i ? t[i - 1][j] : 0, j ? t[i][j - 1] : 0); }));
  return !a.length || (b.length > 0 && t[a.length - 1][b.length - 1] === a.length);
}
const pick = (l) => l[rnd(l.length)];
const seen = [0, 0];
for (const read of ['125+37', '162', '-5', '12+12+12', '7?2', '1/3+1/7', '(1)/(3)+(1)/(7)', '17 911,03', '2·x−sin(x)', '8 cm', '√(50)']) for (let run = 0; run < 250; run++) {
  let v = read;
  for (let i = 0; i < 12; i++) {
    const s0 = rnd(v.length + 1), e0 = rnd(3) ? s0 : Math.min(v.length, s0 + 1 + rnd(3)), how = rnd(4);
    v = how === 0 ? FK.smartBackspace(v, s0, e0).value : how === 1 ? FK.insertTemplate(v, s0, e0, pick(keys)).value : how === 2 && rnd(2) ? read : v.slice(0, s0) + pick([...'0123757+−-*×·/÷:,.() x²%', ' + ', '12', 'sin(', '*2']) + v.slice(e0);
    const want = rule(read, v);
    assert.strictEqual(C.stands(read, v), want, `${read} → ${v}`);
    seen[+want]++;
  }
}
assert.ok(Math.min(...seen) > 5000, seen.join(' '));
// Klawisz wstawiony między znaki (nie w liczbę ani nazwę) bez zaznaczenia nie gubi ostrzeżenia, chyba że jego znak skleja się z liczbą albo nazwą obok.
for (const read of ['125+37', '12+12+12', '-5', '(1)/(3)+(1)/(7)', '1/3+1/7', '2·x−sin(x)']) for (let p = 0; p <= read.length; p++) {
  const same = (c, d) => !!c && !!d && (/[\d,.]/.test(c) ? /[\d,.]/ : /\p{L}/u.test(c) ? /\p{L}/u : /^$/).test(d), before = read.slice(0, p), after = read.slice(p);
  if (same(before.slice(-1), after[0])) continue;
  for (const k of keys) {
    const a = FK.insertTemplate(read, p, p, k).value, glued = (a.endsWith(after) && same(a[a.length - after.length - 1], after[0])) || (a.startsWith(before) && same(before.slice(-1), a[p]));
    assert.ok(glued || C.stands(read, a), `${read} [${p}] ${k.label} → ${a}`);
  }
}
console.log('✅ result-carry: zapis pełnej wartości OK');
