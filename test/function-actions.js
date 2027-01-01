// Wzór funkcji w polu kalkulatora (f(x) = …, h(t) = …, y = …): polecenia pod polem liczą, a zapisana funkcja niczego nie psuje.
// Wartości sprawdzane niezależnie: Math.* i iloraz różnicowy, nie silnik aplikacji. Uruchom: node test/function-actions.js
'use strict';
const { api } = require('./_bootstrap');
const H = global.window.MATM0_HINT, N = global.window.MATM0_NUMERIC;
let pass = 0, fail = 0;
const ok = (name, cond, got) => { if (cond) pass++; else { fail++; console.log('  ✗', name, '→', JSON.stringify(got)); } };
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
];
for (const [q, js, name] of DEFS) {
    const chips = H.getLiveHints(q), d = H.functionDef(q);
    ok(q + ': polecenia', H.isFunctionOfX(q) && labels(q).slice(0, name ? 3 : 2).join() === ['Pochodna', 'Wykres'].concat(name ? ['Zapisz ' + name + '(x)'] : []).join(), labels(q));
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
ok('f(2)=5 bez zapisanej f jak dotąd', ev('f(2)=5').text === 'f = 5/2', ev('f(2)=5').text);

console.log(`${fail ? '❌' : '✅'} function-actions: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
