// Rysunek wzoru: zapis pola → LaTeX (js/expr-to-latex.js).
// Uruchom: node test/expr-to-latex.js
// Bramka: każdy z 58 wzorów zestawu granic, narysowany i odczytany z powrotem (latexToExpr),
// daje to samo zadanie (zmienna, cel, wartości w punktach próbnych) — rysunek nie kłamie.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const { exprToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
const { latexToExpr } = require(path.join(root, 'js', 'latex-to-expr.js'));
const S = require(path.join(root, 'js', 'math-steps.js'));
const C = require(path.join(root, 'js', 'math-calculus.js'))._core;
const ZESTAW = require('./limits-zestaw.json');

let pass = 0, fail = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++;
    console.log('  ✗', name, got === undefined ? '' : '→ ' + JSON.stringify(got));
}

const PAIRS = [
    ['lim n→∞ ((5n+7)/(5n-8))^n', '\\lim_{n\\to \\infty}\\left(\\frac{5n+7}{5n-8}\\right)^{n}'],
    ['lim x→-∞ x/sqrt(3x^2+5)', '\\lim_{x\\to -\\infty}\\frac{x}{\\sqrt{3x^{2}+5}}'],
    // suma w granicy zostaje w nawiasie (inaczej czyta się jak (lim A) − B)
    ['lim n→∞ (∛(n^3+8n^2)-∛(n^3+2n^2))', '\\lim_{n\\to \\infty}\\left(\\sqrt[3]{n^{3}+8n^{2}}-\\sqrt[3]{n^{3}+2n^{2}}\\right)'],
    ['lim x→0+ sin x/x', '\\lim_{x\\to 0^{+}}\\frac{\\sin x}{x}'],
    ['lim n→∞ (log_2(8n+1)-log_2(n+6))', '\\lim_{n\\to \\infty}\\left(\\log_{2}\\left(8n+1\\right)-\\log_{2}\\left(n+6\\right)\\right)'],
    // rysunek pokazuje, co parser liczy: 1/2n = (1/2)·n
    ['1/2n', '\\frac{1}{2}n'],
    // mnożenie przez sprzężenie: dwa ułamki obok siebie, nie piętrowy (zrzut 2026-11-30); jawny nawias zostaje piętrowy
    ['1/(a-b)*(a+b)/(a+b)', '\\frac{1}{a-b}\\cdot \\frac{a+b}{a+b}'],
    ['(1/a*(b))/c', '\\frac{\\frac{1}{a}\\cdot \\left(b\\right)}{c}'],
    ['2,5/x', '\\frac{2{,}5}{x}'],
    ['-x^2', '-x^{2}'], ['(-x)^2', '\\left(-x\\right)^{2}'],
    ['sin^2(x)+cos(x)^2', '\\sin^{2} x+\\cos^{2} x'],
    ['pochodna x^2*sin x', '\\left(x^{2}\\cdot \\sin x\\right)^{\\prime}'],
    ['całka od 0 do 1 x^2 dx', '\\int_{0}^{1} x^{2}\\,dx'],
];
for (const [q, want] of PAIRS) { const t = exprToLatex(q); ok(q, t === want, t); }
// zapis urwany na operatorze + okienko □ (app.js dopisuje je jako ducha, żeby rysunek nie wracał do tekstu)
for (const q of ['x^2-□', 'x^2-5x+6=□', 'x^2/□', 'x^□', '1/2+□', 'x^2 < □']) {
    const t = exprToLatex(q, -1, { at: true });
    ok('duch ' + q, !!t && t.indexOf('\\htmlClass{calc-slot}{\\square}') >= 0, t);
}
// duch w środku zapisu (√(12 + □)) i obok aktywnego okienka: klasa ducha trafia w dobre okienko
{
    const t = exprToLatex('sqrt(12+□)', -1, { at: true, ghost: 0 });
    ok('duch przed nawiasem', !!t && t.indexOf('calc-slot calc-slot--ghost') >= 0, t);
    const t2 = exprToLatex('(□)/(3+□)', 0, { at: true, ghost: 1 });
    ok('duch + aktywne okienko', !!t2 && t2.indexOf('calc-slot calc-slot--active') >= 0 && t2.indexOf('calc-slot calc-slot--ghost') > t2.indexOf('calc-slot--active'), t2);
}
// urwany zapis w trakcie pisania: rysunek po dokończeniu (duch □ + domknięcia), ale tylko gdy dokończony zapis ma rysunek
{
    const { tailToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const tex = (s) => { const t = tailToLatex(s, -1); return t && t.latex; };
    const ghost = (s) => { const t = tex(s); return !!t && t.indexOf('calc-slot--ghost') >= 0; };
    const drawn = (s, want, close) => {
        const t = tailToLatex(s, -1);
        ok('urwany ' + s + ' → ' + want, !!t && t.latex === exprToLatex(want, -1, { at: true }) && t.ghostClose.join() === close, t);
    };
    drawn('sqrt(2', 'sqrt(2)', '4-7');
    drawn('(1+2)/(3+4', '(1+2)/(3+4)', '6-11');
    drawn('|x-3', '|x-3|', '0-5');
    drawn('e^(2x', 'e^(2x)', '2-6');
    drawn('((1/2)', '((1/2))', '0-7');
    drawn('(|x', '(|x|)', '1-4,0-5');
    for (const s of ['x^2+', 'sqrt(12+)', '(1+2)/(', 'sin(30)+cos', 'sqrt(', '2^', '|', 'x^2-5x+6=']) ok('duch ' + s, ghost(s), tex(s));
    for (const s of ['2+', '2*(', '(46']) ok('urwane działanie też rysunkiem ' + s, !!tailToLatex(s, -1), tailToLatex(s, -1));
    for (const s of ['100 zł +', 'x', '100 kg', 'ile to (', 'ka', 'kaw', '', '450 eur na pln', '100 usd na pln', '50 gbp to pln']) ok('bez rysunku ' + JSON.stringify(s), tailToLatex(s, -1) === null, tailToLatex(s, -1));
    for (const s of ['cos', '2ln', 'x*sin', 'arcsin']) ok('urwana nazwa funkcji ' + s, !!tailToLatex(s, -1), tailToLatex(s, -1));
    const t = tailToLatex('(□)/(', 0).latex;
    ok('urwany: aktywne okienko przed duchem', !!t && t.indexOf('calc-slot calc-slot--active') >= 0 && t.indexOf('calc-slot--ghost') > t.indexOf('calc-slot--active'), t);
    ok('urwany: domknięcie za duchem', tailToLatex('(1+2)/(', -1).ghostClose.join() === '6-9');
    // [EN] klasa: ⌫ znak po znaku przez każdy szablon klawiatury z funkcją/indeksem nie wypada z rysunku (sin^2 → sin^, log_3 → log_, a_1 → a_)
    //      także w połowie lim/Σ/całki/C/V (v1.08.88); tekstem zostaje dopiero zapis bez zmiennej (lim , Σ() i urwany początek (c, ca)
    const FK = require(path.join(root, 'js', 'formula-keys.js'));
    for (const keys of Object.values(FK.PAGES)) for (const k of keys) {
        if (k.gap) continue;
        for (const x of [k, ...(FK.view(k, '').alts || [])]) {
            const v = FK.view(x, ''), raw = v.tpl || v.ins || '';
            if (!/[a-zΣ∫]/i.test(raw)) continue;
            const full = raw.replace(/□/g, '2');
            if (!exprToLatex(full, -1, { at: true })) continue;
            for (let i = full.length - 1; i > 0; i--) {
                const p = full.slice(0, i);
                if (!p.trim() || /^(?:lim ?|Σ\(?|∫)$/.test(p) || /^(?:czy(?:\s+\d+)?(?:\s+jest)?|\d+\s+(?:na|dla))\s*$/i.test(p) || (/[a-ząćęłńóśźż]$/i.test(p) && !tailToLatex(p, -1))) continue; // [EN] urwane słowo (s, si) i goły spójnik (2 na , czy 2) zostają tekstem
                ok('⌫ przez ' + raw + ': ' + JSON.stringify(p) + ' rysunkiem', !!(exprToLatex(p, -1, { at: true }) || tailToLatex(p, -1)));
            }
        }
    }
    const sq = tex('sin^') || '';
    ok('sin^: duch w wykładniku i w argumencie', (sq.match(/calc-slot--ghost/g) || []).length === 2, sq);
    const lb = tailToLatex('log_□', 0);
    ok('log_□: aktywna podstawa, duch w argumencie', !!lb && /log_\{\\htmlData\{[^}]*\}\{\\htmlClass\{calc-slot calc-slot--active/.test(lb.latex) && lb.latex.indexOf('calc-slot--ghost') > 0, lb && lb.latex);
    ok('sin^2: ghostClose domknięcia', tailToLatex('sin^2', -1).ghostClose.join() === '5-8');
    // [EN] urwana konstrukcja: duchy tylko dopisane na końcu, dopisane „)” przygaszone, litery bez kształtu dalej tekstem
    for (const s of ['lim x→2 ', 'lim x→', 'lim x', 'Σ(k=1..', 'Σ(k=1..n) ', 'całka x od 0 d', 'C(5', 'V(7; ']) ok('urwana konstrukcja ' + JSON.stringify(s), ghost(s), tex(s));
    for (const s of ['c', 'ca', 'C', 'V', 'cm', 'lim', 'lim ', 'Σ(', '∫', 'li']) ok('urwany początek bez rysunku ' + JSON.stringify(s), tailToLatex(s, -1) === null, tailToLatex(s, -1));
    ok('Σ(k=1..: dopisane „)” przygaszone', tailToLatex('Σ(k=1..', -1).ghostClose.join() === '1-9');
    // [EN] klasa (nagranie 2026-12-12 20:25): jeden urwany albo pusty wiersz klamry nie zrzuca całości do tekstu — ⌫ w każdym miejscu
    //      układu zostawia rysunek, a każda cyfra/litera rysunku wskazuje (data-at) ten sam znak w polu (kursor, FormulaFlow w dalszych wierszach)
    const leavesOk = (s, t) => [...t.matchAll(/at=(\d+)-(\d+)\}\{([0-9a-z])\}/g)].every((m) => s.slice(+m[1], +m[2]) === m[3]);
    for (const sys of ['x+y=3; x-y=1', '25-x=5; □', '2x+y=7; x-y=□', 'x+y+z=6; x-y=0; 2x+z=5']) {
        for (let c = 1; c <= sys.length; c++) {
            const v = FK.smartBackspace(sys, c, c).value;
            if (!/;/.test(v) || sys[c - 1] === '=') continue; // [EN] skasowane „=” to inny zapis (x+y3), nie dziura
            const t = exprToLatex(v, -1, { at: true }) || (tailToLatex(v, -1) || {}).latex;
            ok('⌫ w układzie ' + JSON.stringify(sys) + ' → ' + JSON.stringify(v) + ' rysunkiem', !!t && t.indexOf('calc-brace') >= 0, t);
            if (t) ok('pozycje w polu ' + JSON.stringify(v), leavesOk(v, t), t);
        }
    }
    // [EN] dziura w środku (nie tylko w wierszach): duch w miejscu skasowanego wyrazu, znak liczby i <= bez ducha
    for (const s0 of ['x^2+=0', '2+*3', 'sin()', '(1/2)/()', 'C(5; )', 'x+=3; x-y=1']) {
        const t = tex(s0);
        ok('dziura ' + s0 + ': duch i pozycje z pola', ghost(s0) && leavesOk(s0, t), t);
    }
    for (const s0 of ['x=-3', '2*-3', 'x<=3']) ok('bez dziury ' + s0, !tailToLatex(s0, -1) || !ghost(s0), tex(s0));
    const rw = tailToLatex('25-x=;', -1);
    ok('25−x=; → duch po „=” i duch pustego wiersza', !!rw && (rw.latex.match(/calc-slot--ghost/g) || []).length === 2 && rw.latex.indexOf('calc-brace') >= 0, rw && rw.latex);
    ok('lim x→: dwa duchy (punkt i wyrażenie)', (tex('lim x→').match(/calc-slot--ghost/g) || []).length === 2, tex('lim x→'));
}
// pole kalkulatora (at): cała matma rysunkiem — liczby, działania, nawiasy; litery (jednostki, słowa) tylko z kształtem (2026-12-09)
for (const q of ['4', '2+2', '(4646)', '12+3×4', '-5', '2,5', '7!']) ok('pole rysuje: ' + q, !!exprToLatex(q, -1, { at: true }), exprToLatex(q, -1, { at: true }));
for (const q of ['2 kg', '5 m', '12 h', 'kawa 12', 'x', 'ka', '2x+1', '100 zł + 23% vat', '']) ok('pole bez rysunku: ' + JSON.stringify(q), exprToLatex(q, -1, { at: true }) === null, exprToLatex(q, -1, { at: true }));
// gdzie indziej (skaner): bez rysunku prosta arytmetyka, pieniądze, tekst, puste
for (const q of ['2+2', '3*4-1', '100 zł + 23% vat', 'ile dni do 1.09', '', '   '])
    ok('bez rysunku: ' + JSON.stringify(q), exprToLatex(q) === null, exprToLatex(q));

// ── audyt #67: słowa poleceń z szablonów Wzory rysowane tekstem, nigdy jako iloczyn liter (s·t·y·c·z·n·a) ──
{
    const K = require(path.join(root, 'js', 'formula-keys.js'));
    const fill = ['x^2+1', '3', '5', '7', '2', '4'];
    const salad = (t) => /(?:^|[^\\a-z{])[a-ząćęłńóśźż]{3,}/i.test(String(t).replace(/\\htmlClass\{calc-skel\}\{d\}/g, 'd').replace(/\\frac\{d(?:\^\{[^}]*\})?\}\{d/g, '\\frac{}{').replace(/\\(?:text|htmlData|htmlClass|operatorname|begin|end)\{[^}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '').replace(/[{}\s]/g, ''));
    for (const t of K.TABS) for (const k of K.PAGES[t.id]) for (const v of [k].concat(k.alts || [])) {
        if (!v.tpl) continue;
        let i = 0;
        const src = v.tpl.replace(/□/g, () => fill[i++] || '1');
        for (const opts of [undefined, { at: true }]) {
            const tex = exprToLatex(src, -1, opts);
            ok('szablon bez sałatki liter: ' + src + (opts ? ' (pole)' : ''), !tex || !salad(tex), tex);
        }
    }
    const T = (q) => exprToLatex(q, -1, { at: true }) || '';
    ok('#67 styczna: słowa tekstem, x=1', /\\text\{styczna do \}y=/.test(T('styczna x^2 w x=1')) && /x=.*1/.test(T('styczna x^2 w x=1')), T('styczna x^2 w x=1'));
    ok('#67 pochodna w x=3: punkt na rysunku', /\\right\|_\{x=/.test(T('pochodna x^2 w x=3')) && /3/.test(T('pochodna x^2 w x=3').split('right|')[1] || ''), T('pochodna x^2 w x=3'));
    ok('#67 pochodna druga: dwie kreski', /\\prime\\prime/.test(T('pochodna druga x^3')), T('pochodna druga x^3'));
    ok('#67 dzielniki bez ln w środku słowa', !/\\ln/.test(T('dzielniki 36')), T('dzielniki 36'));
    ok('#67 całka dalej jako ∫', /\\int/.test(T('całka x^2 od 0 do 1')), T('całka x^2 od 0 do 1'));
    ok('#67 zdanie spoza poleceń dalej bez rysunku', exprToLatex('kawa 12', -1, { at: true }) === null);
}

// ── zestaw: zapis → rysunek → odczyt = to samo zadanie ──
const split = s => { const m = /^lim\s*([a-z])\s*→\s*(\S+?)\s+(.*)$/.exec(s); return m && { v: m[1], at: m[2], body: m[3] }; };
const val = (body, v, x) => { try { return C.evalExpr(C.fromAst(S._core.parse(body)), { [v]: x }); } catch { return NaN; } };
const pts = at => at === '∞' ? [1.3, 2.3, 3.7, 5.1, 7.9, 12.4] : at === '-∞' ? [-1.3, -2.3, -3.7, -5.1, -7.9, -12.4]
    : [0.13, 0.37, -0.21, 0.29, -0.43, 0.61].map(d => +at + d);
const bad = [];
for (const z of ZESTAW) {
    const t = exprToLatex(z.input), back = t && latexToExpr(t);
    const g = split(z.input), o = back && back.expr && split(back.expr);
    let same = !!(o && o.v === g.v && o.at === g.at), cmp = 0;
    if (same) for (const x of pts(g.at)) {
        const a = val(g.body, g.v, x), b = val(o.body, o.v, x);
        if (Number.isNaN(a) && Number.isNaN(b)) continue;
        cmp++;
        if (!(a === b || Math.abs(a - b) <= 1e-9 * (1 + Math.abs(a)))) { same = false; break; }
    }
    if (!same || cmp < 3) bad.push(z.id + ': ' + t + ' → ' + (back && (back.expr || back.error)));
}
ok('zestaw: 58/58 rysunków wraca do tego samego zadania', bad.length === 0, bad);

// ── kroki jak na kartce (spec 5.12): żaden krok z zestawu i ze ściągi nie pokazuje zapisu z klawiatury ──
{
    const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
    require(path.join(root, 'js', 'math-limits.js'));
    const html = require('fs').readFileSync(path.join(root, 'index.html'), 'utf8');
    const decode = t => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const defs = require('fs').readFileSync(path.join(root, 'command-definitions.js'), 'utf8');
    const sciaga = [...html.matchAll(/data-command="([^"]*)"/g)].map(m => decode(m[1]))
        .concat([...defs.matchAll(/command: '((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\'/g, "'")));
    const leaks = [];
    let steps = 0;
    // znane granice i de l'Hospital — po jednym przykładzie na każdy wzór słownika
    const extra = ['lim x→0 sin(3x)/x', 'lim x→0 tan(2x)/x', 'lim x→0 arcsin(2x)/x', 'lim x→0 arctg(3x)/x', 'lim x→0 ln(1+2x)/x',
        'lim x→0 (e^x-1)/x', 'lim x→0 (x - sin(x))/x^3', 'rozwiąż x^2 - 4x + 4 = 0', 'rozłóż x^2 - 9', 'rozwiąż x^2 - 2x - 1 = 0',
        'rozwiąż x^2 = 9', 'kroki 3/4 - 1/6', 'pochodna x/(x+1)', 'pochodna sin(x^2)', 'całka 1/(x^2+4)', 'całka sin(x)^2',
        'całka cos(x)^2', 'całka tan(x)^2', 'całka x^2 od 0 do 1', 'rozwiąż 5 - 2x ≥ 11', 'rozwiąż x^2 + 2 > 2x', 'rozwiąż x^2 + 1 < 0', 'rozwiąż x^2 - 4x + 4 > 0', 'rozwiąż x^2 - 2x - 1 < 0', 'rozwiąż 2x + 3y = 12; 3x - 2y = 5', 'rozwiąż x = 2y, x + y = 9', 'rozwiąż x + y = 1, x + y = 2', 'rozwiąż x + y = 1, 2x + 2y = 2', 'rozwiąż 2x + y = 1, x - y = 1', 'rozwiąż 1/x = 2', 'rozwiąż (x+3)/(x-1) = (x-1)/(x+1)', 'rozwiąż x^2/(x-1) = 1/(x-1)', 'rozwiąż 2^x = 1/8', 'rozwiąż 9^x = 27', 'rozwiąż 2^x = 5', 'rozwiąż log(x) = 2', 'rozwiąż log_2(x+3) = log_2(2x)', 'rozwiąż |x-2| = 3', 'rozwiąż |x-2| >= 3', 'rozwiąż |x| > 0', 'rozwiąż √(x+3) = x - 3', 'rozwiąż √x = -2', 'rozwiąż sin(x) = 1/2', 'rozwiąż cos(x) = -1/2', 'rozwiąż tg(x) = sqrt(3)', 'rozwiąż sin(x) = 2', 'rozwiąż sin(2x) = 1/2', 'nwd(12, 18)', 'nww(8, 15)', 'wierzchołek x^2 - 4x + 3', 'wierzchołek 2x^2 + 3x - 2', 'wierzchołek y = -x^2 + 2x', 'kroki 20% z 150', 'kroki 150 + 20%', 'kroki ile procent 30 z 120', 'kroki 12,5% z 80', 'rozłóż x^2 - 6x + 9', 'rozłóż 4x^2 - 9', 'rozłóż x^3 - 8', 'rozłóż x^3 + 8', 'rozłóż 2x^2 - 3x + 1', 'rozłóż x^3 - 2x^2 + x - 2', 'rozłóż x^4 - 13x^2 + 36', 'rozłóż x^3 - 6x^2 + 11x - 6', 'rozłóż x^4 + 5x^2 + 4', 'rozłóż 84'];
    // [EN] D2: też każde zapytanie sprawdzane przez SymPy — nowa komenda trafia tam i jest pilnowana bez dopisywania tutaj
    const checked = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));
    for (const q of [...new Set(ZESTAW.map(z => z.input).concat(sciaga, extra, checked))]) {
        let r; try { r = S.run(q); } catch { continue; }
        if (!r || !r.explain || !r.explain.steps) continue;
        for (const st of (r.explain.methods || [r.explain]).flatMap(m => m.steps)) { // każdy sposób
            steps++;
            const fid = st.formula && st.formula.id;
            const tex = stepToLatex(st.math, fid).join(' ');
            // słowa zostają tekstem (L, „pasuje”), ale bez zapisu z klawiatury: ułamka z „/”, potęgi z „^”, „√(”
            const words = (tex.match(/\\text\{[^}]*\}/g) || []).filter(w => /[/^²³]|\\\^|√\(|∛\(|sqrt/.test(w));
            if ((words.length || /sqrt\(|\^\(|√\(|∛\(/.test(tex))) leaks.push(q + ' | ' + st.math + ' → ' + tex);
            if (/[⟦⟧]/.test(st.math) && !(fid && FORMULAS[fid] && tex.includes('\\htmlData{formula=' + fid + '}'))) leaks.push('wzór bez słownika: ' + st.math);
        }
    }
    console.log('  kroki sprawdzone:', steps, '(ściąga: ' + sciaga.length + ' przykładów)');
    ok('kroki: ' + steps + ' kroków (zestaw + ściąga) narysowanych bez zapisu z klawiatury', steps > 300 && leaks.length === 0, leaks.slice(0, 8));
    // każdy wzór ze słownika ma treść dymku; hasło może istnieć tylko w podręczniku (krok bez wpisu łapie „wzór bez słownika”)
    for (const [id, f] of Object.entries(FORMULAS)) {
        ok('wzór ' + id + ': ma treść dymku', !!(f.name && f.tex && f.why && f.level));
        ok('wzór ' + id + ': dymek bez zapisu z klawiatury', ![f.why].concat(f.more).some(t => /\^\(|sqrt\(|√\(/.test(t.replace(/\$[^$]*\$/g, ''))));
    }
    { // zawijanie: nazwa (aₙ, r, x₁) nie odrywa się od „= wartość”, a „→ ∞” od tego, co dąży (2026-12-05)
        const p = stepToLatex('1 + 3n/(n + 1),  aₙ = (n + 1)/(3n) → ∞\nr = 4n/((n + 1)/(3n)) = 12n²/(n + 1)');
        ok('kroki: „aₙ = … → ∞” jednym kawałkiem', p.some(x => /^a_\{n\}=\\frac\{n\+1\}\{3n\}\\to \\infty/.test(x)), p);
        ok('kroki: „r = …” jednym kawałkiem', p.some(x => /^r=\\frac/.test(x)) && !p.includes('r'), p);
    }
    { // klasy dawnych wycieków (etap rysunku 2026-12-12): każdy zapis rysowany, nie tekstem
        const T = (/** @type {string} */ m, /** @type {string} */ f = '') => stepToLatex(m, f).join(' ');
        const cases = [
            ['x = π/3 + kπ lub', /^x=\\frac\{\\pi\}\{3\}\+k\\pi \\quad\\text\{lub\}$/],                      // słowo na końcu linii
            ['2 = 7/4, więc dzielę przez 7/4', /\\text\{dzielę przez\}\\ \\frac\{7\}\{4\}$/],             // słowa przed wzorem
            ['mianownik x² + 1 jest dodatni dla każdego x', /^\\text\{mianownik\}\\ x\^\{2\}\+1\\ \\text\{jest dodatni dla każdego\}\\ x$/], // wzór w zdaniu
            ['lim(x→0) sin(x)/x · lim(x→0) x', /^\\lim_\{x\\to 0\}.*\\cdot \\lim_\{x\\to 0\}x$/],              // iloczyn granic
            ['D = ℝ \\ {kπ: k ∈ ℤ}', /^D=\\mathbb\{R\}\\setminus\\\{k\\pi\s?:\\ k\\in \\mathbb\{Z\}\\\}$/],      // zbiór z parametrem
            ['bₖ₋₁ + bₖ₊₂', /^b_\{k-1\}\+b_\{k\+2\}$/],                                                        // indeksy z działaniem
            ['C(7; 3) · 2 = 70', /^\\binom\{7\}\{3\}\\cdot 2/],                                                // symbol Newtona w iloczynie
            ['(2 + √3)ⁿ', /^\\left\(2\+\\sqrt\{3\}\\right\)\^\{n\}$/],                                           // potęga ⁿ na nawiasie
            ['⟦x² = 4 (dla x ≠ 0)⟧', /^\\htmlData\{formula=f\}\{x\^\{2\}=4\\ \\left\(\\text\{dla\}\\ x\\ne 0\\right\)\}$/, 'f'], // „=” w środku wzoru
            ['n ∈ ℕ: aₙ > 0 — ciąg dodatni', /\\mathbb\{N\}.*\\text\{—\}\\ \\text\{ciąg dodatni\}$/],
        ];
        for (const [m, re, f] of cases) { const t = T(m, f); ok('kroki: „' + m + '” rysowane', re.test(t), t); }
        ok('kroki: same słowa zostają tekstem', T('brak rozwiązań') === '\\text{brak rozwiązań}', T('brak rozwiązań'));
    }
    ok('kroki: 1 + (−b) z nawiasem', stepToLatex('1 + (−3/(n + 3))')[0] === '1+\\left(-\\frac{3}{n+3}\\right)', stepToLatex('1 + (−3/(n + 3))'));
    ok('kroki: f′(t), ∫ … dx, 0⁺, +∞', stepToLatex('f′(t) = 2at').join('') === 'f^{\\prime}\\left(t\\right)=2a t'
        && stepToLatex('∫ x² dx = x³/3').join('') === '\\int x^{2}\\,dx=\\frac{x^{3}}{3}'
        && stepToLatex('lim(x→0⁺) 1/x = +∞').join('') === '\\lim_{x\\to 0^{+}}\\frac{1}{x}=+\\infty ', stepToLatex('f′(t) = 2at'));
    ok('kroki: wyznacznik 2×2', stepToLatex('W = |2 3; 1 −1/2| = 5')[0] === 'W=\\begin{vmatrix}2&3\\\\1&-\\frac{1}{2}\\end{vmatrix}', stepToLatex('W = |2 3; 1 −1/2| = 5'));
    ok('kroki: pary w dwóch kolorach', stepToLatex('(⦃(n + 1)(n + 2)⦄ − ⦅n²⦆)/n').join('') === '\\frac{\\htmlData{pair=a}{\\left(n+1\\right)\\left(n+2\\right)}-\\htmlData{pair=b}{n^{2}}}{n}', stepToLatex('(⦃(n + 1)(n + 2)⦄ − ⦅n²⦆)/n'));
    ok('kroki: trzeci kolor (trzy pierwiastki)', stepToLatex('⦃√(n + 1)⦄ − ⦅√n⦆ + ⦇√(n − 1)⦈').join('|') === '\\htmlData{pair=a}{\\sqrt{n+1}}|{}-\\:\\htmlData{pair=b}{\\sqrt{n}}+\\htmlData{pair=c}{\\sqrt{n-1}}', stepToLatex('⦃√(n + 1)⦄ − ⦅√n⦆ + ⦇√(n − 1)⦈'));
    ok('kroki: para z nawiasem i z minusem na początku', stepToLatex('⦃n + 1⦄ − ⦅(n + 2)⦆').join('|') === '\\htmlData{pair=a}{n+1}|{}-\\:\\htmlData{pair=b}{\\left(n+2\\right)}'
        && stepToLatex('⦃n + 1⦄ ⦅− n − 2⦆').join('|') === '\\htmlData{pair=a}{n+1}|{}-\\htmlData{pair=b}{n-2}', [stepToLatex('⦃n + 1⦄ − ⦅(n + 2)⦆'), stepToLatex('⦃n + 1⦄ ⦅− n − 2⦆')]);
    // 15 grup [∞] w jednym kawałku to więcej niż liter zastępczych — kawałek zostaje tekstem, bez wyjątku
    let thrown = null, many = null;
    try { many = stepToLatex(Array(16).fill('∞').join(' · ')); } catch (e) { thrown = e.message; }
    ok('kroki: za dużo grup → tekst, nie wyjątek', !thrown && many && many.length === 1, thrown || many);
    ok('kroki: druga linia kroku zaczyna się znacznikiem', JSON.stringify(stepToLatex('x₁ = 2\nx₂ = 3')) === JSON.stringify(['x_{1}=2', '\n', 'x_{2}=3']), stepToLatex('x₁ = 2\nx₂ = 3'));
    ok('kroki: (sin(x))′ z nawiasem, nie sin′ x', stepToLatex('(sin(x))′ = cos(x)')[0] === '\\left(\\sin x\\right)^{\\prime}', stepToLatex('(sin(x))′ = cos(x)'));
    ok('kroki: całka z granicami', stepToLatex('∫(0→1) x² dx').join('') === '\\int_{0}^{1} x^{2}\\,dx', stepToLatex('∫(0→1) x² dx'));
    ok('kroki: W(1) to zapis funkcji, nie iloczyn', stepToLatex('W(1) = 0').join('') === 'W\\left(1\\right)=0', stepToLatex('W(1) = 0'));
    // [EN] licznik minus mianownik: nawias pierwszej sumy zostaje (słaby uczeń widzi, co od czego odejmujemy)
    ok('kroki: (n + 4) − n z nawiasem', stepToLatex('(n + 4) − n = 4')[0] === '\\left(n+4\\right)-n', stepToLatex('(n + 4) − n = 4'));
    ok('kroki: (5n + 7) − (5n − 8) z nawiasami', stepToLatex('(5n + 7) − (5n − 8) = 15')[0] === '\\left(5n+7\\right)-\\left(5n-8\\right)', stepToLatex('(5n + 7) − (5n − 8) = 15'));
    // grupowanie: nawiasy par zostają (inaczej x³ − 2x² + x − 2 = x³ − 2x² + x − 2)
    const grp = stepToLatex('x³ − 2x² + x − 2 = (x³ − 2x²) + (x − 2) = ⟦x²(x − 2) + (x − 2)⟧', 'grupowanie-wyrazow');
    ok('kroki: grupowanie z nawiasami par', grp[1] === '=\\left(x^{3}-2x^{2}\\right)+\\left(x-2\\right)' && grp[2].endsWith('{x^{2}\\left(x-2\\right)+\\left(x-2\\right)}'), grp);
    ok('kroki: wspólny nawias z nawiasem', stepToLatex('x²(x − 2) + (x − 2) = ⟦(x − 2)(x² + 1)⟧')[0] === 'x^{2}\\left(x-2\\right)+\\left(x-2\\right)', stepToLatex('x²(x − 2) + (x − 2) = ⟦(x − 2)(x² + 1)⟧'));
    ok('kroki: grupowanie z minusem', stepToLatex('(x³ − 3x²) − (x − 3)')[0] === '\\left(x^{3}-3x^{2}\\right)-\\left(x-3\\right)', stepToLatex('(x³ − 3x²) − (x − 3)'));
    // uprość: zastrzeżenie (dla x ≠ …) narysowane, nie tekstem
    const dla = stepToLatex('(x − 2)(x + 2)/(x + 2) = ⟦x − 2 (dla x ≠ −2)⟧', 'f');
    ok('kroki: (dla x ≠ −2) narysowane', dla[1] === '=\\htmlData{formula=f}{x-2\\ \\left(\\text{dla}\\ x\\ne -2\\right)}', dla);
    ok('kroki: dwa zastrzeżenia', stepToLatex('1/(x − 1) (dla x ≠ 0, x ≠ 1)')[0] === '\\frac{1}{x-1}\\ \\left(\\text{dla}\\ x\\ne 0,\\ x\\ne 1\\right)', stepToLatex('1/(x − 1) (dla x ≠ 0, x ≠ 1)'));
    ok('kroki: przecinek zostaje przy wzorze', stepToLatex('1 − 1/n = 1 + 1/(−n),  aₙ = −n').join('|') === '1-\\frac{1}{n}|=1+\\frac{1}{-n},|a_{n}=-n');
    ok('kroki: a₄ i a₅ z SUBS', stepToLatex('a₄ = 3, a₅ = 5').join('|') === 'a_{4}=3,|a_{5}=5', stepToLatex('a₄ = 3, a₅ = 5'));
}

// ── szablony klawiatury matematycznej (pola □ i pierwiastek n-tego stopnia) ──
{
    const f0 = exprToLatex('(□)/(□)', 0);
    ok('szablon (□)/(□) z aktywnym licznikiem', f0 === '\\frac{\\htmlClass{calc-slot calc-slot--active}{\\square}}{\\htmlClass{calc-slot}{\\square}}', f0);
    const f1 = exprToLatex('(□)/(□)', 1);
    ok('szablon (□)/(□) z aktywnym mianownikiem', f1 === '\\frac{\\htmlClass{calc-slot}{\\square}}{\\htmlClass{calc-slot calc-slot--active}{\\square}}', f1);
    const nr = exprToLatex('(x)/(∛(□))', 0);
    ok('zagnieżdżony (x)/(∛(□))', nr === '\\frac{x}{\\sqrt[3]{\\htmlClass{calc-slot calc-slot--active}{\\square}}}', nr);
    const nth1 = exprToLatex('(8)^(1/(3))');
    ok('pierwiastek n-tego stopnia (8)^(1/(3)) → \\sqrt[3]{8}', nth1 === '\\sqrt[3]{8}', nth1);
    const nth2 = exprToLatex('(□)^(1/(□))', 0);
    ok('szablon (□)^(1/(□)) → \\sqrt[□]{□}', nth2 === '\\sqrt[\\htmlClass{calc-slot}{\\square}]{\\htmlClass{calc-slot calc-slot--active}{\\square}}', nth2);
    const limS = exprToLatex('lim x→□ (□)/(□)', 0);
    ok('granica z □: lim x→□ (□)/(□)', !!limS && limS.includes('\\lim_{x\\to \\htmlClass{calc-slot calc-slot--active}{\\square}}') && limS.includes('\\frac{\\htmlClass{calc-slot}{\\square}}{\\htmlClass{calc-slot}{\\square}}'), limS);
    const sqS = exprToLatex('sqrt(□)', 0);
    ok('pierwiastek z □: sqrt(□)', sqS === '\\sqrt{\\htmlClass{calc-slot calc-slot--active}{\\square}}', sqS);
    const logS = exprToLatex('log_□(□)', 0);
    ok('logarytm z podstawą □: log_□(□)', !!logS && logS.includes('\\log_{\\htmlClass{calc-slot calc-slot--active}{\\square}}'), logS);
    const intS = exprToLatex('całka □ od □ do □', 1);
    ok('całka oznaczona z □', !!intS && intS.includes('\\int_{\\htmlClass{calc-slot calc-slot--active}{\\square}}^{\\htmlClass{calc-slot}{\\square}}'), intS);
    ok('niedomknięte sqrt( bez wyjątku', exprToLatex('sqrt(') === null);
    ok('skasowany nawias ) w granicy nie rysuje fałszywego )', exprToLatex('lim n→∞ (sqrt(4n^4+5n^3)-2sqrt(4n^4+3n^3)+sqrt(4n^4+n^3)') === null);
    ok('round(□) nie rysuje rozbitego r o u n d · □', exprToLatex('round(□)', 0) === null, exprToLatex('round(□)', 0));
    // [EN] od D2 sinh jest w rejestrze i rysuje się jako \sinh — byle nie jako sin(h·□)
    ok('sinh(□) nie rysuje rozbitego sin(h·□)', /^\\sinh /.test(exprToLatex('sinh(□)', 0) || ''), exprToLatex('sinh(□)', 0));
    ok('abs(□) rysuje |□|', exprToLatex('abs(□)', 0) === '\\left|\\htmlClass{calc-slot calc-slot--active}{\\square}\\right|', exprToLatex('abs(□)', 0));
    ok('abs(x-2)/x rysuje \\frac{|x-2|}{x}', exprToLatex('abs(x-2)/x') === '\\frac{\\left|x-2\\right|}{x}', exprToLatex('abs(x-2)/x'));
    ok('|x-2|=5 rysuje |x-2|=5', exprToLatex('|x-2|=5') === '\\left|x-2\\right|\\mathrel{\\htmlClass{calc-eqrel}{=}}5', exprToLatex('|x-2|=5'));
    ok('x^2-4<=0 rysuje x^{2}-4\\le 0', exprToLatex('x^2-4<=0') === 'x^{2}-4\\le 0', exprToLatex('x^2-4<=0'));
    ok('x^2-4≥0 rysuje x^{2}-4\\ge 0', exprToLatex('x^2-4≥0') === 'x^{2}-4\\ge 0', exprToLatex('x^2-4≥0'));
    ok('a_n rysuje a_{n}', exprToLatex('a_n') === 'a_{n}', exprToLatex('a_n'));
    ok('a_n^2 rysuje a_{n}^{2}', exprToLatex('a_n^2') === 'a_{n}^{2}', exprToLatex('a_n^2'));
    ok('a_(n+1) rysuje a_{n+1}', exprToLatex('a_(n+1)') === 'a_{n+1}', exprToLatex('a_(n+1)'));
    ok('a_□ rysuje a_{□}', exprToLatex('a_□', 0) === 'a_{\\htmlClass{calc-slot calc-slot--active}{\\square}}', exprToLatex('a_□', 0));
    ok('□_□ rysuje □_{□}', exprToLatex('□_□', 0) === '\\htmlClass{calc-slot calc-slot--active}{\\square}_{\\htmlClass{calc-slot}{\\square}}', exprToLatex('□_□', 0));
    // [EN] „=” w równaniu zawsze z klasą calc-eqrel (kolor wariantu spod przytrzymania „=”), także w klamrze i przy słowach
    for (const q of ['x^2=4', '|x-2|=5', 'sqrt(x)=3', 'rozwiąż x^2=4', 'x+y=3; x-y=1']) {
        const t = exprToLatex(q, undefined, true) || '';
        ok('„=” w kolorze: ' + JSON.stringify(q), t.includes('calc-eqrel') && !/[^{]=(?![^{]*\})/.test(t.replace(/\\htmlClass\{calc-eqrel\}\{=\}/g, '').replace(/[_^]\{[^}]*\}/g, '')), t);
    }
    ok('a_n=2n+1 rysuje a_{n}=2n+1', exprToLatex('a_n=2n+1') === 'a_{n}\\mathrel{\\htmlClass{calc-eqrel}{=}}2n+1', exprToLatex('a_n=2n+1'));
    ok('układ □=□; □=□ rysuje \\begin{cases}', !!exprToLatex('□=□; □=□', 0) && exprToLatex('□=□; □=□', 0).startsWith('\\htmlClass{calc-brace}{\\begin{cases}'), exprToLatex('□=□; □=□', 0));
    ok('C(5; 2) rysuje \\binom{5}{2}', exprToLatex('C(5; 2)') === '\\binom{5}{2}', exprToLatex('C(5; 2)'));
    ok('C(□; □) rysuje \\binom{□}{□}', exprToLatex('C(□; □)', 0) === '\\binom{\\htmlClass{calc-slot calc-slot--active}{\\square}}{\\htmlClass{calc-slot}{\\square}}', exprToLatex('C(□; □)', 0));
    ok('V(5; 2) rysuje V_{5}^{2}', exprToLatex('V(5; 2)') === 'V_{5}^{2}', exprToLatex('V(5; 2)'));
    ok('P(5) rysuje P_{5}', exprToLatex('P(5)') === 'P_{5}', exprToLatex('P(5)'));
    ok('Σ(k=1..5) k^2 rysuje \\sum_{k=1}^{5} k^{2}', exprToLatex('Σ(k=1..5) k^2') === '\\sum_{k=1}^{5} k^{2}', exprToLatex('Σ(k=1..5) k^2'));
    ok('#90 Σ k=1..10 k² (bez nawiasu) rysuje \\sum_{k=1}^{10} k^{2}', exprToLatex('Σ k=1..10 k²') === '\\sum_{k=1}^{10} k^{2}', exprToLatex('Σ k=1..10 k²'));
    ok('Σ(k=□..□) □ rysuje \\sum z polami', !!exprToLatex('Σ(k=□..□) □', 0) && exprToLatex('Σ(k=□..□) □', 0).includes('\\sum_{k=\\htmlClass{calc-slot calc-slot--active}{\\square}}'), exprToLatex('Σ(k=□..□) □', 0));
    ok('(□) rysuje nawiasy wokół □', exprToLatex('(□)', 0) === '\\left(\\htmlClass{calc-slot calc-slot--active}{\\square}\\right)', exprToLatex('(□)', 0));
}

// ── wydanie 2 ekranika: zakresy w tekście na liściach rysunku ({ at: true }) ──
{
    // zdejmuje owijki \htmlData{at=s-e}{…} (dopasowanie klamer) — rysunek bez nich musi być identyczny jak bez { at }
    const unwrap = (t) => { let out = t, i;
        while ((i = out.indexOf('\\htmlData{at=')) >= 0) {
            const open = out.indexOf('}{', i) + 1; let d = 0, j = open;
            for (; j < out.length; j++) { if (out[j] === '{') d++; else if (out[j] === '}' && --d === 0) break; }
            out = out.slice(0, i) + out.slice(open + 1, j) + out.slice(j + 1);
        }
        return out; };
    const ranges = (t) => [...t.matchAll(/\\htmlData\{at=(\d+)-(\d+)\}\{/g)].map(m => [+m[1], +m[2]]);
    // liście = owijki bez owijek w środku
    const leaves = (t) => { const out = []; let i;
        for (const m of t.matchAll(/\\htmlData\{at=(\d+)-(\d+)\}\{/g)) {
            let d = 0, j = m.index + m[0].length - 1;
            for (; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}' && --d === 0) break; }
            if (t.slice(m.index + m[0].length, j).indexOf('\\htmlData{at=') < 0) out.push([+m[1], +m[2]]);
        }
        return out; };
    const LEAF = /^(?:\d+(?:[.,]\d+)?|[a-zA-Z]|π|pi|□|[²³⁴⁵⁶⁷⁸⁹])$/;
    const inputs = ['(546)/(6452)', '(546)/(458(□))', '(□)/(□)', '(2+3', 'lim n→∞ (2n+1)/(6n+5)', 'lim n→∞ ((5n+7)/(5n-8))^n',
        'sin^2(x)+cos(x)^2', '2,5/x', 'sqrt(x^2+1)', '∛(□)', 'abs(x-2)/x', 'pochodna x^2*sin x', 'całka od 0 do 1 x^2 dx',
        '(8)^(1/(3))', 'lim x→0+ sin x/x', 'x²/2', '1/2n', 'lim x→□ (□)/(□)', 'log_2(8n+1)/n',
        'Σ(k=1..5) k^2', 'Σ(k=□..□) □', 'C(5; 2)', 'C(□; □)', 'V(5; 2)', 'P(5)'].concat(ZESTAW.map(z => z.input));
    let bad = 0;
    for (const q of inputs) {
        const plain = exprToLatex(q, 0), withAt = exprToLatex(q, 0, { at: true });
        if (unwrap(withAt || '') !== (plain || '')) { bad++; ok('at: rysunek bez owijek taki sam: ' + q, false, withAt); continue; }
        for (const [a, b] of leaves(withAt || '')) if (!LEAF.test(q.slice(a, b))) { bad++; ok('at: zakres wskazuje liść: ' + q + ' [' + a + ',' + b + ']', false, q.slice(a, b)); }
    }
    ok('at: wszystkie zapisy spójne', bad === 0);
    const fr = exprToLatex('(546)/(6452)', -1, { at: true });
    ok('at: (546)/(6452) — licznik i mianownik', fr.includes('\\htmlData{at=1-4}{546}') && fr.includes('\\htmlData{at=7-11}{6452}'), fr);
    const sl = exprToLatex('(□)/(□)', 0, { at: true });
    ok('at: □ przeliczone na pozycję w polu (1-2, 5-6)', /at=1-2\}\{\\htmlClass\{calc-slot calc-slot--active\}/.test(sl) && /at=5-6\}\{\\htmlClass\{calc-slot\}/.test(sl), sl);
    const lm = exprToLatex('lim n→∞ (2n+1)/(6n+5)', -1, { at: true });
    ok('at: granica — liście ciała (2, n, 1, 6, n, 5)', leaves(lm).length === 6, leaves(lm));
    const has = (q, r) => ranges(exprToLatex(q, -1, { at: true }) || '').some(([a, b]) => a + '-' + b === r);
    ok('at: cały ułamek (526)/(654) ma zakres 0-11', has('(526)/(654)', '0-11'));
    ok('at: licznik z nawiasami 0-5, mianownik 6-11, cyfry 1-4 i 7-10', ['0-5', '6-11', '1-4', '7-10'].every(r => has('(526)/(654)', r)));
    ok('at: pierwiastek sqrt(x+1) cały 0-9', has('sqrt(x+1)', '0-9'));
    ok('at: potęga x^(n+1) cała 0-7', has('x^(n+1)', '0-7'));
    ok('at: potęga bez nawiasu n^3 ma znacznik exit=1 (oba przystanki: w wykładniku i za potęgą)', /at=0-3,exit=1/.test(exprToLatex('n^3', -1, { at: true }) || '') && has('n^3', '2-3'));
    ok('at: ułamek bez nawiasu 1/2 ma znacznik exit=1', /at=0-3,exit=1/.test(exprToLatex('1/2', -1, { at: true }) || '') && has('1/2', '2-3'));
    ok('at: indeks dolny bez nawiasu a_n ma znacznik exit=1', /at=0-3,exit=1/.test(exprToLatex('a_n', -1, { at: true }) || '') && has('a_n', '2-3'));
    ok('at: pierwiastki cbrt(x+1) i (x+1)^(1/(3)) mają zewnętrzny at bez pułapek nawiasów',
        has('cbrt(x+1)', '0-9') && !has('cbrt(x+1)', '4-9') &&
        has('(x+1)^(1/(3))', '0-13') && !has('(x+1)^(1/(3))', '0-5') && !has('(x+1)^(1/(3))', '9-12'));
    ok('at: funkcja sin(x)/x — sin(x) 0-6', has('sin(x)/x', '0-6'));
    { const q = 'lim n→∞ (2n+1)/(6n+5)'; ok('at: ułamek w granicy od „(” do końca', has(q, q.indexOf('(') + '-' + q.length)); }
    { const q = 'lim n→∞ (2n+1)/(6n+5)', t = exprToLatex(q, -1, { at: true }) || '';
      ok('at: nagłówek granicy jednym klockiem 0-8 (unit)', t.startsWith('\\htmlData{at=0-8,unit=1}{\\lim_{'), t); }
    ok('at: granica z □ w celu — bez klocka (□ zostaje osobno)', !/unit=1/.test(exprToLatex('lim x→□ (□)/(□)', 0, { at: true }) || ''));
    ok('at: bez { at } bez owijek', !/htmlData\{at=/.test(exprToLatex('(546)/(6452)') || ''));
    ok('at: Σ(k=1..5) k^2 nagłówek obejmuje poz. 0 (0-10), ciało ma własny zakres', has('Σ(k=1..5) k^2', '0-10') && has('Σ(k=1..5) k^2', '4-5') && has('Σ(k=1..5) k^2', '7-8'));
    ok('at: Σ(k=□..□) □ nagłówek obejmuje poz. 0 (0-10)', has('Σ(k=□..□) □', '0-10'));
    ok('at: C(5; 2), V(5; 2), P(5) obejmują poz. 0..koniec', has('C(5; 2)', '0-7') && has('V(5; 2)', '0-7') && has('P(5)', '0-4'));
    // [EN] 2026-12-09 (nagranie 21:55): jawne nawiasy wpisane przez użytkownika (klawisz (□) lub ()) nie mogą znikać
    const slotA = '\\htmlClass{calc-slot calc-slot--active}{\\square}';
    const slotG = '\\htmlClass{calc-slot}{\\square}';
    const EXPLICIT_PARENS = [
        ['2*(□)', '2\\cdot \\left(' + slotA + '\\right)'],
        ['2*(5)', '2\\cdot \\left(5\\right)'],
        ['2+(□)', '2+\\left(' + slotA + '\\right)'],
        ['2-(5)', '2-\\left(5\\right)'],
        ['2+(-5)', '2+\\left(-5\\right)'],
        ['2-(-5)', '2-\\left(-5\\right)'],
        ['-(□)', '-\\left(' + slotA + '\\right)'],
        ['(2+3)+4', '\\left(2+3\\right)+4'],
        ['2+(3+4)', '2+\\left(3+4\\right)'],
        ['(2)*3', '\\left(2\\right)\\cdot 3'],
        ['2(5)', '2\\left(5\\right)'],
        ['2(□)', '2\\left(' + slotA + '\\right)'],
        ['(□)^2', '\\left(' + slotA + '\\right)^{2}'],
        ['(5)^2', '\\left(5\\right)^{2}'],
        ['((□))', '\\left(\\left(' + slotA + '\\right)\\right)'],
        ['sqrt((□))', '\\sqrt{\\left(' + slotA + '\\right)}'],
        ['((□))/(□)', '\\frac{\\left(' + slotA + '\\right)}{' + slotG + '}'],
        ['2^((□))', '2^{\\left(' + slotA + '\\right)}'],
        ['abs((□))', '\\left|\\left(' + slotA + '\\right)\\right|'],
        ['sin((□))', '\\sin\\left(\\left(' + slotA + '\\right)\\right)'],
        ['a_((n+1))', 'a_{\\left(n+1\\right)}'],
        ['(|x|)', '\\left(\\left|x\\right|\\right)'],
        ['2*(1/2)', '2\\cdot \\left(\\frac{1}{2}\\right)'],
        ['2*((□)/(□))', '2\\cdot \\frac{' + slotA + '}{' + slotG + '}'],
        ['(5)!', '\\left(5\\right)!'],
        ['(2+3)!', '\\left(2+3\\right)!'],
        ['(sin(x))^2', '\\left(\\sin x\\right)^{2}'],
        ['pochodna (x+1)', '\\left(x+1\\right)^{\\prime}'],
    ];
    for (const [q, want] of EXPLICIT_PARENS) {
        const raw = exprToLatex(q, 0, { at: true });
        const got = raw ? unwrap(raw) : null;
        ok('jawny nawias ' + q, got === want, got);
    }
    ok('at: 2*(□) ma zakres nawiasu 2-5 i okienka 3-4', has('2*(□)', '2-5') && has('2*(□)', '3-4'));
    ok('at: ((5)) ma oba zagnieżdżone zakresy 0-5 i 1-4', has('((5))', '0-5') && has('((5))', '1-4'));
    ok('at: (|x|) ma własny zakres |x| 1-4 i zewnętrzny 0-5', has('(|x|)', '1-4') && has('(|x|)', '0-5'));
    {
        const { tailToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
        const t = tailToLatex('2*(', -1);
        ok('urwane 2*( rysuje otwarty nawias z duchem □ i domknięciem', !!t && t.latex.includes('\\left(') && t.ghostClose.join() === '2-5', t);
    }
    // Audyt #38: jednostki złożone (0,003 g/cm^3, 6 kg / 2 m^3) NIE idą w MathLive jako (0,003g/c)*m^3
    ok('#38: 0,003 g/cm^3 nie renderuje się jako błędny ułamek algebry', exprToLatex('0,003 g/cm^3', -1, { at: true }) === null, exprToLatex('0,003 g/cm^3', -1, { at: true }));
    ok('#38: 6 kg / 2 m^3 nie renderuje się jako algebra', exprToLatex('6 kg / 2 m^3', -1, { at: true }) === null, exprToLatex('6 kg / 2 m^3', -1, { at: true }));
    // Audyt #45: zagnieżdżenie całki oznaczonej w ułamku (całka □ od □ do □)/(□) daje piętrowy ułamek z \int
    {
        const nestedInt = exprToLatex('(całka □ od □ do □)/(□)', 0, { at: true });
        ok('#45: (całka □ od □ do □)/(□) renderuje się jako ułamek z \\int', !!(nestedInt && nestedInt.includes('\\frac{') && nestedInt.includes('\\int_{')), nestedInt);
    }
}

// [EN] v1.08.69 klasa „część wzoru bez pozycji w polu” (podstawa log_3 rysowana jako sam tekst: kursor stał za nią,
//      a cyfra dopisywała się do podstawy — log₃₃). Każda cyfra i litera z pola musi leżeć w jakimś zakresie at.
{
    const corpus = ZESTAW.map(z => z.input).concat(['log_3(x-1)', 'log_35(x)+1', 'log_10(100)', '2^(x-1)+3', 'x_12+1', '∛(x-1)', 'sin(2x)^2', 'arcsin(x/2)', '|x-3|', '1/23+4', 'e^(2x)', '5n^3+1', '7!']);
    for (const q of corpus) {
        const t = exprToLatex(q, -1, { at: true });
        if (!t) continue; // [EN] zapis bez rysunku (tekst w polu) — tu nie ma czego trafiać
        const cov = new Array(q.length).fill(false);
        for (const m of t.matchAll(/\\htmlData\{at=(\d+)-(\d+)[^}]*\}\{/g)) { // [EN] tylko liście: treść bez zagnieżdżonego at
            let d = 1, j = m.index + m[0].length;
            for (; j < t.length && d; j++) d += t[j] === '{' ? 1 : t[j] === '}' ? -1 : 0;
            if (t.slice(m.index + m[0].length, j).includes('at=')) continue;
            for (let i = +m[1]; i < +m[2]; i++) cov[i] = true;
        }
        const lost = [...q].map((c, i) => /[0-9a-zπ]/i.test(c) && !cov[i] ? i + ':' + c : null).filter(Boolean);
        // [EN] nazwy funkcji (sin, log, lim…) to klocki, nie miejsca na wpis — liczą się cyfry i pojedyncze litery
        const words = [...q.matchAll(/[a-zπ]{2,}/gi)].flatMap(m => [...m[0]].map((_, k) => m.index + k));
        const real = lost.filter(s => !words.includes(+s.split(':')[0]));
        ok('każda cyfra i litera ma pozycję: ' + q, real.length === 0, real);
    }
}

const { stepToLatex } = require(path.join(root, "js", "expr-to-latex.js"));
// [EN] Etap klamry (v1.08.83): jeden model wierszy „…; …” = klamra { — w polu (z pozycjami) i w krokach. Klasa: każdy wiersz
//      to jeden wiersz klamry, wiersz funkcji ma kolumnę „dla”, „;” w nawiasie (C(5;2), {1; 2}, |2 3; 1 −1|) nie dzieli.
{
    const ROWS = ['x+y=3; x-y=1', 'x+y=3; □', '□; □', 'x+y+z=6; 2x-y+z=3; x+2y-z=2', 'x^2 dla x<1; 2x-1 dla x≥1',
        'f(x)=x^2 dla 0<x≤2; 1 dla pozostałych x', 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1',
        'ciągłość f(x) = (x^2-1)/(x-1) dla x≠1; a dla x=1 w punkcie 1', 'x/2+y=1; □=□'];
    for (const q of ROWS) {
        const n = q.split(';').length, pieces = (q.match(/ dla /g) || []).length;
        for (const at of [false, true]) {
            const t = exprToLatex(q, -1, { at }) || '', body = (/\\begin\{cases\}([\s\S]*)\\end\{cases\}/.exec(t) || [])[1];
            ok('klamra ' + (at ? '(pole) ' : '') + q, body != null && body.split('\\\\').length === n && (body.match(/&\\text\{dla \}/g) || []).length === pieces, t);
        }
    }
    for (const q of ['C(5;2)', 'x=1']) ok('bez klamry: ' + q, !/cases/.test(exprToLatex(q) || ''), exprToLatex(q));
    const STEP_ROWS = [['x + y = 3; x − y = 1', 2, 0], ['f(x) = x² dla x < 1; 2x − 1 dla x ≥ 1', 2, 2], ['f(x) = x² dla 0 < x ≤ 2; 1 dla pozostałych x', 2, 2]];
    for (const [q, n, pc] of STEP_ROWS) {
        const t = stepToLatex(q, 'f').join(''), body = (/\\begin\{cases\}([\s\S]*)\\end\{cases\}/.exec(t) || [])[1];
        ok('klamra w kroku: ' + q, body != null && body.split('\\\\').length === n && (body.match(/&/g) || []).length === pc && !/\\text\{[^}]*[=<]/.test(t), t);
    }
    // [EN] klasa źródeł: każdy krok „Układ równań” i „Funkcja” z kilku wzorów jest klamrą (silniki piszą wiersze przez „; ”)
    const api = require(path.join(root, 'test', '_bootstrap.js')).api;
    for (const q of ['x+y=3; x-y=1', 'rozwiąż x + y = 5, x - y = 1', 'rozwiąż x + y + z = 6, 2x - y + z = 3, x + 2y - z = 2', 'ciągłość f(x) = x^2 dla x<1; 2x-1 dla x≥1 w punkcie 1']) {
        const r = api.evalCalcExpression(q), st = r && r.explain && r.explain.steps[0];
        ok('pierwszy krok z klamrą: ' + q, !!st && /cases/.test(stepToLatex(st.math, 'f').join('')), st && st.math);
    }
}

// [EN] 2026-12-12 keepSize: rozmiar znaku zależy tylko od tego, czy stoi w indeksie (^/_), nie od zagnieżdżenia ułamków —
//      poza indeksem pełny, w indeksie mały (0,7), nigdy maleńki (0,5; poza stopniem pierwiastka). Symulator stylów TeX
//      liczy poziom każdego znaku; klasa: każdy wzór z pola i każdy krok z zestawu granic i zapytań SymPy.
{
    const { keepSize, stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const levels = (tex) => { // [EN] ramka = grupa {…}; pend = argumenty ułamka/indeksu, które otworzą się zaraz w tej ramce
        const re = /\\(?:[a-zA-Z]+|.)|[\s\S]/g, st = [{ lv: 0, sd: 0, pend: null }], got = [];
        let root = 0, m;
        while ((m = re.exec(tex))) {
            const t = m[0], top = st[st.length - 1];
            if (/^\\(?:text|operatorname|htmlData|htmlClass|begin|end)$/.test(t) && tex[re.lastIndex] === '{') { re.lastIndex = tex.indexOf('}', re.lastIndex) + 1; continue; }
            if (t === '\\sqrt' && tex[re.lastIndex] === '[') { root++; re.lastIndex++; continue; }
            if (root && t === ']') { root--; continue; }
            if (root || /^\s$/.test(t)) continue;
            if (t === '\\frac' || t === '\\binom') { top.pend = { lv: Math.min(top.lv + 1, 2), sd: top.sd, n: 2 }; continue; }
            if (t === '\\dfrac' || t === '\\dbinom') { top.pend = { lv: 0, sd: top.sd, n: 2 }; continue; }
            if (t === '^' || t === '_') { top.pend = { lv: Math.min(top.lv + 1, 2), sd: top.sd + 1, n: 1 }; continue; }
            if (t === '\\scriptstyle') { top.lv = 1; continue; }
            const p = top.pend;
            if (t === '{') { st.push(p ? { lv: p.lv, sd: p.sd, pend: null } : { lv: top.lv, sd: top.sd, pend: null }); if (p && !--p.n) top.pend = null; continue; }
            if (t === '}') { st.pop(); continue; }
            if (/^[0-9a-zA-Z]$/.test(t)) got.push(p && p.sd > top.sd ? { lv: p.lv, sd: p.sd } : { lv: top.lv, sd: top.sd }); // x^2 bez klamry
            top.pend = null;
        }
        return got;
    };
    const bad = (tex) => levels(tex).some((x) => x.lv !== Math.min(x.sd, 1));
    ok('symulator widzi maleńki ułamek w ułamku', bad(exprToLatex('(54/56)/(64/64)')) && bad('e^{\\frac{1}{2}}') && bad('2^{3^{4}}'));
    const field = ['(54/56)/(64/64)', '(1/2)/(3/4)', 'e^(1/2)', '2^(3^4)', '1/(1+1/(1+1/(1+1/x)))', 'sqrt(1/2)', 'C(5;2)/C(6;3)',
        'x^2 dla x<1; 2x-1 dla x≥1', 'x/2+y=1; x-y/3=2', '∫(0,1/2) x^2 dx', 'lim x→0 (1/x)/(2/x)', 'e^(x^2/2)', '∛(1/8)'];
    const corpus = ZESTAW.map((z) => z.input).concat(require(path.join(root, 'scripts', 'steps-check', 'queries.js')));
    const wrong = [];
    for (const q of field.concat(corpus)) {
        const t = exprToLatex(q, -1, { at: true });
        if (t && bad(keepSize(t))) wrong.push(q + ' → ' + keepSize(t));
        if (!corpus.includes(q)) continue; // [EN] kroki tylko z zestawu (te same zapytania co bramka wyżej)
        const warn = console.warn; console.warn = () => {}; // [EN] _bootstrap ustawił window — solve-methods głośno zgłasza pominięte wtyczki
        let r; try { r = S.run(q); } catch { continue; } finally { console.warn = warn; }
        for (const s of (r && r.explain ? (r.explain.methods || [r.explain]).flatMap((x) => x.steps || []) : [])) {
            const k = keepSize(stepToLatex(s.math, s.formula && s.formula.id).join(' '));
            if (bad(k)) wrong.push('krok ' + q + ' → ' + k);
        }
    }
    ok('każdy znak pełny albo mały (keepSize)', wrong.length === 0, wrong.slice(0, 3));
    ok('tekst bez zmian', keepSize('\\text{a^b}x') === '\\text{a^b}x', keepSize('\\text{a^b}x'));
    ok('stopień pierwiastka jak w TeX', keepSize('\\sqrt[3]{x}') === '\\sqrt[3]{x}');
}

// [EN] układ nierówności: część wspólna rysowana jak suma — ∩ między przedziałami, bez spadku do tekstu
{
    const { stepToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const t = stepToLatex('(1, +∞) ∩ (−∞, 4) = (1, 4)', 'czesc').join(' ');
    ok('część wspólna zbiorów rysunkiem (∩ i przedziały)', /\\cap/.test(t) && /\\infty/.test(t) && !/∩/.test(t), t);
    const u = stepToLatex('⟨0, 2⟩ ∩ (−∞, 1) ∪ (1, +∞) = ⟨0, 1) ∪ (1, 2⟩', 'czesc').join(' ');
    ok('∩ i ∪ w jednym zapisie', /\\cap/.test(u) && /\\cup/.test(u), u);
}

// [EN] 2026-12-13: 2^((1)/(2)) jako potęga z ułamkiem (nie ²√2), liczba mieszana 1 2/3, zakresy wewnętrznych grup w mianowniku, 2xround
{
    const pf = exprToLatex('2^((1)/(2))', -1, { at: true }) || '';
    ok('2^((1)/(2)) rysuje potęgę z ułamkiem (nie \\sqrt[2]{2})', /\\frac\{/.test(pf) && !/\\sqrt/.test(pf), pf);
    const nth = exprToLatex('(x+1)^(1/(3))', -1, { at: true }) || '';
    ok('(x+1)^(1/(3)) nadal rysuje \\sqrt[3]', /\\sqrt\[/.test(nth), nth);
    const mix = exprToLatex('1 2/3', -1, { at: true }) || '';
    ok('liczba mieszana 1 2/3 ma rysunek', /\\frac\{/.test(mix) && /1/.test(mix), mix);
    const mixSlot = exprToLatex('□ □/□', 0, { at: true }) || '';
    ok('szablon □ □/□ ma rysunek z 3 okienkami', (mixSlot.match(/calc-slot/g) || []).length >= 3, mixSlot);
    const denSqrt = exprToLatex('(1)/(sqrt(4n^(3)+5))', -1, { at: true }) || '';
    ok('mianownik z √ ma zarówno at=5-19 (√) jak i scope=rad (10-18) i scope=denom (5-19)',
        denSqrt.includes('at=5-19}{\\sqrt{') && denSqrt.includes('at=10-18,scope=rad') && denSqrt.includes('at=5-19,scope=denom'), denSqrt);
    ok('2xround(2.6) nie tworzy sałatki liter', exprToLatex('2xround(2.6)', -1, { at: true }) === null);
    // [EN] 2026-12-13 (v1.09.01): 6((1)/(2)) rysuje 6·½ (nie jak liczba mieszana 6½), 2n×(1/(□)) bez zbędnych nawiasów
    ok('6((1)/(2)) rysuje 6\\cdot \\frac{1}{2}', exprToLatex('6((1)/(2))') === '6\\cdot \\frac{1}{2}', exprToLatex('6((1)/(2))'));
    ok('n((1)/(2)) rysuje n\\cdot \\frac{1}{2}', exprToLatex('n((1)/(2))') === 'n\\cdot \\frac{1}{2}', exprToLatex('n((1)/(2))'));
    ok('2n×(1/(3)) rysuje 2n\\cdot \\frac{1}{3} bez nawiasów', exprToLatex('2n×(1/(3))') === '2n\\cdot \\frac{1}{3}', exprToLatex('2n×(1/(3))'));
    ok('jawny nawias 6(1/2) zachowuje nawiasy', exprToLatex('6(1/2)') === '6\\left(\\frac{1}{2}\\right)', exprToLatex('6(1/2)'));
}

// ── ochrona zdań NL przed MathLive (2026-12-13) ──
{
    const { tailToLatex } = require(path.join(root, 'js', 'expr-to-latex.js'));
    const nlSentences = [
        'pogoda na jutro wroclaw',
        'pogoda na jutro we Wrocławiu',
        'dojazd z gdanska do krakowa',
        'odległość z Warszawy do Berlina',
        'od 8:00 do 16:30',
        '17:00 w Londynie na Tokio',
        'ile dni do 25.12',
        'przelicz 2 kg na lb',
        'czas w Tokio',
        '150 - 20% rabatu',
        '1/2 rabatu',
        'x^2 = 4 i pogoda',
    ];
    for (const q of nlSentences) {
        ok('NL bez rysunku (expr): ' + q, exprToLatex(q, -1, { at: true }) === null, exprToLatex(q, -1, { at: true }));
        ok('NL bez rysunku (tail): ' + q, tailToLatex(q, -1) === null, tailToLatex(q, -1));
    }
    const mathWithPrep = [
        '255 na bin',
        'x^2 + 1 dla x=3',
        'styczna x^2 w x=1',
        'czy 97 jest pierwsza',
        'całka x^2 od 0 do 1',
        'pochodna druga x^3',
        'druga pochodna x^3',
        'rozłóż na czynniki x^2-4',
    ];
    const salad = (t) => /(?:^|[^\\a-z{])[a-ząćęłńóśźż]{3,}/i.test(String(t).replace(/\\frac\{d(?:\^\{[^}]*\})?\}\{d/g, '\\frac{}{').replace(/\\(?:text|htmlData|htmlClass|operatorname|begin|end)\{[^}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '').replace(/[{}\s]/g, ''));
    for (const q of mathWithPrep) {
        const tex = exprToLatex(q, -1, { at: true });
        ok('wzór z przyimkiem rysuje się: ' + q, !!tex && !salad(tex), tex);
    }
    ok('druga pochodna x^3 ma dwie kreski', /\\prime\\prime/.test(exprToLatex('druga pochodna x^3', -1, { at: true }) || ''));
    ok('rozłóż na czynniki x^2-4 ma słowa tekstem', /\\text\{rozłóż na czynniki\}/.test(exprToLatex('rozłóż na czynniki x^2-4', -1, { at: true }) || ''));
    const unskel = (t) => String(t || '').replace(/\\htmlClass\{calc-skel\}\{d\}/g, 'd');
    ok('#86 d w d/dx szare (szkielet zapisu)', (exprToLatex('d/dx x^2') || '').includes('\\htmlClass{calc-skel}{d}'), exprToLatex('d/dx x^2'));
    ok('d^3/dx^3 x^4 jako \\frac{d^{3}}{dx^{3}}', unskel(exprToLatex('d^3/dx^3 x^4')) === '\\frac{d^{3}}{dx^{3}}\\left(x^{4}\\right)', exprToLatex('d^3/dx^3 x^4'));
    ok('d^3/dt^3 t^4 jako \\frac{d^{3}}{dt^{3}}', unskel(exprToLatex('d^3/dt^3 t^4')) === '\\frac{d^{3}}{dt^{3}}\\left(t^{4}\\right)', exprToLatex('d^3/dt^3 t^4'));
    ok('pochodna rzędu 3 z x^4 jako \\frac{d^{3}}{dx^{3}}', unskel(exprToLatex('pochodna rzędu 3 z x^4')) === '\\frac{d^{3}}{dx^{3}}\\left(x^{4}\\right)', exprToLatex('pochodna rzędu 3 z x^4'));
    const dSlot = exprToLatex('d^□/dx^□ □', 0);
    ok('d^□/dx^□ □ z okienkami', !!dSlot && unskel(dSlot).includes('\\frac{d^{\\htmlClass{calc-slot calc-slot--active}{\\square}}}{dx^{\\htmlClass{calc-slot}{\\square}}}\\left(\\htmlClass{calc-slot}{\\square}\\right)'), dSlot);
    const pSlot = exprToLatex('pochodna rzędu □ z □', 0);
    ok('pochodna rzędu □ z □ z okienkami', !!pSlot && unskel(pSlot).includes('\\frac{d^{\\htmlClass{calc-slot calc-slot--active}{\\square}}}{dx^{\\htmlClass{calc-slot calc-slot--active}{\\square}}}\\left(\\htmlClass{calc-slot}{\\square}\\right)'), pSlot);
    ok('log_(1/2)(8) rysuje \\log_{\\frac{1}{2}} 8', exprToLatex('log_(1/2)(8)') === '\\log_{\\frac{1}{2}} 8', exprToLatex('log_(1/2)(8)'));
    ok('log_(1/2)(x) z at rysuje \\log_{\\frac{1}{2}}', /\\log_\{\\htmlData\{[^}]*,scope=base\}\{\\frac\{1\}\{2\}\}\}/.test(exprToLatex('log_(1/2)(x)', -1, { at: true }) || ''), exprToLatex('log_(1/2)(x)', -1, { at: true }));
    // Regresje Fix Round 1: baseParen w log2(x), logBaseFormat na baseSrc (slot/ułamek/przecinek), bIdx w pochodnych
    const log2At = exprToLatex('log2(x)', -1, { at: true }) || '';
    ok('log2(x) ma at=3-4,scope=base (nie 2-3)', log2At.includes('\\htmlData{at=3-4,scope=base}{2}'), log2At);
    const logSlotFrac = exprToLatex('log_(□/2)(x)', 0) || '';
    ok('log_(□/2)(x) zachowuje okienko w liczniku podstawy', logSlotFrac === '\\log_{\\frac{\\htmlClass{calc-slot calc-slot--active}{\\square}}{2}} x', logSlotFrac);
    ok('log_(2/4)(x) nie skraca podstawy przy wpisywaniu', exprToLatex('log_(2/4)(x)') === '\\log_{\\frac{2}{4}} x', exprToLatex('log_(2/4)(x)'));
    ok('log_(0,5)(x) owija polski przecinek w {,}', exprToLatex('log_(0,5)(x)') === '\\log_{0{,}5} x', exprToLatex('log_(0,5)(x)'));
    const logCommaAt = exprToLatex('log_0,5(x)', -1, { at: true }) || '';
    ok('log_0,5(x) z at ma 0{,}5 na pozycji 4-7', logCommaAt.includes('\\htmlData{at=4-7,scope=base}{0{,}5}'), logCommaAt);
    const dAtW = exprToLatex('pochodna x w x=2', -1, { at: true }) || '';
    ok('pochodna x w x=2: body at=9-10 (nie x z w x=2)', dAtW.includes('at=9-10,scope=body') && dAtW.includes('at=15-16,scope=arg'), dAtW);
    const dAtPo = exprToLatex('pochodna x po x', -1, { at: true }) || '';
    ok('pochodna x po x: body at=9-10 (nie x z po x)', dAtPo.includes('at=9-10,scope=body'), dAtPo);
    const dAtLeib = exprToLatex('d^3/dx^3 x', -1, { at: true }) || '';
    ok('d^3/dx^3 x: body at=9-10 (nie x z dx)', dAtLeib.includes('at=9-10,scope=body'), dAtLeib);
    const dAtLeibW = exprToLatex('d^3/dx^3 x w x=2', -1, { at: true }) || '';
    ok('d^3/dx^3 x w x=2: body at=9-10 i arg at=15-16', dAtLeibW.includes('at=9-10,scope=body') && dAtLeibW.includes('at=15-16,scope=arg'), dAtLeibW);
    ok('kroki f‴(x) = 24x', JSON.stringify(stepToLatex('f‴(x) = 24x')) === JSON.stringify(['f^{\\prime\\prime\\prime}\\left(x\\right)', '=24x']), stepToLatex('f‴(x) = 24x'));
    ok('kroki f⁽⁴⁾(x) = sin(x)', JSON.stringify(stepToLatex('f⁽⁴⁾(x) = sin(x)')) === JSON.stringify(['f^{(4)}\\left(x\\right)', '=\\sin x']), stepToLatex('f⁽⁴⁾(x) = sin(x)'));
}
// [EN] audyt testerów 2026-12-15: #81 blady „°” przy gołej liczbie w sin/cos/tg (silnik liczy ją w stopniach),
//      #83 równanie/nierówność z pojedynczą literą i „mod” rysunkiem, nie surowym tekstem
{
    const pole = (q) => exprToLatex(q, -1, { at: true }) || '';
    const DEG = 'calc-ghost-deg';
    for (const q of ['sin(30)', 'tg(45)+1', 'cos(1+1)']) ok('#81 ' + q + ' ma blady °', pole(q).includes(DEG), pole(q));
    for (const q of ['sin(π/6)', 'sin(x)', 'sinh(1)', 'sin(□)', 'sin(□+1)']) ok('#81 ' + q + ' bez °', !pole(q).includes(DEG), pole(q));
    for (const q of ['2x+1=5', '2x+1≥5', 'x>2', 'x≠2', '2^(10) mod 7', '7 mod 3']) ok('#83 ' + q + ' rysunkiem', !!exprToLatex(q, -1, { at: true }), exprToLatex(q, -1, { at: true }));
    ok('#83 mod jako \\bmod', pole('7 mod 3').includes('\\bmod'), pole('7 mod 3'));
    for (const q of ['5 m = 500 cm', 'ile dni do 25.12']) ok('#83 ' + q + ' zostaje tekstem', exprToLatex(q, -1, { at: true }) === null, exprToLatex(q, -1, { at: true }));
}
console.log(fail ? '❌ ' + fail + ' błędów, ' + pass + ' ok' : '✅ expr-to-latex: ' + pass + ' ok');
process.exit(fail ? 1 : 0);
