// Test klasy dla js/formula-model.js (jednego modelu drzewa kontenerów i przystanków kursora):
// 1. Każda konstrukcja A wewnątrz B ma osobny przystanek wejścia (przed A) i wyjścia o 1 poziom (za A, nadal w B).
// 2. Strzałki → od początku do końca i ← od końca do początku to dokładne lustro (bez pętli, bez pominięć).
// 3. Brak przystanków-pułapek między niewidocznym nawiasem a ukośnikiem/operatorem (wpisanie wyrazu w środku nie rozwala składni).
// 4. Aktywny kontener (activeScope) precyzyjnie przełącza się przy wejściu/wyjściu z każdego piętra (styl MathField).
// 5. Kursor przy otwartym □ w mianowniku wychodzi najpierw o 1 poziom z √ w liczniku, dopiero potem wpada w □.
// Uruchom: node test/formula-model.js
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const M = require(path.join(root, 'js', 'formula-model.js'));
const S = require(path.join(root, 'js', 'math-steps.js'));

let pass = 0, fail = 0;
function ok(name, cond, detail) {
    if (cond) { pass++; return; }
    fail++;
    console.error('❌ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail) : ''));
}

/** Zbiera pełną ścieżkę przystanków przy krokach → od początku do końca. */
function walkRight(model) {
    const first = model.stops[0];
    let cur = { selStart: first.pos, selEnd: first.end, exit: !!first.exit };
    const out = [cur];
    for (let i = 0; i < model.stops.length + 5; i++) {
        const next = M.step(model, cur.selStart, cur.selEnd, cur.exit, 1);
        if (next.selStart === cur.selStart && next.selEnd === cur.selEnd && next.exit === cur.exit) break;
        cur = { selStart: next.selStart, selEnd: next.selEnd, exit: next.exit };
        out.push(cur);
    }
    return out;
}

/** Zbiera pełną ścieżkę przystanków przy krokach ← od końca do początku. */
function walkLeft(model) {
    const last = model.stops[model.stops.length - 1];
    let cur = { selStart: last.pos, selEnd: last.end, exit: !!last.exit };
    const out = [cur];
    for (let i = 0; i < model.stops.length + 5; i++) {
        const next = M.step(model, cur.selStart, cur.selEnd, cur.exit, -1);
        if (next.selStart === cur.selStart && next.selEnd === cur.selEnd && next.exit === cur.exit) break;
        cur = { selStart: next.selStart, selEnd: next.selEnd, exit: next.exit };
        out.push(cur);
    }
    return out;
}

const keyOf = (s) => `${s.selStart}-${s.selEnd}${s.exit ? ':exit' : ''}`;

// ── 1. Dokładny scenariusz z nagrania Mateusza (zadanie 2c) ──────────────────
{
    const q = '(2n sqrt(n)+3n+5)/(sqrt(4n^(3)+5))';
    const m = M.build(q);
    ok('wideo 2c: model zbudowany', !!m);
    if (m) {
        const idx5End = q.lastIndexOf('+5)') + 2; // tuż po „5” pod pierwiastkiem w mianowniku
        const afterSqrt = idx5End + 1;         // za „)” pierwiastka, nadal w mianowniku!
        const afterFrac = q.length;            // za całym ułamkiem

        const scInSqrt = M.activeScope(m, idx5End, idx5End, false);
        ok('wideo 2c: po 5 aktywny kontener to rad (wnętrze √)', scInSqrt && scInSqrt.kind === 'rad', scInSqrt);

        const s1 = M.step(m, idx5End, idx5End, false, 1);
        ok('wideo 2c: pierwsze → wychodzi z √, ale ZOSTAJE w mianowniku',
            s1.selStart === afterSqrt && s1.selEnd === afterSqrt && !s1.exit,
            { got: s1, expectedPos: afterSqrt, view: q.slice(0, s1.selStart) + '|' + q.slice(s1.selStart) });

        const scInDenom = M.activeScope(m, s1.selStart, s1.selEnd, s1.exit);
        ok('wideo 2c: po wyjściu z √ aktywny kontener to denom (mianownik)', scInDenom && scInDenom.kind === 'denom', scInDenom);

        const s2 = M.step(m, s1.selStart, s1.selEnd, s1.exit, 1);
        ok('wideo 2c: drugie → wychodzi za cały ułamek', s2.selStart === afterFrac && s2.selEnd === afterFrac, s2);
        ok('wideo 2c: za ułamkiem brak podświetlenia kontenera (root)', M.activeScope(m, s2.selStart, s2.selEnd, s2.exit) === null);

        // Wpisanie „+3n sqrt(n)+n+7” po 1. → ląduje dokładnie w mianowniku i parsuje się poprawnie!
        const completed = q.slice(0, s1.selStart) + '+3n sqrt(n)+n+7' + q.slice(s1.selStart);
        ok('wideo 2c: dopisanie reszty mianownika po 1. → daje poprawne wyrażenie',
            completed === '(2n sqrt(n)+3n+5)/(sqrt(4n^(3)+5)+3n sqrt(n)+n+7)' && !!S._core.parse(completed), completed);

        // Wejście przed √ w mianowniku też istnieje!
        const beforeSqrt = q.indexOf('/(') + 2;
        ok('wideo 2c: istnieje przystanek PRZED √ w mianowniku (można wpisać 2+)',
            m.stops.some((st) => st.pos === beforeSqrt && !st.exit), { beforeSqrt, stops: m.stops.map(x => x.pos) });
    }
}

// ── 2. Scenariusz z nagrania w liczniku, gdy w mianowniku jeszcze wisi □ ─────
{
    const q = '(2n sqrt(n))/(□)';
    const m = M.build(q);
    ok('licznik z □ w mianowniku: model zbudowany', !!m);
    if (m) {
        const insideSqrt = q.indexOf('(n)') + 2; // (2n sqrt(n|))/(□)
        const afterSqrt = insideSqrt + 1;        // (2n sqrt(n)|)/(□) — nadal w liczniku!
        const slotPos = q.indexOf('□');          // (2n sqrt(n))/([□])

        const s1 = M.step(m, insideSqrt, insideSqrt, false, 1);
        ok('z √n w liczniku przy □ w mianowniku: 1. → wychodzi z √ i zostaje w liczniku',
            s1.selStart === afterSqrt && s1.selEnd === afterSqrt,
            { got: s1, expected: afterSqrt, view: q.slice(0, s1.selStart) + '|' + q.slice(s1.selStart) });

        const s2 = M.step(m, s1.selStart, s1.selEnd, s1.exit, 1);
        ok('z końca licznika: 2. → zaznacza □ w mianowniku',
            s2.selStart === slotPos && s2.selEnd === slotPos + 1, s2);

        const s3 = M.step(m, s2.selStart, s2.selEnd, s2.exit, 1);
        ok('z □ w mianowniku: 3. → wychodzi za cały ułamek',
            s3.selStart === q.length && s3.selEnd === q.length, s3);

        const back = M.step(m, s2.selStart, s2.selEnd, s2.exit, -1);
        ok('← z □ w mianowniku wraca na koniec licznika (poza √)', back.selStart === afterSqrt && back.selEnd === afterSqrt, back);
    }
}

// ── 3. TEST KLASY: macierz wszystkich par A wewnątrz B (konstrukcje zagnieżdżone) ──
{
    // Konstrukcje wewnętrzne A (każda z wyraźną własną ramą)
    const INNERS = [
        ['sqrt', 'sqrt(x+1)'],
        ['cbrt', '∛(x+1)'],
        ['root4', '∜(x+1)'],
        ['nthroot', '(x+1)^(1/(3))'],
        ['pow_paren', 'x^(2)'],
        ['pow_bare', 'x^2'],
        ['abs_fn', 'abs(x+1)'],
        ['abs_bar', '|x+1|'],
        ['sin_simple', 'sin(x)'],
        ['sin_sum', 'sin(x+1)'],
        ['log_b', 'log_2(x+1)'],
        ['paren', '(x+1)'],
        ['frac', '(2)/(3)'],
        ['idx_paren', 'a_(n)'],
        ['e_pow', 'e^(x)'],
    ];

    // Kontenery zewnętrzne B: [nazwa, prefix, suffix, expectedOuterScopeKind]
    const OUTERS = [
        ['frac_denom', '(1)/(', ')', 'denom'],
        ['frac_numer', '(', ')/(5)', 'numer'],
        ['sqrt', 'sqrt(', ')', 'rad'],
        ['pow_exp', '2^(', ')', 'sup'],
        ['abs_fn', 'abs(', ')', 'abs'],
        ['sin_arg', 'sin(', ')', 'arg'],
        ['paren', '(', ')', 'paren'],
        ['sub', 'a_(', ')', 'sub'],
    ];

    let pairsChecked = 0;
    for (const [oName, pre, suf, wantScope] of OUTERS) {
        for (const [iName, inner] of INNERS) {
            // 2^((2)/(3)) i 2^(x^2) ok; (2)/(3) w pow_exp sprawdza też że 2^((1)/(2)) nie jest ⁿ√!
            const expr = pre + inner + suf;
            const m = M.build(expr);
            pairsChecked++;
            ok(`para ${iName} w ${oName}: model zbudowany ("${expr}")`, !!m);
            if (!m) continue;

            const innerStart = pre.length;
            const innerEnd = pre.length + inner.length;

            // Niezmiennik 1: przystanek wejścia PRZED A wewnątrz B istnieje
            // (dla pow_bare/pow_paren/idx_paren/e_pow pierwszy znak to baza x/a/e na innerStart)
            const hasStart = m.stops.some((st) => st.pos === innerStart && !st.exit);
            ok(`para ${iName} w ${oName}: przystanek przed A (${innerStart})`, hasStart, { expr, stops: m.stops.map(x => `${x.pos}${x.exit ? ':e' : ''}`) });

            // Niezmiennik 2: przystanek wyjścia O 1 POZIOM (tuż za A, wciąż wewnątrz B) istnieje
            // Dla pow_bare (x^2) wyjście za x^2 ma exit=true na innerEnd; dla reszty exit=false na innerEnd
            const wantExitFlag = iName === 'pow_bare';
            const outOfInner = m.stops.find((st) => st.pos === innerEnd && !!st.exit === wantExitFlag && m.scopes[st.scopeId].kind === wantScope);
            ok(`para ${iName} w ${oName}: wyjście o 1 poziom na ${innerEnd} w kontenerze ${wantScope}`, !!outOfInner,
                { expr, innerEnd, wantScope, stops: m.stops.map(x => `${x.pos}${x.exit ? ':e' : ''}(${m.scopes[x.scopeId].kind})`) });

            // Niezmiennik 3: dopisanie „+9” po wyjściu z A daje w 100% poprawne wyrażenie nadal wewnątrz B!
            if (outOfInner) {
                const mutated = expr.slice(0, outOfInner.pos) + '+9' + expr.slice(outOfInner.pos);
                let parsed = false;
                try { parsed = !!S._core.parse(mutated); } catch {}
                ok(`para ${iName} w ${oName}: dopisanie +9 po wyjściu z A parsuje się ("${mutated}")`, parsed);
            }

            // Niezmiennik 4: lustro → i ← (wszystkie przystanki odwiedzane dokładnie raz w obie strony)
            const r = walkRight(m).map(keyOf);
            const l = walkLeft(m).reverse().map(keyOf);
            ok(`para ${iName} w ${oName}: pełne lustro → vs ←`, JSON.stringify(r) === JSON.stringify(l) && r.length === m.stops.length, { r, l });
        }
    }
    ok('sprawdzono wszystkie 120 par zagnieżdżeń A w B', pairsChecked === 120, pairsChecked);
}

// ── 4. Zero przystanków-pułapek między niewidocznym nawiasem a „/” ──────────
{
    const FRACS = [
        ['(1+2)/(3+4)', [5, 6]],
        ['(1)/(2)', [3, 4]],
        ['(1)/(sqrt(4n^(3)+5))', [3, 4]],
        ['(sqrt(x+1))/(2)', [11, 12]],
        ['((1)/(2))/(3)', [4, 5, 9, 10]],
        ['(1)/((2)/(3))', [3, 4, 8, 9]],
        ['lim n→∞ (2n+1)/(n+2)', [14, 15]],
        ['2*((1)/(2))', [3, 6, 7, 10]],
    ];
    for (const [expr, forbidden] of FRACS) {
        const m = M.build(expr);
        ok('ułamek bez pułapek: model dla ' + expr, !!m);
        if (!m) continue;
        const hits = forbidden.filter((p) => m.stops.some((st) => st.pos === p));
        ok('ułamek bez pułapek: brak nielegalnych przystanków w ' + expr, hits.length === 0,
            { forbidden, hits, stops: m.stops.map((st) => st.pos) });
    }
}

// ── 5. 2^((1)/(2)) to potęga z ułamkiem (nie ⁿ√2), a (x+1)^(1/(3)) to ⁿ√ ───
{
    const mPowFrac = M.build('2^((1)/(2))');
    ok('2^((1)/(2)): model zbudowany', !!mPowFrac);
    if (mPowFrac) {
        // W 2^((1)/(2)) muszą być przystanki dla „1” (4, 5), dla „2” (8, 9), za ułamkiem w wykładniku (10), za potęgą (11)
        const ps = mPowFrac.stops.map((s) => s.pos);
        ok('2^((1)/(2)): ma przystanki licznika (4,5), mianownika (8,9), wyjścia do wykładnika (10) i końca (11)',
            [0, 1, 4, 5, 8, 9, 10, 11].every((p) => ps.includes(p)), ps);
        ok('2^((1)/(2)): ma kontenery sup, numer, denom (nie deg!)',
            mPowFrac.scopes.some((s) => s.kind === 'numer') && !mPowFrac.scopes.some((s) => s.kind === 'deg'), mPowFrac.scopes);
    }
    const mNth = M.build('(x+1)^(1/(3))');
    ok('(x+1)^(1/(3)): ma kontenery rad i deg', !!mNth && mNth.scopes.some((s) => s.kind === 'rad') && mNth.scopes.some((s) => s.kind === 'deg'));
}

// ── 6. Wszystkie komendy, ciągi, klamry, liczba mieszana, gołe potęgi/ułamki ─
{
    const MISC = [
        '5n^3',
        '1/2',
        'a_n',
        '1/x^2',
        'log_3(x)+1',
        'log_□(□)',
        'sin^2(x+1)',
        'C(5; 2)',
        'V(5; 2)',
        'P(5)',
        'Σ(k=1..5) k^(2)',
        'lim n→∞ (2n+1)/(6n+5)',
        'lim x→□ (□)/(□)',
        'całka x^(2) od 0 do 1',
        'całka x^(2) od 0 do 0',
        'pochodna x^(2) w x=3',
        'x+y=5; 2x-y=1',
        'x^2 dla x<1; 2x-1 dla x≥1',
        '1 2/3',
        '□ □/□',
        '(□)/(□)',
        '2n sqrt(n)',
    ];
    for (const q of MISC) {
        const m = M.build(q);
        ok('model ogólny: ' + q, !!m && m.stops.length > 0);
        if (!m) continue;
        const r = walkRight(m).map(keyOf);
        const l = walkLeft(m).reverse().map(keyOf);
        ok('lustro → vs ← dla: ' + q, JSON.stringify(r) === JSON.stringify(l) && r.length === m.stops.length, { r, l });
    }
    // całka i pochodna nie mają przystanków w środku słowa „całka” / „pochodna”
    const mInt = M.build('całka x^(2) od 0 do 1');
    ok('całka: brak przystanków 1..5 w środku słowa „całka”', !!mInt && !mInt.stops.some((st) => st.pos >= 1 && st.pos <= 5), mInt && mInt.stops.map(s => s.pos));
    const mDer = M.build('pochodna x^(2) w x=3');
    ok('pochodna: brak przystanków 1..8 w środku słowa „pochodna”', !!mDer && !mDer.stops.some((st) => st.pos >= 1 && st.pos <= 8), mDer && mDer.stops.map(s => s.pos));
    // Regresje Fix Round 1: log2(x) scope=base [3,4] oraz pochodna z krótkim ciałem „x”
    const mLog2 = M.build('log2(x)');
    const log2Base = mLog2 && mLog2.scopes.find((sc) => sc.kind === 'base');
    ok('log2(x): scope base na [3,4] (cyfra 2, nie litera g)', !!log2Base && log2Base.inStart === 3 && log2Base.inEnd === 4, log2Base);
    for (const [q, expBody, expArg] of [
        ['pochodna x w x=2', [9, 10], [15, 16]],
        ['pochodna x po x', [9, 10], null],
        ['d^3/dx^3 x', [9, 10], null],
        ['d^3/dx^3 x w x=2', [9, 10], [15, 16]],
    ]) {
        const md = M.build(q);
        const bSc = md && md.scopes.find((sc) => sc.kind === 'body');
        const aSc = md && md.scopes.find((sc) => sc.kind === 'arg');
        ok(q + ': scope body na ' + JSON.stringify(expBody), !!bSc && bSc.inStart === expBody[0] && bSc.inEnd === expBody[1], bSc);
        if (expArg) ok(q + ': scope arg na ' + JSON.stringify(expArg), !!aSc && aSc.inStart === expArg[0] && aSc.inEnd === expArg[1], aSc);
        if (md) {
            const r = walkRight(md).map(keyOf);
            const l = walkLeft(md).reverse().map(keyOf);
            ok(q + ': lustro → vs ←', JSON.stringify(r) === JSON.stringify(l) && r.length === md.stops.length, { r, l });
        }
    }
    // 2n sqrt(n): między n (poz. 2) a sqrt (poz. 3) tylko jeden przystanek (bez podwójnego klikania spacji)
    const mSp = M.build('2n sqrt(n)');
    ok('2n sqrt(n): spacja nie robi podwójnego przystanku', !!mSp && !(mSp.stops.some(s => s.pos === 2) && mSp.stops.some(s => s.pos === 3)), mSp && mSp.stops.map(s => s.pos));
    // (□)/(□): jedno → ze slotu 1 na slot 2
    const mSl = M.build('(□)/(□)');
    const sl1 = mSl && M.step(mSl, 1, 2, false, 1);
    ok('(□)/(□): → z 1. □ skacze na 2. □', !!sl1 && sl1.selStart === 5 && sl1.selEnd === 6, sl1);
}

// ── 7. Paczka A: nawigacja pionowa ↑ / ↓ (stepVertical) po strukturach 2D ────
{
    ok('stepVertical istnieje w API', typeof M.stepVertical === 'function');
    if (typeof M.stepVertical === 'function') {
        // Ułamek numer ↔ denom
        const mF = M.build('(2x+1)/(3x)');
        const fDown = mF && M.stepVertical(mF, 2, 2, false, 1);
        ok('(2x+1)/(3x) z licznika ↓ → mianownik', !!fDown && fDown.selStart >= 8 && fDown.selStart <= 10, fDown);
        const fUp = mF && fDown && M.stepVertical(mF, fDown.selStart, fDown.selEnd, fDown.exit, -1);
        ok('(2x+1)/(3x) z mianownika ↑ → licznik', !!fUp && fUp.selStart >= 1 && fUp.selStart <= 5, fUp);
        ok('na poziomie root ↑/↓ zwraca null (dla historii)', M.stepVertical(mF, mF.raw.length, mF.raw.length, false, -1) === null);

        // Ułamek ze slotem □
        const mFs = M.build('(2)/(□)');
        const fsDown = mFs && M.stepVertical(mFs, 1, 1, false, 1);
        ok('(2)/(□) z licznika ↓ zaznacza □ [5,6]', !!fsDown && fsDown.selStart === 5 && fsDown.selEnd === 6, fsDown);
        const fsUp = mFs && fsDown && M.stepVertical(mFs, fsDown.selStart, fsDown.selEnd, fsDown.exit, -1);
        ok('(2)/(□) z □ ↑ wraca do licznika', !!fsUp && fsUp.selStart >= 1 && fsUp.selStart <= 2, fsUp);

        // Dwa ułamki obok siebie — drugi ułamek paruje ze swoim mianownikiem
        const m2f = M.build('(1)/(2)+(3)/(4)');
        const pos3 = m2f.raw.indexOf('3');
        const pos4 = m2f.raw.indexOf('4');
        const f2Down = M.stepVertical(m2f, pos3, pos3, false, 1);
        ok('(1)/(2)+(3)/(4) z „3” ↓ → przy „4”', !!f2Down && f2Down.selStart >= pos4 && f2Down.selStart <= pos4 + 1, f2Down);

        // Zagnieżdżenie: z √ wewnątrz licznika ↓ przechodzi do mianownika
        const mNested = M.build('(sqrt(x))/(y)');
        const posX = mNested.raw.indexOf('x');
        const posY = mNested.raw.indexOf('y');
        const nDown = M.stepVertical(mNested, posX, posX, false, 1);
        ok('(sqrt(x))/(y) ze środka √ ↓ → „y”', !!nDown && nDown.selStart >= posY && nDown.selStart <= posY + 1, nDown);

        // Potęga / indeks ↔ poziom bazowy (parent)
        const mPow = M.build('2^(n+1)');
        const pDown = M.stepVertical(mPow, 4, 4, false, 1);
        ok('2^(n+1) z wykładnika ↓ wychodzi na dół po potędze', !!pDown && pDown.selStart === mPow.raw.length, pDown);
        const mSub = M.build('a_(k+1)');
        const sUp = M.stepVertical(mSub, 4, 4, false, -1);
        ok('a_(k+1) z indeksu ↑ wychodzi wyżej po indeksie', !!sUp && sUp.selStart === mSub.raw.length, sUp);

        // Całka od..do i Sigma ..
        const mInt = M.build('całka x^(2) od 0 do 5');
        const iFrom = mInt.raw.indexOf('0'), iTo = mInt.raw.indexOf('5');
        const iUp = M.stepVertical(mInt, iFrom, iFrom, false, -1);
        ok('całka: z dolnej granicy ↑ → górna granica', !!iUp && iUp.selStart >= iTo && iUp.selStart <= iTo + 1, iUp);
        const iDn = M.stepVertical(mInt, iTo, iTo, false, 1);
        ok('całka: z górnej granicy ↓ → dolna granica', !!iDn && iDn.selStart >= iFrom && iDn.selStart <= iFrom + 1, iDn);

        const mSig = M.build('Σ(k=1..n) k^(2)');
        const sLo = mSig.raw.indexOf('1'), sHi = mSig.raw.indexOf('n');
        const sigUp = M.stepVertical(mSig, sLo, sLo, false, -1);
        ok('Σ: z dolnego k=1 ↑ → górne n', !!sigUp && sigUp.selStart >= sHi && sigUp.selStart <= sHi + 1, sigUp);
        const sigDn = M.stepVertical(mSig, sHi, sHi, false, 1);
        ok('Σ: z górnego n ↓ → dolne 1', !!sigDn && sigDn.selStart >= sLo && sigDn.selStart <= sLo + 1, sigDn);

        // Wiersze klamry (row ↔ row)
        const mRows = M.build('x+y=5; 2x-y=1');
        const rDown = M.stepVertical(mRows, 2, 2, false, 1);
        ok('układ równań: z 1. wiersza ↓ → 2. wiersz', !!rDown && rDown.selStart >= 7, rDown);
        const rUp = rDown && M.stepVertical(mRows, rDown.selStart, rDown.selEnd, rDown.exit, -1);
        ok('układ równań: z 2. wiersza ↑ → 1. wiersz', !!rUp && rUp.selStart <= 5, rUp);
        ok('układ równań: z 1. wiersza ↑ → null', M.stepVertical(mRows, 2, 2, false, -1) === null);
        ok('układ równań: z 2. wiersza ↓ → null', M.stepVertical(mRows, 9, 9, false, 1) === null);
    }
}

// ── 9. Audyt #90: ArrowLeft w szablonie lim trafia na zmienną [x] (4..5) zamiast od razu przed „lim” ──
{
    const mLim = M.build('lim x→□ □');
    ok('#90 lim x→□ □: model zbudowany', !!mLim);
    if (mLim) {
        const s1 = M.step(mLim, 6, 7, false, -1); // ← z pola celu □
        ok('#90 lim x→[□] □ + ← trafia na zmienną [x] (4..5), nie przed „lim” (0)',
            s1.selStart === 4 && s1.selEnd === 5, s1);
        const sR = M.step(mLim, s1.selStart, s1.selEnd, s1.exit, 1); // → z [x] wraca na cel □
        ok('#90 lim [x]→□ □ + → wraca na pole celu [□] (6..7)',
            sR.selStart === 6 && sR.selEnd === 7, sR);
    }
}

console.log(fail ? '❌ ' + fail + ' błędów, ' + pass + ' ok' : '✅ formula-model: ' + pass + ' ok');
process.exit(fail ? 1 : 0);
