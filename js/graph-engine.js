// @ts-check
/* ============================================================
   [PL] Silnik analizy i eksportu wykresów 2D (czysty JS, zero DOM).
        Obsługuje: nierówności (y < f(x), x >= c), dziedziny ({a<=x<=b}, dla ...),
        suwaki wolnych parametrów, punkty szczególne (zera, ekstrema,
        przecięcia, dziury usuwalne), trace kursora, siatkę π/2 i eksport SVG.
   [EN] Pure 2D graphing math, probing & SVG serializer (MATM0_GRAPH_ENGINE).
   ============================================================ */
(function () {
    'use strict';

    var g = /** @type {any} */ (typeof window !== 'undefined' ? window : globalThis);
    var _cmod = /** @type {any} */ (typeof module !== 'undefined' && module.exports ? module : null);
    var _NUM = g.MATM0_NUMERIC || (_cmod ? _cmod.require('./numeric-eval.js') : null);
    var _FNS = g.MATM0_FNS || (_cmod ? _cmod.require('./math-fns.js') : { list: [] });

    var KNOWN_IDS = new Set([
        'x', 'pi', 'π', 'e', 'inf', 'i', 'mod', 'max', 'min', 'pow', 'sign',
        'sin', 'cos', 'tan', 'tg', 'cot', 'ctg', 'sec', 'csc', 'cosec',
        'asin', 'acos', 'atan', 'acot', 'arcsin', 'arccos', 'arctg', 'arcctg',
        'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'abs', 'ln', 'log', 'exp',
        'floor', 'ceil', 'round', 'trunc', 'sqr', 'log2', 'log10',
    ]);
    (_FNS.list || []).forEach(function (/** @type {any} */ f) {
        if (f && f.name) KNOWN_IDS.add(String(f.name).toLowerCase());
        if (Array.isArray(f && f.alt)) f.alt.forEach(function (/** @type {string} */ a) { KNOWN_IDS.add(a.toLowerCase()); });
    });

    /** @param {number} x @param {number} y @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} b @param {number} w @param {number} h @param {number} pad */
    function screenFromWorld(x, y, b, w, h, pad) {
        var iw = Math.max(1, w - pad * 2), ih = Math.max(1, h - pad * 2);
        return {
            x: pad + ((x - b.xMin) / (b.xMax - b.xMin)) * iw,
            y: h - pad - ((y - b.yMin) / (b.yMax - b.yMin)) * ih,
        };
    }

    /** @param {number} sx @param {number} sy @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} b @param {number} w @param {number} h @param {number} pad */
    function worldFromScreen(sx, sy, b, w, h, pad) {
        var iw = Math.max(1, w - pad * 2), ih = Math.max(1, h - pad * 2);
        return {
            x: b.xMin + ((sx - pad) / iw) * (b.xMax - b.xMin),
            y: b.yMin + (((h - pad) - sy) / ih) * (b.yMax - b.yMin),
        };
    }

    /** @param {string} expr @param {Array<{ name?: string }>} [constants] */
    function _expandParamImplicitMul(expr, constants) {
        var blocked = new Set(KNOWN_IDS);
        if (Array.isArray(constants)) {
            constants.forEach(function (c) {
                if (c && c.name) blocked.add(String(c.name).trim().toLowerCase());
            });
        }
        return String(expr || '').replace(
            /(^|[^a-zA-ZĄĆĘŁŃÓŚŹŻąćęłńóśźż_])([a-zA-Z])x(?![a-zA-Z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż_])/g,
            function (full, pre, ch) {
                if (blocked.has(ch.toLowerCase() + 'x') || blocked.has(ch.toLowerCase())) return full;
                return pre + ch + '*x';
            }
        );
    }

    /** @param {string} raw @param {Record<string, number>} [paramValues] @returns {number} */
    function _evalConst(raw, paramValues) {
        var s = String(raw || '').trim();
        if (!s || /\bx\b/i.test(s)) return NaN;
        if (paramValues) s = substituteParams(s, paramValues);
        try {
            var fn = _NUM.compileGraphExpression(s);
            var v = fn(0);
            return typeof v === 'number' && isFinite(v) ? v : NaN;
        } catch (_) { return NaN; }
    }

    /** @param {string} condStr @param {Record<string, number>} [paramValues] @returns {{ min: number, max: number, minOpen: boolean, maxOpen: boolean } | null} */
    function _parseDomainCond(condStr, paramValues) {
        var c = String(condStr || '').replace(/≤/g, '<=').replace(/≥/g, '>=').trim();
        if (!c) return null;
        // Podwójna nierówność: a < x <= b albo b >= x > a
        var dbl = /^(.+?)\s*(<=|>=|<|>)\s*x\s*(<=|>=|<|>)\s*(.+)$/i.exec(c);
        if (dbl) {
            var v1 = _evalConst(dbl[1], paramValues), op1 = dbl[2], op2 = dbl[3], v2 = _evalConst(dbl[4], paramValues);
            if (!isFinite(v1) || !isFinite(v2)) return null;
            if ((op1 === '<' || op1 === '<=') && (op2 === '<' || op2 === '<=')) {
                return { min: v1, max: v2, minOpen: op1 === '<', maxOpen: op2 === '<' };
            }
            if ((op1 === '>' || op1 === '>=') && (op2 === '>' || op2 === '>=')) {
                return { min: v2, max: v1, minOpen: op2 === '>', maxOpen: op1 === '>' };
            }
            return null;
        }
        // Pojedyncza: x >= a lub a <= x
        var leftX = /^x\s*(<=|>=|<|>)\s*(.+)$/i.exec(c);
        if (leftX) {
            var rhs = _evalConst(leftX[2], paramValues);
            if (!isFinite(rhs)) return null;
            if (leftX[1] === '>' || leftX[1] === '>=') return { min: rhs, max: Infinity, minOpen: leftX[1] === '>', maxOpen: false };
            return { min: -Infinity, max: rhs, minOpen: false, maxOpen: leftX[1] === '<' };
        }
        var rightX = /^(.+?)\s*(<=|>=|<|>)\s*x$/i.exec(c);
        if (rightX) {
            var lhs = _evalConst(rightX[1], paramValues);
            if (!isFinite(lhs)) return null;
            if (rightX[2] === '<' || rightX[2] === '<=') return { min: lhs, max: Infinity, minOpen: rightX[2] === '<', maxOpen: false };
            return { min: -Infinity, max: lhs, minOpen: false, maxOpen: rightX[2] === '>' };
        }
        return null;
    }

    /** Wyodrębnia wolne jednoliterowe parametry (np. a, b, c) z wyrażenia.
     * @param {string} expr @param {Array<{ name?: string }>} [constants] @returns {string[]} */
    function detectParams(expr, constants) {
        var expanded = _expandParamImplicitMul(expr, constants);
        var blocked = new Set(KNOWN_IDS);
        if (Array.isArray(constants)) {
            constants.forEach(function (c) {
                if (c && c.name) blocked.add(String(c.name).trim().toLowerCase());
            });
        }
        /** @type {string[]} */ var out = [];
        var seen = new Set();
        var re = /(?:\d+(?:\.\d+)?[eE][+-]?\d+)|([a-zA-ZĄĆĘŁŃÓŚŹŻąćęłńóśźż_][a-zA-Z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż_]*)/g;
        var m;
        while ((m = re.exec(expanded))) {
            var id = m[1];
            if (!id || id.length !== 1) continue;
            if (!/^[a-zA-Z]$/.test(id)) continue;
            if (blocked.has(id.toLowerCase())) continue;
            if (!seen.has(id)) { seen.add(id); out.push(id); }
        }
        return out;
    }

    /** @param {string} expr @param {Record<string, number>} paramValues @returns {string} */
    function substituteParams(expr, paramValues) {
        if (!paramValues) return expr;
        var keys = Object.keys(paramValues);
        if (!keys.length) return expr;
        return String(expr || '').replace(
            /(\d+(?:\.\d+)?[eE][+-]?\d+)|([a-zA-ZĄĆĘŁŃÓŚŹŻąćęłńóśźż_][a-zA-Z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż_]*)/g,
            function (full, sci, id) {
                if (sci || !id || id.length !== 1) return full;
                if (!Object.prototype.hasOwnProperty.call(paramValues, id)) return full;
                var val = Number(paramValues[id]);
                return isFinite(val) ? '(' + String(val) + ')' : full;
            }
        );
    }

    function _flipIneq(op) {
        if (op === '<') return '>';
        if (op === '<=') return '>=';
        if (op === '>') return '<';
        if (op === '>=') return '<=';
        return op;
    }

    /** @param {string} raw @param {{ constants?: Array<{ name?: string }> }} [opts] @returns {any} */
    function parseFunctionSpec(raw, opts) {
        var text = String(raw || '').trim();
        if (!text) return null;
        var body = text;
        /** @type {{ min: number, max: number, minOpen: boolean, maxOpen: boolean } | null} */ var domain = null;
        var domainExpr = '';
        var probeVals = /** @type {Record<string, number>} */ ({});
        var constants = opts && opts.constants;
        if (Array.isArray(constants)) {
            constants.forEach(function (/** @type {any} */ c) {
                if (c && c.name && c.value != null && isFinite(Number(c.value))) {
                    probeVals[String(c.name)] = Number(c.value);
                }
            });
        }

        // Ogon dziedziny: „{0 <= x <= 2*pi}” lub „dla x >= 0” / „gdy -2 < x <= 3”
        var braceDom = /^([\s\S]+?)\s*\{([^}]+)\}\s*$/.exec(body);
        if (braceDom && /\bx\b/i.test(braceDom[2]) && /[<>≤≥]/.test(braceDom[2])) {
            domainExpr = braceDom[2].trim();
            body = braceDom[1].trim();
        } else {
            var wordDom = /^([\s\S]+?)\s+\b(?:dla|gdy)\s+(.+)$/i.exec(body);
            if (wordDom && /\bx\b/i.test(wordDom[2]) && /[<>≤≥]/.test(wordDom[2])) {
                domainExpr = wordDom[2].trim();
                body = wordDom[1].trim();
            }
        }
        if (domainExpr) {
            var domProbe = Object.assign({}, probeVals);
            detectParams(domainExpr, constants).forEach(function (p) { if (!(p in domProbe)) domProbe[p] = 1; });
            domain = _parseDomainCond(domainExpr, domProbe);
            if (!domain) return { kind: 'error', error: 'Nieprawidłowy zapis dziedziny (np. {0 <= x <= 2*pi} lub dla x >= 0).' };
        }

        // Pionowa półpłaszczyzna: x < c, c <= x lub pionowa prosta z parametrem x = a
        var vertLeft = /^x\s*(<=|>=|≤|≥|<|>)\s*(.+)$/i.exec(body);
        var vertRight = !vertLeft ? /^([^=<>≤≥]+?)\s*(<=|>=|≤|≥|<|>)\s*x$/i.exec(body) : null;
        var vertEq = (!vertLeft && !vertRight) ? /^x\s*=\s*(.+)$/i.exec(body) : null;
        if (vertLeft || vertRight || (vertEq && !/\bx\b/i.test(vertEq[1]) && vertEq[1].indexOf(',,') === -1 && vertEq[1].indexOf('|') === -1)) {
            var vRaw = vertLeft ? vertLeft[2] : (vertRight ? vertRight[1] : vertEq[1]);
            var vop = vertLeft ? vertLeft[1].replace('≤', '<=').replace('≥', '>=')
                : (vertRight ? _flipIneq(vertRight[2].replace('≤', '<=').replace('≥', '>=')) : null);
            var vParams = detectParams(vRaw, constants);
            var vProbe = Object.assign({}, probeVals);
            vParams.forEach(function (p) { if (!(p in vProbe)) vProbe[p] = 1; });
            var xv = _evalConst(vRaw, vProbe);
            if (isFinite(xv)) {
                var allVParams = detectParams(vRaw + ' ' + domainExpr, constants);
                return {
                    kind: 'vertIneq',
                    raw: text,
                    ineq: vop,
                    dashed: vop === '<' || vop === '>',
                    x: xv,
                    xExpr: vRaw.trim(),
                    expr: String(xv),
                    domain: domain,
                    domainExpr: domainExpr,
                    params: allVParams,
                };
            }
        }

        /** @type {'<' | '<=' | '>' | '>=' | null} */ var ineq = null;
        var ineqLeft = /^(?:y|[a-z](?:_?\d+)?\s*\(\s*x\s*\))\s*(<=|>=|≤|≥|<|>)\s*(.+)$/i.exec(body);
        var ineqRight = !ineqLeft ? /^(.+?)\s*(<=|>=|≤|≥|<|>)\s*(?:y|[a-z](?:_?\d+)?\s*\(\s*x\s*\))$/i.exec(body) : null;
        var expr;
        if (ineqLeft) {
            ineq = /** @type {'<' | '<=' | '>' | '>='} */ (ineqLeft[1].replace('≤', '<=').replace('≥', '>='));
            expr = ineqLeft[2].trim();
        } else if (ineqRight) {
            ineq = /** @type {'<' | '<=' | '>' | '>='} */ (_flipIneq(ineqRight[2].replace('≤', '<=').replace('≥', '>=')));
            expr = ineqRight[1].trim();
        } else {
            expr = _NUM.stripFunctionPrefix(body).trim();
        }
        if (!expr) return null;
        expr = _expandParamImplicitMul(expr, constants);

        var params = detectParams(expr + (domainExpr ? ' ' + domainExpr : ''), constants);
        params.forEach(function (p) { if (!(p in probeVals)) probeVals[p] = 1; });
        try {
            var testFn = _NUM.compileGraphExpression(substituteParams(expr, probeVals));
            testFn(0);
        } catch (err) {
            return { kind: 'error', error: err && err.message ? err.message : 'Nieprawidłowy zapis funkcji.' };
        }
        return {
            kind: 'fn',
            raw: text,
            expr: expr,
            ineq: ineq,
            dashed: ineq === '<' || ineq === '>',
            domain: domain,
            domainExpr: domainExpr,
            params: params,
        };
    }

    /** @param {ReturnType<typeof parseFunctionSpec>} spec @param {Record<string, number>} paramValues */
    function compileFunctionSpec(spec, paramValues) {
        if (!spec || spec.kind === 'vertIneq' || spec.kind === 'error') return null;
        var sub = substituteParams(spec.expr, paramValues || {});
        var rawFn = _NUM.compileGraphExpression(sub);
        var dom = spec.domainExpr ? (_parseDomainCond(spec.domainExpr, paramValues || {}) || spec.domain) : spec.domain;
        /** @param {number} x */
        var fn = dom
            ? function (x) {
                if (x < dom.min || x > dom.max) return NaN;
                if (dom.minOpen && x <= dom.min) return NaN;
                if (dom.maxOpen && x >= dom.max) return NaN;
                return rawFn(x);
            }
            : rawFn;
        return { fn: fn, rawFn: rawFn, domain: dom, ineq: spec.ineq, dashed: !!spec.dashed };
    }

    /** Wyciąga proste mianowniki „/...” z wyrażenia, żeby szybko wykrywać dziury 0/0. @param {string} expr */
    function _extractDenoms(expr) {
        /** @type {string[]} */ var out = [];
        var s = String(expr || '');
        for (var i = 0; i < s.length; i++) {
            if (s[i] !== '/') continue;
            var j = i + 1;
            while (j < s.length && s[j] === ' ') j++;
            if (s[j] === '(') {
                var d = 1, k = j + 1;
                while (k < s.length && d > 0) {
                    if (s[k] === '(') d++;
                    else if (s[k] === ')') d--;
                    k++;
                }
                if (d === 0) out.push(s.slice(j + 1, k - 1));
            } else {
                var m = /^([a-zA-Z0-9_.]+)/.exec(s.slice(j));
                if (m) out.push(m[1]);
            }
        }
        return out;
    }

    /** @param {(x: number) => number} fn @param {number} a @param {number} b */
    function _refineRoot(fn, a, b) {
        var fa = fn(a), fb = fn(b);
        if (!isFinite(fa) || !isFinite(fb)) return null;
        if (Math.abs(fa) < 1e-12) return a;
        if (Math.abs(fb) < 1e-12) return b;
        if (fa * fb > 0) return null;
        var lo = a, hi = b, flo = fa;
        for (var it = 0; it < 36; it++) {
            var mid = 0.5 * (lo + hi), fmid = fn(mid);
            if (!isFinite(fmid)) return null;
            if (Math.abs(fmid) < 1e-11 || Math.abs(hi - lo) < 1e-11 * (1 + Math.abs(mid))) return mid;
            if ((flo <= 0 && fmid <= 0) || (flo >= 0 && fmid >= 0)) { lo = mid; flo = fmid; }
            else hi = mid;
        }
        var res = 0.5 * (lo + hi), fr = fn(res);
        return isFinite(fr) && Math.abs(fr) <= Math.max(1e-3, 0.2 * Math.max(Math.abs(fa), Math.abs(fb))) ? res : null;
    }

    /** @param {(x: number) => number} fn @param {number} a @param {number} b @param {boolean} findMax */
    function _refineExtremum(fn, a, b, findMax) {
        var phi = 0.6180339887498949;
        var lo = a, hi = b;
        var x1 = hi - phi * (hi - lo), x2 = lo + phi * (hi - lo);
        var f1 = fn(x1), f2 = fn(x2);
        if (!isFinite(f1) || !isFinite(f2)) return null;
        for (var it = 0; it < 32; it++) {
            var betterLeft = findMax ? (f1 > f2) : (f1 < f2);
            if (betterLeft) {
                hi = x2; x2 = x1; f2 = f1;
                x1 = hi - phi * (hi - lo); f1 = fn(x1);
            } else {
                lo = x1; x1 = x2; f1 = f2;
                x2 = lo + phi * (hi - lo); f2 = fn(x2);
            }
            if (!isFinite(f1) || !isFinite(f2)) return null;
        }
        var xm = 0.5 * (lo + hi), ym = fn(xm), ya = fn(a), yb = fn(b);
        if (!isFinite(ym) || !isFinite(ya) || !isFinite(yb)) return null;
        if (findMax ? (ym > ya + 1e-10 && ym > yb + 1e-10) : (ym < ya - 1e-10 && ym < yb - 1e-10)) {
            return { x: xm, y: ym };
        }
        return null;
    }

    var PT_PRIORITY = { hole: 5, intersect: 4, zero: 3, max: 2, min: 2, yint: 1 };

    /** Szuka miejsc zerowych, ekstremów, przecięć i dziur w dziedzinie w aktualnym kadrze.
     * @param {Array<{ si: number, color: string, cmd?: string, spec?: any, domain?: any, fn: (x: number) => number, rawFn?: (x: number) => number, paramValues?: Record<string, number> }>} seriesList
     * @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} b
     * @param {number} w @param {number} h @param {number} pad */
    function findSpecialPoints(seriesList, b, w, h, pad) {
        /** @type {Array<{ kind: string, x: number, y: number, si: number, color: string, label: string }>} */
        var raw = [];
        if (!seriesList || !seriesList.length) return raw;
        var spanX = b.xMax - b.xMin, spanY = b.yMax - b.yMin;
        var plotH = Math.max(1, h - pad * 2);
        var N = 260, step = spanX / N;
        var shouldBreak = _NUM && _NUM.graphShouldBreakSegment;

        function sy(/** @type {number} */ y) { return screenFromWorld(0, y, b, w, h, pad).y; }
        function inBox(/** @type {number} */ x, /** @type {number} */ y) {
            return isFinite(x) && isFinite(y) && x >= b.xMin - spanX * 0.02 && x <= b.xMax + spanX * 0.02 &&
                y >= b.yMin - spanY * 0.05 && y <= b.yMax + spanY * 0.05;
        }
        function cont(/** @type {(x: number) => number} */ fn, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) {
            if (!isFinite(y0) || !isFinite(y1)) return false;
            if (shouldBreak && shouldBreak(fn, x0, y0, x1, y1, sy(y0), sy(y1), plotH)) return false;
            return true;
        }

        // 1. Zera, ekstrema, przecięcie OY i dziury 0/0 dla każdej serii
        seriesList.forEach(function (ser) {
            var fn = ser.fn, rFn = ser.rawFn || fn;
            /** @type {number[]} */ var xs = new Array(N + 1);
            /** @type {number[]} */ var ys = new Array(N + 1);
            for (var i = 0; i <= N; i++) {
                xs[i] = b.xMin + i * step;
                try { ys[i] = fn(xs[i]); } catch (_) { ys[i] = NaN; }
            }
            // Y-intercept x = 0
            if (b.xMin <= 0 && b.xMax >= 0) {
                try {
                    var y0 = fn(0);
                    if (inBox(0, y0)) raw.push({ kind: 'yint', x: 0, y: y0, si: ser.si, color: ser.color, label: 'Przecięcie OY' });
                } catch (_) {}
            }
            for (var i2 = 1; i2 <= N; i2++) {
                var xA = xs[i2 - 1], yA = ys[i2 - 1], xB = xs[i2], yB = ys[i2];
                if (!cont(fn, xA, yA, xB, yB)) continue;
                // Zmiana znaku -> miejsce zerowe (bez płaskiej funkcji y = 0)
                if (!(Math.abs(yA) < 1e-11 && Math.abs(yB) < 1e-11) && ((yA <= 0 && yB >= 0) || (yA >= 0 && yB <= 0))) {
                    var r = _refineRoot(fn, xA, xB);
                    if (r != null && inBox(r, 0)) {
                        raw.push({ kind: 'zero', x: r, y: 0, si: ser.si, color: ser.color, label: 'Miejsce zerowe' });
                    }
                }
                // Ekstrema oraz styczne miejsca zerowe (3 kolejne ciągłe próbki)
                if (i2 >= 2) {
                    var xP = xs[i2 - 2], yP = ys[i2 - 2];
                    if (cont(fn, xP, yP, xA, yA)) {
                        if (yA > yP && yA > yB) {
                            var mx = _refineExtremum(fn, xP, xB, true);
                            if (mx && inBox(mx.x, mx.y)) {
                                if (Math.abs(mx.y) < spanY * 1e-4) raw.push({ kind: 'zero', x: mx.x, y: 0, si: ser.si, color: ser.color, label: 'Miejsce zerowe' });
                                raw.push({ kind: 'max', x: mx.x, y: mx.y, si: ser.si, color: ser.color, label: 'Maksimum' });
                            }
                        } else if (yA < yP && yA < yB) {
                            var mn = _refineExtremum(fn, xP, xB, false);
                            if (mn && inBox(mn.x, mn.y)) {
                                if (Math.abs(mn.y) < spanY * 1e-4) raw.push({ kind: 'zero', x: mn.x, y: 0, si: ser.si, color: ser.color, label: 'Miejsce zerowe' });
                                raw.push({ kind: 'min', x: mn.x, y: mn.y, si: ser.si, color: ser.color, label: 'Minimum' });
                            }
                        }
                    }
                }
            }
            // Dziury w dziedzinie z mianowników oraz otwarte krańce {a < x < b}
            if (ser.spec && ser.spec.expr) {
                var denoms = _extractDenoms(ser.spec.expr);
                denoms.forEach(function (dStr) {
                    var dfn;
                    try { dfn = _NUM.compileGraphExpression(substituteParams(dStr, ser.paramValues || {})); } catch (_) { return; }
                    var prevD = NaN, prevD2 = NaN;
                    /** @param {number} candX */
                    function pushHoleIfValid(candX) {
                        var dom = ser.domain || ser.spec.domain;
                        if (dom && (candX < dom.min || candX > dom.max)) return;
                        var dat;
                        try { dat = dfn(candX); } catch (_) { dat = NaN; }
                        if (!isFinite(dat) || Math.abs(dat) > 1e-7) return;
                        var h1 = Math.max(1e-5, spanX * 1e-5);
                        var yL = rFn(candX - h1), yR = rFn(candX + h1);
                        if (isFinite(yL) && isFinite(yR) && Math.abs(yL - yR) < 1e-3 * (1 + Math.abs(yL) + Math.abs(yR))) {
                            var h2 = h1 * 0.25, yL2 = rFn(candX - h2), yR2 = rFn(candX + h2);
                            if (isFinite(yL2) && isFinite(yR2) &&
                                Math.abs(yL2 - yR2) <= Math.abs(yL - yR) + 1e-4 &&
                                Math.abs(yL2 - yL) < 0.05 * (1 + Math.abs(yL2)) &&
                                Math.abs(yR2 - yR) < 0.05 * (1 + Math.abs(yR2))) {
                                var yHole = 0.5 * (yL + yR);
                                if (inBox(candX, yHole)) raw.push({ kind: 'hole', x: candX, y: yHole, si: ser.si, color: ser.color, label: 'Dziura (brak dziedziny)' });
                            }
                        }
                    }
                    for (var k = 0; k <= 120; k++) {
                        var xk = b.xMin + (k / 120) * spanX, dk;
                        try { dk = dfn(xk); } catch (_) { dk = NaN; }
                        if (k > 0 && isFinite(prevD) && isFinite(dk) && ((prevD <= 0 && dk >= 0) || (prevD >= 0 && dk <= 0))) {
                            var x0 = _refineRoot(dfn, b.xMin + ((k - 1) / 120) * spanX, xk);
                            if (x0 != null) pushHoleIfValid(x0);
                        } else if (k >= 2 && isFinite(prevD2) && isFinite(prevD) && isFinite(dk) &&
                            Math.abs(prevD) <= Math.abs(prevD2) && Math.abs(prevD) <= Math.abs(dk) && Math.abs(prevD) < Math.max(0.05, spanX * 0.02)) {
                            var ex = _refineExtremum(function (x) { return Math.abs(dfn(x)); }, b.xMin + ((k - 2) / 120) * spanX, xk, false);
                            if (ex && Math.abs(ex.y) < 1e-6) pushHoleIfValid(ex.x);
                        }
                        prevD2 = prevD;
                        prevD = dk;
                    }
                });
            }
            var dom2 = ser.domain || (ser.spec && ser.spec.domain);
            if (dom2) {
                [[dom2.minOpen, dom2.min, 1], [dom2.maxOpen, dom2.max, -1]].forEach(function (pair) {
                    var isOp = /** @type {boolean} */ (pair[0]), endX = /** @type {number} */ (pair[1]), sgn = /** @type {number} */ (pair[2]);
                    if (!isFinite(endX) || endX < b.xMin || endX > b.xMax) return;
                    if (isOp) {
                        try {
                            var ye = rFn(endX + sgn * Math.max(1e-7, spanX * 1e-6));
                            if (inBox(endX, ye)) raw.push({ kind: 'hole', x: endX, y: ye, si: ser.si, color: ser.color, label: 'Kraniec otwarty' });
                        } catch (_) {}
                    } else {
                        try {
                            var yc = rFn(endX);
                            if (isFinite(yc) && Math.abs(yc) < spanY * 1e-6 && inBox(endX, 0)) {
                                raw.push({ kind: 'zero', x: endX, y: 0, si: ser.si, color: ser.color, label: 'Miejsce zerowe' });
                            }
                        } catch (_) {}
                    }
                });
            }
        });

        // 2. Przecięcia par funkcji f_i(x) = f_j(x)
        for (var a = 0; a < seriesList.length; a++) {
            for (var c = a + 1; c < seriesList.length; c++) {
                var sA = seriesList[a], sB = seriesList[c];
                /** @param {number} x */
                var diff = function (x) { return sA.fn(x) - sB.fn(x); };
                var pX = b.xMin, pA = sA.fn(pX), pB = sB.fn(pX), pD = pA - pB;
                for (var k2 = 1; k2 <= 200; k2++) {
                    var cX = b.xMin + (k2 / 200) * spanX;
                    var cA = sA.fn(cX), cB = sB.fn(cX), cD = cA - cB;
                    if (cont(sA.fn, pX, pA, cX, cA) && cont(sB.fn, pX, pB, cX, cB) &&
                        !(Math.abs(pD) < 1e-11 && Math.abs(cD) < 1e-11) &&
                        ((pD <= 0 && cD >= 0) || (pD >= 0 && cD <= 0))) {
                        var xi = _refineRoot(diff, pX, cX);
                        if (xi != null) {
                            var yi = sA.fn(xi);
                            if (inBox(xi, yi)) {
                                raw.push({ kind: 'intersect', x: xi, y: yi, si: sA.si, color: sA.color, label: 'Przecięcie' });
                            }
                        }
                    }
                    pX = cX; pA = cA; pB = cB; pD = cD;
                }
            }
        }

        // Deduplikacja blisko siebie w ekranie (7 px) wg priorytetu
        raw.sort(function (p, q) { return (PT_PRIORITY[q.kind] || 0) - (PT_PRIORITY[p.kind] || 0); });
        /** @type {typeof raw} */ var clean = [];
        for (var r2 = 0; r2 < raw.length && clean.length < 28; r2++) {
            var pt = raw[r2], sc = screenFromWorld(pt.x, pt.y, b, w, h, pad);
            var clash = clean.some(function (q) {
                var qs = screenFromWorld(q.x, q.y, b, w, h, pad);
                return Math.hypot(qs.x - sc.x, qs.y - sc.y) < 7;
            });
            if (!clash) clean.push(pt);
        }
        return clean;
    }

    /** @param {number} range */
    function _niceStep(range) {
        var raw = range / 8;
        var pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
        var norm = raw / pow;
        if (norm >= 5) return 5 * pow;
        if (norm >= 2) return 2 * pow;
        return pow;
    }

    /** @param {number} num @param {number} denom */
    function _formatPiLabel(num, denom) {
        if (num === 0) return '0';
        var sign = num < 0 ? '−' : '';
        var a = Math.abs(num), b = denom;
        var gcd = function (/** @type {number} */ x, /** @type {number} */ y) {
            while (y) { var t = x % y; x = y; y = t; }
            return x || 1;
        };
        var g2 = gcd(a, b);
        a /= g2; b /= g2;
        var head = a === 1 ? 'π' : a + 'π';
        return b === 1 ? sign + head : sign + head + '/' + b;
    }

    /** Wylicza etykiety osi (dziesiętne albo wielokrotności π/2).
     * @param {number} min @param {number} max @param {number} customStep @param {boolean} piMode
     * @returns {Array<{ val: number, label: string }>} */
    function computeAxisTicks(min, max, customStep, piMode) {
        /** @type {Array<{ val: number, label: string }>} */ var ticks = [];
        var span = max - min;
        if (!isFinite(span) || span <= 0) return ticks;
        if (piMode && !(isFinite(customStep) && customStep > 0) && span >= Math.PI / 48) {
            var mults = [[1, 48], [1, 24], [1, 12], [1, 6], [1, 4], [1, 2], [1, 1], [2, 1], [5, 1], [10, 1], [20, 1]];
            var chosen = mults[mults.length - 1];
            for (var m = 0; m < mults.length; m++) {
                var st = (mults[m][0] / mults[m][1]) * Math.PI;
                if (span / st <= 11) { chosen = mults[m]; break; }
            }
            var mul = chosen[0], den = chosen[1];
            while (span / ((mul / den) * Math.PI) > 16 && ticks.length === 0) { mul *= 2; }
            var step = (mul / den) * Math.PI;
            var kStart = Math.ceil(min / step);
            for (var k = kStart; k * step <= max + step * 1e-6 && ticks.length < 120; k++) {
                ticks.push({ val: k * step, label: _formatPiLabel(k * mul, den) });
            }
            return ticks;
        }
        var decStep = (isFinite(customStep) && customStep > 0) ? customStep : _niceStep(span);
        if (span / decStep > 120) decStep = _niceStep(span);
        var xStart = Math.ceil(min / decStep) * decStep;
        for (var x = xStart; x <= max + decStep * 1e-6 && ticks.length < 120; x += decStep) {
            var clean = Math.abs(x) < decStep * 1e-9 ? 0 : x;
            ticks.push({ val: clean, label: String(parseFloat(clean.toPrecision(10))) });
        }
        return ticks;
    }

    /** Szuka najbliższego punktu szczególnego lub punktu na krzywej wokół kursora ekranu.
     * @param {number} sx @param {number} sy
     * @param {Array<{ si: number, cmd?: string, color: string, fn: (x: number) => number }>} seriesList
     * @param {Array<{ kind: string, x: number, y: number, si: number, color: string, label: string }>} specialPts
     * @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} b
     * @param {number} w @param {number} h @param {number} pad @param {number} [hitRadiusPx] */
    function probeGraphAt(sx, sy, seriesList, specialPts, b, w, h, pad, hitRadiusPx) {
        var rad = hitRadiusPx || 22;
        if (sx < pad - 6 || sx > w - pad + 6 || sy < pad - 6 || sy > h - pad + 6) return null;

        /** @type {{ pt: any, d: number } | null} */ var bestPt = null;
        for (var i = 0; i < (specialPts || []).length; i++) {
            var sp = specialPts[i], sc = screenFromWorld(sp.x, sp.y, b, w, h, pad);
            var d = Math.hypot(sc.x - sx, sc.y - sy);
            if (d <= rad && (!bestPt || d < bestPt.d)) bestPt = { pt: sp, d: d };
        }
        if (bestPt) {
            var p = bestPt.pt, pSc = screenFromWorld(p.x, p.y, b, w, h, pad);
            return { x: p.x, y: p.y, sx: pSc.x, sy: pSc.y, color: p.color, si: p.si, special: p, label: p.label };
        }

        // Szukaj najbliższej krzywej (próbkujemy też ±8 px wokół kursora dla stromych fragmentów)
        var bestC = null, bestDist = rad;
        for (var si = 0; si < (seriesList || []).length; si++) {
            var ser = seriesList[si];
            for (var dx = -8; dx <= 8; dx += 2) {
                var cx = sx + dx;
                if (cx < pad || cx > w - pad) continue;
                var wx = worldFromScreen(cx, sy, b, w, h, pad).x;
                var wy;
                try { wy = ser.fn(wx); } catch (_) { continue; }
                if (!isFinite(wy)) continue;
                var cs = screenFromWorld(wx, wy, b, w, h, pad);
                if (cs.y < pad - 4 || cs.y > h - pad + 4) continue;
                var d2 = Math.hypot(cs.x - sx, cs.y - sy);
                if (d2 < bestDist) {
                    bestDist = d2;
                    bestC = { x: wx, y: wy, sx: cs.x, sy: cs.y, color: ser.color, si: ser.si, special: null, label: ser.cmd || '' };
                }
            }
        }
        return bestC;
    }

    /** @param {string} s */
    function _escSvg(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /** Serializuje wykres 2D do samodzielnego pliku SVG.
     * @param {{ type?: string, functions?: Array<any>, verticals?: Array<any>, specialPoints?: Array<any> }} scene
     * @param {{ xMin: number, xMax: number, yMin: number, yMax: number }} b
     * @param {{ paper: string, grid: string, axisText: string, axisStroke: string }} theme
     * @param {{ w?: number, h?: number, pad?: number, showGrid?: boolean, piGrid?: boolean, formatTick?: (n: number) => string }} [opts] */
    function renderSceneToSVG(scene, b, theme, opts) {
        var o = opts || {};
        var w = o.w || 900, h = o.h || 520, pad = o.pad || 46;
        var out = [];
        out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">');
        out.push('<rect width="' + w + '" height="' + h + '" fill="' + _escSvg(theme.paper) + '"/>');
        out.push('<defs><clipPath id="plotClip"><rect x="' + pad + '" y="' + pad + '" width="' + (w - 2 * pad) + '" height="' + (h - 2 * pad) + '"/></clipPath></defs>');

        var xTicks = computeAxisTicks(b.xMin, b.xMax, NaN, !!o.piGrid);
        var yTicks = computeAxisTicks(b.yMin, b.yMax, NaN, false);
        if (o.showGrid !== false) {
            xTicks.forEach(function (t) {
                var sx = screenFromWorld(t.val, 0, b, w, h, pad).x;
                if (sx >= pad && sx <= w - pad) {
                    out.push('<line x1="' + sx.toFixed(1) + '" y1="' + pad + '" x2="' + sx.toFixed(1) + '" y2="' + (h - pad) + '" stroke="' + _escSvg(theme.grid) + '" stroke-width="1"/>');
                }
            });
            yTicks.forEach(function (t) {
                var sy = screenFromWorld(0, t.val, b, w, h, pad).y;
                if (sy >= pad && sy <= h - pad) {
                    out.push('<line x1="' + pad + '" y1="' + sy.toFixed(1) + '" x2="' + (w - pad) + '" y2="' + sy.toFixed(1) + '" stroke="' + _escSvg(theme.grid) + '" stroke-width="1"/>');
                }
            });
        }
        if (b.yMin <= 0 && b.yMax >= 0) {
            var ay = screenFromWorld(0, 0, b, w, h, pad).y.toFixed(1);
            out.push('<line x1="' + pad + '" y1="' + ay + '" x2="' + (w - pad) + '" y2="' + ay + '" stroke="' + _escSvg(theme.axisStroke) + '" stroke-width="2"/>');
        }
        if (b.xMin <= 0 && b.xMax >= 0) {
            var ax = screenFromWorld(0, 0, b, w, h, pad).x.toFixed(1);
            out.push('<line x1="' + ax + '" y1="' + pad + '" x2="' + ax + '" y2="' + (h - pad) + '" stroke="' + _escSvg(theme.axisStroke) + '" stroke-width="2"/>');
        }
        out.push('<g font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="' + _escSvg(theme.axisText) + '">');
        var fmtNum = typeof o.formatTick === 'function' ? o.formatTick : null;
        xTicks.forEach(function (t) {
            var sx = screenFromWorld(t.val, 0, b, w, h, pad).x;
            if (sx >= pad && sx <= w - pad) {
                var lbl = (!o.piGrid && fmtNum) ? fmtNum(t.val) : t.label;
                out.push('<text x="' + sx.toFixed(1) + '" y="' + (h - pad + 18) + '" text-anchor="middle">' + _escSvg(lbl) + '</text>');
            }
        });
        yTicks.forEach(function (t) {
            var sy = screenFromWorld(0, t.val, b, w, h, pad).y;
            if (sy >= pad && sy <= h - pad) {
                var lblY = fmtNum ? fmtNum(t.val) : t.label;
                out.push('<text x="' + (pad - 8) + '" y="' + (sy + 4).toFixed(1) + '" text-anchor="end">' + _escSvg(lblY) + '</text>');
            }
        });
        out.push('</g>');

        out.push('<g clip-path="url(#plotClip)">');
        var plotH = Math.max(1, h - 2 * pad), shouldBreak = _NUM && _NUM.graphShouldBreakSegment;
        (scene.verticals || []).forEach(function (v) {
            var sx = screenFromWorld(v.x, 0, b, w, h, pad).x;
            if (v.ineq) {
                var rx = (v.ineq === '>' || v.ineq === '>=') ? sx : pad;
                var rw = (v.ineq === '>' || v.ineq === '>=') ? Math.max(0, (w - pad) - sx) : Math.max(0, sx - pad);
                out.push('<rect x="' + rx.toFixed(1) + '" y="' + pad + '" width="' + rw.toFixed(1) + '" height="' + plotH + '" fill="' + _escSvg(v.color) + '" fill-opacity="0.16"/>');
            }
            var dash = v.dashed ? ' stroke-dasharray="7,5"' : '';
            out.push('<line x1="' + sx.toFixed(1) + '" y1="' + pad + '" x2="' + sx.toFixed(1) + '" y2="' + (h - pad) + '" stroke="' + _escSvg(v.color) + '" stroke-width="3"' + dash + '/>');
        });
        (scene.functions || []).forEach(function (f) {
            if (typeof f.fn !== 'function') return;
            var samples = 600, d = '', areaPts = '', started = false, pX = 0, pY = 0, pPy = 0;
            var fillY = (f.ineq === '>' || f.ineq === '>=') ? pad : (h - pad);
            /** @type {number[]} */ var xs = [];
            for (var i = 0; i <= samples; i++) xs.push(b.xMin + (i / samples) * (b.xMax - b.xMin));
            var dom = f.domain || (f.spec && f.spec.domain);
            if (dom) {
                if (isFinite(dom.min) && dom.min >= b.xMin && dom.min <= b.xMax) xs.push(dom.min);
                if (isFinite(dom.max) && dom.max >= b.xMin && dom.max <= b.xMax) xs.push(dom.max);
                xs.sort(function (u, v) { return u - v; });
            }
            /** @type {string[]} */ var seg = [];
            for (var j = 0; j < xs.length; j++) {
                var xi = xs[j], yi;
                try { yi = f.fn(xi); } catch (_) { yi = NaN; }
                if (!isFinite(yi) || Math.abs(yi) > 1e8) {
                    if (f.ineq && seg.length >= 2) {
                        areaPts += 'M ' + seg[0].split(' ')[0] + ' ' + fillY + ' L ' + seg.join(' L ') + ' L ' + seg[seg.length - 1].split(' ')[0] + ' ' + fillY + ' Z ';
                    }
                    seg = []; started = false; continue;
                }
                var pt = screenFromWorld(xi, yi, b, w, h, pad);
                if (started && shouldBreak && shouldBreak(f.fn, pX, pY, xi, yi, pPy, pt.y, plotH)) {
                    if (f.ineq && seg.length >= 2) {
                        areaPts += 'M ' + seg[0].split(' ')[0] + ' ' + fillY + ' L ' + seg.join(' L ') + ' L ' + seg[seg.length - 1].split(' ')[0] + ' ' + fillY + ' Z ';
                    }
                    seg = []; started = false;
                }
                var coord = pt.x.toFixed(1) + ' ' + pt.y.toFixed(1);
                d += (started ? ' L ' : ' M ') + coord;
                seg.push(coord);
                started = true; pX = xi; pY = yi; pPy = pt.y;
            }
            if (f.ineq && seg.length >= 2) {
                areaPts += 'M ' + seg[0].split(' ')[0] + ' ' + fillY + ' L ' + seg.join(' L ') + ' L ' + seg[seg.length - 1].split(' ')[0] + ' ' + fillY + ' Z ';
            }
            if (areaPts) out.push('<path d="' + areaPts.trim() + '" fill="' + _escSvg(f.color) + '" fill-opacity="0.16"/>');
            var dashAttr = f.dashed ? ' stroke-dasharray="7,5"' : '';
            if (d) out.push('<path d="' + d.trim() + '" fill="none" stroke="' + _escSvg(f.color) + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"' + dashAttr + '/>');
            if (dom) {
                [[dom.min, dom.minOpen], [dom.max, dom.maxOpen]].forEach(function (pair) {
                    var bx = /** @type {number} */ (pair[0]), isOp = /** @type {boolean} */ (pair[1]);
                    if (!isFinite(bx) || bx < b.xMin || bx > b.xMax || isOp) return;
                    try {
                        var by = (f.rawFn || f.fn)(bx);
                        if (!isFinite(by)) return;
                        var bp = screenFromWorld(bx, by, b, w, h, pad);
                        out.push('<circle cx="' + bp.x.toFixed(1) + '" cy="' + bp.y.toFixed(1) + '" r="4.2" fill="' + _escSvg(f.color) + '" stroke="' + _escSvg(theme.paper) + '" stroke-width="1.6"/>');
                    } catch (_) {}
                });
            }
        });
        (scene.specialPoints || []).forEach(function (sp) {
            var p = screenFromWorld(sp.x, sp.y, b, w, h, pad);
            if (sp.kind === 'hole') {
                out.push('<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4.5" fill="' + _escSvg(theme.paper) + '" stroke="' + _escSvg(sp.color) + '" stroke-width="2.2"/>');
            } else {
                out.push('<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5" fill="' + _escSvg(sp.color) + '" stroke="' + _escSvg(theme.paper) + '" stroke-width="1.5"/>');
            }
        });
        out.push('</g></svg>');
        return out.join('');
    }

    var API = {
        screenFromWorld: screenFromWorld,
        worldFromScreen: worldFromScreen,
        detectParams: detectParams,
        substituteParams: substituteParams,
        evalConst: _evalConst,
        parseFunctionSpec: parseFunctionSpec,
        compileFunctionSpec: compileFunctionSpec,
        findSpecialPoints: findSpecialPoints,
        computeAxisTicks: computeAxisTicks,
        probeGraphAt: probeGraphAt,
        renderSceneToSVG: renderSceneToSVG,
    };
    g.MATM0_GRAPH_ENGINE = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
