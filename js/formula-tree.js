// @ts-check
/* ============================================================
   MATM0_FTREE — czysty rdzeń drzewa klocków ze slotami (edytor Wzorów).
   Jedno deklaratywne drzewo ze stabilnymi id (pod FormulaFlow), jedna
   uniwersalna mechanika kursora/edycji/backspace (zero wyjątków per wzór)
   oraz trzy czyste funkcje brzegowe: toLatex, toExpr, fromExpr.
   Czysty JS, zero DOM — działa w przeglądarce (window.MATM0_FTREE) i w Node.
   ============================================================ */
(function () {
    'use strict';

    const SLOT_CH = '\u25A1'; // □
    const FNS = /** @type {any} */ (typeof window !== 'undefined' && window.MATM0_FNS) || require('./math-fns.js');

    /**
     * @typedef {'frac'|'pow'|'sub'|'sqrt'|'nroot'|'abs'|'paren'|'fn'|'logb'|'lim'|'deriv'|'integral'|'sum'|'prod'|'comb'|'mixed'|'rows'|'cmd'|'seq'|'dms'|'matrix'} BlockKind
     * @typedef {{ id: string, kind: 'ch'|'sym', value: string }} LeafNode
     * @typedef {{ id: string, kind: BlockKind, slots: Slot[], meta: Record<string, any> }} BlockNode
     * @typedef {LeafNode | BlockNode} Item
     * @typedef {{ id: string, name: string, items: Item[] }} Slot
     * @typedef {{ root: Slot }} Tree
     * @typedef {{ slotId: string, index: number }} Cursor
     * @typedef {{ tree: Tree, cursor: Cursor }} Snapshot
     * @typedef {{ tree: Tree, cursor: Cursor, undoStack: Snapshot[], redoStack: Snapshot[] }} EditorState
     * @typedef {{ slot: Slot, parentBlock: BlockNode | null, slotIdx: number, grandSlot: Slot | null, blockIdx: number }} PathFrame
     * @typedef {{
     *   kind: BlockKind, wrapPrev?: 'atom'|'term'|false, unwrapOnFirst?: boolean, variadic?: boolean,
     *   defaults?: Record<string, string>, vertical?: { up?: Record<string, string>, down?: Record<string, string> },
     *   build: (opts?: Record<string, any>) => BlockNode,
     *   toLatex: (n: BlockNode, rSlot: (sl: Slot, raw?: boolean) => string) => string,
     *   toExpr: (n: BlockNode, rSlot: (sl: Slot, compactFrac?: boolean) => string) => string,
     * }} NodeSpec
     */

    let _idSeq = 0;
    /** @param {'n'|'s'} p @returns {string} */
    const nextId = (p) => p + (++_idSeq);
    const SYM_SET = new Set(['π', '∞', '≤', '≥', '≠', '−', '×', '÷', '·', '°', '′', '″', '→', '⇌', 'Δ', 'φ', 'θ', 'mod']);
    const OP_STOP_RE = /^[+\-−*×·/÷:=<>≤≥≠,;→⇌]$/;
    const NON_WRAP_KINDS = new Set(['lim', 'sum', 'prod', 'integral', 'deriv', 'rows', 'cmd', 'seq']);

    /** @param {string} val @returns {LeafNode} */
    const makeLeaf = (val) => ({ id: nextId('n'), kind: val.length > 1 || SYM_SET.has(val) ? 'sym' : 'ch', value: val });
    /** @param {string} name @param {Item[]} [items] @returns {Slot} */
    const makeSlot = (name, items) => ({ id: nextId('s'), name: name, items: items || [] });
    /** @param {BlockKind} kind @param {Slot[]} slots @param {Record<string, any>} [meta] @returns {BlockNode} */
    const makeBlock = (kind, slots, meta) => ({ id: nextId('n'), kind: kind, slots: slots, meta: meta || {} });
    /** @param {Item} it @returns {it is BlockNode} */
    const isBlock = (it) => !!it && it.kind !== 'ch' && it.kind !== 'sym';
    /** @param {string} [txt] @returns {Item[]} */
    function textToItems(txt) {
        /** @type {Item[]} */ const out = [];
        for (const ch of String(txt || '')) if (ch !== SLOT_CH) out.push(makeLeaf(ch));
        return out;
    }
    /** @param {BlockNode} node @param {string} name @returns {Slot | null} */
    const getSlot = (node, name) => node.slots.find((s) => s.name === name) || null;
    /** @param {Slot} sl @returns {string} */
    function slotPlainText(sl) {
        let s = '';
        for (let i = 0; i < sl.items.length; i++) {
            const it = sl.items[i];
            if (isBlock(it)) return '\x00';
            s += it.value;
        }
        return s;
    }
    /** @param {Slot} sl @returns {boolean} */
    function isSimpleAtomSlot(sl) {
        if (!sl.items.length) return true;
        if (sl.items.length === 1 && !isBlock(sl.items[0])) return /^[0-9a-zA-Zπe]$/.test(sl.items[0].value);
        return sl.items.every((it) => !isBlock(it) && /^[0-9.,]$/.test(it.value));
    }
    /** @param {Slot} sl @returns {BlockNode | null} */
    function singleSimpleFrac(sl) {
        if (sl.items.length !== 1 || !isBlock(sl.items[0]) || sl.items[0].kind !== 'frac') return null;
        const fr = sl.items[0];
        return isSimpleAtomSlot(fr.slots[0]) && isSimpleAtomSlot(fr.slots[1]) ? fr : null;
    }
    /** @param {Slot} sl @returns {boolean} */
    function needsPowerBaseParen(sl) {
        if (!sl.items.length) return false;
        if (sl.items.length === 1) return isBlock(sl.items[0]) && sl.items[0].kind !== 'paren' && sl.items[0].kind !== 'abs' && sl.items[0].kind !== 'matrix';
        return !sl.items.every((it) => !isBlock(it) && /^[0-9.,]$/.test(it.value));
    }

    // ── Rejestr 18 klocków (NODE_SPECS) ────────────────────────────────────────
    /** @type {Record<string, string>} */
    const FN_TEX = {
        sin: '\\sin', cos: '\\cos', ln: '\\ln', log: '\\log', exp: '\\exp', det: '\\det',
        arcsin: '\\arcsin', arccos: '\\arccos', sinh: '\\sinh', cosh: '\\cosh', sec: '\\sec',
        sign: '\\operatorname{sgn}', sgn: '\\operatorname{sgn}',
    };
    /** @param {string} s */
    const escText = (s) => String(s).replace(/[\\{}$&#^_%~]/g, '\\$&');
    /** @param {BlockNode} n @param {string} body */
    const wrapId = (n, body) => '\\htmlData{id=' + n.id + '}{' + body + '}';
    /** @param {string} name */
    const fnTexName = (name) => FN_TEX[name] || '\\operatorname{' + escText(name) + '}';

    /** Wspólny wpis dla Σ i ∏.
     * @param {'sum'|'prod'} kind @param {string} texCmd @param {string} exprSym @returns {NodeSpec} */
    function bigOpSpec(kind, texCmd, exprSym) {
        return {
            kind: kind, defaults: { var: 'k' },
            vertical: { up: { from: 'to', var: 'to' }, down: { to: 'from' } },
            build: (o = {}) => makeBlock(kind, [
                makeSlot('var', textToItems(o.var === '' ? '' : String(o.var || 'k'))),
                makeSlot('from', textToItems(o.from)),
                makeSlot('to', textToItems(o.to)),
                makeSlot('body'),
            ]),
            toLatex: (n, r) => wrapId(n, texCmd + '_{' + r(n.slots[0]) + '=' + r(n.slots[1]) + '}^{' + r(n.slots[2]) + '} ' + r(n.slots[3])),
            toExpr: (n, r) => exprSym + '(' + r(n.slots[0]) + '=' + r(n.slots[1]) + '..' + r(n.slots[2]) + ') ' + r(n.slots[3]),
        };
    }

    /** @type {Record<BlockKind, NodeSpec>} */
    const NODE_SPECS = {
        frac: {
            kind: 'frac', wrapPrev: 'term', vertical: { down: { num: 'den' }, up: { den: 'num' } },
            build: () => makeBlock('frac', [makeSlot('num'), makeSlot('den')]),
            toLatex: (n, r) => wrapId(n, '\\frac{' + r(n.slots[0]) + '}{' + r(n.slots[1]) + '}'),
            toExpr: (n, r) => '(' + r(n.slots[0]) + ')/(' + r(n.slots[1]) + ')',
        },
        pow: {
            kind: 'pow', wrapPrev: 'atom', vertical: { up: { base: 'exp' }, down: { exp: 'after' } },
            build: (o = {}) => makeBlock('pow', [makeSlot('base', textToItems(o.base)), makeSlot('exp', textToItems(o.exp))]),
            toLatex: (n, r) => {
                const b = r(n.slots[0]);
                return wrapId(n, (needsPowerBaseParen(n.slots[0]) ? '\\left(' + b + '\\right)' : b) + '^{' + r(n.slots[1]) + '}');
            },
            toExpr: (n, r) => {
                const b = r(n.slots[0]);
                return (needsPowerBaseParen(n.slots[0]) ? '(' + b + ')' : b) + '^(' + r(n.slots[1]) + ')';
            },
        },
        sub: {
            kind: 'sub', wrapPrev: 'atom', vertical: { down: { base: 'sub' }, up: { sub: 'after' } },
            build: (o = {}) => makeBlock('sub', [makeSlot('base', textToItems(o.base)), makeSlot('sub', textToItems(o.sub))]),
            toLatex: (n, r) => wrapId(n, r(n.slots[0]) + '_{' + r(n.slots[1]) + '}'),
            toExpr: (n, r) => r(n.slots[0]) + (isSimpleAtomSlot(n.slots[1]) ? '_' + r(n.slots[1]) : '_(' + r(n.slots[1]) + ')'),
        },
        sqrt: {
            kind: 'sqrt', unwrapOnFirst: true,
            build: () => makeBlock('sqrt', [makeSlot('rad')]),
            toLatex: (n, r) => wrapId(n, '\\sqrt{' + r(n.slots[0]) + '}'),
            toExpr: (n, r) => 'sqrt(' + r(n.slots[0]) + ')',
        },
        nroot: {
            kind: 'nroot', vertical: { down: { deg: 'rad' }, up: { rad: 'deg' } },
            build: (o = {}) => makeBlock('nroot', [makeSlot('deg', textToItems(o.deg)), makeSlot('rad', textToItems(o.rad))], {
                shorthand: o.shorthand === '∛' || o.shorthand === '∜' ? o.shorthand : '',
            }),
            toLatex: (n, r) => wrapId(n, '\\sqrt[' + r(n.slots[0]) + ']{' + r(n.slots[1]) + '}'),
            toExpr: (n, r) => {
                const sh = n.meta.shorthand;
                if (sh === '∛' && slotPlainText(n.slots[0]) === '3') return '∛(' + r(n.slots[1]) + ')';
                if (sh === '∜' && slotPlainText(n.slots[0]) === '4') return '∜(' + r(n.slots[1]) + ')';
                return '(' + r(n.slots[1]) + ')^(1/(' + r(n.slots[0]) + '))';
            },
        },
        abs: {
            kind: 'abs', unwrapOnFirst: true,
            build: () => makeBlock('abs', [makeSlot('body')]),
            toLatex: (n, r) => wrapId(n, '\\left|' + r(n.slots[0]) + '\\right|'),
            toExpr: (n, r) => 'abs(' + r(n.slots[0]) + ')',
        },
        paren: {
            kind: 'paren', unwrapOnFirst: true,
            build: (o = {}) => makeBlock('paren', [makeSlot('body')], { style: o.style === '[]' || o.style === '{}' ? o.style : '()' }),
            toLatex: (n, r) => {
                const st = n.meta.style || '()';
                return wrapId(n, '\\left' + (st === '{}' ? '\\{' : st[0]) + r(n.slots[0]) + '\\right' + (st === '{}' ? '\\}' : st[1]));
            },
            toExpr: (n, r) => { const st = n.meta.style || '()'; return st[0] + r(n.slots[0]) + st[1]; },
        },
        fn: {
            kind: 'fn', unwrapOnFirst: true, variadic: true,
            build: (o = {}) => {
                const count = Math.max(1, Number(o.args) || 1);
                const slots = Array.from({ length: count }, () => makeSlot('arg'));
                return makeBlock('fn', slots, { name: String(o.name || 'sin'), pow: o.pow ? String(o.pow) : '', minArgs: count });
            },
            toLatex: (n, r) => {
                const nm = String(n.meta.name || 'sin');
                if (nm === 'floor' && n.slots.length === 1) return wrapId(n, '\\left\\lfloor ' + r(n.slots[0]) + '\\right\\rfloor ');
                if (nm === 'ceil' && n.slots.length === 1) return wrapId(n, '\\left\\lceil ' + r(n.slots[0]) + '\\right\\rceil ');
                const sup = n.meta.pow ? '^{' + n.meta.pow + '}' : '';
                return wrapId(n, fnTexName(nm) + sup + '\\left(' + n.slots.map((s) => r(s)).join(';\\,') + '\\right)');
            },
            toExpr: (n, r) => String(n.meta.name || 'sin') + (n.meta.pow ? '^' + n.meta.pow : '') + '(' + n.slots.map((s) => r(s)).join('; ') + ')',
        },
        logb: {
            kind: 'logb', vertical: { up: { base: 'arg' }, down: { arg: 'base' } },
            build: (o = {}) => makeBlock('logb', [makeSlot('base', textToItems(o.base)), makeSlot('arg', textToItems(o.arg))]),
            toLatex: (n, r) => wrapId(n, '\\log_{' + r(n.slots[0]) + '}\\left(' + r(n.slots[1]) + '\\right)'),
            toExpr: (n, r) => {
                const bSl = n.slots[0], fr = singleSimpleFrac(bSl);
                const b = fr ? '(' + r(bSl, true) + ')' : (isSimpleAtomSlot(bSl) ? r(bSl) : '(' + r(bSl) + ')');
                return 'log_' + b + '(' + r(n.slots[1]) + ')';
            },
        },
        lim: {
            kind: 'lim', defaults: { var: 'x' },
            build: (o = {}) => makeBlock('lim', [
                makeSlot('var', textToItems(o.var === '' ? '' : String(o.var || 'x'))),
                makeSlot('target', textToItems(o.target)),
                makeSlot('body'),
            ], { side: o.side === '+' || o.side === '-' ? o.side : '' }),
            toLatex: (n, r) => wrapId(n, '\\lim_{' + r(n.slots[0]) + '\\to ' + renderLimTargetLatex(n.slots[1], r, n.meta.side) + '} ' + r(n.slots[2])),
            toExpr: (n, r) => {
                const last = n.slots[1].items[n.slots[1].items.length - 1];
                const hasTailSide = last && !isBlock(last) && (last.value === '+' || last.value === '-' || last.value === '−');
                const side = n.meta.side && !hasTailSide ? n.meta.side : '';
                return 'lim ' + r(n.slots[0]) + '→' + r(n.slots[1], true) + side + ' ' + r(n.slots[2]);
            },
        },
        deriv: {
            kind: 'deriv', defaults: { var: 'x' }, vertical: { down: { order: 'var' }, up: { var: 'order' } },
            build: (o = {}) => {
                const style = o.style === 'prime' ? 'prime' : 'leibniz';
                const hasOrder = style === 'leibniz' && (!!o.hasOrder || o.order !== undefined);
                const hasAt = !!o.hasAt || o.at !== undefined;
                const vTxt = o.var === '' ? '' : String(o.var || 'x');
                /** @type {Slot[]} */ const slots = style === 'prime'
                    ? [makeSlot('body', textToItems(o.body))]
                    : (hasOrder ? [makeSlot('order', textToItems(o.order))] : []).concat([makeSlot('var', textToItems(vTxt)), makeSlot('body', textToItems(o.body))]);
                if (hasAt) slots.push(makeSlot('at', textToItems(o.at)));
                return makeBlock('deriv', slots, { style: style, hasOrder: hasOrder, hasAt: hasAt });
            },
            toLatex: (n, r) => {
                const bodySl = /** @type {Slot} */ (getSlot(n, 'body')), varSl = getSlot(n, 'var'), ordSl = getSlot(n, 'order'), atSl = getSlot(n, 'at');
                const D = '\\htmlClass{calc-skel}{d}';
                let core = n.meta.style === 'prime'
                    ? '\\left(' + r(bodySl) + '\\right)^{\\prime}'
                    : ordSl
                        ? '\\frac{' + D + '^{' + r(ordSl) + '}}{' + D + r(/** @type {Slot} */ (varSl)) + '^{' + r(ordSl, true) + '}}\\left(' + r(bodySl) + '\\right)'
                        : '\\frac{' + D + '}{' + D + r(/** @type {Slot} */ (varSl)) + '}\\left(' + r(bodySl) + '\\right)';
                if (atSl) core = '\\left.' + core + '\\right|_{' + (varSl ? r(varSl, true) : 'x') + '=' + r(atSl) + '}';
                return wrapId(n, core);
            },
            toExpr: (n, r) => {
                const bodySl = /** @type {Slot} */ (getSlot(n, 'body')), varSl = getSlot(n, 'var'), ordSl = getSlot(n, 'order'), atSl = getSlot(n, 'at');
                const v = varSl ? r(varSl) : 'x', atSuf = atSl ? ' w ' + v + '=' + r(atSl) : '';
                if (n.meta.style === 'prime') return '(' + r(bodySl) + ')′' + atSuf;
                if (ordSl) {
                    const o = isSimpleAtomSlot(ordSl) ? r(ordSl) : '(' + r(ordSl) + ')';
                    return 'd^' + o + '/d' + v + '^' + o + ' ' + r(bodySl) + atSuf;
                }
                return 'd/d' + v + ' ' + r(bodySl) + atSuf;
            },
        },
        integral: {
            kind: 'integral', defaults: { var: 'x' }, vertical: { up: { from: 'to' }, down: { to: 'from' } },
            build: (o = {}) => {
                const def = !!o.definite, v = makeSlot('var', textToItems(o.var === '' ? '' : String(o.var || 'x')));
                const slots = def ? [makeSlot('from', textToItems(o.from)), makeSlot('to', textToItems(o.to)), makeSlot('body'), v] : [makeSlot('body'), v];
                return makeBlock('integral', slots, { definite: def });
            },
            toLatex: (n, r) => wrapId(n, n.meta.definite
                ? '\\int_{' + r(n.slots[0]) + '}^{' + r(n.slots[1]) + '} ' + r(n.slots[2]) + '\\,d' + r(n.slots[3])
                : '\\int ' + r(n.slots[0]) + '\\,d' + r(n.slots[1])),
            toExpr: (n, r) => n.meta.definite
                ? 'całka ' + r(n.slots[2]) + ' d' + r(n.slots[3]) + ' od ' + r(n.slots[0]) + ' do ' + r(n.slots[1])
                : 'całka ' + r(n.slots[0]) + ' d' + r(n.slots[1]),
        },
        sum: bigOpSpec('sum', '\\sum', 'Σ'),
        prod: bigOpSpec('prod', '\\prod', '∏'),
        comb: {
            kind: 'comb', vertical: { down: { n: 'k' }, up: { k: 'n' } },
            build: (o = {}) => {
                const v = o.variant === 'V' || o.variant === 'P' ? o.variant : 'C';
                return makeBlock('comb', v === 'P' ? [makeSlot('n')] : [makeSlot('n'), makeSlot('k')], { variant: v });
            },
            toLatex: (n, r) => {
                const v = n.meta.variant || 'C';
                return wrapId(n, v === 'P' ? 'P_{' + r(n.slots[0]) + '}' : v === 'V' ? 'V_{' + r(n.slots[0]) + '}^{' + r(n.slots[1]) + '}' : '\\binom{' + r(n.slots[0]) + '}{' + r(n.slots[1]) + '}');
            },
            toExpr: (n, r) => { const v = n.meta.variant || 'C'; return v === 'P' ? 'P(' + r(n.slots[0]) + ')' : v + '(' + r(n.slots[0]) + '; ' + r(n.slots[1]) + ')'; },
        },
        mixed: {
            kind: 'mixed', vertical: { down: { num: 'den' }, up: { den: 'num' } },
            build: () => makeBlock('mixed', [makeSlot('whole'), makeSlot('num'), makeSlot('den')]),
            toLatex: (n, r) => wrapId(n, r(n.slots[0]) + '\\frac{' + r(n.slots[1]) + '}{' + r(n.slots[2]) + '}'),
            toExpr: (n, r) => r(n.slots[0]) + ' ' + r(n.slots[1]) + '/' + r(n.slots[2]),
        },
        rows: {
            kind: 'rows',
            build: (o = {}) => {
                const count = Math.max(2, Number(o.rows) || 2);
                if (o.equations) {
                    /** @type {Slot[]} */ const slots = [];
                    for (let r = 0; r < count; r++) slots.push(makeSlot('lhs'), makeSlot('rhs'));
                    return makeBlock('rows', slots, { equations: true });
                }
                return makeBlock('rows', Array.from({ length: count }, () => makeSlot('row')));
            },
            toLatex: (n, r) => {
                if (n.meta.equations) {
                    /** @type {string[]} */ const lines = [];
                    for (let i = 0; i < n.slots.length; i += 2) {
                        const rhs = n.slots[i + 1];
                        lines.push(r(n.slots[i]) + (rhs ? '\\mathrel{\\htmlClass{calc-eqrel}{=}}' + r(rhs) : ''));
                    }
                    return wrapId(n, '\\htmlClass{calc-brace}{\\begin{cases}' + lines.join('\\\\') + '\\end{cases}}');
                }
                return wrapId(n, '\\htmlClass{calc-brace}{\\begin{cases}' + n.slots.map((s) => r(s)).join('\\\\') + '\\end{cases}}');
            },
            toExpr: (n, r) => {
                if (n.meta.equations) {
                    /** @type {string[]} */ const lines = [];
                    for (let i = 0; i < n.slots.length; i += 2) {
                        const rhs = n.slots[i + 1];
                        lines.push(r(n.slots[i]) + (rhs ? '=' + r(rhs) : ''));
                    }
                    return lines.join('; ');
                }
                return n.slots.map((s) => r(s)).join('; ');
            },
        },
        cmd: {
            kind: 'cmd', unwrapOnFirst: true,
            build: (o = {}) => {
                /** @type {string[]} */
                const parts = Array.isArray(o.parts) && o.parts.length >= 2 ? o.parts.map(String) : [String(o.cmd || 'rozwiąż') + ' ', ''];
                const slots = parts.slice(0, -1).map((_, i) => makeSlot(i === 0 ? 'body' : 'arg'));
                return makeBlock('cmd', slots, { cmd: String(o.cmd || parts[0].trim()), parts: parts });
            },
            toLatex: (n, r) => {
                /** @type {string[]} */ const parts = n.meta.parts || [String(n.meta.cmd || '') + ' ', ''];
                let out = '';
                for (let i = 0; i < parts.length; i++) {
                    const p = parts[i].trim();
                    if (p) out += (out ? '\\ ' : '') + '\\text{' + escText(p) + '}';
                    if (i < n.slots.length) out += (out ? '\\ ' : '') + r(n.slots[i]);
                }
                return wrapId(n, out);
            },
            toExpr: (n, r) => {
                /** @type {string[]} */ const parts = n.meta.parts || [String(n.meta.cmd || '') + ' ', ''];
                const compact = n.meta.cmd === 'na';
                return parts.reduce((acc, p, i) => acc + p + (i < n.slots.length ? r(n.slots[i], compact) : ''), '');
            },
        },
        seq: {
            kind: 'seq', defaults: { name: 'a', idx: 'n' }, vertical: { down: { name: 'idx' }, up: { idx: 'name' } },
            build: (o = {}) => makeBlock('seq', [
                makeSlot('name', textToItems(o.name === '' ? '' : String(o.name || 'a'))),
                makeSlot('idx', textToItems(o.idx === '' ? '' : String(o.idx || 'n'))),
                makeSlot('body', textToItems(o.body)),
            ]),
            toLatex: (n, r) => wrapId(n, r(n.slots[0]) + '_{' + r(n.slots[1]) + '}\\mathrel{\\htmlClass{calc-eqrel}{=}}' + r(n.slots[2])),
            toExpr: (n, r) => r(n.slots[0]) + (isSimpleAtomSlot(n.slots[1]) ? '_' + r(n.slots[1]) : '_(' + r(n.slots[1]) + ')') + '=' + r(n.slots[2]),
        },
        dms: {
            kind: 'dms', wrapPrev: 'atom',
            build: (o = {}) => makeBlock('dms', o.seconds
                ? [makeSlot('deg', textToItems(o.deg)), makeSlot('min', textToItems(o.min)), makeSlot('sec', textToItems(o.sec))]
                : [makeSlot('deg', textToItems(o.deg)), makeSlot('min', textToItems(o.min))], { seconds: !!o.seconds }),
            toLatex: (n, r) => wrapId(n, r(n.slots[0]) + '^{\\circ}' + r(n.slots[1]) + '^{\\prime}' + (n.slots[2] ? r(n.slots[2]) + '^{\\prime\\prime}' : '')),
            toExpr: (n, r) => r(n.slots[0]) + '°' + r(n.slots[1]) + '′' + (n.slots[2] ? r(n.slots[2]) + '″' : ''),
        },
        matrix: {
            kind: 'matrix',
            build: (o = {}) => {
                const rows = Math.max(1, Math.min(6, Number(o.rows) || 2));
                const cols = Math.max(1, Math.min(6, Number(o.cols) || 2));
                /** @type {Slot[]} */ const slots = [];
                for (let ri = 0; ri < rows; ri++) {
                    for (let ci = 0; ci < cols; ci++) slots.push(makeSlot('c' + ri + '_' + ci));
                }
                return makeBlock('matrix', slots, { rows: rows, cols: cols });
            },
            toLatex: (n, r) => {
                const rows = Math.max(1, Number(n.meta.rows) || 2);
                const cols = Math.max(1, Number(n.meta.cols) || 2);
                /** @type {string[]} */ const lines = [];
                for (let ri = 0; ri < rows; ri++) {
                    /** @type {string[]} */ const cells = [];
                    for (let ci = 0; ci < cols; ci++) {
                        const sl = n.slots[ri * cols + ci];
                        if (sl) cells.push(r(sl));
                    }
                    lines.push(cells.join('&'));
                }
                return wrapId(n, '\\begin{pmatrix}' + lines.join('\\\\') + '\\end{pmatrix}');
            },
            toExpr: (n, r) => {
                const rows = Math.max(1, Number(n.meta.rows) || 2);
                const cols = Math.max(1, Number(n.meta.cols) || 2);
                /** @type {string[]} */ const rowStrs = [];
                for (let ri = 0; ri < rows; ri++) {
                    /** @type {string[]} */ const cells = [];
                    for (let ci = 0; ci < cols; ci++) {
                        const sl = n.slots[ri * cols + ci];
                        if (sl) cells.push(r(sl).replace(CELL_COMMA_RE, '$1.')); // „1,5” w polu to jedna liczba, a przecinek w zapisie oddziela pola
                    }
                    rowStrs.push('[' + cells.join(', ') + ']');
                }
                return '[' + rowStrs.join(', ') + ']';
            },
        },
    };

    // ── Tworzenie, klonowanie, ścieżki i copy-on-write ─────────────────────────
    /** @returns {Tree} */
    const createTree = () => ({ root: makeSlot('root') });
    /** @param {Tree} [tree] @param {Cursor} [cursor] @returns {EditorState} */
    function createState(tree, cursor) {
        const t = tree || createTree();
        return { tree: t, cursor: cursor || { slotId: t.root.id, index: t.root.items.length }, undoStack: [], redoStack: [] };
    }
    /** @param {Slot} sl @returns {Slot} */
    const cloneSlot = (sl) => ({ id: sl.id, name: sl.name, items: sl.items.map(cloneItem) });
    /** @param {Item} it @returns {Item} */
    const cloneItem = (it) => !isBlock(it)
        ? { id: it.id, kind: it.kind, value: it.value }
        : { id: it.id, kind: it.kind, slots: it.slots.map(cloneSlot), meta: Object.assign({}, it.meta, it.meta.parts ? { parts: it.meta.parts.slice() } : {}) };
    /** @param {Tree} tree @returns {Tree} */
    const cloneTree = (tree) => ({ root: cloneSlot(tree.root) });
    /** @param {Tree} tree @returns {boolean} */
    const isTreeEmpty = (tree) => tree.root.items.length === 0;

    /** @param {Tree} tree @param {string} slotId @returns {PathFrame[] | null} */
    function findPath(tree, slotId) {
        /** @type {PathFrame[]} */ const stack = [];
        /** @param {Slot} sl @param {BlockNode | null} pb @param {number} si @param {Slot | null} gs @param {number} bi @returns {boolean} */
        function walk(sl, pb, si, gs, bi) {
            stack.push({ slot: sl, parentBlock: pb, slotIdx: si, grandSlot: gs, blockIdx: bi });
            if (sl.id === slotId) return true;
            for (let i = 0; i < sl.items.length; i++) {
                const it = sl.items[i];
                if (isBlock(it)) for (let j = 0; j < it.slots.length; j++) if (walk(it.slots[j], it, j, sl, i)) return true;
            }
            stack.pop();
            return false;
        }
        return walk(tree.root, null, -1, null, -1) ? stack : null;
    }
    /** @param {Tree} tree @param {string} slotId @returns {Slot | null} */
    const findSlot = (tree, slotId) => { const p = findPath(tree, slotId); return p ? p[p.length - 1].slot : null; };

    /** Copy-on-write: podmienia wskazany slot lub blok, zachowując id i referencje nietkniętych gałęzi.
     * @param {Tree} tree @param {{ slotId?: string, onSlot?: (s: Slot) => Slot, blockId?: string, onBlock?: (b: BlockNode) => BlockNode }} spec @returns {Tree} */
    function mapTree(tree, spec) {
        /** @param {Slot} sl @returns {Slot} */
        function visit(sl) {
            if (spec.slotId && sl.id === spec.slotId && spec.onSlot) return spec.onSlot(sl);
            let changed = false;
            const nextItems = sl.items.map((it) => {
                if (!isBlock(it)) return it;
                if (spec.blockId && it.id === spec.blockId && spec.onBlock) { changed = true; return spec.onBlock(it); }
                let bc = false;
                const ns = it.slots.map((sub) => { const r = visit(sub); if (r !== sub) bc = true; return r; });
                if (!bc) return it;
                changed = true;
                return { id: it.id, kind: it.kind, slots: ns, meta: it.meta };
            });
            return changed ? { id: sl.id, name: sl.name, items: nextItems } : sl;
        }
        return { root: visit(tree.root) };
    }
    /** @param {Tree} t @param {string} id @param {(s: Slot) => Slot} fn */
    const mapSlot = (t, id, fn) => mapTree(t, { slotId: id, onSlot: fn });
    /** @param {Tree} t @param {string} id @param {(b: BlockNode) => BlockNode} fn */
    const mapBlock = (t, id, fn) => mapTree(t, { blockId: id, onBlock: fn });

    /** @param {EditorState} st @param {Tree} tree @param {Cursor} cursor @returns {EditorState} */
    function commitEdit(st, tree, cursor) {
        const u = (st.undoStack || []).concat([{ tree: st.tree, cursor: st.cursor }]);
        if (u.length > 120) u.shift();
        return { tree: tree, cursor: cursor, undoStack: u, redoStack: [] };
    }
    /** @param {EditorState} st @param {Cursor} cursor @returns {EditorState} */
    const withCursor = (st, cursor) => Object.assign({}, st, { cursor: cursor });

    /** @param {EditorState} st @returns {EditorState} */
    function undo(st) {
        const u = st.undoStack || [];
        if (!u.length) return st;
        const prev = u[u.length - 1];
        return { tree: prev.tree, cursor: prev.cursor, undoStack: u.slice(0, -1), redoStack: (st.redoStack || []).concat([{ tree: st.tree, cursor: st.cursor }]) };
    }
    /** @param {EditorState} st @returns {EditorState} */
    function redo(st) {
        const r = st.redoStack || [];
        if (!r.length) return st;
        const next = r[r.length - 1];
        return { tree: next.tree, cursor: next.cursor, undoStack: (st.undoStack || []).concat([{ tree: st.tree, cursor: st.cursor }]), redoStack: r.slice(0, -1) };
    }

    // ── Uniwersalna nawigacja kursora ──────────────────────────────────────────
    /** @param {EditorState} st @returns {EditorState} */
    function moveRight(st) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path) return st;
        const top = path[path.length - 1], idx = Math.max(0, Math.min(st.cursor.index, top.slot.items.length));
        if (idx < top.slot.items.length) {
            const next = top.slot.items[idx];
            return withCursor(st, isBlock(next) ? { slotId: next.slots[0].id, index: 0 } : { slotId: top.slot.id, index: idx + 1 });
        }
        if (!top.parentBlock || !top.grandSlot) return st;
        if (top.slotIdx + 1 < top.parentBlock.slots.length) return withCursor(st, { slotId: top.parentBlock.slots[top.slotIdx + 1].id, index: 0 });
        return withCursor(st, { slotId: top.grandSlot.id, index: top.blockIdx + 1 });
    }
    /** @param {EditorState} st @returns {EditorState} */
    function moveLeft(st) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path) return st;
        const top = path[path.length - 1], idx = Math.max(0, Math.min(st.cursor.index, top.slot.items.length));
        if (idx > 0) {
            const prev = top.slot.items[idx - 1];
            if (isBlock(prev)) { const last = prev.slots[prev.slots.length - 1]; return withCursor(st, { slotId: last.id, index: last.items.length }); }
            return withCursor(st, { slotId: top.slot.id, index: idx - 1 });
        }
        if (!top.parentBlock || !top.grandSlot) return st;
        if (top.slotIdx > 0) { const p = top.parentBlock.slots[top.slotIdx - 1]; return withCursor(st, { slotId: p.id, index: p.items.length }); }
        return withCursor(st, { slotId: top.grandSlot.id, index: top.blockIdx });
    }
    /** Pisanie liniowe: wychodzi z kolejnych mianowników, wykładników i indeksów, na których końcu stoi kursor, póki ends mówi, że są skończone.
     * @param {EditorState} st @param {(kind: 'den'|'exp'|'sub', text: string, hasNext: boolean) => boolean} ends hasNext: za blokiem coś już stoi @returns {EditorState} */
    function exitFields(st, ends) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path || path.length < 2) return st;
        const m = toExprMap(st.tree);
        let cur = st.cursor;
        for (let i = path.length - 1; i >= 1; i--) {
            const fr = path[i], name = fr.slot.name, pk = fr.parentBlock && fr.parentBlock.kind, sp = m.slots[fr.slot.id];
            const kind = (pk === 'frac' || pk === 'mixed') && name === 'den' ? 'den' : pk === 'pow' && name === 'exp' ? 'exp' : pk === 'sub' && name === 'sub' ? 'sub' : null;
            if (!kind || !fr.grandSlot || cur.index !== fr.slot.items.length) break;
            if (!ends(kind, m.expr.slice(sp.start, sp.end), fr.blockIdx + 1 < fr.grandSlot.items.length)) break;
            cur = { slotId: fr.grandSlot.id, index: fr.blockIdx + 1 };
        }
        return cur === st.cursor ? st : withCursor(st, cur);
    }
    /** @param {EditorState} st @param {'up'|'down'} dir @returns {EditorState} */
    function moveVertical(st, dir) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path) return st;
        for (let i = path.length - 1; i >= 1; i--) {
            const fr = path[i], blk = /** @type {BlockNode} */ (fr.parentBlock), gSl = /** @type {Slot} */ (fr.grandSlot);
            if (blk.kind === 'rows' || blk.kind === 'matrix') {
                const stride = blk.kind === 'matrix' ? (Number(blk.meta.cols) || 2) : (blk.meta.equations ? 2 : 1);
                const ti = dir === 'down' ? fr.slotIdx + stride : fr.slotIdx - stride;
                if (ti >= 0 && ti < blk.slots.length) return withCursor(st, { slotId: blk.slots[ti].id, index: Math.min(st.cursor.index, blk.slots[ti].items.length) });
                continue;
            }
            const dest = NODE_SPECS[blk.kind].vertical?.[dir]?.[fr.slot.name];
            if (!dest) continue;
            if (dest === 'after' || dest === 'before') return withCursor(st, { slotId: gSl.id, index: fr.blockIdx + (dest === 'after' ? 1 : 0) });
            const target = getSlot(blk, dest);
            if (target) return withCursor(st, { slotId: target.id, index: target.items.length });
        }
        return st;
    }
    /** @param {EditorState} st @returns {EditorState} */
    const moveUp = (st) => moveVertical(st, 'up');
    /** @param {EditorState} st @returns {EditorState} */
    const moveDown = (st) => moveVertical(st, 'down');

    /** @param {EditorState} st @param {1 | -1} dir @param {{ wrap?: boolean }} [opts] @returns {EditorState} */
    function jumpPlaceholder(st, dir, opts) {
        const wrap = !opts || opts.wrap !== false;
        /** @type {Array<{ slotId: string, pos: number }>} */ const empties = [];
        let tick = 0, curPos = -1;
        /** @param {Slot} sl */
        function walk(sl) {
            if (sl.id !== st.tree.root.id && !sl.items.length) empties.push({ slotId: sl.id, pos: tick });
            for (let i = 0; i <= sl.items.length; i++) {
                if (sl.id === st.cursor.slotId && i === st.cursor.index) curPos = tick;
                tick++;
                if (i < sl.items.length && isBlock(sl.items[i])) {
                    for (const sub of /** @type {BlockNode} */ (sl.items[i]).slots) walk(sub);
                }
            }
        }
        walk(st.tree.root);
        if (!empties.length) return st;
        const found = dir > 0
            ? empties.find((e) => e.pos > curPos && e.slotId !== st.cursor.slotId)
            : [...empties].reverse().find((e) => e.pos < curPos && e.slotId !== st.cursor.slotId);
        const target = found || (wrap ? (dir > 0 ? empties[0] : empties[empties.length - 1]) : null);
        if (!target || target.slotId === st.cursor.slotId) return st;
        return withCursor(st, { slotId: target.slotId, index: 0 });
    }
    /** @param {EditorState} st @param {{ wrap?: boolean }} [opts] @returns {EditorState} */
    const nextPlaceholder = (st, opts) => jumpPlaceholder(st, 1, opts);
    /** @param {EditorState} st @param {{ wrap?: boolean }} [opts] @returns {EditorState} */
    const prevPlaceholder = (st, opts) => jumpPlaceholder(st, -1, opts);

    // ── Edycja: wstawianie, atomy, nowy wiersz, uniwersalny backspace ──────────
    /** @param {EditorState} st @param {Item[]} added @returns {EditorState} */
    function insertItems(st, added) {
        if (!added.length) return st;
        const sl = findSlot(st.tree, st.cursor.slotId);
        if (!sl) return st;
        const idx = Math.max(0, Math.min(st.cursor.index, sl.items.length));
        const nextTree = mapSlot(st.tree, sl.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, idx).concat(added, s.items.slice(idx)) }));
        return commitEdit(st, nextTree, { slotId: sl.id, index: idx + added.length });
    }
    /** @param {EditorState} st @param {string} ch @returns {EditorState} */
    const insertChar = (st, ch) => ch ? insertItems(st, [makeLeaf(ch)]) : st;
    /** @param {EditorState} st @param {string} text @returns {EditorState} */
    const insertText = (st, text) => insertItems(st, textToItems(text));

    /** @param {Item[]} items @param {number} idx @param {'atom'|'term'} mode @returns {number} */
    function pullPrevCount(items, idx, mode) {
        if (idx <= 0) return 0;
        const last = items[idx - 1];
        if (isBlock(last)) {
            const pw = mode === 'term' && last.kind === 'paren' ? items[idx - 2] : null, base = pw && isBlock(pw) && pw.kind === 'pow' ? pw.slots[0].items : [];
            if (base.length === 1 && !isBlock(base[0])) { // [EN] sin^(2)(30)/2: licznikiem jest cała funkcja, nie sam nawias
                let k = idx - 2, word = base[0].value;
                while (k > 0 && !isBlock(items[k - 1]) && /^[a-z]$/i.test(/** @type {LeafNode} */ (items[k - 1]).value)) word = /** @type {LeafNode} */ (items[--k]).value + word;
                if (FN_LIST.includes(word.toLowerCase())) return idx - k;
            }
            return NON_WRAP_KINDS.has(last.kind) ? 0 : 1;
        }
        if (OP_STOP_RE.test(last.value)) return 0;
        if (/^[0-9.,]$/.test(last.value)) {
            let k = idx - 1;
            while (k > 0 && !isBlock(items[k - 1]) && /^[0-9.,]$/.test(/** @type {LeafNode} */ (items[k - 1]).value)) k--;
            // [EN] zapis naukowy to jedna liczba: 2e-3/4 = (2e-3)/4, 2e-3^2 = (2e-3)^2
            const tail = items.slice(0, k).map((it) => (isBlock(it) ? ' ' : it.value)).join('|');
            const sci = /(?:^|[^\w.,|]\|)(\d(?:\|[\d.,])*\|e(?:\|[+-])?)$/i.exec(tail);
            return idx - k + (sci ? sci[1].split('|').length : 0);
        }
        if (mode === 'term') {
            let k = idx - 1;
            while (k > 0 && !isBlock(items[k - 1]) && !OP_STOP_RE.test(/** @type {LeafNode} */ (items[k - 1]).value)) k--;
            return idx - k;
        }
        return 1;
    }

    /** @param {EditorState} st @param {BlockKind} kind @param {Record<string, any>} [opts] @returns {EditorState} */
    function insertNode(st, kind, opts) {
        const spec = NODE_SPECS[kind];
        if (!spec) throw new Error('Nieznany typ klocka: ' + kind);
        const sl = findSlot(st.tree, st.cursor.slotId);
        if (!sl) return st;
        const o = opts || {}, idx = Math.max(0, Math.min(st.cursor.index, sl.items.length));
        const node = spec.build(o);
        let pull = 0;
        if (spec.wrapPrev && o.wrapPrev !== false && !node.slots[0].items.length) {
            pull = pullPrevCount(sl.items, idx, spec.wrapPrev);
            if (pull > 0) {
                const pulled = sl.items.slice(idx - pull, idx);
                node.slots[0].items = spec.wrapPrev === 'term' ? unwrapSingleParen(pulled) : pulled;
            }
        }
        const nextTree = mapSlot(st.tree, sl.id, (s) => ({
            id: s.id, name: s.name,
            items: s.items.slice(0, idx - pull).concat([node], s.items.slice(idx)),
        }));
        const emptySlot = node.slots.find((s) => !s.items.length);
        const nextCur = emptySlot
            ? { slotId: emptySlot.id, index: 0 }
            : (pull > 0 ? { slotId: sl.id, index: idx - pull + 1 } : { slotId: node.slots[0].id, index: node.slots[0].items.length });
        return commitEdit(st, nextTree, nextCur);
    }

    /** @param {BlockNode} blk @returns {boolean} */
    function isBlockPristine(blk) {
        const defs = NODE_SPECS[blk.kind].defaults || {};
        return blk.slots.every((sl) => !sl.items.length || (defs[sl.name] != null && slotPlainText(sl) === defs[sl.name]));
    }

    /** Jedna uniwersalna reguła Photomatha dla wszystkich 18 typów klocków.
     * @param {EditorState} st @returns {EditorState} */
    function backspace(st) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path) return st;
        const top = path[path.length - 1], idx = Math.max(0, Math.min(st.cursor.index, top.slot.items.length));

        if (idx > 0) {
            const prev = top.slot.items[idx - 1];
            if (!isBlock(prev) || prev.slots.every((s) => !s.items.length)) {
                const nt = mapSlot(st.tree, top.slot.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, idx - 1).concat(s.items.slice(idx)) }));
                return commitEdit(st, nt, { slotId: top.slot.id, index: idx - 1 });
            }
            const last = prev.slots[prev.slots.length - 1];
            return withCursor(st, { slotId: last.id, index: last.items.length });
        }
        if (!top.parentBlock || !top.grandSlot) return st;
        const blk = top.parentBlock, gSl = top.grandSlot, bIdx = top.blockIdx, spec = NODE_SPECS[blk.kind];

        if (!top.slot.items.length && isBlockPristine(blk)) {
            const nt = mapSlot(st.tree, gSl.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, bIdx).concat(s.items.slice(bIdx + 1)) }));
            return commitEdit(st, nt, { slotId: gSl.id, index: bIdx });
        }
        if (blk.kind === 'rows' && blk.meta.equations && top.slotIdx >= 2 && top.slotIdx % 2 === 0 && !top.slot.items.length && !blk.slots[top.slotIdx + 1]?.items.length) {
            if (blk.slots.length === 4) {
                const l0 = blk.slots[0].items, r0 = blk.slots[1].items;
                const kept = l0.length || r0.length ? l0.concat([makeLeaf('=')], r0) : [];
                const nt = mapSlot(st.tree, gSl.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, bIdx).concat(kept, s.items.slice(bIdx + 1)) }));
                return commitEdit(st, nt, { slotId: gSl.id, index: bIdx + kept.length });
            }
            const prevSl = blk.slots[top.slotIdx - 1];
            const nt = mapBlock(st.tree, blk.id, (b) => ({
                id: b.id, kind: b.kind, slots: b.slots.slice(0, top.slotIdx).concat(b.slots.slice(top.slotIdx + 2)), meta: b.meta,
            }));
            return commitEdit(st, nt, { slotId: prevSl.id, index: prevSl.items.length });
        }
        if (blk.kind === 'rows' && !blk.meta.equations && top.slotIdx > 0 && !top.slot.items.length) {
            const prevSl = blk.slots[top.slotIdx - 1], joinIdx = prevSl.items.length;
            if (blk.slots.length === 2) {
                const nt = mapSlot(st.tree, gSl.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, bIdx).concat(prevSl.items, s.items.slice(bIdx + 1)) }));
                return commitEdit(st, nt, { slotId: gSl.id, index: bIdx + joinIdx });
            }
            const nt = mapBlock(st.tree, blk.id, (b) => ({
                id: b.id, kind: b.kind, slots: b.slots.slice(0, top.slotIdx).concat(b.slots.slice(top.slotIdx + 1)), meta: b.meta,
            }));
            return commitEdit(st, nt, { slotId: prevSl.id, index: joinIdx });
        }
        if (spec.variadic && top.slotIdx > 0 && !top.slot.items.length && blk.slots.length > (blk.meta.minArgs || 1)) {
            const prevSl = blk.slots[top.slotIdx - 1];
            const nt = mapBlock(st.tree, blk.id, (b) => ({ id: b.id, kind: b.kind, slots: b.slots.slice(0, top.slotIdx).concat(b.slots.slice(top.slotIdx + 1)), meta: b.meta }));
            return commitEdit(st, nt, { slotId: prevSl.id, index: prevSl.items.length });
        }
        if (top.slotIdx > 0) {
            const prevSl = blk.slots[top.slotIdx - 1];
            return withCursor(st, { slotId: prevSl.id, index: prevSl.items.length });
        }
        const filled = blk.slots.filter((s) => s.items.length > 0);
        if ((spec.unwrapOnFirst && blk.slots.length === 1) || filled.length <= 1) {
            const keep = filled.length === 1 ? filled[0].items : [];
            const nt = mapSlot(st.tree, gSl.id, (s) => ({ id: s.id, name: s.name, items: s.items.slice(0, bIdx).concat(keep, s.items.slice(bIdx + 1)) }));
            return commitEdit(st, nt, { slotId: gSl.id, index: bIdx });
        }
        return withCursor(st, { slotId: gSl.id, index: bIdx });
    }

    /** @param {EditorState} st @returns {EditorState} */
    function newRow(st) {
        const path = findPath(st.tree, st.cursor.slotId);
        if (!path) return st;
        for (let i = path.length - 1; i >= 1; i--) {
            const fr = path[i], blk = /** @type {BlockNode} */ (fr.parentBlock);
            if (blk.kind === 'matrix') {
                if (fr.slotIdx + 1 < blk.slots.length) {
                    const nx = blk.slots[fr.slotIdx + 1];
                    return withCursor(st, { slotId: nx.id, index: nx.items.length });
                }
                if (fr.grandSlot) return withCursor(st, { slotId: fr.grandSlot.id, index: fr.blockIdx + 1 });
                return st;
            }
            if (blk.kind === 'rows' && blk.meta.equations) {
                const lhs = makeSlot('lhs'), rhs = makeSlot('rhs'), at = (Math.floor(fr.slotIdx / 2) + 1) * 2;
                const nt = mapBlock(st.tree, blk.id, (b) => ({ id: b.id, kind: b.kind, slots: b.slots.slice(0, at).concat([lhs, rhs], b.slots.slice(at)), meta: b.meta }));
                return commitEdit(st, nt, { slotId: lhs.id, index: 0 });
            }
            if (blk.kind === 'rows' || NODE_SPECS[blk.kind].variadic) {
                const added = makeSlot(blk.kind === 'rows' ? 'row' : 'arg'), at = fr.slotIdx + 1;
                const nt = mapBlock(st.tree, blk.id, (b) => ({ id: b.id, kind: b.kind, slots: b.slots.slice(0, at).concat([added], b.slots.slice(at)), meta: b.meta }));
                return commitEdit(st, nt, { slotId: added.id, index: 0 });
            }
        }
        const r0 = makeSlot('row', st.tree.root.items.slice()), r1 = makeSlot('row');
        return commitEdit(st, { root: { id: st.tree.root.id, name: 'root', items: [makeBlock('rows', [r0, r1])] } }, { slotId: r1.id, index: 0 });
    }

    // ── Funkcje brzegowe 1 i 2: toLatex oraz toExpr ────────────────────────────
    /** @type {Record<string, string>} */
    const LEAF_TEX = {
        '*': '\\cdot ', '×': '\\cdot ', '·': '\\cdot ', '÷': '\\div ', '−': '-', '=': '\\mathrel{\\htmlClass{calc-eqrel}{=}}',
        'π': '\\pi ', '∞': '\\infty ', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ',
        '→': '\\to ', '⇌': '\\rightleftharpoons ', '°': '^{\\circ}', '′': '^{\\prime}', '″': '^{\\prime\\prime}',
        '%': '\\%', 'mod': '\\bmod ', 'Δ': '\\Delta ', 'φ': '\\varphi ', 'θ': '\\theta ', ',': '{,}',
    };
    /** @param {LeafNode} leaf */
    const leafToLatex = (leaf) => '\\htmlData{id=' + leaf.id + '}{' + (LEAF_TEX[leaf.value] || (/^[\\{}$&#^_~]$/.test(leaf.value) ? '\\' + leaf.value : leaf.value)) + '}';

    const TRAILING_BINOP_RE = /^[+=*×·÷<>≤≥≠]$/;
    /** Czy ostatni element slotu to urwany operator binarny wymagający okienka-ducha □ w rysunku.
     * @param {Slot} sl @returns {boolean} */
    function hasTrailingBinaryOp(sl) {
        if (!sl.items.length || sl.name === 'target') return false;
        const last = sl.items[sl.items.length - 1];
        if (isBlock(last)) return false;
        if (TRAILING_BINOP_RE.test(last.value)) return true;
        if ((last.value === '-' || last.value === '−') && sl.items.length > 1) {
            const prev = sl.items[sl.items.length - 2];
            return isBlock(prev) || !OP_STOP_RE.test(prev.value);
        }
        return false;
    }

    /** @param {Slot} sl @param {(s: Slot, raw?: boolean, noWrap?: boolean) => string} rSlot @param {string} [side] */
    function renderLimTargetLatex(sl, rSlot, side) {
        let inner = '';
        if (sl.items.length >= 2) {
            const last = sl.items[sl.items.length - 1], prev = sl.items[sl.items.length - 2];
            if (!isBlock(last) && (last.value === '+' || last.value === '-' || last.value === '−') && (isBlock(prev) || !OP_STOP_RE.test(prev.value))) {
                inner = rSlot({ id: sl.id, name: sl.name, items: sl.items.slice(0, -1) }, false, true) + '^{' + leafToLatex(last) + '}';
            }
        }
        if (!inner) inner = rSlot(sl, false, !!side);
        if (side) {
            const last = sl.items[sl.items.length - 1];
            const hasTail = last && !isBlock(last) && (last.value === '+' || last.value === '-' || last.value === '−');
            if (!hasTail) inner += '^{' + side + '}';
            if (sl.items.length) return '\\htmlData{slot=' + sl.id + ',scope=' + sl.name + '}{' + inner + '}';
            return inner;
        }
        if (sl.items.length >= 2 && inner.indexOf('scope=' + sl.name) < 0) {
            return '\\htmlData{slot=' + sl.id + ',scope=' + sl.name + '}{' + inner + '}';
        }
        return inner;
    }

    /** @param {Item} it @returns {boolean} */
    const isOpLatexBlock = (it) => isBlock(it) && (
        (it.kind === 'fn' && it.meta.name !== 'floor' && it.meta.name !== 'ceil') ||
        it.kind === 'logb' || it.kind === 'lim' || it.kind === 'integral' || it.kind === 'sum' || it.kind === 'prod'
    );

    /** @param {Tree} tree @param {Cursor | null} [cursor] @param {{ caret?: boolean }} [opts] @returns {string} */
    function toLatex(tree, cursor, opts) {
        const showCaret = !opts || opts.caret !== false;
        /** @param {Slot} sl @param {boolean} [mirror] @param {boolean} [noWrap] @returns {string} */
        function renderSlot(sl, mirror, noWrap) {
            const isActive = !mirror && !!cursor && cursor.slotId === sl.id;
            if (!sl.items.length) {
                if (sl.id === tree.root.id) return isActive && showCaret ? '\\htmlData{caret=1}{}' : '';
                const sq = '\\htmlClass{' + (isActive ? 'calc-slot calc-slot--active' : 'calc-slot') + '}{\\square}';
                return mirror ? sq : '\\htmlData{slot=' + sl.id + ',id=' + sl.id + '}{' + sq + '}';
            }
            let out = '';
            const cIdx = isActive ? Math.max(0, Math.min(/** @type {Cursor} */ (cursor).index, sl.items.length)) : -1;
            for (let i = 0; i < sl.items.length; i++) {
                if (showCaret && i === cIdx) out += '\\htmlData{caret=1}{}';
                const it = sl.items[i];
                if (isBlock(it)) {
                    if (i > 0 && isOpLatexBlock(it)) {
                        const prev = sl.items[i - 1];
                        if (isBlock(prev) || (!OP_STOP_RE.test(prev.value) && !/^[\[(\{]$/.test(prev.value) && prev.value !== 'mod')) {
                            out += '\\,';
                        }
                    }
                    out += NODE_SPECS[it.kind].toLatex(it, renderSlot);
                    continue;
                }
                if (!mirror && it.kind === 'ch' && /^[0-9]$/.test(it.value)) {
                    let j = i + 1;
                    let digits = it.value;
                    while (j < sl.items.length && !(showCaret && j === cIdx)) {
                        const nx = sl.items[j];
                        if (isBlock(nx) || nx.kind !== 'ch' || !/^[0-9]$/.test(nx.value)) break;
                        digits += nx.value;
                        j++;
                    }
                    out += '\\htmlData{id=' + it.id + '}{' + digits + '}';
                    i = j - 1;
                    continue;
                }
                out += mirror ? (LEAF_TEX[it.value] || it.value) : leafToLatex(it);
            }
            if (showCaret && cIdx === sl.items.length) out += '\\htmlData{caret=1}{}';
            if (!mirror && hasTrailingBinaryOp(sl)) out += '\\htmlClass{calc-slot calc-slot--ghost}{\\square}';
            if (!mirror && !noWrap && sl.id !== tree.root.id) {
                return '\\htmlData{slot=' + sl.id + ',scope=' + sl.name + '}{' + out + '}';
            }
            return out;
        }
        return renderSlot(tree.root, false, false);
    }

    /** @typedef {{ start: number, end: number, empty: boolean, offsets: number[] }} SlotExprSpan */
    const MK_OPEN = '\uE000';
    const MK_CLOSE = '\uE001';
    const CELL_COMMA_RE = /(\d(?:\uE000[^\uE001]*\uE001)*),(?=(?:\uE000[^\uE001]*\uE001)*\d)/g; // „1,5” ze znacznikami pozycji między znakami

    /** Buduje tekst wyrażenia oraz dokładne mapowanie pozycji każdego slotu i indeksu (jedno źródło prawdy).
     * @param {Tree} tree @returns {{ expr: string, slots: Record<string, SlotExprSpan> }} */
    function toExprMap(tree) {
        /** @param {Slot} sl @param {boolean} [compactFrac] @returns {string} */
        function renderSlot(sl, compactFrac) {
            if (compactFrac) {
                const fr = singleSimpleFrac(sl);
                if (fr) {
                    return MK_OPEN + 'S:' + sl.id + MK_CLOSE +
                        MK_OPEN + 'A:' + sl.id + ':0' + MK_CLOSE +
                        renderSlot(fr.slots[0]) + '/' + renderSlot(fr.slots[1]) +
                        MK_OPEN + 'A:' + sl.id + ':1' + MK_CLOSE +
                        MK_OPEN + 'Z:' + sl.id + MK_CLOSE;
                }
            }
            if (!sl.items.length) {
                if (sl.id === tree.root.id) return MK_OPEN + 'A:' + sl.id + ':0' + MK_CLOSE + MK_OPEN + 'Z:' + sl.id + MK_CLOSE;
                return MK_OPEN + 'E:' + sl.id + MK_CLOSE + SLOT_CH + MK_OPEN + 'Z:' + sl.id + MK_CLOSE;
            }
            let out = MK_OPEN + 'S:' + sl.id + MK_CLOSE;
            for (let i = 0; i < sl.items.length; i++) {
                out += MK_OPEN + 'A:' + sl.id + ':' + i + MK_CLOSE;
                const it = sl.items[i];
                if (!isBlock(it)) { out += it.value === 'mod' ? ' mod ' : it.value; continue; }
                let s = NODE_SPECS[it.kind].toExpr(it, renderSlot);
                if (it.kind === 'frac' && /(?:[/÷:^]|:[−-])$/.test(sl.items.slice(Math.max(0, i - 2), i).map((x) => (isBlock(x) ? 'B' : x.value)).join(''))) s = '(' + s + ')';
                out += s;
            }
            out += MK_OPEN + 'A:' + sl.id + ':' + sl.items.length + MK_CLOSE + MK_OPEN + 'Z:' + sl.id + MK_CLOSE;
            return out;
        }
        const raw = renderSlot(tree.root);
        /** @type {Record<string, SlotExprSpan>} */ const slots = Object.create(null);
        let expr = '';
        let i = 0;
        while (i < raw.length) {
            if (raw[i] === MK_OPEN) {
                const end = raw.indexOf(MK_CLOSE, i + 1);
                if (end > i) {
                    const parts = raw.slice(i + 1, end).split(':');
                    const tag = parts[0], id = parts[1], pos = expr.length;
                    if (tag === 'E') {
                        if (!slots[id]) slots[id] = { start: pos, end: pos + 1, empty: true, offsets: [pos] };
                    } else if (tag === 'S') {
                        if (!slots[id]) slots[id] = { start: pos, end: pos, empty: false, offsets: [] };
                    } else if (tag === 'A') {
                        const idx = Number(parts[2]);
                        if (!slots[id]) slots[id] = { start: pos, end: pos, empty: false, offsets: [] };
                        if (slots[id].offsets[idx] === undefined) slots[id].offsets[idx] = pos;
                    } else if (tag === 'Z') {
                        if (slots[id] && slots[id].end <= slots[id].start) slots[id].end = pos;
                    }
                    i = end + 1;
                    continue;
                }
            }
            expr += raw[i++];
        }
        return { expr: expr, slots: slots };
    }

    /** @param {Tree} tree @returns {string} */
    const toExpr = (tree) => toExprMap(tree).expr;

    /** Zamienia kursor w drzewie na zakres [start, end] w stringu #calcExpr (dla pustego slotu zaznacza □).
     * @param {Tree} tree @param {Cursor} cursor @returns {{ start: number, end: number }} */
    function cursorToRange(tree, cursor) {
        const m = toExprMap(tree);
        const sp = cursor ? m.slots[cursor.slotId] : null;
        if (!sp) return { start: m.expr.length, end: m.expr.length };
        if (sp.empty) return { start: sp.start, end: sp.end };
        const idx = Math.max(0, Math.min(cursor.index, sp.offsets.length - 1));
        const p = sp.offsets[idx] != null ? sp.offsets[idx] : sp.end;
        return { start: p, end: p };
    }

    /** Zamienia pozycję [start, end] ze stringa #calcExpr na najbliższy kursor w drzewie.
     * @param {Tree} tree @param {number} start @param {number} [end] @returns {Cursor} */
    function cursorFromRange(tree, start, end) {
        const m = toExprMap(tree);
        const s = Math.max(0, Math.min(Number(start) || 0, m.expr.length));
        const e = end != null ? Math.max(s, Math.min(Number(end), m.expr.length)) : s;
        // 1. Dokładne trafienie w pusty slot □
        for (const id of Object.keys(m.slots)) {
            const sp = m.slots[id];
            if (sp.empty && ((s === sp.start && e === sp.end) || (s === e && (s === sp.start || s === sp.end)))) {
                return { slotId: id, index: 0 };
            }
        }
        // 2. Najgłębszy (najwęższy) slot zawierający punkt s z dokładnym przystankiem
        /** @type {{ slotId: string, index: number, width: number, dist: number } | null} */
        let best = null;
        for (const id of Object.keys(m.slots)) {
            const sp = m.slots[id];
            if (sp.empty) continue;
            const width = sp.end - sp.start;
            const inside = s >= sp.start && s <= sp.end;
            for (let idx = 0; idx < sp.offsets.length; idx++) {
                const dist = Math.abs(sp.offsets[idx] - s);
                const rank = inside ? dist : dist + 10000;
                if (!best || rank < best.dist || (rank === best.dist && width < best.width)) {
                    best = { slotId: id, index: idx, width: width, dist: rank };
                }
            }
        }
        return best ? { slotId: best.slotId, index: best.index } : { slotId: tree.root.id, index: tree.root.items.length };
    }

    /** Dokąd po edycji drzewa trafił znak, który w tekście starego stał na pozycji pos; -1, gdy już go nie ma.
     * @param {Tree} oldTree @param {Tree} newTree @param {number} pos @returns {number} */
    function trackPos(oldTree, newTree, pos) {
        /** @param {Tree} tree @param {(leaf: Item, at: number) => boolean} test @returns {{ id: string, at: number } | null} */
        function leafWhere(tree, test) {
            const slots = toExprMap(tree).slots;
            /** @param {Slot} sl @returns {{ id: string, at: number } | null} */
            const walk = (sl) => {
                for (let i = 0; i < sl.items.length; i++) {
                    const it = sl.items[i], at = slots[sl.id] ? slots[sl.id].offsets[i] : undefined;
                    if (!isBlock(it)) { if (at !== undefined && test(it, at)) return { id: it.id, at: at }; continue; }
                    for (const sub of it.slots) { const hit = walk(sub); if (hit) return hit; }
                }
                return null;
            };
            return walk(tree.root);
        }
        const old = leafWhere(oldTree, (it, at) => at === pos), now = old && leafWhere(newTree, (it) => it.id === old.id);
        return now ? now.at : -1;
    }

    /** Dopasowuje stabilne ID starego drzewa do odbudowanego (np. po fromExpr), aby FormulaFlow zachował ciągłość ruchu.
     * @param {Tree | null} oldTree @param {Tree | null} newTree @returns {Tree | null} */
    function reconcileIds(oldTree, newTree) {
        if (!oldTree || !newTree) return newTree;
        /** @param {Item} a @param {Item} b @returns {boolean} */
        function sameKey(a, b) {
            if (a.kind !== b.kind) return false;
            if (!isBlock(a) && !isBlock(b)) return a.value === b.value;
            if (isBlock(a) && isBlock(b)) {
                return a.meta.name === b.meta.name && a.meta.variant === b.meta.variant &&
                    !!a.meta.definite === !!b.meta.definite && a.meta.style === b.meta.style &&
                    !!a.meta.hasOrder === !!b.meta.hasOrder && !!a.meta.hasAt === !!b.meta.hasAt &&
                    !!a.meta.equations === !!b.meta.equations && !!a.meta.seconds === !!b.meta.seconds &&
                    a.meta.rows === b.meta.rows && a.meta.cols === b.meta.cols &&
                    a.slots.length === b.slots.length;
            }
            return false;
        }
        /** @param {Slot} oSl @param {Slot} nSl @returns {Slot} */
        function matchSlot(oSl, nSl) {
            const oIt = oSl.items, nIt = nSl.items;
            let pre = 0, suf = 0;
            const minL = Math.min(oIt.length, nIt.length);
            while (pre < minL && sameKey(oIt[pre], nIt[pre])) pre++;
            while (suf < minL - pre && sameKey(oIt[oIt.length - 1 - suf], nIt[nIt.length - 1 - suf])) suf++;
            const nextItems = nIt.map((it, idx) => {
                let matched = null;
                if (idx < pre) matched = oIt[idx];
                else if (idx >= nIt.length - suf) matched = oIt[oIt.length - (nIt.length - idx)];
                if (!matched) return it;
                if (!isBlock(it)) return { id: matched.id, kind: it.kind, value: it.value };
                const ob = /** @type {BlockNode} */ (matched);
                return {
                    id: ob.id, kind: it.kind, meta: it.meta,
                    slots: it.slots.map((s, si) => matchSlot(ob.slots[si], s)),
                };
            });
            return { id: oSl.id, name: nSl.name, items: nextItems };
        }
        return { root: matchSlot(oldTree.root, newTree.root) };
    }

    /** Wstawia szablon tekstowy (np. z klawisza Wzorów) sparsowany przez fromExpr do bieżącego slotu.
     * @param {EditorState} st @param {string} tpl @returns {EditorState | null} */
    function insertTemplate(st, tpl) {
        const parsed = fromExpr(tpl);
        if (!parsed || !parsed.root.items.length) return null;
        const sl = findSlot(st.tree, st.cursor.slotId);
        if (!sl) return null;
        const idx = Math.max(0, Math.min(st.cursor.index, sl.items.length));
        const added = parsed.root.items;
        let pull = 0;
        if (added.length === 1 && isBlock(added[0]) && !added[0].slots[0].items.length) {
            const bSpec = NODE_SPECS[added[0].kind];
            const cmdLeadEmpty = added[0].kind === 'cmd' && Array.isArray(added[0].meta.parts) && added[0].meta.parts[0] === '';
            const wrapMode = bSpec.wrapPrev || (cmdLeadEmpty ? 'term' : false);
            if (wrapMode) {
                pull = pullPrevCount(sl.items, idx, wrapMode);
                if (pull > 0) added[0].slots[0].items = sl.items.slice(idx - pull, idx);
            }
        }
        const nextTree = mapSlot(st.tree, sl.id, (s) => ({
            id: s.id, name: s.name,
            items: s.items.slice(0, idx - pull).concat(added, s.items.slice(idx)),
        }));
        /** @param {Item[]} list @returns {string | null} */
        function firstEmptySlot(list) {
            for (const it of list) {
                if (!isBlock(it)) continue;
                for (const sub of it.slots) {
                    if (!sub.items.length) return sub.id;
                    const inner = firstEmptySlot(sub.items);
                    if (inner) return inner;
                }
            }
            return null;
        }
        const emptyId = firstEmptySlot(added);
        const nextCur = emptyId ? { slotId: emptyId, index: 0 } : { slotId: sl.id, index: idx - pull + added.length };
        return commitEdit(st, nextTree, nextCur);
    }

    // ── Funkcja brzegowa 3: fromExpr(str) ──────────────────────────────────────
    /** @type {Record<string, string>} */
    const PL_FOLD = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z' };
    /** @param {string} s */
    const fold = (s) => String(s || '').toLowerCase().replace(/[ąćęłńóśźż]/g, (c) => PL_FOLD[c] || c);
    const NL_NON_MATH_RE = /\d{1,2}:\d{2}|(?:^|[^a-z])(?:pogoda|prognoza|weather|forecast|temperatura|odczuwalna|dojazd|trasa|jutro|pojutrze|wczoraj|dzis|dzisiaj|czas|godzina|akcje|gielda|kurs|dni|godzin|minut|tygodni|miesiecy|lat|brutto|netto|vat|pit|pensja|rabat|rabatu|napiwek|przelicz|zamien|podziel)(?![a-z])/;
    const UNIT_RE = /(?:^|[\d\s/·*])(?:kg|mg|dg|dkg|km|cm|mm|dm|um|nm|ml|dl|cl|hl|kWh|MWh|Wh|kJ|MJ|GJ|kW|MW|GW|mW|Hz|kHz|MHz|GHz|Pa|hPa|kPa|MPa|bar|mbar|psi|atm|kN|mN|mV|kV|mA|kA|ohm|kohm|mohm|Ω|kΩ|MΩ|mph|kph|kmh|lb|lbs|oz|ft|yd|mi|min|sek|sec|ms|px|pt|dpi|ppi|MiB|GiB|KiB|MB|GB|KB|TB|zł|pln|eur|usd|gbp|chf)(?![a-ząćęłńóśźż]|\s*\()/i;
    const FN_LIST = [
        'arccosec', 'arccsc', 'arcsec', 'arcsin', 'arccos', 'arcctg', 'arccot', 'arctgh', 'arcoth', 'arctg', 'arctan',
        'arsinh', 'arcosh', 'artgh', 'artanh', 'arsech', 'arcsch', 'odchylenie', 'wariancja', 'mediana', 'nthroot',
        'median', 'sinh', 'cosh', 'tanh', 'tgh', 'ctgh', 'coth', 'sech', 'csch', 'cosec', 'csc', 'sqrt', 'cbrt',
        'round', 'floor', 'ceil', 'binom', 'sign', 'suma', 'rank', 'sin', 'cos', 'tg', 'tan', 'ctg', 'cot', 'sec', 'ln',
        'log', 'exp', 'sgn', 'abs', 'min', 'max', 'avg', 'sum', 'nwd', 'nww', 'det', 'inv', 'tr',
    ].sort((a, b) => b.length - a.length);
    const CMD_PREFIX_RE = /^(rozwiąż|uprość|rozłóż|miejsca\s+zerowe|delta|wierzchołek|postać\s+kanoniczna|dzielniki|ciąg|wyznacznik|macierz\s+odwrotna|odwrotna|transpozycja|ślad|slad|rząd|rzad|gauss|cramer)\s+(.+)$/i;

    /** @param {string} s */
    function hasBalancedDelims(s) {
        /** @type {string[]} */ const st = [];
        const pair = { ')': '(', ']': '[', '}': '{' };
        for (const c of s) {
            if (c === '(' || c === '[' || c === '{') st.push(c);
            else if (c === ')' || c === ']' || c === '}') if (!st.length || st.pop() !== pair[/** @type {')'} */ (c)]) return false;
        }
        return !st.length;
    }
    /** @param {string} s @param {number} openIdx */
    function findClose(s, openIdx) {
        const open = s[openIdx], close = open === '(' ? ')' : open === '[' ? ']' : open === '{' ? '}' : '|';
        if (open === '|') return s.indexOf('|', openIdx + 1);
        let d = 0;
        for (let i = openIdx; i < s.length; i++) {
            if (s[i] === open) d++;
            else if (s[i] === close && --d === 0) return i;
        }
        return -1;
    }
    /** @param {string} s @param {string} sep @returns {string[]} */
    function splitTopLevel(s, sep) {
        /** @type {string[]} */ const out = [];
        let d = 0, bars = 0, start = 0;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '(' || c === '[' || c === '{') d++;
            else if (c === ')' || c === ']' || c === '}') d--;
            else if (c === '|') bars++;
            else if (c === sep && d === 0 && bars % 2 === 0) { out.push(s.slice(start, i)); start = i + 1; }
        }
        out.push(s.slice(start));
        return out;
    }
    /** @param {string} s @param {RegExp} re @param {boolean} [last] @returns {{ index: number, match: RegExpExecArray } | null} */
    function findTopMatch(s, re, last) {
        let d = 0, bars = 0;
        /** @type {{ index: number, match: RegExpExecArray } | null} */ let hit = null;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '(' || c === '[' || c === '{') d++;
            else if (c === ')' || c === ']' || c === '}') d--;
            else if (c === '|') bars++;
            else if (d === 0 && bars % 2 === 0) {
                const m = re.exec(s.slice(i));
                if (m) { hit = { index: i, match: m }; if (!last) return hit; }
            }
        }
        return hit;
    }
    /** @param {string} s */
    const peelOneParen = (s) => { const t = s.trim(); return t.length >= 2 && t[0] === '(' && findClose(t, 0) === t.length - 1 ? t.slice(1, -1) : t; };
    /** @param {Item[]} items */
    const unwrapSingleParen = (items) => items.length === 1 && isBlock(items[0]) && items[0].kind === 'paren' && items[0].meta.style === '()' ? items[0].slots[0].items : items;
    /** @param {string} rest @returns {{ name: string, pow: string, len: number } | null} */
    function matchKnownFn(rest) {
        const lower = rest.toLowerCase();
        for (const nm of FN_LIST) {
            if (!lower.startsWith(nm)) continue;
            const m = /^(?:\^(\d+))?\(/.exec(rest.slice(nm.length));
            if (m) return { name: rest.slice(0, nm.length), pow: m[1] || '', len: nm.length + m[0].length };
        }
        return null;
    }

    /** Znajduje pojedynczy znak „=” na poziomie 0 nawiasów (bez <=, >=, !=, ==); -1 gdy brak lub > 1.
     * @param {string} s @returns {number} */
    function findSingleTopEq(s) {
        let d = 0, bars = 0, hit = -1;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '(' || c === '[' || c === '{') d++;
            else if (c === ')' || c === ']' || c === '}') d--;
            else if (c === '|') bars++;
            else if (c === '=' && d === 0 && bars % 2 === 0) {
                const prev = s[i - 1], next = s[i + 1];
                if (prev === '<' || prev === '>' || prev === '!' || prev === '=' || next === '=') continue;
                if (hit >= 0) return -1;
                hit = i;
            }
        }
        return hit;
    }

    /** „max(1, 2)” w komórce macierzy → „max(1; 2)”: drzewo nie pamięta spacji, a „1,2” w komórce to liczba 1,2. Długość bez zmian.
     * @param {string} s @returns {string} */
    function argSemis(s) {
        if (!/\[[\s\S]*(?:max|min)\(/i.test(s)) return s;
        /** @type {boolean[]} */ const fn = [];
        let out = '', cell = 0;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (c === '[') cell++; else if (c === ']') cell--;
            else if (c === '(') fn.push(/(?:^|[^a-zA-ZÀ-ſ_])(?:max|min)$/i.test(s.slice(0, i)));
            else if (c === ')') fn.pop();
            out += c === ',' && cell > 0 && fn[fn.length - 1] && /\s/.test(s.charAt(i + 1)) ? ';' : c;
        }
        return out;
    }

    /** @param {string} raw @returns {Tree | null} */
    function fromExpr(raw) {
        if (raw == null) return null;
        const src = argSemis(String(raw).trim());
        if (!src) return createTree();
        if (!hasBalancedDelims(src) || NL_NON_MATH_RE.test(fold(src)) || UNIT_RE.test(src) || FNS.unitSlash(src) || FNS.mixedCommas(src)) return null;

        /** @param {string} s @returns {Item[] | null} */
        function parseSlotItems(s) {
            const t = s.trim();
            if (!t || t === SLOT_CH) return [];
            if (!/^ciąg\s+/i.test(t)) {
                const rowParts = splitTopLevel(t, ';');
                if (rowParts.length >= 2 && rowParts.length <= 6) {
                    const eqSplits = rowParts.map((p) => {
                        const eqI = findSingleTopEq(p);
                        return eqI >= 0 ? [p.slice(0, eqI), p.slice(eqI + 1)] : null;
                    });
                    const hasEqSlot = eqSplits.every(Boolean) && eqSplits.some((pair) => {
                        const l = /** @type {string[]} */ (pair)[0].trim(), r = /** @type {string[]} */ (pair)[1].trim();
                        return l === SLOT_CH || r === SLOT_CH;
                    });
                    if (hasEqSlot) {
                        /** @type {Slot[]} */ const eqSlots = [];
                        for (const pair of /** @type {string[][]} */ (eqSplits)) {
                            const lI = parseSlotItems(pair[0]), rI = parseSlotItems(pair[1]);
                            if (!lI || !rI) return null;
                            eqSlots.push(makeSlot('lhs', lI), makeSlot('rhs', rI));
                        }
                        return [makeBlock('rows', eqSlots, { equations: true })];
                    }
                    const slots = [];
                    for (const p of rowParts) { const it = parseSlotItems(p); if (!it) return null; slots.push(makeSlot('row', it)); }
                    return [makeBlock('rows', slots)];
                }
            }
            const czyM = /^czy\s+(.+?)\s+jest\s+pierwsza$/i.exec(t);
            if (czyM) { const b = parseSlotItems(czyM[1]); return b ? [makeBlock('cmd', [makeSlot('body', b)], { cmd: 'czy', parts: ['czy ', ' jest pierwsza'] })] : null; }
            const degRadM = /^(.+?)°\s+na\s+rad$/i.exec(t);
            if (degRadM) { const b = parseSlotItems(degRadM[1]); return b ? [makeBlock('cmd', [makeSlot('body', b)], { cmd: 'na', parts: ['', '° na rad'] })] : null; }
            const radDegM = /^(.+?)\s+rad\s+na\s+°$/i.exec(t);
            if (radDegM) { const b = parseSlotItems(radDegM[1]); return b ? [makeBlock('cmd', [makeSlot('body', b)], { cmd: 'na', parts: ['', ' rad na °'] })] : null; }
            const naM = /^(.+?)\s+na\s+(bin|hex|dec|rad|°)$/i.exec(t);
            if (naM) { const b = parseSlotItems(naM[1]); return b ? [makeBlock('cmd', [makeSlot('body', b)], { cmd: 'na', parts: ['', ' na ' + naM[2]] })] : null; }
            const dlaM = /^(.+?)\s+dla\s+([a-z])\s*=\s*(\S+)$/i.exec(t);
            if (dlaM) { const b = parseSlotItems(dlaM[1]), a = parseSlotItems(dlaM[3]); return b && a ? [makeBlock('cmd', [makeSlot('body', b), makeSlot('at', a)], { cmd: 'dla', parts: ['', ' dla ' + dlaM[2] + '=', ''] })] : null; }
            const stM = /^styczna\s+(.+?)\s+w\s+x\s*=\s*(\S+)$/i.exec(t);
            if (stM) { const b = parseSlotItems(stM[1]), a = parseSlotItems(stM[2]); return b && a ? [makeBlock('cmd', [makeSlot('body', b), makeSlot('at', a)], { cmd: 'styczna', parts: ['styczna ', ' w x=', ''] })] : null; }
            const miedzyM = /^pole\s+między\s+(.+?)\s+i\s+(.+)$/i.exec(t);
            if (miedzyM) { const a = parseSlotItems(miedzyM[1]), b = parseSlotItems(miedzyM[2]); return a && b ? [makeBlock('cmd', [makeSlot('body', a), makeSlot('arg', b)], { cmd: 'pole między', parts: ['pole między ', ' i ', ''] })] : null; }
            const podM = /^pole\s+pod\s+(.+?)\s+od\s+(\S+)\s+do\s+(\S+)$/i.exec(t);
            if (podM) {
                const b = parseSlotItems(podM[1]), f = parseSlotItems(podM[2]), to = parseSlotItems(podM[3]);
                return b && f && to ? [makeBlock('cmd', [makeSlot('body', b), makeSlot('from', f), makeSlot('to', to)], { cmd: 'pole pod', parts: ['pole pod ', ' od ', ' do ', ''] })] : null;
            }
            const pochOrdM = /^pochodna\s+rz[eę]du\s+(\S+)\s+z\s+([\s\S]+)$/i.exec(t);
            if (pochOrdM) {
                const o = parseSlotItems(peelOneParen(pochOrdM[1])), b = parseSlotItems(pochOrdM[2]);
                return o && b ? [makeBlock('deriv', [makeSlot('order', o), makeSlot('var', [makeLeaf('x')]), makeSlot('body', b)], { style: 'leibniz', hasOrder: true, hasAt: false })] : null;
            }
            const pochM = /^pochodna\s+([\s\S]+)$/i.exec(t);
            if (pochM) {
                let bStr = pochM[1].trim(), atStr = null, vStr = 'x';
                const atHit = findTopMatch(bStr, /^\s+w\s+([a-z])\s*=\s*(\S+)$/i, true);
                if (atHit) { vStr = atHit.match[1]; atStr = atHit.match[2]; bStr = bStr.slice(0, atHit.index).trim(); }
                const b = parseSlotItems(bStr), a = atStr != null ? parseSlotItems(atStr) : null;
                if (!b || (atStr != null && !a)) return null;
                return atStr != null
                    ? [makeBlock('deriv', [makeSlot('var', [makeLeaf(vStr)]), makeSlot('body', b), makeSlot('at', /** @type {Item[]} */ (a))], { style: 'leibniz', hasOrder: false, hasAt: true })]
                    : [makeBlock('cmd', [makeSlot('body', b)], { cmd: 'pochodna', parts: ['pochodna ', ''] })];
            }
            const cmdM = CMD_PREFIX_RE.exec(t);
            if (cmdM) { const b = parseSlotItems(cmdM[2]); return b ? [makeBlock('cmd', [makeSlot('body', b)], { cmd: cmdM[1], parts: [cmdM[1] + ' ', ''] })] : null; }
            const seqM = /^([a-z]|□)_(?:\(([^()]+)\)|([a-z0-9]|□))\s*=\s*([\s\S]+)$/i.exec(t);
            if (seqM) {
                const nm = parseSlotItems(seqM[1]), ix = parseSlotItems(seqM[2] != null ? seqM[2] : seqM[3]), bd = parseSlotItems(seqM[4]);
                return nm && ix && bd ? [makeBlock('seq', [makeSlot('name', nm), makeSlot('idx', ix), makeSlot('body', bd)])] : null;
            }
            const mixM = /^([−-]\s*)?(\d+|□)\s+(\d+|□)\s*\/\s*(\d+|□)$/.exec(t);
            if (mixM) {
                const w = parseSlotItems(mixM[2]), n = parseSlotItems(mixM[3]), d = parseSlotItems(mixM[4]);
                if (!w || !n || !d) return null;
                const node = makeBlock('mixed', [makeSlot('whole', w), makeSlot('num', n), makeSlot('den', d)]);
                return mixM[1] ? [makeLeaf('-'), node] : [node];
            }
            return parseInline(t);
        }

        /** @param {string} s @returns {Item[] | null} */
        function parseInline(s) {
            /** @type {Item[]} */ const items = [];
            let i = 0;

            /** @param {boolean} [unwrapParen] @returns {Item[] | null} */
            function readPrimary(unwrapParen) {
                while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++;
                if (i >= s.length) return null;
                const c = s[i], rest = s.slice(i);
                const dmsM = /^(\d+(?:[.,]\d+)?|[a-z]|□)°(\d+(?:[.,]\d+)?|[a-z]|□)′(?:(\d+(?:[.,]\d+)?|[a-z]|□)″)?/.exec(rest);
                if (dmsM) {
                    const dI = parseSlotItems(dmsM[1]), mI = parseSlotItems(dmsM[2]), sI = dmsM[3] != null ? parseSlotItems(dmsM[3]) : null;
                    if (!dI || !mI || (dmsM[3] != null && !sI)) return null;
                    i += dmsM[0].length;
                    const slots = dmsM[3] != null
                        ? [makeSlot('deg', dI), makeSlot('min', mI), makeSlot('sec', /** @type {Item[]} */ (sI))]
                        : [makeSlot('deg', dI), makeSlot('min', mI)];
                    return [makeBlock('dms', slots, { seconds: dmsM[3] != null })];
                }
                if (c === '(' || c === '[' || c === '{') {
                    const cl = findClose(s, i);
                    if (cl < 0) return null;
                    if (c === '[' && s[i + 1] === '[' && s.slice(i, cl + 1).indexOf('|') < 0) {
                        const matInner = s.slice(i + 1, cl).trim();
                        const rowStrs = splitTopLevel(matInner, ',').map((r) => r.trim());
                        if (rowStrs.length >= 1 && rowStrs.length <= 6 && rowStrs.every((r) => r.startsWith('[') && findClose(r, 0) === r.length - 1)) {
                            const parsedRows = FNS.matrixCells(rowStrs.map((r) => r.slice(1, -1)));
                            if (!parsedRows) return null; // „1,5, 2”: drzewo zgubiłoby spację i z 1,5 zrobiło 1 i 5
                            const cols = parsedRows[0].length;
                            if (cols >= 1 && cols <= 6 && parsedRows.every((pr) => pr.length === cols)) {
                                /** @type {Slot[]} */ const mSlots = [];
                                let okMat = true;
                                for (let ri = 0; ri < parsedRows.length && okMat; ri++) {
                                    for (let ci = 0; ci < cols && okMat; ci++) {
                                        const cellItems = parseSlotItems(parsedRows[ri][ci]);
                                        if (!cellItems) okMat = false;
                                        else mSlots.push(makeSlot('c' + ri + '_' + ci, cellItems));
                                    }
                                }
                                if (okMat) {
                                    i = cl + 1;
                                    return [makeBlock('matrix', mSlots, { rows: parsedRows.length, cols: cols })];
                                }
                            }
                        }
                    }
                    if (c === '[' && !FNS.matrixCells([s.slice(i + 1, cl)])) return null; // wektor „[1,5, 2]”, jak wyżej
                    const inner = parseSlotItems(s.slice(i + 1, cl));
                    if (!inner) return null;
                    i = cl + 1;
                    if (c === '(' && (s[i] === '′' || s[i] === "'")) { i++; return [makeBlock('deriv', [makeSlot('body', inner)], { style: 'prime', hasOrder: false, hasAt: false })]; }
                    if (unwrapParen && c === '(') return inner;
                    return [makeBlock('paren', [makeSlot('body', inner)], { style: c === '[' ? '[]' : c === '{' ? '{}' : '()' })];
                }
                if (c === '|') {
                    const cl = findClose(s, i);
                    const body = cl > i ? parseSlotItems(s.slice(i + 1, cl)) : null;
                    if (!body) return null;
                    i = cl + 1;
                    return [makeBlock('abs', [makeSlot('body', body)])];
                }
                if (c === '√' || c === '∛' || c === '∜') {
                    i++;
                    const rad = readPrimary(true);
                    if (!rad) return null;
                    return [c === '√'
                        ? makeBlock('sqrt', [makeSlot('rad', rad)])
                        : makeBlock('nroot', [makeSlot('deg', [makeLeaf(c === '∛' ? '3' : '4')]), makeSlot('rad', rad)], { shorthand: c })];
                }
                if (/^log_/i.test(rest)) {
                    const au = i + 4;
                    let bSrc = null, np = -1;
                    if (s[au] === '(') { const bc = findClose(s, au); if (bc > au) { bSrc = s.slice(au + 1, bc); np = bc + 1; } }
                    else { const bm = /^(\d+(?:[.,]\d+)?|[a-z]|□)/i.exec(s.slice(au)); if (bm) { bSrc = bm[1]; np = au + bm[0].length; } }
                    if (bSrc != null && s[np] === '(') {
                        const ac = findClose(s, np);
                        const bI = ac > np ? parseSlotItems(bSrc) : null, aI = ac > np ? parseSlotItems(s.slice(np + 1, ac)) : null;
                        if (!bI || !aI) return null;
                        i = ac + 1;
                        return [makeBlock('logb', [makeSlot('base', bI), makeSlot('arg', aI)])];
                    }
                }
                const combM = /^(C|V|P)\(/.exec(rest);
                if (combM && (i === 0 || !/[a-zA-Z]/.test(s[i - 1]))) {
                    const cl = findClose(s, i + 1);
                    const args = cl > i ? splitTopLevel(s.slice(i + 2, cl), ';') : [];
                    const v = combM[1];
                    if ((v === 'P' && args.length === 1) || (v !== 'P' && args.length === 2)) {
                        const nI = parseSlotItems(args[0]), kI = args[1] != null ? parseSlotItems(args[1]) : null;
                        if (!nI || (v !== 'P' && !kI)) return null;
                        i = cl + 1;
                        return [makeBlock('comb', v === 'P' ? [makeSlot('n', nI)] : [makeSlot('n', nI), makeSlot('k', /** @type {Item[]} */ (kI))], { variant: v })];
                    }
                }
                const fnHit = matchKnownFn(rest);
                if (fnHit) {
                    const ao = i + fnHit.len - 1, ac = findClose(s, ao);
                    if (ac < 0) return null;
                    const args = splitTopLevel(s.slice(ao + 1, ac), ';'), nm = fnHit.name;
                    i = ac + 1;
                    if (nm === 'sqrt' && args.length === 1) { const r = parseSlotItems(args[0]); return r ? [makeBlock('sqrt', [makeSlot('rad', r)])] : null; }
                    if (nm === 'abs' && args.length === 1) { const a = parseSlotItems(args[0]); return a ? [makeBlock('abs', [makeSlot('body', a)])] : null; }
                    if (nm === 'nthroot' && args.length === 2) { const d = parseSlotItems(args[0]), r = parseSlotItems(args[1]); return d && r ? [makeBlock('nroot', [makeSlot('deg', d), makeSlot('rad', r)])] : null; }
                    if (nm === 'binom' && args.length === 2) { const n = parseSlotItems(args[0]), k = parseSlotItems(args[1]); return n && k ? [makeBlock('comb', [makeSlot('n', n), makeSlot('k', k)], { variant: 'C' })] : null; }
                    const slots = [];
                    for (const a of args) { const aI = parseSlotItems(a); if (!aI) return null; slots.push(makeSlot('arg', aI)); }
                    return [makeBlock('fn', slots, { name: nm, pow: fnHit.pow, minArgs: slots.length })];
                }
                if (c === SLOT_CH) {
                    if (unwrapParen || s[i + 1] === '^' || s[i + 1] === '_') { i++; return []; }
                    return null;
                }
                if (/^pi(?![a-z])/i.test(rest)) { i += 2; return [makeLeaf('π')]; }
                if (/^inf(?![a-z])/i.test(rest)) { i += 3; return [makeLeaf('∞')]; }
                const mNum = /^\d+(?:[.,]\d+)?/.exec(rest);
                if (mNum) { i += mNum[0].length; return textToItems(mNum[0]); }
                if (/^[a-ząćęłńóśźż]{3,}/i.test(rest)) return null;
                i++;
                return [makeLeaf(c)];
            }

            /** @returns {Item[] | null} */
            function readDenom() {
                let cur = readPrimary(true);
                if (cur === null) return null;
                while (i < s.length && (s[i] === '^' || s[i] === '_' || s[i] === '²' || s[i] === '³')) {
                    const op = s[i++];
                    if (op === '²' || op === '³') { cur = [makeBlock('pow', [makeSlot('base', cur), makeSlot('exp', [makeLeaf(op === '²' ? '2' : '3')])])]; continue; }
                    const rhs = readPrimary(true);
                    if (rhs === null) return null;
                    cur = [makeBlock(op === '^' ? 'pow' : 'sub', [makeSlot('base', cur), makeSlot(op === '^' ? 'exp' : 'sub', rhs)])];
                }
                return cur;
            }

            while (i < s.length) {
                const ch = s[i];
                if (ch === ' ' || ch === '\t') { i++; continue; }
                const rest = s.slice(i);

                const limPre = /^lim\s+([a-z]|□)\s*(?:→|->)\s*/i.exec(rest);
                if (limPre) {
                    const tStart = i + limPre[0].length;
                    let tEnd = tStart;
                    if (s[tStart] === '(') { const cl = findClose(s, tStart); if (cl < 0) return null; tEnd = cl + 1; }
                    else while (tEnd < s.length && !/\s/.test(s[tEnd])) tEnd++;
                    const bodyStr = s.slice(tEnd).trim();
                    const rawT = peelOneParen(s.slice(tStart, tEnd));
                    let limSide = '';
                    let tParseStr = rawT;
                    if (rawT === SLOT_CH + '+' || rawT === SLOT_CH + '-') { limSide = rawT[1]; tParseStr = SLOT_CH; }
                    const vI = bodyStr ? parseSlotItems(limPre[1]) : null;
                    const tI = vI ? parseSlotItems(tParseStr) : null;
                    const bI = tI ? parseSlotItems(bodyStr) : null;
                    if (!vI || !tI || !bI) return null;
                    items.push(makeBlock('lim', [makeSlot('var', vI), makeSlot('target', tI), makeSlot('body', bI)], { side: limSide }));
                    break;
                }
                const sigPre = /^(Σ|∏)\s*\(\s*([a-z]|□)\s*=/i.exec(rest);
                if (sigPre) {
                    const openP = i + rest.indexOf('('), closeP = findClose(s, openP);
                    if (closeP < 0) return null;
                    const innerH = s.slice(i + sigPre[0].length, closeP), dd = findTopMatch(innerH, /^\.\./), bodyStr = s.slice(closeP + 1).trim();
                    if (!dd || !bodyStr) return null;
                    const vI = parseSlotItems(sigPre[2]), fI = parseSlotItems(innerH.slice(0, dd.index)), tI = parseSlotItems(innerH.slice(dd.index + 2)), bI = parseSlotItems(bodyStr);
                    if (!vI || !fI || !tI || !bI) return null;
                    items.push(makeBlock(sigPre[1] === '∏' ? 'prod' : 'sum', [makeSlot('var', vI), makeSlot('from', fI), makeSlot('to', tI), makeSlot('body', bI)]));
                    break;
                }
                const intM = /^(?:całka|calka|∫)\s+([\s\S]+)$/i.exec(rest);
                if (intM) {
                    let bodyStr = intM[1].trim(), fromStr = null, toStr = null, vStr = 'x';
                    const odHit = findTopMatch(bodyStr, /^\s+od\s+/i, true);
                    if (odHit) {
                        const afterOd = bodyStr.slice(odHit.index + odHit.match[0].length), doHit = findTopMatch(afterOd, /^\s+do\s+/i, true);
                        if (doHit) { fromStr = afterOd.slice(0, doHit.index).trim(); toStr = afterOd.slice(doHit.index + doHit.match[0].length).trim(); bodyStr = bodyStr.slice(0, odHit.index).trim(); }
                    }
                    const dv = /\s+d([a-z]|□)$/i.exec(bodyStr);
                    if (dv) { vStr = dv[1]; bodyStr = bodyStr.slice(0, dv.index).trim(); }
                    const bI = parseSlotItems(bodyStr), vI = parseSlotItems(vStr);
                    if (!bI || !vI) return null;
                    if (fromStr != null && toStr != null) {
                        const fI = parseSlotItems(fromStr), tI = parseSlotItems(toStr);
                        if (!fI || !tI) return null;
                        items.push(makeBlock('integral', [makeSlot('from', fI), makeSlot('to', tI), makeSlot('body', bI), makeSlot('var', vI)], { definite: true }));
                    } else {
                        items.push(makeBlock('integral', [makeSlot('body', bI), makeSlot('var', vI)], { definite: false }));
                    }
                    break;
                }
                const derM = /^d(?:\^(\([^()]+\)|[^\s/]+))?\/d([a-z]|□)(?:\^(\([^()]+\)|\S+))?\s+([\s\S]+)$/.exec(rest);
                if (derM) {
                    let bodyStr = derM[4].trim(), atStr = null;
                    const atHit = findTopMatch(bodyStr, /^\s+w\s+[a-z]\s*=\s*(\S+)$/i, true);
                    if (atHit) { atStr = atHit.match[1]; bodyStr = bodyStr.slice(0, atHit.index).trim(); }
                    const vI = parseSlotItems(derM[2]), bI = parseSlotItems(bodyStr);
                    if (!vI || !bI) return null;
                    /** @type {Slot[]} */ const slots = [];
                    if (derM[1] != null) { const oI = parseSlotItems(peelOneParen(derM[1])); if (!oI) return null; slots.push(makeSlot('order', oI)); }
                    slots.push(makeSlot('var', vI), makeSlot('body', bI));
                    if (atStr != null) { const aI = parseSlotItems(atStr); if (!aI) return null; slots.push(makeSlot('at', aI)); }
                    items.push(makeBlock('deriv', slots, { style: 'leibniz', hasOrder: derM[1] != null, hasAt: atStr != null }));
                    break;
                }
                if (ch === '/') {
                    i++;
                    const cnt = pullPrevCount(items, items.length, 'term');
                    const numItems = unwrapSingleParen(cnt > 0 ? items.splice(items.length - cnt, cnt) : []);
                    const denItems = readDenom();
                    if (denItems === null) return null;
                    items.push(makeBlock('frac', [makeSlot('num', numItems), makeSlot('den', denItems)]));
                    continue;
                }
                if (ch === '^') {
                    i++;
                    const cnt = pullPrevCount(items, items.length, 'atom');
                    const baseRaw = cnt > 0 ? items.splice(items.length - cnt, cnt) : [];
                    if (s.slice(i).startsWith('(1/(')) {
                        const ec = findClose(s, i), dc = ec > 0 ? findClose(s, i + 3) : -1;
                        if (ec > 0 && dc === ec - 1) {
                            const degI = parseSlotItems(s.slice(i + 4, dc));
                            if (degI === null) return null;
                            items.push(makeBlock('nroot', [makeSlot('deg', degI), makeSlot('rad', unwrapSingleParen(baseRaw))]));
                            i = ec + 1;
                            continue;
                        }
                    }
                    const expItems = readPrimary(true);
                    if (expItems === null) return null;
                    const unp = unwrapSingleParen(baseRaw);
                    const baseItems = unp !== baseRaw && unp.length === 1 && isBlock(unp[0]) && unp[0].kind === 'frac' ? unp : baseRaw;
                    items.push(makeBlock('pow', [makeSlot('base', baseItems), makeSlot('exp', expItems)]));
                    continue;
                }
                if (ch === '_') {
                    i++;
                    const cnt = pullPrevCount(items, items.length, 'atom');
                    const baseItems = cnt > 0 ? items.splice(items.length - cnt, cnt) : [];
                    const subItems = readPrimary(true);
                    if (subItems === null) return null;
                    items.push(makeBlock('sub', [makeSlot('base', baseItems), makeSlot('sub', subItems)]));
                    continue;
                }
                if (/^mod(?![a-z])/i.test(rest)) { items.push(makeLeaf('mod')); i += 3; continue; }
                if (rest.startsWith('<=') || rest.startsWith('>=') || rest.startsWith('!=') || rest.startsWith('->')) {
                    items.push(makeLeaf(rest[0] === '<' ? '≤' : rest[0] === '>' ? '≥' : rest[0] === '!' ? '≠' : '→'));
                    i += 2;
                    continue;
                }
                if (ch === '²' || ch === '³') {
                    const cnt = pullPrevCount(items, items.length, 'atom');
                    items.push(makeBlock('pow', [makeSlot('base', cnt > 0 ? items.splice(items.length - cnt, cnt) : []), makeSlot('exp', [makeLeaf(ch === '²' ? '2' : '3')])]));
                    i++;
                    continue;
                }
                const prim = readPrimary(false);
                if (!prim) return null;
                items.push(...prim);
            }
            return items;
        }

        const rootItems = parseSlotItems(src);
        return rootItems ? { root: makeSlot('root', rootItems) } : null;
    }

    /** Zapis do POKAZANIA (historia, szary wiersz, wykres): „(10)/(4)” → „10/4”, „x^(2)” → „x^2”. Nawias znika tylko wokół jednej liczby
     *  lub litery i tylko tam, gdzie nic nie skleja: nie po liczbie, literze, nawiasie (mnożenie, argument funkcji) i nie przed nimi.
     *  toExpr zostaje z nawiasami, bo od niego liczą się pozycje kursora.
     * @param {string} s @returns {string} */
    function prettyExpr(s) {
        return String(s || '').replace(/\(([0-9]+(?:[.,][0-9]+)?|[a-zπ])\)/gi, (m, v, at, all) => {
            const prev = all.slice(0, at).trimEnd().slice(-1), rest = all.slice(at + m.length);
            if (prev && !/[-+−*×·÷/=<>≤≥≠(;^]/.test(prev)) return m;
            // silnik zjada spacje: „2^(3) 3” → „2^33”, „x^(n) x” → „x^nx”; „x^(2) dx” zostaje czytelne
            const tight = prev === '^' && /[0-9]/.test(v) && !/^\s+[0-9.,]/.test(rest);
            return /^[\p{L}\p{N}_(.,°√∛∜□'′]/u.test(tight ? rest : rest.trimStart()) ? m : v;
        });
    }

    const API = {
        SLOT: SLOT_CH, NODE_SPECS: NODE_SPECS,
        createTree: createTree, createState: createState, cloneTree: cloneTree, isTreeEmpty: isTreeEmpty,
        findSlot: findSlot, findPath: findPath, setCursor: withCursor,
        insertChar: insertChar, insertText: insertText, insertNode: insertNode, insertTemplate: insertTemplate,
        moveLeft: moveLeft, moveRight: moveRight, moveUp: moveUp, moveDown: moveDown, exitFields: exitFields,
        nextPlaceholder: nextPlaceholder, prevPlaceholder: prevPlaceholder,
        backspace: backspace, newRow: newRow, undo: undo, redo: redo,
        toLatex: toLatex, toExpr: toExpr, toExprMap: toExprMap,
        cursorToRange: cursorToRange, cursorFromRange: cursorFromRange,
        reconcileIds: reconcileIds, fromExpr: fromExpr, trackPos: trackPos, prettyExpr: prettyExpr,
    };
    if (typeof window !== 'undefined') /** @type {any} */ (window).MATM0_FTREE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
