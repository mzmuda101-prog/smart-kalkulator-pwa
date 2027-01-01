// Testy niezmienników dla czystego rdzenia drzewa klocków js/formula-tree.js:
// - wszystkie 18 klocków w NODE_SPECS (toLatex, wizualna kolejność ←/→, ↑/↓, ⌫ do pustego),
// - niszowe przypadki z raportu architekta (całka, pochodna n-tego rzędu, Σ/∏, lim, log_(1/2), nroot),
// - kompozycyjność (dowolne zagnieżdżenia), stabilność node.id dla FormulaFlow, undo/redo,
// - round-trip fromExpr → toExpr i uczciwy fallback null dla zdań języka naturalnego.
// Uruchom: node test/formula-tree.js
'use strict';
const path = require('path');
const FT = require(path.join(__dirname, '..', 'js', 'formula-tree.js'));

let pass = 0;
let fail = 0;

function ok(name, cond, detail) {
    if (cond) {
        pass++;
        return;
    }
    fail++;
    console.error('  ✗ ' + name + (detail !== undefined ? ' → ' + JSON.stringify(detail) : ''));
}

function cursorKey(c) {
    return c.slotId + ':' + c.index;
}

/** Zbiera pełną ścieżkę przystanków od (root, 0) w prawo aż do końca. */
function walkRightAll(tree) {
    let st = FT.createState(tree, { slotId: tree.root.id, index: 0 });
    const out = [st.cursor];
    for (let i = 0; i < 500; i++) {
        const next = FT.moveRight(st);
        if (cursorKey(next.cursor) === cursorKey(st.cursor)) break;
        st = next;
        out.push(st.cursor);
    }
    return out;
}

/** Zbiera pełną ścieżkę przystanków od końca (root, len) w lewo aż do początku. */
function walkLeftAll(tree) {
    let st = FT.createState(tree, { slotId: tree.root.id, index: tree.root.items.length });
    const out = [st.cursor];
    for (let i = 0; i < 500; i++) {
        const next = FT.moveLeft(st);
        if (cursorKey(next.cursor) === cursorKey(st.cursor)) break;
        st = next;
        out.push(st.cursor);
    }
    return out;
}

/** Zwraca unikalną listę slotId odwiedzonych przy przejściu w prawo (bez root). */
function visitedSlotNames(tree, cursors) {
    const seen = [];
    for (const c of cursors) {
        if (c.slotId === tree.root.id) continue;
        if (!seen.length || seen[seen.length - 1] !== c.slotId) {
            if (!seen.includes(c.slotId)) seen.push(c.slotId);
        }
    }
    return seen.map((id) => {
        const sl = FT.findSlot(tree, id);
        return sl ? sl.name : '?';
    });
}

/** Zbiera wszystkie ID węzłów i slotów w drzewie. */
function allIds(tree) {
    const ids = new Set();
    function walkSlot(sl) {
        ids.add(sl.id);
        for (const it of sl.items) {
            ids.add(it.id);
            if (it.slots) {
                for (const sub of it.slots) walkSlot(sub);
            }
        }
    }
    walkSlot(tree.root);
    return ids;
}

/** Zwraca węzeł o podanym id. */
function findNodeById(tree, id) {
    function walkSlot(sl) {
        for (const it of sl.items) {
            if (it.id === id) return it;
            if (it.slots) {
                for (const sub of it.slots) {
                    const hit = walkSlot(sub);
                    if (hit) return hit;
                }
            }
        }
        return null;
    }
    return walkSlot(tree.root);
}

// ── 1. Rejestr NODE_SPECS i niezmienniki uniwersalne dla WSZYSTKICH klocków ──
const ALL_KINDS = [
    ['frac', {}, ['num', 'den']],
    ['pow', {}, ['base', 'exp']],
    ['sub', {}, ['base', 'sub']],
    ['sqrt', {}, ['rad']],
    ['nroot', {}, ['deg', 'rad']],
    ['abs', {}, ['body']],
    ['paren', {}, ['body']],
    ['fn', { name: 'sin' }, ['arg']],
    ['logb', {}, ['base', 'arg']],
    ['lim', {}, ['var', 'target', 'body']],
    ['deriv', { hasOrder: true, hasAt: true }, ['order', 'var', 'body', 'at']],
    ['integral', { definite: true }, ['from', 'to', 'body', 'var']],
    ['sum', {}, ['var', 'from', 'to', 'body']],
    ['prod', {}, ['var', 'from', 'to', 'body']],
    ['comb', {}, ['n', 'k']],
    ['mixed', {}, ['whole', 'num', 'den']],
    ['rows', {}, ['row', 'row']],
    ['cmd', { cmd: 'rozwiąż' }, ['body']],
    ['seq', {}, ['name', 'idx', 'body']],
    ['dms', {}, ['deg', 'min']],
    ['matrix', { rows: 2, cols: 2 }, ['c0_0', 'c0_1', 'c1_0', 'c1_1']],
];

ok('NODE_SPECS zawiera wszystkie 21 typów klocków',
    ALL_KINDS.every(([k]) => !!FT.NODE_SPECS[k]),
    Object.keys(FT.NODE_SPECS || {}));

for (const [kind, opts, expectedOrder] of ALL_KINDS) {
    // 1a. Tworzenie klocka, niepusty toLatex() z htmlData id
    let st = FT.insertNode(FT.createState(), kind, opts);
    const block = st.tree.root.items[0];
    ok(`${kind}: utworzony jako 1. element root`, !!block && block.kind === kind, block);

    const texEmpty = FT.toLatex(st.tree, st.cursor);
    ok(`${kind}: toLatex() niepusty string z htmlData{id=...}`,
        typeof texEmpty === 'string' && texEmpty.length > 0 && texEmpty.includes('id=' + block.id),
        texEmpty);

    // 1b. Wypełnienie wszystkich pustych slotów cyfrą/zmienną i test lustra → / ←
    let filled = st;
    for (const sl of block.slots) {
        if (sl.items.length === 0) {
            filled = FT.insertText(
                FT.createState(filled.tree, { slotId: sl.id, index: 0 }),
                sl.name === 'var' ? 'x' : '2'
            );
        }
    }
    const texFilled = FT.toLatex(filled.tree, filled.cursor);
    ok(`${kind}: wypełniony daje poprawny toLatex()`,
        typeof texFilled === 'string' && texFilled.length > 0 && texFilled.includes('id=' + block.id),
        texFilled);

    const rightPath = walkRightAll(filled.tree);
    const leftPath = walkLeftAll(filled.tree).reverse();
    ok(`${kind}: moveRight i moveLeft to idealne lustro bez pętli`,
        JSON.stringify(rightPath.map(cursorKey)) === JSON.stringify(leftPath.map(cursorKey)),
        { right: rightPath.map(cursorKey), left: leftPath.map(cursorKey) });

    const names = visitedSlotNames(filled.tree, rightPath);
    ok(`${kind}: kolejność wizualna slotów = ${JSON.stringify(expectedOrder)}`,
        JSON.stringify(names) === JSON.stringify(expectedOrder),
        names);

    // 1c. Wielokrotne backspace z końca wypełnionego klocka redukuje drzewo do pustego
    let bk = FT.createState(filled.tree, { slotId: filled.tree.root.id, index: filled.tree.root.items.length });
    let brokenTex = null;
    for (let step = 0; step < 60 && !FT.isTreeEmpty(bk.tree); step++) {
        bk = FT.backspace(bk);
        const t = FT.toLatex(bk.tree, bk.cursor);
        if (typeof t !== 'string') { brokenTex = t; break; }
    }
    ok(`${kind}: wielokrotne ⌫ z końca redukuje do pustego bez uszkodzenia toLatex()`,
        FT.isTreeEmpty(bk.tree) && brokenTex === null,
        { empty: FT.isTreeEmpty(bk.tree), expr: FT.toExpr(bk.tree), brokenTex });

    // 1d. Backspace ze środka świeżego (pustego) klocka usuwa go czysto (z każdego slotu)
    for (const sl of block.slots) {
        let cur = FT.createState(FT.cloneTree(st.tree), { slotId: sl.id, index: sl.items.length });
        for (let step = 0; step < 10 && !FT.isTreeEmpty(cur.tree); step++) {
            cur = FT.backspace(cur);
            const t = FT.toLatex(cur.tree, cur.cursor);
            if (typeof t !== 'string') break;
        }
        ok(`${kind}: ⌫ ze świeżego slotu "${sl.name}" czyści klocek do zera`,
            FT.isTreeEmpty(cur.tree),
            { slot: sl.name, expr: FT.toExpr(cur.tree) });
    }
}

// ── 2. Całka oznaczona (∫_0^1 x^2 dx) i nieoznaczona ─────────────────────────
{
    let st = FT.insertNode(FT.createState(), 'integral', { definite: true });
    const intNode = st.tree.root.items[0];
    ok('całka oznaczona: startowy kursor w slocie "from"',
        st.cursor.slotId === intNode.slots[0].id && intNode.slots[0].name === 'from',
        st.cursor);

    // Wpisz 0, Tab/→ → to: 1, → → body: x^2 (var jest już 'x')
    st = FT.insertChar(st, '0');
    st = FT.moveRight(st); // → to
    ok('całka oznaczona: → z from przechodzi do to',
        FT.findSlot(st.tree, st.cursor.slotId).name === 'to',
        st.cursor);
    st = FT.insertChar(st, '1');
    st = FT.moveRight(st); // → body
    ok('całka oznaczona: → z to przechodzi do body',
        FT.findSlot(st.tree, st.cursor.slotId).name === 'body',
        st.cursor);
    st = FT.insertChar(st, 'x');
    st = FT.insertNode(st, 'pow');
    st = FT.insertChar(st, '2');
    st = FT.moveRight(st); // wyjście z pow do body
    st = FT.moveRight(st); // → var
    ok('całka oznaczona: → z body przechodzi do var',
        FT.findSlot(st.tree, st.cursor.slotId).name === 'var',
        st.cursor);

    const expr = FT.toExpr(st.tree);
    ok('całka oznaczona: toExpr daje poprawną składnię silnika',
        expr === 'całka x^(2) dx od 0 do 1',
        expr);
    const tex = FT.toLatex(st.tree, st.cursor);
    ok('całka oznaczona: toLatex zawiera \\int_{...}^{...} i \\,d',
        tex.includes('\\int_{') && tex.includes('}^{') && tex.includes('\\,d'),
        tex);

    // Nawigacja pionowa from ↔ to
    const fromSlot = intNode.slots[0];
    const toSlot = intNode.slots[1];
    const upFrom = FT.moveUp(FT.createState(st.tree, { slotId: fromSlot.id, index: 1 }));
    ok('całka oznaczona: ↑ z from trafia w to', upFrom.cursor.slotId === toSlot.id, upFrom.cursor);
    const downTo = FT.moveDown(FT.createState(st.tree, { slotId: toSlot.id, index: 1 }));
    ok('całka oznaczona: ↓ z to trafia w from', downTo.cursor.slotId === fromSlot.id, downTo.cursor);

    // Backspace na pustym slocie `to` gdy `from` ma `0`: NIE psuje LaTeX-u, cofa do `from`!
    let s2 = FT.insertNode(FT.createState(), 'integral', { definite: true });
    s2 = FT.insertChar(s2, '0');
    s2 = FT.moveRight(s2); // teraz w pustym `to`
    const afterBk = FT.backspace(s2);
    const texAfterBk = FT.toLatex(afterBk.tree, afterBk.cursor);
    ok('całka oznaczona: ⌫ na pustym "to" cofa do "from" i zachowuje poprawny \\int',
        FT.findSlot(afterBk.tree, afterBk.cursor.slotId).name === 'from' &&
        texAfterBk.includes('\\int_{') && texAfterBk.includes('\\square'),
        { slot: FT.findSlot(afterBk.tree, afterBk.cursor.slotId)?.name, tex: texAfterBk });

    // Całka nieoznaczona
    let indef = FT.insertNode(FT.createState(), 'integral', { definite: false });
    indef = FT.insertText(indef, '2x');
    ok('całka nieoznaczona: toExpr = "całka 2x dx"', FT.toExpr(indef.tree) === 'całka 2x dx', FT.toExpr(indef.tree));
}

// ── 3. Pochodna zwykła, n-tego rzędu (w tym > 6 i pusty □) oraz w punkcie ────
{
    // Pusty rząd d^□/dx^□ □
    let sEmpty = FT.insertNode(FT.createState(), 'deriv', { hasOrder: true });
    const texE = FT.toLatex(sEmpty.tree, sEmpty.cursor);
    ok('pochodna n-tego rzędu z pustym □: poprawny LaTeX z \\frac i \\square',
        texE.includes('\\frac{') && texE.includes('\\square'),
        texE);
    ok('pochodna n-tego rzędu z pustym □: toExpr zawiera d^□/dx^□',
        FT.toExpr(sEmpty.tree) === 'd^□/dx^□ □',
        FT.toExpr(sEmpty.tree));

    // d^3/dx^3 x^4
    let s3 = FT.insertNode(FT.createState(), 'deriv', { hasOrder: true });
    s3 = FT.insertChar(s3, '3');
    s3 = FT.nextPlaceholder(s3); // skacze na puste body (var już ma 'x')
    s3 = FT.insertChar(s3, 'x');
    s3 = FT.insertNode(s3, 'pow');
    s3 = FT.insertChar(s3, '4');
    ok('d^3/dx^3 x^4: toExpr poprawny', FT.toExpr(s3.tree) === 'd^3/dx^3 x^(4)', FT.toExpr(s3.tree));

    // Rząd > 6 (np. 10) bez sztucznego limitu!
    let s10 = FT.insertNode(FT.createState(), 'deriv', { hasOrder: true });
    s10 = FT.insertText(s10, '10');
    s10 = FT.nextPlaceholder(s10);
    s10 = FT.insertChar(s10, 'x');
    ok('pochodna rzędu 10 (bez limitu > 6): działa i ma poprawny LaTeX + toExpr',
        FT.toExpr(s10.tree) === 'd^10/dx^10 x' && FT.toLatex(s10.tree).includes('^{'),
        { expr: FT.toExpr(s10.tree), tex: FT.toLatex(s10.tree) });

    // Pochodna w punkcie d/dx x^2 |_(x=3)
    let sAt = FT.insertNode(FT.createState(), 'deriv', { hasAt: true });
    sAt = FT.insertChar(sAt, 'x');
    sAt = FT.insertNode(sAt, 'pow');
    sAt = FT.insertChar(sAt, '2');
    sAt = FT.nextPlaceholder(sAt); // przechodzi do slotu `at`
    ok('pochodna w punkcie: Tab trafia do slotu "at"',
        FT.findSlot(sAt.tree, sAt.cursor.slotId).name === 'at',
        sAt.cursor);
    sAt = FT.insertChar(sAt, '3');
    ok('pochodna w punkcie: toExpr = "d/dx x^(2) w x=3"',
        FT.toExpr(sAt.tree) === 'd/dx x^(2) w x=3',
        FT.toExpr(sAt.tree));
    ok('pochodna w punkcie: toLatex zawiera \\right|_{',
        FT.toLatex(sAt.tree).includes('\\right|_{'),
        FT.toLatex(sAt.tree));
}

// ── 4. Suma Σ i iloczyn ∏ (edycja k, ↑/↓, ⌫ bez psucia wzoru) ───────────────
{
    let st = FT.insertNode(FT.createState(), 'sum');
    const sumNode = st.tree.root.items[0];
    ok('Σ: startuje w slocie "from" (bo "var" ma domyślne k)',
        FT.findSlot(st.tree, st.cursor.slotId).name === 'from',
        st.cursor);

    // Edycja zmiennej k → i
    st = FT.moveLeft(st); // wchodzi na koniec slotu `var` (za 'k')
    ok('Σ: ← z from wchodzi w edytowalną zmienną "var"',
        FT.findSlot(st.tree, st.cursor.slotId).name === 'var' && st.cursor.index === 1,
        st.cursor);
    st = FT.backspace(st);
    st = FT.insertChar(st, 'i');
    st = FT.moveRight(st); // do `from`
    st = FT.insertChar(st, '1');
    st = FT.moveUp(st); // z `from` ↑ do `to`!
    ok('Σ: ↑ z from trafia w to', FT.findSlot(st.tree, st.cursor.slotId).name === 'to', st.cursor);
    st = FT.insertText(st, '10');
    st = FT.moveRight(st); // do `body`
    st = FT.insertChar(st, 'i');
    st = FT.insertNode(st, 'pow');
    st = FT.insertChar(st, '2');
    ok('Σ(i=1..10) i^2: toExpr poprawny', FT.toExpr(st.tree) === 'Σ(i=1..10) i^(2)', FT.toExpr(st.tree));

    // Backspace na pustym `to` gdy `from` ma `1` NIE rozwala Σ do zepsutego tekstu
    let s2 = FT.insertNode(FT.createState(), 'sum');
    s2 = FT.insertChar(s2, '1');
    s2 = FT.moveRight(s2); // pusty `to`
    const afterBk = FT.backspace(s2);
    ok('Σ: ⌫ na pustym "to" cofa do "from", zachowuje \\sum_{',
        FT.findSlot(afterBk.tree, afterBk.cursor.slotId).name === 'from' &&
        FT.toLatex(afterBk.tree).includes('\\sum_{'),
        { slot: FT.findSlot(afterBk.tree, afterBk.cursor.slotId)?.name, tex: FT.toLatex(afterBk.tree) });

    // Iloczyn ∏
    let pr = FT.insertNode(FT.createState(), 'prod');
    pr = FT.insertChar(pr, '1');
    pr = FT.moveRight(pr);
    pr = FT.insertChar(pr, '5');
    pr = FT.moveRight(pr);
    pr = FT.insertChar(pr, 'k');
    ok('∏(k=1..5) k: toExpr i toLatex (\\prod_)',
        FT.toExpr(pr.tree) === '∏(k=1..5) k' && FT.toLatex(pr.tree).includes('\\prod_{'),
        { expr: FT.toExpr(pr.tree), tex: FT.toLatex(pr.tree) });
}

// ── 5. Granica lim (wejście ← w cel po wypełnieniu, 2+, ∞, -∞, ułamek 1/2) ──
{
    let st = FT.insertNode(FT.createState(), 'lim');
    ok('lim: startowy kursor w "target"', FT.findSlot(st.tree, st.cursor.slotId).name === 'target', st.cursor);
    st = FT.insertText(st, '2+');
    st = FT.moveRight(st); // → body
    st = FT.insertNode(st, 'paren');
    st = FT.insertChar(st, '1');
    st = FT.insertNode(st, 'frac');
    st = FT.insertChar(st, 'x');
    ok('lim x→2+ ((1)/(x)): toExpr zawiera "lim x→2+"',
        FT.toExpr(st.tree).startsWith('lim x→2+ '),
        FT.toExpr(st.tree));

    // Po wypełnieniu `body`, wielokrotne ← musi wejść z powrotem w `target` ("2+") i `var` ("x")!
    let cur = st;
    const reached = new Set();
    for (let i = 0; i < 20; i++) {
        cur = FT.moveLeft(cur);
        const sl = FT.findSlot(cur.tree, cur.cursor.slotId);
        if (sl) reached.add(sl.name);
    }
    ok('lim x→2+ (1/x): po wypełnieniu można wrócić ← do "target" i "var"',
        reached.has('target') && reached.has('var'),
        Array.from(reached));

    // Ułamek w celu granicy: lim x→(1/2) x
    let sFrac = FT.insertNode(FT.createState(), 'lim');
    sFrac = FT.insertChar(sFrac, '1');
    sFrac = FT.insertNode(sFrac, 'frac');
    sFrac = FT.insertChar(sFrac, '2');
    sFrac = FT.moveRight(sFrac); // wyjście z frac do target
    sFrac = FT.moveRight(sFrac); // → body
    sFrac = FT.insertChar(sFrac, 'x');
    ok('lim z ułamkiem w celu: toLatex zawiera \\frac wewnątrz \\lim_{...}',
        FT.toLatex(sFrac.tree).includes('\\lim_{') && FT.toLatex(sFrac.tree).includes('\\frac{'),
        FT.toLatex(sFrac.tree));
    ok('lim z ułamkiem w celu: toExpr = "lim x→1/2 x"',
        FT.toExpr(sFrac.tree) === 'lim x→1/2 x',
        FT.toExpr(sFrac.tree));

    // Cel ∞ i -∞
    let sInf = FT.insertNode(FT.createState(), 'lim', { var: 'x', target: '-∞' });
    sInf = FT.insertChar(sInf, 'x');
    ok('lim x→-∞ x: toExpr i toLatex z \\infty',
        FT.toExpr(sInf.tree) === 'lim x→-∞ x' && FT.toLatex(sInf.tree).includes('\\infty'),
        { expr: FT.toExpr(sInf.tree), tex: FT.toLatex(sInf.tree) });
}

// ── 6. log_(1/2)(8) i log_(x+1)(8) (ułamek i wyrażenie w podstawie!) ─────────
{
    let s1 = FT.insertNode(FT.createState(), 'logb');
    s1 = FT.insertChar(s1, '1');
    s1 = FT.insertNode(s1, 'frac');
    s1 = FT.insertChar(s1, '2');
    s1 = FT.moveRight(s1); // wyjście z frac
    s1 = FT.moveRight(s1); // → arg
    s1 = FT.insertChar(s1, '8');
    ok('log_(1/2)(8): toExpr = "log_(1/2)(8)"', FT.toExpr(s1.tree) === 'log_(1/2)(8)', FT.toExpr(s1.tree));
    ok('log_(1/2)(8): toLatex ma \\log_{ z \\frac wewnątrz',
        FT.toLatex(s1.tree).includes('\\log_{') && FT.toLatex(s1.tree).includes('\\frac{'),
        FT.toLatex(s1.tree));

    let s2 = FT.insertNode(FT.createState(), 'logb');
    s2 = FT.insertText(s2, 'x+1');
    s2 = FT.moveRight(s2);
    s2 = FT.insertChar(s2, '8');
    ok('log_(x+1)(8): toExpr = "log_(x+1)(8)"', FT.toExpr(s2.tree) === 'log_(x+1)(8)', FT.toExpr(s2.tree));
    ok('log_(x+1)(8): toLatex ma \\log_{ bez błędów',
        FT.toLatex(s2.tree).includes('\\log_{'),
        FT.toLatex(s2.tree));
}

// ── 7. Pierwiastek n-tego stopnia z wyrażeniem w stopniu (NIGDY zwykłe pow!) ─
{
    let st = FT.insertNode(FT.createState(), 'nroot');
    st = FT.insertText(st, 'n+1');
    st = FT.moveRight(st); // → rad
    st = FT.insertChar(st, 'x');
    ok('nroot(n+1, x): toExpr = "(x)^(1/(n+1))"', FT.toExpr(st.tree) === '(x)^(1/(n+1))', FT.toExpr(st.tree));
    ok('nroot(n+1, x): toLatex ma \\sqrt[...]{...}',
        FT.toLatex(st.tree).includes('\\sqrt[') && FT.toLatex(st.tree).includes(']{'),
        FT.toLatex(st.tree));

    const parsed = FT.fromExpr('(x)^(1/(n+1))');
    ok('fromExpr("(x)^(1/(n+1))") zostaje klockiem nroot (NIE pow!)',
        !!parsed && parsed.root.items.length === 1 && parsed.root.items[0].kind === 'nroot',
        parsed && parsed.root.items[0]);
    ok('fromExpr("(x)^(1/(n+1))") → toExpr round-trip',
        !!parsed && FT.toExpr(parsed) === '(x)^(1/(n+1))',
        parsed && FT.toExpr(parsed));

    // Odróżnienie 2^((1)/(2)) (zwykła potęga z ułamkiem!) od nroot
    const powFrac = FT.fromExpr('2^((1)/(2))');
    ok('fromExpr("2^((1)/(2))") zostaje pow z frac w wykładniku (NIE nroot!)',
        !!powFrac && powFrac.root.items[0].kind === 'pow' &&
        powFrac.root.items[0].slots[1].items[0].kind === 'frac',
        powFrac && powFrac.root.items[0]);
}

// ── 8. Kompozycyjność / dowolne zagnieżdżenia ────────────────────────────────
{
    // 1 + lim x→0 sin(x)/x
    let c1 = FT.insertText(FT.createState(), '1+');
    c1 = FT.insertNode(c1, 'lim', { var: 'x', target: '0' });
    c1 = FT.insertNode(c1, 'fn', { name: 'sin' });
    c1 = FT.insertChar(c1, 'x');
    c1 = FT.moveRight(c1);
    c1 = FT.insertNode(c1, 'frac');
    c1 = FT.insertChar(c1, 'x');
    ok('kompozycja "1 + lim ...": toLatex i toExpr poprawne',
        FT.toLatex(c1.tree).includes('\\lim_{') && FT.toExpr(c1.tree) === '1+lim x→0 (sin(x))/(x)',
        { expr: FT.toExpr(c1.tree), tex: FT.toLatex(c1.tree) });

    // 1 + Σ(k=1..5) k^2
    let c2 = FT.insertText(FT.createState(), '1+');
    c2 = FT.insertNode(c2, 'sum');
    c2 = FT.insertChar(c2, '1');
    c2 = FT.moveRight(c2);
    c2 = FT.insertChar(c2, '5');
    c2 = FT.moveRight(c2);
    c2 = FT.insertChar(c2, 'k');
    c2 = FT.insertNode(c2, 'pow');
    c2 = FT.insertChar(c2, '2');
    ok('kompozycja "1 + Σ ...": toExpr = "1+Σ(k=1..5) k^(2)"',
        FT.toExpr(c2.tree) === '1+Σ(k=1..5) k^(2)',
        FT.toExpr(c2.tree));

    // Całka w całce
    let c3 = FT.insertNode(FT.createState(), 'integral', { definite: true });
    c3 = FT.insertChar(c3, '0');
    c3 = FT.moveRight(c3);
    c3 = FT.insertChar(c3, '1');
    c3 = FT.moveRight(c3); // body zewnętrznej całki
    c3 = FT.insertNode(c3, 'integral', { definite: true });
    c3 = FT.insertChar(c3, '0');
    c3 = FT.moveRight(c3);
    c3 = FT.insertChar(c3, 'x');
    c3 = FT.moveRight(c3);
    c3 = FT.insertChar(c3, 't');
    c3 = FT.moveRight(c3);
    c3 = FT.backspace(c3); // usuń domyślne 'x' w wewnętrznym var
    c3 = FT.insertChar(c3, 't');
    const c3Tex = FT.toLatex(c3.tree);
    ok('kompozycja całka w całce: 2x \\int_{ w LaTeX i pełne lustro →/←',
        (c3Tex.match(/\\int_\{/g) || []).length === 2 &&
        JSON.stringify(walkRightAll(c3.tree).map(cursorKey)) === JSON.stringify(walkLeftAll(c3.tree).reverse().map(cursorKey)),
        c3Tex);

    // Ułamek w całce
    let c4 = FT.insertNode(FT.createState(), 'integral', { definite: true });
    c4 = FT.insertChar(c4, '1');
    c4 = FT.moveRight(c4);
    c4 = FT.insertChar(c4, 'e');
    c4 = FT.moveRight(c4);
    c4 = FT.insertChar(c4, '1');
    c4 = FT.insertNode(c4, 'frac');
    c4 = FT.insertChar(c4, 'x');
    ok('kompozycja ułamek w całce: toExpr = "całka (1)/(x) dx od 1 do e"',
        FT.toExpr(c4.tree) === 'całka (1)/(x) dx od 1 do e',
        FT.toExpr(c4.tree));

    // 2 * d/dx x^2
    let c5 = FT.insertText(FT.createState(), '2*');
    c5 = FT.insertNode(c5, 'deriv');
    c5 = FT.insertChar(c5, 'x');
    c5 = FT.insertNode(c5, 'pow');
    c5 = FT.insertChar(c5, '2');
    ok('kompozycja 2 * d/dx x^2: toExpr = "2*d/dx x^(2)"',
        FT.toExpr(c5.tree) === '2*d/dx x^(2)',
        FT.toExpr(c5.tree));

    // Nawigacja pionowa z zagnieżdżonego √ w liczniku ułamka ↓ → mianownik
    let c6 = FT.insertNode(FT.createState(), 'frac');
    const frac6 = c6.tree.root.items[0];
    c6 = FT.insertNode(c6, 'sqrt');
    c6 = FT.insertChar(c6, 'x');
    const dn = FT.moveDown(c6);
    ok('zagnieżdżenie: ↓ ze środka √ w liczniku skacze do mianownika ułamka',
        dn.cursor.slotId === frac6.slots[1].id,
        dn.cursor);
}

// ── 9. Stabilność node.id dla FormulaFlow + niemutowalność + undo/redo ───────
{
    let st = FT.insertNode(FT.createState(), 'frac');
    st = FT.insertChar(st, '1');
    st = FT.moveRight(st); // w `den`
    st = FT.insertChar(st, '2');
    st = FT.moveRight(st); // za ułamkiem
    st = FT.insertChar(st, '+');
    st = FT.insertNode(st, 'sqrt');
    st = FT.insertChar(st, 'x');

    const beforeTree = st.tree;
    const fracBefore = beforeTree.root.items[0];
    const sqrtBefore = beforeTree.root.items[2];
    const numAtomId = fracBefore.slots[0].items[0].id;
    const denAtomId = fracBefore.slots[1].items[0].id;
    const sqrtId = sqrtBefore.id;
    const fracId = fracBefore.id;

    // Edytuj sąsiedni slot (dopisz '+1' pod pierwiastkiem)
    const edited = FT.insertText(st, '+1');
    ok('stabilność ID: pierwotne drzewo nie zostało zmutowane',
        beforeTree.root.items[2].slots[0].items.length === 1 &&
        edited.tree.root.items[2].slots[0].items.length === 3);
    ok('stabilność ID: frac i jego dzieci zachowują dokładnie te same ID',
        edited.tree.root.items[0].id === fracId &&
        edited.tree.root.items[0].slots[0].items[0].id === numAtomId &&
        edited.tree.root.items[0].slots[1].items[0].id === denAtomId,
        { fracId, numAtomId, denAtomId });
    ok('stabilność ID: modyfikowany klocek sqrt zachowuje swoje ID',
        edited.tree.root.items[2].id === sqrtId &&
        edited.tree.root.items[2].slots[0].id === sqrtBefore.slots[0].id);
    ok('stabilność ID: wszystkie ID w drzewie są unikalne',
        allIds(edited.tree).size >= 9);

    // Wciągnięcie atomu do frac zachowuje ID tego atomu!
    let w = FT.insertChar(FT.createState(), '7');
    const atom7Id = w.tree.root.items[0].id;
    w = FT.insertNode(w, 'frac');
    ok('wrapPrev zachowuje ID wciągniętego atomu "7"',
        w.tree.root.items[0].slots[0].items[0].id === atom7Id);

    // Undo / redo przywraca dokładnie poprzednie ID
    const undone = FT.undo(edited);
    ok('undo przywraca stan sprzed "+1" z zachowaniem ID',
        FT.toExpr(undone.tree) === FT.toExpr(beforeTree) &&
        findNodeById(undone.tree, sqrtId) !== null);
    const redone = FT.redo(undone);
    ok('redo przywraca "+1" z zachowaniem ID',
        FT.toExpr(redone.tree) === FT.toExpr(edited.tree) &&
        findNodeById(redone.tree, sqrtId) !== null);
}

// ── 10. Układ równań (rows) i dokładanie argumentów (newRow) ─────────────────
{
    let st = FT.insertText(FT.createState(), 'x+y=5');
    st = FT.newRow(st); // zamienia root na rows z 2 wierszami!
    ok('newRow w root tworzy klocek rows z 2 wierszami',
        st.tree.root.items.length === 1 &&
        st.tree.root.items[0].kind === 'rows' &&
        st.tree.root.items[0].slots.length === 2,
        st.tree.root.items);
    st = FT.insertText(st, 'x-y=1');
    ok('rows: toExpr = "x+y=5; x-y=1"', FT.toExpr(st.tree) === 'x+y=5; x-y=1', FT.toExpr(st.tree));

    // Trzeci wiersz i usunięcie pustego 3. wiersza przez ⌫
    st = FT.newRow(st);
    ok('newRow w rows dodaje 3. wiersz', st.tree.root.items[0].slots.length === 3);
    st = FT.backspace(st);
    ok('⌫ na pustym 3. wierszu usuwa go czysto (zostają 2 wiersze)',
        st.tree.root.items[0].slots.length === 2 && FT.toExpr(st.tree) === 'x+y=5; x-y=1',
        FT.toExpr(st.tree));

    // Nawigacja ↑ / ↓ między wierszami
    const r0 = st.tree.root.items[0].slots[0];
    const r1 = st.tree.root.items[0].slots[1];
    ok('rows: ↑ z 2. wiersza trafia do 1.', FT.moveUp(st).cursor.slotId === r0.id);
    ok('rows: ↓ z 1. wiersza trafia do 2.',
        FT.moveDown(FT.createState(st.tree, { slotId: r0.id, index: 0 })).cursor.slotId === r1.id);

    // newRow w funkcji wieloargumentowej (mediana / nwd) dokłada kolejny slot argumentu
    let fnSt = FT.insertNode(FT.createState(), 'fn', { name: 'nwd', args: 2 });
    fnSt = FT.insertText(fnSt, '12');
    fnSt = FT.moveRight(fnSt);
    fnSt = FT.insertText(fnSt, '18');
    fnSt = FT.newRow(fnSt);
    fnSt = FT.insertText(fnSt, '24');
    ok('newRow w fn(nwd) dokłada 3. argument → "nwd(12; 18; 24)"',
        FT.toExpr(fnSt.tree) === 'nwd(12; 18; 24)',
        FT.toExpr(fnSt.tree));
}

// ── 11. fromExpr → toExpr round-trip + fallback null dla NL ──────────────────
{
    const ROUND_TRIPS = [
        ['(1)/(2)', '(1)/(2)'],
        ['(2x+1)/(x-3)', '(2x+1)/(x-3)'],
        ['x^(2)+3x-5', 'x^(2)+3x-5'],
        ['sqrt(x+1)', 'sqrt(x+1)'],
        ['(x)^(1/(n+1))', '(x)^(1/(n+1))'],
        ['(8)^(1/(3))', '(8)^(1/(3))'],
        ['abs(x-2)', 'abs(x-2)'],
        ['log_2(8)', 'log_2(8)'],
        ['log_(1/2)(8)', 'log_(1/2)(8)'],
        ['log_(x+1)(8)', 'log_(x+1)(8)'],
        ['sin(x)+cos(x)', 'sin(x)+cos(x)'],
        ['lim x→2+ (1)/(x)', 'lim x→2+ (1)/(x)'],
        ['lim x→(1/2) x', 'lim x→1/2 x'],
        ['lim x→∞ (2x+1)/(x+3)', 'lim x→∞ (2x+1)/(x+3)'],
        ['d/dx x^(2)', 'd/dx x^(2)'],
        ['d^3/dx^3 x^(4)', 'd^3/dx^3 x^(4)'],
        ['d/dx x^(2) w x=3', 'd/dx x^(2) w x=3'],
        ['całka x^(2) dx od 0 do 1', 'całka x^(2) dx od 0 do 1'],
        ['całka 2x dx', 'całka 2x dx'],
        ['Σ(k=1..10) k^(2)', 'Σ(k=1..10) k^(2)'],
        ['∏(k=1..5) k', '∏(k=1..5) k'],
        ['C(5; 2)', 'C(5; 2)'],
        ['2 1/2', '2 1/2'],
        ['x+y=5; x-y=1', 'x+y=5; x-y=1'],
        ['rozwiąż x+1=3', 'rozwiąż x+1=3'],
        ['uprość (x+1)^(2)-x^(2)', 'uprość (x+1)^(2)-x^(2)'],
        ['1+lim x→0 (sin(x))/(x)', '1+lim x→0 (sin(x))/(x)'],
        ['1+Σ(k=1..5) k^(2)', '1+Σ(k=1..5) k^(2)'],
        ['2*d/dx x^(2)', '2*d/dx x^(2)'],
        ['(□)/(□)', '(□)/(□)'],
        ['d^□/dx^□ □', 'd^□/dx^□ □'],
        ['Σ(k=□..□) □', 'Σ(k=□..□) □'],
        ['1/x^2', '(1)/(x^(2))'],
        ['1/sqrt(x)', '(1)/(sqrt(x))'],
        ['2^sin(x)', '2^(sin(x))'],
        ['log_((1)/(2))(8)', 'log_(1/2)(8)'],
        ['log_(2/(x+1))(8)', 'log_((2)/(x+1))(8)'],
        ['lim x→((1)/(2)) x', 'lim x→1/2 x'],
        ['całka (całka t dt od 0 do x) dx od 0 do 1', 'całka (całka t dt od 0 do x) dx od 0 do 1'],
        ['pochodna rzędu 3 z x^4', 'd^3/dx^3 x^(4)'],
        ['pochodna x^2 w x=3', 'd/dx x^(2) w x=3'],
        ['(x^2)′', '(x^(2))′'],
        ['styczna x^2 w x=1', 'styczna x^(2) w x=1'],
        ['pole pod x^2 od 0 do 3', 'pole pod x^(2) od 0 do 3'],
    ];

    for (const [input, expected] of ROUND_TRIPS) {
        const tree = FT.fromExpr(input);
        ok(`fromExpr("${input}") parsuje się`, !!tree, input);
        if (!tree) continue;
        const out = FT.toExpr(tree);
        ok(`round-trip "${input}" → "${expected}"`, out === expected, out);
        const tex = FT.toLatex(tree);
        ok(`fromExpr("${input}") daje niepusty toLatex()`, typeof tex === 'string' && tex.length > 0, tex);
    }

    // Uczciwy fallback null dla zdań języka naturalnego
    const NL_CASES = [
        '450 eur na pln',
        'brutto 1000',
        'netto 5000 vat 23%',
        'pogoda Warszawa',
        '12:30 + 45 min',
        '5 kg na lb',
        '100 usd na eur',
        'kurs euro dzisiaj',
        'rabat 20% od 350',
        '(2+3', // niedomknięty nawias
    ];
    for (const nl of NL_CASES) {
        const res = FT.fromExpr(nl);
        ok(`fromExpr("${nl}") zwraca null (zdanie NL / błędna składnia)`, res === null, res);
    }
}

// ── 12. Szybki test integracyjny z prawdziwym silnikiem obliczeń ─────────────
{
    const { api } = require('./_bootstrap');
    const evals = [
        ['(1)/(2)', 0.5],
        ['log_(1/2)(8)', -3],
        ['(8)^(1/(3))', 2],
        ['całka x^(2) dx od 0 do 1', '1/3'],
        ['Σ(k=1..10) k^(2)', 385],
        ['d^3/dx^3 x^(4)', 'f‴(x) = 24x'],
        ['d/dx x^(2) w x=3', 'f′(3) = 6'],
        ['lim x→(1/2) x', '1/2'],
        ['C(5; 2)', 10],
        ['2 1/2', 2.5],
        ['x+y=5; x-y=1', 'x = 3, y = 2'],
    ];
    for (const [raw, want] of evals) {
        const t = FT.fromExpr(raw);
        const expr = t ? FT.toExpr(t) : null;
        const r = expr ? api.evalCalcExpression(expr) : null;
        const got = r ? (typeof want === 'number' ? r.value : r.text) : null;
        const match = typeof want === 'number'
            ? (typeof got === 'number' && Math.abs(got - want) < 1e-9)
            : got === want;
        ok(`silnik liczy fromExpr→toExpr("${raw}") = ${want}`, match, { expr, got });
    }
}

// ── 13. Tab / Shift+Tab (nextPlaceholder / prevPlaceholder) + znaczniki toLatex
{
    let st = FT.insertNode(FT.createState(), 'frac');
    const frac = st.tree.root.items[0];
    st = FT.createState(st.tree, { slotId: st.tree.root.id, index: 1 });
    st = FT.insertChar(st, '+');
    st = FT.insertNode(st, 'integral', { definite: true });
    const integ = st.tree.root.items[2];
    // Puste sloty w kolejności wizualnej: frac.num, frac.den, integ.from, integ.to, integ.body
    const expectedIds = [frac.slots[0].id, frac.slots[1].id, integ.slots[0].id, integ.slots[1].id, integ.slots[2].id];

    let cur = FT.createState(st.tree, { slotId: st.tree.root.id, index: 0 });
    const fwd = [];
    for (let i = 0; i < expectedIds.length; i++) {
        cur = FT.nextPlaceholder(cur);
        fwd.push(cur.cursor.slotId);
    }
    ok('nextPlaceholder odwiedza wszystkie puste sloty w kolejności wizualnej',
        JSON.stringify(fwd) === JSON.stringify(expectedIds), { fwd, expectedIds });

    // Wrap-around na początku
    const wrapped = FT.nextPlaceholder(cur);
    ok('nextPlaceholder zawija się na pierwszy pusty slot', wrapped.cursor.slotId === expectedIds[0]);

    // prevPlaceholder cofa z powrotem na ostatni pusty slot
    const prevWrap = FT.prevPlaceholder(wrapped);
    ok('prevPlaceholder zawija się z 1. slotu na ostatni pusty slot', prevWrap.cursor.slotId === expectedIds[expectedIds.length - 1]);

    // Znaczniki toLatex: aktywny pusty slot ma calc-slot--active, nieaktywny nie
    const texActive = FT.toLatex(st.tree, { slotId: frac.slots[0].id, index: 0 });
    ok('toLatex: aktywny pusty slot dostaje calc-slot--active',
        texActive.includes('id=' + frac.slots[0].id + '}{\\htmlClass{calc-slot calc-slot--active}{\\square}}'),
        texActive);

    // Znacznik karetki w niepustym slocie + opcja caret: false
    let txtSt = FT.insertText(FT.createState(), '12');
    const texCaret = FT.toLatex(txtSt.tree, { slotId: txtSt.tree.root.id, index: 1 });
    const texNoCaret = FT.toLatex(txtSt.tree, { slotId: txtSt.tree.root.id, index: 1 }, { caret: false });
    ok('toLatex: wstawia \\htmlData{caret=1}{} na pozycji kursora i ukrywa przy caret:false',
        texCaret.includes('\\htmlData{caret=1}{}') && !texNoCaret.includes('caret=1'),
        { texCaret, texNoCaret });
    ok('toLatex: puste drzewo nigdy nie zwraca null', FT.toLatex(FT.createTree()) === '');

    // Sprawdzenie priorytetu 1/x^2 (frac, nie pow!) i zagnieżdżonej całki w fromExpr
    const fPow = FT.fromExpr('1/x^2');
    ok('fromExpr("1/x^2") buduje frac(1, pow(x, 2)), nie pow(frac(1, x), 2)',
        !!fPow && fPow.root.items[0].kind === 'frac' && fPow.root.items[0].slots[1].items[0].kind === 'pow',
        fPow && fPow.root.items[0]);

    const nestInt = FT.fromExpr('całka (całka t dt od 0 do x) dx od 0 do 1');
    ok('fromExpr zagnieżdżonej całki rozpoznaje obie całki oznaczone',
        !!nestInt && nestInt.root.items[0].kind === 'integral' &&
        nestInt.root.items[0].slots[2].items[0].kind === 'paren' &&
        nestInt.root.items[0].slots[2].items[0].slots[0].items[0].kind === 'integral',
        nestInt && nestInt.root.items[0]);
}

// ── 14. Backspace z KAŻDEGO punktu kursora w wypełnionym klocku nigdy nie psuje drzewa ─
{
    let broken = null;
    for (const [kind, opts] of ALL_KINDS) {
        let st = FT.insertNode(FT.createState(), kind, opts);
        const block = st.tree.root.items[0];
        for (const sl of block.slots) {
            if (sl.items.length === 0) {
                st = FT.insertText(FT.createState(st.tree, { slotId: sl.id, index: 0 }), sl.name === 'var' ? 'x' : '3');
            }
        }
        const stops = walkRightAll(st.tree);
        for (const c of stops) {
            let cur = FT.createState(FT.cloneTree(st.tree), c);
            for (let step = 0; step < 30; step++) {
                const next = FT.backspace(cur);
                const t = FT.toLatex(next.tree, next.cursor);
                if (typeof t !== 'string') { broken = { kind, stop: c, step, t }; break; }
                if (cursorKey(next.cursor) === cursorKey(cur.cursor) && FT.toExpr(next.tree) === FT.toExpr(cur.tree)) break;
                cur = next;
            }
            if (broken) break;
        }
        if (broken) break;
    }
    ok('backspace z KAŻDEGO przystanku wszystkich 18 klocków nigdy nie rzuca ani nie psuje toLatex()', broken === null, broken);
}

// ── 15. Mostek UI (Krok 2): mapowanie kursora, reconcileIds, grupowanie cyfr, duch operatora, warianty klawiszy ─
{
    // 15a. cursorToRange ↔ cursorFromRange (dwustronna synchronizacja z #calcExpr)
    let st = FT.insertNode(FT.createState(), 'frac');
    const fr = st.tree.root.items[0];
    ok('cursorToRange: puste num w (□)/(□) → [1, 2]',
        JSON.stringify(FT.cursorToRange(st.tree, st.cursor)) === JSON.stringify({ start: 1, end: 2 }),
        FT.cursorToRange(st.tree, st.cursor));
    st = FT.moveRight(st);
    ok('cursorToRange: puste den w (□)/(□) → [5, 6]',
        JSON.stringify(FT.cursorToRange(st.tree, st.cursor)) === JSON.stringify({ start: 5, end: 6 }),
        FT.cursorToRange(st.tree, st.cursor));
    const backNum = FT.cursorFromRange(st.tree, 1, 2);
    ok('cursorFromRange(1, 2) na (□)/(□) wraca do slotu num',
        !!backNum && backNum.slotId === fr.slots[0].id && backNum.index === 0, backNum);
    const backDen = FT.cursorFromRange(st.tree, 5, 6);
    ok('cursorFromRange(5, 6) na (□)/(□) wraca do slotu den',
        !!backDen && backDen.slotId === fr.slots[1].id && backDen.index === 0, backDen);

    const t23 = FT.fromExpr('(2)/(3)');
    const cNum0 = FT.cursorFromRange(t23, 1, 1);
    ok('cursorFromRange(1, 1) na (2)/(3) → slot num idx 0',
        !!cNum0 && FT.findSlot(t23, cNum0.slotId).name === 'num' && cNum0.index === 0, cNum0);
    const cDenEnd = FT.cursorFromRange(t23, 6, 6);
    ok('cursorFromRange(6, 6) na (2)/(3) → slot den idx 1',
        !!cDenEnd && FT.findSlot(t23, cDenEnd.slotId).name === 'den' && cDenEnd.index === 1, cDenEnd);

    // 15b. nextPlaceholder / prevPlaceholder z { wrap: false } (WCAG brak pułapki Tab)
    let tabSt = FT.insertNode(FT.createState(), 'frac');
    const tab2 = FT.nextPlaceholder(tabSt, { wrap: false });
    ok('nextPlaceholder(wrap:false) z num skacze do den', tab2 !== tabSt && FT.findSlot(tab2.tree, tab2.cursor.slotId).name === 'den');
    const tab3 = FT.nextPlaceholder(tab2, { wrap: false });
    ok('nextPlaceholder(wrap:false) z ostatniego □ nie zawija (zwraca ten sam stan)', tab3 === tab2);
    const prev1 = FT.prevPlaceholder(tabSt, { wrap: false });
    ok('prevPlaceholder(wrap:false) z pierwszego □ nie zawija', prev1 === tabSt);

    // 15c. Grupowanie cyfr w toLatex (12 → jeden span .ML__cmr z id pierwszej cyfry) + slot/scope
    let dSt = FT.insertNode(FT.createState(), 'sqrt');
    dSt = FT.insertText(dSt, '12');
    const d1Id = dSt.tree.root.items[0].slots[0].items[0].id;
    const dTex = FT.toLatex(dSt.tree, null, { caret: false });
    ok('toLatex grupuje kolejne cyfry "12" pod id pierwszej cyfry',
        dTex.includes('\\htmlData{id=' + d1Id + '}{12}'), dTex);
    ok('toLatex owija niepusty slot atrybutami slot=... i scope=...',
        dTex.includes('slot=' + dSt.tree.root.items[0].slots[0].id + ',scope=rad'), dTex);

    // 15d. Duch po urwanym operatorze binarnym (i brak ducha w celu granicy 2+)
    const ghostEq = FT.fromExpr('x^2-5x+6=');
    ok('toLatex dodaje calc-slot--ghost po urwanym "="',
        !!ghostEq && FT.toLatex(ghostEq, null, { caret: false }).includes('calc-slot--ghost'),
        ghostEq && FT.toLatex(ghostEq, null, { caret: false }));
    const ghostPlus = FT.fromExpr('sqrt(12+)');
    ok('toLatex dodaje calc-slot--ghost po "+" wewnątrz sqrt',
        !!ghostPlus && FT.toLatex(ghostPlus, null, { caret: false }).includes('calc-slot--ghost'),
        ghostPlus && FT.toLatex(ghostPlus, null, { caret: false }));
    const lim2Plus = FT.fromExpr('lim x→2+ (1)/(x)');
    ok('toLatex NIE dodaje calc-slot--ghost po "+" w celu granicy lim x→2+',
        !!lim2Plus && !FT.toLatex(lim2Plus, null, { caret: false }).includes('calc-slot--ghost'),
        lim2Plus && FT.toLatex(lim2Plus, null, { caret: false }));

    // 15e. Granica jednostronna z pustym celem: lim x→□+ □ i lim x→□- □
    const limR = FT.fromExpr('lim x→□+ □');
    ok('fromExpr("lim x→□+ □") parsuje się i zachowuje toExpr === "lim x→□+ □"',
        !!limR && FT.toExpr(limR) === 'lim x→□+ □', limR && FT.toExpr(limR));
    let limRSt = FT.insertTemplate(FT.createState(), 'lim x→□+ □');
    ok('insertTemplate("lim x→□+ □") stawia kursor w celu i wpisanie 2 daje "lim x→2+ □"',
        FT.toExpr(FT.insertChar(limRSt, '2').tree) === 'lim x→2+ □',
        FT.toExpr(FT.insertChar(limRSt, '2').tree));
    ok('lim x→□+ □ toLatex zawiera \\square^{+}',
        FT.toLatex(limRSt.tree, null, { caret: false }).includes('^{+}'),
        FT.toLatex(limRSt.tree, null, { caret: false }));

    // 15f. Pierwiastek ∛(□) zachowuje skrót ∛ w toExpr i przechodzi na nroot po zmianie stopnia
    const cbrtSt = FT.insertTemplate(FT.createState(), '∛(□)');
    ok('insertTemplate("∛(□)") daje toExpr === "∛(□)" i toLatex z \\sqrt[',
        FT.toExpr(cbrtSt.tree) === '∛(□)' && FT.toLatex(cbrtSt.tree, null, { caret: false }).includes('\\sqrt['),
        { expr: FT.toExpr(cbrtSt.tree), tex: FT.toLatex(cbrtSt.tree, null, { caret: false }) });

    // 15g. (1+2) + frac odpakowuje zewnętrzny nawias → (1+2)/(□); 2 + pow2 → kursor za potęgą
    let pFr = FT.fromExpr('(1+2)');
    let pFrSt = FT.createState(pFr, { slotId: pFr.root.id, index: pFr.root.items.length });
    pFrSt = FT.insertNode(pFrSt, 'frac');
    ok('(1+2) + frac → "(1+2)/(□)" bez podwójnych nawiasów',
        FT.toExpr(pFrSt.tree) === '(1+2)/(□)', FT.toExpr(pFrSt.tree));
    let pw2 = FT.insertChar(FT.createState(), '2');
    pw2 = FT.insertNode(pw2, 'pow', { exp: '2' });
    pw2 = FT.insertText(pw2, '+1');
    ok('2 + pow({exp:"2"}) stawia kursor za potęgą → "2^(2)+1"',
        FT.toExpr(pw2.tree) === '2^(2)+1', FT.toExpr(pw2.tree));

    // 15h. rows: ⌫ na początku NIEPUSTEGO 2. wiersza cofa kursor na koniec 1. wiersza bez sklejania
    const rTree = FT.fromExpr('x+y=3; x-y=1');
    const r1 = rTree.root.items[0].slots[1];
    const rBk1 = FT.backspace(FT.createState(rTree, { slotId: r1.id, index: 0 }));
    ok('rows: ⌫ na początku niepustego 2. wiersza nie skleja wierszy, cofa do 1.',
        FT.toExpr(rBk1.tree) === 'x+y=3; x-y=1' && rBk1.cursor.slotId === rTree.root.items[0].slots[0].id && rBk1.cursor.index === 5,
        { expr: FT.toExpr(rBk1.tree), cur: rBk1.cursor });
    const rBk2 = FT.backspace(rBk1);
    ok('rows: drugie ⌫ kasuje "3" z końca 1. wiersza → "x+y=; x-y=1"',
        FT.toExpr(rBk2.tree) === 'x+y=; x-y=1', FT.toExpr(rBk2.tree));

    // 15i. reconcileIds zachowuje id niezmienionych węzłów po odbudowie przez fromExpr
    const tOld = FT.fromExpr('1/(2+3)');
    const tNew = FT.reconcileIds(tOld, FT.fromExpr('1/(2+43)'));
    const oldFrac = tOld.root.items[0], newFrac = tNew.root.items[0];
    const old3 = oldFrac.slots[1].items[2], new3 = newFrac.slots[1].items[3];
    ok('reconcileIds zachowuje id ułamka i niezmienionej cyfry "3"',
        newFrac.id === oldFrac.id && new3.id === old3.id,
        { oldFrac: oldFrac.id, newFrac: newFrac.id, old3: old3.id, new3: new3.id });

    // 15j. Odrzucanie luźnych □ zmieszanych z tokenami w slocie (bezpieczny fallback)
    for (const raw of ['lim n→∞ □(n+2)']) {
        ok(`fromExpr("${raw}") zwraca null (mieszane □ w slocie → fallback)`, FT.fromExpr(raw) === null, FT.fromExpr(raw));
    }

    // 15k. toExprMap zachowuje pozycje slotu base w log_(1/2)(□) i target w lim x→1/2 □ (compactFrac)
    let logFr = FT.insertNode(FT.createState(), 'logb');
    logFr = FT.insertChar(logFr, '1');
    logFr = FT.insertNode(logFr, 'frac');
    logFr = FT.insertChar(logFr, '2');
    logFr = FT.moveRight(logFr); // wyjście z frac do base (index 1)
    const logBaseSp = FT.toExprMap(logFr.tree).slots[logFr.cursor.slotId];
    ok('toExprMap ma wpis dla base w log_(1/2)(□) po wyjściu z frac',
        !!logBaseSp && logBaseSp.offsets[1] === 'log_(1/2'.length, logBaseSp);
    logFr = FT.moveRight(logFr); // przejście do arg
    logFr = FT.insertChar(logFr, '8');
    ok('log_(1/2) → → 8 daje "log_(1/2)(8)"', FT.toExpr(logFr.tree) === 'log_(1/2)(8)', FT.toExpr(logFr.tree));
}

// ── 16. Krok 3: układ □=□; □=□, ciąg a_n=□, stopnie/minuty □°□′ i □°□′□″ + 100% szablonów Wzorów ─
{
    const { api } = require('./_bootstrap');
    const FK = require(path.join(__dirname, '..', 'js', 'formula-keys.js'));

    // 16a. Układ równań □=□; □=□
    let sys = FT.insertTemplate(FT.createState(), '□=□; □=□');
    ok('układ □=□; □=□: insertTemplate zwraca stan z klockiem rows(equations:true)',
        !!sys && sys.tree.root.items.length === 1 && sys.tree.root.items[0].kind === 'rows' &&
        sys.tree.root.items[0].meta.equations === true && sys.tree.root.items[0].slots.length === 4,
        sys && sys.tree.root.items[0]);
    if (sys) {
        ok('układ □=□; □=□: toExpr === "□=□; □=□"', FT.toExpr(sys.tree) === '□=□; □=□', FT.toExpr(sys.tree));
        const sysTex = FT.toLatex(sys.tree, sys.cursor);
        ok('układ □=□; □=□: toLatex ma calc-brace i calc-eqrel',
            sysTex.includes('calc-brace') && sysTex.includes('calc-eqrel') && sysTex.includes('calc-slot--active'),
            sysTex);
        // ⌫ na świeżym □=□; □=□ usuwa cały układ
        ok('układ □=□; □=□: ⌫ na świeżym usuwa do pustego', FT.isTreeEmpty(FT.backspace(sys).tree));

        // Wpisz x+y=5; x-y=1
        sys = FT.insertText(sys, 'x+y');
        sys = FT.moveRight(sys);
        sys = FT.insertChar(sys, '5');
        sys = FT.moveRight(sys);
        sys = FT.insertText(sys, 'x-y');
        sys = FT.moveRight(sys);
        sys = FT.insertChar(sys, '1');
        ok('układ wypełniony: toExpr === "x+y=5; x-y=1"', FT.toExpr(sys.tree) === 'x+y=5; x-y=1', FT.toExpr(sys.tree));
        const rSys = api.evalCalcExpression(FT.toExpr(sys.tree));
        ok('układ wypełniony: silnik liczy "x = 3, y = 2"', rSys && rSys.text === 'x = 3, y = 2', rSys);

        // Lustro →/← oraz nawigacja pionowa lhs0 ↔ lhs1, rhs0 ↔ rhs1
        ok('układ: moveRight i moveLeft to idealne lustro',
            JSON.stringify(walkRightAll(sys.tree).map(cursorKey)) === JSON.stringify(walkLeftAll(sys.tree).reverse().map(cursorKey)));
        const sb = sys.tree.root.items[0];
        ok('układ: ↓ z lhs0 trafia w lhs1',
            FT.moveDown(FT.createState(sys.tree, { slotId: sb.slots[0].id, index: 1 })).cursor.slotId === sb.slots[2].id);
        ok('układ: ↓ z rhs0 trafia w rhs1',
            FT.moveDown(FT.createState(sys.tree, { slotId: sb.slots[1].id, index: 1 })).cursor.slotId === sb.slots[3].id);
        ok('układ: ↑ z rhs1 trafia w rhs0',
            FT.moveUp(FT.createState(sys.tree, { slotId: sb.slots[3].id, index: 1 })).cursor.slotId === sb.slots[1].id);

        // newRow dokłada 3. równanie □=□, a ⌫ usuwa pusty 3. wiersz
        let sys3 = FT.newRow(sys);
        ok('układ: newRow dokłada 3. równanie → "x+y=5; x-y=1; □=□"',
            FT.toExpr(sys3.tree) === 'x+y=5; x-y=1; □=□', FT.toExpr(sys3.tree));
        sys3 = FT.backspace(sys3);
        ok('układ: ⌫ na pustym 3. równaniu przywraca 2 równania',
            FT.toExpr(sys3.tree) === 'x+y=5; x-y=1', FT.toExpr(sys3.tree));

        // ⌫ z końca redukuje wypełniony układ do pustego bez uszkodzenia toLatex
        let bkSys = FT.createState(FT.cloneTree(sys.tree), { slotId: sys.tree.root.id, index: sys.tree.root.items.length });
        for (let step = 0; step < 30 && !FT.isTreeEmpty(bkSys.tree); step++) {
            bkSys = FT.backspace(bkSys);
            ok(`układ ⌫ krok ${step}: toLatex jest stringiem`, typeof FT.toLatex(bkSys.tree, bkSys.cursor) === 'string');
        }
        ok('układ: wielokrotne ⌫ z końca czyści drzewo do zera', FT.isTreeEmpty(bkSys.tree), FT.toExpr(bkSys.tree));
    }
    const sysPartial = FT.fromExpr('x+y=□; □=□');
    ok('fromExpr("x+y=□; □=□") → round-trip', !!sysPartial && FT.toExpr(sysPartial) === 'x+y=□; □=□', sysPartial && FT.toExpr(sysPartial));

    // 16b. Ciąg / indeks dolny a_n=□
    let seq = FT.insertTemplate(FT.createState(), 'a_n=□');
    ok('ciąg a_n=□: insertTemplate zwraca klocek seq z kursorem w body',
        !!seq && seq.tree.root.items.length === 1 && seq.tree.root.items[0].kind === 'seq' &&
        FT.findSlot(seq.tree, seq.cursor.slotId).name === 'body',
        seq && seq.tree.root.items[0]);
    if (seq) {
        ok('ciąg a_n=□: toExpr === "a_n=□"', FT.toExpr(seq.tree) === 'a_n=□', FT.toExpr(seq.tree));
        const seqTex = FT.toLatex(seq.tree, seq.cursor);
        ok('ciąg a_n=□: toLatex zawiera _{, calc-eqrel i calc-slot--active',
            seqTex.includes('_{') && seqTex.includes('calc-eqrel') && seqTex.includes('calc-slot--active'),
            seqTex);
        ok('ciąg a_n=□: ⌫ na świeżym usuwa cały szablon do ""', FT.isTreeEmpty(FT.backspace(seq).tree));

        // a_n=sqrt(□) + ⌫ przywraca a_n=□
        let seqSq = FT.insertNode(seq, 'sqrt');
        ok('ciąg a_n=sqrt(□) + ⌫ wraca do "a_n=□"',
            FT.toExpr(FT.backspace(seqSq).tree) === 'a_n=□', FT.toExpr(FT.backspace(seqSq).tree));

        // Wpisz 2n+1 → silnik liczy kolejne wyrazy
        seq = FT.insertText(seq, '2n+1');
        ok('ciąg a_n=2n+1: toExpr === "a_n=2n+1"', FT.toExpr(seq.tree) === 'a_n=2n+1', FT.toExpr(seq.tree));
        const rSeq = api.evalCalcExpression(FT.toExpr(seq.tree));
        ok('ciąg a_n=2n+1: silnik liczy wyrazy a₁..a₅',
            rSeq && rSeq.text === 'a₁ = 3, a₂ = 5, a₃ = 7, a₄ = 9, a₅ = 11', rSeq);

        // Edycja indeksu/nazwy: b_k=k^2
        const bkTree = FT.fromExpr('b_k=k^2');
        ok('fromExpr("b_k=k^2") buduje klocek seq i round-tripuje do "b_k=k^(2)"',
            !!bkTree && bkTree.root.items[0].kind === 'seq' && FT.toExpr(bkTree) === 'b_k=k^(2)',
            bkTree && FT.toExpr(bkTree));
    }

    // 16c. Stopnie i minuty □°□′ oraz stopnie/minuty/sekundy □°□′□″
    let dms = FT.insertTemplate(FT.createState(), '□°□′');
    ok('stopnie □°□′: insertTemplate zwraca klocek dms z 2 slotami',
        !!dms && dms.tree.root.items.length === 1 && dms.tree.root.items[0].kind === 'dms' &&
        dms.tree.root.items[0].slots.length === 2,
        dms && dms.tree.root.items[0]);
    if (dms) {
        ok('stopnie □°□′: toExpr === "□°□′"', FT.toExpr(dms.tree) === '□°□′', FT.toExpr(dms.tree));
        const dmsTex = FT.toLatex(dms.tree, dms.cursor);
        ok('stopnie □°□′: toLatex zawiera ^{\\circ} i ^{\\prime}',
            dmsTex.includes('^{\\circ}') && dmsTex.includes('^{\\prime}'), dmsTex);
        ok('stopnie □°□′: ⌫ na świeżym usuwa do ""', FT.isTreeEmpty(FT.backspace(dms).tree));

        // 30 + □°□′ wciąga 30 w deg (wrapPrev)
        let dmsWrap = FT.insertText(FT.createState(), '30');
        dmsWrap = FT.insertTemplate(dmsWrap, '□°□′');
        ok('30 + □°□′ → "30°□′" z kursorem w min',
            !!dmsWrap && FT.toExpr(dmsWrap.tree) === '30°□′' &&
            FT.findSlot(dmsWrap.tree, dmsWrap.cursor.slotId).name === 'min',
            dmsWrap && FT.toExpr(dmsWrap.tree));
        // ⌫ w pustym min cofa do deg bez niszczenia 30°□′
        const dmsBack = FT.backspace(dmsWrap);
        ok('30°□′: ⌫ w pustym min cofa do deg',
            FT.toExpr(dmsBack.tree) === '30°□′' && FT.findSlot(dmsBack.tree, dmsBack.cursor.slotId).name === 'deg',
            dmsBack && FT.toExpr(dmsBack.tree));

        // sin(29°60′) = 0.5
        let sAng = FT.insertNode(FT.createState(), 'fn', { name: 'sin' });
        sAng = FT.insertTemplate(sAng, '□°□′');
        sAng = FT.insertText(sAng, '29');
        sAng = FT.moveRight(sAng);
        sAng = FT.insertText(sAng, '60');
        ok('sin(29°60′): toExpr === "sin(29°60′)"', FT.toExpr(sAng.tree) === 'sin(29°60′)', FT.toExpr(sAng.tree));
        const rAng = api.evalCalcExpression(FT.toExpr(sAng.tree));
        ok('sin(29°60′): silnik liczy 0.5', rAng && Math.abs(rAng.value - 0.5) < 1e-9, rAng);

        // tg(44°59′60″) = 1
        let tAng = FT.insertNode(FT.createState(), 'fn', { name: 'tg' });
        tAng = FT.insertTemplate(tAng, '□°□′□″');
        tAng = FT.insertText(tAng, '44');
        tAng = FT.moveRight(tAng);
        tAng = FT.insertText(tAng, '59');
        tAng = FT.moveRight(tAng);
        tAng = FT.insertText(tAng, '60');
        ok('tg(44°59′60″): toExpr === "tg(44°59′60″)"', FT.toExpr(tAng.tree) === 'tg(44°59′60″)', FT.toExpr(tAng.tree));
        const rTan = api.evalCalcExpression(FT.toExpr(tAng.tree));
        ok('tg(44°59′60″): silnik liczy 1', rTan && Math.abs(rTan.value - 1) < 1e-9, rTan);

        // Zwykłe sin(30°) NIE jest klockiem dms
        const plainDeg = FT.fromExpr('sin(30°)');
        ok('sin(30°) pozostaje zwykłym fn(sin) z liściem ° (nie dms)',
            !!plainDeg && plainDeg.root.items[0].kind === 'fn' &&
            plainDeg.root.items[0].slots[0].items.every((it) => it.kind !== 'dms'),
            plainDeg && plainDeg.root.items[0]);
    }

    // 16d. Strażnik: 100% szablonów tpl ze wszystkich zakładek klawiatury Wzory przechodzi przez MATM0_FTREE!
    const failedTpls = [];
    for (const [tabId, keys] of Object.entries(FK.PAGES)) {
        for (const k of keys) {
            for (const v of [k, ...(k.alts || [])]) {
                if (!v.tpl) continue;
                const parsed = FT.fromExpr(v.tpl);
                const ins = FT.insertTemplate(FT.createState(), v.tpl);
                const tex = parsed ? FT.toLatex(parsed) : '';
                if (!parsed || !ins || !tex) failedTpls.push(`${tabId}:${v.label} (${v.tpl})`);
            }
        }
    }
    ok('100% szablonów klawiatury Wzory parsuje się i rysuje w MATM0_FTREE (0 fallbacków)',
        failedTpls.length === 0, failedTpls);

    // 17. Regresja: cienki odstęp \, przed blokiem Op (fn/logb/lim) po elemencie wartościowym (np. √x ln x), bez podwójnej spacji po operatorach
    {
        const t1 = FT.fromExpr('((sqrt(x)ln(x))/(e^(x)+arctg(x)))′');
        const tex1 = t1 ? FT.toLatex(t1, null, { caret: false }) : '';
        ok('Regresja ((sqrt(x)ln(x))/(e^(x)+arctg(x)))′: toLatex ma \\, między \\sqrt i \\ln',
            /\}\\\,\\htmlData\{id=[^}]+\}\{\\ln/.test(tex1), tex1);
        ok('Regresja ((sqrt(x)ln(x))/(e^(x)+arctg(x)))′: brak \\, po + przed arctg',
            !/\+[^\\]*\\,/.test(tex1), tex1);

        const t2 = FT.fromExpr('2sin(x)+x*ln(x)');
        const tex2 = t2 ? FT.toLatex(t2, null, { caret: false }) : '';
        ok('2sin(x)+x*ln(x): \\, przed sin po 2, brak \\, po * przed ln',
            /2\}\\\,\\htmlData\{id=[^}]+\}\{\\sin/.test(tex2) && !/\\cdot \}\\\,\\htmlData/.test(tex2), tex2);
    }

    // 18. Klocek matrix (Etap C4b): 2×2 i 3×3, nawigacja 2D (↑/↓/←/→/newRow), pmatrix + htmlData, round-trip fromExpr/toExpr
    {
        let sm = FT.insertNode(FT.createState(), 'matrix', { rows: 2, cols: 2 });
        const mBlk = sm.tree.root.items[0];
        ok('matrix 2×2: 4 sloty, start w c0_0', mBlk.kind === 'matrix' && mBlk.slots.length === 4 && sm.cursor.slotId === mBlk.slots[0].id, mBlk);
        sm = FT.insertChar(sm, '1');
        sm = FT.moveRight(sm); // c0_1
        sm = FT.insertChar(sm, '2');
        sm = FT.moveDown(sm); // c1_1
        ok('matrix 2×2: ↓ z c0_1 trafia w c1_1', FT.findSlot(sm.tree, sm.cursor.slotId)?.name === 'c1_1', FT.findSlot(sm.tree, sm.cursor.slotId));
        sm = FT.insertChar(sm, '4');
        sm = FT.moveLeft(sm); // koniec c1_0 (indeks 0 w pustym c1_0)
        sm = FT.moveLeft(sm); // c1_0
        ok('matrix 2×2: ← z początku c1_1 trafia w c1_0', FT.findSlot(sm.tree, sm.cursor.slotId)?.name === 'c1_0', FT.findSlot(sm.tree, sm.cursor.slotId));
        sm = FT.insertChar(sm, '3');
        sm = FT.moveUp(sm); // c0_0
        ok('matrix 2×2: ↑ z c1_0 trafia w c0_0', FT.findSlot(sm.tree, sm.cursor.slotId)?.name === 'c0_0', FT.findSlot(sm.tree, sm.cursor.slotId));
        ok('matrix 2×2: toExpr === "[[1, 2], [3, 4]]"', FT.toExpr(sm.tree) === '[[1, 2], [3, 4]]', FT.toExpr(sm.tree));
        const mTex = FT.toLatex(sm.tree, sm.cursor);
        ok('matrix 2×2: toLatex ma \\begin{pmatrix} i \\end{pmatrix}', mTex.includes('\\begin{pmatrix}') && mTex.includes('\\end{pmatrix}'), mTex);

        // „1,5” wpisane w pole siatki to jedna liczba, a tekst niejednoznaczny nie dostaje siatki (zgubiłaby spację i policzyła 1 i 5)
        let sd = FT.insertNode(FT.createState(), 'matrix', { rows: 1, cols: 2 });
        for (const ch of '1,5') sd = FT.insertChar(sd, ch);
        ok('matrix: 1,5 w polu → [[1.5, □]]', FT.toExpr(sd.tree) === '[[1.5, □]]', FT.toExpr(sd.tree));
        const semiTree = FT.fromExpr('[[1,5; 2], [3,5; 4]]');
        ok('matrix: średniki → siatka 2×2', !!semiTree && FT.toExpr(semiTree) === '[[1.5, 2], [3.5, 4]]', semiTree && FT.toExpr(semiTree));
        ok('matrix: „1,5, 2” bez siatki', FT.fromExpr('det([[1,5, 2], [3,5, 4], [1, 1, 1]])') === null);
        ok('średnik w max(1;2) nie robi z macierzy „ze średnikami”', !!FT.fromExpr('[[max(1;2), 2], [3, 4]] + [[1,2],[3,4]]'));
        for (const [q, want] of [['[[max(1, 2), min(max(1;3); 5)]] * 2', '[[max(1; 2), min(max(1; 3); 5)]]*2'], ['[[max(1,5, 2), 3]]', '[[max(1.5; 2), 3]]'], ['[[\nmax(1, 2)]]', '[[max(1; 2)]]'], ['[[2max(1, 2), 3]]', '[[2max(1; 2), 3]]'], ['6:-3/4', '6:-((3)/(4))']]) { const tr = FT.fromExpr(q); ok('zapis z drzewa: ' + q, !!tr && FT.toExpr(tr) === want, tr && FT.toExpr(tr)); }
        ok('średnik w funkcji i w komórkach: dalej bez drzewa', FT.fromExpr('[[max(1;2); 2]; [3; 4]] + [[1,5],[3,4]]') === null);
        for (const q of ['2000 W / 230 V', '2000 W/230 V', '12 V / 4 A', '10 m / 2 s', '(10 m + 5 m) / 3 s', '5 m^(2) / 2 m']) ok('jednostki ze zwykłym „/” bez mylącego rysunku: ' + q, FT.fromExpr(q) === null);
        for (const q of ['(1)/(2) h', '2000W/(230V)', '2x / 3', 'lim n→∞ 3n/2n', '10 m/s', 'x/2=4 m']) ok('rysunek zostaje: ' + q, !!FT.fromExpr(q));
        ok('średniki w jednej, przecinki w drugiej macierzy: bez drzewa', FT.fromExpr('[[1,5; 2], [3; 4]] * [[2,5], [1,5]]') === null);
        ok('wektor „[1,5, 2]” bez drzewa', FT.fromExpr('gauss [[1, 2], [3, 4]] = [1,5, 2]') === null);

        // Round-trip fromExpr → toExpr dla macierzy i wyrażeń macierzowych
        for (const expr of [
            '[[1, 2], [3, 4]]',
            '[[1, 2, 3], [0, 4, 5], [1, 0, 6]]',
            'det([[1, 2], [3, 4]])',
            'odwrotna [[1, 2], [3, 4]]',
            '[[1, 2], [3, 4]]+[[5, 6], [7, 8]]',
            '[[1, 2], [3, 4]]^(-1)',
            '[[1, 2], [3, 4]]^(T)',
        ]) {
            const parsed = FT.fromExpr(expr);
            ok('matrix round-trip ' + expr, !!parsed && FT.toExpr(parsed) === expr, parsed && FT.toExpr(parsed));
        }

        // newRow (↵) w macierzy przechodzi do kolejnej komórki
        let smRow = FT.insertTemplate(FT.createState(), '[[□, □], [□, □]]');
        smRow = FT.insertChar(smRow, '5');
        smRow = FT.newRow(smRow);
        ok('matrix: newRow przechodzi z c0_0 do c0_1', FT.findSlot(smRow.tree, smRow.cursor.slotId)?.name === 'c0_1', FT.findSlot(smRow.tree, smRow.cursor.slotId));
    }
}

// Pisanie liniowe: exitFields wychodzi z pól skończonych znakiem
{
    const all = () => true, none = () => false;
    for (const [src, kinds] of [['(1)/(2)', 1], ['(1)/(2^(3))', 2], ['a_1', 1], ['x^(2^(3))', 2], ['2 3/4', 1]]) {
        let st = FT.createState(FT.fromExpr(src));
        for (let i = 0; i < kinds; i++) st = FT.moveLeft(st);
        const out = FT.exitFields(st, all);
        ok('exitFields ' + src + ' wychodzi na koniec', out.cursor.slotId === out.tree.root.id && out.cursor.index === out.tree.root.items.length, out.cursor);
        ok('exitFields ' + src + ' bez zgody reguły zostaje', FT.exitFields(st, none) === st);
        const mid = FT.moveLeft(st);
        ok('exitFields ' + src + ' ze środka pola nie wychodzi', FT.exitFields(mid, all) === mid);
    }
    const sqrt = FT.moveLeft(FT.createState(FT.fromExpr('sqrt(4)')));
    ok('exitFields nie wychodzi z pierwiastka', FT.exitFields(sqrt, all) === sqrt);

    for (const [src, lefts, want] of /** @type {[string, number, boolean][]} */ ([['(1)/(2)', 1, false], ['(1)/(2)+5', 3, true]])) { // reguła wie, czy za polem coś stoi
        let st = FT.createState(FT.fromExpr(src));
        for (let i = 0; i < lefts; i++) st = FT.moveLeft(st);
        /** @type {unknown[]} */ const seen = [];
        FT.exitFields(st, (_kind, text, next) => { seen.push(text, next); return true; });
        ok('exitFields ' + src + ' mówi, czy za polem coś stoi', seen[0] === '2' && seen[1] === want, seen);
    }

    // Licznik kreski: liczba w zapisie naukowym i funkcja z potęgą to jeden składnik
    for (const [src, want] of [['2e-3', '(2e-3)/(□)'], ['5-2e3', '5-(2e3)/(□)'], ['(ln^(2)(5))/(3)', '((ln^(2)(5))/(3))/(□)'], ['3*ln^(2)(5)', '3*(ln^(2)(5))/(□)'], ['x^(2)(3)', 'x^(2)(3)/(□)']]) {
        const st = FT.insertNode(FT.createState(FT.fromExpr(src)), 'frac');
        ok('kreska po ' + src + ' → ' + want, FT.toExpr(st.tree) === want, FT.toExpr(st.tree));
    }
}

// Zapis do pokazania: bez nawiasów wokół jednej liczby, ale nigdy tam, gdzie nawias coś znaczy
for (const [src, want] of [['(10)/(4)', '10/4'], ['x^(2)-3', 'x^2-3'], ['((7250)/(4)+999)/(3+90)', '(7250/4+999)/(3+90)'], ['(1)/(x)+1', '1/x+1'], ['2^(3)*4', '2^3*4'], ['całka x^(2) dx', 'całka x^2 dx'],
    ['sin(3)', 'sin(3)'], ['2(3)', '2(3)'], ['(5)(6)', '(5)(6)'], ['6(1)/(2)', '6(1)/2'], ['(1)/(2)x', '1/(2)x'], ['x^(2)3', 'x^(2)3'], ['10/(-4)', '10/(-4)'], ['(2+3)/(4)', '(2+3)/4'], ['log_(2)(8)', 'log_(2)(8)'], ['f(x)=x^(2)', 'f(x)=x^2'], ['2 (3)', '2 (3)'], ['(10)/(4) km', '10/(4) km'],
    ["(x)'", "(x)'"], ['(x)′', '(x)′'], ['2^(3) 3*x', '2^(3) 3*x'], ['2^(3) 100', '2^(3) 100'], ['x^(n) x', 'x^(n) x'], ['x^(2) + 3', 'x^2 + 3']]) {
    ok('prettyExpr ' + src, FT.prettyExpr(src) === want, FT.prettyExpr(src));
}

console.log(fail ? `❌ ${fail} błędów, ${pass} ok` : `✅ formula-tree: ${pass} ok`);
process.exit(fail ? 1 : 0);
