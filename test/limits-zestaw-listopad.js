// Silnik granic na PDF-ie „Matematyka Zadania zestaw listopad 2026” (69 wzorów, wzorzec SymPy:
// scripts/limits-reference/from-list.py). Każde zadanie: wynik = SymPy, nic „nie rozwiążę”.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
const zestaw = require('./limits-zestaw-listopad.json');
const bad = [];
for (const z of zestaw) {
    let r; try { r = S.run(z.input); } catch (e) { r = { text: 'wyjątek: ' + e.message }; }
    const want = z.value === 'inf' ? Infinity : z.value === '-inf' ? -Infinity : z.value, got = r && r.value;
    const ok = typeof got === 'number' && (got === want || Math.abs(got - want) <= 1e-9 * (1 + Math.abs(want)));
    if (!ok) bad.push(`${z.id}: ${z.input} → ${r && r.text} (chcę ${z.sympy})`);
}
bad.forEach((b) => console.log('  ✗ ' + b));
console.log(bad.length ? `❌ zestaw listopad: ${zestaw.length - bad.length}/${zestaw.length}` : `✅ zestaw listopad: ${zestaw.length}/${zestaw.length}`);
process.exit(bad.length ? 1 : 0);
