// @ts-check
// Pilnuje null i undefined: `npm run check` ich nie zgłasza, bo pełny strictNullChecks daje dziś kilkaset podejrzeń
// (głównie sprawdzone linijkę wyżej albo elementy, które zawsze są w index.html). Ta bramka liczy je w każdym pliku
// i pada, gdy przybyło: nowe `document.querySelector(...).cos` bez sprawdzenia nie przejdzie. Parametr bez typu w JSDoc to `any`
// i tam null przejdzie, więc funkcjom biorącym element dopisuj `@param {Element}`. Pliku bez wpisu w LIMITY dotyczy 0.
// Gdy ubyło, zmniejsz limit. Nie podnoś go, tylko sprawdź null w kodzie.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** @type {Record<string, number>} */
const LIMITY = {
  'app.js': 58,
  'js/calc-display-fit.js': 5,
  'js/cursor-hint.js': 5,
  'js/expr-to-latex.js': 1,
  'js/graph-engine.js': 17,
  'js/graph-ui.js': 19,
  'js/latex-to-expr.js': 4,
  'js/math-ast.js': 1,
  'js/math-calculus.js': 23,
  'js/math-limits.js': 158,
  'js/math-matrix.js': 3,
  'js/math-steps.js': 23,
  'js/methods-limits.js': 57,
  'js/money-decimal.js': 10,
  'js/notepad-ui.js': 20,
  'js/online-live.js': 1,
  'js/quantity-algebra.js': 2,
  'js/smart-parser.js': 8,
  'js/step-focus.js': 1,
  'js/step-why.js': 2,
  'js/warsztat.js': 3,
};

const tsc = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', 'jsconfig.json', '--pretty', 'false', '--strictNullChecks', '--noImplicitAny'],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// Kod 0 = brak błędów, 1/2 = błędy typów; coś innego albo zero linii z błędami przy kodzie ≠ 0 znaczy, że tsc nie ruszył.
const linie = (tsc.stdout || '').split('\n').filter((l) => /error TS\d+/.test(l));
if (tsc.error || tsc.status === null || (tsc.status !== 0 && !linie.length)) {
  console.error('null-check: tsc nie zadziałał', tsc.error || tsc.stderr || tsc.stdout);
  process.exit(1);
}
/** @type {Record<string, string[]>} */
const wPliku = {};
for (const l of linie) {
  const m = /^(.+?)\(\d+,\d+\): error TS(?:18047|18048|18049|2531|2532|2533):/.exec(l); // „is possibly null / undefined”
  if (m) (wPliku[m[1]] = wPliku[m[1]] || []).push(l);
}
let zle = 0;
for (const f of new Set([...Object.keys(wPliku), ...Object.keys(LIMITY)])) {
  const jest = (wPliku[f] || []).length, limit = LIMITY[f] || 0;
  if (jest === limit) continue;
  zle++;
  if (jest < limit) console.error(`${f}: ${jest} podejrzeń, limit ${limit}. Dobrze: wpisz ${jest} w LIMITY (scripts/ci/null-check.mjs).`);
  else console.error(`${f}: ${jest} podejrzeń o null/undefined, limit ${limit}. Sprawdź nowe miejsca:\n  ${wPliku[f].join('\n  ')}`);
}
if (zle) process.exit(1);
console.log(`null-check: OK (${Object.values(LIMITY).reduce((a, b) => a + b, 0)} starych podejrzeń, nowych brak)`);
