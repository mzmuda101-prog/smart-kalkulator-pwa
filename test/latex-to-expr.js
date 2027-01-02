// Tłumacz LaTeX → zapis parsera (js/latex-to-expr.js).
// Uruchom: node test/latex-to-expr.js
// Bramka: odczyty modelu OCR (test/fixtures/formula-ocr-outputs.json) muszą dać to samo zadanie
// co test/limits-zestaw.json — min. MIN_SAME z 58, i każde trafienie ma się rozwiązać.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
const C = require(path.join(root, 'js', 'math-calculus.js'))._core;
require(path.join(root, 'js', 'math-limits.js'));
const { latexToExpr, rootLost, isFormulaPart, sameRead, clipboardToExpr } = require(path.join(root, 'js', 'latex-to-expr.js'));
const ZESTAW = require('./limits-zestaw.json');
const OCR = require('./fixtures/formula-ocr-outputs.json');

const MIN_SAME = 51;
const NOPE = 'Jeszcze tego nie rozwiążę';
let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}

// Liczba mieszana (zdjęcie 2026-12-23: 3½ czytane jako 3·½, pewne 1,5): w druku 3½ to 3+½. Trzecie pole: wartość policzona ręcznie
// (przy x podstawione x = 2), null = tylko zapis; czwarte: „sprawdź”.
for (const [l, want, val, unsure] of /** @type {[string, string, number|null, boolean?][]} */ ([
    ['3 \\frac { 1 } { 2 }', '3+1/2', 3.5],
    ['1 2 \\frac { 3 } { 4 }', '12+3/4', 12.75],
    ['2 { \\textstyle \\frac { 1 } { 3 } } + 1 { \\textstyle \\frac { 1 } { 2 } }', '(2+1/3)+(1+1/2)', 23 / 6],
    ['4 \\frac { 3 } { 4 } - 1 \\frac { 1 } { 2 }', '(4+3/4)-(1+1/2)', 3.25],
    ['- 1 { \\frac { 1 } { 2 } }', '-(1+1/2)', -1.5],
    ['2 \\div 3 \\frac { 1 } { 2 }', '2/(3+1/2)', 4 / 7],
    ['5 \\frac { 2 } { 5 } \\cdot 2', '(5+2/5)*2', 10.8],
    ['\\frac { 3 \\frac { 1 } { 2 } } { 2 }', '(3+1/2)/2', 1.75],
    ['\\sqrt { 2 \\frac { 1 } { 4 } }', 'sqrt(2+1/4)', null],
    ['x = 2 \\frac { 1 } { 3 }', 'x=(2+1/3)', null],
    ['3 { \\textstyle \\frac { 1 } { 2 } } \\, \\mathbf { c m }', '3.5 cm', null, true],
    ['2 \\frac { 1 } { 3 } x', '(2+1/3)x', null, true],
    ['2 \\frac { 1 } { 3 } ( x + 1 )', '(2+1/3)(x+1)', null, true],
    ['2 \\frac { 1 } { 3 } \\frac { 3 } { 4 }', '(2+1/3)*3/4', 1.75, true],
    ['2 \\frac { 1 } { 2 } ^ { 2 }', '(2+1/2)^2', null, true],
    ['\\sin 3 \\frac { 1 } { 2 }', 'sin(3+1/2)', null, true],
    ['3 \\quad \\frac { 1 } { 2 }', '3+1/2', 3.5, true],
    ['( 1 \\frac { 1 } { 2 } ) ^ { 2 }', '(1+1/2)^2', null],
    ['\\lim _ { x \\to 2 } 3 \\frac { 1 } { 2 } + x', 'lim x→2 (3+1/2)+x', null],
    ['2 \\frac { 1 } { 2 } 3 \\frac { 1 } { 4 }', '(2+1/2)*(3+1/4)', 8.125, true],
    ['2 \\frac { 1 } { 2 } 3 \\frac { 1 } { 4 } \\mathrm { c m }', '(2+1/2)*3.25 cm', null, true],
    ['1 \\frac { 7 } { 50 } \\mathrm { c m }', '1.14 cm', null, true],
    ['1 \\frac { 1 } { 128 } \\mathrm { k g }', '1.0078125 kg', null, true],
    ['\\sin 3 \\frac { 1 } { 2 } \\mathrm { c m }', 'sin(3.5 cm)', null, true],
    ['2 \\div 3 \\frac { 1 } { 2 } \\mathrm { c m }', '2/3.5 cm', null, true],
    ['\\sum _ { k = 1 } ^ { 3 \\frac { 1 } { 2 } } k', 'Σ(k=1..(3+1/2)) k', null, true],
    // cyfra przed klamrą albo \\mathbf mogła należeć do liczby: 23¼ czy 2·3¼
    ['2 { 3 \\frac { 1 } { 4 } }', '2(3+1/4)', null, true],
    ['2 \\mathbf { 3 \\frac { 1 } { 4 } }', '2(3+1/4)', null, true],
    ['{ 3 \\frac { 1 } { 2 } } x', '(3+1/2)x', null, true],
    ['2 { 3 \\frac { 1 } { 4 } } \\mathrm { c m }', '2*3.25 cm', null, true],
    ['1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 \\frac { 1 } { 2 } \\mathrm { c m }', '123456789012345678.5 cm', null, true],
    ['3 \\frac { 1 } { 2 } | x |', '(3+1/2)|x|', null, true],
    ['| 1 \\frac { 1 } { 2 } - 4 | + | 2 \\frac { 1 } { 2 } |', '|(1+1/2)-4|+|(2+1/2)|', null],
    // zostaje mnożeniem
    ['2 \\cdot \\frac { 1 } { 3 } x', '2*1/3x', null],
    ['3 \\cdot \\frac { 1 } { 2 }', '3*1/2', 1.5],
    ['x \\frac { 1 } { 2 }', 'x*1/2', 1],
    ['\\left( 3 \\right) \\frac { 1 } { 2 }', '(3)1/2', null, true],
    ['( 3 ) \\frac { 1 } { 2 }', '1/2', 0.5, true],
    ['a _ { 3 } \\frac { 1 } { 2 }', 'a_3*1/2', null],
    ['3 \\frac { 5 } { 2 }', '3*5/2', 7.5, true],
    ['0 \\frac { 1 } { 2 }', '0*1/2', 0, true],
    ['0 \\frac { 3 } { 4 } + 1', '0*3/4+1', 1, true],
    ['3 . 5 \\frac { 1 } { 2 }', '3.5*1/2', 1.75, true],
    ['2 \\frac { x } { 3 }', '2x/3', null],
])) {
    const r = latexToExpr(l), v = val === null ? null : Function('x', 'return ' + r.expr)(2);
    ok('liczba mieszana: ' + l, r.expr === want && !!r.uncertain === !!unsure && (val === null || Math.abs(v - val) < 1e-12), [r, v]);
}

ok('liczba mieszana: 2⅓ cm nie ma skończonego zapisu', !!latexToExpr('2 \\frac { 1 } { 3 } \\mathrm { c m }').error);
ok('nawias zapisany wprost to nie liczba mieszana: x(3+26/7) bez „sprawdź”', !latexToExpr('x ( 3 + \\frac { 26 } { 7 } ) \\cdot 30').uncertain);
ok('nawias wpisany wprost zostaje: (3½) i (3+½)', latexToExpr('( 3 \\frac { 1 } { 2 } )').expr === '(3+1/2)' && latexToExpr('( 3 + \\frac { 1 } { 2 } )').expr === '(3+1/2)');
// Wklejanie nie ma jak pokazać „sprawdź”, więc 3½ to liczba mieszana tylko przy jednoznacznym zapisie źródłowym; w innym
// razie wynik jest dokładnie taki jak przed v1.09.82. Trzecie pole: wartość policzona ręcznie (recenzje PR 38).
const HALF = '\\frac{1}{2}';
for (const [tex, want, val] of /** @type {[string, string|null, number?][]} */ ([
    // jednoznaczne: nawias zawsze, bo wklejenie trafia w miejsce kursora
    ['3' + HALF, '(3+1/2)', 3.5], ['(3' + HALF + ')', '(3+1/2)', 3.5], ['(3+' + HALF + ')', '(3+1/2)', 3.5], ['3\\tfrac12', '(3+1/2)', 3.5],
    ['2\\div 1' + HALF, '2/(1+1/2)', 4 / 3], ['5-1' + HALF, '5-(1+1/2)', 3.5], ['2' + HALF + '=\\frac{5}{2}', '(2+1/2)=5/2'],
    ['\\begin{cases} x=1' + HALF + ' \\\\ y=2 \\end{cases}', 'x=(1+1/2); y=2'], ['\\int_{0}^{1' + HALF + '} x \\, dx', 'całka x od 0 do (1+1/2)'],
    // dwuznaczne otoczenie
    ['2\\frac{1}{3}x', '2*1/3x'], ['0' + HALF, '0*1/2'], ['3\\frac{5}{2}', '3*5/2'], ['2{3\\frac{1}{4}}', '23*1/4'], ['2' + HALF + ' 3\\frac{1}{4}', '2*1/2*3*1/4'],
    ['2' + HALF + ' 3\\frac{1}{4}\\mathrm{cm}', null], ['3' + HALF + '\\mathrm{cm}', null], ['1' + HALF + '+2\\frac{1}{3}x', '1*1/2+2*1/3x'], ['\\sqrt3' + HALF, 'sqrt(3)1/2'],
    // z nowym odczytem równość byłaby fałszywa
    ['2' + HALF + '^2=' + HALF, '2*(1/2)^2=1/2'], ['2' + HALF + ' 3\\frac{1}{4}=\\frac{3}{4}', '2*1/2*3*1/4=3/4'], ['8' + HALF + '=4', '8*1/2=4'],
    ['2\\frac{1}{3}\\frac{3}{4}=' + HALF, '2*1/3*3/4=1/2'], ['2' + HALF + '\\frac{2}{5}=\\frac{2}{5}', '2*1/2*2/5=2/5'],
    ['3\\quad' + HALF + '=\\frac{3}{2}', '3*1/2=3/2'], ['3 \\quad ' + HALF + ' = 1.5', '3*1/2=1.5'],
    ['\\sqrt{8' + HALF + '}=2', 'sqrt(8*1/2)=2'], ['\\sqrt{2\\frac{1}{4}}=1.5', 'sqrt(2+1/4)=1.5'], ['|1' + HALF + '-4|=3.5', '|1*1/2-4|=3.5'], ['|1' + HALF + '-4|=2.5', '|(1+1/2)-4|=2.5'],
    ['\\sqrt[3]{3\\frac{3}{8}}=1.5', '∛(3+3/8)=1.5'], ['\\sqrt[3]{16' + HALF + '}=2', '∛(16*1/2)=2'],
    // przerwa albo klamra między liczbą a ułamkiem, także ta, którą wklejanie potem usuwa
    ['3 \\quad ' + HALF, '3*1/2'], ['1\\quad 2' + HALF, '12*1/2'], ['3\\quad{' + HALF + '}', '3*1/2'], ['3\\quad{\\textstyle' + HALF + '}', '3*1/2'],
    ['3\\quad\\,' + HALF, '3*1/2'], ['3\\,\\quad' + HALF, '3*1/2'], ['{3}\\quad' + HALF, '3*1/2'], ['3\\,' + HALF, '3*1/2'],
    ['3\\quad' + HALF + '+1' + HALF, '3*1/2+1*1/2'],
    ['3' + HALF + '+3\\quad' + HALF, '3*1/2+3*1/2'], ['3' + HALF + '+{3}' + HALF, '3*1/2+3*1/2'], // ta sama liczba drugi raz, już z przerwą
    ['\\begin{pmatrix}3 & ' + HALF + '\\\\1 & 2\\end{pmatrix}', '3*1/2; 12'], ['\\begin{pmatrix}1 & 2' + HALF + '\\\\1 & 2\\end{pmatrix}', '12*1/2; 12'],
])) {
    const r = clipboardToExpr('$$' + tex + '$$');
    ok('wklejanie liczby mieszanej: ' + tex, r === want && (val === undefined || Math.abs(Function('return ' + r)() - val) < 1e-12), r);
}
for (const [before, val] of /** @type {[string, number][]} */ ([['10-', 6.5], ['2*', 7], ['7/', 2]])) {
    for (const tex of ['3' + HALF, '(3' + HALF + ')', '(3+' + HALF + ')']) {
        const e = before + clipboardToExpr('$$' + tex + '$$');
        ok('wklejenie ' + tex + ' w polu po „' + before + '”', Function('return ' + e)() === val, e);
    }
}
// MathML: niewidoczny plus (U+2064) między liczbą a ułamkiem to liczba mieszana, tak samo jak zapis bez znaku; gdzie indziej cały zapis zostaje jak przed v1.09.82
const MN = (/** @type {number|string} */ n) => '<mn>' + n + '</mn>', MO = (/** @type {string} */ o) => '<mo>' + o + '</mo>';
const MF = (/** @type {number|string} */ a, /** @type {number|string} */ b) => '<mfrac>' + MN(a) + MN(b) + '</mfrac>';
for (const sep of ['', MO('&#x2064;')]) {
    for (const [xml, want, val] of /** @type {[string, string, number?][]} */ ([
        [MN(2) + sep + MF(1, 3), '(2+1/3)', 7 / 3], [MN(4) + MO('-') + MN(2) + sep + MF(1, 3), '4-(2+1/3)', 5 / 3],
        [MN(2) + sep + MF(1, 3) + MO('⋅') + MN(3), '(2+1/3)*3', 7], [MN(7) + MO('÷') + MN(2) + sep + MF(1, 3), '7/(2+1/3)', 3],
        [MO('-') + MN(2) + sep + MF(1, 3), '-(2+1/3)', -7 / 3], [MO('−') + MN(3) + sep + MF(1, 2), '-(3+1/2)', -3.5],
        [MN(5) + MO('-') + '<mrow>' + MN(1) + sep + MF(1, 2) + '</mrow>', '5-(1+1/2)', 3.5], [MN(2) + MO('÷') + MN(3) + sep + MF(1, 2), '2/(3+1/2)', 4 / 7],
        [MN(3) + sep + MF(1, 2) + MO('×') + MN(2), '(3+1/2)*2', 7], [MN(2) + MO('×') + MN(3) + sep + MF(1, 2), '2*(3+1/2)', 7],
        [MN(2) + sep + MF(1, 3) + '<mi>x</mi>', '2*1/3x'],
    ])) {
        const r = clipboardToExpr('<math>' + xml + '</math>');
        ok('MathML ' + xml, r === want && (val === undefined || Math.abs(Function('return ' + r)() - val) < 1e-12), r);
    }
}
for (const [xml, want] of [
    [MN(2) + MO('&#x2062;') + MF(1, 3), '2*1/3'], [MN(2) + MO('&#x2062;') + MF(1, 3) + MO('+') + MN(1) + MF(1, 2), '2*1/3+(1+1/2)'],
    [MN(2) + MO('&#x2062;') + '<mfrac><mi>x</mi>' + MN(3) + '</mfrac>', '2x/3'],
    // recenzja 2 PR 38: nieużyty U+2064 nigdy nie staje się gołym plusem
    [MN(2) + MO('&#x2062;') + '<mrow>' + MN(3) + MO('&#x2064;') + MF(1, 2) + '</mrow>', '23*1/2'],
    [MN(3) + MO('&#x2064;') + MF(1, 2) + MO('+') + MN(2) + MO('&#x2062;') + MN(3) + MO('&#x2064;') + MF(1, 4), '3*1/2+23*1/4'],
    [MN(1) + '<mspace width="1em"/>' + MN(2) + MO('&#x2064;') + MF(1, 3), '12*1/3'], [MN(1) + '<mtext>&nbsp;</mtext>' + MN(2) + MO('&#x2064;') + MF(1, 3), '12*1/3'],
    [MO('-') + MN(1) + MO('&#x2064;') + MF(3, 2), '-1*3/2'], [MN(5) + MO('-') + MN(1) + MO('&#x2064;') + MF(5, 2), '5-1*5/2'],
    [MN(5) + MO('-') + MN(1) + MN(2) + MO('&#x2064;') + MF(1, 3), '5-12*1/3'], [MN(2) + MO('×') + MN(1) + MN(2) + MO('&#x2064;') + MF(1, 3), '2*12*1/3'],
    [MN(2) + MO('&#x2064;') + MF(5, 3), '2*5/3'], [MN('3.5') + MO('&#x2064;') + MF(1, 2), '3.5*1/2'],
    [MN(1) + MF(1, 2) + MO('+') + MN(2) + MO('&#x2064;') + MF(5, 3), '1*1/2+2*5/3'], ['<mi>x</mi>' + MO('&#x2064;') + '<mi>y</mi>' + MO('+') + MN(1) + MF(1, 2), 'x y+1*1/2'],
    ['<msqrt>' + MN(6) + MN(6) + MF(1, 8) + '</msqrt>', 'sqrt(66*1/8)'], ['<msqrt>' + MN(2) + MF(1, 4) + '</msqrt>', 'sqrt(2+1/4)'],
    // 2·5 z niewidocznym znakiem między cyframi skleja się w 25, więc reszta też zostaje jak była
    [MN(1) + MF(1, 2) + MO('+') + MN(2) + MO('&#x2062;') + MN(5), '1*1/2+25'],
    [MN(3) + '<mspace width="2em"/>' + MF(1, 2), '3*1/2'], [MN(3) + '<mtext>&nbsp;</mtext>' + MF(1, 2), '3*1/2'], [MN(3) + MO('&#x2063;') + MF(1, 2), '3*1/2'],
]) {
    const r = clipboardToExpr('<math>' + xml + '</math>');
    ok('MathML ' + xml, r === want, r);
}
ok('MathML 2⁢x zostaje 2x', clipboardToExpr('<math><mn>2</mn><mo>&#x2062;</mo><mi>x</mi><mo>+</mo><mn>1</mn></math>') === '2x+1');

// Ułamek z kreską jest całością (zgłoszenie 2026-12-23: „÷ \frac{1}{2}” → „/1/2” dawało 71 zamiast 80, a przy samym „2 ÷ ½” 1 zamiast 4,
// bez żadnego „sprawdź”). Nawias tylko tam, gdzie bez niego zmienia się wartość.
for (const [l, want, unsure] of /** @type {[string, string, boolean?][]} */ ([
    ['1 2 \\cdot 5 + 3 \\cdot ( 4 ^ { 2 } \\div 4 ) \\div 2 \\div \\frac { 1 } { 2 } + 8 = ?', '12*5+3*(4^2/4)/2/(1/2)+8', true],
    ['2 \\div \\frac { 1 } { 2 }', '2/(1/2)'],
    ['8 \\div { \\dfrac { 3 } { 4 } } \\div \\frac { 1 } { 2 }', '8/(3/4)/(1/2)'],
    ['\\frac { 1 } { 2 } \\div \\frac { 3 } { 4 }', '1/2/(3/4)'],
    ['\\sin \\frac { x } { 2 }', 'sin(x/2)'],
    ['\\cos ^ { 2 } \\frac { x } { 2 }', 'cos^2(x/2)'],
    ['\\frac { x } { y } ^ { 2 }', '(x/y)^2', true],
    ['8 \\div \\frac { 1 } { 2 } ^ { 2 }', '8/(1/2)^2', true],
    ['\\frac { 6 } { 2 } !', '(6/2)!', true],
    ['5 - \\frac { 1 } { 2 }', '5-1/2'],
    ['3 \\cdot \\frac { 1 } { 2 }', '3*1/2'],
    ['2 ^ { \\frac { 1 } { 2 } }', '2^(1/2)'],
    ['\\frac { \\frac { 1 } { 2 } } { \\frac { 3 } { 4 } }', '(1/2)/(3/4)'],
])) {
    const r = latexToExpr(l);
    ok('ułamek w całości: ' + l, r.expr === want && !!r.uncertain === !!unsure, r);
}
// To samo liczbowo: 1000 losowych wzorów, wartość liczy sam generator (nie apka). Pewny odczyt musi mieć tę samą wartość.
{
    let seed = 20261223;
    const rnd = (/** @type {number} */ n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
    const X = 1.7, num = () => { const n = 2 + rnd(18); return { l: [...String(n)].join(' '), v: n }; };
    const simple = () => (rnd(3) ? num() : { l: 'x', v: X });
    /** @typedef {{ l: string, v: number }} F */
    /** @returns {F} */
    const frac = (/** @type {number} */ d) => { const a = expr(d - 1), b = expr(d - 1); return { l: `\\frac { ${a.l} } { ${b.l} }`, v: a.v / b.v }; };
    /** @returns {F} */
    const atom = (/** @type {number} */ d) => {
        const k = d <= 0 ? 12 : rnd(12);
        if (k < 3) return frac(d);
        if (k === 3) { const e = expr(d - 1); return { l: `( ${e.l} )`, v: e.v }; }
        if (k === 4) { const e = expr(d - 1); return { l: `\\sqrt { ${e.l} }`, v: Math.sqrt(e.v) }; }
        if (k === 5) { const a = frac(d); return { l: `( ${a.l} ) ^ { 2 }`, v: a.v ** 2 }; }
        if (k === 6) { const e = frac(1); return { l: `x ^ { ${e.l} }`, v: X ** e.v }; }
        if (k === 7) { const e = rnd(2) ? frac(1) : simple(), f = rnd(2); return { l: `\\${f ? 'sin' : 'cos'} ${e.l.startsWith('\\') || e.l === 'x' ? e.l : '( ' + e.l + ' )'}`, v: f ? Math.sin(e.v) : Math.cos(e.v) }; }
        // funkcja, ułamek i dalszy czynnik bez znaku mnożenia (sin ½x, cos ⅓π), także z potęgą funkcji
        if (k === 9) {
            const a = num(), b = num(), f = rnd(2), sq = rnd(3) === 0, [tl, tv] = /** @type {[string, number][]} */ ([['x', X], ['\\pi', Math.PI], ['x ^ { 2 }', X * X], ['\\pi x', Math.PI * X]])[rnd(4)];
            const v = f ? Math.sin(a.v / b.v * tv) : Math.cos(a.v / b.v * tv);
            return { l: `\\${f ? 'sin' : 'cos'} ${sq ? '^ { 2 } ' : ''}\\frac { ${a.l} } { ${b.l} } ${tl}`, v: sq ? v * v : v };
        }
        // ułamek w wykładniku funkcji
        if (k === 10) { const a = num(), b = num(); return { l: `\\sin ^ { \\frac { ${a.l} } { ${b.l} } } x`, v: Math.sin(X) ** (a.v / b.v) }; }
        return simple();
    };
    /** @returns {F} */
    const term = (/** @type {number} */ d) => { let a = atom(d); for (let n = rnd(3); n > 0; n--) { const b = atom(d), div = rnd(2); a = { l: `${a.l} ${div ? '\\div' : '\\cdot'} ${b.l}`, v: div ? a.v / b.v : a.v * b.v }; } return a; };
    /** @returns {F} */
    function expr(/** @type {number} */ d) { let a = term(d); for (let n = rnd(2); n > 0; n--) { const b = term(d), sub = rnd(2); a = { l: `${a.l} ${sub ? '-' : '+'} ${b.l}`, v: sub ? a.v - b.v : a.v + b.v }; } return a; }
    let n = 0, sure = 0, unread = 0; /** @type {string[]} */ const bad = [];
    while (n < 1000) {
        const w = expr(2);
        if (!Number.isFinite(w.v) || Math.abs(w.v) > 1e9 || Math.abs(w.v) < 1e-9) continue;
        n++;
        const r = latexToExpr(w.l);
        let v = NaN;
        try { v = C.evalExpr(C.fromAst(S._core.parse(r.expr, { calculus: true })), { x: X }); } catch { /* brak wartości */ }
        if (!Number.isFinite(v)) { unread++; continue; } // błąd tłumacza albo zapis, którego kroki nie liczą
        if (Math.abs(v - w.v) <= 1e-6 * Math.max(1, Math.abs(w.v))) { if (!r.uncertain) sure++; } else bad.push(`${r.uncertain ? '(sprawdź) ' : 'PEWNY '}${w.l} → ${r.expr} = ${v}, a wzór = ${w.v}`);
    }
    if (process.argv.includes('--licz')) console.log(`losowe wzory: ${n}, pewne i dobre ${sure}, zła wartość ${bad.length} (pewnych ${bad.filter((b) => b.startsWith('PEWNY')).length}), bez wartości ${unread}`);
    ok('1000 losowych wzorów: wartość zapisu = wartość wzoru', !bad.length, bad.sort((a, b) => a.length - b.length).slice(0, 3));
    ok('losowe wzory: większość da się policzyć', unread < 100, unread);
}

// „:” = dzielenie (polska szkoła, zgłoszenia 2026-12-12), ale zawsze do sprawdzenia: model czyta też kropkę mnożenia jako „:”
for (const [l, want] of [['3 6 : ( 4 + 2 ) \\cdot 3 + 1 4', '36/(4+2)*3+14'], ['4 8 : 6 \\cdot ( 7 - 4 ) + \\sqrt { 6 4 }', '48/6*(7-4)+sqrt(64)']]) {
    const r = latexToExpr(l);
    ok('„:” jako dzielenie, do sprawdzenia: ' + l, r.expr === want && r.uncertain === true && r.check === 'suspect', r);
}
// „=” na końcu (zeszyt Mateusza 2026-12-12: „48:6·(7−4)+√64−2³=”) = „policz to”, nie śmieć przy relacji.
// Same liczby — pewne; z niewiadomą prawa strona mogła się urwać → do sprawdzenia.
for (const [l, want, unsure] of [
    ['7 2 \\cdot 3 - 5 =', '72*3-5', false],
    ['2 + 2 = ?', '2+2', false],
    // argumentem funkcji jest ułamek razem z dalszymi czynnikami (recenzja PR 34: cos(1/3)pi było pewne)
    ['\\cos \\frac { 1 } { 3 } \\pi', 'cos(1/3*pi)', false],
    ['\\cos \\frac { 2 } { 3 } \\pi + 1', 'cos(2/3*pi)+1', false],
    ['\\sin \\frac { 1 } { 2 } x \\cos \\frac { 1 } { 2 } x', 'sin(1/2*x)cos(1/2*x)', false],
    ['\\cos ^ { 2 } \\frac { 1 } { 2 } x ^ { 2 }', 'cos^2(1/2*x^2)', false],
    ['\\lim _ { x \\to 0 } \\frac { \\sin \\frac { 1 } { 2 } x } { x }', 'lim x→0 (sin(1/2*x))/x', false],
    ['\\ln \\frac { 1 } { 2 } \\cdot 3', 'ln(1/2)*3', true],
    // niejednoznaczne: nigdy pewne
    ['\\sin \\frac { x } { 2 } y', 'sin(x/2*y)', true],
    ['\\sin \\frac { x } { 2 } ( x + 1 )', 'sin(x/2)(x+1)', true],
    ['\\sin \\frac { x } { 2 } \\frac { x } { 3 }', 'sin(x/2)*x/3', true],
    ['\\ln \\frac { x } { 2 } \\sqrt { x }', 'ln(x/2)sqrt(x)', true],
    ['\\sin \\frac { 1 } { 2 } \\alpha', 'sin(1/2)', true],
    ['2 \\cos \\frac { 1 } { 2 } { \\alpha }', '2cos(1/2)', true],
    ['\\sin \\frac { 1 } { 2 } x \\beta', 'sin(1/2*x)', true],
    ['\\sin \\frac { 1 } { 2 } | x |', 'sin(1/2)|x|', true],
    ['\\cos \\frac { 2 } { 3 } \\cdot \\pi', 'cos(2/3)*pi', true],
    ['\\sin ^ { - 1 } \\frac { 1 } { 2 }', 'sin^(-1)(1/2)', true],
    ['\\cos ^ { - 1 } \\frac { 1 } { 2 }', 'cos^(-1)(1/2)', true],
    ['\\tan ^ { - 1 } \\frac { x } { 2 }', 'tan^(-1)(x/2)', true],
    ['\\cos \\frac { 1 } { 3 } \\pi e ^ x', 'cos(1/3*pi*e^x)', true],
    ['\\sin \\frac { 1 } { 2 } e ^ { x }', 'sin(1/2*e^x)', true],
    ['\\ln \\frac { 1 } { 2 } e ^ { x }', 'ln(1/2*e^x)', true],
    ['\\sin \\frac { 1 } { 2 } e', 'sin(1/2*e)', true],
    ['\\sin \\frac { 1 } { 2 } \\exp ( x )', 'sin(1/2)exp(x)', true],
    ['| \\sin \\frac { 1 } { 2 } | x | |', '|sin(1/2)|x||', true],
    ['| \\sin \\frac { 1 } { 2 } | x | + 1 |', '|sin(1/2)|x|+1|', true],
    // kropka przed następną funkcją i koniec argumentu są jednoznaczne
    ['2 \\sin \\frac { x } { 2 } \\cdot \\cos \\frac { x } { 2 }', '2sin(x/2)*cos(x/2)', false],
    ['\\sin \\frac { x } { 2 } \\times 3', 'sin(x/2)*3', false],
    ['\\sin \\frac { 1 } { 2 } \\div 3', 'sin(1/2)/3', false],
    ['| x | + | \\sin \\frac { x } { 2 } |', '|x|+|sin(x/2)|', false],
    ['| \\sin \\frac { x } { 2 } | + 1', '|sin(x/2)|+1', false],
    ['\\sin \\frac { x } { 2 } = \\frac { 1 } { 2 }', 'sin(x/2)=1/2', false],
    ['2 \\div \\frac { 1 } { 2 } x', '2/(1/2)x', true],
    ['2 \\div \\frac { 1 } { 2 } \\alpha', '2/(1/2)', true],
    // ułamek w wykładniku i w podstawie logarytmu
    ['\\sin ^ { \\frac { 1 } { 2 } } x', 'sin^(1/2)x', false],
    ['\\sin ^ { \\frac { 1 } { 2 } } \\left( \\frac { \\pi } { 6 } \\right)', 'sin^(1/2)((pi)/6)', false],
    ["e ^ { \\frac { x } { 2 } } '", "e^(x/2)'", false],
    ['\\log _ { \\frac { 1 } { 2 } } 8', 'log_(1/2)(8)', false],
    ['\\log _ { ( \\frac { 1 } { 2 } ) } 8', 'log_(1/2)(8)', false],
    ['\\log _ { ( 1 / 2 ) } 8', 'log_(1/2)(8)', false],
    ['\\log _ { \\left( \\frac { 1 } { 2 } \\right) } ( x )', 'log_(1/2)(x)', false],
    ['\\log _ { ( 1 / 2 ) / ( 3 / 4 ) } 8', 'log_((1/2)/(3/4))(8)', false],
    ['0 , 5 + 0 , 5 = 2', '0,5+0,5', true],
    // „?” odczytany jako 2 albo 7 i inne równości liczb, które się nie zgadzają: nigdy pewne
    ['8 \\times ( 4 + 2 ) - 3 \\times ( 5 - 1 ) = 2', '8*(4+2)-3*(5-1)', true],
    ['1 2 \\cdot 5 + 8 = 7', '12*5+8', true],
    ['2 + 2 = 5', '2+2=5', true],
    ['\\frac { 4 } { 1 2 5 } = 0 . 1 9', '4/125=0.19', true],
    ['- 2 ^ { 2 } = 4', '-2^2=4', true],
    // zgodne, zaokrąglone i z niewiadomą zostają pewne
    ['5 + 2 = 7', '5+2=7', false],
    ['[ 1 5 , 1 3 ] = 1 9 5', '(15,13)=195', false],
    ['3 \\cdot 2 - 4 = 2', '3*2-4=2', false],
    ['\\frac { 1 } { 3 } = 0 . 3 3', '1/3=0.33', false],
    ['\\frac { 2 } { 3 } = 0 . 6 7', '2/3=0.67', false],
    ['3 x + 1 = 7', '3x+1=7', false],
    ['x = 2', 'x=2', false],
    ['\\frac { 7 2 } { 1 1 - 3 } + \\sqrt { 4 9 } =', '72/(11-3)+sqrt(49)', false],
    ['4 8 : 6 \\cdot ( 7 - 4 ) + \\sqrt { 6 4 } - 2 ^ { 3 } =', '48/6*(7-4)+sqrt(64)-2^3', true],
    ['x + 2 =', 'x+2', true],
]) {
    const r = latexToExpr(l);
    ok('„=” na końcu: ' + l, r.expr === want && !!r.uncertain === unsure, r);
}
ok('samo „=” to nadal błąd', !!latexToExpr('=').error, latexToExpr('='));

const PAIRS = [
    ['\\lim_{n\\to\\infty}\\frac{2n+1}{6n+5}', 'lim n→∞ (2n+1)/(6n+5)'],
    ['\\operatorname* { l i m } _ { x \\to - \\infty } \\frac{x}{\\sqrt{3x^{2}+5}}', 'lim x→-∞ x/sqrt(3x^2+5)'],
    ['\\lim_{n\\to\\infty}\\left(1+\\frac{1}{2n}\\right)^{n}', 'lim n→∞ (1+1/(2n))^n'],
    ['\\sqrt[3]{n^{3}+8n^{2}}', '∛(n^3+8n^2)'],
    ['\\sqrt[4]{x+15}', '∜(x+15)'],
    ['\\sqrt[5]{x}', '(x)^(1/5)'],
    ['\\log_{2}(8n+1)', 'log_2(8n+1)'],
    // zestaw listopad 2026, 4b: przecinek zdania przed \right) znika; ułamek dziesiętny zostaje
    ['\\lim_{n\\to\\infty}\\left(n-\\sqrt{n^{2}+6n}\\,,\\right)', 'lim n→∞ (n-sqrt(n^2+6n))'],
    ['\\left(2.5+x\\right)', '(2.5+x)'],
    ['\\  mathrm   (( mathrm) { ~   f    } ) \\  operatorname**{ l l m   }_{  n \\to \\infty } \\, \\frac { 1 } { n }', 'lim n→∞ 1/n'],
    // etykieta „(f)” w ramce, zniekształcona przez model (zrzut Mateusza 2026-11-30)
    ['\\  mathrm   (( operatorname) ) \\ \\operatorname* { l i m } _ { n \\to \\infty } \\; \\frac { 1 } { n }', 'lim n→∞ 1/n'],
    ['\\  mathrm   (( mathrm) { ~ f } ~ \\ \\operatorname* { l i m } _ { n \\to \\infty } \\, \\frac { 1 } { n }', 'lim n→∞ 1/n'],
    ['\\left[ \\operatorname* { l i m } _ { n \\to \\infty } \\left( \\frac { n } { n + 3 } \\right) ^ { 2 n } \\right]', 'lim n→∞ (n/(n+3))^(2n)'],
    ['\\lim_{n\\to\\infty}\\left.\\left(\\frac{1}{n}-1\\right)\\right\\|', 'lim n→∞ (1/n-1)'],
    ['\\log{_{4}}(2n^{2}+3)', 'log_4(2n^2+3)'],
    ['n\\cdot\\left(\\sqrt{4n^{2}+7}\\right)', 'n*(sqrt(4n^2+7))'],
    ['n+1,', 'n+1'], ['n+1.', 'n+1'], ['n+1^', 'n+1'],
    // zdjęcie pod kątem: model czyta „lim” jako \mathop{lim}
    ['\\mathop\\{ { l i m } } _ { n \\to \\infty } \\, \\frac { n } { 2 }', 'lim n→∞ n/2'],
    ['{mathop\\mathrm { l i m } } _ { n \\to \\infty } \\, ( n + 1 )', 'lim n→∞ (n+1)'],
    ['\\mathop\\underset { n \\to \\infty } { l i m } \\; ( n ^ { 3 } )', 'lim n→∞ (n^3)'],
    ['\\  operatorname\\* { l i m } _ { n \\to \\infty } { \\frac { 2 n + 1 } { 6 n + 5 } }', 'lim n→∞ (2n+1)/(6n+5)'],
    ['{ \\mathrm \\  ~ \\operatorname*   l i i  } _ { n \\to \\infty } \\ ( n )', 'lim n→∞ (n)'],
    ['\\lim_{x\\to 0}\\frac{\\sin x+e^{x}}{\\sqrt{x}}', 'lim x→0 (sin x+e^x)/sqrt(x)'], // e, sin, sqrt to nie obce zmienne
    // ramka złapała koniec etykiety „(b)”
    ['\\, )  ,  , * \\, \\operatorname* { l i m } _ { n \\to \\infty } \\, ( n )', 'lim n→∞ (n)'],
    ['! ) \\, \\operatorname* { l i m } _ { n \\to \\infty } \\, \\frac { n } { 2 }', 'lim n→∞ n/2'],
    ['\\, )  ,  , * _,{ n \\to \\infty } \\, ( n )', 'lim n→∞ (n)'],
    [') \\ \\operatorname* { l i m } _ { n \\to \\infty } \\ \\frac { n } { 2 }', 'lim n→∞ n/2'],
    ['| \\ \\operatorname*   l i i  _{{ x \\rightarrow \\infty } } \\ \\frac { x } { 2 }', 'lim x→∞ x/2'],
    ['\\mathop { l i m } _ { n \\to \\infty } \\, \\frac { n ^ { 2 } + 3 n + 4 } { 2 n ^ { 2 } + 5 n + 1 }', 'lim n→∞ (n^2+3n+4)/(2n^2+5n+1)'],
];
for (const [l, e] of PAIRS) { const r = latexToExpr(l); ok(l, r.expr === e && !r.uncertain, r); }
// Zgłoszenie Mateusza 2026-11-29 (PDF, „4 (a)”): model gubi zamykający nawias po \right i czyta etykietę „(a)”.
for (const [l, e] of [
    ['( \\operatorname { a } ) \\ \\operatorname* { l i m } _ { n \\to \\infty } \\left( \\sqrt { 3 n + 1 1 } - \\sqrt { 3 n + 2 } \\right.', 'lim n→∞ (sqrt(3n+11)-sqrt(3n+2))'],
    ['b) \\lim_{n\\to\\infty}\\frac{2n+1}{6n+5}', 'lim n→∞ (2n+1)/(6n+5)'],
]) { const r = latexToExpr(l); ok('zdjęcie Mateusza: ' + l, r.expr === e && !r.uncertain, r); }
// Zgłoszenie 2026-12-01 (ekran laptopa, ?debug=1): model czytał równanie dobrze, tłumacz odrzucał „=”. Równania i nierówności
// idą do pola jak wpisane ręcznie (kalkulator je rozwiązuje); rozsypane odczyty przy znaku relacji — nadal błąd
for (const [l, e] of [
    ['2 x ^ { 2 } - 5 x - 3 = 0', '2x^2-5x-3=0'],
    ['2 x + 3 = 7', '2x+3=7'],
    ['x ^ { 2 } - 4 < 0', 'x^2-4<0'],
    ['x ^ { 2 } - 4 \\leq 0', 'x^2-4≤0'],
    ['x ^ { 2 } \\geqslant 4', 'x^2≥4'],
]) { const r = latexToExpr(l); ok('relacja: ' + l, r.expr === e && !r.uncertain, r); }
for (const l of ['= 0', 'x + = 3', 'x = y = 2', '2 x \\leq']) ok('relacja, śmieci: ' + l, !!latexToExpr(l).error, latexToExpr(l));
// Łańcuchy z wykładu (pomiar bench:scanner-doc 2026-12-11: 18 wzorów „kilka znaków relacji”, 12 „obca zmienna w granicy”,
// model czytał dobrze): jedno zadanie = pierwsze ogniwo-działanie po nazwie; same nazwy i podwójna nierówność — nadal błąd
for (const [l, e] of [
    ['K _ { 1 } = 1 0 0 0 0 0 0 \\cdot \\left( 1 + 0 . 0 6 \\right) = 1 0 6 0 0 0 0', '1000000*(1+0.06)'],
    ['= 1 0 0 0 0 0 0 \\cdot \\left( 1 + \\frac { 0 . 0 6 } { 2 } \\right) ^ { 2 } = 1 0 6 0 9 0 0', '1000000*(1+0.06/2)^2'],
    ['\\lim_{n\\to\\infty} b_{n}=\\lim_{n\\to\\infty}\\left(\\sqrt{n^{2}+9n}-\\sqrt{n^{2}+n}\\right)=\\left[\\infty-\\infty\\right]', 'lim n→∞ (sqrt(n^2+9n)-sqrt(n^2+n))'],
    ['\\lim_{x\\to\\infty}\\frac{2x^{2}+x+3}{x^{2}+3x+5}=\\lim_{x\\to\\infty}\\frac{2+\\frac{1}{x}}{1}=2', 'lim x→∞ (2x^2+x+3)/(x^2+3x+5)'],
    ['f ^ { \\prime } ( 4 ) = \\lim _ { t \\to 0 } \\frac { ( 4 + t ) ^ { 2 } - 1 6 } { t }', 'lim t→0 ((4+t)^2-16)/t'],
    ['= \\frac { - 1 3 } { ( 3 n + 4 ) ( 3 n + 1 ) } < 0', '(-13)/((3n+4)(3n+1))'],
    ['\\varphi = \\frac { 1 + \\sqrt { 5 } } { 2 } \\approx 1 , 6 1 8 0 3 3 9', '(1+sqrt(5))/2'],
    ['\\lim_{x\\to0}\\frac{\\sin x}{x}=1', 'lim x→0 (sin x)/x'],
    ['\\left( x ^ { 4 } \\right) ^ { \\prime } = 4 x ^ { 3 }', "(x^4)'"],
    ['\\left( \\sin x \\right) ^ { \\prime } = \\cos x', "(sin x)'"],
    ['a _ { n } = \\frac { n + 2 } { n + 1 }', 'a_n=(n+2)/(n+1)'],
]) { const r = latexToExpr(l); ok('łańcuch: ' + l, r.expr === e && !r.uncertain, r); }
// Pomiar 2026-12-12 (wykład s63, s65, s48, s16): model czytał dobrze, tłumacz odrzucał, a worker odcinał wtedy „lim”/„K₃₆₅” jako etykietę
for (const [l, e] of [
    ['\\operatorname* { l i m } _ { x \\to 2 ^ { - } } { \\frac { 1 } { x - 2 } } = - \\infty .', 'lim x→2- 1/(x-2)'],
    ['\\operatorname* { l i m } _ { x \\to 2 ^ { + } } { \\frac { 1 } { x - 2 } } = \\infty \\, .', 'lim x→2+ 1/(x-2)'],
    ['\\lim_{x\\to 0^{+}}\\frac{1}{x}', 'lim x→0+ 1/x'],
    ['\\begin{array} { r } { K _ { 3 6 5 } = 1 0 0 0 0 0 0 \\cdot \\left( 1 + \\frac { 0 . 0 6 } { 3 6 5 } \\right) ^ { 3 6 5 } \\approx 1 0 0 0 0 0 0 \\cdot \\left( 1 . 0 0 0 1 6 4 3 8 \\right) ^ { 3 6 5 } } \\end{array}', '1000000*(1+0.06/365)^365'],
]) { const r = latexToExpr(l); ok('granica jednostronna / tablica 1 wiersz: ' + l.slice(0, 50), r.expr === e && !r.uncertain, r); }
ok('tablica 2 wiersze nadal błąd', !!latexToExpr('\\begin{array}{l} x+1 \\\\ x-1 \\end{array}').error, latexToExpr('\\begin{array}{l} x+1 \\\\ x-1 \\end{array}'));
// granica z parametrem (kalkulator liczy od v1.08.74): obca litera bywa też złym odczytem zmiennej — więc „sprawdź”, nie błąd
{ const r = latexToExpr('\\operatorname* { l i m } _ { n \\to \\infty } \\left( 1 + { \\frac { x } { n } } \\right) ^ { n } = e ^ { x } \\, ,');
  ok('granica z parametrem → wynik do sprawdzenia', r.expr === 'lim n→∞ (1+x/n)^n' && r.uncertain === true, r); }
// zgubione „lim” w pierwszym ogniwie, a dalsze je ma: nigdy cichy wynik bez granicy
{ const r = latexToExpr('\\frac{n+5}{2n+3}=\\lim_{n\\to\\infty}\\frac{1+\\frac{5}{n}}{2+\\frac{3}{n}}'); ok('łańcuch bez lim → niepewny', r.uncertain === true, r); }
// model powtarza głowę granicy (pomiar 2026-12-11, s.53 i s.57): nigdy pewny wynik
for (const l of [
    '\\sum _ { n \\to \\infty } \\ \\lim _ { n \\to \\infty } \\left( \\frac { n ^ { 2 } + 3 n + 2 } { n ^ { 2 } + n + 1 } \\right) ^ { n + 3 } [ 1 ^ { \\infty } ] = \\lim _ { n \\to \\infty } \\left( \\frac { n ^ { 2 } + 3 n + 3 } { n ^ { 2 } + n + 1 } \\right) ^ { n + 1 }',
    '\\lim _ { x \\to \\infty } \\lim _ { x \\to \\infty } \\left( \\sqrt { x ^ { 2 } + 4 x } + x \\right) = \\lim _ { x \\to - \\infty } \\frac { 4 x } { \\sqrt { x ^ { 2 } + 4 x } - x }',
]) { const r = latexToExpr(l); ok('podwójna głowa lim → niepewny: ' + l.slice(0, 40), !!r.error || r.uncertain === true, r); }
{ const r = latexToExpr('\\lim_{n\\to\\infty}\\left(\\frac{2n+3}{2n+11}\\right)^{n}=\\left[1^{\\infty}\\right]=\\lim_{n\\to\\infty}\\left(1+\\frac{-8}{2n+11}\\right)^{n}');
  ok('adnotacja [1^∞] znika', r.expr === 'lim n→∞ ((2n+3)/(2n+11))^n' && !r.uncertain, r); }
{ const r = latexToExpr('\\big ( \\cos x + 5 ^ { x } - \\arcsin \\big ) ^ { \\prime } = - \\sin x'); ok('funkcja bez argumentu → niepewny', r.uncertain === true, r); }
for (const l of ['x = y = 2', '0 \\leq \\frac{n}{2n+1} \\leq 1', 'K = L = M']) ok('łańcuch bez działania → błąd: ' + l, !!latexToExpr(l).error, latexToExpr(l));
// kilka wzorów w jednej linii rozdzielonych przecinkiem (podręcznik 2026-12-14: „dy/dz=3z², dz/du=cos u, …” dawało pewne „(d y)/(d z)”):
// to nie łańcuch jednego zadania — wybrane ogniwo nigdy pewne
for (const l of [
    '\\frac { d y } { d z } = 3 z ^ { 2 } , \\quad \\frac { d z } { d u } = \\cos u , \\quad \\frac { d u } { d t } = \\frac { 1 } { 2 \\sqrt { t } }',
    '( x + 1 ) ^ { \\prime } = 1 , \\quad ( \\sqrt { 1 - x } ) ^ { \\prime } = \\frac { 1 } { 2 \\sqrt { 1 - x } }',
]) { const r = latexToExpr(l); ok('kilka wzorów w linii → niepewny: ' + l.slice(0, 30), !!r.error || r.uncertain === true, r); }
for (const l of ['K _ { 1 } = 1 0 0 0 0 0 0 \\cdot \\left( 1 + 0 , 0 6 \\right) = 1 0 6 0 0 0 0', 'f ( x , y ) = x + y = 3 x y']) {
    const r = latexToExpr(l); ok('łańcuch z przecinkiem w liczbie/nawiasie zostaje pewny: ' + l.slice(0, 30), !!r.expr && !r.uncertain, r);
}
// Zgłoszenie 2026-12-01 (ekran laptopa, szersza ramka z nagłówkiem): zwykły tekst czytany litera po literze albo
// zapętlenie dekodera („1000000000000000…”) to śmieć, nie wzór — odrzucenie pozwala workerowi przejść do kolejnej linii
for (const l of [
    '5 0 0 0  o s o \\  o r o o n a n i e \\  a t e m a t y c o n e ( k w a ) . 0',
    '\\  1     0 0 1 ' + '0 '.repeat(40),
]) ok('tekst / zapętlenie = błąd', !!latexToExpr(l).error, latexToExpr(l));
ok('iloczyn 3 zmiennych (a b c) nadal przechodzi', latexToExpr('a b c = 0').expr === 'a b c=0', latexToExpr('a b c = 0'));
// urwane \\right (bez kropki): nawias dopisany, ale odczyt niepewny — koniec mógł się uciąć (np. wykładnik)
{ const r = latexToExpr('\\operatorname* { l i m } _ { n \\to \\infty } \\left( \\sqrt { 3 n + 1 1 } - \\sqrt { 3 n + 2 } \\right ');
  ok('urwane \\right: niepewny odczyt z „)”', r.expr === 'lim n→∞ (sqrt(3n+11)-sqrt(3n+2))' && r.uncertain && r.cut, r); }
// PDF Mateusza 2026-11-30: litera pod „lim” źle odczytana (\\imath, \\iota, z, 1) — zmienną ustala ciało wzoru
for (const [l, e] of [
    ['\\operatorname* { l i m } _ { \\imath \\to \\infty } \\left( \\sqrt { 1 6 n ^ { 2 } + 3 n + 1 } - 4 n \\right)', 'lim n→∞ (sqrt(16n^2+3n+1)-4n)'],
    ['\\operatorname* { l i m } _ { z \\to \\infty } \\left( \\sqrt { 2 n ^ { 2 } + 1 5 n } - \\sqrt { 2 n ^ { 2 } - n } \\right)', 'lim n→∞ (sqrt(2n^2+15n)-sqrt(2n^2-n))'],
    ['\\operatorname* { l i m } _ { 1 \\to \\infty } \\frac { 2 n + 1 } { 6 n + 5 }', 'lim n→∞ (2n+1)/(6n+5)'],
    ['( \\mathsf { a } ) \\ \\operatorname* { l i m } _ { n \\to \\infty } \\left( { \\sqrt { 3 n + 1 1 } } - { \\sqrt { 3 n + 2 } } \\, \\right)', 'lim n→∞ (sqrt(3n+11)-sqrt(3n+2))'],
]) { const r = latexToExpr(l); ok('PDF: ' + l, r.expr === e && !r.uncertain, r); }
// zła litera, gdy w ciele są dwie litery — nie zgadujemy
ok('PDF: dwie litery w ciele — bez zgadywania', !!latexToExpr('\\operatorname* { l i m } _ { \\imath \\to \\infty } \\frac { x + n } { 2 }').error);
// gołe sqrt bez { } (zgubiona struktura) — błąd, nie zły wzór sqrt(n)1
ok('PDF: gołe sqrt n 1 = błąd', !!latexToExpr('\\lim_{n \\to \\infty} \\frac{\\sqrt{4n+7}}{ sqrt n 1 }').error);
// dublowane tokeny: \\left(( i \\fracfrac — nawias poprawiony, ale odczyt niepewny (do pola po zgodzie)
{ const r = latexToExpr('\\operatorname* { l i m } _ { \\imath \\to \\infty } \\, \\left((  - \\sqrt { n ^ { 2 } + 6 n } \\, \\right)'); ok('\\left(( → niepewny', r.uncertain && !r.error, r); }
{ const r = latexToExpr('\\lim_{n\\to\\infty}\\left(\\sqrt[3]{8 n8 ^ { 3 }+5n^{2}}-n\\right)'); ok('n8^3 → niepewny', r.uncertain && !r.error, r); }
{ const r = latexToExpr('\\frac { 1 } { \\sqrt { n } - - \\sqrt { 2 n } }'); ok('- - → jeden minus, niepewny', r.expr === '1/(sqrt(n)-sqrt(2n))' && r.uncertain, r); }
{ const r = latexToExpr('\\operatorname* { l i m } _ { x \\to 3 } \; \\frac { x - 3 } { \\sqrt [ 4 ] { x + 1 } { } } - 2 \;'); ok('pusty { } → niepewny (9n)', r.uncertain === true || !!r.error, r); }
{ const r = latexToExpr('\\operatorname* { l i m } _ { n \\to \\infty } \\left. \\left( \\frac { 1 } { n } \\right) \\right\\'); ok('samotne \\left. → niepewny, bez kropki (3a)', r.expr === 'lim n→∞ (1/n)' && r.uncertain, r); }
{ const r = latexToExpr('\\lim_{n\\to\\infty} \\frac { 1 } { n } \\Bigg | .'); ok('samotne | na końcu → niepewny, bez | (4g)', r.expr === 'lim n→∞ 1/n' && r.uncertain, r); }
{ const r = latexToExpr('\\sqrt [ ] { n ^ { 4 } - n ^ { 3 } }'); ok('\\sqrt[ ] pusty stopień → niepewny (granice 5d)', r.uncertain === true, r); }
{ const r = latexToExpr('\\sqrt [ n ] { n ^ { 4 } + 1 }'); ok('\\sqrt[n] stopień literą → do sprawdzenia, bez „ucięcia” (granice 2f)', r.uncertain === true && r.check === 'root' && !r.cut, r); }
// klamry bez pary i obce znaki (nagranie Mateusza 2026-11-30: „(sqrt(3n+11)−sqrt(3n+2))}}” w polu)
{ const r = latexToExpr('\\operatorname* { l i m } _ { n \\to \\infty } \\left( \\sqrt { 3 n + 1 1 } - \\sqrt { 3 n + 2 } \\right) } }'); ok('„} }” na końcu → zdjęte, niepewny', r.expr === 'lim n→∞ (sqrt(3n+11)-sqrt(3n+2))' && r.uncertain === true, r); }
{ const r = latexToExpr('x ^ { 2 } } + 1'); ok('„}” w środku → błąd', !!r.error, r); }
{ const r = latexToExpr('\\lim_{n\\to\\infty} \\frac{1}{n} \\& 2'); ok('nieznana komenda (\\&) → nigdy pewny odczyt (błąd albo „?” do potwierdzenia)', !!r.error || r.uncertain === true, r); }
{ const r = latexToExpr('\\left| x \\right|'); ok('para |x| zostaje', !!r.expr && !r.uncertain, r); }
// filtr podejrzanych (pomiar zepsutych obrazów 2026-11-30): zapis spoza druku → „sprawdź”, nie po cichu
for (const [l, why] of [
    ['\\left| \\lim_{n\\to\\infty} \\left(\\sqrt{3n+11}-\\sqrt{3n+2}\\right) \\right|', 'ramka |…| wokół całej granicy (4a)'],
    ['\\lim_{n\\to\\infty}\\frac{5n+3}{2n+1\\sqrt{n}}', 'samotna 1 przed pierwiastkiem (2f)'],
    ['\\lim_{n\\to\\infty}\\left(+\\frac{1}{2n}\\right)^{n}', '„(+” (6b)'],
    ['\\lim_{x\\to 2} , \\frac{\\sqrt{x+14}-x^{2}}{\\sqrt{2x+5}-3}', 'przecinek poza liczbą (9e)'],
    ['\\lim_{n\\to\\infty}\\left(\\sqrt[3]{8n^{3}+5n^{2}}-\\sqrt[3]{8^{83}-4n^{2}}\\right)', 'liczba do potęgi liczby (5b)'],
]) { const r = latexToExpr(l); ok('podejrzany: ' + why, !!r.expr && r.uncertain === true && r.check === 'suspect', r); }
for (const l of ['\\lim_{n\\to\\infty}\\frac{10n+1}{21n}', '\\lim_{x\\to 0}\\frac{x}{|x|}', '\\lim_{x\\to 1} 0,5x', '\\lim_{n\\to\\infty}\\left(1-\\frac{1}{3n}\\right)^{n}', '\\lim_{n\\to\\infty} n^{2}'])
    { const r = latexToExpr(l); ok('nie podejrzany: ' + l, !!r.expr && !r.uncertain, r); }
ok('rootLost: wcześniej \\sqrt[4], teraz sam \\sqrt (5g)', rootLost(['\\sqrt [ 4 ] { 16n } - \\sqrt [ 4 ] { n }'], '\\sqrt { 16n } - \\sqrt { n }'));
ok('rootLost: wcześniej [4], teraz [3] (5d)', rootLost(['\\sqrt [ ] ] { n } - \\sqrt [ 4 ] { n }'], '\\sqrt [ 3 ] { n } - \\sqrt [ 3 ] { n }'));
ok('rootLost: urwany nawias stopnia, teraz bez stopnia (9e)', rootLost(['\\frac { \\sqrt [ x + 1 5 - 2 } { x }'], '\\frac { \\sqrt { x + 1 5 } - 2 } { x }'));
ok('rootLost: ten sam stopień = zgoda (9n clean)', !rootLost(['\\sqrt [ 4 ] { x + 1 }'], '\\sqrt [ 4 ] { x + 1 3 }'));
ok('rootLost: bez stopni w ogóle = nic', !rootLost(['\\sqrt { x }', 'x'], '\\sqrt { x }'));
{ const r = latexToExpr('\\lim_{x\\to 1}'); ok('sama „lim x→1” bez wyrażenia = błąd (9e jpeg30)', !!r.error, r); }
{ const r = latexToExpr('\\left(\\sqrt [ 4 ] ] { n }\\right)'); ok('\\sqrt[4]] → niepewny', r.expr === '(∜(n))' && r.uncertain, r); }
{ const r = latexToExpr('\\operatorname* { l i m } _ { c \\to 3 } \\;{\\fracfrac{ x x^ { 3 } - 2 7 } { x ^ { 3 } + x ^ { 2 } - 3 6 } }'); ok('\\fracfrac → niepewny', r.uncertain && !r.error, r); }
// nawias z prawej NIE dopisujemy, gdy \right. zamyka coś innego niż \left(
{ const r = latexToExpr('\\left\\{ x \\right.'); ok('\\left\\{ … \\right. zostaje błędem (zgadujemy tylko nawias okrągły)', !!r.error, r); }
// jeden nieznany znak (minus odczytany jako \|) nie odrzuca wzoru: „?” w zapisie + uncertain
for (const [l, e] of [
    ['\\lim_{n\\to\\infty}\\left(\\frac{5n+7}{5n \\| 8}\\right)^{n}', 'lim n→∞ ((5n+7)/(5n ? 8))^n'],
    ['\\frac{\\|}{2}', '(?)/2'],
    ['\\lim_{n\\to\\infty}\\left(1\\pm\\frac{1}{2n}\\right)^{n}', 'lim n→∞ (1 ? 1/(2n))^n'],
]) { const r = latexToExpr(l); ok('niepewne: ' + l, r.expr === e && r.uncertain === true, r); }
// śmieci zamiast jednego znaku: rozsypane litery, kilka „?” → błąd; „?” na końcu odpada; \\\\frac = \\frac
ok('\\fracfrac to \\frac', latexToExpr('x+\\fracfrac{1}{2}').expr === 'x+1/2', latexToExpr('x+\\fracfrac{1}{2}'));
ok('\\\\frac to \\frac', latexToExpr('\\\\frac{1}{2}').expr === '1/2' && !latexToExpr('\\\\frac{1}{2}').uncertain, latexToExpr('\\\\frac{1}{2}'));
ok('„?” na końcu odpada', latexToExpr('n+1 \\foo').expr === 'n+1' && !latexToExpr('n+1 \\foo').uncertain, latexToExpr('n+1 \\foo'));
for (const l of ['\\lim_{n\\to\\infty} \\foo f r a c n', '\\alpha+\\beta+\\gamma+1', 'n^{+}+1', 'n--1', 'x/{.}', 'n+', 'n^{^{3}}', '(n*)', 'n^{,}'])
    ok('śmieci → błąd: ' + l, typeof latexToExpr(l).error === 'string', latexToExpr(l));
// obca litera w granicy: parametr albo zły odczyt zmiennej — nie do odróżnienia, więc nigdy pewny wynik (od 2026-12-12 „sprawdź”, nie błąd)
{ const r = latexToExpr('\\lim_{x\\to 3}\\frac{x^2}{r^3-27}'); ok('obca litera w granicy → niepewny', !!r.error || r.uncertain === true, r); }
// indeks z \\to tylko po literach na początku: \\frac przed nim to nie głowa granicy
ok('\\frac{1}{x}_{n\\to 1} nie staje się granicą', !/^lim/.test(latexToExpr('\\frac{1}{x}_{n\\to 1}').expr || ''), latexToExpr('\\frac{1}{x}_{n\\to 1}'));
for (const l of ['\\begin{array}{l}x\\\\y\\end{array}', '\\alpha', '\\| \\|', '\\frac{1}{', ''])
    ok('błąd: ' + l, typeof latexToExpr(l).error === 'string', latexToExpr(l));
// urwany odczyt nigdy nie idzie do pola po cichu: błąd albo niepewny (wykładnik mógł się uciąć)
{ const r = latexToExpr('\\lim_{n\\to\\infty}\\left(\\frac{n}{n+3}\\right'); ok('urwane \\right nie po cichu', !!r.error || (r.uncertain && r.cut), r); }

// ── zestaw: ta sama zmienna, cel i wartości ciała w punktach próbnych ──
const split = s => { const m = /^lim\s*([a-z])\s*→\s*(\S+?)\s+(.*)$/.exec(s); return m && { v: m[1], at: m[2], body: m[3] }; };
const val = (body, v, x) => { try { return C.evalExpr(C.fromAst(S._core.parse(body)), { [v]: x }); } catch { return NaN; } };
const pts = at => at === '∞' ? [1.3, 2.3, 3.7, 5.1, 7.9, 12.4] : at === '-∞' ? [-1.3, -2.3, -3.7, -5.1, -7.9, -12.4]
    : [0.13, 0.37, -0.21, 0.29, -0.43, 0.61].map(d => +at + d);
let same = 0;
const misses = [];
for (const z of ZESTAW) {
    const tr = latexToExpr(OCR[z.id] || '');
    const g = split(z.input), o = tr.expr && split(tr.expr);
    let good = !!(o && o.v === g.v && o.at === g.at), cmp = 0;
    if (good) for (const x of pts(g.at)) {
        const a = val(g.body, g.v, x), b = val(o.body, o.v, x);
        if (Number.isNaN(a) && Number.isNaN(b)) continue;
        cmp++;
        if (!(a === b || Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a)))) { good = false; break; }
    }
    if (cmp < 3) good = false;
    if (!good) { misses.push(z.id); continue; }
    same++;
    const run = S.run(tr.expr);
    ok(z.id + ' rozwiązuje się: ' + tr.expr, run && run.text && run.text !== NOPE, run && run.text);
}
ok('zestaw ≥ ' + MIN_SAME + '/58 (jest ' + same + ')', same >= MIN_SAME, misses);
console.log('zestaw: ' + same + '/58, pudła: ' + misses.join(' '));
// bez treści (szum → „| ? |”, 2026-12-01): to błąd odczytu, nie „Wstaw i popraw”; |x| zostaje wzorem
ok('bez treści: |?| = błąd', !!latexToExpr('\\left| \\square \\right|').error);
ok('bez treści: ( ? ) = błąd', !!latexToExpr('( ? )').error);
ok('bez treści: |x| nadal wzór', latexToExpr('|x|').expr === '|x|');
// Paczka 2: indeksy dolne (zrzut Mateusza — wzór jawny Fibonacciego)
for (const [l, e] of [
    ['a_{n}=2n+1', 'a_n=2n+1'],
    ['a _ { 1 } + 3 = 10', 'a_1+3=10'],
    ['a_{n+1}=2a_{n}+1', 'a_(n+1)=2a_n+1'],
    ['a_{n}^{2}+1', 'a_n^2+1'],
    ['a_{n}=\\frac{1}{\\sqrt{5}}\\left(\\left(\\frac{1+\\sqrt{5}}{2}\\right)^{n}-\\left(\\frac{1-\\sqrt{5}}{2}\\right)^{n}\\right)',
     'a_n=1/sqrt(5)(((1+sqrt(5))/2)^n-((1-sqrt(5))/2)^n)'],
]) { const r = latexToExpr(l); ok('indeks dolny: ' + l, r.expr === e && !r.uncertain, r); }
// Paczka 3: dwumian Newtona (\binom) i suma sigma (\sum)
for (const [l, e] of [
    ['\\binom{5}{2}', 'C(5; 2)'],
    ['\\binom{n+1}{k}', 'C(n+1; k)'],
    ['\\sum_{k=1}^{5} k^{2}', 'Σ(k=1..5) k^2'],
    ['\\sum_{i=0}^{n} \\frac{1}{i+1}', 'Σ(i=0..n) 1/(i+1)'],
]) { const r = latexToExpr(l); ok('kombinatoryka/sigma: ' + l, r.expr === e && !r.uncertain, r); }
// Zgłoszenie 2026-12-06 (zdjęcie ekranu, granica z logarytmem): model otacza nazwę klamrami przed indeksem dolnym
for (const [l, e] of [
    ['\\operatorname* { l i m } _ { n \\to \\infty } \\; \\left  \\\\( { \\log } _ { 3 } ( 3 n + 1 ) - { \\log } _ { 3 } ( 9 n + 7 ) \\right) \\', 'lim n→∞ (log_3(3n+1)-log_3(9n+7))'],
    ['\\lim_{n\\to\\infty}({\\operatorname{log}}_{3}(3n+1)-{\\log}_{3}(9n+7))', 'lim n→∞ (log_3(3n+1)-log_3(9n+7))'],
    ['{a}_{n}=2n+1', 'a_n=2n+1'],
    ['1 + {\\lim}_{n\\to\\infty}\\frac{1}{n}', '1+lim n→∞ 1/n'],
]) { const r = latexToExpr(l); ok('klamry przed indeksem: ' + l, r.expr === e && !r.uncertain, r); }
// Zgłoszenie 2026-12-11 (nagranie z ekranu: „4. x² − 5x + 6 = 0” i inne punkty listy przed dowolnym wzorem)
for (const [l, e] of [
    ['4 . x ^ { 2 } - 5 x + 6 = 0', 'x^2-5x+6=0'],
    ['4 . \\ x ^ { 2 } - 5 x + 6 = 0', 'x^2-5x+6=0'],
    ['3 . \\frac { x } { 4 } + 3 = 8 .', 'x/4+3=8'],
    ['2 . \\ 5 ( x + 2 ) = 2 x + 2 5', '5(x+2)=2x+25'],
    ['5 . \\ 2 x ^ { 2 } - 8 = 0', '2x^2-8=0'],
    ['8 . \\log _ { 3 } ( x - 1 ) = 2', 'log_3(x-1)=2'],
    ['9 . \\sin ( x ) = \\frac { 1 } { 2 }', 'sin(x)=1/2'],
    ['1 2 . \\, 2 x + 3 = 7', '2x+3=7'],
    ['a ) \\ x ^ { 2 } - 5 x + 6 = 0', 'x^2-5x+6=0'],
    ['k ) \\ 2 x + 3 = 7', '2x+3=7'],
    ['1 ) \\ 3 x - 7 = 1 4', '3x-7=14'],
    ['( a ) \\ x ^ { 2 } - 5 x + 6 = 0', 'x^2-5x+6=0'],
    ['( 1 ) \\ 4 + 3 \\times ( 1 0 - 1 ) = 3 1', '4+3*(10-1)=31'],
    ['( 2 ) \\frac { 6 9 } { 4 } + \\left| - \\frac { 7 1 } { 4 } \\right| = 3 5', '69/4+|-71/4|=35'],
    ['a . \\ 2 x + 3 = 7', '2x+3=7'],
]) { const r = latexToExpr(l); ok('etykieta listy: ' + l, r.expr === e && !r.uncertain, r); }
// Ochrona prawdziwych ułamków dziesiętnych i nawiasów z operatorem (nie wolno ich ścinać jak etykiet!)
for (const [l, e] of [
    ['2 . 5 x + 3 = 8', '2.5x+3=8'],
    ['0 . 5 x ^ { 2 } - 1 . 5 x + 1 = 0', '0.5x^2-1.5x+1=0'],
    ['( a ) + b = 5', '(a)+b=5'],
    ['( 1 ) + 2', '(1)+2'],
    ['( x ) ^ { 2 } - 4 = 0', '(x)^2-4=0'],
    ['( a ) \\cdot ( b + c )', '(a)*(b+c)'],
    ['( a + b ) = 5', '(a+b)=5'],
    ['x ^ { 2 . 5 } = 0', 'x^2.5=0'],
]) { const r = latexToExpr(l); ok('bez ścinania prawdziwego wzoru: ' + l, r.expr === e && !r.uncertain, r); }
// Ciche sklejanie ułamków / logarytmów / dzielenia / procentów (audyt 2026-12-11)
for (const [l, e] of [
    ['2 \\frac { 1 } { 3 }', '2+1/3'],
    ['\\frac { 1 } { 2 } \\frac { 3 } { 4 }', '1/2*3/4'],
    ['x \\frac { 1 } { 2 } = 3', 'x*1/2=3'],
    ['\\log _ { 2 } 8', 'log_2(8)'],
    ['\\log _ { 2 } x = 3', 'log_2(x)=3'],
    ['5 \\div 2', '5/2'],
    ['3 6 :div ( 4 + 2 ) \\cdot 3 + 1 4', '36/(4+2)*3+14'], // „div” z liter = \\div (zgłoszenia 2026-12-12)
    ['3 6 div 4', '36/4'],
    ['2 0 \\%', '20%'],
    ['2 0 \\% \\cdot 5 0', '20%*50'],
]) { const r = latexToExpr(l); ok('ciche błędy zapisu: ' + l, r.expr === e && !r.uncertain, r); }
// Czcionki LaTeX-a z ekranów/stron (\mathbf, \mathsf, \mathtt, \bf, \mathrm{cały wzór}); zwykłe słowa dalej odrzucane
for (const [l, e] of [
    ['\\mathbf { x } ^ { 2 } - 5 \\mathbf { x } + 6 = 0', 'x^2-5x+6=0'],
    ['\\mathsf { x } ^ { 2 } - 4 = 0', 'x^2-4=0'],
    ['\\mathtt { x } + 1 = 0', 'x+1=0'],
    ['{ \\bf x ^ { 2 } } - 5 { \\bf x } + 6 = 0', 'x^2-5x+6=0'],
    ['\\mathrm { 0 . 5 x ^ { 2 } - 1 . 5 x + 1 = 0 }', '0.5x^2-1.5x+1=0'],
    ['\\mathrm { 2 x + 3 = 7 }', '2x+3=7'],
]) { const r = latexToExpr(l); ok('czcionki LaTeX: ' + l, r.expr === e && !r.uncertain, r); }
for (const l of ['\\mathsf { P o z i o m }', '\\mathrm { d l a }', '\\sin ( x ) = \\frac { 1 } { 2 } \\ \\mathrm { d l a } \\ x']) {
    ok('zwykłe słowa w czcionkach = błąd: ' + l, !!latexToExpr(l).error, latexToExpr(l));
}
// Błędy składni, które nie mogą przejść jako „pewny” odczyt (kropki, operatory na starcie, strzałka poza lim, relacja w nawiasie)
for (const l of [
    'x . + 1 = 0', '2 . . 5 + x = 0', '1 . 2 . 3 + x', '( 1 . ) + x', '3 + 4 . x = 0',
    '\\times 2 + 3', '/ 2 + 3', '( \\cdot 3 0 ) / 4 5', 'x = 2 \\to 3', '( a > r )', 'm = 3 , 1 3 , 3 9', 'm \\vert 3 5',
]) ok('zepsuta składnia → błąd: ' + l, !!latexToExpr(l).error, latexToExpr(l));
// Zlepek litera+cyfra lub nawias+cyfra z ręcznego/zepsutego OCR: nigdy cichy pewny odczyt
for (const l of [
    '\\lim_{a\\to\\infty} \\frac{2^a 3 + 1}{a^3 + 1}',
    '\\lim_{n\\to\\infty} \\frac{1}{\\sqrt{n} 1}',
]) { const r = latexToExpr(l); ok('zlepek znaków nie przechodzi po cichu: ' + l, !!r.error || r.uncertain === true, r); }
// odcięty lewy kawałek: część wzoru czy etykieta (worker po stripLeftLabel, pomiar 2026-12-12; małe etykiety model czyta byle jak)
for (const l of ['\\operatorname* { l i m } _ { x \\to 2 ^ { - } }', 'K _ { 3 6 5 } =', '\\lim', '\\sum _ { k = 1 } ^ { n }', '\\frac { 1 } { 2 }', 'x ^ { 2 }']) ok('część wzoru: ' + l, isFormulaPart(l));
for (const l of ['( a )', 'a )', '8 .', '1', '\\ \\mathbf { o } ,', '\\mathrm { ( f ) }', '\\left( d \\right)', '']) ok('nie część wzoru (etykieta / szum): ' + l, !isFormulaPart(l));
// Zgubiony znak między cyframi (zdjęcie 2026-12-25: „7·2” czytane jako „7 \ 2”, pewne 72): zwykła spacja nic nie znaczy, a jawny odstęp
// to przerwa, którą model widział. Liczbą zostaje tylko poprawny zapis tysięcy, każda inna przerwa to „?” i „sprawdź”.
for (const gap of ['\\ ', '\\,', '\\;', '\\:', '~', '\\quad', '\\qquad', '\\ \\ ', '\\, ~']) {
    for (const [l, e] of [['4 + 7 G 2', '4+7?2'], ['( 3 ^ { 2 } + 1 5 ) : 4 + 7 G 2 =', '(3^2+15)/4+7?2'], ['1 3 , 2 G 9', '13,2?9'], ['1 2 G 5 + 3', '12?5+3'],
        ['\\sqrt { 7 G 2 }', 'sqrt(7?2)'], ['\\frac { 7 G 2 } { 3 }', '(7?2)/3'], ['9 G 3 ^ { 2 }', '9?3^2'], ['x ^ { 2 } G 3', 'x^2?3'], ['a _ { 1 } G 3', 'a_1?3'],
        ['{ 7 } G { 2 }', '7?2'], ['7 G \\mathrm { 2 }', '7?2'], ['{ 7 G } 2', '7?2'], ['7 { G 2 }', '7?2'], ['1 2 3 4 G 5 6 7', '1234?567'], ['0 G 1 2 3', '0?123'], ['3 , 5 G 2 0 0', '3,5?200'], ['1 G 2 3 4 5', '1?2345'],
        ['1 G 2 3 4 G 5 6', '1234?56'], ['7 G 2 \\frac { 1 } { 2 }', '7?(2+1/2)'], ['2 ^ { 3 G 4 }', '2^(3?4)'], ['x _ { 1 G 2 }', 'x_(1?2)']]) {
        const r = latexToExpr(l.replace('G', () => gap).replace('G', () => gap)); ok('przerwa między cyframi: ' + l + ' [' + gap + ']', r.expr === e && r.uncertain === true, r);
    }
    for (const [l, e] of [['1 G 2 3 4', '1234'], ['1 2 G 3 4 5 G 6 7 8', '12345678'], ['x + 1 0 G 0 0 0 = 3', 'x+10000=3'], ['1 G 2 3 4 , 5 6', '1234,56'], ['\\frac { 1 G 0 0 0 } { 2 }', '1000/2'], ['7 G + 2', '7+2'], ['7 G \\cdot G 2', '7*2'], ['x G + 1 2', 'x+12']]) {
        const r = latexToExpr(l.replace(/G/g, () => gap)); ok('odstęp nie przeszkadza: ' + l + ' [' + gap + ']', r.expr === e && !r.uncertain, r);
    }
}
// Przerwa ma w tłumaczu jedną postać: Texo pisze „~”, nasz model „\ ”; żadna reguła dalej nie widzi różnicy (recenzje PR 41)
for (const gap of ['\\ ', '~', '\\,', '\\quad']) {
    const g = (/** @type {string} */ l) => latexToExpr(l.replace(/G/g, () => gap));
    for (const [l, e] of [['G \\frac{d}{dx} x^{2}', 'pochodna x^2'], ['\\frac { d } { d x G } x ^ { 2 }', 'pochodna x^2'], ['2 + 3 = G', '2+3'], ['3 + 4 = G ?', '3+4'], ['3 + 4 G = ? G', '3+4'],
        ['\\left( x + 1 \\right. G', '(x+1)'], ['G ) G x + 1 = 0', 'x+1=0'], ['\\left( 6 n G , G \\right)', '(6n)'], ['G \\begin{array}{r} x + 1 \\end{array} G', 'x+1'], ['\\sqrt G [ 3 ] { x }', '∛(x)'],
        ['a G ) G x + 1 = 0', 'x+1=0'], ['1 G . G x + 1 = 0', 'x+1=0'], ['2 . G 5 x = 3', '5x=3'], ['a ) G x', 'x'], ['1 . G 5 x + 3 = 0', '5x+3=0'], ['( h ) G x + 1', 'x+1'], ['( i v ) G x + 1', 'x+1'],
        // tysiące w klamrach, czcionkach, z odstępem przy przecinku, w parze i po przecinku dziesiętnym
        ['{ 1 } G 2 3 4', '1234'], ['1 G { 2 3 4 }', '1234'], ['\\mathrm{1} G 2 3 4', '1234'], ['1 G \\mathrm{2 3 4}', '1234'], ['1 G \\mathbf{2 3 4}', '1234'], ['1 G \\textstyle 2 3 4', '1234'],
        ['1 G 2 3 4 , G 5 6', '1234,56'], ['1 G 2 3 4 G , 5 6', '1234,56'], ['1 G 2 3 4 . G 5 6', '1234.56'], ['( 1 G 0 0 0 , 2 G 0 0 0 )', '(1000,2000)'], ['( 1 G 0 0 0 , G 2 G 0 0 0 )', '(1000,2000)'],
        ['3 , 1 4 1 G 5 9 2', '3,141592'], ['3 , 1 4 1 G 5 9 2 G 6 5 3 G 5 8 9', '3,141592653589'], ['0 , 1 2 3 G 4 5 6', '0,123456'],
        ['\\frac { 1 } { 2 3 4 G 5 6 7 }', '1/234567'], ['\\frac { 1 G 2 3 4 } { 5 }', '1234/5'], ['x + G 1 2 G 3 4 5', 'x+12345']]) { const r = g(l); ok('przerwa [' + gap + '] nie przeszkadza: ' + l, r.expr === e && !r.uncertain, r); }
    { const r = g('x + 1 } G'); ok('klamra i przerwa na końcu [' + gap + ']', r.expr === 'x+1' && r.uncertain === true, r); }
    // zdjęty początek, który razem z resztą tworzy liczbę albo iloczyn, nigdy nie daje pewnego odczytu
    for (const l of ['3 , G 5 + 2', '1 2 , G 5 \\cdot 2', '1 , G 5 x = 3', '2 . G 5 + 1', '2 . G 5 + 1 =', '3 , G { 5 } + 2', '2 . { 5 } + 1', '( 2 ) G 3', '( 2 ) G ( x + 1 )', '( 1 2 ) G x', '( 2 x ) G ( x + 1 )', '( 2 x ) G ( x + 1 ) = 0', '( 2 ) \\sqrt { 3 }', '( 2 ) G \\frac{d}{dx} x^{2}', ', 5 \\cdot 8', 'x G \\lim _ { n \\to \\infty } n', '\\sin G \\lim _ { n \\to \\infty } n']) { const r = g(l); ok('niepewna etykieta [' + gap + ']: ' + l, !!r.expr && r.uncertain === true, r); }
}
// Para odczytów: oba modele oddają ten sam zapis z przerwą w każdym możliwym miejscu (nasz „\ ”, Texo „~”), także zamiast zgubionego znaku mnożenia.
// Nie ma tu numeru zadania przed równaniem („2 . \\ 5 x = 3”): to z założenia etykieta. Głosowanie jak w workerze; pewny wynik musi mieć wartość policzoną z oryginału ręcznie albo przez math.js, nie przez tłumacza.
{
    const math = require('mathjs'), X = 0.37;
    /** wartość zapisu z tłumacza: równanie i para jako lista stron @param {string} e */
    const value = (e) => e.replace(/ /g, '').replace(/^lim[^(]*→∞/, '').replace(/log_2\(/g, 'log2(').replace(/(\d),(\d)/g, (m, a, b) => (/^\(\d+,\d+\)$/.test(e) ? a + '=' + b : a + '.' + b)).replace(/^\((.*=.*)\)$/, '$1').replace(/\?/g, 'NaN').split('=')
        .map((s) => Number(math.evaluate(s.replace(/pi/g, '(pi)').replace(/cos\^2(\d*x|\d+)/g, '(cos($1)^2)').replace(/√/g, 'sqrt'), { x: X })));
    let par = 0;
    /** @type {[string, number[]][]} */ const CASES = [
        ['4 + 7 2', [76]], ['4 + 7 \\cdot 2', [18]], ['1 2 , 5 \\cdot 2', [25]], ['3 , 5 + 2', [5.5]], ['2 . 5 x + 1', [2.5 * X + 1]], ['1 , 5 x = 3', [1.5 * X, 3]], ['( 2 ) \\cdot 3', [6]], ['( 2 x ) ( x + 1 )', [2 * X * (X + 1)]],
        ['( 2 ) ( x + 1 )', [2 * (X + 1)]], ['( 1 2 ) \\cdot x', [12 * X]], ['( x ) ( x + 1 )', [X * (X + 1)]], ['3 \\cdot ( 2 ) + 5', [11]], ['1 2 3 4 , 5 6 + 1', [1235.56]], ['3 , 1 4 1 5 9 2', [3.141592]], ['1 2 3 4 5 6 7 - 1', [1234566]], ['( 1 0 0 0 , 2 0 0 0 )', [1000, 2000]],
        ['\\frac { 1 2 3 4 } { 5 6 }', [1234 / 56]], ['\\sqrt { 1 2 3 4 } + 1', [Math.sqrt(1234) + 1]], ['x ^ { 2 } \\cdot 3 + 5', [3 * X * X + 5]], ['x ^ { 1 0 } \\cdot 1 2 3', [123 * X ** 10]], ['\\cos ^ { 2 } 2 x + 1', [Math.cos(2 * X) ** 2 + 1]],
        ['\\log _ { 2 } 8 + 1 0', [13]], ['{ 7 } \\cdot { 2 }', [14]], ['\\mathrm { 1 2 } \\cdot \\mathbf { 3 4 }', [408]], ['\\left( x + 1 2 \\right) \\cdot 2', [2 * (X + 12)]], ['5 x + 3 = 1 2', [5 * X + 3, 12]], ['1 2 \\cdot 3 4 = 4 0 8', [408, 408]], ['2 0 0 0 0 0 0', [2000000]],
    ];
    for (const [l, want] of CASES) {
        const t = l.match(/\\[a-z]+|\\.|\S/gi) || [], set = new Set([l]);
        for (let k = 0; k <= t.length; k++) for (let j = k; j <= t.length; j++) set.add([...t.slice(0, k), 'G', ...t.slice(k, j), ...(j > k ? ['G'] : []), ...t.slice(j)].join(' ')); // jedna i dwie przerwy
        t.forEach((x, k) => { if (x === '\\cdot' && !/^\d \d \d(?! \d)/.test(t.slice(k + 1).join(' '))) for (let j = 0; j <= t.length; j++) { const u = t.map((y, n) => (n === k ? 'G' : y)); u.splice(j, 0, 'G'); set.add(u.join(' ')); } });
        for (const v of set) {
            const a = latexToExpr(v.replace(/G/g, () => '\\ ')), b = latexToExpr(v.replace(/G/g, () => '~'));
            par++;
            if (JSON.stringify(a) !== JSON.stringify(b)) { ok('para: „\\ ” i „~” dają to samo: ' + v, false, [a, b]); continue; }
            if (a.error || a.uncertain || !b.expr || !sameRead(a.expr, b.expr)) continue; // błąd albo „sprawdź”
            let got; try { got = value(a.expr); } catch (e) { got = [NaN]; }
            if (got.length !== want.length || got.some((x, k) => !(Math.abs(x - want[k]) < 1e-9 * Math.max(1, Math.abs(want[k]))))) ok('para: pewny odczyt ma wartość oryginału: ' + v, false, [a, got, want]);
        }
        const r = latexToExpr(l); ok('para bez przerwy jest pewna i dobra: ' + l, !!r.expr && !r.uncertain && value(r.expr).every((x, k) => Math.abs(x - want[k]) < 1e-9 * Math.max(1, Math.abs(want[k]))), r);
    }
    ok('para: sprawdzone zapisy', par > 1000, par);
}
// Zgubiony znak przy ułamku i między czynnikami, zdublowane „=” i pierwiastek, zgubiony przecinek „0 2 2”: zapis zostaje, ale nigdy jako pewny
for (const [l, e] of [['\\frac { 1 } { 2 } 3', '1/2*3'], ['\\frac { 8 } { 9 } 8 = 1 0', '8/9*8=10'], ['7 \\ x', '7x'], ['x ~ x', 'x x'], ['- 7 + 9 \\ ( - 9 )', '-7+9(-9)'], ['( 2 + 3 ) \\quad ( 4 + 5 )', '(2+3)(4+5)'], ['a + b \\quad a', 'a+b a'],
    ['5 \\; \\sqrt { 3 }', '5sqrt(3)'], ['2 \\ \\sin x', '2sin x'], ['x + 1 = = 3', 'x+1'], ['x = = 2 x + 1', '2x+1'], ['x = = x ^ { 2 } - 6', 'x^2-6'], ['a = = b + 1', 'b+1'], ['y = = 2 y + 1', '2y+1'], ['\\sqrt \\sqrt { 3 }', 'sqrt(sqrt(3))'], ['0 2 2 + 1', '022+1'],
    // przerwa za nagłówkiem granicy, pochodnej, w dowolnym ogniwie łańcucha i przy każdym rodzaju nawiasu (recenzja PR 46)
    ['\\lim _ { x \\to 0 } 3 \\ x', 'lim x→0 3x'], ['\\lim _ { x \\to 0 } x \\ ( x + 1 )', 'lim x→0 x(x+1)'], ['\\lim _ { x \\to \\infty } 3 \\ \\frac { 1 } { x }', 'lim x→∞ 3*1/x'],
    ['\\lim _ { x \\to 0 } 7 \\ x = \\lim _ { x \\to 0 } 7 x', 'lim x→0 7x'], ['\\frac { d } { d x } 7 \\ x', 'pochodna 7x'], ['\\frac { d } { d x } 9 \\ ( x - 9 )', 'pochodna 9(x-9)'], ['\\log _ { 2 } x \\ ( x + 1 )', 'log_2(x)(x+1)'],
    ['9 \\ \\Big( - 9 \\Big)', '9(-9)'], ['9 \\ [ x + 1 ]', '9(x+1)'], ['[ 2 + 3 ] \\ ( 4 + 5 )', '(2+3)(4+5)'], ['\\pi \\ x', 'pi x'], ['\\pi \\ ( x + 1 )', 'pi(x+1)'], ['x \\ | x + 1 |', 'x|x+1|'], ['| x | \\ ( x + 1 )', '|x|(x+1)'],
    ['2 4 ; 6', '24;6'], ['\\vert 2 x + 1 = 1 1 \\vert', '|2x+1=11|']]) { const r = latexToExpr(l); ok('zgubiony albo zdublowany znak: ' + l, r.expr === e && r.uncertain === true, r); }
for (const [l, e] of [['0 , 6 4 \\, t ^ { 2 }', '0,64t^2'], ['\\sqrt { \\sqrt { 3 } }', 'sqrt(sqrt(3))'], ['\\lim _ { x \\to - 1 } \\; \\frac { x } { 2 }', 'lim x→-1 x/2'], ['2 \\sin ~ x', '2sin x'], ['z = \\mathrm { t g } ~ u', 'z=tg u'], ['1 , 0 5 + 0', '1,05+0'], ['( a ) \\ x + 1 = 0', 'x+1=0'],
    ['1 0 \\ 0 0 5', '10005'], ['7 \\, x', '7x'],
    ['\\log _ { 2 } \\ x', 'log_2(x)'], ['\\log _ { 2 } ~ ( x + 1 )', 'log_2(x+1)'], ['\\log _ { 1 0 } \\; x', 'log_10(x)'], ['\\operatorname { s i n } ~ x', 'sin x'], ['\\operatorname { t g } \\ x', 'tg x'], ['\\sum _ { k = 1 } ^ { n } \\ k ^ { 2 }', 'Σ(k=1..n) k^2'],
    ['f \\ ( x ) = 2 x', 'f(x)=2x'], ['\\frac { d } { d x } \\ x ^ { 2 }', 'pochodna x^2'], ['\\lim _ { x \\to \\infty } \\ \\frac { 1 } { x }', 'lim x→∞ 1/x'], ['\\begin { array } { r } ( a ) \\ x + 1 = 0 \\end { array }', 'x+1=0'], ['| x \\ | + 2', '|x|+2'],
    ['| \\sum _ { k = 1 } ^ { n } k |', '|Σ(k=1..n) k|'], ['\\left| \\sum _ { k = 1 } ^ { 5 } k ^ { 2 } \\right|', '|Σ(k=1..5) k^2|'], ['f ( x ) = = 2 x + 1', '2x+1'], ['C ( 5 ; 2 )', 'C(5;2)'], ['| x - 1 | = | x + 2 |', '|x-1|=|x+2|'], ['| x + 1 | \\leq 3', '|x+1|≤3'], ['x = 5 ;', 'x=5'], ['y = = 2 x + 1', '2x+1'], ['1 . 6 6 8 . \\ y = = 2 x + 1', '2x+1']]) { const r = latexToExpr(l); ok('zwykły zapis dalej pewny: ' + l, r.expr === e && !r.uncertain, r); }
// Psucie wzoru: losowe działania z jedną usterką odczytu. Wynik ma być dobry albo niepewny, nigdy zły i pewny. Gdy zepsuty zapis jest sam w sobie
// poprawnym, innym wzorem („7 · 2” bez kropki to „7 2”, czyli 72), tłumacz nie ma jak tego poznać (to rola drugiego modelu), więc liczymy je osobno.
// Sędzia `strict` czyta zwykły LaTeX znak po znaku i niczego nie naprawia; nie korzysta z tłumacza.
{
    const math = require('mathjs'), X = 0.37;
    let seed = 20261225;
    const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const int = (/** @type {number} */ a, /** @type {number} */ b) => a + Math.floor(rnd() * (b - a + 1)), pick = (/** @type {any[]} */ a) => a[int(0, a.length - 1)], dig = (/** @type {number} */ n) => String(n).split('').join(' ');
    const num = () => (rnd() < 0.18 ? `${dig(int(0, 40))} , ${dig(int(1, 99))}` : dig(pick([int(2, 9), int(2, 9), int(10, 99), int(100, 2500)])));
    /** @type {(d: number) => string} */ const atom = (d) => {
        const r = rnd();
        if (d <= 0 || r < 0.55) return num();
        if (r < 0.72) return pick(['x', 'x', '2 x', '5 x']);
        if (r < 0.82) return `( ${sum(d - 1)} )`;
        if (r < 0.9) return `\\frac { ${sum(d - 2)} } { ${sum(d - 2)} }`;
        return r < 0.95 ? `\\sqrt { ${sum(d - 2)} }` : `${pick(['x', `( ${sum(d - 2)} )`])} ^ { ${int(2, 4)} }`;
    };
    const prod = (/** @type {number} */ d) => { let s = atom(d); for (let k = pick([0, 0, 1, 1, 2]); k > 0; k--) s += ` ${pick(['\\cdot', '\\cdot', '\\times', '\\div'])} ${atom(d)}`; return s; };
    const sum = (/** @type {number} */ d) => { let s = (rnd() < 0.1 ? '- ' : '') + prod(d); for (let k = pick([0, 1, 1, 2]); k > 0; k--) s += ` ${pick(['+', '-'])} ${prod(d)}`; return s; };
    /** Wartości stron zapisu albo null, gdy to nie jest poprawny wzór. @param {string} l @returns {number[]|null} */
    const strict = (l) => {
        // przerwa przy znaku, na początku i na końcu nic nie znaczy; „1 \ 234” to tysiące; każda inna czyni zapis niepoprawnym
        const OP = '\\+|-|=|\\\\cdot|\\\\times|\\\\div';
        l = l.replace(new RegExp(`(^|(?:${OP}|[({]) )\\\\ {2}`, 'g'), '$1').replace(new RegExp(` \\\\ (?= (?:${OP}|[)}])|$)`, 'g'), '').replace(/(?<!\d )((?:\d ){1,3})\\ {2}((?:\d ){2}\d)(?! \d)/g, '$1$2');
        const t = l.match(/\\[a-zA-Z]+|\\.|\S/g) || [], digit = (/** @type {string} */ c) => /^\d$/.test(c || '');
        let i = 0;
        const eat = (/** @type {string} */ c) => { if (t[i++] !== c) throw new SyntaxError(l); };
        const group = () => { eat('{'); const v = S(); eat('}'); return v; };
        /** @returns {number} */ const base = () => {
            const c = t[i];
            if (digit(c)) {
                let s = '';
                while (digit(t[i])) s += t[i++];
                if (t[i] === ',') { i++; s += '.'; if (!digit(t[i])) throw new SyntaxError(l); while (digit(t[i])) s += t[i++]; }
                if (/^0\d/.test(s)) throw new SyntaxError(l);
                const fr = /^\\frac\{(\d+)\}\{(\d+)\}/.exec(t.slice(i).join('')); // 3½ = 3+½
                if (!fr || s.includes('.') || Number(s) < 1 || Number(fr[1]) >= Number(fr[2])) return Number(s);
                i++;
                return Number(s) + group() / group();
            }
            i++;
            if (c === 'x') return X;
            if (c === '(') { const v = S(); eat(')'); return v; }
            if (c === '\\frac') return group() / group();
            if (c === '\\sqrt') return Math.sqrt(t[i] === '\\sqrt' ? NaN : group());
            throw new SyntaxError(l);
        };
        const power = () => { const v = base(); if (t[i] !== '^') return v; i++; return v ** group(); };
        const P = () => {
            let v = power();
            for (;;) {
                if (t[i] === '\\cdot' || t[i] === '\\times') { i++; v *= power(); } else if (t[i] === '\\div') { i++; v /= power(); } else if (['x', '(', '\\frac', '\\sqrt'].includes(t[i])) v *= power(); else return v;
            }
        };
        /** @returns {number} */ function S() { let v; if (t[i] === '-') { i++; v = -P(); } else v = P(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + P() : v - P(); return v; }
        try { const out = [S()]; while (t[i] === '=') { i++; out.push(S()); } return i < t.length ? null : out; } catch (e) { if (e instanceof SyntaxError) return null; throw e; }
    };
    const value = (/** @type {string} */ e) => e.replace(/ (?=x|sqrt)/g, '*').replace(/(\d),(\d)/g, '$1.$2').replace(/([\dx)])(?=sqrt|x|\()/g, '$1*').split('=').map((s) => { try { return Number(math.evaluate(s, { x: X })); } catch { return NaN; } });
    const same = (/** @type {number[]} */ a, /** @type {number[]|null} */ b) => !!b && a.length === b.length && a.every((v, k) => Object.is(v, b[k]) || Math.abs(v - b[k]) <= 1e-9 * Math.max(1, Math.abs(b[k])));
    const SIGN = ['+', '-', '\\cdot', '\\times', '\\div', ',', '='], isDigit = (/** @type {string} */ x) => /^\d$/.test(x || '');
    /** Usterka w losowym miejscu, które pasuje do `where`. @param {string[]} t @param {(x: string, next: string) => boolean} where @param {(x: string) => string[]} put */
    const spoil = (t, where, put) => { const at = t.flatMap((x, k) => (where(x, t[k + 1]) ? [k] : [])); if (!at.length) return ''; const k = pick(at); return [...t.slice(0, k), ...put(t[k]), ...t.slice(k + 1)].join(' '); };
    /** @type {Record<string, (t: string[]) => string>} */ const FAULTS = {
        'zgubiony znak': (t) => spoil(t, (x) => SIGN.includes(x), () => []),
        'zgubiony znak, została przerwa': (t) => spoil(t, (x) => SIGN.includes(x), () => ['\\ ']),
        'przerwa między cyframi': (t) => spoil(t, (x, next) => isDigit(x) && isDigit(next), (x) => [x, '\\ ']),
        'przerwa po przecinku': (t) => spoil(t, (x) => x === ',', (x) => [x, '\\ ']),
        'zdublowany znak': (t) => spoil(t, () => true, (x) => [x, x]),
    };
    let sure = 0, plain = 0, wrapped = 0, doubled = 0;
    /** @type {Record<string, { razem: number, bezpieczne: number, dobre: number, inny: number }>} */ const stats = {};
    for (let n = 0; n < 4000; n++) {
        const l = sum(2) + (rnd() < 0.2 ? ' = ' + sum(1) : ''), want = strict(l);
        if (!want || !want.every(Number.isFinite) || /^\( [\d ]+\)/.test(l)) continue; // dzielenie przez zero, pierwiastek z ujemnej; „(4) x” na początku to numer zadania
        const r0 = latexToExpr(l);
        plain++;
        if (r0.expr && !r0.uncertain) { sure++; if (!same(value(r0.expr), want)) ok('wzór bez usterki: ' + l, false, r0); }
        for (const [kind, fault] of Object.entries(FAULTS)) {
            const bad = fault(l.split(' '));
            if (!bad) continue;
            const r = latexToExpr(bad), c = stats[kind] || (stats[kind] = { razem: 0, bezpieczne: 0, dobre: 0, inny: 0 });
            c.razem++;
            if (r.error || r.uncertain) { c.bezpieczne++; continue; }
            const got = value(r.expr);
            if (same(got, want)) c.dobre++;
            else if (same(got, strict(bad))) c.inny++;
            else ok(kind + ': zły i pewny odczyt „' + bad + '” (było „' + l + '”)', false, r);
        }
        // ta sama usterka dalej jest niepewna za nagłówkiem granicy i pochodnej, a „x = = …” nigdy nie gubi po cichu lewej strony
        if (l.includes('=')) continue;
        const gap = FAULTS['zgubiony znak, została przerwa'](l.split(' ')), plainGap = gap && latexToExpr(gap);
        if (plainGap && plainGap.uncertain) for (const head of ['\\lim _ { x \\to 0 }', '\\frac { d } { d x }']) {
            const r = latexToExpr(head + ' ' + gap); wrapped++;
            if (!r.error && !r.uncertain) ok('przerwa za nagłówkiem: pewne „' + head + ' ' + gap + '”', false, r);
        }
        for (const name of ['x', 'a']) { const r = latexToExpr(`${name} = = ${l}`); doubled++; if (!r.error && !r.uncertain) ok(`zdublowane „=”: pewne „${name} = = ${l}”`, false, r); }
    }
    console.log('psucie wzoru:', Object.entries(stats).map(([k, c]) => `${k}: ${c.razem}, w tym błąd albo „sprawdź” ${c.bezpieczne}, dobre ${c.dobre}, inny poprawny wzór ${c.inny}`).join('; '));
    ok('nagłówki i zdublowane „=”: sprawdzone zapisy', wrapped > 2000 && doubled > 2000, [wrapped, doubled]);
    ok('wzory bez usterki są pewne', plain > 3000 && sure > 0.95 * plain, [plain, sure]);
    ok('przerwa nigdy nie daje innego pewnego wzoru, poza zapisem tysięcy i przerwą na początku', ['zgubiony znak, została przerwa', 'przerwa między cyframi', 'przerwa po przecinku'].every((k) => stats[k].inny < 0.1 * stats[k].razem), stats);
}
ok('zwykła spacja nic nie znaczy', latexToExpr('4 + 7 2').expr === '4+72' && !latexToExpr('4 + 7 2').uncertain);
// znak zgubiony bez śladu za klamrą: x²·3 → „x ^ { 2 } 3” nie może się stać x^23 ani a₁·3 → a_13
for (const [l, e] of [['\\cos ^ { 2 } 2 x', 'cos^2 2x'], ['\\sin ^ { 2 } \\, 3 x + 1', 'sin^2 3x+1']]) { const r = latexToExpr(l); ok('potęga funkcji nie skleja się z argumentem: ' + l, r.expr === e && !r.uncertain, r); }
for (const [l, e] of [['x ^ { 2 } 3', 'x^2?3'], ['a _ { 1 } 3', 'a_1?3'], ['x ^ 2 3 + 1', 'x^2?3+1']]) { const r = latexToExpr(l); ok('cyfra za indeksem górnym albo dolnym: ' + l, r.expr === e && r.uncertain === true, r); }
// głosowanie dwóch modeli: ten sam zapis mimo nawiasów/spacji; inne liczby nigdy (pomiar B2: sameMath brał je za równe)
for (const [x, y] of [['(n(n+1))/2+1', '((n(n+1))/2+1)'], ['10((10x-20)/2-(10x+10)/5)=30', '10((10x-20)/2-((10x+10))/5)=30'], ['2 * x + 1', '2x+1'], ['2*(x+1)*3', '2(x+1)3'], ['2·3', '2*3'], ['2·10^3', '2 * 10^3'], ['cos^2 2x', 'cos^2  2x'], ['lim n→∞ (2n+1)/(6n+5)', 'lim n→∞ (2n+1)/(6n+5)']]) ok('sameRead: ' + x, sameRead(x, y));
for (const [x, y] of [['4/125=0.19', '24/125=0.19'], ['21/39<24/39', '20/39<24/39'], ['(a+b)(c)', 'a+b(c)'], ['(x+1)(x-1)', 'x+1)(x-1'], ['4+7*2', '4+72'], ['3^2*5', '3^25'], ['1,5*2', '1,52'], ['cos^2 2x', 'cos^22 x'], ['lim x→2 3x', 'lim x→23 x'], ['x', '']]) ok('nie sameRead: ' + x + ' | ' + y, !sameRead(x, y));

// Paczka A: inteligentne wklejanie ze schowka (clipboardToExpr: LaTeX, MathML, ChatGPT $…$, ** , całki, pochodne, cases)
// wklejanie nie pokaże „sprawdź”, więc odstęp między cyframi zostaje jak dotąd
for (const [clip, want] of [['$$7\\ 2+\\frac{1}{2}$$', '72+1/2'], ['$x^{2}\\,3$', 'x^23'], ['$$1\\,234+\\frac{1}{2}$$', '1234+1/2'], ['$$\\frac{7\\:2}{3}$$', '72/3'], ['$$\\frac{7~2}{3}$$', '72/3']]) ok('wklejanie bez zmian: ' + clip, clipboardToExpr(clip) === want, clipboardToExpr(clip));
ok('clipboardToExpr istnieje', typeof clipboardToExpr === 'function');
if (typeof clipboardToExpr === 'function') {
    for (const [clip, want] of [
        ['$$\\frac{a+b}{2}$$', '(a+b)/2'],
        ['$x^{2}+3x-1$', 'x^2+3x-1'],
        ['\\[\\sqrt{16}+\\binom{5}{2}\\]', 'sqrt(16)+C(5; 2)'],
        ['\\(\\lim_{x\\to 0}\\frac{\\sin x}{x}\\)', 'lim x→0 (sin x)/x'],
        ['\\int x^{2} \\, dx', 'całka x^2 dx'],
        ['\\int_{0}^{3} x^{2} \\, dx', 'całka x^2 od 0 do 3'],
        ['\\frac{d}{dx}(x^{3}+2x)', 'pochodna (x^3+2x)'],
        ['\\frac{d}{dt} t^{3}', 'pochodna t^3 po t'],
        ['\\frac{d^{2}}{dx^{2}} x^{4}', 'pochodna druga x^4'],
        ['\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}', 'x+y=5; x-y=1'],
        ['\\begin{cases} x^{2} & \\text{dla } x < 1 \\\\ 2x-1 & x \\ge 1 \\end{cases}', 'x^2 dla x<1; 2x-1 dla x≥1'],
        ['\\begin{aligned} x+y &= 5 \\\\ 2x-y &= 1 \\end{aligned}', 'x+y=5; 2x-y=1'],
        ['x \\neq 5', 'x≠5'],
        ['\\cos\\frac{1}{3}\\pi', 'cos(1/3*pi)'],
        ['\\frac{1}{2}+3=7', '1/2+3=7'], // wklejona 7 to naprawdę 7, nie „?” ze zdjęcia
        ['2\\cdot\\arctan(1)', '2*arctan(1)'],
        ['2**10 + x**2', '2^10 + x^2'],
        ['<math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><mn>2</mn></mfrac></math>', '(a+b)/2'],
        ['<math><msup><mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow><mn>2</mn></msup></math>', '(x+1)^2'],
        ['<math><msqrt><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></msqrt></math>', 'sqrt(x^2+1)'],
        ['<math><semantics><mfrac><mn>1</mn><mn>2</mn></mfrac><annotation encoding="application/x-tex">\\frac{1}{2}+\\pi</annotation></semantics></math>', '1/2+pi'],
    ]) {
        const got = clipboardToExpr(clip);
        ok('wklej: ' + clip.slice(0, 40) + ' → ' + want, got === want, got);
    }
    // Zwykły tekst, dolary, ścieżki i kod wracają jako null (wkleja się surowy tekst bez ingerencji)
    for (const plain of ['$100', '$50 + $20', '2 + 2', '100 km/h', 'brutto 5000', 'C:\\Users\\new\\test.txt', 'const y = x ** 2;', 'Na + Cl2 -> NaCl']) {
        ok('nie ruszaj zwykłego tekstu przy wklejaniu: ' + plain, clipboardToExpr(plain) === null, clipboardToExpr(plain));
    }
}

// Układy równań z klamrą (zdjęcie 2027-01-01): oba modele czytały dobrze, tłumacz odrzucał „nieobsługiwane \begin”.
{
    const TWO = '3x-2y=12; x+4y=-10', { isValidMathSyntax } = require(path.join(root, 'js', 'math-ast.js'));
    const PHOTO1 = '\\left\\{ \\begin{array} { l l } { 3 x - 2 y = 1 2 } \\\\ { ( x + 4 y = - 1 0 } \\end{array} \\right.';
    const PHOTO2 = '\\begin{array} { l } { \\left\\{ \\begin{array} { l } { 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array} \\right . } \\end{array}';
    ok('układ ze zdjęcia, model 1: zbędny „(” to błąd, nie zgadywanie', !!latexToExpr(PHOTO1).error && !latexToExpr(PHOTO1).expr, latexToExpr(PHOTO1));
    for (const [l, want, answer] of [
        [PHOTO2, TWO, 'x = 2, y = −3'],
        [PHOTO1.replace('( x', 'x'), TWO, 'x = 2, y = −3'],
        // to samo zdjęcie, inna ramka: klamra wchodzi do pierwszego wiersza albo nie ma środowiska w środku
        ['\\begin{array} { r } { \\{ 3 x - 2 y = 1 2 } \\\\ { x + 4 y = - 1 0 } \\end{array}', TWO, 'x = 2, y = −3'],
        ['\\begin{array} { r } { \\{ 3 x - 2 y = 1 2 \\ \\\\ { x + 4 y = - 1 0 } \\ } \\end{array}', TWO, 'x = 2, y = −3'],
        ['\\begin{array} { l } { \\left \\{ 3 x - 2 y = 1 2 \\right . } \\\\ { \\left . x + 4 y = - 1 0 \\right . } \\end{array}', TWO, 'x = 2, y = −3'],
        ['\\begin{cases} 3x-2y=12 \\\\ x+4y=-10 \\end{cases}', TWO, 'x = 2, y = −3'],
        ['\\begin{cases} 3x - 2y &= 12 \\\\ x + 4y &= -10 \\\\ \\end{cases}', TWO, 'x = 2, y = −3'],
        ['\\left\\{ \\begin{aligned} 3x - 2y &= 12 \\\\ x + 4y &= -10 \\end{aligned} \\right.', TWO, 'x = 2, y = −3'],
        ['\\{ \\begin{array}{rcl} 3 x & - & 2 y & = & 1 2 \\\\ x & + & 4 y & = & - 1 0 \\end{array}', TWO, 'x = 2, y = −3'],
        ['3 . \\ \\left\\{ \\begin{array}{l} 3x-2y=12 , \\\\ x+4y=-10 . \\end{array} \\right.', TWO, 'x = 2, y = −3'],
        ['\\left\\{ \\begin{array} { l } { x + y + z = 6 } \\\\ { x - y + z = 2 } \\\\ { 2 x + y - z = 1 } \\end{array} \\right.', 'x+y+z=6; x-y+z=2; 2x+y-z=1', 'x = 1, y = 2, z = 3'],
        ['\\begin{cases} \\frac{x}{2} + \\frac{y}{3} = 1 \\\\ x - y = 1 \\end{cases}', 'x/2+y/3=1; x-y=1', 'x = 8/5, y = 3/5'],
        ['\\begin{cases} x ^ { 2 } + y ^ { 2 } = 2 5 \\\\ x + y = 7 \\end{cases}', 'x^2+y^2=25; x+y=7', 'x = 3, y = 4 lub x = 4, y = 3'],
        ['\\begin{cases} x > 1 \\\\ x \\leq 4 \\end{cases}', 'x>1; x≤4', 'x ∈ (1, 4⟩'],
    ]) {
        const r = latexToExpr(l), s = r.expr && S.runBare(r.expr);
        ok('układ: ' + l, r.expr === want && !r.uncertain && isValidMathSyntax(r.expr), r);
        ok('układ rozwiązany: ' + l, !!s && s.text === answer && s.explain.steps.length > 3, s && s.text);
    }
    // czytelne, ale nie na pewno: pokazujemy „sprawdź”
    for (const [l, want] of [
        ['\\begin{aligned} 3x - 2y &= 12 \\\\ x + 4y &= -10 \\end{aligned}', TWO], // bez klamry mogą to być dwa osobne zadania
        ['\\begin{cases} 3x-2y=12 \\\\ x+4g=-10 \\end{cases}', '3x-2y=12; x+4g=-10'], // więcej liter niż równań: „y” czytane jako „g”
        ['\\begin{cases} 3x-2y=12 \\\\ 1x+4y=-10 \\end{cases}', '3x-2y=12; 1x+4y=-10'],
        ['\\begin{cases} 3x \\ 2y=12 \\\\ x+4y=-10 \\end{cases}', '3x2y=12; x+4y=-10'],
        ['\\begin{cases} x+y=7 \\ 2 \\\\ x-y=1 \\end{cases}', 'x+y=7?2; x-y=1'],
        ['\\left\\{ \\begin{array}{l} 3x-2y=12 \\\\ x+4y=-10 \\end{array} \\right', TWO],
        ['\\begin{cases} (1) x+y=3 \\\\ (2) x-y=1 \\end{cases}', '(1)x+y=3; (2)x-y=1'], // numery równań, nie mnożenie
    ]) { const r = latexToExpr(l); ok('układ do sprawdzenia: ' + l, r.expr === want && r.uncertain === true, r); }
    ok('urwane \\right przy układzie: cut', latexToExpr('\\left\\{ \\begin{array}{l} x+y=1 \\\\ x-y=3 \\end{array} \\right').cut === true);
    // funkcja przedziałami, macierze, niepełne wiersze: nigdy układ równań
    for (const l of [
        'f ( x ) = \\begin{cases} x^{2} & x < 1 \\\\ 2x-1 & x \\geq 1 \\end{cases}', 'f(x)=\\left\\{ \\begin{array}{ll} x+1 , & x < 1 \\\\ 2 , & x \\geq 1 \\end{array} \\right.',
        '\\begin{cases} x^{2} & x < 1 \\\\ 2x-1 & x \\geq 1 \\end{cases}', '\\begin{cases} x^{2}, & x < 1 \\\\ 2x-1, & x \\geq 1 \\end{cases}',
        '\\begin{cases} x^{2} , x < 1 \\\\ 2x-1 , x \\geq 1 \\end{cases}', '\\begin{cases} { x^{2} \\quad x < 1 } \\\\ { 2x-1 \\quad x \\geq 1 } \\end{cases}',
        '\\begin{cases} x^{2} \\ x < 1 \\\\ 2x-1 \\ x \\geq 1 \\end{cases}', '\\begin{cases} x & - x > 0 \\\\ 1 & - x < 0 \\end{cases}', '\\begin{cases} 1 & x = 0 \\\\ 0 & x = 1 \\end{cases}',
        '\\begin{cases} x^{2} \\text{ dla } x < 1 \\\\ 2x-1 \\text{ dla } x \\geq 1 \\end{cases}',
        '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', '\\begin{bmatrix} x = 1 \\\\ y = 2 \\end{bmatrix}', '\\begin{array}{cc} 1 & 2 \\\\ 3 & 4 \\end{array}', '\\left( \\begin{array}{c} x=1 \\\\ y=2 \\end{array} \\right)',
        '\\begin{cases} 3x-2y=12 \\\\ x+4y= \\end{cases}', '\\begin{cases} 3x-2y=12 \\\\ x+4y \\end{cases}', '\\begin{cases} 3x-2y=12 \\\\ { } \\\\ x+4y=-10 \\end{cases}',
        '\\begin{cases} 3x & 2y = 12 \\\\ x+4y=-10 \\end{cases}', '\\begin{cases} x=y=2 \\\\ x+y=4 \\end{cases}', '\\begin{cases} 3x-2y=12 \\\\ 2+2=4 \\end{cases}', '\\begin{cases} 3x-2y=12 \\end{cases} x+4y=-10',
        '\\begin{array}{l} \\{ x + 1 \\} = 3 \\\\ 2x = 4 \\end{array}', '\\{ 3x-2y=12', '\\{ x = 1 , y = 2 \\}',
        '\\begin{cases} 3x-2y=12 \\\\ x+4y=-10', '\\begin{array}{l} 2x+1=5 \\\\ 2x=4 \\end{array}', // przekształcenia jednego równania pod sobą
        '\\begin{cases} x=1 \\\\ y=2 \\end{cases} \\begin{cases} x=3 \\\\ y=4 \\end{cases}',
    ]) { const r = latexToExpr(l); ok('to nie układ równań: ' + l, !!r.error && !r.expr, r); }
    for (const bad of ['12; x+4y=-10', '24;6', 'x+y=5; x-', 'x+y=5; ', 'x+y=5; (x-y=1']) ok('składnia układu odrzuca: ' + bad, !isValidMathSyntax(bad));
}
// Recenzje PR #50: układ nigdy nie jest pewny, gdy wiersz mógł zgubić początek, znak albo warunek
{
    const { isValidMathSyntax } = require(path.join(root, 'js', 'math-ast.js'));
    const cases = (/** @type {string[]} */ ...rows) => '\\begin{cases} ' + rows.join(' \\\\ ') + ' \\end{cases}';
    for (const l of [
        // wzór i warunek w osobnych kolumnach albo po cienkiej przerwie
        cases('2 \\, & x < 1', '3 \\, & x \\geq 1'), cases('x^{2} \\, & x < 1', '2x-3 \\, & x \\geq 1'), cases('3x + 2 \\, & y = 12', 'x + 4y = -10'),
        cases('3x + 2 ~ & y = 12', 'x + 4y = -10'), cases('x^2 & +x > 0', 'x & +x \\leq 0'), cases('x ^ { 2 } \\, x < 1', '2 \\, x \\geq 1'),
        cases('{ x + 1 , 0 < x }', '{ 2 , 0 \\geq x }'), cases('{ 1 , 0 < x }', '{ 2 , 0 \\geq x }'),
        '\\frac{d}{dx} ' + cases('x+y=1', 'x-y=3'), '\\begin{cases} x+y=1 \\\\ x-y=3 \\end{array}',
    ]) { const r = latexToExpr(l); ok('to nie układ równań: ' + l, !!r.error && !r.expr, r); }
    for (const [l, want] of [
        ['2 . x + y = 7', 'x+y=7'], ['2 . \\ 5 x + y = 3', '5x+y=3'], ['. 5 x + y = 3', '5x+y=3'], ['x ) y = 3', 'y=3'], ['2 x ) + y = 3', '+y=3'], ['{ 2 . x + y = 7 }', 'x+y=7'],
        ['(1) -x+y=3', '(1)-x+y=3'], ['(1) \\ -x+y=3', '(1)-x+y=3'], ['(1) +x+y=3', '(1)+x+y=3'], ['(1) \\frac{1}{2}x+y=3', null], ['(1) \\sqrt{2}x+y=3', null],
        ['2 \\, x = 0', '2x=0'],
    ]) for (const at of [0, 1]) {
        const r = latexToExpr(at ? cases('x-y=1', l) : cases(l, 'x-y=1'));
        ok('początek wiersza do sprawdzenia: ' + l, r.uncertain === true && r.askSecond === true && (!want || r.expr === (at ? 'x-y=1; ' + want : want + '; x-y=1')), r);
    }
    for (const [l, want] of [
        [cases('x : 2 > 1', 'x < 5'), 'x/2>1; x<5'], [cases('1x > 1', 'x < 5'), '1x>1; x<5'], [cases('x + 1 , 5 < 3', 'x > 0'), 'x+1,5<3; x>0'], [cases('x + 1 , 2 x < 3', 'x > 0'), 'x+1,2x<3; x>0'],
        [cases('2 \\, - x > 0', 'x \\geq 1'), '2-x>0; x≥1'], [cases('2 ~ + x > 0', 'x \\geq 1'), '2+x>0; x≥1'],
    ]) { const r = latexToExpr(l); ok('nierówności do sprawdzenia: ' + l, r.expr === want && r.uncertain === true, r); }
    for (const [l, want] of [
        [cases('x+y=3', '(x+1)-y=1'), 'x+y=3; (x+1)-y=1'], [cases('3x & + 2y = 12', 'x & - \\log y = 1'), '3x+2y=12; x-log y=1'], [cases('3 x & - 2 x & < 3', 'x > 0'), '3x-2x<3; x>0'],
        [cases('x+y=3 \\\\[2mm] x-y=1'), 'x+y=3; x-y=1'], ['\\left\\{ \\begin{array}{l} x+y=3 \\\\ [ 4 p t ] x-y=1 \\end{array} \\right.', 'x+y=3; x-y=1'],
        ['3 . \\left\\{ \\begin{array}{l} x+y=3 \\\\ x-y=1 \\end{array} \\right.', 'x+y=3; x-y=1'],
    ]) { const r = latexToExpr(l); ok('układ pewny jak dotąd: ' + l, r.expr === want && !r.uncertain, r); }
    // wzór w klamrach { } z podwojonym ukośnikiem modelu to nie układ
    for (const [l, want] of [
        ['\\{ \\\\frac{1}{2} + x \\}', '(1/2+x)'], ['\\left\\{ 2 \\\\cdot x + 1 \\right\\}', '(2*x+1)'], ['\\{ x + \\\\sqrt{2} \\}', '(x+sqrt(2))'], ['\\left\\{ \\\\left( x + 1 \\\\right) \\right\\}', '((x+1))'],
    ]) { const r = latexToExpr(l); ok('wzór w klamrach: ' + l, r.expr === want && !r.uncertain, r); }
    for (const l of ['{ \\left\\{ 3x-2y=12 \\right } \\\\ { x+4y=-10 }', '{ \\left\\{ 3x-2y=12 } \\\\ { x+4y=-10 }', '{ \\left\\{ 3x-2y=12 \\right. } \\\\ { \\left. x+4y=-10 \\right }']) {
        const r = latexToExpr('\\begin{array}{l} ' + l + ' \\end{array}');
        ok('klamra w wierszu, urwane \\right: ' + l, r.expr === '3x-2y=12; x+4y=-10' && r.uncertain === true && r.cut === true, r);
    }
    for (const good of ['C((n+1); 2)', 'C(sqrt(n); 2)', 'C(2(n+1); 3) = 10', '2*C((n-1); (k-1))', 'C((4+2)/2; 2)', 'C(7; 2(1+1))', 'x = 1; C(5; 2) = y', 'C(5; 2)x + y = 12; x - y = 1', 'Σ(k=1..5) k = x; x=1'])
        ok('składnia przepuszcza: ' + good, isValidMathSyntax(good));
    for (const bad of ['Σ(k=1..5) k; x=1', 'x=1; C(5; 2)', 'x=1; ;y=2', 'x=1)); (y=2']) ok('składnia odrzuca: ' + bad, !isValidMathSyntax(bad));
}
// urwane \right zostaje „ucięte”, także gdy wcześniej zadziała inny powód niepewności (PR #46)
for (const l of ['\\frac { d } { d x } \\left( x ^ { 2 } + 1 \\right', '\\left( 9 \\ x \\right', '\\left( x + 1 : 2 \\right', '\\left( 2 \\frac { 1 } { 3 } x \\right', '\\left( 8 \\cdot 3 \\right) = \\left( 2 \\right'])
    { const r = latexToExpr(l); ok('ucięte i niepewne: ' + l, r.uncertain === true && r.cut === true, r); }
ok('domknięte \\right nie jest ucięte', latexToExpr('\\left( 9 \\ x \\right)').cut === undefined, latexToExpr('\\left( 9 \\ x \\right)'));

console.log(fail ? '❌ ' + fail + ' błędów, ' + pass + ' ok' : '✅ ' + pass + ' ok');
process.exit(fail ? 1 : 0);
