// @ts-check
// Testy jednostkowe i integracyjne modułu macierzy i wyznaczników (Etap C4b — js/math-matrix.js).
// Uruchom: node test/math-matrix.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');

const AST = require(path.join(root, 'js', 'math-ast.js'));
const SOL = require(path.join(root, 'js', 'solution-model.js'));
const M = require(path.join(root, 'js', 'math-matrix.js'));

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}
/** @param {string} q @returns {any} */
const run = (q) => {
    const d = M.detect(q);
    return d ? M.run(d) : null;
};
/** @param {string} q @returns {string | null} */
const text = (q) => {
    const r = run(q);
    return r ? r.text : null;
};

// ── 1. Parsowanie i arytmetyka podstawowa (exact Q) ──────────
const BASIC = [
    ['[[1, 2], [3, 4]] + [[5, 6], [7, 8]]', '[[6, 8], [10, 12]]'],
    ['[[5, 6], [7, 8]] - [[1, 2], [3, 4]]', '[[4, 4], [4, 4]]'],
    ['[[1/2, -1/3], [2/3, 1]] + [[1/2, 1/3], [1/3, -1]]', '[[1, 0], [1, 0]]'],
    ['3 * [[1, -2], [0, 4]]', '[[3, −6], [0, 12]]'],
    ['[[1, 2], [3, 4]] * 1/2', '[[1/2, 1], [3/2, 2]]'],
    ['-[[1, -2], [3, 0]]', '[[−1, 2], [−3, 0]]'],
    ['[[1, 2], [3, 4]] * [[5, 6], [7, 8]]', '[[19, 22], [43, 50]]'],
    ['[[1, 2, 3], [4, 5, 6]] * [[7, 8], [9, 10], [11, 12]]', '[[58, 64], [139, 154]]'],
    ['[[1, 2], [3, 4]]^0', '[[1, 0], [0, 1]]'],
    ['[[1, 2], [3, 4]]^1', '[[1, 2], [3, 4]]'],
    ['[[1, 2], [3, 4]]^2', '[[7, 10], [15, 22]]'],
    ['[[1, 1], [1, 0]]^5', '[[8, 5], [5, 3]]'],
    ['2 * [[1, 2], [3, 4]] - [[2, 1], [0, 5]]', '[[0, 3], [6, 3]]'],
    ['[[1, 2, 3], [4, 5, 6]]^T', '[[1, 4], [2, 5], [3, 6]]'],
    ['transpozycja [[1, 2], [3, 4], [5, 6]]', '[[1, 3, 5], [2, 4, 6]]'],
    ['tr([[1, 2], [3, 4]])', '5'],
    ['ślad [[2, -1, 0], [3, 5, 1], [4, 2, -3]]', '4'],
    ['tr([[1/3, 2], [5, 2/3]])', '1'],
];
for (const [q, want] of BASIC) {
    const got = text(q);
    ok('podstawowe: ' + q + ' = ' + want, got === want, got);
}
ok('ślad daje wartość liczbową: tr([[1,2],[3,4]]) → value=5', run('tr([[1, 2], [3, 4]])')?.value === 5);

// ── 2. Wyznaczniki (1×1, 2×2, 3×3, 4×4, 5×5) ────────────────
const DETS = [
    ['det([[7]])', '7', 7],
    ['det([[1, 2], [3, 4]])', '−2', -2],
    ['wyznacznik [[2, 5], [1, 3]]', '1', 1],
    ['det([[1/2, 1/3], [1/4, 1/5]])', '1/60', 1 / 60],
    ['det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])', '22', 22],
    ['det([[2, 0, 0], [3, 5, 0], [1, 4, -2]])', '−20', -20],
    ['det([[1, 2, 3], [4, 5, 6], [7, 8, 9]])', '0', 0],
    ['det([[1, 0, 2, -1], [3, 0, 0, 5], [2, 1, 4, -3], [1, 0, 5, 0]])', '30', 30],
    ['det([[2, 1, 0, 0, 0], [1, 2, 1, 0, 0], [0, 1, 2, 1, 0], [0, 0, 1, 2, 1], [0, 0, 0, 1, 2]])', '6', 6],
];
for (const [q, want, numVal] of DETS) {
    const r = run(q);
    ok('det: ' + q + ' = ' + want, !!r && r.text === want, r && r.text);
    ok('det value: ' + q, !!r && typeof r.value === 'number' && Math.abs(r.value - numVal) < 1e-12, r && r.value);
}
// 3×3 powinien mieć 2 sposoby (Sarrus i Laplace)
{
    const r3 = run('det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])');
    ok('det 3×3: ma 2 sposoby (Sarrus i Laplace)', !!r3 && r3.explain && r3.explain.solution && r3.explain.solution.sposoby.length === 2, r3?.explain?.solution?.sposoby?.map((/** @type {any} */ s) => s.nazwa));
}

// ── 3. Macierz odwrotna (2×2, 3×3, 4×4, osobliwa, ułamki dokładne) ──
const INVS = [
    ['[[1, 2], [3, 4]]^(-1)', '[[−2, 1], [3/2, −1/2]]'],
    ['odwrotna [[4, 7], [2, 6]]', '[[3/5, −7/10], [−1/5, 2/5]]'],
    ['macierz odwrotna [[1, 2, 3], [0, 1, 4], [5, 6, 0]]', '[[−24, 18, 5], [20, −15, −4], [−5, 4, 1]]'],
    ['[[1, 1/2], [1/2, 1/3]]^(-1)', '[[4, −6], [−6, 12]]'],
    ['[[1, 2], [3, 4]]^(-2)', '[[11/2, −5/2], [−15/4, 7/4]]'],
    ['odwrotna [[1, 0, 0, 0], [2, 1, 0, 0], [0, 3, 1, 0], [0, 0, 4, 1]]', '[[1, 0, 0, 0], [−2, 1, 0, 0], [6, −3, 1, 0], [−24, 12, −4, 1]]'],
];
for (const [q, want] of INVS) {
    const got = text(q);
    ok('odwrotna: ' + q + ' = ' + want, got === want, got);
}
// Macierz osobliwa det = 0
{
    const sing = run('odwrotna [[1, 2], [2, 4]]');
    ok('macierz osobliwa: jasny komunikat bez wyjątku', !!sing && /osobliwa|nie istnieje/i.test(sing.text || ''), sing && sing.text);
    ok('macierz osobliwa: ma kroki z det = 0', !!sing && !!sing.explain && sing.explain.steps.length >= 2, sing && sing.explain);
}
// Niezależna weryfikacja A * A^-1 = I w rdzeniu (Hilbert 3×3 — klasyczny test błędów zaokrągleń!)
{
    const H3 = M._core.parseMatrix('[[1, 1/2, 1/3], [1/2, 1/3, 1/4], [1/3, 1/4, 1/5]]');
    const invH3 = M._core.matInv(H3);
    ok('Hilbert 3×3: dokładna odwrotna całkowita', !!invH3 && M._core.fmtMatrix(invH3) === '[[9, −36, 30], [−36, 192, −180], [30, −180, 180]]', invH3 && M._core.fmtMatrix(invH3));
    const prod = M._core.matMul(H3, invH3);
    ok('Hilbert 3×3: A · A⁻¹ === I dokładnie w Q', M._core.matEq(prod, M._core.matEye(3)));
}

// ── 4. Rząd macierzy ─────────────────────────────────────────
const RANKS = [
    ['rząd [[1, 2], [3, 4]]', '2', 2],
    ['rząd [[1, 2], [2, 4]]', '1', 1],
    ['rank([[0, 0], [0, 0]])', '0', 0],
    ['rząd [[1, 2, 3], [4, 5, 6], [7, 8, 9]]', '2', 2],
    ['rank([[1, 2, 1, 0], [2, 4, 2, 1], [3, 6, 3, 2]])', '2', 2],
    ['rząd [[1, 0, 2], [0, 1, 3], [0, 0, 5]]', '3', 3],
];
for (const [q, want, numVal] of RANKS) {
    const r = run(q);
    ok('rząd: ' + q + ' = ' + want, !!r && r.text === want && r.value === numVal, r);
}

// ── 5. Układy równań: Gauss i Cramer (oznaczony, nieoznaczony, sprzeczny) ──
{
    const g2 = run('gauss [[2, 1 | 5], [1, -1 | 1]]');
    ok('gauss 2×2 oznaczony (macierz rozszerzona)', !!g2 && g2.text === 'x₁ = 2, x₂ = 1', g2 && g2.text);

    const gEq = run('gauss 2x + y = 5; x - y = 1');
    ok('gauss 2×2 oznaczony (równania)', !!gEq && gEq.text === 'x = 2, y = 1', gEq && gEq.text);

    const g3 = run('gauss x + y + z = 6; x - y + z = 2; x + y - z = 0');
    ok('gauss 3×3 oznaczony', !!g3 && g3.text === 'x = 1, y = 2, z = 3', g3 && g3.text);

    const gInc = run('gauss [[1, 2 | 3], [2, 4 | 7]]');
    ok('gauss sprzeczny', !!gInc && /sprzeczny|brak rozwiązań/i.test(gInc.text || ''), gInc && gInc.text);

    const gInf = run('gauss [[1, 2 | 3], [2, 4 | 6]]');
    ok('gauss nieoznaczony', !!gInf && /nieoznaczony|nieskończenie|t/i.test(gInf.text || ''), gInf && gInf.text);

    const c2 = run('cramer 2x + y = 5; x - y = 1');
    ok('cramer 2×2 oznaczony', !!c2 && c2.text === 'x = 2, y = 1', c2 && c2.text);

    const c3 = run('cramer x + y + z = 6; 2x - y + z = 3; x + 2y - z = 2');
    ok('cramer 3×3 oznaczony', !!c3 && c3.text === 'x = 1, y = 2, z = 3', c3 && c3.text);

    const cMat = run('cramer [[2, 1 | 5], [1, -1 | 1]]');
    ok('cramer 2×2 macierzowo', !!cMat && cMat.text === 'x₁ = 2, x₂ = 1', cMat && cMat.text);

    const cInc = run('cramer x + y = 2; 2x + 2y = 5');
    ok('cramer sprzeczny', !!cInc && /sprzeczny|brak rozwiązań/i.test(cInc.text || ''), cInc && cInc.text);

    const cInf = run('cramer x + y = 2; 2x + 2y = 4');
    ok('cramer nieoznaczony', !!cInf && /nieoznaczony|nieskończenie/i.test(cInf.text || ''), cInf && cInf.text);

    // Pułapka 3×3: W = Wx = Wy = Wz = 0, ale układ jest SPRZECZNY (równoległe płaszczyzny!)
    const cTrap = run('cramer x + y + z = 1; x + y + z = 2; x + y + z = 3');
    ok('cramer 3×3 pułapka W=Wx=Wy=Wz=0 sprzeczny', !!cTrap && /sprzeczny|brak rozwiązań/i.test(cTrap.text || ''), cTrap && cTrap.text);
}

// ── 6. Błędy wymiarów i brak fałszywych wykryć (kolizje) ────
{
    const errAdd = run('[[1, 2], [3, 4]] + [[1, 2, 3], [4, 5, 6]]');
    ok('niezgodne wymiary dodawania: czytelny błąd', !!errAdd && !!errAdd.error && /wymiar/i.test(errAdd.error), errAdd);

    const errMul = run('[[1, 2]] * [[1, 2]]');
    ok('niezgodne wymiary mnożenia: czytelny błąd', !!errMul && !!errMul.error && /wymiar|kolumn/i.test(errMul.error), errMul);

    const errDet = run('det([[1, 2, 3], [4, 5, 6]])');
    ok('det niekwadratowej: czytelny błąd', !!errDet && !!errDet.error && /kwadratow/i.test(errDet.error), errDet);

    const errTr = run('tr([[1, 2, 3], [4, 5, 6]])');
    ok('ślad niekwadratowej: czytelny błąd', !!errTr && !!errTr.error && /kwadratow/i.test(errTr.error), errTr);

    // Ochrona przed kolizją z resztą kalkulatora
    for (const nonMat of [
        '2 + 2', 'odwrotna x^2', 'odwrotna 2x+3', 'rozwiąż 2x + y = 5; x - y = 1',
        'lim x→0 sin(x)/x', 'pochodna x^2', 'całka x^2', '(2+3i)*(4-5i)',
        'trasa z Gdańska do Krakowa', '100 zł + 20 eur', '[1, 2, 3]',
    ]) {
        ok('brak kolizji: ' + nonMat, M.detect(nonMat) === null, M.detect(nonMat));
    }
}

// ── 7. Tożsamości algebraiczne i wyrażenia złożone ──────────
{
    const A = M._core.parseMatrix('[[2, 1, 3], [0, -1, 4], [5, 2, 1]]');
    const B = M._core.parseMatrix('[[1, -2, 0], [3, 1, 2], [-1, 4, 1]]');
    // det(A·B) === det(A)·det(B)
    ok('det(A·B) === det(A)·det(B)',
        AST.eq(M._core.matDet(M._core.matMul(A, B)), AST.mul(M._core.matDet(A), M._core.matDet(B))));
    // (A·B)^T === B^T · A^T
    ok('(A·B)^T === B^T · A^T',
        M._core.matEq(M._core.matTranspose(M._core.matMul(A, B)), M._core.matMul(M._core.matTranspose(B), M._core.matTranspose(A))));
    // (A⁻¹)⁻¹ === A
    const invA = M._core.matInv(A);
    ok('(A⁻¹)⁻¹ === A (3×3)', !!invA && M._core.matEq(/** @type {any} */ (M._core.matInv(invA)), A));
    // det(A⁻¹) === 1 / det(A)
    ok('det(A⁻¹) === 1/det(A)', !!invA && AST.eq(M._core.matDet(invA), AST.div(AST.ONE, M._core.matDet(A))));
    // tr(A + B) === tr(A) + tr(B)
    ok('tr(A + B) === tr(A) + tr(B)',
        AST.eq(M._core.matTrace(M._core.matAdd(A, B)), AST.add(M._core.matTrace(A), M._core.matTrace(B))));

    // Wyrażenie złożone z kilkoma działaniami
    ok('złożone: det([[1,2],[3,4]] * [[2,0],[1,3]]) = -12', text('det([[1, 2], [3, 4]] * [[2, 0], [1, 3]])') === '−12', text('det([[1, 2], [3, 4]] * [[2, 0], [1, 3]])'));
    ok('złożone: ([[1, 2], [3, 4]]^T)^T = [[1, 2], [3, 4]]', text('([[1, 2], [3, 4]]^T)^T') === '[[1, 2], [3, 4]]', text('([[1, 2], [3, 4]]^T)^T'));
    ok('złożone: [[1, 2], [3, 4]] / 2 = [[1/2, 1], [3/2, 2]]', text('[[1, 2], [3, 4]] / 2') === '[[1/2, 1], [3/2, 2]]', text('[[1, 2], [3, 4]] / 2'));

    // Układ prostokątny (nadokreślony i niedookreślony) w Gaussie
    const overDet = run('gauss [[1, 1 | 3], [1, -1 | 1], [2, 1 | 5]]');
    ok('gauss nadokreślony spójny 3×2 → x₁ = 2, x₂ = 1', !!overDet && overDet.text === 'x₁ = 2, x₂ = 1', overDet && overDet.text);
    const underDet = run('gauss [[1, 1, 1 | 3], [0, 1, 2 | 4]]');
    ok('gauss niedookreślony 2×3 → nieoznaczony z parametrem t', !!underDet && /nieoznaczony/.test(underDet.text || '') && /t/.test(underDet.text || ''), underDet && underDet.text);

    // 4×4 wyznacznik z zamianą wierszy (pierwszy element 0) — zweryfikowane w SymPy: det = 8
    ok('det 4×4 z zerem w (1,1) i zamianą wierszy', text('det([[0, 1, 2, 3], [1, 2, 3, 4], [2, 1, 0, 1], [3, 0, 1, 2]])') === '8', text('det([[0, 1, 2, 3], [1, 2, 3, 4], [2, 1, 0, 1], [3, 0, 1, 2]])'));

    // Odwrotna 2×2 ma 2 sposoby (Wzór 2×2 + Gauss-Jordan)
    const inv2 = run('odwrotna [[1, 2], [3, 4]]');
    ok('odwrotna 2×2: ma 2 sposoby', !!inv2 && inv2.explain && inv2.explain.solution && inv2.explain.solution.sposoby.length === 2, inv2?.explain?.solution?.sposoby?.map((/** @type {any} */ s) => s.nazwa));
}

// ── 8. Walidacja solution-model.js dla wszystkich operacji ───
{
    const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
    const SAMPLES = [
        '[[1, 2], [3, 4]] + [[5, 6], [7, 8]]',
        '[[1, 2], [3, 4]] * [[5, 6], [7, 8]]',
        '3 * [[1, -2], [0, 4]]',
        '[[1, 2], [3, 4]]^2',
        '[[1, 2], [3, 4]]^(-2)',
        '[[1, 2], [3, 4]]^T',
        'tr([[1, 2], [3, 4]])',
        'det([[1, 2], [3, 4]])',
        'det([[1, 2, 3], [0, 4, 5], [1, 0, 6]])',
        'det([[1, 0, 2, -1], [3, 0, 0, 5], [2, 1, 4, -3], [1, 0, 5, 0]])',
        'odwrotna [[1, 2], [3, 4]]',
        'odwrotna [[1, 2, 3], [0, 1, 4], [5, 6, 0]]',
        'odwrotna [[1, 2], [2, 4]]',
        'rząd [[1, 2, 3], [4, 5, 6], [7, 8, 9]]',
        'gauss [[2, 1 | 5], [1, -1 | 1]]',
        'gauss [[1, 2 | 3], [2, 4 | 7]]',
        'gauss [[1, 2 | 3], [2, 4 | 6]]',
        'cramer 2x + y = 5; x - y = 1',
        'cramer x + y + z = 6; 2x - y + z = 3; x + 2y - z = 2',
    ];
    for (const q of SAMPLES) {
        const r = run(q);
        const sol = r && r.explain && r.explain.solution;
        const errs = sol ? SOL.validateSolution(sol, { rules: FORMULAS }) : ['brak solution'];
        ok('solution-model + rules OK: ' + q, errs.length === 0, errs);
    }
}

// ── Polski przecinek dziesiętny: albo jednoznacznie, albo wcale ──
{
    const same = [
        ['det([[1,2],[3,4]])', '−2'],                 // bez spacji przecinek dalej oddziela
        ['det([[1,2], [3, 4]])', '−2'],
        ['det([[1,-2],[3,4]])', '10'],
        ['det([[1,5; 2], [3,5; 4]])', '−1'],          // 1,5·4 − 2·3,5
        ['gauss [[1,5; 1 | 3,5], [1; -1 | 1]]', 'x₁ = 9/5, x₂ = 4/5'],
        ['gauss [[1, 2], [3, 4]] = [1,5; 2]', 'x₁ = −1, x₂ = 5/4'],
        ['1,5 * [[1,2],[3,4]]', '[[3/2, 3], [9/2, 6]]'],
        ['det([[1.5,2.5, 3.5], [0, 1, 0], [0, 0, 1]])', '3/2'],   // przy kropkach przecinek na pewno oddziela
        ['gauss [[2, 1 | 3,5], [1, -1 | 1]]', 'x₁ = 3/2, x₂ = 1/2'],
        ['gauss [[1 | 3,5]]', 'x₁ = 7/2'],
        ['[[1,5; 2], [3; 4]] * [[2.5], [1.5]]', '[[27/4], [27/2]]'],
        ['[[1,5; 2], [3; 4]] * [[(2,5)], [(1,5)]]', '[[27/4], [27/2]]'],   // przecinek w nawiasie jest dziesiętny
        ['det([[(1,5), 2], [3, 4]])', '0'],
    ];
    for (const [q, want] of same) ok('przecinek: ' + q, text(q) === want, text(q));
    for (const q of ['[[1,5; 2], [3; 4]] * [[2,5], [1,5]]', 'gauss [[1,5; 2], [3; 4]] = [2,5]']) ok('średniki w jednej, przecinki w drugiej: ' + q, /kropki/.test(text(q) || ''), text(q));
    for (const q of ['[[max(1;2), 2], [3, 4]] + [[1,2],[3,4]]', '[[1,2],[3,4]] + [[max(1;(2)), 2], [3, 4]]']) ok('średnik w funkcji to nie średnik macierzy: ' + q, text(q) === '[[3, 4], [6, 8]]', text(q));
    for (const [q, want] of [['det([[max(1,5; 1/2; 1), 2], [min(3; -4), 4]])', '14'], ['[[max(1, 2), min(max(1;3); 5)]] * 2', '[[4, 6]]'], ['[[2max(1;2)]]*2', '[[8]]'], ['[[1+3min(4;2), 1]]*2', '[[14, 2]]']]) ok('min/max w komórce: ' + q, text(q) === want, text(q));
    for (const [q, name] of [['[[max(1), 2], [3, 4]] * 2', 'NotSupported'], ['[[max(1; 2, 2], [3, 4]] * 2', 'SyntaxError']]) { // pierwsze daje komunikat „Jeszcze tego nie rozwiążę”, drugie to zapis w trakcie pisania
        let got = ''; try { got = String(text(q)); } catch (e) { got = e.constructor.name; }
        ok('max( bez dwóch liczb albo niedomknięte: ' + q, got === name, got);
    }
    for (const q of ['det([[1,5, 2], [3,5, 4], [1, 1, 1]])', '[[1,5, 2], [3, 4]]', 'det([[1, 2,5], [3, 4]])', 'det([[1,5 , 2], [3, 4]])',
        'det([[1,5; 2],[3,4]])', 'gauss [[1,5, 1 | 3], [1, -1 | 1]]', 'gauss [[1, 2], [3, 4]] = [1,5, 2]']) {
        ok('przecinek niejednoznaczny → podpowiedź, nie wynik: ' + q, /średnikiem/.test(text(q) || ''), text(q));
    }
}

// ── Audyt 2027-01: rachunek bez skoków (podwyznaczniki, sumy Sarrusa, dopełnienia, potęgi) ──
{
    const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
    /** zapisy kroków wszystkich sposobów, z „Pokaż, jak” @param {string} q @returns {string} */
    const zapisy = (q) => {
        const walk = (/** @type {any[]} */ els) => els.flatMap((/** @type {any} */ e) => [e.po.zapis, e.dlaczego].concat(e.zmiana && e.zmiana.jak ? walk(e.zmiana.jak) : []));
        return run(q).explain.solution.sposoby.flatMap((/** @type {any} */ s) => [s.opis].concat(walk(s.elementy))).join('\n').replace(/[⟦⟧]/g, '');
    };
    for (const [q, ...parts] of [
        ['det([[2,1,3],[1,1,4],[3,2,6]])', 'det([[1, 4], [2, 6]]) = 1 · 6 − 4 · 2 = 6 − 8 = −2', '= 2 · (−2) − 1 · (−6) + 3 · (−1) = −4 + 6 − 3 = −1', 'Wybieramy 1. wiersz (żadna linia nie ma zer)', 'Żadna linia nie ma zer'],
        ['det([[1,2,3],[4,5,6],[7,8,9]])', 'S₁ = 45 + 84 + 96 = 225', 'S₂ = 105 + 48 + 72 = 225', '= 225 − 225 = 0'],
        ['odwrotna [[1, 2, 3], [0, 1, 4], [5, 6, 0]]', 'S₁ = 0 + 40 + 0 = 40', 'D₁₂ = −det([[0, 4], [5, 0]]) = −(0 · 0 − 4 · 5) = 20', 'D₃₃ = det([[1, 2], [0, 1]]) = 1 · 1 − 2 · 0 = 1', '(A^D)^T = [[−24, 20, −5]', '(1/det A) · (A^D)^T'],
        ['det([[1,2],[3,4]])+5', '1 · 4 − 2 · 3 = 4 − 6 = −2', '−2 + 5 = 3'],
        ['[[1,2],[3,4]]^3', 'c₁₁ = 7 · 1 + 10 · 3 = 37'],
        ['[[1,1],[0,1]]^6', '[[1, 5], [0, 1]] · [[1, 1], [0, 1]] = [[1, 6], [0, 1]]'],
    ]) {
        const all = zapisy(q);
        for (const p of parts) ok('krok ' + q + ' pokazuje: ' + p, all.includes(p), all);
        const errs = SOL.validateSolution(run(q).explain.solution, { rules: FORMULAS });
        ok('solution-model + rules OK: ' + q, errs.length === 0, errs);
    }
    ok('0 zer: bez „najwięcej zer”', !/najwięcej zer|liczbą zer/.test(zapisy('det([[2,1,3],[1,1,4],[3,2,6]])')));
}

console.log(`math-matrix: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
