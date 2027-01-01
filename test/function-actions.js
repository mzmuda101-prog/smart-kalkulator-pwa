// @ts-check
// Wzór funkcji w polu kalkulatora (f(x) = …, h(t) = …, y = …): polecenia pod polem liczą, a zapisana funkcja niczego nie psuje.
// Wartości sprawdzane niezależnie: Math.* i iloraz różnicowy, nie silnik aplikacji. Uruchom: node test/function-actions.js
'use strict';
const { api } = require('./_bootstrap');
const H = global.window.MATM0_HINT, N = global.window.MATM0_NUMERIC;
let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) pass++; else { fail++; console.log('  ✗', name, '→', JSON.stringify(got)); } };
/** @param {any} a @param {number} b */
const near = (a, b, t = 1e-9) => typeof a === 'number' && Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
const ev = (q) => api.evalCalcExpression(q, { preview: true });
const labels = (q) => H.getLiveHints(q).map((c) => c.label);

const F = (x) => Math.sin(3 * x) / (x * x + Math.sin(5 * x) * Math.cos(4 * x));
const MATEUSZ = 'f(x) = sin(3x) / (x^2 + sin(5x)cos(4x))';
const DEFS = [ // zapis, ta sama funkcja w JS, nazwa do zapisania
    [MATEUSZ, F, 'f'], ['y=sin(3x)/(x^2+sin(5x)cos(4x))', F, ''], ['f(x)=sin3x/(x²+sin5xcos4x)', F, 'f'], ['f(x)=(sin(3x)):(x^2+sin(5x)*cos(4x))', F, 'f'],
    ['g(x)=x^2-3', (x) => x * x - 3, 'g'], ['h(t)=e^(-t)*cos(t)', (t) => Math.exp(-t) * Math.cos(t), 'h'], ['f(x)=2x+1', (x) => 2 * x + 1, 'f'], ['f(x)=1/x', (x) => 1 / x, 'f'],
    ['s(t)=5t^2+2t', (t) => 5 * t * t + 2 * t, 's'], ['h(t)=tsin(t)+tan(t)', (t) => t * Math.sin(t) + Math.tan(t), 'h'], ['f(n)=n^2', (n) => n * n, 'f'],
    ['F(X)=X^2+1', (x) => x * x + 1, 'F'], ['f₁(x)=x^2', (x) => x * x, 'f₁'], ['T(t)=20+80e^(-t/5)', (t) => 20 + 80 * Math.exp(-t / 5), 'T'], ['f(x)=sin 3x cos 7x', (x) => Math.sin(3 * x) * Math.cos(7 * x), 'f'],
    ['S(r)=πr^2', (r) => Math.PI * r * r, 'S'], ['f(x)=2πx', (x) => 2 * Math.PI * x, 'f'], ['f(t)=sin(2πt)', (t) => Math.sin(2 * Math.PI * t), 'f'],
    ['f(a)=atan(a)', Math.atan, 'f'], ['f(c)=ctg(c)', (c) => 1 / Math.tan(c), 'f'],
];
for (const [q, js, name] of DEFS) {
    const chips = H.getLiveHints(q), d = H.functionDef(q);
    ok(q + ': polecenia', H.isFunctionOfX(q) && labels(q).slice(0, name ? 3 : 2).join() === ['Pochodna', 'Wykres'].concat(name ? ['Zapisz ' + name + '(' + (/\((\w)\)/.exec(q) || [])[1].toLowerCase() + ')'] : []).join(), labels(q));
    if (!d) continue;
    const graph = N.compileGraphExpression(chips.find((c) => c.graph).graph);
    for (const x of [0.4, 1, 2.3]) ok(`${q}: wykres w ${x}`, near(graph(x), js(x)), graph(x));
    const der = ev(chips.find((c) => c.label === 'Pochodna').replace).text || '';
    const m = /^f′\(([a-z])\) = (.+)$/.exec(der);
    ok(q + ': pochodna liczy', !!m, der);
    if (m) {
        const fn = N.compileGraphExpression(m[2], { vars: [m[1]], rawExpr: true }), h = 1e-6;
        for (const x of [0.4, 1, 2.3]) ok(`${q}: pochodna w ${x}`, near(fn(x), (js(x + h) - js(x - h)) / (2 * h), 1e-4), fn(x));
    }
    if (name) { // zapis → wywołanie
        const save = chips.find((c) => c.save).save;
        api.state.constants = [{ name: save.name, value: save.value, unit: '' }];
        for (const [a, x] of [['2', 2], ['0,5', 0.5], ['1', 1]]) ok(`${q}: ${name}(${a}) po zapisaniu`, near(ev(`${name}(${a})`).value, js(x)), ev(`${name}(${a})`).value);
        api.state.constants = [];
    }
}

// to nie są definicje funkcji: równania liczą się jak dotąd
for (const q of ['2x+1=5', 'z^2+2z+5=0', 'sin(x)=0.5', 'x^2-4=0', 'f(2)=5', 'f(x)>0', 'f(x)=x^2=4', 'h(t)=t*x', 'f(x)=', 'f(x)=sin(x', 'y=5', 'e(x)=', 'f(e)=e^2']) ok('bez poleceń funkcji: ' + q, !H.functionDef(q), H.functionDef(q));
ok('2x+1=5', ev('2x+1=5').text === 'x = 2', ev('2x+1=5').text);
ok('y=2x+1', ev('y=2x+1').text === 'x = (1/2)y − 1/2', ev('y=2x+1').text);
ok('z^2+2z+5=0', /^Brak rozwiązań/.test(ev('z^2+2z+5=0').text), ev('z^2+2z+5=0').text);
// zapisu nie proponujemy, gdy nie da się go potem użyć: stała, e(x), c(x) = symbol Newtona
for (const q of ['f(x)=5', 'e(x)=x^2', 'c(x)=x^2', 'y=x^2', 'x^2']) ok('bez „Zapisz”: ' + q, !labels(q).some((l) => /^Zapisz/.test(l)), labels(q));

// zapisana funkcja nie przejmuje jednostek ani równań
const before = ['300 g', '2 h', '2 kg + 300 g', '100 km/h * 2 h', '5 m', '90 km/h na m/s'].map((q) => [q, ev(q).value, ev(q).unit]);
api.state.constants = [['g', 'x^2-3'], ['h', 'e^(-x)*cos(x)'], ['m', 'x+1'], ['r', '1/x'], ['f', 'sin(3x)/(x^2+sin(5x)cos(4x))']].map(([name, value]) => ({ name, value, unit: '' }));
for (const [q, v, u] of before) ok(q + ' przy zapisanych g, h, m', ev(q).value === v && ev(q).unit === u, [ev(q).value, ev(q).unit]);
ok('g(2)', ev('g(2)').value === 1, ev('g(2)').value);
ok('f(2)=5 to nie f·2=5', ev('f(2)=5').text === null, ev('f(2)=5').text);
ok('g(5)+x=30', ev('g(5)+x=30').text === 'x = 8', ev('g(5)+x=30').text);
ok('x=r(10000000): bez zapisu 1e-7', near(ev('x-r(10000000)=0').value, 1e-7), ev('x-r(10000000)=0'));
ok('definicja zapisanej funkcji dalej ma pochodną', ev('pochodna f(x)=x^2').text === 'f′(x) = 2x', ev('pochodna f(x)=x^2').text);
api.state.constants = [];

// ── recenzje PR #56 ──
/** @param {Record<string, string>} o */
const saved = (o) => { api.state.constants = Object.entries(o).map(([name, value]) => ({ name, value, unit: '' })); };
const working = (/** @type {string} */ q) => api.workingChips(q).map((/** @type {{ label: string }} */ c) => c.label);

// nazwa funkcji zostaje cała przy każdej literze zmiennej; druga zmienna = to nie jest funkcja jednej zmiennej
for (const v of 'abcdfghjklmnopqrstuvwyz') for (const fn of global.window.MATM0_FNS.names) {
    const d = H.functionDef(`h(${v}) = ${fn}(${v})`);
    ok(`h(${v}) = ${fn}(${v})`, !!d && d.bodyX === fn + '(x)', d);
}
for (const q of ['h(t)=t+X', 'h(t)=xsin(t)', 'h(c)=ctan(c)', 'f(x)=sin2(x)']) ok('odrzucone: ' + q, H.functionDef(q) === null, H.functionDef(q));

// funkcja, która nie ma tu wartości albo jest zepsuta, nie wywraca liczenia
saved({ f: 'x!', b: 'sin(x' });
for (const q of ['f(0.5)', 'f(-1)', 'f(1.5)=5', 'f(3)+f(0,5)', 'b(2)']) { let r; try { r = ev(q); } catch (e) { r = { value: String(e) }; } ok(q + ' bez wyjątku', r.value === null, r.value); }
ok('f(5) = 5!', ev('f(5)').value === 120, ev('f(5)').value);

// „Zapisz” nie kasuje stałej liczbowej ani własnej jednostki; funkcję podmienia
api.state.constants = [{ name: 'F', value: '96485', unit: '' }, { name: 'k', value: '', unit: 'k', kind: 'unit' }, { name: 'sztuki', value: '', unit: 's', kind: 'unit' }, { name: 'g', value: 'x^2 + 1', unit: '' }];
const kept = JSON.stringify(api.state.constants);
for (const n of ['f', 'F', 'k', 's']) {
    ok(`zajęta litera ${n}: bez „Zapisz”`, !working(n + '(x)=x^3').some((/** @type {string} */ l) => /^Zapisz/.test(l)), working(n + '(x)=x^3'));
    api.saveFunctionConst({ name: n, v: 'x', value: 'x^3' });
}
ok('stała i jednostki nietknięte', JSON.stringify(api.state.constants) === kept, api.state.constants);
ok('ta sama funkcja z innymi spacjami: bez „Zapisz”', !working('g(x)=x^2+1').includes('Zapisz g(x)'), working('g(x)=x^2+1'));
api.saveFunctionConst({ name: 'g', v: 'x', value: 'x^3' });
ok('funkcja g podmieniona', api.state.constants.length === 4 && ev('g(2)').value === 8, api.state.constants);
// zapis się nie udał → na liście zostaje to, co naprawdę jest w pamięci
const setItem = global.window.localStorage.setItem;
global.window.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
api.saveFunctionConst({ name: 'g', v: 'x', value: 'x^5' });
api.saveFunctionConst({ name: 'q', v: 'x', value: 'x^5' });
global.window.localStorage.setItem = setItem;
ok('nieudany zapis cofnięty', api.state.constants.length === 4 && ev('g(2)').value === 8, api.state.constants);
api.state.constants = [];
api.saveFunctionConst({ name: 'q', v: 'x', value: 'x^5' }); // odświeża listę jednostek: własne „k” ma zniknąć

// dokładnie te polecenia, które działają
for (const [q, want] of /** @type {[string, string][]} */ ([
    ['sin(x)', 'Pochodna,Wykres,Dziedzina,Miejsca zerowe'], [MATEUSZ, 'Pochodna,Wykres,Zapisz f(x)'], ['f(x)=x!', 'Zapisz f(x)'], ['f(t)=5', 'Pochodna,Wykres'],
    ['f(x)=floor(x)', 'Wykres,Zapisz f(x)'], ['f(x)=1/floor(x)', 'Wykres,Zapisz f(x)'], ['f(x)=(x^2-4):(x+1)', 'Pochodna,Wykres,Zapisz f(x),Dziedzina,Miejsca zerowe'],
    ['x(t)=cos(t)', 'Pochodna,Wykres,Dziedzina,Miejsca zerowe'], ['y(t)=sin(t)', 'Pochodna,Wykres,Dziedzina,Miejsca zerowe'],
])) ok('polecenia: ' + q, working(q).join() === want, working(q));
ok('ceil, round: bez fałszywej Dziedziny', ['f(x)=ceil(x)', 'f(x)=round(x)'].every((q) => !working(q).includes('Dziedzina')), working('f(x)=round(x)'));
for (const q of ['f(t)=5', 'h(t)=0', 'g(n)=3', 'f(x)=3x:2', 'h(t)=sin(t)']) { const c = H.getLiveHints(q).find((/** @type {any} */ x) => x.graph); ok('Wykres działa: ' + q, api.parseCommandSeries(c.graph)[0].type === 'function', c); }

// wykres wywołania zapisanej funkcji: argument trafia w miejsce x
/** @param {string} q @param {number} x */
const graphAt = (q, x) => { const s = api.parseCommandSeries(q)[0]; return s.type === 'function' && s.spec.expr ? N.compileGraphExpression(s.spec.expr)(x) : s.error || s.type; };
const BODIES = /** @type {[string, (x: number) => number][]} */ ([
    ['x^2+1', (x) => x * x + 1], ['sin 3x cos 7x', (x) => Math.sin(3 * x) * Math.cos(7 * x)], ['sin²3x', (x) => Math.sin(3 * x) ** 2], ['max(x;2)+exp(x)', (x) => Math.max(x, 2) + Math.exp(x)],
    ['2xsin(x)', (x) => 2 * x * Math.sin(x)], ['log_2(x)', Math.log2], ['log₂ x', Math.log2], ['√x', Math.sqrt], ['root(3;x)', Math.cbrt], ['|x|', Math.abs], ['2^-x', (x) => 2 ** -x], ['π*x', (x) => Math.PI * x], ['x²3', (x) => 3 * x * x], ['1/x', (x) => 1 / x],
]);
for (const [body, js] of BODIES) {
    saved({ f: body });
    for (const x of [1, 2, 3]) for (const [q, want] of /** @type {[string, number][]} */ ([['f(x)', js(x)], ['f(2x)', js(2 * x)], ['f(x+1)', js(x + 1)], ['f(2)', js(2)], ['y=2*f((x+1)*2)+1', 2 * js((x + 1) * 2) + 1]])) ok(`f = ${body}: ${q} w ${x}`, near(graphAt(q, x), want), graphAt(q, x));
}
saved({ f: 'x^2+1', h: 'x^3', m: 'x+1', x: 'cos(x)', y: 'sin(x)', t: 'x^2' });
ok('nagłówek f(x)=', near(graphAt('f(x)=sin(x)', 1), Math.sin(1)), graphAt('f(x)=sin(x)', 1));
ok('nagłówek h(t)=', near(graphAt('h(t)=sin(t)', 1), Math.sin(1)), graphAt('h(t)=sin(t)', 1));
ok('y=x^2 przy zapisanych x, y', graphAt('y=x^2', 3) === 9, graphAt('y=x^2', 3));
ok('krzywa parametryczna przy zapisanych x, y, t', api.parseCommandSeries('x(t)=cos(t); y(t)=sin(t)')[0].spec.kind === 'parametric', api.parseCommandSeries('x(t)=cos(t); y(t)=sin(t)'));
ok('opcja u=m', api.parseCommandSeries('x=120/4 ,, u=m')[0].raw === 'x=120/4 ,, u=m', api.parseCommandSeries('x=120/4 ,, u=m')[0].raw);

// jednostki i równania z wywołaniem, którego nie umiemy policzyć: brak wyniku, nigdy zły
saved({ h: 'x^2+1', d: 'x^2+1', K: 'x^2+1', F: 'x^2+1', C: 'x^2+1' });
saved({ kw: 'x^2' });
ok('kw 5: nazwa jak jednostka, argument po spacji', ev('kw 5').value === 25, ev('kw 5').value);
saved({ h: 'x^2+1', d: 'x^2+1', K: 'x^2+1', F: 'x^2+1', C: 'x^2+1' });
for (const q of ['100 km/h 2', '2 d + 12 h', '300 K', '100 F', '25 C']) ok(q + ' to nie wywołanie funkcji', ev(q).value === null, ev(q).value);
saved({ f: 'x^2+1', h: 'sqrt(x)' });
ok('f(−2): minus z klawiatury aplikacji', ev('f(−2)').value === 5, ev('f(−2)').value);
for (const q of ['f(−2)=5', 'f(1/2)=5', 'f(1+1)=5', 'f(f(1))=5', '2f(2)=5', 'h(-1)=2', 'f(2)+f(1/2)=3']) ok(q + ' bez fałszywego rozwiązania', ev(q).text === null && ev(q).value === null, ev(q).text);
ok('równanie z nawiasem liczy się dalej', ev('3(x+1)=6').text === 'x = 1', ev('3(x+1)=6').text);
api.state.constants = [];
ok('f(2)=5 bez zapisanej f jak dotąd', ev('f(2)=5').text === 'f = 5/2', ev('f(2)=5').text);

console.log(`${fail ? '❌' : '✅'} function-actions: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
