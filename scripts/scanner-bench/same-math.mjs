// @ts-check
// Równoważność matematyczna odczytu i wzorca (wspólna dla bench:scanner i bench:scanner-doc).
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = require(path.join(ROOT, 'js/math-steps.js'));
const C = require(path.join(ROOT, 'js/math-calculus.js'))._core;
require(path.join(ROOT, 'js/math-limits.js'));

// ── Równoważność matematyczna (granice, równania, nierówności, wyrażenia z dowolną liczbą zmiennych) ──
const LIM_RE = /^lim\s*([a-z])\s*→\s*(\S+?)\s+(.*)$/;
const REL_RE = /(<=|>=|[=<>≤≥])/;
const FLIP_REL = { '=': '=', '<': '>', '>': '<', '≤': '≥', '≥': '≤', '<=': '≥', '>=': '≤' };
const NORM_REL = (/** @type {string} */ r) => (r === '<=' ? '≤' : r === '>=' ? '≥' : r);

/** @param {string} s */
function prepForParse(s) {
    return String(s || '').trim()
        .replace(/(\d+(?:[.,]\d+)?)%/g, '($1/100)')
        .replace(/,/g, '.');
}

/** Zbiera zmienne z AST (pomija stałe e/pi). @param {any} ast @param {Set<string>} out */
function collectVars(ast, out) {
    if (!ast || typeof ast !== 'object') return;
    if (ast.k === 'var' && ast.v) out.add(ast.v);
    if (ast.a) collectVars(ast.a, out);
    if (ast.b) collectVars(ast.b, out);
}

/** Bezpieczna ewaluacja wyrażenia z js/math-steps + js/math-calculus. @param {string} body */
function compileExpr(body) {
    try {
        const ast = S._core.parse(prepForParse(body), { calculus: true });
        const vars = new Set();
        collectVars(ast, vars);
        const fn = C.fromAst(ast);
        return { fn, vars: [...vars].sort() };
    } catch { return null; }
}

const SAMPLE_BASES = [1.37, 2.71, 3.89, 5.13, 7.43, 11.29];
const close = (/** @type {number} */ a, /** @type {number} */ b) =>
    a === b || Math.abs(a - b) <= 1e-7 * (1 + Math.abs(a));

/** @param {string} aStr @param {string} bStr @param {string} [limAt] */
function sameExpr(aStr, bStr, limAt = '') {
    const a = compileExpr(aStr), b = compileExpr(bStr);
    if (!a || !b) return false;
    if (a.vars.join(',') !== b.vars.join(',')) return false;
    if (!a.vars.length) {
        const va = C.evalExpr(a.fn, {}), vb = C.evalExpr(b.fn, {});
        return Number.isFinite(va) && Number.isFinite(vb) && close(va, vb);
    }
    const ptsSets = limAt === '∞'
        ? [[13.3, 23.7, 41.1, 77.9, 124.4, 301.7], [1.53, 1.95, 2.64, 4.12, 5.98, 13.07]]
        : limAt === '-∞'
            ? [[-13.3, -23.7, -41.1, -77.9, -124.4, -301.7], [-1.53, -1.95, -2.64, -4.12, -5.98, -13.07]]
            : limAt !== ''
                ? [[0.13, 0.37, -0.21, 0.29, -0.43, 0.61].map((d) => +limAt + d)]
                : [SAMPLE_BASES, [0.41, 0.83, -0.57, 1.91, -2.33, 4.17]];
    let cmp = 0;
    for (const xs of ptsSets) {
        if (cmp >= 3) break;
        for (let k = 0; k < xs.length; k++) {
            /** @type {Record<string, number>} */ const env = {};
            a.vars.forEach((v, vi) => { env[v] = xs[(k + vi * 2) % xs.length] + vi * 0.31; });
            const va = C.evalExpr(a.fn, env), vb = C.evalExpr(b.fn, env);
            if (Number.isNaN(va) && Number.isNaN(vb)) continue;
            if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
            cmp++;
            if (!close(va, vb)) return false;
        }
    }
    return cmp >= 3;
}

/** Sprawdza, czy dwa zapisy kalkulatora (granica, równanie, nierówność, wyrażenie) są matematycznie równoważne.
 * @param {string} expected @param {string} got @returns {boolean} */
export function sameMath(expected, got) {
    if (!expected || !got) return false;
    const norm = (/** @type {string} */ x) => x.replace(/\s+/g, ' ').replace(/(?<!\d) | (?!\d)/g, '').replace(/,/g, '.').replace(/<=/g, '≤').replace(/>=/g, '≥');
    if (norm(expected) === norm(got)) return true;

    const le = LIM_RE.exec(expected), lg = LIM_RE.exec(got);
    if (le || lg) {
        if (!le || !lg || le[1] !== lg[1] || le[2] !== lg[2]) return false;
        return sameExpr(le[3], lg[3], le[2]);
    }

    const re = expected.split(REL_RE), rg = got.split(REL_RE);
    if (re.length === 3 || rg.length === 3) {
        if (re.length !== 3 || rg.length !== 3) return false;
        const opE = NORM_REL(re[1]), opG = NORM_REL(rg[1]);
        const direct = opE === opG;
        const flipped = FLIP_REL[/** @type {keyof typeof FLIP_REL} */ (opE)] === opG;
        if (!direct && !flipped) return false;
        const diffE = compileExpr(`(${re[0]})-(${re[2]})`);
        const diffG = compileExpr(direct ? `(${rg[0]})-(${rg[2]})` : `(${rg[2]})-(${rg[0]})`);
        if (!diffE || !diffG || diffE.vars.join(',') !== diffG.vars.join(',')) return false;
        // równania: L-R proporcjonalne (skalar != 0); nierówności: skalar > 0
        /** @type {number[]} */ const ratios = [];
        const vars = diffE.vars;
        for (let k = 0; k < SAMPLE_BASES.length; k++) {
            /** @type {Record<string, number>} */ const env = {};
            vars.forEach((v, vi) => { env[v] = SAMPLE_BASES[(k + vi * 2) % SAMPLE_BASES.length] + vi * 0.29; });
            const ve = C.evalExpr(diffE.fn, env), vg = C.evalExpr(diffG.fn, env);
            if (!Number.isFinite(ve) || !Number.isFinite(vg)) continue;
            if (Math.abs(ve) < 1e-11 && Math.abs(vg) < 1e-11) { ratios.push(1); continue; }
            if (Math.abs(ve) < 1e-11 || Math.abs(vg) < 1e-11) return false;
            ratios.push(vg / ve);
        }
        if (ratios.length < 3) return false;
        const r0 = ratios[0];
        if (opE !== '=' && r0 <= 0) return false;
        return ratios.every((r) => close(r, r0));
    }

    return sameExpr(expected, got);
}
