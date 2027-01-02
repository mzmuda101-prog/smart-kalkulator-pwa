// @ts-check
/* ============================================================
   [PL] Etap C4a — Liczby zespolone (MATM0_COMPLEX).
        Czysty moduł CAS z dokładną arytmetyką w ℚ(√d) + i·ℚ(√d),
        bezpiecznikiem zmiennoprzecinkowym i krokami w solution-model.js.
        Zero zależności od DOM i brak cykli importów.
   [EN] Stage C4a — Complex numbers module (MATM0_COMPLEX).
   ============================================================ */
(function () {
    'use strict';

    var g = /** @type {any} */ (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
    var AST = g.MATM0_AST || (typeof module !== 'undefined' && module.exports ? require('./math-ast.js') : null);
    var SOL = g.MATM0_SOLUTION || (typeof module !== 'undefined' && module.exports ? require('./solution-model.js') : null);
    if (!AST) throw new Error('math-complex: brak MATM0_AST');

    var R = AST.R, ZERO = AST.ZERO, ONE = AST.ONE, NotSupported = AST.NotSupported;
    var rAdd = AST.add, rSub = AST.sub, rNeg = AST.neg, rMul = AST.mul, rDiv = AST.div;
    var rIsZero = AST.isZero, rIsInt = AST.isInt, rEq = AST.eq, rToNum = AST.toNum;
    var qsFromRat = AST.qsFromRat, qsSqrt = AST.qsSqrt, qsNeg = AST.qsNeg;
    var qsAdd = AST.qsAdd, qsSub = AST.qsSub, qsMul = AST.qsMul, qsDiv = AST.qsDiv;
    var qsNum = AST.qsNum, qsEq = AST.qsEq, qsFmt = AST.qsFmt;

    /** @typedef {{ n: bigint, d: bigint }} Rat */
    /** @typedef {{ p: Rat, q: Rat, d: bigint }} QuadSurd */
    /** @typedef {{ exact: boolean, re: QuadSurd | null, im: QuadSurd | null, reN: number, imN: number }} CVal */
    /** @typedef {{ qs: QuadSurd | null, num: number }} AbsVal */
    /** @typedef {{ exact: boolean, piMult: Rat | null, rad: number, deg: number, quadrant: string }} ArgVal */

    var BIG_LIMIT = 10n ** 28n;

    /** Zadanie bez wyniku, o którym da się powiedzieć wprost (1/0, arg(0)): zdanie zamiast „Jeszcze tego nie rozwiążę”. */
    class ComplexError extends Error { }

    // ── Podstawowe pomocniki na QuadSurd i CVal ──────────────
    /** @param {QuadSurd} x @returns {boolean} */
    function qsIsZero(x) { return rIsZero(x.p) && rIsZero(x.q); }
    /** @param {QuadSurd} x @returns {boolean} */
    function qsIsRat(x) { return x.d === 1n || rIsZero(x.q); }
    /** @param {QuadSurd} x @returns {boolean} */
    function qsIsInt(x) { return qsIsRat(x) && rIsInt(x.p); }
    /** @param {QuadSurd} x @returns {boolean} */
    function qsIsOne(x) { return qsIsRat(x) && rEq(x.p, ONE); }
    /** @param {QuadSurd} x @returns {boolean} */
    function qsTooBig(x) {
        var ab = function (/** @type {bigint} */ v) { return v < 0n ? -v : v; };
        return ab(x.p.n) > BIG_LIMIT || ab(x.p.d) > BIG_LIMIT || ab(x.q.n) > BIG_LIMIT || ab(x.q.d) > BIG_LIMIT;
    }

    /** @param {number} x @param {number} [scale] @returns {number} */
    function cleanZero(x, scale) {
        var s = scale || 1;
        return Math.abs(x) < 1e-12 * Math.max(1, s) ? 0 : x;
    }

    /** @param {QuadSurd} re @param {QuadSurd} im @returns {CVal} */
    function cFromQS(re, im) {
        if (qsTooBig(re) || qsTooBig(im)) return cFromNum(qsNum(re), qsNum(im));
        return { exact: true, re: re, im: im, reN: qsNum(re), imN: qsNum(im) };
    }
    /** @param {Rat} a @param {Rat} [b] @returns {CVal} */
    function cFromRat(a, b) {
        return cFromQS(qsFromRat(a), qsFromRat(b || ZERO));
    }
    /** @param {number} reN @param {number} [imN] @returns {CVal} */
    function cFromNum(reN, imN) {
        var iN = imN || 0;
        var sc = Math.hypot(reN, iN);
        return { exact: false, re: null, im: null, reN: cleanZero(reN, sc), imN: cleanZero(iN, sc) };
    }

    var C_ZERO = cFromRat(ZERO, ZERO);
    var C_ONE = cFromRat(ONE, ZERO);
    var C_I = cFromRat(ZERO, ONE);

    /** @param {CVal} z @returns {boolean} */
    function cIsZero(z) {
        if (z.exact && z.re && z.im) return qsIsZero(z.re) && qsIsZero(z.im);
        return Math.hypot(z.reN, z.imN) < 1e-11;
    }
    /** @param {CVal} z @returns {boolean} */
    function cIsReal(z) {
        if (z.exact && z.im) return qsIsZero(z.im);
        return Math.abs(z.imN) < 1e-11 * Math.max(1, Math.abs(z.reN));
    }
    /** @param {CVal} z @returns {boolean} */
    function cIsPureImag(z) {
        if (z.exact && z.re && z.im) return qsIsZero(z.re) && !qsIsZero(z.im);
        return Math.abs(z.reN) < 1e-11 * Math.max(1, Math.abs(z.imN)) && Math.abs(z.imN) >= 1e-11;
    }
    /** @param {CVal} a @param {CVal} b @param {number} [eps] @returns {boolean} */
    function cClose(a, b, eps) {
        var tol = (eps || 1e-8) * Math.max(1, Math.hypot(a.reN, a.imN), Math.hypot(b.reN, b.imN));
        return isFinite(a.reN) && isFinite(a.imN) && isFinite(b.reN) && isFinite(b.imN)
            && Math.hypot(a.reN - b.reN, a.imN - b.imN) <= tol;
    }

    /** @param {CVal} a @returns {CVal} */
    function cNeg(a) {
        if (a.exact && a.re && a.im) return cFromQS(qsNeg(a.re), qsNeg(a.im));
        return cFromNum(-a.reN, -a.imN);
    }
    /** @param {CVal} a @returns {CVal} */
    function cConj(a) {
        if (a.exact && a.re && a.im) return cFromQS(a.re, qsNeg(a.im));
        return cFromNum(a.reN, -a.imN);
    }
    /** @param {CVal} a @param {CVal} b @returns {CVal} */
    function cAdd(a, b) {
        if (a.exact && b.exact && a.re && a.im && b.re && b.im) {
            var re = qsAdd(a.re, b.re), im = qsAdd(a.im, b.im);
            if (re && im) return cFromQS(re, im);
        }
        return cFromNum(a.reN + b.reN, a.imN + b.imN);
    }
    /** @param {CVal} a @param {CVal} b @returns {CVal} */
    function cSub(a, b) { return cAdd(a, cNeg(b)); }
    /** @param {CVal} a @param {CVal} b @returns {CVal} */
    function cMul(a, b) {
        var reF = a.reN * b.reN - a.imN * b.imN;
        var imF = a.reN * b.imN + a.imN * b.reN;
        if (a.exact && b.exact && a.re && a.im && b.re && b.im) {
            var ac = qsMul(a.re, b.re), bd = qsMul(a.im, b.im);
            var ad = qsMul(a.re, b.im), bc = qsMul(a.im, b.re);
            if (ac && bd && ad && bc) {
                var re = qsSub(ac, bd), im = qsAdd(ad, bc);
                if (re && im) {
                    var res = cFromQS(re, im);
                    if (cClose(res, cFromNum(reF, imF), 1e-8)) return res;
                }
            }
        }
        return cFromNum(reF, imF);
    }
    /** @param {CVal} a @param {CVal} b @returns {CVal} */
    function cDiv(a, b) {
        if (cIsZero(b)) throw new ComplexError('Nie można dzielić przez zero');
        var denF = b.reN * b.reN + b.imN * b.imN;
        if (!isFinite(denF) || denF === 0) throw new (/** @type {any} */ (NotSupported))();
        var reF = (a.reN * b.reN + a.imN * b.imN) / denF;
        var imF = (a.imN * b.reN - a.reN * b.imN) / denF;
        var out = cFromNum(reF, imF);
        if (a.exact && b.exact && a.re && a.im && b.re && b.im) {
            var b2 = qsMul(b.re, b.re), c2 = qsMul(b.im, b.im);
            var den = b2 && c2 ? qsAdd(b2, c2) : null;
            var num = cMul(a, cConj(b));
            if (den && !qsIsZero(den) && num.exact && num.re && num.im) {
                var re = qsDiv(num.re, den), im = qsDiv(num.im, den);
                if (re && im) {
                    var cand = cFromQS(re, im);
                    if (cClose(cand, out, 1e-8)) out = cand;
                }
            }
        }
        // Niezależna weryfikacja: q * b == a
        if (!cClose(cMul(out, b), a, 1e-7)) throw new (/** @type {any} */ (NotSupported))();
        return out;
    }

    /** Potęga całkowita w arytmetyce zmiennoprzecinkowej (niezależny wzorzec).
     * @param {number} re @param {number} im @param {number} n @returns {{reN: number, imN: number}} */
    function cPowFloat(re, im, n) {
        if (n === 0) return { reN: 1, imN: 0 };
        var r = Math.hypot(re, im);
        if (r === 0) {
            if (n < 0) throw new (/** @type {any} */ (NotSupported))();
            return { reN: 0, imN: 0 };
        }
        var phi = Math.atan2(im, re);
        var rn = Math.pow(r, n);
        if (!isFinite(rn)) throw new (/** @type {any} */ (NotSupported))();
        var ang = n * phi;
        return { reN: cleanZero(rn * Math.cos(ang), rn), imN: cleanZero(rn * Math.sin(ang), rn) };
    }

    /** Potęga całkowita liczby zespolonej z niezależnym sprawdzeniem.
     * @param {CVal} z @param {number} n @returns {CVal} */
    function cPowInt(z, n) {
        if (!Number.isInteger(n) || Math.abs(n) > 100000) throw new (/** @type {any} */ (NotSupported))();
        if (n === 0) {
            if (cIsZero(z)) throw new (/** @type {any} */ (NotSupported))();
            return C_ONE;
        }
        if (cIsZero(z)) {
            if (n < 0) throw new (/** @type {any} */ (NotSupported))();
            return C_ZERO;
        }
        // Cykl jednostki urojonej i^n: działa dokładnie nawet dla ogromnych wykładników (np. i^2025)
        if (z.exact && z.re && z.im && qsIsZero(z.re) && qsIsOne(z.im)) {
            var rem = ((n % 4) + 4) % 4;
            return rem === 0 ? C_ONE : rem === 1 ? C_I : rem === 2 ? cNeg(C_ONE) : cNeg(C_I);
        }
        if (z.exact && z.re && z.im && qsIsZero(z.re) && qsEq(z.im, qsFromRat(R(-1)))) {
            var r2 = ((n % 4) + 4) % 4;
            return r2 === 0 ? C_ONE : r2 === 1 ? cNeg(C_I) : r2 === 2 ? cNeg(C_ONE) : C_I;
        }
        if (Math.abs(n) > 2000) throw new (/** @type {any} */ (NotSupported))();
        var negExp = n < 0;
        var k = Math.abs(n);
        var res = C_ONE, base = z;
        while (k > 0) {
            if (k & 1) res = cMul(res, base);
            k >>= 1;
            if (k > 0) base = cMul(base, base);
        }
        if (negExp) res = cDiv(C_ONE, res);
        var ref = cPowFloat(z.reN, z.imN, n);
        if (!cClose(res, cFromNum(ref.reN, ref.imN), 1e-6)) throw new (/** @type {any} */ (NotSupported))();
        return res;
    }

    // ── Moduł |z| i argument główny arg(z) ∈ (−π, π] ─────────
    /** @param {CVal} z @returns {AbsVal} */
    function cAbsExact(z) {
        var num = Math.hypot(z.reN, z.imN);
        if (!isFinite(num)) throw new (/** @type {any} */ (NotSupported))();
        /** @type {QuadSurd | null} */
        var qs = null;
        if (z.exact && z.re && z.im) {
            var a2 = qsMul(z.re, z.re), b2 = qsMul(z.im, z.im);
            var sum = a2 && b2 ? qsAdd(a2, b2) : null;
            if (sum && qsIsRat(sum)) {
                var sq = qsSqrt(sum.p);
                if (sq && Math.abs(qsNum(sq) - num) <= 1e-9 * Math.max(1, num)) qs = sq;
            }
        }
        return { qs: qs, num: num };
    }

    /** Dokładny cos i sin dla wielokrotności π/6 i π/4.
     * @param {Rat} piMult wielokrotność π (kąt = piMult · π) @returns {{ cos: QuadSurd, sin: QuadSurd } | null} */
    function exactTrig(piMult) {
        // Sprowadzenie do [0, 2)
        var two = R(2);
        var qInt = (piMult.n - (piMult.n < 0n ? 2n * piMult.d - 1n : 0n)) / (2n * piMult.d);
        var m = rSub(piMult, rMul(R(qInt), two));
        if (m.n < 0n) m = rAdd(m, two);
        // Sprawdź czy m jest wielokrotnością 1/12
        var scaled = rMul(m, R(12));
        if (!rIsInt(scaled)) return null;
        var k = Number(scaled.n) % 24;
        if (k < 0) k += 24;
        var HALF = qsFromRat(R(1, 2));
        var SQ2_2 = { p: ZERO, q: R(1, 2), d: 2n };
        var SQ3_2 = { p: ZERO, q: R(1, 2), d: 3n };
        var Q0 = qsFromRat(ZERO), Q1 = qsFromRat(ONE);
        /** @type {Record<number, [QuadSurd, QuadSurd]>} */
        var TAB = {
            0: [Q1, Q0],
            2: [SQ3_2, HALF],
            3: [SQ2_2, SQ2_2],
            4: [HALF, SQ3_2],
            6: [Q0, Q1],
            8: [qsNeg(HALF), SQ3_2],
            9: [qsNeg(SQ2_2), SQ2_2],
            10: [qsNeg(SQ3_2), HALF],
            12: [qsNeg(Q1), Q0],
            14: [qsNeg(SQ3_2), qsNeg(HALF)],
            15: [qsNeg(SQ2_2), qsNeg(SQ2_2)],
            16: [qsNeg(HALF), qsNeg(SQ3_2)],
            18: [Q0, qsNeg(Q1)],
            20: [HALF, qsNeg(SQ3_2)],
            21: [SQ2_2, qsNeg(SQ2_2)],
            22: [SQ3_2, qsNeg(HALF)],
        };
        var hit = TAB[k];
        if (!hit) return null;
        var rad = rToNum(piMult) * Math.PI;
        if (Math.abs(qsNum(hit[0]) - Math.cos(rad)) > 1e-9 || Math.abs(qsNum(hit[1]) - Math.sin(rad)) > 1e-9) return null;
        return { cos: hit[0], sin: hit[1] };
    }

    /** @param {CVal} z @returns {ArgVal} */
    function cArgExact(z) {
        if (cIsZero(z)) throw new ComplexError('arg(0) nie istnieje: zero nie ma kierunku');
        var rad = Math.atan2(z.imN, z.reN);
        if (Math.abs(rad + Math.PI) < 1e-12) rad = Math.PI; // (−π, π]
        if (Math.abs(rad) < 1e-12) rad = 0;
        var deg = rad * 180 / Math.PI;

        var quad = '';
        if (cIsReal(z)) quad = z.reN > 0 ? 'na dodatniej półosi rzeczywistej' : 'na ujemnej półosi rzeczywistej';
        else if (cIsPureImag(z)) quad = z.imN > 0 ? 'na dodatniej półosi urojonej' : 'na ujemnej półosi urojonej';
        else if (z.reN > 0 && z.imN > 0) quad = 'w I ćwiartce';
        else if (z.reN < 0 && z.imN > 0) quad = 'w II ćwiartce';
        else if (z.reN < 0 && z.imN < 0) quad = 'w III ćwiartce';
        else quad = 'w IV ćwiartce';

        /** @type {Rat | null} */
        var piMult = null;
        if (cIsReal(z)) piMult = z.reN > 0 ? ZERO : ONE;
        else if (cIsPureImag(z)) piMult = z.imN > 0 ? R(1, 2) : R(-1, 2);
        else if (z.exact && z.re && z.im) {
            var ratio = qsDiv(z.im, z.re);
            if (ratio) {
                var absRat = qsNum(ratio) < 0 ? qsNeg(ratio) : ratio;
                var Q1 = qsFromRat(ONE);
                var SQ3 = { p: ZERO, q: ONE, d: 3n };
                var SQ3_3 = { p: ZERO, q: R(1, 3), d: 3n };
                /** @type {Rat | null} */
                var alpha = null;
                if (qsEq(absRat, Q1)) alpha = R(1, 4);
                else if (qsEq(absRat, SQ3_3)) alpha = R(1, 6);
                else if (qsEq(absRat, SQ3)) alpha = R(1, 3);
                if (alpha) {
                    if (z.reN > 0 && z.imN > 0) piMult = alpha;
                    else if (z.reN < 0 && z.imN > 0) piMult = rSub(ONE, alpha);
                    else if (z.reN < 0 && z.imN < 0) piMult = rSub(alpha, ONE);
                    else piMult = rNeg(alpha);
                }
            }
        }
        if (piMult) {
            var exactRad = rToNum(piMult) * Math.PI;
            if (Math.abs(exactRad - rad) > 1e-9) piMult = null;
            else { rad = exactRad; deg = rToNum(piMult) * 180; }
        }
        return { exact: !!piMult, piMult: piMult, rad: rad, deg: deg, quadrant: quad };
    }

    // ── Formatowanie (tekst po polsku, przyjazny dla MathLive i SymPy) ──
    /** @param {number} x @param {number} [digits] @returns {string} */
    function fmtFloat(x, digits) {
        if (!isFinite(x)) return '—';
        if (Math.abs(x) < 1e-10) return '0';
        var d = digits == null ? 4 : digits;
        var s = Number(x.toFixed(d)).toString();
        if (s === '-0') s = '0';
        return s.replace('-', '−').replace('.', ',');
    }

    /** @param {QuadSurd} q @returns {boolean} */
    function qsIsCompound(q) { return q.d !== 1n && !rIsZero(q.p) && !rIsZero(q.q); }

    /** Formatowanie części urojonej dla niezerowego modułu |b|.
     * @param {QuadSurd} absB @returns {string} */
    function fmtImagAbsQS(absB) {
        if (qsIsOne(absB)) return 'i';
        if (qsIsInt(absB)) return absB.p.n.toString() + 'i';
        if (qsIsCompound(absB)) return '(' + qsFmt(absB) + ')i';
        return qsFmt(absB) + ' · i';
    }

    /** @param {CVal} z @param {number} [digits] @returns {string} */
    function fmtComplex(z, digits) {
        if (z.exact && z.re && z.im) {
            if (qsIsZero(z.im)) return qsFmt(z.re);
            var negIm = qsNum(z.im) < 0;
            var absIm = negIm ? qsNeg(z.im) : z.im;
            var imPart = fmtImagAbsQS(absIm);
            if (qsIsZero(z.re)) return (negIm ? '−' : '') + imPart;
            return qsFmt(z.re) + (negIm ? ' − ' : ' + ') + imPart;
        }
        var re = cleanZero(z.reN, Math.hypot(z.reN, z.imN));
        var im = cleanZero(z.imN, Math.hypot(z.reN, z.imN));
        if (im === 0) return fmtFloat(re, digits);
        var negI = im < 0;
        var absI = Math.abs(im);
        var imStr = Math.abs(absI - 1) < 1e-9 ? 'i' : fmtFloat(absI, digits) + 'i';
        if (re === 0) return (negI ? '−' : '') + imStr;
        return fmtFloat(re, digits) + (negI ? ' − ' : ' + ') + imStr;
    }

    /** Czy zapis z potrzebuje nawiasu w iloczynie lub pod potęgą. @param {CVal} z @returns {boolean} */
    function needsParen(z) {
        var s = fmtComplex(z);
        return s.indexOf(' + ') >= 0 || s.indexOf(' − ') >= 0 || s.indexOf('/') >= 0 || s.indexOf(' · ') >= 0 || s.charAt(0) === '−' || /\di$/.test(s);
    }

    /** @param {CVal} z @returns {string} */
    function fmtComplexParen(z) {
        var s = fmtComplex(z);
        return needsParen(z) ? '(' + s + ')' : s;
    }

    /** @param {Rat} r @returns {string} */
    function fmtPiMult(r) {
        if (rIsZero(r)) return '0';
        var sgn = r.n < 0n ? '−' : '';
        var an = r.n < 0n ? -r.n : r.n;
        var top = an === 1n ? 'π' : an.toString() + 'π';
        return r.d === 1n ? sgn + top : sgn + top + '/' + r.d.toString();
    }

    /** @param {ArgVal} arg @returns {string} */
    function fmtAngleRad(arg) {
        return arg.exact && arg.piMult ? fmtPiMult(arg.piMult) : fmtFloat(arg.rad);
    }

    /** kąt wewnątrz cos i sin: „rad” przy liczbie, bo sam „cos(1)” w kalkulatorze znaczy stopnie @param {ArgVal} arg */
    function fmtTrigAngle(arg) { return fmtAngleRad(arg) + (arg.exact ? '' : ' rad'); }

    /** @param {ArgVal} arg @returns {string} */
    function fmtArgResult(arg) {
        var degStr = Number.isInteger(Math.round(arg.deg * 1e6) / 1e6) && Math.abs(arg.deg - Math.round(arg.deg)) < 1e-6
            ? String(Math.round(arg.deg)).replace('-', '−') + '°'
            : fmtFloat(arg.deg, 2) + '°';
        if (arg.exact && arg.piMult) return fmtPiMult(arg.piMult) + ' (' + degStr + ')';
        return fmtFloat(arg.rad) + ' rad (' + degStr + ')';
    }

    /** @param {AbsVal} abs @returns {string} */
    function fmtAbs(abs) {
        return abs.qs ? qsFmt(abs.qs) : fmtFloat(abs.num);
    }

    /** @param {AbsVal} abs @param {ArgVal} arg @returns {string} */
    function fmtTrigForm(abs, arg) {
        var rStr = fmtAbs(abs);
        var phi = fmtTrigAngle(arg);
        var body = 'cos(' + phi + ') + i · sin(' + phi + ')';
        if (rStr === '1') return body;
        var rWrap = abs.qs && qsIsCompound(abs.qs) ? '(' + rStr + ')' : rStr;
        return rWrap + ' · (' + body + ')';
    }

    /** @param {AbsVal} abs @param {ArgVal} arg @returns {string} */
    function fmtExpForm(abs, arg) {
        var rStr = fmtAbs(abs);
        var rPrefix = rStr === '1' ? '' : (abs.qs && qsIsCompound(abs.qs) ? '(' + rStr + ') · ' : rStr + ' · ');
        if (arg.exact && arg.piMult && rIsZero(arg.piMult)) return rPrefix + 'e^(0 · i)';
        var neg = arg.rad < 0;
        var absPhi = arg.exact && arg.piMult
            ? fmtPiMult(neg ? rNeg(arg.piMult) : arg.piMult)
            : fmtFloat(Math.abs(arg.rad));
        var expStr = (neg ? '−i' : 'i') + ' · ' + absPhi;
        return rPrefix + 'e^(' + expStr + ')';
    }

    /** Dokładny n-ty pierwiastek z liczby wymiernej p/q (gdy obie są n-tymi potęgami).
     * @param {Rat} r @param {number} n @returns {Rat | null} */
    function ratNthRoot(r, n) {
        if (r.n < 0n || n < 2) return null;
        if (r.n === 0n) return ZERO;
        /** @param {bigint} m @returns {bigint | null} */
        var iroot = function (m) {
            if (m === 1n) return 1n;
            var approx = BigInt(Math.max(1, Math.round(Math.pow(Number(m), 1 / n))));
            var bn = BigInt(n);
            for (var d = -2n; d <= 2n; d++) {
                var cand = approx + d;
                if (cand >= 1n && cand ** bn === m) return cand;
            }
            return null;
        };
        var pn = iroot(r.n), qn = iroot(r.d);
        return pn && qn ? R(pn, qn) : null;
    }

    // ── Parser i ewaluator wyrażeń zespolonych (AST) ─────────
    /** Wstępna normalizacja zapisu wejściowego przed tokenizacją AST.
     * @param {string} src @returns {string} */
    function normalizeComplexSrc(src) {
        var s = String(src || '').trim();
        s = s.replace(/−/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
        s = s.replace(/\s*=\s*$/, '');
        // Zamiana Re/Im/arg/conj na funkcje wewnętrzne z jednym znakiem nie wchodzi w konflikt z AST:
        // obslugujemy je bezpośrednio przez mały parser wyrażeń (poniżej).
        return s.trim();
    }

    /** Parsuje wyrażenie z dodatkową obsługą funkcji zespolonych Re, Im, arg, conj.
     * @param {string} src @returns {any} */
    function parseComplexAst(src) {
        var s = normalizeComplexSrc(src);
        if (!s || s.length > 220) throw new (/** @type {any} */ (NotSupported))();
        // Zamiana Re(...), Im(...), arg(...), conj(...) na wywołania z bezpiecznym wrapperem
        // poprzez zastąpienie ich nazwami funkcji znanymi przez parser? Lepiej: rekurencyjne rozwinięcie najwyższego poziomu.
        var reFn = /\b(Re|re|Im|im|Arg|arg|conj|Conj)\s*\(/;
        if (!reFn.test(s)) return AST.parse(s, { calculus: true });
        // Zastępujemy wywołania Re/Im/arg/conj placeholderami w drzewie po parsowaniu argumentów
        /** @type {Record<string, { fn: string, arg: any }>} */
        var map = {};
        var pool = 'qwyzabcdefghjklmnoprstuv'.split('').filter(function (ch) { return ch !== 'i' && ch !== 'e' && s.indexOf(ch) < 0; });
        var cur = s;
        var guard = 0;
        while (reFn.test(cur) && guard++ < 16) {
            var m = reFn.exec(cur);
            if (!m) break;
            var start = m.index, open = start + m[0].length - 1, depth = 0, j = open;
            for (; j < cur.length; j++) {
                if (cur[j] === '(') depth++;
                else if (cur[j] === ')' && --depth === 0) break;
            }
            if (depth !== 0) throw new (/** @type {any} */ (NotSupported))();
            var inner = cur.slice(open + 1, j);
            var ph = pool.shift();
            if (!ph) throw new (/** @type {any} */ (NotSupported))();
            map[ph] = { fn: m[1].toLowerCase(), arg: parseComplexAst(inner) };
            cur = cur.slice(0, start) + ph + cur.slice(j + 1);
        }
        var tree = AST.parse(cur, { calculus: true });
        /** @param {any} n @returns {any} */
        var subst = function (n) {
            if (!n || typeof n !== 'object') return n;
            if (n.k === 'var' && map[n.v]) return { k: 'cfn', v: map[n.v].fn, a: map[n.v].arg };
            /** @type {any} */ var out = Object.assign({}, n);
            if (out.a) out.a = subst(out.a);
            if (out.b) out.b = subst(out.b);
            return out;
        };
        return subst(tree);
    }

    /** Wyciąga dokładną wielokrotność π z drzewa rzeczywistego (np. π/3 → 1/3, −3π/4 → −3/4).
     * @param {any} n @returns {Rat | null} */
    function piMultipleOf(n) {
        if (!n) return null;
        if (n.k === 'const' && n.v === 'pi') return ONE;
        if (n.k === 'num') return rIsZero(n.v) ? ZERO : null;
        if (n.k === 'neg') { var a0 = piMultipleOf(n.a); return a0 ? rNeg(a0) : null; }
        if (n.k === 'add' || n.k === 'sub') {
            var l = piMultipleOf(n.a), r = piMultipleOf(n.b);
            return l && r ? (n.k === 'add' ? rAdd(l, r) : rSub(l, r)) : null;
        }
        if (n.k === 'mul') {
            var l1 = piMultipleOf(n.a), r1 = AST.qsFromAst(n.b);
            if (l1 && r1 && qsIsRat(r1)) return rMul(l1, r1.p);
            var l2 = AST.qsFromAst(n.a), r2 = piMultipleOf(n.b);
            if (l2 && qsIsRat(l2) && r2) return rMul(l2.p, r2);
            return null;
        }
        if (n.k === 'div') {
            var ln = piMultipleOf(n.a), rd = AST.qsFromAst(n.b);
            if (ln && rd && qsIsRat(rd) && !rIsZero(rd.p)) return rDiv(ln, rd.p);
            return null;
        }
        return null;
    }

    /** Wyciąga dokładną wielokrotność i·π z wykładnika e^(i·k·π).
     * @param {any} n @returns {Rat | null} */
    function imagPiMultipleOf(n) {
        if (!n) return null;
        if (n.k === 'neg') { var a0 = imagPiMultipleOf(n.a); return a0 ? rNeg(a0) : null; }
        if (n.k === 'mul') {
            if (n.a.k === 'var' && n.a.v === 'i') return piMultipleOf(n.b);
            if (n.b.k === 'var' && n.b.v === 'i') return piMultipleOf(n.a);
            var l1 = imagPiMultipleOf(n.a), r1 = AST.qsFromAst(n.b);
            if (l1 && r1 && qsIsRat(r1)) return rMul(l1, r1.p);
            var l2 = AST.qsFromAst(n.a), r2 = imagPiMultipleOf(n.b);
            if (l2 && qsIsRat(l2) && r2) return rMul(l2.p, r2);
            return null;
        }
        if (n.k === 'div') {
            var ln = imagPiMultipleOf(n.a), rd = AST.qsFromAst(n.b);
            if (ln && rd && qsIsRat(rd) && !rIsZero(rd.p)) return rDiv(ln, rd.p);
            return null;
        }
        return null;
    }

    /** Główny pierwiastek kwadratowy liczby zespolonej (dokładny, gdy |z| ∈ ℚ).
     * @param {CVal} z @returns {CVal} */
    function cSqrtPrincipal(z) {
        if (cIsZero(z)) return C_ZERO;
        var abs = cAbsExact(z);
        var rN = abs.num;
        var uN = Math.sqrt(Math.max(0, (rN + z.reN) / 2));
        var vN = Math.sqrt(Math.max(0, (rN - z.reN) / 2)) * (z.imN < 0 ? -1 : 1);
        var out = cFromNum(uN, vN);
        if (z.exact && z.re && z.im && abs.qs && qsIsRat(abs.qs) && qsIsRat(z.re)) {
            var u2 = rDiv(rAdd(abs.qs.p, z.re.p), R(2));
            var v2 = rDiv(rSub(abs.qs.p, z.re.p), R(2));
            var uQS = qsSqrt(u2), vQS = qsSqrt(v2);
            if (uQS && vQS) {
                if (z.imN < 0) vQS = qsNeg(vQS);
                var cand = cFromQS(uQS, vQS);
                if (cClose(cand, out, 1e-8)) out = cand;
            }
        }
        if (!cClose(cMul(out, out), z, 1e-7)) throw new (/** @type {any} */ (NotSupported))();
        return out;
    }

    /** Niezależny ewaluator zmiennoprzecinkowy AST (wzorzec do weryfikacji).
     * @param {any} n @returns {{ reN: number, imN: number }} */
    function evalAstFloat(n) {
        if (!n) throw new (/** @type {any} */ (NotSupported))();
        if (n.k === 'num') return { reN: rToNum(n.v), imN: 0 };
        if (n.k === 'const') {
            if (n.v === 'pi') return { reN: Math.PI, imN: 0 };
            if (n.v === 'e') return { reN: Math.E, imN: 0 };
            throw new (/** @type {any} */ (NotSupported))();
        }
        if (n.k === 'var') {
            if (n.v === 'i') return { reN: 0, imN: 1 };
            throw new (/** @type {any} */ (NotSupported))();
        }
        if (n.k === 'neg') { var v0 = evalAstFloat(n.a); return { reN: 0 - v0.reN, imN: 0 - v0.imN }; } // 0 − x: bez ujemnego zera, bo atan2(−0, −1) = −π
        if (n.k === 'add') { var a1 = evalAstFloat(n.a), b1 = evalAstFloat(n.b); return { reN: a1.reN + b1.reN, imN: a1.imN + b1.imN }; }
        if (n.k === 'sub') { var a2 = evalAstFloat(n.a), b2 = evalAstFloat(n.b); return { reN: a2.reN - b2.reN, imN: a2.imN - b2.imN }; }
        if (n.k === 'mul') {
            var a3 = evalAstFloat(n.a), b3 = evalAstFloat(n.b);
            return { reN: a3.reN * b3.reN - a3.imN * b3.imN, imN: a3.reN * b3.imN + a3.imN * b3.reN };
        }
        if (n.k === 'div') {
            var a4 = evalAstFloat(n.a), b4 = evalAstFloat(n.b);
            var d4 = b4.reN * b4.reN + b4.imN * b4.imN;
            if (d4 === 0) throw new (/** @type {any} */ (NotSupported))();
            return { reN: (a4.reN * b4.reN + a4.imN * b4.imN) / d4, imN: (a4.imN * b4.reN - a4.reN * b4.imN) / d4 };
        }
        if (n.k === 'sqrt') {
            var vs = evalAstFloat(n.a), rs = Math.hypot(vs.reN, vs.imN);
            return { reN: Math.sqrt(Math.max(0, (rs + vs.reN) / 2)), imN: Math.sqrt(Math.max(0, (rs - vs.reN) / 2)) * (vs.imN < 0 ? -1 : 1) };
        }
        if (n.k === 'abs') {
            var va = evalAstFloat(n.a);
            return { reN: Math.hypot(va.reN, va.imN), imN: 0 };
        }
        if (n.k === 'cfn') {
            var vc = evalAstFloat(n.a);
            if (n.v === 're') return { reN: vc.reN, imN: 0 };
            if (n.v === 'im') return { reN: vc.imN, imN: 0 };
            if (n.v === 'conj') return { reN: vc.reN, imN: 0 - vc.imN };
            if (n.v === 'arg') {
                if (Math.hypot(vc.reN, vc.imN) < 1e-12) throw new (/** @type {any} */ (NotSupported))();
                var ag = Math.atan2(vc.imN, vc.reN);
                if (Math.abs(ag + Math.PI) < 1e-12) ag = Math.PI;
                return { reN: ag, imN: 0 };
            }
            throw new (/** @type {any} */ (NotSupported))();
        }
        if (n.k === 'pow') {
            var ba = evalAstFloat(n.a), ex = evalAstFloat(n.b);
            if (n.a.k === 'const' && n.a.v === 'e') {
                var ea = Math.exp(ex.reN);
                return { reN: ea * Math.cos(ex.imN), imN: ea * Math.sin(ex.imN) };
            }
            if (Math.abs(ex.imN) < 1e-12 && Math.abs(ex.reN - Math.round(ex.reN)) < 1e-12) {
                return cPowFloat(ba.reN, ba.imN, Math.round(ex.reN));
            }
            var r0 = Math.hypot(ba.reN, ba.imN);
            if (r0 === 0) throw new (/** @type {any} */ (NotSupported))();
            var ph0 = Math.atan2(ba.imN + 0, ba.reN), lnr = Math.log(r0);
            var mag = Math.exp(ex.reN * lnr - ex.imN * ph0);
            var ang = ex.reN * ph0 + ex.imN * lnr;
            return { reN: mag * Math.cos(ang), imN: mag * Math.sin(ang) };
        }
        if (n.k === 'fn') {
            var vf = evalAstFloat(n.a);
            // shortcut: sin, cos, tg i ln tylko z liczby rzeczywistej; dla zespolonej potrzebne kroki z cosh i sinh
            if (Math.abs(vf.imN) > 1e-12 && n.f !== 'exp') throw new ComplexError('sin, cos, tg i ln z liczby zespolonej jeszcze nie liczę');
            if (n.f !== 'exp' && n.f !== 'ln' && piMultipleOf(n.a) == null) throw new (/** @type {any} */ (NotSupported))(); // goła liczba to w kalkulatorze stopnie
            if (n.f === 'sin') return { reN: Math.sin(vf.reN) * Math.cosh(vf.imN), imN: Math.cos(vf.reN) * Math.sinh(vf.imN) };
            if (n.f === 'cos') return { reN: Math.cos(vf.reN) * Math.cosh(vf.imN), imN: -Math.sin(vf.reN) * Math.sinh(vf.imN) };
            if (n.f === 'exp') { var e0 = Math.exp(vf.reN); return { reN: e0 * Math.cos(vf.imN), imN: e0 * Math.sin(vf.imN) }; }
            if (n.f === 'ln') {
                var rl = Math.hypot(vf.reN, vf.imN);
                if (rl === 0) throw new (/** @type {any} */ (NotSupported))();
                return { reN: Math.log(rl), imN: Math.atan2(vf.imN + 0, vf.reN) }; // „+ 0” gasi ujemne zero: ln(−1) = +πi
            }
            if (n.f === 'tan') {
                var sn = { reN: Math.sin(vf.reN) * Math.cosh(vf.imN), imN: Math.cos(vf.reN) * Math.sinh(vf.imN) };
                var cs = { reN: Math.cos(vf.reN) * Math.cosh(vf.imN), imN: -Math.sin(vf.reN) * Math.sinh(vf.imN) };
                var d = cs.reN * cs.reN + cs.imN * cs.imN;
                if (d < 1e-18) throw new (/** @type {any} */ (NotSupported))();
                return { reN: (sn.reN * cs.reN + sn.imN * cs.imN) / d, imN: (sn.imN * cs.reN - sn.reN * cs.imN) / d };
            }
            throw new (/** @type {any} */ (NotSupported))();
        }
        throw new (/** @type {any} */ (NotSupported))();
    }

    /** Dokładny (gdzie się da) ewaluator AST z obowiązkową weryfikacją przeciwko evalAstFloat.
     * @param {any} n @returns {CVal} */
    function evalAstExact(n) {
        /** @type {CVal} */
        var res;
        if (n.k === 'num') res = cFromRat(n.v, ZERO);
        else if (n.k === 'const') {
            if (n.v === 'pi') res = cFromNum(Math.PI, 0);
            else if (n.v === 'e') res = cFromNum(Math.E, 0);
            else throw new (/** @type {any} */ (NotSupported))();
        } else if (n.k === 'var') {
            if (n.v === 'i') res = C_I;
            else throw new (/** @type {any} */ (NotSupported))();
        } else if (n.k === 'neg') res = cNeg(evalAstExact(n.a));
        else if (n.k === 'add') res = cAdd(evalAstExact(n.a), evalAstExact(n.b));
        else if (n.k === 'sub') res = cSub(evalAstExact(n.a), evalAstExact(n.b));
        else if (n.k === 'mul') res = cMul(evalAstExact(n.a), evalAstExact(n.b));
        else if (n.k === 'div') res = cDiv(evalAstExact(n.a), evalAstExact(n.b));
        else if (n.k === 'sqrt') res = cSqrtPrincipal(evalAstExact(n.a));
        else if (n.k === 'abs') {
            var ab = cAbsExact(evalAstExact(n.a));
            res = ab.qs ? cFromQS(ab.qs, qsFromRat(ZERO)) : cFromNum(ab.num, 0);
        } else if (n.k === 'cfn') {
            var argV = evalAstExact(n.a);
            if (n.v === 're') res = argV.exact && argV.re ? cFromQS(argV.re, qsFromRat(ZERO)) : cFromNum(argV.reN, 0);
            else if (n.v === 'im') res = argV.exact && argV.im ? cFromQS(argV.im, qsFromRat(ZERO)) : cFromNum(argV.imN, 0);
            else if (n.v === 'conj') res = cConj(argV);
            else if (n.v === 'arg') res = cFromNum(cArgExact(argV).rad, 0);
            else throw new (/** @type {any} */ (NotSupported))();
        } else if (n.k === 'pow') {
            if (n.a.k === 'const' && n.a.v === 'e') {
                var ipm = imagPiMultipleOf(n.b);
                if (ipm) {
                    var tr = exactTrig(ipm);
                    if (tr) res = cFromQS(tr.cos, tr.sin);
                    else { var rf = evalAstFloat(n); res = cFromNum(rf.reN, rf.imN); }
                } else {
                    var ev = evalAstExact(n.b);
                    if (cIsZero(ev)) res = C_ONE;
                    else { var rf2 = evalAstFloat(n); res = cFromNum(rf2.reN, rf2.imN); }
                }
            } else {
                var base = evalAstExact(n.a);
                var expV = evalAstExact(n.b);
                if (cIsReal(expV) && Math.abs(expV.reN - Math.round(expV.reN)) < 1e-12) {
                    res = cPowInt(base, Math.round(expV.reN));
                } else {
                    var rf3 = evalAstFloat(n);
                    res = cFromNum(rf3.reN, rf3.imN);
                }
            }
        } else if (n.k === 'fn') {
            if (n.f === 'cos' || n.f === 'sin') {
                var pm = piMultipleOf(n.a);
                var tr2 = pm ? exactTrig(pm) : null;
                if (tr2) res = cFromQS(n.f === 'cos' ? tr2.cos : tr2.sin, qsFromRat(ZERO));
                else { var rf4 = evalAstFloat(n); res = cFromNum(rf4.reN, rf4.imN); }
            } else if (n.f === 'exp') {
                var ipm2 = imagPiMultipleOf(n.a);
                var tr3 = ipm2 ? exactTrig(ipm2) : null;
                if (tr3) res = cFromQS(tr3.cos, tr3.sin);
                else { var rf5 = evalAstFloat(n); res = cFromNum(rf5.reN, rf5.imN); }
            } else {
                var rf6 = evalAstFloat(n);
                res = cFromNum(rf6.reN, rf6.imN);
            }
        } else {
            throw new (/** @type {any} */ (NotSupported))();
        }
        var ref = evalAstFloat(n);
        if (!cClose(res, cFromNum(ref.reN, ref.imN), 1e-6)) throw new (/** @type {any} */ (NotSupported))();
        return res;
    }

    /** Ewaluacja tekstu liczby/wyrażenia zespolonego z weryfikacją.
     * @param {string} src @returns {{ ast: any, val: CVal }} */
    function evalComplex(src) {
        var ast = parseComplexAst(src);
        var val = evalAstExact(ast);
        return { ast: ast, val: val };
    }

    // ── Pierwiastki n-tego stopnia w ℂ ───────────────────────
    /** Wyznacza wszystkie n pierwiastków n-tego stopnia z z i weryfikuje w_k^n = z.
     * @param {CVal} z @param {number} n @returns {{ roots: CVal[], abs: AbsVal, arg: ArgVal | null, rhoQS: QuadSurd | null, rhoN: number, angles: (Rat | null)[], radAngles: number[], algebraicPair: boolean }} */
    function complexRoots(z, n) {
        if (!Number.isInteger(n) || n < 2 || n > 12) throw new (/** @type {any} */ (NotSupported))();
        var abs = cAbsExact(z);
        if (cIsZero(z)) {
            return { roots: [C_ZERO], abs: abs, arg: null, rhoQS: qsFromRat(ZERO), rhoN: 0, angles: [ZERO], radAngles: [0], algebraicPair: false };
        }
        var arg = cArgExact(z);
        var rhoN = Math.pow(abs.num, 1 / n);
        /** @type {QuadSurd | null} */
        var rhoQS = null;
        if (abs.qs && qsIsRat(abs.qs)) {
            if (n === 2) {
                rhoQS = qsSqrt(abs.qs.p);
            } else {
                var rr = ratNthRoot(abs.qs.p, n);
                if (rr) rhoQS = qsFromRat(rr);
            }
        }

        // Gdy n = 2, |z| ∈ ℚ, a arg(z) NIE jest kątem charakterystycznym (np. 3 + 4i):
        // dokładna metoda algebraiczna u = √((r+a)/2), v = sgn(b)√((r−a)/2)
        if (n === 2 && !arg.exact && z.exact && z.re && z.im && abs.qs && qsIsRat(abs.qs) && qsIsRat(z.re)) {
            var w0 = cSqrtPrincipal(z);
            var w1 = cNeg(w0);
            var pair = [w0, w1];
            verifyRoots(pair, z, 2);
            return {
                roots: pair, abs: abs, arg: arg, rhoQS: rhoQS, rhoN: rhoN,
                angles: [null, null], radAngles: [arg.rad / 2, arg.rad / 2 + Math.PI], algebraicPair: true
            };
        }

        /** @type {CVal[]} */ var roots = [];
        /** @type {(Rat | null)[]} */ var angles = [];
        /** @type {number[]} */ var radAngles = [];
        for (var k = 0; k < n; k++) {
            var radK = (arg.rad + 2 * k * Math.PI) / n;
            radAngles.push(radK);
            /** @type {Rat | null} */
            var pmK = arg.exact && arg.piMult ? rDiv(rAdd(arg.piMult, R(2 * k)), R(n)) : null;
            angles.push(pmK);
            var tr = pmK ? exactTrig(pmK) : null;
            /** @type {CVal} */
            var wk;
            if (tr && rhoQS) {
                var reK = qsMul(rhoQS, tr.cos), imK = qsMul(rhoQS, tr.sin);
                wk = reK && imK ? cFromQS(reK, imK) : cFromNum(rhoN * Math.cos(radK), rhoN * Math.sin(radK));
            } else {
                wk = cFromNum(rhoN * Math.cos(radK), rhoN * Math.sin(radK));
            }
            roots.push(wk);
        }
        verifyRoots(roots, z, n);
        return { roots: roots, abs: abs, arg: arg, rhoQS: rhoQS, rhoN: rhoN, angles: angles, radAngles: radAngles, algebraicPair: false };
    }

    /** Niezależna weryfikacja pierwiastków: każde w_k^n = z i wszystkie różne.
     * @param {CVal[]} roots @param {CVal} z @param {number} n */
    function verifyRoots(roots, z, n) {
        if (roots.length !== n) throw new (/** @type {any} */ (NotSupported))();
        for (var k = 0; k < roots.length; k++) {
            var p = cPowInt(roots[k], n);
            if (!cClose(p, z, 1e-6)) throw new (/** @type {any} */ (NotSupported))();
            for (var j = k + 1; j < roots.length; j++) {
                if (Math.hypot(roots[k].reN - roots[j].reN, roots[k].imN - roots[j].imN) < 1e-6) {
                    throw new (/** @type {any} */ (NotSupported))();
                }
            }
        }
    }

    // ── Budowanie rozwiązania w nowym modelu (solution-model.js) ──
    /** @typedef {{ id: string, nazwa: string, opis: string, rodzaj: string, polecany?: boolean, plan: string[], elementy: any[], ściąga: string[], zapis: any[] }} Sposob */

    /** Rzutowanie native solution-model.js na explain.steps / explain.methods (kompatybilność z bramkami step-coverage, step-why i SymPy).
     * @param {any} sol @returns {{ title: string, steps: any[], methods?: any[], solution: any }} */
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

    /** Pomocnik budowania pojedynczego sposobu z budowniczego MATM0_SOLUTION.
     * @param {{ id: string, nazwa: string, opis?: string, rodzaj?: string, polecany?: boolean, plan: string[] }} meta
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

    /** @param {string} title @param {string} zadanie @param {string} wynik @param {Sposob[]} sposoby @param {number | null} [approx] */
    function finish(title, zadanie, wynik, sposoby, approx) {
        /** @type {any} */
        var sol = {
            zadanie: { zapis: zadanie },
            wynik: { zapis: wynik },
            tytuł: title,
            sposoby: sposoby,
        };
        if (typeof approx === 'number' && isFinite(approx)) sol.przybliżenie = approx;
        return {
            text: wynik,
            value: typeof approx === 'number' && isFinite(approx) ? approx : null,
            explain: wrapSolution(sol),
        };
    }

    // ── Pomocniki pokazujące rachunek ────────────────────────
    /** znak między działaniem a wynikiem: „≈”, gdy liczbę zaokrąglono @param {CVal} z */
    function eqOf(z) { return z.exact ? ' = ' : ' ≈ '; }
    /** znak przy module: „=” tylko dla dokładnej wartości @param {{ qs: any }} abs */
    function absEq(abs) { return abs.qs ? ' = ' : ' ≈ '; }
    /** wynik zaokrąglony: kalkulator sam stawia przed nim „≈” @param {any} res @param {boolean} exact */
    function markExact(res, exact) { if (!exact) res.exact = false; return res; }
    /** suma napisów ze znakami: ['3', '−i'] → „3 − i” @param {string[]} terms */
    function joinTerms(terms) {
        return terms.reduce(function (acc, t) { return !acc ? t : t.charAt(0) === '−' ? acc + ' − ' + t.slice(1) : acc + ' + ' + t; }, '') || '0';
    }
    /** (a + bi)(c + di) wyraz po wyrazie, przed wstawieniem i² = −1: „3 + i + 6i + 2i²”; '' gdy nie ma czego rozpisać
     * @param {CVal} x @param {CVal} y @returns {string} */
    function expandProduct(x, y) {
        if (!x.exact || !y.exact || !x.re || !x.im || !y.re || !y.im || (cIsReal(x) && cIsReal(y))) return '';
        var O = qsFromRat(ZERO);
        var rr = qsMul(x.re, y.re), ri = qsMul(x.re, y.im), ir = qsMul(x.im, y.re), ii = qsMul(x.im, y.im);
        if (!rr || !ri || !ir || !ii) return '';
        /** @type {string[]} */ var t = [];
        if (!qsIsZero(rr)) t.push(qsFmt(rr));
        if (!qsIsZero(ri)) t.push(fmtComplex(cFromQS(O, ri)));
        if (!qsIsZero(ir)) t.push(fmtComplex(cFromQS(O, ir)));
        if (!qsIsZero(ii)) t.push(fmtComplex(cFromQS(O, ii)) + '²');
        return joinTerms(t);
    }
    /** „(1 + 2i) · (3 + i) = 3 + i + 6i + 2i² = 1 + 7i” @param {CVal} x @param {CVal} y @param {CVal} out */
    function productLine(x, y, out) {
        var mid = expandProduct(x, y), res = fmtComplex(out);
        return fmtComplexParen(x) + ' · ' + fmtComplexParen(y) + (mid && mid !== res ? ' = ' + mid : '') + eqOf(out) + '⟦' + res + '⟧';
    }

    /** „(3 − i) · (3 + i) = 3² − i² = 9 + 1 = 10” @param {CVal} x @param {CVal} cj @param {CVal} out */
    function conjProductLine(x, cj, out) {
        var head = fmtComplexParen(x) + ' · ' + fmtComplexParen(cj);
        var a2 = x.re && qsMul(x.re, x.re), b2 = x.im && qsMul(x.im, x.im);
        if (!a2 || !b2) return head + eqOf(out) + '⟦' + fmtComplex(out) + '⟧';
        var bi = fmtComplex(cFromQS(qsFromRat(ZERO), b2)) + '²';
        return qsIsZero(a2) ? head + ' = −' + bi + ' = ⟦' + fmtComplex(out) + '⟧'
            : head + ' = ' + qsFmt(a2) + ' − ' + bi + ' = ' + qsFmt(a2) + ' + ' + qsFmt(b2) + ' = ⟦' + fmtComplex(out) + '⟧';
    }

    /** jeden wyraz postaci a + bi: liczba albo liczba razy i @param {any} n @returns {'re' | 'im' | null} */
    function plainTerm(n) {
        if (n.k === 'num' || n.k === 'const') return 're';
        if (n.k === 'var') return 'im';
        if (n.k === 'neg') return plainTerm(n.a);
        if (n.k === 'sqrt') return plainTerm(n.a) === 're' ? 're' : null;
        if (n.k === 'mul' || n.k === 'div') {
            var l = plainTerm(n.a), r = plainTerm(n.b);
            if (!l || !r || r === 'im' && (l === 'im' || n.k === 'div')) return null;
            return l === 'im' || r === 'im' ? 'im' : 're';
        }
        return null;
    }
    /** czy zapis jest już postacią a + bi, więc nie ma czego upraszczać @param {any} n @returns {boolean} */
    function isPlain(n) {
        if (plainTerm(n)) return true;
        if (n.k !== 'add' && n.k !== 'sub') return false;
        var l = plainTerm(n.a), r = plainTerm(n.b);
        return !!l && !!r && l !== r;
    }
    /** „1 + √2 + i = 1 + √2 + i” — krok, który niczego nie zmienia @param {any} t */
    function sameSides(t) { var p = String(t || '').replace(/[⟦⟧]/g, '').split(' = '); return p.length === 2 && p[0] === p[1]; }
    /** kroki rachunku zapisu, który nie jest jeszcze postacią a + bi (do „Pokaż, jak” i przed właściwym zadaniem)
     * @param {any} ast @returns {any[]} */
    function innerSteps(ast) {
        if (isPlain(ast) || ast.k === 'fn') return []; // sin(π/6) = 1/2 to odczyt z tabeli, nie rachunek do rozpisania
        var r = solveArith(showAst(ast));
        var list = r.explain.solution.sposoby;
        var best = list.filter(function (/** @type {any} */ s) { return s.polecany; })[0] || list[0];
        return best.elementy.filter(function (/** @type {any} */ e) { return !e.stwierdzenie && !sameSides(e.po.zapis); }).map(function (/** @type {any} */ e) {
            /** @type {any} */ var c = { co: e.co, po: e.po, relacja: e.relacja, reguła: e.reguła, dlaczego: e.dlaczego };
            if (e.zmiana) c.zmiana = e.zmiana;
            return c;
        });
    }
    /** dokłada kroki wnętrza do etapu 0 zadania, np. Re(1/(1 + i)) @param {any} b @param {any} ast */
    function pushInner(b, ast) {
        innerSteps(ast).forEach(function (e) { b.krok(Object.assign({ etap: 0 }, e)); });
    }
    /** krok „Liczba”; zapis złożony najpierw sprowadza do a + bi @param {any} b @param {any} ast @param {CVal} z */
    function pushNumber(b, ast, z) {
        if (!isPlain(ast)) {
            b.krok({ etap: 0, co: 'Liczba', po: { zapis: 'z = ' + showAst(ast) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            pushInner(b, ast);
        }
        b.krok({ etap: 0, co: isPlain(ast) ? 'Liczba' : 'Liczba w postaci a + bi', po: { zapis: 'z' + eqOf(z) + fmtComplex(z) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
    }
    /** składnik sumy: nawias tylko przy minusie i przy dwóch wyrazach @param {CVal} v */
    function addend(v) { var t = fmtComplex(v); return /^−| [+−] /.test(t) ? '(' + t + ')' : t; }
    /** „1/i = −i” dla każdej części, która nie jest jeszcze postacią a + bi @param {any} b @param {any[]} parts @param {number} etap */
    function pushParts(b, parts, etap) {
        var todo = parts.filter(function (n) { return !isPlain(n); });
        if (!todo.length) return;
        /** @type {any[]} */ var jak = [].concat.apply([], /** @type {any} */ (todo.map(innerSteps)));
        b.krok(Object.assign({
            etap: etap, co: todo.length > 1 ? 'Liczę każdą część osobno' : 'Najpierw upraszczam jedną część',
            po: { zapis: todo.map(function (n) { var v = evalAstExact(n); return showAst(n) + eqOf(v) + '⟦' + fmtComplex(v) + '⟧'; }).join('\n') },
            relacja: ':', reguła: 'zesp-dzialania',
            dlaczego: 'Każdą część sprowadzam do postaci $a+bi$, bo tylko takie liczby łatwo złożyć w całość.',
        }, jak.length ? { zmiana: { jak: jak } } : {}));
    }

    /** drzewo z powrotem na zapis, np. składnik „(2 + i)^2” @param {any} n @returns {string} */
    function showAst(n) {
        /** @param {any} x @param {boolean} tight */
        var wrap = function (x, tight) {
            var t = showAst(x);
            return x.k === 'add' || x.k === 'sub' || x.k === 'neg' || (tight && (x.k === 'mul' || x.k === 'div' || (x.k === 'num' && !rIsInt(x.v)) || x.k === 'pow')) ? '(' + t + ')' : t;
        };
        if (n.k === 'num') return qsFmt(qsFromRat(n.v));
        if (n.k === 'const') return n.v === 'pi' ? 'π' : n.v;
        if (n.k === 'var') return n.v;
        if (n.k === 'neg') return '−' + wrap(n.a, false);
        if (n.k === 'add') return showAst(n.a) + ' + ' + (n.b.k === 'neg' ? '(' + showAst(n.b) + ')' : showAst(n.b));
        if (n.k === 'sub') return showAst(n.a) + ' − ' + wrap(n.b, false);
        if (n.k === 'mul') return n.a.k === 'num' && rIsInt(n.a.v) && n.b.k === 'var' ? showAst(n.a) + n.b.v : wrap(n.a, false) + ' · ' + wrap(n.b, n.b.k === 'div');
        if (n.k === 'div') return wrap(n.a, true) + '/' + wrap(n.b, true);
        if (n.k === 'pow') return wrap(n.a, true) + '^' + (n.b.k === 'num' && rIsInt(n.b.v) && n.b.v.n >= 0n ? showAst(n.b) : '(' + showAst(n.b) + ')');
        if (n.k === 'sqrt') return '√(' + showAst(n.a) + ')';
        if (n.k === 'abs') return '|' + showAst(n.a) + '|';
        if (n.k === 'cfn') return (n.v === 're' ? 'Re' : n.v === 'im' ? 'Im' : n.v) + '(' + showAst(n.a) + ')';
        if (n.k === 'fn') return (n.f === 'tan' ? 'tg' : n.f) + '(' + showAst(n.a) + ')';
        throw new (/** @type {any} */ (NotSupported))();
    }

    /** r · e^(a + iφ) → „r · e^a · (cos(φ) + i · sin(φ))”; '' gdy wykładnika nie da się tak rozpisać @param {any} ast @returns {string} */
    function eulerForm(ast) {
        var isE = function (/** @type {any} */ n) { return n.k === 'pow' && n.a.k === 'const' && n.a.v === 'e'; };
        var p = isE(ast) ? ast : isE(ast.b) ? ast.b : ast.a, k = p === ast ? null : p === ast.b ? ast.a : ast.b;
        var mult = imagPiMultipleOf(p.b), phi = '', grow = '';
        if (mult) phi = fmtPiMult(mult);
        else {
            /** @type {CVal} */ var v = evalAstExact(p.b);
            if (!v.exact || !v.re || !v.im || qsIsZero(v.im)) return '';
            phi = qsFmt(v.im) + ' rad';
            if (!qsIsZero(v.re)) grow = 'e^(' + qsFmt(v.re) + ') · ';
        }
        var body = 'cos(' + phi + ') + i · sin(' + phi + ')', front = (k ? fmtComplexParen(evalAstExact(k)) + ' · ' : '') + grow;
        return front ? front + '(' + body + ')' : body;
    }

    /** czy czynnik przed e^(iφ) jest już zaokrąglony: e^i · e^(iπ/3) @param {any} ast */
    function roundedFactor(ast) {
        if (ast.k !== 'mul') return false;
        var second = ast.b.k === 'pow' && ast.b.a.k === 'const' && ast.b.a.v === 'e';
        return !evalAstExact(second ? ast.a : ast.b).exact;
    }
    /** kąt przez arcus tangens, gdy nie jest znaną wielokrotnością π: „π − arctg(4/3)”; '' gdy współrzędne nie są dokładne
     * @param {CVal} z @param {ArgVal} arg @returns {string} */
    function atanForm(z, arg) {
        if (arg.exact || !z.exact || !z.re || !z.im) return '';
        var q = qsDiv(z.im, z.re);
        if (!q) return '';
        var t = 'arctg(' + qsFmt(qsNum(q) < 0 ? qsNeg(q) : q) + ')';
        return z.reN > 0 ? (z.imN > 0 ? t : '−' + t) : (z.imN > 0 ? 'π − ' + t : t + ' − π');
    }
    /** „arg(3 + 4i) = arctg(4/3) ≈ 0,9273” @param {CVal} z @param {ArgVal} arg */
    function argLine(z, arg) {
        var t = atanForm(z, arg);
        return 'arg(' + fmtComplex(z) + ')' + (t ? ' = ' + t : '') + (arg.exact ? ' = ' : ' ≈ ') + fmtAngleRad(arg);
    }

    // ── Solvery zadań (z krokami w solution-model.js) ────────

    /** Formatuje węzeł AST z powrotem na czytelny zapis (do kroku „Wyrażenie”).
     * @param {string} src @returns {string} */
    function cleanExprDisplay(src) {
        return String(src).trim().replace(/-/g, '−').replace(/\*/g, ' · ').replace(/\s+/g, ' ').replace(/\s*=\s*$/, '');
    }

    /** @param {string} src @returns {any} */
    function solveReIm(src, kind) {
        var ev = evalComplex(src);
        var z = ev.val;
        var zStr = fmtComplex(z);
        var isRe = kind === 're';
        var partQS = isRe ? z.re : z.im;
        var partN = isRe ? z.reN : z.imN;
        var outStr = z.exact && partQS ? qsFmt(partQS) : fmtFloat(partN);
        var fnName = isRe ? 'Re' : 'Im';
        var m = makeMethod({
            id: 'zesp-' + kind, nazwa: isRe ? 'Część rzeczywista' : 'Część urojona',
            opis: 'Odczyt z postaci algebraicznej a + bi', polecany: true,
            plan: ['Postać algebraiczna', 'Odczyt wyniku'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: fnName + '(' + (isPlain(ev.ast) ? zStr : showAst(ev.ast)) + ')' }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            pushInner(b, ev.ast);
            b.krok({
                etap: 1,
                co: isRe ? 'Odczytuję część rzeczywistą' : 'Odczytuję część urojoną',
                po: { zapis: '⟦' + fnName + '(' + zStr + ')' + eqOf(z) + outStr + '⟧' },
                relacja: ':', reguła: 'zesp-dzialania',
                dlaczego: isRe
                    ? 'W postaci $a+bi$ część rzeczywista to liczba $a$ bez jednostki urojonej $i$.'
                    : 'W postaci $a+bi$ część urojona to liczba $b$ stojąca przy $i$, bez samej litery $i$.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return markExact(finish('Liczby zespolone', fnName + '(' + cleanExprDisplay(src) + ')', outStr, [m.sposob], partN), z.exact);
    }

    /** @param {string} src @returns {any} */
    function solveConj(src) {
        var ev = evalComplex(src);
        var z = ev.val;
        var zStr = fmtComplex(z);
        var cj = cConj(z);
        var outStr = fmtComplex(cj);
        var approx = cIsReal(cj) ? cj.reN : null;
        var m = makeMethod({
            id: 'zesp-sprzezenie', nazwa: 'Sprzężenie', opis: 'Zmiana znaku przy części urojonej', polecany: true,
            plan: ['Liczba zespolona', 'Zmiana znaku przy i'],
        }, function (b) {
            pushNumber(b, ev.ast, z);
            b.krok({
                etap: 1, co: 'Zmieniam znak części urojonej',
                po: { zapis: '⟦conj(' + zStr + ') = ' + outStr + '⟧' },
                relacja: ':', reguła: 'zesp-sprzezenie',
                dlaczego: 'Część rzeczywista zostaje bez zmian, a przy części urojonej odwracamy znak.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return markExact(finish('Liczby zespolone', 'sprzężenie ' + cleanExprDisplay(src), outStr, [m.sposob], approx), z.exact);
    }

    /** @param {string} src @returns {any} */
    function solveModulus(src) {
        var ev = evalComplex(src);
        var z = ev.val;
        var zStr = fmtComplex(z);
        var abs = cAbsExact(z);
        var outStr = fmtAbs(abs);
        var aStr = z.exact && z.re ? qsFmt(z.re) : fmtFloat(z.reN);
        var bStr = z.exact && z.im ? qsFmt(z.im) : fmtFloat(z.imN);
        var sqWrap = function (/** @type {string} */ s) { return s.charAt(0) === '−' || s.indexOf('/') >= 0 || s.indexOf('√') >= 0 || s.indexOf(' ') >= 0 ? '(' + s + ')' : s; };
        var sumSq = '';
        if (z.exact && z.re && z.im) {
            var a2 = qsMul(z.re, z.re), b2 = qsMul(z.im, z.im);
            var sm = a2 && b2 ? qsAdd(a2, b2) : null;
            if (a2 && b2 && sm) sumSq = ' = √(' + qsFmt(a2) + ' + ' + qsFmt(b2) + ') = √(' + qsFmt(sm) + ')';
        }
        var m = makeMethod({
            id: 'zesp-modul', nazwa: 'Moduł ze wzoru', opis: 'Pierwiastek z sumy kwadratów a² + b²', polecany: true,
            plan: ['Część rzeczywista i urojona', 'Obliczenie modułu'],
        }, function (b) {
            pushNumber(b, ev.ast, z);
            b.krok({
                etap: 1, co: 'Liczę moduł liczby zespolonej',
                po: { zapis: '⟦|' + zStr + '| = √(' + sqWrap(aStr) + '² + ' + sqWrap(bStr) + '²)⟧' + sumSq + absEq(abs) + outStr },
                relacja: ':', reguła: 'zesp-modul',
                dlaczego: 'Moduł to odległość punktu $(a,b)$ od początku układu, stąd twierdzenie Pitagorasa.',
            });
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return markExact(finish('Liczby zespolone', '|' + cleanExprDisplay(src) + '|', outStr, [m.sposob], abs.num), !!abs.qs && z.exact);
    }

    /** @param {string} src @returns {any} */
    function solveArgument(src) {
        var ev = evalComplex(src);
        var z = ev.val;
        var abs = cAbsExact(z);
        var arg = cArgExact(z);
        var zStr = fmtComplex(z);
        var rStr = fmtAbs(abs);
        var phiStr = fmtAngleRad(arg);
        var outStr = fmtArgResult(arg);
        var aStr = z.exact && z.re ? qsFmt(z.re) : fmtFloat(z.reN);
        var bStr = z.exact && z.im ? qsFmt(z.im) : fmtFloat(z.imN);
        var cosExact = z.exact && z.re && abs.qs ? qsDiv(z.re, abs.qs) : null;
        var sinExact = z.exact && z.im && abs.qs ? qsDiv(z.im, abs.qs) : null;
        var cosStr = cosExact ? qsFmt(cosExact) : fmtFloat(z.reN / abs.num);
        var sinStr = sinExact ? qsFmt(sinExact) : fmtFloat(z.imN / abs.num);
        var m = makeMethod({
            id: 'zesp-argument', nazwa: 'Argument główny', opis: 'Moduł, układ cos φ i sin φ oraz ćwiartka', polecany: true,
            plan: ['Moduł', 'Kąt i ćwiartka', 'Wynik'],
        }, function (b) {
            pushNumber(b, ev.ast, z);
            b.krok({
                etap: 0, co: 'Liczę moduł liczby zespolonej',
                po: { zapis: '⟦r = |' + zStr + '|' + absEq(abs) + rStr + '⟧' },
                relacja: ':', reguła: 'zesp-modul',
                dlaczego: 'Potrzebujemy modułu $r$, żeby podzielić przez niego $a$ i $b$.',
            });
            var argEq = arg.exact ? ' = ' : ' ≈ ';
            // „1/√2 = √2/2”, ale bez „3/5 = 3/5”
            var par = function (/** @type {string} */ t) { return /[ /·]|\d√/.test(t) ? '(' + t + ')' : t; };
            var over = function (/** @type {string} */ top, /** @type {string} */ val) { var q = par(top) + '/' + par(rStr); return q === val ? q : q + (cosExact && sinExact ? ' = ' : ' ≈ ') + val; };
            b.krok({
                etap: 1, co: 'Wyznaczam argument główny',
                po: { zapis: '⟦cos(φ) = ' + over(aStr, cosStr) + ',  sin(φ) = ' + over(bStr, sinStr) + '⟧\nφ' + (atanForm(z, arg) ? ' = ' + atanForm(z, arg) : '') + argEq + phiStr },
                relacja: ':', reguła: 'zesp-argument',
                dlaczego: 'Punkt leży ' + arg.quadrant + ', więc z układu wyznaczamy kąt w przedziale $(-\\pi, \\pi]$.',
            });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: argLine(z, arg) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return markExact(finish('Liczby zespolone', 'arg(' + cleanExprDisplay(src) + ')', outStr, [m.sposob], arg.rad), arg.exact);
    }

    /** @param {string} src @param {'trig' | 'exp'} kind @returns {any} */
    function solvePolarForm(src, kind) {
        var ev = evalComplex(src);
        var z = ev.val;
        var abs = cAbsExact(z);
        var arg = cArgExact(z);
        var zStr = fmtComplex(z);
        var rStr = fmtAbs(abs);
        var phiStr = fmtAngleRad(arg);
        var trigStr = fmtTrigForm(abs, arg);
        var expStr = fmtExpForm(abs, arg);
        var outStr = kind === 'trig' ? trigStr : expStr;
        var m = makeMethod({
            id: 'zesp-' + kind, nazwa: kind === 'trig' ? 'Postać trygonometryczna' : 'Postać wykładnicza',
            opis: 'Moduł r, argument φ i podstawienie do wzoru', polecany: true,
            plan: ['Moduł', 'Argument', 'Zapis postaci'],
        }, function (b) {
            pushNumber(b, ev.ast, z);
            b.krok({
                etap: 0, co: 'Liczę moduł liczby zespolonej',
                po: { zapis: '⟦r = |' + zStr + '|' + absEq(abs) + rStr + '⟧' },
                relacja: ':', reguła: 'zesp-modul',
                dlaczego: 'Moduł $r$ stoi przed nawiasem w postaci trygonometrycznej i przed $e$ w wykładniczej.',
            });
            b.krok({
                etap: 1, co: 'Wyznaczam argument główny',
                po: { zapis: '⟦φ = ' + argLine(z, arg) + '⟧' },
                relacja: ':', reguła: 'zesp-argument',
                dlaczego: 'Liczba leży ' + arg.quadrant + ', co wyznacza jednoznacznie kąt główny $\\varphi$.',
            });
            b.krok({
                etap: 2,
                co: kind === 'trig' ? 'Zapisuję postać trygonometryczną' : 'Zapisuję postać wykładniczą',
                po: { zapis: zStr + (arg.exact && abs.qs ? ' = ' : ' ≈ ') + '⟦' + outStr + '⟧' },
                relacja: ':', reguła: 'zesp-trygonometryczna',
                dlaczego: kind === 'trig'
                    ? 'Wstawiam wyznaczone $r$ i $\\varphi$ do postaci trygonometrycznej.'
                    : 'Korzystam ze wzoru Eulera i wstawiam wyznaczone $r$ oraz $\\varphi$.',
            });
            b.krok({ etap: 2, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        // Niezależna weryfikacja: r·cos φ = Re(z), r·sin φ = Im(z)
        if (!cClose(cFromNum(abs.num * Math.cos(arg.rad), abs.num * Math.sin(arg.rad)), z, 1e-8)) {
            throw new (/** @type {any} */ (NotSupported))();
        }
        return markExact(finish('Liczby zespolone', (kind === 'trig' ? 'postać trygonometryczna ' : 'postać wykładnicza ') + cleanExprDisplay(src), outStr, [m.sposob], null), arg.exact && !!abs.qs);
    }

    /** @param {string} src @param {number} n @returns {any} */
    function solveRoots(src, n) {
        var ev = evalComplex(src);
        var z = ev.val;
        var zStr = fmtComplex(z);
        var info = complexRoots(z, n);
        var outStr = info.roots.map(function (w, k) { return 'w' + AST.sub_(k) + eqOf(w) + fmtComplex(w); }).join(', ');

        if (cIsZero(z)) {
            var mz = makeMethod({
                id: 'zesp-pierwiastki-0', nazwa: 'Pierwiastek z zera', opis: 'Jedynym pierwiastkiem jest 0', polecany: true,
                plan: ['Wynik'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wynik', po: { zapis: 'w₀ = 0' }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: 'w₀ = 0' });
            });
            var rz = finish('Liczby zespolone', 'pierwiastki ' + n + ' stopnia z 0', 'w₀ = 0', [mz.sposob], 0);
            /** @type {any} */ (rz)._roots = info.roots;
            return rz;
        }

        if (info.algebraicPair && n === 2 && info.abs.qs && z.re && z.im) {
            var rS = qsFmt(info.abs.qs);
            var aS = qsFmt(z.re), bS = qsFmt(z.im);
            var w0 = info.roots[0], w1 = info.roots[1];
            var u2 = rDiv(rAdd(info.abs.qs.p, z.re.p), R(2));
            var v2 = rDiv(rSub(info.abs.qs.p, z.re.p), R(2));
            var mAlg = makeMethod({
                id: 'zesp-pierwiastki-alg', nazwa: 'Metoda algebraiczna',
                opis: 'Układ dla x + yi przy (x + yi)² = z', polecany: true,
                plan: ['Moduł', 'Części x i y', 'Oba pierwiastki'],
            }, function (b) {
                pushNumber(b, ev.ast, z);
                b.krok({
                    etap: 0, co: 'Liczę moduł liczby zespolonej',
                    po: { zapis: '⟦r = |' + zStr + '| = ' + rS + '⟧' },
                    relacja: ':', reguła: 'zesp-modul',
                    dlaczego: 'Moduł $r=|z|$ daje sumę $x^{2}+y^{2}=r$, co od razu rozdziela $x^{2}$ i $y^{2}$.',
                });
                b.krok({
                    etap: 1, co: 'Wyznaczam pierwiastki kwadratowe',
                    po: { zapis: '⟦x² = (' + rS + ' + ' + aS + ')/2 = ' + qsFmt(qsFromRat(u2)) + ',  y² = (' + rS + ' − ' + aS + ')/2 = ' + qsFmt(qsFromRat(v2)) + '⟧' },
                    relacja: ':', reguła: 'zesp-pierwiastki',
                    dlaczego: 'Z porównania $(x+yi)^{2}=a+bi$ i $x^{2}+y^{2}=r$ wyznaczamy $x^{2}$ i $y^{2}$, a znak $xy$ daje $b=' + bS.replace('−', '-') + '$.',
                });
                b.krok({
                    etap: 2, co: 'Sprawdzam pierwiastki przez podniesienie do potęgi',
                    po: { zapis: '(' + fmtComplex(w0) + ')² = ' + zStr + ' ✓,  (' + fmtComplex(w1) + ')² = ' + zStr + ' ✓' },
                    relacja: ':', reguła: 'sprawdzenie',
                    dlaczego: 'Kwadrat każdego wyznaczonego pierwiastka musi odtworzyć wyjściową liczbę $z$.',
                });
                b.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: info.roots.map(function (w, k) { return 'w' + AST.sub_(k) + eqOf(w) + fmtComplex(w); }).join('\n') }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: outStr });
            });
            var resAlg = finish('Liczby zespolone', 'pierwiastki kwadratowe z ' + cleanExprDisplay(src), outStr, [mAlg.sposob], null);
            /** @type {any} */ (resAlg)._roots = info.roots;
            return resAlg;
        }

        var arg = /** @type {ArgVal} */ (info.arg);
        var rStr = fmtAbs(info.abs);
        var phiStr = fmtAngleRad(arg);
        var rhoStr = info.rhoQS ? qsFmt(info.rhoQS) : fmtFloat(info.rhoN);
        var mDM = makeMethod({
            id: 'zesp-pierwiastki', nazwa: 'Wzór de Moivre’a',
            opis: 'Moduł, argument i n pierwiastków dla k = 0, …, n − 1', polecany: true,
            plan: ['Moduł i argument', 'Wzór na pierwiastki', 'Sprawdzenie i wynik'],
        }, function (b) {
            pushNumber(b, ev.ast, z);
            b.krok({
                etap: 0, co: 'Liczę moduł liczby zespolonej',
                po: { zapis: '⟦r = |' + zStr + '|' + absEq(info.abs) + rStr + '⟧' },
                relacja: ':', reguła: 'zesp-modul',
                dlaczego: 'Każdy z pierwiastków ma ten sam moduł równy pierwiastkowi stopnia $' + n + '$ z $r$.',
            });
            b.krok({
                etap: 0, co: 'Wyznaczam argument główny',
                po: { zapis: '⟦φ = ' + argLine(z, arg) + '⟧' },
                relacja: ':', reguła: 'zesp-argument',
                dlaczego: 'Kąt początkowy $\\varphi$ dzielimy przez $' + n + '$, a kolejne pierwiastki leżą co $\\frac{2\\pi}{' + n + '}$.',
            });
            var lines = info.roots.map(function (w, k) {
                var angK = info.angles[k] ? fmtPiMult(/** @type {Rat} */ (info.angles[k])) : fmtFloat(info.radAngles[k]) + ' rad';
                var rPref = rhoStr === '1' ? '' : rhoStr + ' · ';
                return 'w' + AST.sub_(k) + (info.rhoQS && info.angles[k] ? ' = ' : ' ≈ ') + rPref + '(cos(' + angK + ') + i · sin(' + angK + '))' + (w.exact ? ' = ' : ' ≈ ') + '⟦' + fmtComplex(w) + '⟧';
            });
            b.krok({
                etap: 1, co: 'Wyznaczam pierwiastki ze wzoru de Moivre’a',
                po: { zapis: lines.join('\n') },
                relacja: ':', reguła: 'zesp-pierwiastki',
                dlaczego: 'Dla kolejnych $k=0,\\ldots,' + (n - 1) + '$ wstawiam kąty do wzoru na pierwiastki i wyliczam cosinus oraz sinus.',
            });
            var checkLine = info.roots.map(function (w) {
                return (w.exact ? fmtComplexParen(w) : '(' + fmtComplex(w, 6) + ')') + AST.sup(n) + eqOf(w) + zStr + ' ✓';
            }).join('\n');
            b.krok({
                etap: 2, co: 'Sprawdzam pierwiastki przez podniesienie do potęgi',
                po: { zapis: checkLine },
                relacja: ':', reguła: 'sprawdzenie',
                dlaczego: 'Podniesienie każdego pierwiastka do potęgi $' + n + '$ odtwarza wyjściową liczbę $z$.',
            });
            b.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: info.roots.map(function (w, k) { return 'w' + AST.sub_(k) + eqOf(w) + fmtComplex(w); }).join('\n') }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        var res = finish('Liczby zespolone', 'pierwiastki ' + n + ' stopnia z ' + cleanExprDisplay(src), outStr, [mDM.sposob], null);
        /** @type {any} */ (res)._roots = info.roots;
        return res;
    }

    /** Główny solver wyrażeń algebraicznych, dzielenia, potęg i^n oraz de Moivre'a.
     * @param {string} src @param {{ preferDeMoivre?: boolean }} [opts] @returns {any} */
    function solveArith(src, opts) {
        opts = opts || {};
        var ev = evalComplex(src);
        var ast = ev.ast, z = ev.val;
        var outStr = fmtComplex(z);
        var approx = cIsReal(z) ? z.reN : null;
        var exprStr = cleanExprDisplay(src);

        // Przypadek 1: potęga i^n
        if (ast.k === 'pow' && ast.a.k === 'var' && ast.a.v === 'i') {
            var expV = evalAstExact(ast.b);
            if (cIsReal(expV) && Math.abs(expV.reN - Math.round(expV.reN)) < 1e-12) {
                var n = Math.round(expV.reN);
                var rem = ((n % 4) + 4) % 4;
                var q = Math.floor(n / 4);
                var powLabel = 'i^(' + String(n).replace('-', '−') + ')';
                var mI = makeMethod({
                    id: 'zesp-potega-i', nazwa: 'Cykl potęg i', opis: 'Reszta wykładnika z dzielenia przez 4', polecany: true,
                    plan: ['Podział wykładnika przez 4', 'Wynik'],
                }, function (b) {
                    b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: powLabel }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                    b.krok({
                        etap: 0, co: 'Korzystam z cykliczności potęg i',
                        po: { zapis: q === 0 ? 'i^' + n + ' = ⟦' + (n > 1 ? (n === 2 ? 'i²' : 'i² · i') + ' = ' : '') + outStr + '⟧' : powLabel + ' = ⟦i^(' + (4 * q >= 0 ? '4 · ' + q : '4 · (' + q + ')').replace(/-/g, '−') + ' + ' + rem + ') = i^(' + rem + ')⟧' + (rem > 1 ? ' = ' + (rem === 2 ? 'i²' : 'i² · i') : '') + ' = ' + outStr },
                        relacja: ':', reguła: 'zesp-jednostka',
                        dlaczego: q === 0 ? 'Wystarczy pamiętać, że $i^{2}=-1$, a potęga zerowa każdej liczby to $1$.' : 'Potęgi jednostki urojonej powtarzają się co 4, bo $i^{4}=1$. Zostaje reszta $' + rem + '$.',
                    });
                    b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                    b.wynik({ zapis: outStr });
                });
                return finish('Liczby zespolone', exprStr, outStr, [mI.sposob], approx);
            }
        }

        // Przypadek 2: dzielenie a / b (mnożenie przez sprzężenie mianownika)
        if (ast.k === 'div') {
            var numV = evalAstExact(ast.a), denV = evalAstExact(ast.b);
            if (!cIsReal(denV)) {
                var cj = cConj(denV);
                var topProd = cMul(numV, cj);
                var den2 = cMul(denV, cj);
                var numS = fmtComplexParen(numV), denS = fmtComplexParen(denV), cjS = fmtComplexParen(cj);
                var mDiv = makeMethod({
                    id: 'zesp-dzielenie', nazwa: 'Mnożenie przez sprzężenie',
                    opis: 'Usunięcie jednostki urojonej z mianownika', polecany: true,
                    plan: ['Sprzężenie mianownika', 'Wymnożenie i uproszczenie'],
                }, function (b) {
                    b.krok({ etap: 0, co: 'Działanie', po: { zapis: isPlain(ast.a) && isPlain(ast.b) ? numS + '/' + denS : showAst(ast) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                    pushParts(b, [ast.a, ast.b], 0);
                    b.krok({
                        etap: 0, co: 'Mnożę licznik i mianownik przez sprzężenie mianownika',
                        po: { zapis: numS + '/' + denS + ' = ⟦(' + numS + ' · ' + cjS + ')/(' + denS + ' · ' + cjS + ')⟧' },
                        relacja: ':', reguła: 'zesp-dzielenie',
                        dlaczego: 'Iloczyn liczby przez jej sprzężenie usuwa $i$ z mianownika i daje liczbę rzeczywistą.',
                    });
                    var one = numS === '1' ? ' · ' : '';
                    b.krok({
                        etap: 1, co: 'Wymnażam licznik',
                        po: { zapis: one ? '1 · ' + cjS + ' = ⟦' + fmtComplex(topProd) + '⟧' : productLine(numV, cj, topProd) },
                        relacja: ':', reguła: 'zesp-dzialania',
                        dlaczego: one ? 'Mnożenie przez $1$ niczego nie zmienia, więc w liczniku zostaje samo sprzężenie.' : 'Każdy składnik mnożę przez każdy, a potem zamieniam $i^{2}$ na $-1$ i zbieram wyrazy podobne.',
                    });
                    b.krok({
                        etap: 1, co: 'Wymnażam mianownik',
                        po: { zapis: conjProductLine(denV, cj, den2) },
                        relacja: ':', reguła: 'zesp-sprzezenie',
                        dlaczego: denV.exact && denV.re && qsIsZero(denV.re) ? 'Wstawiam $i^{2}=-1$, więc z mianownika znika $i$.' : 'To różnica kwadratów, a $-i^{2}=1$, więc z mianownika znika $i$.',
                    });
                    if (fmtComplex(den2) !== '1') b.krok({
                        etap: 1, co: 'Dzielę obie części przez mianownik',
                        po: { zapis: '(' + fmtComplex(topProd) + ')/' + (/[ /]/.test(fmtComplex(den2)) ? '(' + fmtComplex(den2) + ')' : fmtComplex(den2)) + eqOf(z) + '⟦' + outStr + '⟧' },
                        relacja: ':', reguła: 'zesp-dzielenie',
                        dlaczego: 'Osobno dzielę część rzeczywistą i osobno część przy $i$.',
                    });
                    b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                    b.wynik({ zapis: outStr });
                });
                return markExact(finish('Liczby zespolone', exprStr, outStr, [mDiv.sposob], approx), z.exact);
            }
        }

        // Przypadek 3: potęga (a + bi)^n (wzór de Moivre'a + opcjonalnie algebraicznie)
        if (ast.k === 'pow' && !(ast.a.k === 'const' && ast.a.v === 'e')) {
            var baseV = evalAstExact(ast.a), expVal = evalAstExact(ast.b);
            if (!cIsZero(baseV) && !cIsReal(baseV) && cIsReal(expVal) && Math.abs(expVal.reN - Math.round(expVal.reN)) < 1e-12) {
                var nExp = Math.round(expVal.reN);
                var absB = cAbsExact(baseV), argB = cArgExact(baseV);
                var baseS = fmtComplex(baseV), baseP = fmtComplexParen(baseV);
                var rB = fmtAbs(absB), phiB = fmtAngleRad(argB);
                var rnVal = absB.qs ? AST.qsPow(absB.qs, nExp) : null;
                var rnStr = rnVal ? qsFmt(rnVal) : fmtFloat(Math.pow(absB.num, nExp));
                var nPhiStr = argB.exact && argB.piMult ? fmtPiMult(rMul(argB.piMult, R(nExp))) : fmtFloat(nExp * argB.rad);
                /** @type {Sposob[]} */ var sposoby = [];
                var useDMFirst = opts.preferDeMoivre || Math.abs(nExp) >= 3 || nExp < 0;
                if (argB.exact || opts.preferDeMoivre || Math.abs(nExp) >= 3) {
                    var mDeMoivre = makeMethod({
                        id: 'zesp-de-moivre', nazwa: 'Wzór de Moivre’a',
                        opis: 'Postać trygonometryczna i podniesienie modułu oraz zwielokrotnienie kąta',
                        polecany: useDMFirst,
                        plan: ['Moduł i argument', 'Wzór de Moivre’a', 'Wynik'],
                    }, function (b) {
                        b.krok({ etap: 0, co: 'Działanie', po: { zapis: isPlain(ast.a) ? baseP + '^(' + String(nExp).replace('-', '−') + ')' : showAst(ast) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                        pushParts(b, [ast.a], 0);
                        b.krok({
                            etap: 0, co: 'Liczę moduł liczby zespolonej',
                            po: { zapis: '⟦r = |' + baseS + '|' + absEq(absB) + rB + '⟧' },
                            relacja: ':', reguła: 'zesp-modul',
                            dlaczego: 'Do wzoru de Moivre’a potrzebujemy modułu $r$ podstawy.',
                        });
                        b.krok({
                            etap: 0, co: 'Wyznaczam argument główny',
                            po: { zapis: '⟦φ = ' + argLine(baseV, argB) + '⟧' },
                            relacja: ':', reguła: 'zesp-argument',
                            dlaczego: 'Podstawa leży ' + argB.quadrant + ', stąd kąt główny $\\varphi$.',
                        });
                        var nS = String(nExp).replace('-', '−'), nP = nExp < 0 ? '(' + nS + ')' : nS;
                        var phiE = atanForm(baseV, argB) || phiB; // arctg(2) zamiast zaokrąglonego 1,1071
                        var phiP = /[ −]/.test(phiE) ? '(' + phiE + ')' : phiE, angR = phiE !== phiB || argB.exact ? '' : ' rad', rP = /^\d+$/.test(rB) ? rB : '(' + rB + ')';
                        // kąt po odjęciu pełnych obrotów: 5π/2 = 2π + π/2
                        var full = argB.exact && argB.piMult ? rMul(argB.piMult, R(nExp)) : null;
                        var turns = full ? Math.ceil(rToNum(full) / 2 - 0.5) : 0;
                        var rest = full ? rSub(full, R(2 * turns)) : null;
                        var rad = argB.exact ? '' : ' rad', restS = rest ? fmtPiMult(rest) : nPhiStr + rad;
                        var vals = rest ? exactTrig(rest) : null;
                        var eqA = argB.exact ? ' = ' : ' ≈ ', rEqS = rnVal ? ' = ' : ' ≈ ';
                        b.krok({
                            etap: 1, co: 'Stosuję wzór de Moivre’a',
                            po: { zapis: baseP + '^(' + nS + ')' + (!angR && absB.qs ? ' = ' : ' ≈ ') + '⟦' + rP + '^(' + nS + ') · (cos(' + nP + ' · ' + phiP + angR + ') + i · sin(' + nP + ' · ' + phiP + angR + '))⟧' },
                            relacja: ':', reguła: 'zesp-de-moivre',
                            dlaczego: 'Moduł podnosimy do potęgi $' + nExp + '$, a kąt mnożymy przez $' + nExp + '$.',
                        });
                        b.krok({
                            etap: 1, co: 'Liczę potęgę modułu i nowy kąt',
                            po: { zapis: rP + '^(' + nS + ')' + rEqS + '⟦' + rnStr + '⟧\n' + nP + ' · ' + phiP + eqA + '⟦' + nPhiStr + '⟧' + (rest && turns ? ' = ' + joinTerms([fmtPiMult(R(2 * turns)), restS]) : '') },
                            relacja: ':', reguła: 'zesp-de-moivre',
                            dlaczego: turns ? 'Pełne obroty o $2\\pi$ nie zmieniają cosinusa ani sinusa, więc zostaje sama reszta kąta.' : 'Potęgę modułu i iloczyn kąta liczę osobno, żeby potem wstawić gotowe liczby.',
                        });
                        b.krok({
                            etap: 2, co: 'Wstawiam wartości cosinusa i sinusa',
                            po: { zapis: (vals ? 'cos(' + restS + ') = ' + qsFmt(vals.cos) + ',  sin(' + restS + ') = ' + qsFmt(vals.sin)
                                : 'cos(' + restS + ') ≈ ' + fmtFloat(Math.cos(nExp * argB.rad)) + ',  sin(' + restS + ') ≈ ' + fmtFloat(Math.sin(nExp * argB.rad)))
                                + '\n' + rnStr + ' · (cos(' + restS + ') + i · sin(' + restS + '))' + (vals && z.exact ? ' = ' : ' ≈ ') + '⟦' + outStr + '⟧' },
                            relacja: ':', reguła: 'zesp-trygonometryczna',
                            dlaczego: 'Odczytuję obie wartości, mnożę je przez moduł i wracam do zapisu $a+bi$.',
                        });
                        b.krok({ etap: 2, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                        b.wynik({ zapis: outStr });
                    });
                    sposoby.push(mDeMoivre.sposob);
                }
                if (nExp >= 2 && nExp <= 4) {
                    var mAlgPow = makeMethod({
                        id: 'zesp-potega-alg', nazwa: 'Algebraicznie',
                        opis: 'Kolejne mnożenia w postaci a + bi',
                        polecany: !useDMFirst,
                        plan: ['Wymnażanie potęgi', 'Wynik'],
                    }, function (b) {
                        b.krok({ etap: 0, co: 'Działanie', po: { zapis: isPlain(ast.a) ? baseP + AST.sup(nExp) : showAst(ast) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                        pushParts(b, [ast.a], 0);
                        var acc = baseV;
                        for (var step = 2; step <= nExp; step++) {
                            var prev = acc;
                            acc = cMul(acc, baseV);
                            b.krok({
                                etap: 0, co: 'Wymnażam liczby zespolone',
                                po: { zapis: productLine(prev, baseV, acc) },
                                relacja: ':', reguła: 'zesp-dzialania',
                                dlaczego: 'Wymnażam każdy wyraz przez każdy i podstawiam $i^{2}=-1$.',
                            });
                        }
                        b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                        b.wynik({ zapis: outStr });
                    });
                    sposoby.push(mAlgPow.sposob);
                }
                if (sposoby.length) {
                    if (!sposoby.some(function (s) { return s.polecany; })) sposoby[0].polecany = true;
                    return markExact(finish('Liczby zespolone', exprStr, outStr, sposoby, approx), z.exact);
                }
            }
        }

        // Przypadek 4: e^(i·φ) (wzór Eulera)
        if ((ast.k === 'pow' && ast.a.k === 'const' && ast.a.v === 'e') ||
            (ast.k === 'mul' && ((ast.b.k === 'pow' && ast.b.a.k === 'const' && ast.b.a.v === 'e') || (ast.a.k === 'pow' && ast.a.a.k === 'const' && ast.a.a.v === 'e')))) {
            var mEuler = makeMethod({
                id: 'zesp-euler', nazwa: 'Wzór Eulera',
                opis: 'Przejście z postaci wykładniczej do algebraicznej', polecany: true,
                plan: ['Wzór Eulera', 'Wynik'],
            }, function (b) {
                b.krok({ etap: 0, co: 'Wyrażenie', po: { zapis: exprStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                var mid = eulerForm(ast);
                b.krok({
                    etap: 0, co: 'Stosuję wzór Eulera',
                    po: { zapis: showAst(ast) + (mid ? (roundedFactor(ast) ? ' ≈ ' : ' = ') + '⟦' + mid + '⟧' : eqOf(z) + '⟦' + outStr + '⟧') },
                    relacja: ':', reguła: 'zesp-trygonometryczna',
                    dlaczego: 'Zamieniam $e^{i\\varphi}$ na $\\cos\\varphi+i\\sin\\varphi$.',
                });
                if (mid) b.krok({
                    etap: 1, co: 'Liczę cosinus i sinus',
                    po: { zapis: mid + eqOf(z) + '⟦' + outStr + '⟧' },
                    relacja: ':', reguła: 'zesp-trygonometryczna',
                    dlaczego: z.exact ? 'To kąt z tabeli, więc obie wartości znam dokładnie.' : 'Kąt liczę w radianach, a obie wartości zaokrąglam do czterech miejsc.',
                });
                b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                b.wynik({ zapis: outStr });
            });
            return markExact(finish('Liczby zespolone', exprStr, outStr, [mEuler.sposob], approx), z.exact);
        }

        // Przypadek 5: ogólne działanie algebraiczne (+, −, *, złożone)
        var mGen = makeMethod({
            id: 'zesp-algebra', nazwa: 'Algebraicznie',
            opis: 'Działania w postaci algebraicznej a + bi', polecany: true,
            plan: ['Wyrażenie', 'Obliczenie wyniku'],
        }, function (b) {
            b.krok({ etap: 0, co: 'Działanie', po: { zapis: exprStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            if (ast.k === 'add' || ast.k === 'sub') {
                // 1/i + i^3 − 2 → lista składników; gotowe a + bi zostaje jednym składnikiem
                /** @type {{ n: any, minus: boolean }[]} */ var terms = [];
                (function walk(/** @type {any} */ n) {
                    if ((n.k === 'add' || n.k === 'sub') && (n === ast || !isPlain(n))) { walk(n.a); terms.push({ n: n.b, minus: n.k === 'sub' }); }
                    else terms.push({ n: n, minus: false });
                })(ast);
                pushParts(b, terms.map(function (t) { return t.n; }), 0);
                var onlyAdd = terms.every(function (t) { return !t.minus; }), mixed = !onlyAdd && terms.slice(1).some(function (t) { return !t.minus; });
                b.krok({
                    etap: 1, co: onlyAdd ? 'Dodaję liczby zespolone' : mixed ? 'Dodaję i odejmuję liczby zespolone' : 'Odejmuję liczby zespolone',
                    po: { zapis: terms.map(function (t, k) { return (k ? (t.minus ? ' − ' : ' + ') : '') + addend(evalAstExact(t.n)); }).join('') + eqOf(z) + '⟦' + outStr + '⟧' },
                    relacja: ':', reguła: 'zesp-dzialania',
                    dlaczego: 'Osobno ' + (onlyAdd ? 'dodaję' : mixed ? 'dodaję i odejmuję' : 'odejmuję') + ' części rzeczywiste oraz części urojone.',
                });
            } else if (ast.k === 'mul') {
                pushParts(b, [ast.a, ast.b], 0);
                b.krok({
                    etap: 1, co: 'Wymnażam liczby zespolone',
                    po: { zapis: productLine(evalAstExact(ast.a), evalAstExact(ast.b), z) },
                    relacja: ':', reguła: 'zesp-dzialania',
                    dlaczego: 'Wymnażam każdy składnik przez każdy i zastępuję $i^{2}$ przez $-1$.',
                });
            } else {
                if (ast.a) pushParts(b, [ast.a], 0);
                b.krok({
                    etap: 1, co: 'Upraszczam wyrażenie zespolone',
                    po: { zapis: showAst(ast) + eqOf(z) + '⟦' + outStr + '⟧' },
                    relacja: ':', reguła: 'zesp-dzialania',
                    dlaczego: 'Wykonuję kolejno działania zespolone i redukuję wyrazy z $i^{2}=-1$.',
                });
            }
            b.krok({ etap: 1, co: 'Wynik', po: { zapis: outStr }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            b.wynik({ zapis: outStr });
        });
        return markExact(finish('Liczby zespolone', exprStr, outStr, [mGen.sposob], approx), z.exact);
    }

    // ── Równania kwadratowe (i liniowe) w ℂ ──────────────────
    /** Zbiera współczynniki wielomianu stopnia ≤ 2 w zmiennej v nad ℚ.
     * @param {any} node @param {string} v @returns {[Rat, Rat, Rat] | null} [c0, c1, c2] */
    function quadCoefs(node, v) {
        if (!node) return null;
        if (node.k === 'num') return [node.v, ZERO, ZERO];
        if (node.k === 'var') return node.v === v ? [ZERO, ONE, ZERO] : null;
        if (node.k === 'neg') {
            var a0 = quadCoefs(node.a, v);
            return a0 ? [rNeg(a0[0]), rNeg(a0[1]), rNeg(a0[2])] : null;
        }
        if (node.k === 'add' || node.k === 'sub') {
            var l = quadCoefs(node.a, v), r = quadCoefs(node.b, v);
            if (!l || !r) return null;
            var fn = node.k === 'add' ? rAdd : rSub;
            return [fn(l[0], r[0]), fn(l[1], r[1]), fn(l[2], r[2])];
        }
        if (node.k === 'mul') {
            var lm = quadCoefs(node.a, v), rm = quadCoefs(node.b, v);
            if (!lm || !rm) return null;
            var dL = !rIsZero(lm[2]) ? 2 : !rIsZero(lm[1]) ? 1 : 0;
            var dR = !rIsZero(rm[2]) ? 2 : !rIsZero(rm[1]) ? 1 : 0;
            if (dL + dR > 2) return null;
            return [
                rMul(lm[0], rm[0]),
                rAdd(rMul(lm[0], rm[1]), rMul(lm[1], rm[0])),
                rAdd(rAdd(rMul(lm[0], rm[2]), rMul(lm[1], rm[1])), rMul(lm[2], rm[0])),
            ];
        }
        if (node.k === 'div') {
            var ld = quadCoefs(node.a, v), rd = quadCoefs(node.b, v);
            if (!ld || !rd || !rIsZero(rd[1]) || !rIsZero(rd[2]) || rIsZero(rd[0])) return null;
            return [rDiv(ld[0], rd[0]), rDiv(ld[1], rd[0]), rDiv(ld[2], rd[0])];
        }
        if (node.k === 'pow') {
            var bp = quadCoefs(node.a, v), ep = AST.qsFromAst(node.b);
            if (!bp || !ep || !qsIsInt(ep)) return null;
            var k = Number(ep.p.n);
            if (k === 0) return [ONE, ZERO, ZERO];
            if (k === 1) return bp;
            if (k === 2) return quadCoefs({ k: 'mul', a: node.a, b: node.a }, v);
            return null;
        }
        return null;
    }

    /** @param {string} eqSrc @returns {any} */
    function solveQuadraticInC(eqSrc) {
        var s = normalizeComplexSrc(eqSrc);
        var eqIdx = s.indexOf('=');
        if (eqIdx < 0 || s.indexOf('=', eqIdx + 1) >= 0) throw new (/** @type {any} */ (NotSupported))();
        var lhs = AST.parse(s.slice(0, eqIdx), { calculus: true });
        var rhs = AST.parse(s.slice(eqIdx + 1), { calculus: true });
        var diff = { k: 'sub', a: lhs, b: rhs };
        /** @type {Set<string>} */ var vars = new Set();
        (function walk(/** @type {any} */ n) {
            if (!n || typeof n !== 'object') return;
            if (n.k === 'var') vars.add(n.v);
            walk(n.a); walk(n.b);
        })(diff);
        if (vars.size !== 1) throw new (/** @type {any} */ (NotSupported))();
        var v = Array.from(vars)[0];
        if (v === 'i') throw new (/** @type {any} */ (NotSupported))();
        var coef = quadCoefs(diff, v);
        if (!coef) throw new (/** @type {any} */ (NotSupported))();
        var c = coef[0], b = coef[1], a = coef[2];
        if (rIsZero(a)) throw new (/** @type {any} */ (NotSupported))();

        var delta = rSub(rMul(b, b), rMul(R(4), rMul(a, c)));
        var twoA = rMul(R(2), a);
        var aS = qsFmt(qsFromRat(a)), bS = qsFmt(qsFromRat(b)), cS = qsFmt(qsFromRat(c));
        var dS = qsFmt(qsFromRat(delta));
        var eqDisplay = cleanExprDisplay(eqSrc);
        var aN = rToNum(a), bN = rToNum(b), cN = rToNum(c);
        /** @param {CVal} r */
        var verifyRoot = function (r) {
            var r2 = cMul(r, r);
            var valRe = aN * r2.reN + bN * r.reN + cN;
            var valIm = aN * r2.imN + bN * r.imN;
            if (Math.hypot(valRe, valIm) > 1e-7 * Math.max(1, Math.abs(aN) + Math.abs(bN) + Math.abs(cN))) {
                throw new (/** @type {any} */ (NotSupported))();
            }
        };

        /** @type {CVal[]} */ var roots = [];
        if (delta.n < 0n) {
            var posDelta = rNeg(delta);
            var sqPos = qsSqrt(posDelta);
            if (!sqPos) throw new (/** @type {any} */ (NotSupported))();
            var rePart = qsFromRat(rDiv(rNeg(b), twoA));
            var absTwoA = twoA.n < 0n ? rNeg(twoA) : twoA;
            var imPart = qsDiv(sqPos, qsFromRat(absTwoA));
            if (!imPart) throw new (/** @type {any} */ (NotSupported))();
            var x1 = cFromQS(rePart, qsNeg(imPart));
            var x2 = cFromQS(rePart, imPart);
            verifyRoot(x1); verifyRoot(x2);
            roots = [x1, x2];
            var outStr = v + '₁ = ' + fmtComplex(x1) + ', ' + v + '₂ = ' + fmtComplex(x2);
            var sqDeltaI = fmtImagAbsQS(sqPos);
            var mC = makeMethod({
                id: 'zesp-kwadratowe', nazwa: 'Delta w zbiorze ℂ',
                opis: 'Wyróżnik Δ < 0 i pierwiastek zespolony √Δ = i√(−Δ)', polecany: true,
                plan: ['Współczynniki i delta', 'Pierwiastek zespolony z delty', 'Rozwiązania w ℂ'],
            }, function (builder) {
                builder.krok({ etap: 0, co: 'Równanie', po: { zapis: eqDisplay }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                builder.krok({
                    etap: 0, co: 'Odczytuję współczynniki',
                    po: { zapis: 'a = ' + aS + ', b = ' + bS + ', c = ' + cS },
                    relacja: ':', reguła: 'wspolczynniki-trojmianu',
                    dlaczego: 'Odczytuję współczynniki z postaci ogólnej równania kwadratowego.',
                });
                builder.krok({
                    etap: 0, co: 'Liczę deltę',
                    po: { zapis: '⟦Δ = ' + (b.n < 0n ? '(' + bS + ')' : bS) + '² − 4 · ' + (a.n < 0n ? '(' + aS + ')' : aS) + ' · ' + (c.n < 0n ? '(' + cS + ')' : cS) + '⟧ = ' + dS },
                    relacja: ':', reguła: 'delta',
                    dlaczego: 'Wstawiam $a$, $b$, $c$ do wzoru na wyróżnik.',
                });
                builder.krok({
                    etap: 1, co: 'Liczę pierwiastek z ujemnej delty w ℂ',
                    po: { zapis: 'Δ = ' + dS + ' < 0,  ⟦√Δ = √(' + dS + ') = ' + sqDeltaI + '⟧' },
                    relacja: ':', reguła: 'zesp-kwadratowe',
                    dlaczego: 'W zbiorze $\\mathbb{C}$ istnieje pierwiastek z liczby ujemnej: wyłączam $i=\\sqrt{-1}$.',
                });
                builder.krok({
                    etap: 2, co: 'Wyznaczam rozwiązania zespolone',
                    po: { zapis: (twoA.n < 0n ? [['₁', ' + ', x1], ['₂', ' − ', x2]] : [['₁', ' − ', x1], ['₂', ' + ', x2]]).map(function (/** @type {any[]} */ t) { return v + t[0] + ' = (' + (rIsZero(b) ? (t[1] === ' − ' ? '−' : '') : qsFmt(qsFromRat(rNeg(b))) + t[1]) + sqDeltaI + ')/' + (twoA.n < 0n || !rIsInt(twoA) ? '(' + qsFmt(qsFromRat(twoA)) + ')' : qsFmt(qsFromRat(twoA))) + ' = ⟦' + fmtComplex(t[2]) + '⟧'; }).join('\n') },
                    relacja: ':', reguła: 'zesp-kwadratowe',
                    dlaczego: 'Wstawiam $-b$, $2a$ oraz $i\\sqrt{-\\Delta}$ do wzorów na oba pierwiastki sprzężone.',
                });
                builder.krok({ etap: 2, co: 'Odpowiedź', po: { zapis: v + '₁ = ' + fmtComplex(x1) + '\n' + v + '₂ = ' + fmtComplex(x2) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                builder.wynik({ zapis: outStr });
            });
            return finish('Równanie w ℂ', eqDisplay + ' w ℂ', outStr, [mC.sposob], null);
        }

        if (rIsZero(delta)) {
            var x0 = cFromRat(rDiv(rNeg(b), twoA), ZERO);
            verifyRoot(x0);
            var s0 = v + ' = ' + fmtComplex(x0);
            var m0 = makeMethod({
                id: 'zesp-kwadratowe-0', nazwa: 'Delta w zbiorze ℂ', opis: 'Δ = 0 daje jedno rozwiązanie podwójne', polecany: true,
                plan: ['Delta', 'Rozwiązanie'],
            }, function (builder) {
                builder.krok({ etap: 0, co: 'Równanie', po: { zapis: eqDisplay }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                builder.krok({ etap: 0, co: 'Liczę deltę', po: { zapis: '⟦Δ = 0⟧' }, relacja: ':', reguła: 'delta', dlaczego: 'Wstawiam współczynniki do wzoru na wyróżnik.' });
                builder.krok({ etap: 1, co: 'Liczę jedno rozwiązanie', po: { zapis: '⟦' + s0 + '⟧' }, relacja: ':', reguła: 'wzor-x0', dlaczego: 'Przy zerowej delcie oba wzory dają tę samą liczbę rzeczywistą.' });
                builder.krok({ etap: 1, co: 'Odpowiedź', po: { zapis: s0 }, relacja: ':', stwierdzenie: true, dlaczego: '' });
                builder.wynik({ zapis: s0 });
            });
            return finish('Równanie w ℂ', eqDisplay + ' w ℂ', s0, [m0.sposob], x0.reN);
        }

        // delta > 0
        var sqD = qsSqrt(delta);
        if (!sqD) throw new (/** @type {any} */ (NotSupported))();
        var r1 = qsDiv(qsSub(qsFromRat(rNeg(b)), sqD), qsFromRat(twoA));
        var r2 = qsDiv(qsAdd(qsFromRat(rNeg(b)), sqD), qsFromRat(twoA));
        if (!r1 || !r2) throw new (/** @type {any} */ (NotSupported))();
        var rx1 = cFromQS(qsNum(r1) <= qsNum(r2) ? r1 : r2, qsFromRat(ZERO));
        var rx2 = cFromQS(qsNum(r1) <= qsNum(r2) ? r2 : r1, qsFromRat(ZERO));
        verifyRoot(rx1); verifyRoot(rx2);
        var outR = v + '₁ = ' + fmtComplex(rx1) + ', ' + v + '₂ = ' + fmtComplex(rx2);
        var mR = makeMethod({
            id: 'zesp-kwadratowe-r', nazwa: 'Delta w zbiorze ℂ', opis: 'Δ > 0 daje dwa rozwiązania rzeczywiste (⊂ ℂ)', polecany: true,
            plan: ['Delta', 'Rozwiązania'],
        }, function (builder) {
            builder.krok({ etap: 0, co: 'Równanie', po: { zapis: eqDisplay }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            builder.krok({ etap: 0, co: 'Liczę deltę', po: { zapis: '⟦Δ = ' + dS + '⟧' }, relacja: ':', reguła: 'delta', dlaczego: 'Wstawiam współczynniki do wzoru na wyróżnik.' });
            builder.krok({ etap: 1, co: 'Liczę dwa rozwiązania', po: { zapis: '⟦' + v + '₁ = ' + fmtComplex(rx1) + ',  ' + v + '₂ = ' + fmtComplex(rx2) + '⟧' }, relacja: ':', reguła: 'wzory-x12', dlaczego: 'Delta jest dodatnia, więc oba rozwiązania są liczbami rzeczywistymi.' });
            builder.krok({ etap: 1, co: 'Odpowiedź', po: { zapis: v + '₁ = ' + fmtComplex(rx1) + '\n' + v + '₂ = ' + fmtComplex(rx2) }, relacja: ':', stwierdzenie: true, dlaczego: '' });
            builder.wynik({ zapis: outR });
        });
        return finish('Równanie w ℂ', eqDisplay + ' w ℂ', outR, [mR.sposob], null);
    }

    // ── Detektor (ścisłe rozróżnienie kontekstu zespolonego) ──
    /** @param {string} s @returns {string} */
    function foldPl(s) {
        return String(s || '').toLowerCase()
            .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
            .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/[źż]/g, 'z');
    }

    var KNOWN_FN_RE = /\b(?:sin|cos|tan|tg|cot|ctg|sqrt|abs|exp|ln|pi|Re|re|Im|im|Arg|arg|conj|Conj)\b/g;

    /** Sprawdza, czy RAW (z zachowaniem wielkości liter!) jest czystym wyrażeniem zespolonym z jednostką urojoną `i`.
     * Chroni przed kolizją z chemią (I, Li, Ni, Si), jednostkami (min, dni), polskim spójnikiem „3 i 4”, zmiennymi (x, n).
     * @param {string} raw @returns {boolean} */
    function isPureComplexExpr(raw) {
        var s = String(raw || '').trim().replace(/\s*=\s*$/, '');
        if (!s || s.length > 220) return false;
        // Brak znaków spoza matematyki (strzałki reakcji, równość w środku, nierówności, średnik, suma sigma)
        if (/->|→|←|⇌|⇄|[=<>≤≥;Σσ]|sigma/i.test(s)) return false;
        // Spójnik „3 i 4” (spacja + i + spacja między liczbami) to NIE mnożenie
        if (/\d\s+i\s+\d/.test(s)) return false;
        // Polskie litery w gołym wyrażeniu = nie jest czystym wzorem zespolonym
        if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s)) return false;
        // Usuń znane funkcje matematyczne (z zachowaniem wielkości liter dla ochrony chemii typu Li, Ni, Si, I!)
        var stripped = s.replace(KNOWN_FN_RE, ' ');
        // Wielkie litery (np. I, Li, Ni, Si, Fe, MCMXCIV, PLN, EUR) — natychmiast odrzuć!
        if (/[A-Z]/.test(stripped)) return false;
        // Słowa 2+ znaków z liter (np. min, dni, kg, km, mod) — odrzuć!
        if (/[a-z]{2,}/.test(stripped)) return false;
        // Jakakolwiek pojedyncza litera poza `i` oraz `e` (stała Eulera) — odrzuć!
        var letters = stripped.match(/[a-z]/g) || [];
        if (letters.length === 0) return false;
        var hasI = false;
        for (var k = 0; k < letters.length; k++) {
            if (letters[k] === 'i') hasI = true;
            else if (letters[k] !== 'e') return false;
        }
        return hasI;
    }

    /** Sprawdza czy wyrażenie może być argumentem jawnej komendy zespolonej (np. arg(-5), moduł 3+4i, pierwiastki 3 stopnia z -8).
     * Dopuszczamy czysto liczbowe wyrażenia rzeczywiste ORAZ wyrażenia zespolone z `i` (ale BEZ zmiennych typu x, chemii itp.).
     * @param {string} raw @returns {boolean} */
    function isComplexOrRealConst(raw) {
        var s = String(raw || '').trim();
        if (!s || s.length > 200) return false;
        if (/->|→|←|[=<>≤≥;Σσ]/.test(s)) return false;
        if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(s)) return false;
        var stripped = s.replace(KNOWN_FN_RE, ' ');
        if (/[A-Z]/.test(stripped)) return false;
        if (/[a-z]{2,}/.test(stripped)) return false;
        var letters = stripped.match(/[a-z]/g) || [];
        for (var k = 0; k < letters.length; k++) {
            if (letters[k] !== 'i' && letters[k] !== 'e') return false;
        }
        return true;
    }

    /** Rozpoznaje zapisy stopnia pierwiastka: 2, 3, kwadratowe, sześcienne, trzeciego, czwartego…
     * @param {string} w @returns {number | null} */
    function parseDegreeWord(w) {
        var f = foldPl(w).trim();
        if (/^\d+$/.test(f)) { var n = +f; return n >= 2 && n <= 12 ? n : null; }
        if (/^kwadratow/.test(f) || /^drugi/.test(f)) return 2;
        if (/^szescienn/.test(f) || /^trzeci/.test(f)) return 3;
        if (/^czwart/.test(f)) return 4;
        if (/^piat/.test(f)) return 5;
        if (/^szost/.test(f)) return 6;
        return null;
    }

    /**
     * Wykrywa zadanie z liczb zespolonych. Zwraca obiekt zadania albo null (bez dotykania reszty kalkulatora!).
     * @param {string} raw @returns {any}
     */
    function detect(raw) {
        var orig = String(raw || '').trim();
        if (!orig || orig.length > 240) return null;
        var low = foldPl(orig);
        var m;

        // 0. Natychmiastowa ochrona: sumy, granice, pochodne, całki, reakcje chemiczne
        if (/^(?:σ|sigma|lim|granica|pochodna|calka|dziedzina|zbior|asymptot|monotonicznosc|ekstrema|pole|parzystosc|odwrotna|funkcja|okres|styczna|ciaglosc|ciag)\b/i.test(low)) return null;
        if (/->|→|⇌|⇄/.test(orig)) return null;

        // „zamień 1+i na postać trygonometryczną”: czasownik przed znaną formą
        if ((m = /^(?:zamien|przeksztalc|zapisz|przedstaw)\s+(?:liczbe\s+)?(?=.+\s(?:na|w|do)\s+postac)/.exec(low))) return detect(orig.slice(m[0].length));

        // 1. Równania kwadratowe w ℂ (wyłącznie gdy użytkownik jawnie poprosi o ℂ / zespolone)
        if ((m = /^(?:(?:rozwiaz|solve)\s+)?(.+=.+?)\s+(?:w\s+(?:c|ℂ)|zespolon[ey]|w\s+zespolonych)\s*$/i.exec(low))) {
            var eqBody = m[1].trim();
            if (eqBody.indexOf('=') > 0 && !/^(?:rozwiaz|solve)\b/i.test(eqBody)) {
                return { mode: 'quadC', src: eqBody };
            }
        }
        if ((m = /^(?:(?:rozwiaz|solve)\s+(?:w\s+(?:c|ℂ)|zespolon[ey]|w\s+zespolonych)|pierwiastki\s+zespolone)\s*:?\s+(.+=.+)$/i.exec(low))) {
            return { mode: 'quadC', src: m[1].trim() };
        }

        // 2. Pierwiastki n-tego stopnia z liczby zespolonej
        if ((m = /^pierwiastk[iu]\s+(?:zespolon[ey]\s+)?(\d+)(?:\.|(?:-?tego)|(?:-?ego))?\s*stopnia\s+z\s+(.+)$/i.exec(low))) {
            var deg1 = parseDegreeWord(m[1]);
            var body1 = orig.slice(orig.length - m[2].length).trim();
            if (deg1 && isComplexOrRealConst(body1)) return { mode: 'roots', n: deg1, src: body1 };
        }
        if ((m = /^pierwiastk[iu]\s+(?:zespolon[ey]\s+)?(kwadratow[ey]|szescienn[ey]|drugiego|trzeciego|czwartego|piatego|szostego)(?:\s+stopnia)?\s+z\s+(.+)$/i.exec(low))) {
            var deg2 = parseDegreeWord(m[1]);
            var body2 = orig.slice(orig.length - m[2].length).trim();
            if (deg2 && isComplexOrRealConst(body2)) return { mode: 'roots', n: deg2, src: body2 };
        }
        if ((m = /^pierwiastek\s+(\d+)\.?\s*stopnia\s+z\s+(.+?)\s+w\s+(?:c|ℂ)$/i.exec(low))) {
            var deg3 = parseDegreeWord(m[1]);
            var body3 = orig.slice(orig.toLowerCase().indexOf(' z ') + 3).replace(/\s+w\s+(?:c|ℂ)\s*$/i, '').trim();
            if (deg3 && isComplexOrRealConst(body3)) return { mode: 'roots', n: deg3, src: body3 };
        }
        // „pierwiastki z -1”: oba pierwiastki kwadratowe; „pierwiastek z 9” zostaje zwykłym 3, więc pojedynczy tylko dla zespolonych i ujemnych
        if ((m = /^pierwiast(ki|ek)(?:\s+kwadratowy)?\s+z\s+(.+)$/i.exec(low))) {
            var bodySq = orig.slice(orig.length - m[2].length).trim();
            if (m[1] === 'ki' ? isComplexOrRealConst(bodySq) : isPureComplexExpr(bodySq) || /^[−-]\s*\d+(?:[.,]\d+)?$/.test(bodySq)) return { mode: 'roots', n: 2, src: bodySq };
        }
        // sqrt(-9), √(-9), sqrt(i), √(3+4i), √i — pierwiastki kwadratowe w ℂ
        if ((m = /^(?:sqrt|√)\s*\((.+)\)$/.exec(orig)) || (m = /^√\s*([−-]?\d+(?:[.,]\d+)?|i)$/.exec(orig))) {
            var innerSq = m[1].trim();
            // Upewnij się, że nawiasy się domykają na końcu (nie „sqrt(-1) + sqrt(-4)”)
            var balanced = true;
            if (/^(?:sqrt|√)\s*\(/.test(orig)) {
                var dp = 0;
                for (var si = 0; si < innerSq.length; si++) {
                    if (innerSq[si] === '(') dp++;
                    else if (innerSq[si] === ')' && --dp < 0) { balanced = false; break; }
                }
                if (dp !== 0) balanced = false;
            }
            if (balanced && isComplexOrRealConst(innerSq)) {
                if (isPureComplexExpr(innerSq)) return { mode: 'roots', n: 2, src: innerSq };
                // Czysto ujemna stała rzeczywista (np. sqrt(-9), sqrt(-1), sqrt(-1/4))
                try {
                    var testVal = evalComplex(innerSq).val;
                    if (cIsReal(testVal) && testVal.reN < -1e-12) return { mode: 'roots', n: 2, src: innerSq };
                } catch { /* nie jest stałą */ }
            }
        }

        // 3. Jawne komendy: Re, Im, sprzężenie, moduł, argument, postać trygonometryczna / wykładnicza
        if ((m = /^(?:re|czesc\s+rzeczywista)(?:\s*\((.+)\)|\s+(?:liczby\s+)?(.+))$/i.exec(low))) {
            var bRe = extractTail(orig, m[1] || m[2], !!m[1]);
            if (bRe && isComplexOrRealConst(bRe)) return { mode: 're', src: bRe };
        }
        if ((m = /^(?:im|czesc\s+urojona)(?:\s*\((.+)\)|\s+(?:liczby\s+)?(.+))$/i.exec(low))) {
            var bIm = extractTail(orig, m[1] || m[2], !!m[1]);
            if (bIm && isComplexOrRealConst(bIm)) return { mode: 'im', src: bIm };
        }
        if ((m = /^(?:conj|sprzezenie|liczba\s+sprzezona(?:\s+do)?)(?:\s*\((.+)\)|\s+(?:liczby\s+)?(.+))$/i.exec(low))) {
            var bCj = extractTail(orig, m[1] || m[2], !!m[1]);
            if (bCj && isComplexOrRealConst(bCj)) return { mode: 'conj', src: bCj };
        }
        if ((m = /^modul(?:\s+liczby)?\s+(.+)$/i.exec(low))) {
            var bMod = orig.slice(orig.length - m[1].length).trim();
            if (bMod && isComplexOrRealConst(bMod)) return { mode: 'mod', src: bMod };
        }
        if ((m = /^\|([^|]+)\|$/.exec(orig)) && isPureComplexExpr(m[1])) {
            return { mode: 'mod', src: m[1].trim() };
        }
        if ((m = /^abs\s*\((.+)\)$/i.exec(orig)) && isPureComplexExpr(m[1])) {
            return { mode: 'mod', src: m[1].trim() };
        }
        if ((m = /^(?:arg|argument(?:\s+glowny)?)(?:\s*\((.+)\)|\s+(?:liczby\s+)?(.+))$/i.exec(low))) {
            var bArg = extractTail(orig, m[1] || m[2], !!m[1]);
            if (bArg && isComplexOrRealConst(bArg)) return { mode: 'arg', src: bArg };
        }
        if ((m = /^(?:postac\s+trygonometryczna|trygonometryczna)(?:\s+liczby)?\s+(.+)$/i.exec(low))) {
            var bTr = orig.slice(orig.length - m[1].length).trim();
            if (bTr && isComplexOrRealConst(bTr)) return { mode: 'trig', src: bTr };
        }
        if ((m = /^(.+?)\s+(?:na|w|do)\s+postac[i]?\s+trygonometryczn(?:[aeą]|ej)$/i.exec(low))) {
            var bTr2 = orig.slice(0, m[1].length).trim();
            if (bTr2 && isComplexOrRealConst(bTr2)) return { mode: 'trig', src: bTr2 };
        }
        if ((m = /^(?:postac\s+wykladnicza|wykladnicza)(?:\s+liczby)?\s+(.+)$/i.exec(low))) {
            var bEx = orig.slice(orig.length - m[1].length).trim();
            if (bEx && isComplexOrRealConst(bEx)) return { mode: 'exp', src: bEx };
        }
        if ((m = /^(.+?)\s+(?:na|w|do)\s+postac[i]?\s+wykladnicz(?:[aeą]|ej)$/i.exec(low))) {
            var bEx2 = orig.slice(0, m[1].length).trim();
            if (bEx2 && isComplexOrRealConst(bEx2)) return { mode: 'exp', src: bEx2 };
        }

        // 4. Prefiksowane działania zespolone (uprość, oblicz, kroki, de moivre)
        if ((m = /^(?:(?:wzor\s+)?de\s+moivre(?:'?a)?)\s+(.+)$/i.exec(low))) {
            var bDm = orig.slice(orig.length - m[1].length).trim();
            if (bDm && isPureComplexExpr(bDm)) return { mode: 'arith', src: bDm, preferDeMoivre: true };
        }
        if ((m = /^(?:uprosc|oblicz|policz|kroki|zespolone)\s+(.+)$/i.exec(low))) {
            var bPre = orig.slice(orig.length - m[1].length).trim();
            if (bPre && isPureComplexExpr(bPre)) return { mode: 'arith', src: bPre };
        }

        // 5. Gołe wyrażenie zespolone zawierające jednostkę urojoną `i`
        if (isPureComplexExpr(orig)) {
            return { mode: 'arith', src: orig };
        }

        return null;
    }

    /** Wyciąga oryginalny fragment (z zachowaniem wielkości liter) pasujący do ogona z low.
     * @param {string} orig @param {string} matched @param {boolean} inParen @returns {string} */
    function extractTail(orig, matched, inParen) {
        if (!matched) return '';
        if (inParen) {
            var open = orig.indexOf('(');
            var close = orig.lastIndexOf(')');
            if (open < 0 || close <= open) return '';
            // Sprawdź czy nawias otwarty na `open` zamyka się dopiero na `close`
            var d = 0;
            for (var i = open; i <= close; i++) {
                if (orig[i] === '(') d++;
                else if (orig[i] === ')' && --d === 0 && i < close) return '';
            }
            return d === 0 ? orig.slice(open + 1, close).trim() : '';
        }
        return orig.slice(orig.length - matched.length).trim();
    }

    /** Uruchamia rozpoznane zadanie zespolone. @param {any} task @returns {any} */
    function run(task) {
        if (!task || !task.mode) return null;
        try { return solveTask(task); } catch (e) {
            if (e instanceof ComplexError) return { value: null, text: e.message, error: e.message, kind: 'steps' };
            if (e instanceof (/** @type {any} */ (NotSupported))) return { value: null, text: 'Jeszcze tego nie rozwiążę', explain: null };
            throw e;
        }
    }
    /** @param {any} task @returns {any} */
    function solveTask(task) {
        if (task.mode === 're') return solveReIm(task.src, 're');
        if (task.mode === 'im') return solveReIm(task.src, 'im');
        if (task.mode === 'conj') return solveConj(task.src);
        if (task.mode === 'mod') return solveModulus(task.src);
        if (task.mode === 'arg') return solveArgument(task.src);
        if (task.mode === 'trig') return solvePolarForm(task.src, 'trig');
        if (task.mode === 'exp') return solvePolarForm(task.src, 'exp');
        if (task.mode === 'roots') return solveRoots(task.src, task.n);
        if (task.mode === 'quadC') return solveQuadraticInC(task.src);
        if (task.mode === 'arith') return solveArith(task.src, { preferDeMoivre: !!task.preferDeMoivre });
        return null;
    }

    var API = {
        detect: detect,
        run: run,
        _core: {
            cFromRat: cFromRat, cFromQS: cFromQS, cFromNum: cFromNum,
            cAdd: cAdd, cSub: cSub, cNeg: cNeg, cMul: cMul, cDiv: cDiv, cConj: cConj,
            cPowInt: cPowInt, cAbsExact: cAbsExact, cArgExact: cArgExact,
            cSqrtPrincipal: cSqrtPrincipal, exactTrig: exactTrig,
            complexRoots: complexRoots, evalComplex: evalComplex,
            fmtComplex: fmtComplex, fmtPiMult: fmtPiMult, fmtTrigForm: fmtTrigForm, fmtExpForm: fmtExpForm,
            isPureComplexExpr: isPureComplexExpr,
        },
    };

    var STEPS = g.MATM0_STEPS || (typeof module !== 'undefined' && module.exports ? require('./math-steps.js') : null);
    if (STEPS && typeof STEPS.registerComplex === 'function') STEPS.registerComplex(API);

    if (typeof window !== 'undefined') window.MATM0_COMPLEX = API;
    if (typeof self !== 'undefined') self.MATM0_COMPLEX = API;
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
