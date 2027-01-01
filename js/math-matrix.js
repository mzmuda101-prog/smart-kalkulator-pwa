// @ts-check
/* ============================================================
   [PL] Etap C4b — Macierze i wyznaczniki (MATM0_MATRIX).
        Czysty moduł CAS z dokładną arytmetyką wymierną (BigInt Q),
        niezależną weryfikacją każdego wyniku (A·A⁻¹=I, A·x=b,
        Bareiss vs Sarrus/Laplace/Gauss, rank(A)=rank(A^T))
        oraz krokami w nowym modelu solution-model.js.
        Zero zależności od DOM i zero cykli importów.
   [EN] Stage C4b — Matrices and determinants module (MATM0_MATRIX).
   ============================================================ */
(function () {
    'use strict';

    var g = /** @type {any} */ (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
    var AST = g.MATM0_AST || (typeof module !== 'undefined' && module.exports ? require('./math-ast.js') : null);
    var SOL = g.MATM0_SOLUTION || (typeof module !== 'undefined' && module.exports ? require('./solution-model.js') : null);
    var FNS = g.MATM0_FNS || (typeof module !== 'undefined' && module.exports ? require('./math-fns.js') : null);
    if (!AST) throw new Error('math-matrix: brak MATM0_AST');

    var R = AST.R, ZERO = AST.ZERO, ONE = AST.ONE, NotSupported = AST.NotSupported;
    var rAdd = AST.add, rSub = AST.sub, rNeg = AST.neg, rMul = AST.mul, rDiv = AST.div;
    var rIsZero = AST.isZero, rIsInt = AST.isInt, rEq = AST.eq, rToNum = AST.toNum, rPow = AST.powR;

    /** @typedef {{ n: bigint, d: bigint }} Rat */
    /** @typedef {{ rows: number, cols: number, data: Rat[][] }} Matrix */
    /** @typedef {{ id: string, nazwa: string, opis: string, rodzaj: string, polecany?: boolean, plan: string[], elementy: any[], ściąga: string[], zapis: any[] }} Sposob */

    var MAX_DIM = 6;
    var BIG_LIMIT = 10n ** 40n;
    var SUB_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

    /** Błąd domenowy macierzy (czytelny komunikat dla użytkownika, np. niezgodne wymiary).
     * @param {string} msg */
    function MatrixError(msg) {
        this.name = 'MatrixError';
        this.message = msg;
    }
    MatrixError.prototype = Object.create(Error.prototype);

    /** @param {string} msg @returns {never} */
    function failMatrix(msg) {
        throw new (/** @type {any} */ (MatrixError))(msg);
    }

    /** @param {Rat} r @returns {Rat} */
    function checkRat(r) {
        var an = r.n < 0n ? -r.n : r.n;
        var ad = r.d < 0n ? -r.d : r.d;
        if (an > BIG_LIMIT || ad > BIG_LIMIT) throw new (/** @type {any} */ (NotSupported))();
        return r;
    }

    /** @param {number} n @returns {string} */
    function subNum(n) {
        return String(n).replace(/\d/g, function (d) { return SUB_DIGITS[+d]; });
    }

    /** @param {Rat} r @returns {string} */
    function rFmt(r) {
        var s = r.n < 0n ? '−' : '';
        var an = r.n < 0n ? -r.n : r.n;
        return r.d === 1n ? s + an.toString() : s + an.toString() + '/' + r.d.toString();
    }

    /** @param {Rat} r @returns {string} */
    function rFmtParen(r) {
        var s = rFmt(r);
        return (r.n < 0n || r.d !== 1n) ? '(' + s + ')' : s;
    }

    /** @param {Rat} a @returns {Rat} */
    function rAbs(a) { return a.n < 0n ? rNeg(a) : a; }

    /** @param {Matrix} A @returns {string} */
    function fmtMatrix(A) {
        return '[' + A.data.map(function (row) {
            return '[' + row.map(rFmt).join(', ') + ']';
        }).join(', ') + ']';
    }

    /** Format macierzy rozszerzonej [A | B] (B może być wektorem Rat[] albo macierzą Matrix).
     * @param {Matrix} A @param {Rat[] | Matrix} B @returns {string} */
    function fmtAugmented(A, B) {
        var isMat = !Array.isArray(B);
        return '[' + A.data.map(function (row, i) {
            var left = row.map(rFmt).join(', ');
            var right = isMat
                ? (/** @type {Matrix} */ (B)).data[i].map(rFmt).join(', ')
                : rFmt((/** @type {Rat[]} */ (B))[i]);
            return '[' + left + ' | ' + right + ']';
        }).join(', ') + ']';
    }

    /** @param {Rat[][]} rows @returns {Matrix} */
    function makeMatrix(rows) {
        var r = rows.length;
        var c = r ? rows[0].length : 0;
        return { rows: r, cols: c, data: rows };
    }

    /** @param {Matrix} A @returns {Matrix} */
    function matClone(A) {
        return makeMatrix(A.data.map(function (row) { return row.slice(); }));
    }

    /** @param {number} n @returns {Matrix} */
    function matEye(n) {
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < n; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < n; j++) row.push(i === j ? ONE : ZERO);
            rows.push(row);
        }
        return makeMatrix(rows);
    }

    /** @param {Matrix} A @param {Matrix} B @returns {boolean} */
    function matEq(A, B) {
        if (A.rows !== B.rows || A.cols !== B.cols) return false;
        for (var i = 0; i < A.rows; i++) {
            for (var j = 0; j < A.cols; j++) {
                if (!rEq(A.data[i][j], B.data[i][j])) return false;
            }
        }
        return true;
    }

    /** @param {Matrix} A @returns {string} */
    function dimStr(A) { return A.rows + '×' + A.cols; }

    // ── Parsowanie komórki, macierzy i układów równań ────────
    /** @param {any} n @returns {Rat} */
    function evalRatAst(n) {
        if (!n) throw new SyntaxError('pusty węzeł');
        if (n.k === 'num') return checkRat(n.v);
        if (n.k === 'neg') return checkRat(rNeg(evalRatAst(n.a)));
        if (n.k === 'add') return checkRat(rAdd(evalRatAst(n.a), evalRatAst(n.b)));
        if (n.k === 'sub') return checkRat(rSub(evalRatAst(n.a), evalRatAst(n.b)));
        if (n.k === 'mul') return checkRat(rMul(evalRatAst(n.a), evalRatAst(n.b)));
        if (n.k === 'div') {
            var den = evalRatAst(n.b);
            if (rIsZero(den)) failMatrix('Dzielenie przez zero w komórce macierzy');
            return checkRat(rDiv(evalRatAst(n.a), den));
        }
        if (n.k === 'pow') {
            var base = evalRatAst(n.a), exp = evalRatAst(n.b);
            if (!rIsInt(exp)) throw new (/** @type {any} */ (NotSupported))();
            var e = Number(exp.n);
            if (!Number.isInteger(e) || Math.abs(e) > 20) throw new (/** @type {any} */ (NotSupported))();
            if (e < 0 && rIsZero(base)) failMatrix('Dzielenie przez zero w potędze ujemnej');
            return checkRat(rPow(base, e));
        }
        throw new (/** @type {any} */ (NotSupported))();
    }

    /** @param {string} src @returns {Rat} */
    function parseRatCell(src) {
        var s = String(src || '').trim();
        if (!s || s.indexOf('□') >= 0) throw new SyntaxError('pusta komórka');
        for (var fm; (fm = /(^|[^a-zA-ZÀ-ſ_])(max|min)\(/i.exec(s));) { // max(1;2) i 2max(1;2) w komórce: najpierw sama liczba
            var open = fm.index + fm[0].length - 1, close = findMatching(s, open);
            if (close < 0) throw new SyntaxError('max/min: niedomknięty nawias');
            var args = s.slice(open + 1, close), parts = splitTop(args, ';');
            if (parts.length < 2) parts = splitTop(args.replace(/,\s/g, ';'), ';');
            if (parts.length < 2) throw new (/** @type {any} */ (NotSupported))(); // „max(1,5)”: 1,5 czy 1 i 5?
            var vals = parts.map(parseRatCell), best = vals[0], big = fm[2].toLowerCase() === 'max';
            vals.forEach(function (v) { if (big ? v.n * best.d > best.n * v.d : v.n * best.d < best.n * v.d) best = v; });
            s = s.slice(0, fm.index + fm[1].length) + '(' + best.n + '/' + best.d + ')' + s.slice(close + 1);
        }
        s = s.replace(/−/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
        var ast = AST.parse(s, {});
        return evalRatAst(ast);
    }

    /** Dzieli napis na poziomie 0 nawiasów po separatorze.
     * @param {string} s @param {string} sep @returns {string[]} */
    function splitTop(s, sep) {
        /** @type {string[]} */ var out = [];
        var d = 0, start = 0;
        for (var i = 0; i < s.length; i++) {
            var c = s[i];
            if (c === '(' || c === '[' || c === '{') d++;
            else if (c === ')' || c === ']' || c === '}') d--;
            else if (c === sep && d === 0) {
                out.push(s.slice(start, i));
                start = i + 1;
            }
        }
        if (d !== 0) throw new SyntaxError('niedomknięty nawias');
        out.push(s.slice(start));
        return out;
    }

    /** Zwraca indeks pasującego zamykającego nawiasu lub -1.
     * @param {string} s @param {number} openIdx @returns {number} */
    function findMatching(s, openIdx) {
        var open = s[openIdx];
        var close = open === '[' ? ']' : open === '(' ? ')' : open === '{' ? '}' : '';
        if (!close) return -1;
        var d = 0;
        for (var i = openIdx; i < s.length; i++) {
            if (s[i] === open) d++;
            else if (s[i] === close && --d === 0) return i;
        }
        return -1;
    }

    /** Dzieli wiersze macierzy na komórki; niejednoznaczny przecinek („1,5, 2”) to błąd, nie zgadywanie.
     * @param {string[]} rows @returns {string[][]} */
    function splitCells(rows) {
        var cells = FNS.matrixCells(rows);
        if (!cells) failMatrix('Oddziel liczby średnikiem: [[1,5; 2], [3; 4]]');
        return cells;
    }

    /** Parsuje literał macierzy `[[a, b], [c, d]]`.
     * @param {string} raw @returns {Matrix} */
    function parseMatrix(raw) {
        var s = String(raw || '').trim();
        if (s.length < 4 || s[0] !== '[' || findMatching(s, 0) !== s.length - 1) {
            throw new SyntaxError('niepoprawny zapis macierzy');
        }
        var inner = s.slice(1, -1).trim();
        if (!inner || inner[0] !== '[') throw new SyntaxError('brak wierszy macierzy');
        var rowStrs = splitTop(inner, ',');
        if (rowStrs.length === 1 && splitTop(inner, ';').length > 1) rowStrs = splitTop(inner, ';');
        if (rowStrs.length < 1 || rowStrs.length > MAX_DIM) {
            failMatrix('Obsługujemy macierze od 1×1 do ' + MAX_DIM + '×' + MAX_DIM);
        }
        /** @type {Rat[][]} */ var data = [];
        var cols = -1;
        var inners = rowStrs.map(function (row) {
            var rs = row.trim();
            if (rs.length < 2 || rs[0] !== '[' || findMatching(rs, 0) !== rs.length - 1) {
                throw new SyntaxError('niepoprawny wiersz macierzy');
            }
            var rInner = rs.slice(1, -1).trim();
            if (rInner.indexOf('|') >= 0) throw new SyntaxError('macierz rozszerzona wymaga gauss/cramer');
            return rInner;
        });
        var allCells = splitCells(inners);
        for (var i = 0; i < allCells.length; i++) {
            var cells = allCells[i];
            if (cells.length < 1 || cells.length > MAX_DIM) {
                failMatrix('Obsługujemy macierze od 1×1 do ' + MAX_DIM + '×' + MAX_DIM);
            }
            if (cols < 0) cols = cells.length;
            else if (cells.length !== cols) {
                failMatrix('Wiersze macierzy mają różną liczbę kolumn (' + cols + ' i ' + cells.length + ')');
            }
            data.push(cells.map(parseRatCell));
        }
        return makeMatrix(data);
    }

    /** Parsuje macierz rozszerzoną `[[a, b | c], [d, e | f]]` → `{ A, b }`.
     * @param {string} raw @returns {{ A: Matrix, b: Rat[] }} */
    function parseAugmented(raw) {
        var s = String(raw || '').trim();
        if (s.length < 4 || s[0] !== '[' || findMatching(s, 0) !== s.length - 1) {
            throw new SyntaxError('niepoprawny zapis macierzy rozszerzonej');
        }
        var inner = s.slice(1, -1).trim();
        var rowStrs = splitTop(inner, ',');
        if (rowStrs.length === 1 && splitTop(inner, ';').length > 1) rowStrs = splitTop(inner, ';');
        if (rowStrs.length < 1 || rowStrs.length > MAX_DIM) {
            failMatrix('Obsługujemy układy do ' + MAX_DIM + ' równań');
        }
        /** @type {Rat[][]} */ var aData = [];
        /** @type {Rat[]} */ var bVec = [];
        var cols = -1;
        var rowSides = rowStrs.map(function (row) {
            var rs = row.trim();
            if (rs.length < 2 || rs[0] !== '[' || findMatching(rs, 0) !== rs.length - 1) {
                throw new SyntaxError('niepoprawny wiersz macierzy rozszerzonej');
            }
            var rInner = rs.slice(1, -1).trim();
            var sides = splitTop(rInner, '|');
            if (sides.length !== 2) throw new SyntaxError('każdy wiersz macierzy rozszerzonej musi mieć jeden znak |');
            return sides.map(function (x) { return x.trim(); });
        });
        var leftAll = splitCells(rowSides.map(function (x) { return x[0]; }));
        for (var i = 0; i < leftAll.length; i++) {
            var leftCells = leftAll[i].map(parseRatCell);
            // po prawej stoi jedna liczba, więc „3,5” bez spacji to przecinek dziesiętny
            if (/;|,\s|\s,/.test(rowSides[i][1])) failMatrix('Prawa strona macierzy rozszerzonej musi mieć jedną kolumnę wyrazów wolnych');
            if (leftCells.length < 1 || leftCells.length > MAX_DIM) failMatrix('Obsługujemy do ' + MAX_DIM + ' niewiadomych');
            if (cols < 0) cols = leftCells.length;
            else if (leftCells.length !== cols) failMatrix('Wiersze macierzy mają różną liczbę kolumn');
            aData.push(leftCells);
            bVec.push(parseRatCell(rowSides[i][1]));
        }
        return { A: makeMatrix(aData), b: bVec };
    }

    /** Parsuje wektor `[5, 11]` lub `[[5], [11]]`.
     * @param {string} raw @returns {Rat[]} */
    function parseVector(raw) {
        var s = String(raw || '').trim();
        if (s.startsWith('[[')) {
            var m = parseMatrix(s);
            if (m.cols === 1) return m.data.map(function (r) { return r[0]; });
            if (m.rows === 1) return m.data[0].slice();
            failMatrix('Wektor wyrazów wolnych musi mieć jedną kolumnę albo jeden wiersz');
        }
        if (s.length < 3 || s[0] !== '[' || findMatching(s, 0) !== s.length - 1) {
            throw new SyntaxError('niepoprawny wektor');
        }
        return splitCells([s.slice(1, -1)])[0].map(parseRatCell);
    }

    /** Ekstrakcja liniowej kombinacji `c0 + Σ c_v · v` z AST.
     * @param {any} n @returns {{ c: Rat, vars: Record<string, Rat> } | null} */
    function extractLinear(n) {
        if (!n) return null;
        if (n.k === 'num') return { c: checkRat(n.v), vars: {} };
        if (n.k === 'var') {
            /** @type {Record<string, Rat>} */ var vm = {};
            vm[n.v] = ONE;
            return { c: ZERO, vars: vm };
        }
        if (n.k === 'neg') {
            var a0 = extractLinear(n.a);
            if (!a0) return null;
            /** @type {Record<string, Rat>} */ var nv = {};
            for (var k0 in a0.vars) nv[k0] = rNeg(a0.vars[k0]);
            return { c: rNeg(a0.c), vars: nv };
        }
        if (n.k === 'add' || n.k === 'sub') {
            var l = extractLinear(n.a), r = extractLinear(n.b);
            if (!l || !r) return null;
            var sgn = n.k === 'add' ? 1 : -1;
            /** @type {Record<string, Rat>} */ var outV = {};
            for (var kl in l.vars) outV[kl] = l.vars[kl];
            for (var kr in r.vars) {
                var term = sgn > 0 ? r.vars[kr] : rNeg(r.vars[kr]);
                outV[kr] = outV[kr] ? rAdd(outV[kr], term) : term;
            }
            return { c: sgn > 0 ? rAdd(l.c, r.c) : rSub(l.c, r.c), vars: outV };
        }
        if (n.k === 'mul') {
            var ml = extractLinear(n.a), mr = extractLinear(n.b);
            if (!ml || !mr) return null;
            var lHasV = Object.keys(ml.vars).some(function (k) { return !rIsZero(ml.vars[k]); });
            var rHasV = Object.keys(mr.vars).some(function (k) { return !rIsZero(mr.vars[k]); });
            if (lHasV && rHasV) return null; // nieliniowe
            var scalar = lHasV ? mr.c : ml.c;
            var vec = lHasV ? ml : mr;
            /** @type {Record<string, Rat>} */ var mv = {};
            for (var km in vec.vars) mv[km] = checkRat(rMul(vec.vars[km], scalar));
            return { c: checkRat(rMul(vec.c, scalar)), vars: mv };
        }
        if (n.k === 'div') {
            var dl = extractLinear(n.a), dr = extractLinear(n.b);
            if (!dl || !dr) return null;
            var drHasV = Object.keys(dr.vars).some(function (k) { return !rIsZero(dr.vars[k]); });
            if (drHasV || rIsZero(dr.c)) return null;
            /** @type {Record<string, Rat>} */ var dv = {};
            for (var kd in dl.vars) dv[kd] = checkRat(rDiv(dl.vars[kd], dr.c));
            return { c: checkRat(rDiv(dl.c, dr.c)), vars: dv };
        }
        return null;
    }

    /** Parsuje układ równań liniowych (np. `2x + y = 5; x - y = 1`) na `{ A, b, vars }`.
     * @param {string} raw @returns {{ A: Matrix, b: Rat[], vars: string[], eqs: string[] }} */
    function parseLinearEquations(raw) {
        var s = String(raw || '').trim();
        var parts = splitTop(s, ';');
        if (parts.length < 2) parts = splitTop(s, ',');
        parts = parts.map(function (p) { return p.trim(); }).filter(Boolean);
        if (parts.length < 2 || parts.length > MAX_DIM) {
            failMatrix('Układ równań musi mieć od 2 do ' + MAX_DIM + ' równań');
        }
        /** @type {Array<{ c: Rat, vars: Record<string, Rat> }>} */ var parsed = [];
        /** @type {Set<string>} */ var varSet = new Set();
        /** @type {string[]} */ var eqs = [];
        for (var i = 0; i < parts.length; i++) {
            var eqParts = splitTop(parts[i], '=');
            if (eqParts.length !== 2) failMatrix('Każde równanie układu musi zawierać jeden znak =');
            var lhsS = eqParts[0].trim().replace(/−/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
            var rhsS = eqParts[1].trim().replace(/−/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
            var lAst = AST.parse(lhsS, { singleLetters: true });
            var rAst = AST.parse(rhsS, { singleLetters: true });
            var diffLin = extractLinear({ k: 'sub', a: lAst, b: rAst });
            if (!diffLin) failMatrix('Metody macierzowe obsługują wyłącznie układy równań liniowych');
            for (var vk in diffLin.vars) {
                if (!rIsZero(diffLin.vars[vk])) varSet.add(vk);
            }
            parsed.push(diffLin);
            eqs.push(eqParts[0].trim().replace(/-/g, '−') + ' = ' + eqParts[1].trim().replace(/-/g, '−'));
        }
        var ORDER = ['x', 'y', 'z', 'w', 'u', 'v', 'a', 'b', 'c', 'd'];
        var vars = Array.from(varSet).sort(function (a, b) {
            var ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
            if (ia >= 0 && ib >= 0) return ia - ib;
            if (ia >= 0) return -1;
            if (ib >= 0) return 1;
            return a < b ? -1 : 1;
        });
        if (!vars.length || vars.length > MAX_DIM) failMatrix('Układ musi mieć od 1 do ' + MAX_DIM + ' niewiadomych');
        /** @type {Rat[][]} */ var aData = [];
        /** @type {Rat[]} */ var bVec = [];
        for (var r = 0; r < parsed.length; r++) {
            /** @type {Rat[]} */ var row = [];
            for (var c = 0; c < vars.length; c++) {
                row.push(parsed[r].vars[vars[c]] || ZERO);
            }
            aData.push(row);
            bVec.push(rNeg(parsed[r].c)); // Ax + c = 0  =>  Ax = -c
        }
        return { A: makeMatrix(aData), b: bVec, vars: vars, eqs: eqs };
    }

    // ── Rdzeń dokładnych operacji macierzowych z weryfikacją ──

    /** @param {Matrix} A @param {Matrix} B @returns {Matrix} */
    function matAdd(A, B) {
        if (A.rows !== B.rows || A.cols !== B.cols) {
            failMatrix('Niezgodne wymiary macierzy (' + dimStr(A) + ' i ' + dimStr(B) + ') — dodawanie wymaga jednakowych wymiarów');
        }
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < A.rows; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < A.cols; j++) row.push(checkRat(rAdd(A.data[i][j], B.data[i][j])));
            rows.push(row);
        }
        var res = makeMatrix(rows);
        // Niezależna weryfikacja: res - B === A
        for (var vi = 0; vi < A.rows; vi++) {
            for (var vj = 0; vj < A.cols; vj++) {
                if (!rEq(rSub(res.data[vi][vj], B.data[vi][vj]), A.data[vi][vj])) throw new (/** @type {any} */ (NotSupported))();
            }
        }
        return res;
    }

    /** @param {Matrix} A @param {Matrix} B @returns {Matrix} */
    function matSub(A, B) {
        if (A.rows !== B.rows || A.cols !== B.cols) {
            failMatrix('Niezgodne wymiary macierzy (' + dimStr(A) + ' i ' + dimStr(B) + ') — odejmowanie wymaga jednakowych wymiarów');
        }
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < A.rows; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < A.cols; j++) row.push(checkRat(rSub(A.data[i][j], B.data[i][j])));
            rows.push(row);
        }
        var res = makeMatrix(rows);
        if (!matEq(matAdd(res, B), A)) throw new (/** @type {any} */ (NotSupported))();
        return res;
    }

    /** @param {Rat} k @param {Matrix} A @returns {Matrix} */
    function matScale(k, A) {
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < A.rows; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < A.cols; j++) row.push(checkRat(rMul(k, A.data[i][j])));
            rows.push(row);
        }
        return makeMatrix(rows);
    }

    /** @param {Matrix} A @returns {Matrix} */
    function matNeg(A) { return matScale(R(-1), A); }

    /** @param {Matrix} A @param {Matrix} B @returns {Matrix} */
    function matMul(A, B) {
        if (A.cols !== B.rows) {
            failMatrix('Niezgodne wymiary macierzy (' + dimStr(A) + ' i ' + dimStr(B) + ') — liczba kolumn pierwszej musi być równa liczbie wierszy drugiej');
        }
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < A.rows; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < B.cols; j++) {
                var sum = ZERO;
                for (var k = 0; k < A.cols; k++) {
                    sum = checkRat(rAdd(sum, rMul(A.data[i][k], B.data[k][j])));
                }
                row.push(sum);
            }
            rows.push(row);
        }
        var res = makeMatrix(rows);
        // Niezależna weryfikacja sum wierszowych: (A·B)·1 === A·(B·1)
        for (var vi = 0; vi < A.rows; vi++) {
            var lhs = ZERO, rhs = ZERO;
            for (var vj = 0; vj < B.cols; vj++) lhs = rAdd(lhs, res.data[vi][vj]);
            for (var vk = 0; vk < A.cols; vk++) {
                var bRowSum = ZERO;
                for (var vj2 = 0; vj2 < B.cols; vj2++) bRowSum = rAdd(bRowSum, B.data[vk][vj2]);
                rhs = rAdd(rhs, rMul(A.data[vi][vk], bRowSum));
            }
            if (!rEq(lhs, rhs)) throw new (/** @type {any} */ (NotSupported))();
        }
        return res;
    }

    /** @param {Matrix} A @returns {Matrix} */
    function matTranspose(A) {
        /** @type {Rat[][]} */ var rows = [];
        for (var j = 0; j < A.cols; j++) {
            /** @type {Rat[]} */ var row = [];
            for (var i = 0; i < A.rows; i++) row.push(A.data[i][j]);
            rows.push(row);
        }
        var T = makeMatrix(rows);
        // Niezależna weryfikacja: (A^T)^T === A
        if (T.rows !== A.cols || T.cols !== A.rows) throw new (/** @type {any} */ (NotSupported))();
        for (var vi = 0; vi < A.rows; vi++) {
            for (var vj = 0; vj < A.cols; vj++) {
                if (!rEq(T.data[vj][vi], A.data[vi][vj])) throw new (/** @type {any} */ (NotSupported))();
            }
        }
        return T;
    }

    /** @param {Matrix} A @returns {Rat} */
    function matTrace(A) {
        if (A.rows !== A.cols) {
            failMatrix('Ślad istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        }
        var s = ZERO;
        for (var i = 0; i < A.rows; i++) s = checkRat(rAdd(s, A.data[i][i]));
        return s;
    }

    /** Niezależny wyznacznik: bezułamkowy algorytm Bareissa (oddzielny od Gaussa, Sarrusa i Laplace’a).
     * @param {Matrix} A @returns {Rat} */
    function matDetBareiss(A) {
        if (A.rows !== A.cols) failMatrix('Wyznacznik istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        var n = A.rows;
        if (n === 1) return A.data[0][0];
        if (n === 2) return checkRat(rSub(rMul(A.data[0][0], A.data[1][1]), rMul(A.data[0][1], A.data[1][0])));
        var M = matClone(A).data;
        var sign = 1;
        var prevPivot = ONE;
        for (var k = 0; k < n - 1; k++) {
            var piv = k;
            while (piv < n && rIsZero(M[piv][k])) piv++;
            if (piv === n) return ZERO;
            if (piv !== k) {
                var tmp = M[k]; M[k] = M[piv]; M[piv] = tmp;
                sign = -sign;
            }
            var akk = M[k][k];
            for (var i = k + 1; i < n; i++) {
                for (var j = k + 1; j < n; j++) {
                    var num = rSub(rMul(akk, M[i][j]), rMul(M[i][k], M[k][j]));
                    M[i][j] = checkRat(rDiv(num, prevPivot));
                }
                M[i][k] = ZERO;
            }
            prevPivot = akk;
        }
        var d = M[n - 1][n - 1];
        return sign < 0 ? rNeg(d) : d;
    }

    /** Podmacierz bez wiersza skipR i kolumny skipC.
     * @param {Matrix} A @param {number} skipR @param {number} skipC @returns {Matrix} */
    function matMinor(A, skipR, skipC) {
        /** @type {Rat[][]} */ var rows = [];
        for (var i = 0; i < A.rows; i++) {
            if (i === skipR) continue;
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < A.cols; j++) {
                if (j === skipC) continue;
                row.push(A.data[i][j]);
            }
            rows.push(row);
        }
        return makeMatrix(rows);
    }

    /** Wybór wiersza lub kolumny z największą liczbą zer dla rozwinięcia Laplace’a.
     * @param {Matrix} A @returns {{ axis: 'row'|'col', index: number, zeros: number }} */
    function bestLaplaceLine(A) {
        var best = { axis: /** @type {'row'|'col'} */ ('row'), index: 0, zeros: -1 };
        for (var i = 0; i < A.rows; i++) {
            var z = 0;
            for (var j = 0; j < A.cols; j++) if (rIsZero(A.data[i][j])) z++;
            if (z > best.zeros) best = { axis: 'row', index: i, zeros: z };
        }
        for (var c = 0; c < A.cols; c++) {
            var zc = 0;
            for (var r = 0; r < A.rows; r++) if (rIsZero(A.data[r][c])) zc++;
            if (zc > best.zeros) best = { axis: 'col', index: c, zeros: zc };
        }
        return best;
    }

    /** Wyznacznik przez rozwinięcie Laplace’a (rekurencyjnie) — weryfikowany Bareissem.
     * @param {Matrix} A @returns {Rat} */
    function matDetLaplaceVal(A) {
        if (A.rows !== A.cols) failMatrix('Wyznacznik istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        var n = A.rows;
        if (n === 1) return A.data[0][0];
        if (n === 2) return checkRat(rSub(rMul(A.data[0][0], A.data[1][1]), rMul(A.data[0][1], A.data[1][0])));
        var line = bestLaplaceLine(A);
        var sum = ZERO;
        for (var k = 0; k < n; k++) {
            var r = line.axis === 'row' ? line.index : k;
            var c = line.axis === 'row' ? k : line.index;
            var a = A.data[r][c];
            if (rIsZero(a)) continue;
            var minorDet = matDetLaplaceVal(matMinor(A, r, c));
            var term = checkRat(rMul(a, minorDet));
            if ((r + c) % 2 === 1) term = rNeg(term);
            sum = checkRat(rAdd(sum, term));
        }
        return sum;
    }

    /** Wyznacznik z niezależnym sprawdzeniem Bareiss vs Laplace/Gauss.
     * @param {Matrix} A @returns {Rat} */
    function matDet(A) {
        var d1 = matDetBareiss(A);
        var d2 = A.rows <= 5 ? matDetLaplaceVal(A) : matDetGaussTrace(A).det;
        if (!rEq(d1, d2)) throw new (/** @type {any} */ (NotSupported))();
        return d1;
    }

    /** Eliminacja Gaussa do postaci górnotrójkątnej z logiem operacji wierszowych (do wyznacznika ≥4×4).
     * @param {Matrix} A @returns {{ det: Rat, swaps: number, upper: Matrix, ops: Array<{ desc: string, state: Matrix }> }} */
    function matDetGaussTrace(A) {
        if (A.rows !== A.cols) failMatrix('Wyznacznik istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        var n = A.rows;
        var M = matClone(A);
        var swaps = 0;
        /** @type {Array<{ desc: string, state: Matrix }>} */ var ops = [];
        for (var col = 0; col < n; col++) {
            var piv = col;
            while (piv < n && rIsZero(M.data[piv][col])) piv++;
            if (piv === n) return { det: ZERO, swaps: swaps, upper: M, ops: ops };
            if (piv !== col) {
                var tmp = M.data[col]; M.data[col] = M.data[piv]; M.data[piv] = tmp;
                swaps++;
                ops.push({ desc: 'W' + subNum(col + 1) + ' ↔ W' + subNum(piv + 1) + ' (zmiana znaku wyznacznika)', state: matClone(M) });
            }
            var pv = M.data[col][col];
            /** @type {string[]} */ var colDescs = [];
            for (var row = col + 1; row < n; row++) {
                if (rIsZero(M.data[row][col])) continue;
                var factor = checkRat(rDiv(M.data[row][col], pv));
                for (var j = col; j < n; j++) {
                    M.data[row][j] = checkRat(rSub(M.data[row][j], rMul(factor, M.data[col][j])));
                }
                colDescs.push(fmtRowOp(row, col, rNeg(factor)));
            }
            if (colDescs.length) ops.push({ desc: colDescs.join(',  '), state: matClone(M) });
        }
        var prod = ONE;
        for (var i = 0; i < n; i++) prod = checkRat(rMul(prod, M.data[i][i]));
        if (swaps % 2 === 1) prod = rNeg(prod);
        return { det: prod, swaps: swaps, upper: M, ops: ops };
    }

    /** Formatuje opis operacji elementarnej `W_target ← W_target + coef·W_src`.
     * @param {number} targetIdx 0-based @param {number} srcIdx 0-based @param {Rat} coef @returns {string} */
    function fmtRowOp(targetIdx, srcIdx, coef) {
        var wt = 'W' + subNum(targetIdx + 1);
        var ws = 'W' + subNum(srcIdx + 1);
        var neg = coef.n < 0n;
        var ac = rAbs(coef);
        var cStr = rEq(ac, ONE) ? '' : rFmt(ac) + ' · ';
        return wt + ' ← ' + wt + (neg ? ' − ' : ' + ') + cStr + ws;
    }

    /** Macierz odwrotna metodą Gaussa-Jordana `[A | I] → [I | A⁻¹]` z logiem kroków i podwójnym sprawdzeniem `A·A⁻¹ = I` i `A⁻¹·A = I`.
     * @param {Matrix} A @returns {{ inv: Matrix, ops: Array<{ desc: string, left: Matrix, right: Matrix }> } | null} */
    function matInvGaussJordanTrace(A) {
        if (A.rows !== A.cols) failMatrix('Macierz odwrotna istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        var n = A.rows;
        var L = matClone(A);
        var I = matEye(n);
        /** @type {Array<{ desc: string, left: Matrix, right: Matrix }>} */ var ops = [];

        for (var col = 0; col < n; col++) {
            var piv = col;
            while (piv < n && rIsZero(L.data[piv][col])) piv++;
            if (piv === n) return null; // osobliwa
            if (piv !== col) {
                var tl = L.data[col]; L.data[col] = L.data[piv]; L.data[piv] = tl;
                var tr = I.data[col]; I.data[col] = I.data[piv]; I.data[piv] = tr;
                ops.push({ desc: 'W' + subNum(col + 1) + ' ↔ W' + subNum(piv + 1), left: matClone(L), right: matClone(I) });
            }
            var pv = L.data[col][col];
            if (!rEq(pv, ONE)) {
                var invPv = checkRat(rDiv(ONE, pv));
                for (var j = 0; j < n; j++) {
                    L.data[col][j] = checkRat(rMul(L.data[col][j], invPv));
                    I.data[col][j] = checkRat(rMul(I.data[col][j], invPv));
                }
                var scaleDesc = pv.d === 1n && pv.n > 0n
                    ? 'W' + subNum(col + 1) + ' ← W' + subNum(col + 1) + ' / ' + rFmt(pv)
                    : 'W' + subNum(col + 1) + ' ← ' + rFmtParen(invPv) + ' · W' + subNum(col + 1);
                ops.push({ desc: scaleDesc, left: matClone(L), right: matClone(I) });
            }
            /** @type {string[]} */ var elimDescs = [];
            for (var row = 0; row < n; row++) {
                if (row === col || rIsZero(L.data[row][col])) continue;
                var factor = L.data[row][col];
                for (var c = 0; c < n; c++) {
                    L.data[row][c] = checkRat(rSub(L.data[row][c], rMul(factor, L.data[col][c])));
                    I.data[row][c] = checkRat(rSub(I.data[row][c], rMul(factor, I.data[col][c])));
                }
                elimDescs.push(fmtRowOp(row, col, rNeg(factor)));
            }
            if (elimDescs.length) {
                ops.push({ desc: elimDescs.join(',  '), left: matClone(L), right: matClone(I) });
            }
        }
        // Zasada „bez sprawdzenia nie pokazujemy”: A · A⁻¹ === I oraz A⁻¹ · A === I
        var eye = matEye(n);
        if (!matEq(L, eye) || !matEq(matMul(A, I), eye) || !matEq(matMul(I, A), eye)) {
            throw new (/** @type {any} */ (NotSupported))();
        }
        return { inv: I, ops: ops };
    }

    /** @param {Matrix} A @returns {Matrix | null} */
    function matInv(A) {
        var tr = matInvGaussJordanTrace(A);
        return tr ? tr.inv : null;
    }

    /** Macierz dopełnień algebraicznych transponowana (dołączona A^D) dla 2×2 i 3×3.
     * @param {Matrix} A @returns {{ det: Rat, cof: Matrix, adj: Matrix, inv: Matrix } | null} */
    function matInvAdjugate(A) {
        var det = matDet(A);
        if (rIsZero(det)) return null;
        var n = A.rows;
        /** @type {Rat[][]} */ var cofRows = [];
        for (var i = 0; i < n; i++) {
            /** @type {Rat[]} */ var row = [];
            for (var j = 0; j < n; j++) {
                var mDet = n === 1 ? ONE : matDet(matMinor(A, i, j));
                row.push((i + j) % 2 === 1 ? rNeg(mDet) : mDet);
            }
            cofRows.push(row);
        }
        var cof = makeMatrix(cofRows);
        var adj = matTranspose(cof);
        var inv = matScale(rDiv(ONE, det), adj);
        var eye = matEye(n);
        if (!matEq(matMul(A, inv), eye) || !matEq(matMul(inv, A), eye)) {
            throw new (/** @type {any} */ (NotSupported))();
        }
        return { det: det, cof: cof, adj: adj, inv: inv };
    }

    /** Potęgowanie macierzy kwadratowej A^n (n całkowite; ujemne przez A⁻¹).
     * @param {Matrix} A @param {number} n @returns {Matrix} */
    function matPow(A, n) {
        if (A.rows !== A.cols) failMatrix('Potęgować można tylko macierz kwadratową (podano ' + dimStr(A) + ')');
        if (!Number.isInteger(n) || Math.abs(n) > 12) failMatrix('Wykładnik potęgi macierzy musi być liczbą całkowitą od −12 do 12');
        if (n === 0) return matEye(A.rows);
        if (n < 0) {
            var inv = matInv(A);
            if (!inv) failMatrix('Macierz osobliwa (det = 0) — potęga ujemna nie istnieje');
            var resNeg = matPow(inv, -n);
            var pos = matPow(A, -n);
            if (!matEq(matMul(pos, resNeg), matEye(A.rows))) throw new (/** @type {any} */ (NotSupported))();
            return resNeg;
        }
        var res = matEye(A.rows), base = matClone(A), k = n;
        while (k > 0) {
            if (k & 1) res = matMul(res, base);
            k >>= 1;
            if (k > 0) base = matMul(base, base);
        }
        // Niezależna weryfikacja: det(A^n) === (det A)^n
        var dA = matDetBareiss(A);
        var dRes = matDetBareiss(res);
        if (!rEq(dRes, rPow(dA, n))) throw new (/** @type {any} */ (NotSupported))();
        return res;
    }

    /** Sprowadzenie macierzy do postaci schodkowej (REF) z zapisem operacji wierszowych — do rzędu.
     * @param {Matrix} A @returns {{ echelon: Matrix, rank: number, ops: Array<{ desc: string, state: Matrix }> }} */
    function matEchelonTrace(A) {
        var M = matClone(A);
        /** @type {Array<{ desc: string, state: Matrix }>} */ var ops = [];
        var r = 0;
        for (var col = 0; col < M.cols && r < M.rows; col++) {
            var piv = r;
            while (piv < M.rows && rIsZero(M.data[piv][col])) piv++;
            if (piv === M.rows) continue;
            if (piv !== r) {
                var tmp = M.data[r]; M.data[r] = M.data[piv]; M.data[piv] = tmp;
                ops.push({ desc: 'W' + subNum(r + 1) + ' ↔ W' + subNum(piv + 1), state: matClone(M) });
            }
            var pv = M.data[r][col];
            /** @type {string[]} */ var descs = [];
            for (var i = r + 1; i < M.rows; i++) {
                if (rIsZero(M.data[i][col])) continue;
                var factor = checkRat(rDiv(M.data[i][col], pv));
                for (var j = col; j < M.cols; j++) {
                    M.data[i][j] = checkRat(rSub(M.data[i][j], rMul(factor, M.data[r][j])));
                }
                descs.push(fmtRowOp(i, r, rNeg(factor)));
            }
            if (descs.length) ops.push({ desc: descs.join(',  '), state: matClone(M) });
            r++;
        }
        return { echelon: M, rank: r, ops: ops };
    }

    /** Rząd macierzy z niezależnym sprawdzeniem `rank(A) === rank(A^T)`.
     * @param {Matrix} A @returns {{ echelon: Matrix, rank: number, ops: Array<{ desc: string, state: Matrix }> }} */
    function matRankVerified(A) {
        var tr = matEchelonTrace(A);
        var trT = matEchelonTrace(matTranspose(A));
        if (tr.rank !== trT.rank) throw new (/** @type {any} */ (NotSupported))();
        return tr;
    }

    /** Eliminacja Gaussa-Jordana dla układu `[A | b]` (oznaczony / nieoznaczony / sprzeczny).
     * @param {Matrix} A @param {Rat[]} b
     * @returns {{ status: 'unique'|'infinite'|'inconsistent', rankA: number, rankAb: number, rrefA: Matrix, rrefB: Rat[], pivotCols: number[], solution?: Rat[], paramExprs?: Array<{ c: Rat, terms: Array<{ paramIdx: number, coef: Rat }> }>, freeCols: number[], ops: Array<{ desc: string, A: Matrix, b: Rat[] }> }} */
    function solveGaussCore(A, b) {
        if (A.rows !== b.length) failMatrix('Liczba wierszy macierzy (' + A.rows + ') nie zgadza się z długością wektora wyrazów wolnych (' + b.length + ')');
        var M = matClone(A);
        var v = b.slice();
        var m = M.rows, n = M.cols;
        /** @type {Array<{ desc: string, A: Matrix, b: Rat[] }>} */ var ops = [];
        /** @type {number[]} */ var pivotCols = [];
        var r = 0;

        for (var col = 0; col < n && r < m; col++) {
            var piv = r;
            while (piv < m && rIsZero(M.data[piv][col])) piv++;
            if (piv === m) continue;
            if (piv !== r) {
                var tm = M.data[r]; M.data[r] = M.data[piv]; M.data[piv] = tm;
                var tv = v[r]; v[r] = v[piv]; v[piv] = tv;
                ops.push({ desc: 'W' + subNum(r + 1) + ' ↔ W' + subNum(piv + 1), A: matClone(M), b: v.slice() });
            }
            var pv = M.data[r][col];
            if (!rEq(pv, ONE)) {
                var invPv = checkRat(rDiv(ONE, pv));
                for (var j = col; j < n; j++) M.data[r][j] = checkRat(rMul(M.data[r][j], invPv));
                v[r] = checkRat(rMul(v[r], invPv));
                var scDesc = pv.d === 1n && pv.n > 0n
                    ? 'W' + subNum(r + 1) + ' ← W' + subNum(r + 1) + ' / ' + rFmt(pv)
                    : 'W' + subNum(r + 1) + ' ← ' + rFmtParen(invPv) + ' · W' + subNum(r + 1);
                ops.push({ desc: scDesc, A: matClone(M), b: v.slice() });
            }
            /** @type {string[]} */ var descs = [];
            for (var row = 0; row < m; row++) {
                if (row === r || rIsZero(M.data[row][col])) continue;
                var factor = M.data[row][col];
                for (var c = col; c < n; c++) M.data[row][c] = checkRat(rSub(M.data[row][c], rMul(factor, M.data[r][c])));
                v[row] = checkRat(rSub(v[row], rMul(factor, v[r])));
                descs.push(fmtRowOp(row, r, rNeg(factor)));
            }
            if (descs.length) ops.push({ desc: descs.join(',  '), A: matClone(M), b: v.slice() });
            pivotCols.push(col);
            r++;
        }

        var rankA = pivotCols.length;
        var inconsistent = false;
        for (var i = rankA; i < m; i++) {
            if (!rIsZero(v[i])) { inconsistent = true; break; }
        }
        var rankAb = inconsistent ? rankA + 1 : rankA;
        /** @type {number[]} */ var freeCols = [];
        for (var fc = 0; fc < n; fc++) if (pivotCols.indexOf(fc) < 0) freeCols.push(fc);

        if (inconsistent) {
            return { status: 'inconsistent', rankA: rankA, rankAb: rankAb, rrefA: M, rrefB: v, pivotCols: pivotCols, freeCols: freeCols, ops: ops };
        }
        if (rankA === n) {
            var sol = v.slice(0, n);
            // Niezależna weryfikacja: A · x === b
            for (var ci = 0; ci < m; ci++) {
                var sum = ZERO;
                for (var cj = 0; cj < n; cj++) sum = checkRat(rAdd(sum, rMul(A.data[ci][cj], sol[cj])));
                if (!rEq(sum, b[ci])) throw new (/** @type {any} */ (NotSupported))();
            }
            return { status: 'unique', rankA: rankA, rankAb: rankAb, rrefA: M, rrefB: v, pivotCols: pivotCols, freeCols: freeCols, solution: sol, ops: ops };
        }

        // Układ nieoznaczony: parametryzacja zmiennych wolnych
        /** @type {Array<{ c: Rat, terms: Array<{ paramIdx: number, coef: Rat }> }>} */ var paramExprs = [];
        for (var vi = 0; vi < n; vi++) paramExprs.push({ c: ZERO, terms: [] });
        for (var fi = 0; fi < freeCols.length; fi++) {
            paramExprs[freeCols[fi]] = { c: ZERO, terms: [{ paramIdx: fi, coef: ONE }] };
        }
        for (var pi = 0; pi < pivotCols.length; pi++) {
            var pCol = pivotCols[pi];
            /** @type {Array<{ paramIdx: number, coef: Rat }>} */ var pTerms = [];
            for (var fj = 0; fj < freeCols.length; fj++) {
                var coeff = M.data[pi][freeCols[fj]];
                if (!rIsZero(coeff)) pTerms.push({ paramIdx: fj, coef: rNeg(coeff) });
            }
            paramExprs[pCol] = { c: v[pi], terms: pTerms };
        }
        // Niezależna weryfikacja parametryzacji dla t = 0 oraz t_k = 1 dla każdego parametru!
        var testCases = [freeCols.map(function () { return ZERO; })];
        for (var ti = 0; ti < freeCols.length; ti++) {
            var tc = freeCols.map(function (_x, idx) { return idx === ti ? ONE : ZERO; });
            testCases.push(tc);
        }
        for (var tci = 0; tci < testCases.length; tci++) {
            var pVals = testCases[tci];
            var xVec = paramExprs.map(function (pe) {
                var val = pe.c;
                for (var pt = 0; pt < pe.terms.length; pt++) {
                    val = rAdd(val, rMul(pe.terms[pt].coef, pVals[pe.terms[pt].paramIdx]));
                }
                return val;
            });
            for (var ri = 0; ri < m; ri++) {
                var lhs = ZERO;
                for (var cj2 = 0; cj2 < n; cj2++) lhs = rAdd(lhs, rMul(A.data[ri][cj2], xVec[cj2]));
                if (!rEq(lhs, b[ri])) throw new (/** @type {any} */ (NotSupported))();
            }
        }
        return { status: 'infinite', rankA: rankA, rankAb: rankAb, rrefA: M, rrefB: v, pivotCols: pivotCols, freeCols: freeCols, paramExprs: paramExprs, ops: ops };
    }

    // ── Budowanie rozwiązań w solution-model.js ──────────────
    /** @param {any} sol @returns {{ title: string, steps: any[], methods?: any[], solution: any }} */
    function wrapSolution(sol) {
        /** @param {any} sp */
        var toLegacy = function (sp) {
            var flat = SOL ? SOL.flattenVariant(sp.elementy) : sp.elementy;
            return flat.map(function (/** @type {any} */ k) {
                /** @type {any} */
                var st = { label: k.co, math: k.po && k.po.zapis != null ? k.po.zapis : '' };
                if (k.reguła) st.formula = { id: k.reguła };
                return st;
            });
        };
        var methods = sol.sposoby.map(function (/** @type {any} */ sp) {
            return { label: sp.nazwa, steps: toLegacy(sp) };
        });
        /** @type {any} */
        var explain = { title: sol.tytuł, steps: methods[0].steps, solution: sol };
        if (methods.length > 1) explain.methods = methods;
        return explain;
    }

    /** @param {{ id: string, nazwa: string, opis?: string, rodzaj?: string, polecany?: boolean, plan: string[] }} meta
     * @param {(b: any) => void} buildFn
     * @returns {{ sposob: Sposob, wynik: any }} */
    function makeMethod(meta, buildFn) {
        var b = SOL.createBuilder();
        buildFn(b);
        var built = b.gotowe();
        /** @type {Sposob} */
        var sp = {
            id: meta.id,
            nazwa: meta.nazwa,
            opis: meta.opis || '',
            rodzaj: meta.rodzaj || 'studia',
            plan: meta.plan,
            elementy: built.elementy,
            ściąga: [],
            zapis: [],
        };
        if (meta.polecany) sp.polecany = true;
        return { sposob: sp, wynik: built.wynik };
    }

    /** @param {string} title @param {string} zadanie @param {string} wynik @param {Sposob[]} sposoby @param {number | null} [numVal] */
    function finish(title, zadanie, wynik, sposoby, numVal) {
        /** @type {any} */
        var sol = {
            zadanie: { zapis: zadanie },
            wynik: { zapis: wynik },
            tytuł: title,
            sposoby: sposoby,
        };
        if (typeof numVal === 'number' && isFinite(numVal)) sol.przybliżenie = numVal;
        return {
            text: wynik,
            value: typeof numVal === 'number' && isFinite(numVal) ? numVal : null,
            kind: 'steps',
            explain: wrapSolution(sol),
        };
    }

    /** @param {string} msg */
    function errorResult(msg) {
        return { value: null, text: msg, error: msg, kind: 'steps' };
    }

    // ── Solvery zadań macierzowych z krokami ─────────────────

    /** @param {Matrix} A @param {Matrix} B @param {'+'|'-'} op */
    function solveAddSub(A, B, op) {
        var isAdd = op === '+';
        var res = isAdd ? matAdd(A, B) : matSub(A, B);
        var aS = fmtMatrix(A), bS = fmtMatrix(B), rS = fmtMatrix(res);
        var sym = isAdd ? ' + ' : ' − ';
        var zadanie = aS + sym + bS;
        /** @type {string[]} */ var detailRows = [];
        for (var i = 0; i < A.rows; i++) {
            /** @type {string[]} */ var cells = [];
            for (var j = 0; j < A.cols; j++) {
                var bj = B.data[i][j];
                cells.push(rFmt(A.data[i][j]) + (isAdd ? ' + ' : ' − ') + rFmtParen(bj) + ' = ' + rFmt(res.data[i][j]));
            }
            detailRows.push('wiersz ' + (i + 1) + ':  ' + cells.join(',  '));
        }
        var m = makeMethod({
            id: isAdd ? 'macierz-dodawanie' : 'macierz-odejmowanie',
            nazwa: isAdd ? 'Dodawanie po elementach' : 'Odejmowanie po elementach',
            opis: 'Każdą pozycję (i, j) liczymy osobno', polecany: true,
            plan: ['Wymiary macierzy', isAdd ? 'Dodanie elementów' : 'Odjęcie elementów'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 1,
                co: isAdd ? 'Dodaję odpowiadające elementy macierzy' : 'Odejmuję odpowiadające elementy macierzy',
                po: { zapis: '⟦' + zadanie + ' = ' + rS + '⟧' },
                relacja: ':', reguła: 'macierz-dodawanie',
                dlaczego: 'Obie macierze mają wymiar $' + A.rows + '\\times ' + A.cols + '$, więc łączymy liczby stojące w tych samych polach.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Macierze', zadanie, rS, [m.sposob], null);
    }

    /** @param {Rat} k @param {Matrix} A */
    function solveScale(k, A) {
        var res = matScale(k, A);
        var aS = fmtMatrix(A), rS = fmtMatrix(res);
        var zadanie = rFmtParen(k) + ' · ' + aS;
        var m = makeMethod({
            id: 'macierz-skalar', nazwa: 'Mnożenie przez liczbę',
            opis: 'Każdy element mnożymy przez skalar', polecany: true,
            plan: ['Macierz i skalar', 'Mnożenie elementów'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 1, co: 'Mnożę każdy element macierzy przez liczbę',
                po: { zapis: '⟦' + zadanie + ' = ' + rS + '⟧' },
                relacja: ':', reguła: 'macierz-skalar',
                dlaczego: 'Każdą liczbę w macierzy mnożymy osobno przez $' + rFmt(k).replace('−', '-') + '$.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Macierze', zadanie, rS, [m.sposob], null);
    }

    // ── „Pokaż, jak”: rachunek schowany w kroku ──────────────
    /** „c₁₁ = 1 · 5 + 2 · 7 = 19” dla każdego pola iloczynu @param {Matrix} A @param {Matrix} B @param {Matrix} res @returns {string[]} */
    function mulLines(A, B, res) {
        /** @type {string[]} */ var lines = [];
        for (var i = 0; i < A.rows; i++) {
            for (var j = 0; j < B.cols; j++) {
                /** @type {string[]} */ var terms = [];
                for (var k = 0; k < A.cols; k++) terms.push(rFmtParen(A.data[i][k]) + ' · ' + rFmtParen(B.data[k][j]));
                lines.push('c' + subNum(i + 1) + subNum(j + 1) + ' = ' + terms.join(' + ') + ' = ' + rFmt(res.data[i][j]));
            }
        }
        return lines;
    }
    /** @param {Matrix} A @param {Matrix} B @param {Matrix} res */
    function mulHow(A, B, res) {
        return { jak: [{
            co: 'Mnożę wiersze pierwszej macierzy przez kolumny drugiej', po: { zapis: mulLines(A, B, res).join('\n') }, relacja: ':', reguła: 'macierz-mnozenie',
            dlaczego: 'Pole $c_{ij}$ powstaje z wiersza $i$ pierwszej macierzy i kolumny $j$ drugiej.',
        }] };
    }
    /** rachunek polecanego sposobu innego zadania, np. wyznacznika wewnątrz wyrażenia @param {any} res wynik solveDet, solveInverse, solveRank… */
    function howOf(res) {
        var list = res.explain.solution.sposoby;
        var best = list.filter(function (/** @type {any} */ s) { return s.polecany; })[0] || list[0];
        return { jak: best.elementy.filter(function (/** @type {any} */ e) { return !e.stwierdzenie; }).map(function (/** @type {any} */ e) {
            return Object.assign({ co: e.co, po: e.po, relacja: e.relacja, reguła: e.reguła, dlaczego: e.dlaczego }, e.zmiana ? { zmiana: e.zmiana } : {});
        }) };
    }
    /** „1 · 6 − 4 · 2 = 6 − 8 = −2” @param {Matrix} M macierz 2×2 */
    function det2Calc(M) {
        var d = M.data, p = rMul(d[0][0], d[1][1]), q = rMul(d[0][1], d[1][0]);
        return rFmtParen(d[0][0]) + ' · ' + rFmtParen(d[1][1]) + ' − ' + rFmtParen(d[0][1]) + ' · ' + rFmtParen(d[1][0])
            + ' = ' + rFmt(p) + ' − ' + rFmtParen(q) + ' = ' + rFmt(rSub(p, q));
    }

    /** @param {Matrix} A @param {Matrix} B */
    function solveMul(A, B) {
        var res = matMul(A, B);
        var aS = fmtMatrix(A), bS = fmtMatrix(B), rS = fmtMatrix(res);
        var zadanie = aS + ' · ' + bS;
        var calcLines = mulLines(A, B, res);
        var m = makeMethod({
            id: 'macierz-mnozenie', nazwa: 'Iloczyn macierzy (wiersz × kolumna)',
            opis: 'Każdy wiersz pierwszej mnożymy przez każdą kolumnę drugiej', polecany: true,
            plan: ['Sprawdzenie wymiarów', 'Iloczyny wierszy i kolumn', 'Złożenie macierzy'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 1, co: 'Mnożę wiersze pierwszej macierzy przez kolumny drugiej',
                po: { zapis: calcLines.join('\n') },
                relacja: ':', reguła: 'macierz-mnozenie',
                dlaczego: 'Wymiary $' + A.rows + '\\times ' + A.cols + '$ i $' + B.rows + '\\times ' + B.cols + '$ dają macierz $' + res.rows + '\\times ' + res.cols + '$.',
            });
            b.krok({
                etap: 2, co: 'Zapisuję wynik mnożenia macierzy',
                po: { zapis: '⟦' + zadanie + ' = ' + rS + '⟧' },
                relacja: ':', reguła: 'macierz-mnozenie',
                dlaczego: 'Wpisujemy wyznaczone sumy iloczynów na odpowiadające im miejsca w macierzy wynikowej.',
            });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Macierze', zadanie, rS, [m.sposob], null);
    }

    /** @param {Matrix} A @param {number} n */
    function solvePow(A, n) {
        if (n === -1) return solveInverse(A);
        var res = matPow(A, n);
        var aS = fmtMatrix(A), rS = fmtMatrix(res);
        var zadanie = aS + '^(' + (n < 0 ? '−' + (-n) : String(n)) + ')';
        var m = makeMethod({
            id: 'macierz-potega', nazwa: 'Potęgowanie macierzy',
            opis: n === 0 ? 'Zerowa potęga to macierz jednostkowa' : n < 0 ? 'Odwrotna podniesiona do potęgi dodatniej' : 'Kolejne mnożenia macierzy',
            polecany: true,
            plan: ['Macierz bazowa', 'Obliczenie potęgi'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            if (n === 0) {
                b.krok({
                    etap: 1, co: 'Podnoszę macierz do potęgi zerowej',
                    po: { zapis: '⟦' + aS + '^0 = ' + rS + '⟧' },
                    relacja: ':', reguła: 'macierz-potega',
                    dlaczego: 'Każda macierz kwadratowa podniesiona do potęgi $0$ daje macierz jednostkową tego samego rozmiaru.',
                });
            } else if (n === 1) {
                b.krok({
                    etap: 1, co: 'Podnoszę macierz do potęgi pierwszej',
                    po: { zapis: '⟦' + aS + '^1 = ' + rS + '⟧' },
                    relacja: ':', reguła: 'macierz-potega',
                    dlaczego: 'Pierwsza potęga nie zmienia macierzy.',
                });
            } else if (n > 1) {
                var cur = matClone(A);
                for (var p = 2; p <= n; p++) {
                    var prev = cur, prevS = fmtMatrix(cur);
                    cur = matMul(cur, A);
                    b.krok({
                        etap: 1, co: 'Mnożę kolejną potęgę macierzy',
                        po: { zapis: '⟦' + prevS + ' · ' + aS + ' = ' + fmtMatrix(cur) + '⟧' },
                        relacja: ':', reguła: 'macierz-potega',
                        dlaczego: 'Wyznaczamy potęgę stopnia ' + p + ', mnożąc poprzedni wynik przez macierz wejściową.', zmiana: mulHow(prev, A, cur),
                    });
                }
            } else {
                var inv = /** @type {Matrix} */ (matInv(A));
                var invS = fmtMatrix(inv);
                b.krok({
                    etap: 1, co: 'Wyznaczam macierz odwrotną',
                    po: { zapis: '⟦' + aS + '^(−1) = ' + invS + '⟧' },
                    relacja: ':', reguła: 'macierz-odwrotna',
                    dlaczego: 'Ujemna potęga oznacza najpierw odwrócenie macierzy, a potem podniesienie jej do potęgi ' + (-n) + '.', zmiana: howOf(solveInverse(A)),
                });
                b.krok({
                    etap: 1, co: 'Podnoszę macierz odwrotną do potęgi',
                    po: { zapis: '⟦' + invS + '^' + (-n) + ' = ' + rS + '⟧' },
                    relacja: ':', reguła: 'macierz-potega',
                    dlaczego: 'Mnożymy ' + (-n) + ' takie same czynniki: wyznaczoną macierz odwrotną.', zmiana: howOf(solvePow(inv, -n)),
                });
            }
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Macierze', zadanie, rS, [m.sposob], null);
    }

    /** @param {Matrix} A */
    function solveTranspose(A) {
        var T = matTranspose(A);
        var aS = fmtMatrix(A), tS = fmtMatrix(T);
        var zadanie = aS + '^T';
        var m = makeMethod({
            id: 'macierz-transpozycja', nazwa: 'Transpozycja (zamiana wierszy z kolumnami)',
            opis: 'Wiersze stają się kolumnami', polecany: true,
            plan: ['Macierz wejściowa', 'Zamiana wierszy z kolumnami'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 1, co: 'Zamieniam wiersze na kolumny',
                po: { zapis: '⟦' + zadanie + ' = ' + tS + '⟧' },
                relacja: ':', reguła: 'macierz-transpozycja',
                dlaczego: 'Macierz $' + A.rows + '\\times ' + A.cols + '$ przechodzi w macierz $' + T.rows + '\\times ' + T.cols + '$, gdzie wiersze trafiają do kolumn.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: tS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: tS });
        });
        return finish('Macierze', zadanie, tS, [m.sposob], null);
    }

    /** @param {Matrix} A */
    function solveTrace(A) {
        var tr = matTrace(A);
        var aS = fmtMatrix(A), rS = rFmt(tr);
        var zadanie = 'tr(' + aS + ')';
        var diagTerms = [];
        for (var i = 0; i < A.rows; i++) diagTerms.push(rFmtParen(A.data[i][i]));
        var sumExpr = diagTerms.join(' + ');
        var m = makeMethod({
            id: 'macierz-slad', nazwa: 'Ślad macierzy (suma głównej przekątnej)',
            opis: 'Dodajemy elementy leżące na głównej przekątnej', polecany: true,
            plan: ['Główna przekątna', 'Sumowanie wyrazów'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 1, co: 'Sumuję elementy z głównej przekątnej',
                po: { zapis: '⟦tr(' + aS + ') = ' + sumExpr + ' = ' + rS + '⟧' },
                relacja: ':', reguła: 'macierz-slad',
                dlaczego: 'Wybieramy wyrazy o równych numerach wiersza i kolumny i dodajemy je do siebie.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Macierze', zadanie, rS, [m.sposob], rToNum(tr));
    }

    /** @param {Matrix} A */
    function solveDet(A) {
        var det = matDet(A);
        var aS = fmtMatrix(A), dS = rFmt(det);
        var zadanie = 'det(' + aS + ')';
        var n = A.rows;

        if (n === 1) {
            var m1 = makeMethod({
                id: 'macierz-det-1x1', nazwa: 'Wyznacznik 1×1',
                opis: 'Wyznacznik jednej liczby to ta sama liczba', polecany: true,
                plan: ['Odczyt elementu'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Odczytuję jedyny element macierzy',
                    po: { zapis: '⟦' + zadanie + ' = ' + dS + '⟧' },
                    relacja: ':', reguła: 'macierz-wyznacznik-2x2',
                    dlaczego: 'Dla macierzy $1\\times 1$ wyznacznik jest równy jej jedynemu elementowi.',
                });
                b.krok({ etap: 0, co: 'Wynik', po: { zapis: dS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: dS });
            });
            return finish('Wyznacznik macierzy', zadanie, dS, [m1.sposob], rToNum(det));
        }

        if (n === 2) {
            var m2 = makeMethod({
                id: 'macierz-det-2x2', nazwa: 'Wzór na krzyż (ad − bc)',
                opis: 'Iloczyn głównej przekątnej minus iloczyn drugiej przekątnej', polecany: true,
                plan: ['Wzór 2×2', 'Wynik'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Mnożę na krzyż i odejmuję przekątne',
                    po: { zapis: zadanie + ' = ' + det2Calc(A).replace(/ = ([^=]*)$/, ' = ⟦$1⟧') },
                    relacja: ':', reguła: 'macierz-wyznacznik-2x2',
                    dlaczego: 'Od iloczynu głównej przekątnej odejmujemy iloczyn drugiej przekątnej.',
                });
                b.krok({ etap: 1, co: 'Wynik', po: { zapis: dS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: dS });
            });
            return finish('Wyznacznik macierzy', zadanie, dS, [m2.sposob], rToNum(det));
        }

        if (n === 3) {
            var line = bestLaplaceLine(A);
            var preferLaplace = line.zeros >= 2;

            // Sposób A: Reguła Sarrusa
            var M3 = A.data;
            var pos1 = rMul(rMul(M3[0][0], M3[1][1]), M3[2][2]);
            var pos2 = rMul(rMul(M3[0][1], M3[1][2]), M3[2][0]);
            var pos3 = rMul(rMul(M3[0][2], M3[1][0]), M3[2][1]);
            var neg1 = rMul(rMul(M3[0][2], M3[1][1]), M3[2][0]);
            var neg2 = rMul(rMul(M3[0][0], M3[1][2]), M3[2][1]);
            var neg3 = rMul(rMul(M3[0][1], M3[1][0]), M3[2][2]);
            var sarrusPlus = rAdd(rAdd(pos1, pos2), pos3);
            var sarrusMinus = rAdd(rAdd(neg1, neg2), neg3);
            if (!rEq(rSub(sarrusPlus, sarrusMinus), det)) throw new (/** @type {any} */ (NotSupported))();

            var pTermStr = function (/** @type {Rat} */ x, /** @type {Rat} */ y, /** @type {Rat} */ z) {
                return rFmtParen(x) + ' · ' + rFmtParen(y) + ' · ' + rFmtParen(z);
            };
            // dwie krótkie sumy zamiast jednej długiej linii, która na telefonie nie mieściła się w karcie
            var sarrusUp = pTermStr(M3[0][0], M3[1][1], M3[2][2]) + ' + ' + pTermStr(M3[0][1], M3[1][2], M3[2][0]) + ' + ' + pTermStr(M3[0][2], M3[1][0], M3[2][1]);
            var sarrusDown = pTermStr(M3[0][2], M3[1][1], M3[2][0]) + ' + ' + pTermStr(M3[0][0], M3[1][2], M3[2][1]) + ' + ' + pTermStr(M3[0][1], M3[1][0], M3[2][2]);
            var sumOf = function (/** @type {Rat[]} */ t, /** @type {Rat} */ total) { return rFmt(t[0]) + ' + ' + rFmtParen(t[1]) + ' + ' + rFmtParen(t[2]) + ' = ' + rFmt(total); };

            var mSarrus = makeMethod({
                id: 'macierz-sarrus', nazwa: 'Reguła Sarrusa',
                opis: 'Trzy przekątne z plusem i trzy z minusem', polecany: !preferLaplace,
                plan: ['Rozpisanie przekątnych', 'Sumowanie i wynik'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Stosuję regułę Sarrusa',
                    po: { zapis: 'S₁ = ⟦' + sarrusUp + '⟧\nS₂ = ⟦' + sarrusDown + '⟧' },
                    relacja: ':', reguła: 'macierz-sarrus',
                    dlaczego: '$S_1$ to trzy iloczyny po przekątnych w dół, a $S_2$ trzy po przekątnych w górę.',
                });
                b.krok({
                    etap: 1, co: 'Sumuję iloczyny przekątnych',
                    po: { zapis: 'S₁ = ' + sumOf([pos1, pos2, pos3], sarrusPlus) + '\nS₂ = ' + sumOf([neg1, neg2, neg3], sarrusMinus)
                        + '\n' + zadanie + ' = S₁ − S₂ = ' + rFmt(sarrusPlus) + ' − ' + rFmtParen(sarrusMinus) + ' = ⟦' + dS + '⟧' },
                    relacja: ':', reguła: 'macierz-sarrus',
                    dlaczego: 'Liczymy sześć iloczynów, zbieramy je w dwie sumy i od pierwszej odejmujemy drugą.',
                });
                b.krok({ etap: 1, co: 'Wynik', po: { zapis: dS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: dS });
            });

            // Sposób B: Rozwinięcie Laplace’a (wybór wiersza/kolumny z największą liczbą zer)
            var axisLabel = (line.axis === 'row' ? 'wiersza ' : 'kolumny ') + (line.index + 1);
            /** @type {string[]} */ var lapTerms = [];
            /** @type {string[]} */ var lapVals = [];
            /** @type {string[]} */ var lapPut = [];
            /** @type {string[]} */ var minorLines = [];
            for (var k = 0; k < 3; k++) {
                var rr = line.axis === 'row' ? line.index : k;
                var cc = line.axis === 'row' ? k : line.index;
                var el = A.data[rr][cc];
                if (rIsZero(el)) continue;
                var minor = matMinor(A, rr, cc);
                var mDet = matDet(minor);
                var signedEl = (rr + cc) % 2 === 1 ? rNeg(el) : el;
                var termVal = rMul(signedEl, mDet);
                lapTerms.push((lapTerms.length ? (signedEl.n < 0n ? ' − ' : ' + ') : (signedEl.n < 0n ? '−' : ''))
                    + rFmtParen(rAbs(signedEl)) + ' · det(' + fmtMatrix(minor) + ')');
                minorLines.push('det(' + fmtMatrix(minor) + ') = ' + det2Calc(minor));
                lapPut.push((lapPut.length ? (signedEl.n < 0n ? ' − ' : ' + ') : (signedEl.n < 0n ? '−' : '')) + rFmtParen(rAbs(signedEl)) + ' · ' + rFmtParen(mDet));
                lapVals.push((lapVals.length ? (termVal.n < 0n ? ' − ' : ' + ') : (termVal.n < 0n ? '−' : ''))
                    + rFmt(rAbs(termVal)));
            }
            var lapExpr = lapTerms.length ? lapTerms.join('') : '0';
            var lapValExpr = lapVals.length ? lapVals.join('') : '0';

            var mLaplace = makeMethod({
                id: 'macierz-laplace', nazwa: 'Rozwinięcie Laplace’a',
                opis: line.zeros ? 'Wybieramy ' + (line.axis === 'row' ? 'wiersz' : 'kolumnę') + ' z największą liczbą zer (' + line.zeros + ')' : 'Wybieramy 1. wiersz (żadna linia nie ma zer)',
                polecany: preferLaplace,
                plan: ['Wybór linii z zerami', 'Wyznaczniki 2×2 i suma'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Rozwijam wyznacznik względem ' + axisLabel,
                    po: { zapis: zadanie + ' = ⟦' + lapExpr + '⟧' },
                    relacja: ':', reguła: 'macierz-laplace',
                    dlaczego: line.zeros ? 'Ta linia ma najwięcej zer, więc omijamy zbędne minory i liczymy mniej wyznaczników $2\\times 2$.' : 'Żadna linia nie ma zer, więc bierzemy pierwszy wiersz. Każda inna linia dałaby ten sam wynik.',
                });
                if (minorLines.length) b.krok({
                    etap: 1, co: 'Liczę wyznaczniki podmacierzy 2×2',
                    po: { zapis: minorLines.join('\n') },
                    relacja: ':', reguła: 'macierz-wyznacznik-2x2',
                    dlaczego: 'Każdy mały wyznacznik liczymy na krzyż: główna przekątna minus druga.',
                });
                b.krok({
                    etap: 1, co: 'Wstawiam podwyznaczniki i sumuję',
                    po: { zapis: zadanie + ' = ' + (lapPut.length ? lapPut.join('') : '0') + (lapVals.length > 1 ? ' = ' + lapValExpr : '') + (lapPut.length ? ' = ⟦' + dS + '⟧' : '') },
                    relacja: ':', reguła: 'macierz-laplace',
                    dlaczego: 'Policzone wartości mnożę przez wyrazy linii z ich znakami i dodaję.',
                });
                b.krok({ etap: 1, co: 'Wynik', po: { zapis: dS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: dS });
            });

            var methods3 = preferLaplace ? [mLaplace.sposob, mSarrus.sposob] : [mSarrus.sposob, mLaplace.sposob];
            return finish('Wyznacznik macierzy', zadanie, dS, methods3, rToNum(det));
        }

        // n >= 4: Eliminacja Gaussa do macierzy górnotrójkątnej (zweryfikowana Bareissem!)
        var gTrace = matDetGaussTrace(A);
        if (!rEq(gTrace.det, det)) throw new (/** @type {any} */ (NotSupported))();
        var diagProdStr = [];
        for (var di = 0; di < n; di++) diagProdStr.push(rFmtParen(gTrace.upper.data[di][di]));
        var signPrefix = gTrace.swaps % 2 === 1 ? '−(' + diagProdStr.join(' · ') + ')' : diagProdStr.join(' · ');

        var mGauss = makeMethod({
            id: 'macierz-det-gauss', nazwa: 'Eliminacja Gaussa (postać trójkątna)',
            opis: 'Zerujemy elementy pod przekątną i mnożymy przekątną', polecany: true,
            plan: ['Sprowadzenie do trójkątnej', 'Iloczyn na przekątnej'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            for (var oi = 0; oi < gTrace.ops.length; oi++) {
                b.krok({
                    etap: 0, co: 'Wykonuję operacje elementarne na wierszach',
                    po: { zapis: gTrace.ops[oi].desc + '\n' + '⟦' + fmtMatrix(gTrace.ops[oi].state) + '⟧' },
                    relacja: ':', reguła: 'macierz-operacje-wierszowe',
                    dlaczego: 'Dodanie wielokrotności wiersza nie zmienia wyznacznika, a zamiana dwóch wierszy zmienia jego znak.',
                });
            }
            b.krok({
                etap: 1, co: 'Mnożę elementy na głównej przekątnej',
                po: { zapis: '⟦' + zadanie + ' = ' + signPrefix + ' = ' + dS + '⟧' },
                relacja: ':', reguła: 'macierz-operacje-wierszowe',
                dlaczego: 'Wyznacznik macierzy trójkątnej to iloczyn przekątnej z uwzględnieniem liczby zamian wierszy.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: dS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: dS });
        });
        return finish('Wyznacznik macierzy', zadanie, dS, [mGauss.sposob], rToNum(det));
    }

    /** @param {Matrix} A */
    function solveInverse(A) {
        if (A.rows !== A.cols) failMatrix('Macierz odwrotna istnieje tylko dla macierzy kwadratowej (podano ' + dimStr(A) + ')');
        var det = matDet(A);
        var aS = fmtMatrix(A), dS = rFmt(det);
        var zadanie = aS + '^(−1)';

        if (rIsZero(det)) {
            var singMsg = 'Macierz osobliwa (det = 0) — odwrotna nie istnieje';
            var mSing = makeMethod({
                id: 'macierz-odwrotna-osobliwa', nazwa: 'Sprawdzenie wyznacznika',
                opis: 'Zerowy wyznacznik wyklucza istnienie macierzy odwrotnej', polecany: true,
                plan: ['Wyznacznik', 'Wniosek'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Macierz', po: { zapis: aS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Sprawdzam wyznacznik macierzy',
                    po: { zapis: '⟦det(' + aS + ') = 0⟧' },
                    relacja: ':', reguła: 'macierz-odwrotna',
                    dlaczego: 'Macierz kwadratowa jest odwracalna wtedy i tylko wtedy, gdy jej wyznacznik jest różny od zera.',
                    zmiana: howOf(solveDet(A)),
                });
                b.krok({ etap: 1, co: 'Wynik', po: { zapis: singMsg }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: singMsg });
            });
            return finish('Macierz odwrotna', zadanie, singMsg, [mSing.sposob], null);
        }

        var gj = /** @type {{ inv: Matrix, ops: Array<{ desc: string, left: Matrix, right: Matrix }> }} */ (matInvGaussJordanTrace(A));
        var invS = fmtMatrix(gj.inv);
        var eyeS = fmtMatrix(matEye(A.rows));
        var checkLine = aS + ' · ' + invS + ' = ' + eyeS + ' ✓';

        var mGJ = makeMethod({
            id: 'macierz-gauss-jordan', nazwa: 'Metoda Gaussa-Jordana [A | I]',
            opis: 'Sprowadzamy lewą stronę do macierzy jednostkowej I', polecany: A.rows !== 2,
            plan: ['Wyznacznik i macierz [A | I]', 'Eliminacja Gaussa-Jordana', 'Sprawdzenie A · A⁻¹ = I'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Macierz', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.krok({
                etap: 0, co: 'Sprawdzam warunek odwracalności',
                po: { zapis: '⟦det(' + aS + ') = ' + dS + ' ≠ 0⟧' },
                relacja: ':', reguła: 'macierz-odwrotna',
                dlaczego: 'Wyznacznik jest niezerowy, więc macierz odwrotna istnieje i jest wyznaczona jednoznacznie.',
                zmiana: howOf(solveDet(A)),
            });
            b.krok({
                etap: 0, co: 'Buduję macierz blokową [A | I]',
                po: { zapis: fmtAugmented(A, matEye(A.rows)) },
                relacja: ':', reguła: 'macierz-operacje-wierszowe',
                dlaczego: 'Dopisywanie macierzy jednostkowej obok $A$ pozwala śledzić wszystkie przekształcenia w jednym miejscu.',
            });
            for (var oi = 0; oi < gj.ops.length; oi++) {
                b.krok({
                    etap: 1, co: 'Wykonuję operacje elementarne na wierszach',
                    po: { zapis: gj.ops[oi].desc + '\n' + '⟦' + fmtAugmented(gj.ops[oi].left, gj.ops[oi].right) + '⟧' },
                    relacja: ':', reguła: 'macierz-operacje-wierszowe',
                    dlaczego: 'Te same operacje po obu stronach kreski zamieniają lewy blok na $I$, a prawy na $A^{-1}$.',
                });
            }
            b.krok({
                etap: 2, co: 'Sprawdzenie',
                po: { zapis: '⟦' + checkLine + '⟧' },
                relacja: ':', reguła: 'sprawdzenie',
                dlaczego: 'Mnożymy wyjściową macierz przez wynik — musi wyjść macierz jednostkowa.',
            });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: invS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: invS });
        });

        /** @type {Sposob[]} */ var methods = [mGJ.sposob];
        if (A.rows === 2 || A.rows === 3) {
            var adjInfo = /** @type {{ det: Rat, cof: Matrix, adj: Matrix, inv: Matrix }} */ (matInvAdjugate(A));
            if (!matEq(adjInfo.inv, gj.inv)) throw new (/** @type {any} */ (NotSupported))();
            var invDet = rDiv(ONE, det);
            var mAdj = makeMethod({
                id: A.rows === 2 ? 'macierz-odwrotna-2x2' : 'macierz-odwrotna-dopelnienia',
                nazwa: A.rows === 2 ? 'Wzór dla macierzy 2×2' : 'Macierz dopełnień algebraicznych',
                opis: A.rows === 2 ? 'Zamiana przekątnej, zmiana znaków i dzielenie przez det(A)' : 'A⁻¹ = (1/det A) · (A^D)^T, gdzie A^D to macierz dopełnień',
                polecany: A.rows === 2,
                plan: ['Wyznacznik det(A)', 'Macierz dołączona (A^D)^T i skalowanie', 'Sprawdzenie A · A⁻¹ = I'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Macierz', po: { zapis: zadanie }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({
                    etap: 0, co: 'Liczę wyznacznik macierzy',
                    po: { zapis: '⟦det(' + aS + ') = ' + dS + ' ≠ 0⟧' },
                    relacja: ':', reguła: A.rows === 2 ? 'macierz-wyznacznik-2x2' : 'macierz-sarrus',
                    dlaczego: 'Wyznacznik jest niezerowy, więc możemy podzielić przez niego macierz dołączoną.',
                    zmiana: howOf(solveDet(A)),
                });
                if (A.rows === 3) {
                    b.krok({
                        etap: 1, co: 'Liczę dziewięć dopełnień algebraicznych',
                        po: { zapis: 'A^D = ⟦' + fmtMatrix(adjInfo.cof) + '⟧' },
                        relacja: ':', reguła: 'macierz-laplace',
                        dlaczego: 'Dopełnienie $D_{ij}=(-1)^{i+j}\\cdot M_{ij}$ to wyznacznik po skreśleniu wiersza $i$ i kolumny $j$, ze znakiem.',
                        zmiana: { jak: [0, 1, 2].map(function (i) { return {
                            co: 'Dopełnienia z wiersza ' + (i + 1),
                            po: { zapis: [0, 1, 2].map(function (j) {
                                var mn = matMinor(A, i, j), odd = (i + j) % 2 === 1, v = adjInfo.cof.data[i][j];
                                return 'D' + subNum(i + 1) + subNum(j + 1) + ' = ' + (odd ? '−' : '') + 'det(' + fmtMatrix(mn) + ') = '
                                    + (odd ? '−(' + det2Calc(mn).split(' = ')[0] + ')' : det2Calc(mn).split(' = ')[0]) + ' = ' + rFmt(v);
                            }).join('\n') },
                            relacja: ':', reguła: 'macierz-wyznacznik-2x2',
                            dlaczego: 'Minus stoi tam, gdzie suma numerów wiersza i kolumny jest nieparzysta.',
                        }; }) },
                    });
                    b.krok({
                        etap: 1, co: 'Transponuję macierz dopełnień',
                        po: { zapis: '(A^D)^T = ' + fmtMatrix(adjInfo.cof) + '^T = ⟦' + fmtMatrix(adjInfo.adj) + '⟧' },
                        relacja: ':', reguła: 'macierz-transpozycja',
                        dlaczego: 'Zamieniamy wiersze z kolumnami i dostajemy macierz dołączoną.',
                    });
                }
                b.krok({
                    etap: 1, co: 'Mnożę macierz dołączoną przez 1/det(A)',
                    po: { zapis: '⟦' + rFmtParen(invDet) + ' · ' + fmtMatrix(adjInfo.adj) + ' = ' + invS + '⟧' },
                    relacja: ':', reguła: 'macierz-odwrotna',
                    dlaczego: 'Dzielimy każdy element macierzy dołączonej przez wyznacznik $' + dS.replace('−', '-') + '$.',
                });
                b.krok({
                    etap: 2, co: 'Sprawdzenie',
                    po: { zapis: '⟦' + checkLine + '⟧' },
                    relacja: ':', reguła: 'sprawdzenie',
                    dlaczego: 'Iloczyn macierzy i jej odwrotności musi dać macierz jednostkową.',
                });
                b.krok({ etap: 2, co: 'Wynik', po: { zapis: invS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: invS });
            });
            methods = A.rows === 2 ? [mAdj.sposob, mGJ.sposob] : [mGJ.sposob, mAdj.sposob];
        }

        return finish('Macierz odwrotna', zadanie, invS, methods, null);
    }

    /** @param {Matrix} A */
    function solveRank(A) {
        var tr = matRankVerified(A);
        var aS = fmtMatrix(A), rS = String(tr.rank);
        var zadanie = 'rząd(' + aS + ')';
        var m = makeMethod({
            id: 'macierz-rzad', nazwa: 'Postać schodkowa (eliminacja Gaussa)',
            opis: 'Sprowadzamy do schodków i liczymy niezerowe wiersze', polecany: true,
            plan: ['Sprowadzenie do schodków', 'Zliczenie niezerowych wierszy'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Macierz', po: { zapis: aS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            for (var oi = 0; oi < tr.ops.length; oi++) {
                b.krok({
                    etap: 0, co: 'Wykonuję operacje elementarne na wierszach',
                    po: { zapis: tr.ops[oi].desc + '\n' + '⟦' + fmtMatrix(tr.ops[oi].state) + '⟧' },
                    relacja: ':', reguła: 'macierz-operacje-wierszowe',
                    dlaczego: 'Operacje elementarne na wierszach nie zmieniają rzędu macierzy.',
                });
            }
            b.krok({
                etap: 1, co: 'Zliczam niezerowe wiersze w postaci schodkowej',
                po: { zapis: '⟦rząd(' + aS + ') = ' + rS + '⟧' },
                relacja: ':', reguła: 'macierz-rzad',
                dlaczego: 'W postaci schodkowej liczba niezerowych wierszy jest równa rzędowi macierzy.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: rS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: rS });
        });
        return finish('Rząd macierzy', zadanie, rS, [m.sposob], tr.rank);
    }

    /** Formatuje wyrażenie parametryczne `c + a·t₁ + ...`.
     * @param {{ c: Rat, terms: Array<{ paramIdx: number, coef: Rat }> }} pe @param {string[]} pNames @returns {string} */
    function fmtParamExpr(pe, pNames) {
        /** @type {string[]} */ var parts = [];
        if (!rIsZero(pe.c)) parts.push(rFmt(pe.c));
        for (var i = 0; i < pe.terms.length; i++) {
            var coef = pe.terms[i].coef;
            var nm = pNames[pe.terms[i].paramIdx];
            if (rIsZero(coef)) continue;
            var neg = coef.n < 0n;
            var ac = rAbs(coef);
            var cS = rEq(ac, ONE) ? nm : (ac.d === 1n ? rFmt(ac) + nm : rFmt(ac) + ' · ' + nm);
            if (!parts.length) parts.push((neg ? '−' : '') + cS);
            else parts.push((neg ? ' − ' : ' + ') + cS);
        }
        return parts.length ? parts.join('') : '0';
    }

    /** Buduje sposób eliminacji Gaussa dla układu (A, b, vars).
     * @param {Matrix} A @param {Rat[]} b @param {string[]} vars @param {boolean} polecany */
    function buildGaussMethod(A, b, vars, polecany) {
        var res = solveGaussCore(A, b);
        var augS = fmtAugmented(A, b);
        var outStr = '';
        var pNames = res.freeCols.length === 1 ? ['t'] : res.freeCols.map(function (_f, i) { return 't' + subNum(i + 1); });

        if (res.status === 'inconsistent') {
            outStr = 'Układ sprzeczny (brak rozwiązań)';
        } else if (res.status === 'unique' && res.solution) {
            outStr = vars.map(function (v, i) { return v + ' = ' + rFmt(/** @type {Rat[]} */ (res.solution)[i]); }).join(', ');
        } else if (res.paramExprs) {
            var assigns = vars.map(function (v, i) { return v + ' = ' + fmtParamExpr(/** @type {any[]} */ (res.paramExprs)[i], pNames); });
            outStr = 'Układ nieoznaczony: ' + assigns.join(', ') + ' (' + pNames.join(', ') + ' ∈ ℝ)';
        }

        var method = makeMethod({
            id: 'macierz-gauss', nazwa: 'Eliminacja Gaussa (macierz rozszerzona)',
            opis: 'Sprowadzamy [A | b] do postaci zredukowanej', polecany: polecany,
            plan: ['Macierz rozszerzona [A | b]', 'Operacje elementarne', 'Klasyfikacja i odpowiedź'],
        }, function (builder) {
            builder.krok({ etap: 0, co: 'Układ równań', po: { zapis: augS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            for (var oi = 0; oi < res.ops.length; oi++) {
                builder.krok({
                    etap: 1, co: 'Wykonuję operacje elementarne na wierszach',
                    po: { zapis: res.ops[oi].desc + '\n' + '⟦' + fmtAugmented(res.ops[oi].A, res.ops[oi].b) + '⟧' },
                    relacja: ':', reguła: 'macierz-operacje-wierszowe',
                    dlaczego: 'Operacje wierszowe tworzą układ równoważny z coraz prostszymi równaniami.',
                });
            }
            if (res.status === 'inconsistent') {
                builder.krok({
                    etap: 2, co: 'Porównuję rzędy macierzy A i [A | b]',
                    po: { zapis: '⟦rząd(A) = ' + res.rankA + ' < rząd(A|b) = ' + res.rankAb + '⟧' },
                    relacja: ':', reguła: 'macierz-rzad',
                    dlaczego: 'Wiersz samych zer po lewej i niezerowej liczby po prawej oznacza sprzeczność ($0=c$).',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            } else if (res.status === 'unique' && res.solution) {
                var sol = res.solution;
                var solLines = vars.map(function (v, i) { return v + ' = ' + rFmt(sol[i]); });
                builder.krok({
                    etap: 2, co: 'Odczytuję rozwiązanie z postaci zredukowanej',
                    po: { zapis: '⟦' + solLines.join(',  ') + '⟧' },
                    relacja: ':', reguła: 'macierz-rzad',
                    dlaczego: 'Rząd jest równy liczbie niewiadomych ($' + res.rankA + '=' + vars.length + '$), więc układ jest oznaczony.',
                });
                // Sprawdzenie A · x = b
                var xCol = makeMatrix(sol.map(function (x) { return [x]; }));
                var bCol = makeMatrix(b.map(function (x) { return [x]; }));
                builder.krok({
                    etap: 2, co: 'Sprawdzenie',
                    po: { zapis: '⟦' + fmtMatrix(A) + ' · ' + fmtMatrix(xCol) + ' = ' + fmtMatrix(bCol) + ' ✓⟧' },
                    relacja: ':', reguła: 'sprawdzenie',
                    dlaczego: 'Podstawienie wyznaczonego wektora do każdego równania daje dokładną prawą stronę.',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: solLines.join('\n') }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            } else if (res.paramExprs) {
                var pLines = vars.map(function (v, i) { return v + ' = ' + fmtParamExpr(/** @type {any[]} */ (res.paramExprs)[i], pNames); });
                builder.krok({
                    etap: 2, co: 'Porównuję rzędy macierzy A i [A | b]',
                    po: { zapis: '⟦rząd(A) = rząd(A|b) = ' + res.rankA + ' < ' + vars.length + '⟧' },
                    relacja: ':', reguła: 'macierz-rzad',
                    dlaczego: 'Rzędy są równe, lecz mniejsze od liczby niewiadomych, więc wprowadzamy parametr wolny.',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: pLines.join('\n') + '\n' + pNames.join(', ') + ' ∈ ℝ' }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            }
            builder.wynik({ zapis: outStr });
        });

        return { sposob: method.sposob, outStr: outStr, core: res };
    }

    /** Buduje sposób wzorów Cramera dla kwadratowego układu n×n (2×2 lub 3×3).
     * @param {Matrix} A @param {Rat[]} b @param {string[]} vars @param {boolean} polecany */
    function buildCramerMethod(A, b, vars, polecany) {
        if (A.rows !== A.cols || A.rows !== b.length) {
            failMatrix('Wzory Cramera wymagają układu kwadratowego (tyle samo równań co niewiadomych)');
        }
        var n = A.rows;
        if (n < 2 || n > 4) failMatrix('Wzory Cramera obsługują układy 2×2, 3×3 i 4×4');
        var W = matDet(A);
        /** @type {Array<{ name: string, mat: Matrix, det: Rat }>} */ var wList = [];
        for (var c = 0; c < n; c++) {
            var Mc = matClone(A);
            for (var r = 0; r < n; r++) Mc.data[r][c] = b[r];
            wList.push({ name: 'W' + subNum(c + 1), mat: Mc, det: matDet(Mc) });
        }
        // Ładniejsze etykiety Wx, Wy, Wz gdy zmienne są literami bez indeksu
        var shortNames = vars.every(function (v) { return /^[a-z]$/.test(v); });
        if (shortNames) {
            for (var si = 0; si < n; si++) wList[si].name = 'W_' + vars[si];
        }

        // Dla W = 0 sprawdzamy rzędy przez Gaussa, żeby uniknąć pułapki 3×3 (W=Wx=Wy=Wz=0, a układ sprzeczny!)
        var gaussRef = solveGaussCore(A, b);
        var outStr = '';
        /** @type {Rat[] | null} */ var solVec = null;
        if (!rIsZero(W)) {
            solVec = wList.map(function (w) { return checkRat(rDiv(w.det, W)); });
            // Niezależna weryfikacja: A · x === b oraz zgodność z Gaussem
            for (var ci = 0; ci < n; ci++) {
                var sum = ZERO;
                for (var cj = 0; cj < n; cj++) sum = checkRat(rAdd(sum, rMul(A.data[ci][cj], solVec[cj])));
                if (!rEq(sum, b[ci])) throw new (/** @type {any} */ (NotSupported))();
            }
            outStr = vars.map(function (v, i) { return v + ' = ' + rFmt(/** @type {Rat[]} */ (solVec)[i]); }).join(', ');
        } else if (gaussRef.status === 'inconsistent') {
            outStr = 'Układ sprzeczny (brak rozwiązań)';
        } else {
            var pNames = gaussRef.freeCols.length === 1 ? ['t'] : gaussRef.freeCols.map(function (_f, i) { return 't' + subNum(i + 1); });
            var assigns = vars.map(function (v, i) { return v + ' = ' + fmtParamExpr(/** @type {any[]} */ (gaussRef.paramExprs)[i], pNames); });
            outStr = 'Układ nieoznaczony: ' + assigns.join(', ') + ' (' + pNames.join(', ') + ' ∈ ℝ)';
        }

        var method = makeMethod({
            id: 'macierz-cramer', nazwa: 'Wzory Cramera (wyznaczniki)',
            opis: 'Liczymy wyznacznik główny W oraz wyznaczniki dla każdej niewiadomej', polecany: polecany,
            plan: ['Wyznacznik główny W', 'Wyznaczniki poszczególnych niewiadomych', 'Rozwiązanie i sprawdzenie'],
        }, function (builder) {
            builder.krok({ etap: 0, co: 'Układ równań', po: { zapis: fmtAugmented(A, b) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            builder.krok({
                etap: 0, co: 'Liczę wyznacznik główny macierzy współczynników',
                po: { zapis: '⟦W = det(' + fmtMatrix(A) + ') = ' + rFmt(W) + '⟧' },
                relacja: ':', reguła: 'cramer',
                dlaczego: 'Bierzemy tablicę liczb przy niewiadomych — to nasz mianownik w dalszym dzieleniu.',
            });
            var detLines = wList.map(function (w) { return w.name + ' = det(' + fmtMatrix(w.mat) + ') = ' + rFmt(w.det); });
            builder.krok({
                etap: 1, co: 'Liczę wyznaczniki z kolumną wyrazów wolnych',
                po: { zapis: '⟦' + detLines.join('\n') + '⟧' },
                relacja: ':', reguła: 'cramer',
                dlaczego: 'W kolejnych kolumnach macierzy podstawiamy wektor wyrazów wolnych i liczymy wyznaczniki.',
            });
            if (!rIsZero(W) && solVec) {
                var divLines = vars.map(function (v, i) {
                    return v + ' = ' + rFmt(wList[i].det) + ' / ' + rFmtParen(W) + ' = ' + rFmt(/** @type {Rat[]} */ (solVec)[i]);
                });
                builder.krok({
                    etap: 2, co: 'Dzielę wyznaczniki przez W',
                    po: { zapis: '⟦' + divLines.join(',  ') + '⟧' },
                    relacja: ':', reguła: 'cramer',
                    dlaczego: 'Każdą niewiadomą dostajemy jako iloraz jej wyznacznika przez wyznacznik główny.',
                });
                var xCol = makeMatrix(solVec.map(function (x) { return [x]; }));
                var bCol = makeMatrix(b.map(function (x) { return [x]; }));
                builder.krok({
                    etap: 2, co: 'Sprawdzenie',
                    po: { zapis: '⟦' + fmtMatrix(A) + ' · ' + fmtMatrix(xCol) + ' = ' + fmtMatrix(bCol) + ' ✓⟧' },
                    relacja: ':', reguła: 'sprawdzenie',
                    dlaczego: 'Podstawienie wyników do macierzy współczynników daje dokładny wektor wyrazów wolnych.',
                });
                var ansLines = vars.map(function (v, i) { return v + ' = ' + rFmt(/** @type {Rat[]} */ (solVec)[i]); });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: ansLines.join('\n') }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            } else if (gaussRef.status === 'inconsistent') {
                var anyNonZero = wList.some(function (w) { return !rIsZero(w.det); });
                builder.krok({
                    etap: 2, co: 'Oceniam układ dla W = 0',
                    po: { zapis: anyNonZero ? '⟦W = 0, ale nie wszystkie wyznaczniki są zerowe⟧' : '⟦W = 0 oraz rząd(A) = ' + gaussRef.rankA + ' < rząd(A|b) = ' + gaussRef.rankAb + '⟧' },
                    relacja: ':', reguła: 'macierz-rzad',
                    dlaczego: anyNonZero
                        ? 'Zerowy wyznacznik główny przy niezerowym wyznaczniku zmiennej oznacza układ sprzeczny.'
                        : 'Wszystkie wyznaczniki są zerowe, ale porównanie rzędów pokazuje sprzeczność układu.',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            } else {
                builder.krok({
                    etap: 2, co: 'Oceniam układ dla W = 0',
                    po: { zapis: '⟦W = 0 oraz rząd(A) = rząd(A|b) = ' + gaussRef.rankA + ' < ' + n + '⟧' },
                    relacja: ':', reguła: 'macierz-rzad',
                    dlaczego: 'Rzędy są równe i mniejsze od liczby niewiadomych, więc układ ma nieskończenie wiele rozwiązań.',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            }
            builder.wynik({ zapis: outStr });
        });

        return { sposob: method.sposob, outStr: outStr };
    }

    /** Rozwiązuje układ równań (Gauss lub Cramer) i oferuje oba sposoby dla układów kwadratowych 2×2 i 3×3.
     * @param {Matrix} A @param {Rat[]} b @param {string[]} vars @param {'gauss'|'cramer'} prefer @param {string} zadanie */
    function solveSystem(A, b, vars, prefer, zadanie) {
        var canCramer = A.rows === A.cols && A.rows >= 2 && A.rows <= 4;
        if (prefer === 'cramer' && !canCramer) {
            failMatrix('Wzory Cramera wymagają kwadratowego układu 2×2, 3×3 lub 4×4 (podano ' + dimStr(A) + ')');
        }
        var gRes = buildGaussMethod(A, b, vars, prefer === 'gauss');
        if (!canCramer) {
            return finish('Układ równań (Gauss)', zadanie, gRes.outStr, [gRes.sposob], null);
        }
        var cRes = buildCramerMethod(A, b, vars, prefer === 'cramer');
        var sposoby = prefer === 'cramer' ? [cRes.sposob, gRes.sposob] : [gRes.sposob, cRes.sposob];
        return finish(prefer === 'cramer' ? 'Układ równań (Cramer)' : 'Układ równań (Gauss)', zadanie, prefer === 'cramer' ? cRes.outStr : gRes.outStr, sposoby, null);
    }

    // ── Parser i ewaluator wyrażeń macierzowych ──────────────
    /** @typedef {{ k: 'mat', v: Matrix } | { k: 'num', v: Rat } | { k: 'neg', a: MNode } | { k: 'add'|'sub'|'mul'|'div', a: MNode, b: MNode } | { k: 'pow', a: MNode, exp: number } | { k: 'trans', a: MNode } | { k: 'fn', name: string, a: MNode }} MNode */

    /** Tokenizuje wyrażenie macierzowe (obsługuje `[[...]]`, liczby, operatory, `^T`, `^(-1)`, `det`, `tr`, `inv`, `rank`).
     * @param {string} src @returns {any[]} */
    function tokenizeMatrixExpr(src) {
        var s = String(src || '').trim().replace(/\s*=\s*$/, '');
        /** @type {any[]} */ var toks = [];
        var i = 0;
        while (i < s.length) {
            var c = s[i];
            if (/\s/.test(c)) { i++; continue; }
            if (c === '[' && s[i + 1] === '[') {
                var cl = findMatching(s, i);
                if (cl < 0) throw new SyntaxError('niedomknięty nawias macierzy');
                toks.push({ t: 'mat', v: parseMatrix(s.slice(i, cl + 1)) });
                i = cl + 1;
                continue;
            }
            var fnM = /^(det|wyznacznik|tr|trace|slad|ślad|transpozycja|transpose|odwrotna|inv|rzad|rząd|rank)(?=\s*[\(\[])/i.exec(s.slice(i));
            if (fnM) {
                toks.push({ t: 'fn', v: foldPl(fnM[1]) });
                i += fnM[0].length;
                continue;
            }
            var numM = /^\d+(?:[.,]\d+)?/.exec(s.slice(i));
            if (numM) {
                toks.push({ t: 'num', v: parseRatCell(numM[0]) });
                i += numM[0].length;
                continue;
            }
            if (c === '^') {
                i++;
                while (i < s.length && /\s/.test(s[i])) i++;
                if (s[i] === 'T' || s[i] === 't') { toks.push({ t: 'trans' }); i++; continue; }
                if (s[i] === '(') {
                    var ep = findMatching(s, i);
                    if (ep < 0) throw new SyntaxError('niedomknięty wykładnik');
                    var innerE = s.slice(i + 1, ep).trim();
                    if (/^[tT]$/.test(innerE)) { toks.push({ t: 'trans' }); i = ep + 1; continue; }
                    var rExp = parseRatCell(innerE);
                    if (!rIsInt(rExp)) failMatrix('Wykładnik potęgi macierzy musi być całkowity');
                    toks.push({ t: 'pow', v: Number(rExp.n) });
                    i = ep + 1;
                    continue;
                }
                var mExp = /^[−-]?\d+/.exec(s.slice(i));
                if (mExp) {
                    toks.push({ t: 'pow', v: Number(mExp[0].replace('−', '-')) });
                    i += mExp[0].length;
                    continue;
                }
                throw new SyntaxError('niepoprawny wykładnik');
            }
            if (c === '²' || c === '³') { toks.push({ t: 'pow', v: c === '²' ? 2 : 3 }); i++; continue; }
            if (c === 'ᵀ') { toks.push({ t: 'trans' }); i++; continue; }
            if (c === '+' || c === '-' || c === '−') { toks.push({ t: 'op', v: c === '+' ? '+' : '-' }); i++; continue; }
            if (c === '*' || c === '·' || c === '×') { toks.push({ t: 'op', v: '*' }); i++; continue; }
            if (c === '/' || c === '÷') { toks.push({ t: 'op', v: '/' }); i++; continue; }
            if (c === '(' || c === ')') { toks.push({ t: 'op', v: c }); i++; continue; }
            throw new SyntaxError('nieznany znak w wyrażeniu macierzowym: ' + c);
        }
        return toks;
    }

    /** @param {any[]} toks @returns {MNode} */
    function parseMatrixExprTokens(toks) {
        var i = 0;
        /** @param {string} v */
        function isOp(v) { return !!toks[i] && toks[i].t === 'op' && toks[i].v === v; }
        /** @returns {MNode} */
        function parseSum() {
            var left = parseProd();
            while (isOp('+') || isOp('-')) {
                var op = toks[i++].v;
                left = { k: op === '+' ? 'add' : 'sub', a: left, b: parseProd() };
            }
            return left;
        }
        /** @returns {MNode} */
        function parseProd() {
            var left = parseUnary();
            for (;;) {
                if (isOp('*') || isOp('/')) {
                    var op = toks[i++].v;
                    left = { k: op === '*' ? 'mul' : 'div', a: left, b: parseUnary() };
                } else if (toks[i] && (toks[i].t === 'mat' || toks[i].t === 'fn' || isOp('('))) {
                    left = { k: 'mul', a: left, b: parseUnary() };
                } else {
                    return left;
                }
            }
        }
        /** @returns {MNode} */
        function parseUnary() {
            if (isOp('-')) { i++; return { k: 'neg', a: parseUnary() }; }
            if (isOp('+')) { i++; return parseUnary(); }
            return parsePostfix();
        }
        /** @returns {MNode} */
        function parsePostfix() {
            var node = parseAtom();
            while (toks[i] && (toks[i].t === 'pow' || toks[i].t === 'trans')) {
                if (toks[i].t === 'trans') { i++; node = { k: 'trans', a: node }; }
                else { var e = toks[i++].v; node = { k: 'pow', a: node, exp: e }; }
            }
            return node;
        }
        /** @returns {MNode} */
        function parseAtom() {
            var t = toks[i];
            if (!t) throw new SyntaxError('urwane wyrażenie');
            if (t.t === 'mat') { i++; return { k: 'mat', v: t.v }; }
            if (t.t === 'num') { i++; return { k: 'num', v: t.v }; }
            if (t.t === 'fn') {
                i++;
                var arg;
                if (isOp('(')) {
                    i++;
                    arg = parseSum();
                    if (!isOp(')')) throw new SyntaxError('brak domknięcia )');
                    i++;
                } else {
                    arg = parsePostfix();
                }
                return { k: 'fn', name: t.v, a: arg };
            }
            if (isOp('(')) {
                i++;
                var inner = parseSum();
                if (!isOp(')')) throw new SyntaxError('brak domknięcia )');
                i++;
                return inner;
            }
            throw new SyntaxError('nieoczekiwany token');
        }
        var root = parseSum();
        if (i < toks.length) throw new SyntaxError('nadmiarowe znaki');
        return root;
    }

    /** @typedef {{ kind: 'mat', v: Matrix } | { kind: 'num', v: Rat }} MVal */

    /** działanie na liczbach w wyrażeniu z macierzami: „−2 + 5 = 3”; samych liczb wpisanych przez ucznia (1/2) nie komentujemy
     * @param {any} node @param {Rat} x @param {Rat} y @param {string} sym @param {Rat} out @param {any[]} log @returns {MVal} */
    function numStep(node, x, y, sym, out, log) {
        var v = checkRat(out);
        if (node.a.k !== 'num' || node.b.k !== 'num') {
            log.push({ co: 'Działam na otrzymanych liczbach', math: (sym === ' + ' || sym === ' − ' ? rFmt(x) : rFmtParen(x)) + sym + rFmtParen(y) + ' = ⟦' + rFmt(v) + '⟧', rule: 'kolejnosc-dzialan', why: 'Macierzy już tu nie ma, zostało zwykłe działanie na liczbach.' });
        }
        return { kind: 'num', v: v };
    }

    /** @param {MNode} node @param {Array<{ co: string, math: string, rule: string, why: string, how?: any }>} log @returns {MVal} */
    function evalMNode(node, log) {
        if (node.k === 'mat') return { kind: 'mat', v: node.v };
        if (node.k === 'num') return { kind: 'num', v: node.v };
        if (node.k === 'neg') {
            var a0 = evalMNode(node.a, log);
            if (a0.kind === 'num') return { kind: 'num', v: rNeg(a0.v) };
            var negM = matNeg(a0.v);
            log.push({ co: 'Zmieniam znaki elementów macierzy', math: '⟦−' + fmtMatrix(a0.v) + ' = ' + fmtMatrix(negM) + '⟧', rule: 'macierz-skalar', why: 'Mnożymy każdy element macierzy przez $-1$.' });
            return { kind: 'mat', v: negM };
        }
        if (node.k === 'trans') {
            var at = evalMNode(node.a, log);
            if (at.kind !== 'mat') failMatrix('Transpozycja wymaga macierzy');
            var tm = matTranspose(at.v);
            log.push({ co: 'Zamieniam wiersze na kolumny', math: '⟦' + fmtMatrix(at.v) + '^T = ' + fmtMatrix(tm) + '⟧', rule: 'macierz-transpozycja', why: 'Wiersze macierzy zapisujemy jako kolejne kolumny.' });
            return { kind: 'mat', v: tm };
        }
        if (node.k === 'pow') {
            var ap = evalMNode(node.a, log);
            if (ap.kind === 'num') return { kind: 'num', v: checkRat(rPow(ap.v, node.exp)) };
            var pm = matPow(ap.v, node.exp);
            var eStr = node.exp < 0 ? '−' + (-node.exp) : String(node.exp);
            log.push({
                co: node.exp === -1 ? 'Wyznaczam macierz odwrotną' : 'Potęguję macierz',
                math: '⟦' + fmtMatrix(ap.v) + '^(' + eStr + ') = ' + fmtMatrix(pm) + '⟧',
                rule: node.exp === -1 ? 'macierz-odwrotna' : 'macierz-potega',
                why: node.exp === -1 ? 'Wyznaczamy macierz odwrotną spełniającą $A\\cdot A^{-1}=I$.' : 'Wykonujemy mnożenie macierzy przez samą siebie.',
                how: howOf(solvePow(ap.v, node.exp)),
            });
            return { kind: 'mat', v: pm };
        }
        if (node.k === 'fn') {
            var af = evalMNode(node.a, log);
            if (af.kind !== 'mat') failMatrix('Funkcja ' + node.name + ' wymaga macierzy');
            if (node.name === 'det' || node.name === 'wyznacznik') {
                var dv = matDet(af.v);
                log.push({ co: 'Liczę wyznacznik macierzy', math: '⟦det(' + fmtMatrix(af.v) + ') = ' + rFmt(dv) + '⟧', rule: af.v.rows === 2 ? 'macierz-wyznacznik-2x2' : 'macierz-laplace', why: 'Wyznaczamy dokładną wartość wyznacznika tej macierzy.', how: howOf(solveDet(af.v)) });
                return { kind: 'num', v: dv };
            }
            if (node.name === 'tr' || node.name === 'trace' || node.name === 'slad') {
                var tv = matTrace(af.v);
                log.push({ co: 'Sumuję elementy z głównej przekątnej', math: '⟦tr(' + fmtMatrix(af.v) + ') = ' + rFmt(tv) + '⟧', rule: 'macierz-slad', why: 'Dodajemy elementy leżące na głównej przekątnej macierzy.' });
                return { kind: 'num', v: tv };
            }
            if (node.name === 'transpozycja' || node.name === 'transpose') {
                var trm = matTranspose(af.v);
                log.push({ co: 'Zamieniam wiersze na kolumny', math: '⟦' + fmtMatrix(af.v) + '^T = ' + fmtMatrix(trm) + '⟧', rule: 'macierz-transpozycja', why: 'Wiersze macierzy stają się kolumnami.' });
                return { kind: 'mat', v: trm };
            }
            if (node.name === 'odwrotna' || node.name === 'inv') {
                var invM = matInv(af.v);
                if (!invM) failMatrix('Macierz osobliwa (det = 0) — odwrotna nie istnieje');
                log.push({ co: 'Wyznaczam macierz odwrotną', math: '⟦' + fmtMatrix(af.v) + '^(−1) = ' + fmtMatrix(invM) + '⟧', rule: 'macierz-odwrotna', why: 'Wyznaczamy macierz odwrotną spełniającą $A\\cdot A^{-1}=I$.', how: howOf(solveInverse(af.v)) });
                return { kind: 'mat', v: invM };
            }
            if (node.name === 'rzad' || node.name === 'rank') {
                var rk = R(matRankVerified(af.v).rank);
                log.push({ co: 'Wyznaczam rząd macierzy', math: '⟦rząd(' + fmtMatrix(af.v) + ') = ' + rFmt(rk) + '⟧', rule: 'macierz-rzad', why: 'Liczba niezerowych wierszy po schodkowaniu daje rząd.', how: howOf(solveRank(af.v)) });
                return { kind: 'num', v: rk };
            }
            failMatrix('Nieznana operacja macierzowa: ' + node.name);
        }
        var l = evalMNode(node.a, log), r = evalMNode(node.b, log);
        if (node.k === 'add' || node.k === 'sub') {
            if (l.kind === 'num' && r.kind === 'num') return numStep(node, l.v, r.v, node.k === 'add' ? ' + ' : ' − ', node.k === 'add' ? rAdd(l.v, r.v) : rSub(l.v, r.v), log);
            if (l.kind !== 'mat' || r.kind !== 'mat') failMatrix('Nie można dodawać ani odejmować liczby i macierzy');
            var sr = node.k === 'add' ? matAdd(l.v, r.v) : matSub(l.v, r.v);
            var sym = node.k === 'add' ? ' + ' : ' − ';
            log.push({
                co: node.k === 'add' ? 'Dodaję odpowiadające elementy macierzy' : 'Odejmuję odpowiadające elementy macierzy',
                math: '⟦' + fmtMatrix(l.v) + sym + fmtMatrix(r.v) + ' = ' + fmtMatrix(sr) + '⟧',
                rule: 'macierz-dodawanie',
                why: 'Łączymy elementy stojące w tych samych wierszach i kolumnach.',
            });
            return { kind: 'mat', v: sr };
        }
        if (node.k === 'mul') {
            if (l.kind === 'num' && r.kind === 'num') return numStep(node, l.v, r.v, ' · ', rMul(l.v, r.v), log);
            if (l.kind === 'num' && r.kind === 'mat') {
                var scL = matScale(l.v, r.v);
                log.push({ co: 'Mnożę każdy element macierzy przez liczbę', math: '⟦' + rFmtParen(l.v) + ' · ' + fmtMatrix(r.v) + ' = ' + fmtMatrix(scL) + '⟧', rule: 'macierz-skalar', why: 'Mnożymy każdą komórkę macierzy przez skalar.' });
                return { kind: 'mat', v: scL };
            }
            if (l.kind === 'mat' && r.kind === 'num') {
                var scR = matScale(r.v, l.v);
                log.push({ co: 'Mnożę każdy element macierzy przez liczbę', math: '⟦' + rFmtParen(r.v) + ' · ' + fmtMatrix(l.v) + ' = ' + fmtMatrix(scR) + '⟧', rule: 'macierz-skalar', why: 'Mnożymy każdą komórkę macierzy przez skalar.' });
                return { kind: 'mat', v: scR };
            }
            var mm = matMul(/** @type {Matrix} */ (l.v), /** @type {Matrix} */ (r.v));
            log.push({ co: 'Mnożę macierze', math: '⟦' + fmtMatrix(/** @type {Matrix} */ (l.v)) + ' · ' + fmtMatrix(/** @type {Matrix} */ (r.v)) + ' = ' + fmtMatrix(mm) + '⟧', rule: 'macierz-mnozenie', why: 'Mnożymy kolejne wiersze pierwszej macierzy przez kolumny drugiej.', how: mulHow(/** @type {Matrix} */ (l.v), /** @type {Matrix} */ (r.v), mm) });
            return { kind: 'mat', v: mm };
        }
        if (node.k === 'div') {
            if (r.kind !== 'num') failMatrix('Dzielenie przez macierz zapisz jako mnożenie przez macierz odwrotną A^(-1)');
            if (rIsZero(r.v)) failMatrix('Dzielenie przez zero');
            if (l.kind === 'num') return numStep(node, l.v, r.v, '/', rDiv(l.v, r.v), log);
            var invSc = rDiv(ONE, r.v);
            var divM = matScale(invSc, l.v);
            log.push({ co: 'Dzielę każdy element macierzy przez liczbę', math: '⟦' + rFmtParen(invSc) + ' · ' + fmtMatrix(l.v) + ' = ' + fmtMatrix(divM) + '⟧', rule: 'macierz-skalar', why: 'Dzielenie macierzy przez liczbę to mnożenie każdego elementu przez jej odwrotność.' });
            return { kind: 'mat', v: divM };
        }
        throw new (/** @type {any} */ (NotSupported))();
    }

    /** Ewaluacja ogólnego wyrażenia macierzowego z delegacją do dedykowanych solverów przy pojedynczym działaniu.
     * @param {string} src */
    function solveMatrixExpr(src) {
        var toks = tokenizeMatrixExpr(src);
        var ast = parseMatrixExprTokens(toks);

        // Delegacja do bogatych solverów dla pojedynczego działania na macierzach
        if (ast.k === 'add' && ast.a.k === 'mat' && ast.b.k === 'mat') return solveAddSub(ast.a.v, ast.b.v, '+');
        if (ast.k === 'sub' && ast.a.k === 'mat' && ast.b.k === 'mat') return solveAddSub(ast.a.v, ast.b.v, '-');
        if (ast.k === 'neg' && ast.a.k === 'mat') return solveScale(R(-1), ast.a.v);
        if (ast.k === 'mul') {
            if (ast.a.k === 'mat' && ast.b.k === 'mat') return solveMul(ast.a.v, ast.b.v);
            if (ast.a.k === 'num' && ast.b.k === 'mat') return solveScale(ast.a.v, ast.b.v);
            if (ast.a.k === 'mat' && ast.b.k === 'num') return solveScale(ast.b.v, ast.a.v);
            if (ast.a.k === 'div' && ast.a.a.k === 'num' && ast.a.b.k === 'num' && ast.b.k === 'mat') {
                return solveScale(rDiv(ast.a.a.v, ast.a.b.v), ast.b.v);
            }
            if (ast.a.k === 'mat' && ast.b.k === 'div' && ast.b.a.k === 'num' && ast.b.b.k === 'num') {
                return solveScale(rDiv(ast.b.a.v, ast.b.b.v), ast.a.v);
            }
        }
        if (ast.k === 'div' && ast.a.k === 'mat' && ast.b.k === 'num') {
            if (rIsZero(ast.b.v)) failMatrix('Dzielenie przez zero');
            return solveScale(rDiv(ONE, ast.b.v), ast.a.v);
        }
        if (ast.k === 'pow' && ast.a.k === 'mat') return solvePow(ast.a.v, ast.exp);
        if (ast.k === 'trans' && ast.a.k === 'mat') return solveTranspose(ast.a.v);
        if (ast.k === 'fn' && ast.a.k === 'mat') {
            if (ast.name === 'det' || ast.name === 'wyznacznik') return solveDet(ast.a.v);
            if (ast.name === 'tr' || ast.name === 'trace' || ast.name === 'slad') return solveTrace(ast.a.v);
            if (ast.name === 'transpozycja' || ast.name === 'transpose') return solveTranspose(ast.a.v);
            if (ast.name === 'odwrotna' || ast.name === 'inv') return solveInverse(ast.a.v);
            if (ast.name === 'rzad' || ast.name === 'rank') return solveRank(ast.a.v);
        }
        if (ast.k === 'mat') {
            // Goła macierz [[1,2],[3,4]] → uprość komórki i pokaż wynik macierzowy
            var mS = fmtMatrix(ast.v);
            var mSolo = makeMethod({
                id: 'macierz-zapis', nazwa: 'Zapis macierzy', opis: 'Macierz o wymiarach ' + dimStr(ast.v), polecany: true,
                plan: ['Macierz'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Macierz', po: { zapis: mS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.krok({ etap: 0, co: 'Wynik', po: { zapis: mS }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: mS });
            });
            return finish('Macierze', mS, mS, [mSolo.sposob], null);
        }

        /** @type {Array<{ co: string, math: string, rule: string, why: string, how?: any }>} */ var log = [];
        var out = evalMNode(ast, log);
        var outStr = out.kind === 'mat' ? fmtMatrix(out.v) : rFmt(out.v);
        var numVal = out.kind === 'num' ? rToNum(out.v) : null;
        var cleanZad = src.trim().replace(/-/g, '−').replace(/\*/g, ' · ');
        var mComp = makeMethod({
            id: 'macierz-wyrazenie', nazwa: 'Obliczenie krok po kroku',
            opis: 'Kolejne działania macierzowe według kolejności działań', polecany: true,
            plan: ['Wyrażenie', 'Kolejne działania'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: cleanZad }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            for (var li = 0; li < log.length; li++) {
                b.krok({ etap: 1, co: log[li].co, po: { zapis: log[li].math }, relacja: ':', reguła: log[li].rule, dlaczego: log[li].why, ...(log[li].how ? { zmiana: log[li].how } : {}) });
            }
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return finish('Macierze', cleanZad, outStr, [mComp.sposob], numVal);
    }

    // ── Detektor zadań macierzowych (zero kolizji) ───────────
    /** @param {string} s @returns {string} */
    function foldPl(s) {
        return String(s || '').toLowerCase()
            .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
            .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/[źż]/g, 'z');
    }

    /** Wyciąga argument po prefiksie (zdejmując opcjonalne zewnętrzne nawiasy `(...)`).
     * @param {string} s @returns {string} */
    function stripOuterParen(s) {
        var t = s.trim();
        if (t.length >= 2 && t[0] === '(' && findMatching(t, 0) === t.length - 1) return t.slice(1, -1).trim();
        return t;
    }

    /** Sprawdza, czy tekst (po zdjęciu ew. zewnętrznych nawiasów okrągłych) jest pojedynczym literałem macierzy `[[...]]`.
     * @param {string} s @returns {boolean} */
    function isSingleMatrixLit(s) {
        var t = stripOuterParen(s);
        return t.startsWith('[[') && findMatching(t, 0) === t.length - 1;
    }

    /** Wykrywa zadania macierzowe. Zwraca obiekt zadania albo null.
     * @param {string} raw @returns {any} */
    function detect(raw) {
        var orig = String(raw || '').trim();
        if (!orig || orig.length > 360) return null;
        if (orig.indexOf('□') >= 0) return null;
        var low = foldPl(orig);
        var m;

        // 0. Ochrona przed kolizją z chemią / granicami / całkami
        if (/->|→|⇌|⇄/.test(orig)) return null;
        if (/^(?:lim|granica|pochodna|calka|dziedzina|zbior|asymptot|monotonicznosc|ekstrema|pole|parzystosc|funkcja|okres|styczna|ciaglosc|ciag)\b/i.test(low)) return null;

        // 1. Układy równań: Gauss / Cramer (równania, macierz rozszerzona A|b, lub macierz + wektor)
        if ((m = /^(?:eliminacja\s+gaussa|metoda\s+gaussa|gauss)\s+([\s\S]+)$/i.exec(low))) {
            return { mode: 'system', prefer: 'gauss', src: orig.slice(orig.length - m[1].length).trim() };
        }
        if ((m = /^(?:(?:metoda|wzory)\s+cramera|cramer)\s+([\s\S]+)$/i.exec(low))) {
            return { mode: 'system', prefer: 'cramer', src: orig.slice(orig.length - m[1].length).trim() };
        }

        // 2. Macierz rozszerzona `[[... | ...], [... | ...]]` (z opcjonalnym `rozwiąż`)
        if (orig.indexOf('[[') >= 0 && orig.indexOf('|') >= 0) {
            var augBody = orig.replace(/^(?:rozwiąż|rozwiaz|układ|uklad)\s+/i, '').trim();
            if (augBody.startsWith('[[')) return { mode: 'system', prefer: 'gauss', src: augBody };
        }

        // 3. Jawne komendy macierzowe (wymagają `[[` żeby nie kolidować z funkcjami np. `odwrotna x^2`!)
        var hasMatLit = orig.indexOf('[[') >= 0;
        if (!hasMatLit) return null;

        if ((m = /^(?:wyznacznik(?:\s+macierzy)?|det)\s*([\s\S]+)$/i.exec(low))) {
            var bDet = orig.slice(orig.length - m[1].length).trim();
            if (isSingleMatrixLit(bDet)) return { mode: 'det', src: stripOuterParen(bDet) };
        }
        if ((m = /^(?:macierz\s+odwrotna(?:\s+do)?|odwrotna(?:\s+macierz|\s+do)?|inv)\s*([\s\S]+)$/i.exec(low))) {
            var bInv = orig.slice(orig.length - m[1].length).trim();
            if (isSingleMatrixLit(bInv)) return { mode: 'inv', src: stripOuterParen(bInv) };
        }
        if ((m = /^(?:transpozycja(?:\s+macierzy)?|macierz\s+transponowana|transpose)\s*([\s\S]+)$/i.exec(low))) {
            var bTr = orig.slice(orig.length - m[1].length).trim();
            if (isSingleMatrixLit(bTr)) return { mode: 'trans', src: stripOuterParen(bTr) };
        }
        if ((m = /^(?:slad(?:\s+macierzy)?|tr|trace)\s*([\s\S]+)$/i.exec(low))) {
            var bSl = orig.slice(orig.length - m[1].length).trim();
            if (isSingleMatrixLit(bSl)) return { mode: 'trace', src: stripOuterParen(bSl) };
        }
        if ((m = /^(?:rzad(?:\s+macierzy)?|rank)\s*([\s\S]+)$/i.exec(low))) {
            var bRk = orig.slice(orig.length - m[1].length).trim();
            if (isSingleMatrixLit(bRk)) return { mode: 'rank', src: stripOuterParen(bRk) };
        }

        // 4. Prefiks `oblicz` / `policz` / `kroki` / `macierz` + wyrażenie z `[[`
        if ((m = /^(?:oblicz|policz|kroki|macierz|uprosc)\s+([\s\S]+)$/i.exec(low))) {
            return { mode: 'expr', src: orig.slice(orig.length - m[1].length).trim() };
        }

        // 5. Dowolne wyrażenie zawierające literał macierzy `[[...]]`
        return { mode: 'expr', src: orig };
    }

    /** Parsuje argument układu równań: `[[...|...]]`, `[[...]] = [...]`, `[[...]] [...]`, albo równania `2x+y=5; x-y=1`.
     * @param {string} src @param {'gauss'|'cramer'} prefer */
    function runSystemTask(src, prefer) {
        var s = src.trim();
        if (s.indexOf('[[') >= 0 && s.indexOf('|') >= 0) {
            var aug = parseAugmented(s);
            var varsA = [];
            for (var i = 0; i < aug.A.cols; i++) varsA.push('x' + subNum(i + 1));
            return solveSystem(aug.A, aug.b, varsA, prefer, (prefer === 'cramer' ? 'cramer ' : 'gauss ') + fmtAugmented(aug.A, aug.b));
        }
        if (s.startsWith('[[')) {
            var endA = findMatching(s, 0);
            if (endA > 0) {
                var rest = s.slice(endA + 1).trim();
                rest = rest.replace(/^=\s*/, '').trim();
                if (rest.startsWith('[')) {
                    var A = parseMatrix(s.slice(0, endA + 1));
                    var b = parseVector(rest);
                    var varsV = [];
                    for (var vi = 0; vi < A.cols; vi++) varsV.push('x' + subNum(vi + 1));
                    return solveSystem(A, b, varsV, prefer, (prefer === 'cramer' ? 'cramer ' : 'gauss ') + fmtAugmented(A, b));
                }
            }
        }
        var sys = parseLinearEquations(s);
        return solveSystem(sys.A, sys.b, sys.vars, prefer, (prefer === 'cramer' ? 'cramer ' : 'gauss ') + sys.eqs.join('; '));
    }

    /** Uruchamia rozpoznane zadanie macierzowe. @param {any} task @returns {any} */
    function run(task) {
        if (!task || !task.mode) return null;
        try {
            if (FNS.mixedCommas(task.src)) failMatrix('Użyj kropki: 2.5 albo średnika: 2; 5');
            if (task.mode === 'det') return solveDet(parseMatrix(task.src));
            if (task.mode === 'inv') return solveInverse(parseMatrix(task.src));
            if (task.mode === 'trans') return solveTranspose(parseMatrix(task.src));
            if (task.mode === 'trace') return solveTrace(parseMatrix(task.src));
            if (task.mode === 'rank') return solveRank(parseMatrix(task.src));
            if (task.mode === 'system') return runSystemTask(task.src, task.prefer);
            if (task.mode === 'expr') return solveMatrixExpr(task.src);
            return null;
        } catch (e) {
            if (e && e.name === 'MatrixError') return errorResult(e.message);
            throw e;
        }
    }

    var API = {
        detect: detect,
        run: run,
        _core: {
            parseMatrix: parseMatrix,
            parseAugmented: parseAugmented,
            parseLinearEquations: parseLinearEquations,
            fmtMatrix: fmtMatrix,
            fmtAugmented: fmtAugmented,
            matEye: matEye,
            matEq: matEq,
            matAdd: matAdd,
            matSub: matSub,
            matNeg: matNeg,
            matScale: matScale,
            matMul: matMul,
            matTranspose: matTranspose,
            matTrace: matTrace,
            matPow: matPow,
            matDet: matDet,
            matDetBareiss: matDetBareiss,
            matDetLaplaceVal: matDetLaplaceVal,
            matInv: matInv,
            matInvAdjugate: matInvAdjugate,
            matRankVerified: matRankVerified,
            solveGaussCore: solveGaussCore,
        },
    };

    var STEPS = g.MATM0_STEPS || (typeof module !== 'undefined' && module.exports ? require('./math-steps.js') : null);
    if (STEPS && typeof STEPS.registerMatrix === 'function') STEPS.registerMatrix(API);

    if (typeof window !== 'undefined') window.MATM0_MATRIX = API;
    if (typeof self !== 'undefined') self.MATM0_MATRIX = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
