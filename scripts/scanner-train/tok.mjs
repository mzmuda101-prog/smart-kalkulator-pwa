// @ts-check
// Dla diagnoza.py i pary.py. Bez opcji: stdin JSON [string] -> [[token]] po normalizacji (jak miara CER).
// --matma: stdin JSON [[etykieta, odczyt]] -> [true|false|null]: czy po tłumaczu apki to ta sama matematyka (null = tłumacz nie rozumie etykiety).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tokens } from '../scanner-dataset/score.mjs';
import { sameMath } from '../scanner-bench/same-math.mjs';

const { latexToExpr } = createRequire(import.meta.url)('../../js/latex-to-expr.js');
/** @param {string} l */ const expr = (l) => { const r = latexToExpr(l); return r && !r.error ? r.expr : ''; };
const inp = JSON.parse(fs.readFileSync(0, 'utf8'));
console.log(JSON.stringify(process.argv.includes('--matma')
    ? inp.map((/** @type {[string, string]} */ [a, b]) => { const x = expr(a), y = expr(b); return x ? !!y && sameMath(x, y) : null; })
    : inp.map((/** @type {string} */ s) => tokens(s))));
