// Bramka szczegółów kroków (spec 2026-11-30-interaktywnosc-krokow): w każdym kroku n-ty fragment ⟪…⟫ ma linie „↳n …”
// zaraz po swojej linii (i odwrotnie), a fragment nie zawiera ⟦…⟧ (dymek reguły ma własne kliknięcie).
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'js', 'math-steps.js'));
require(path.join(root, 'js', 'math-calculus.js'));
require(path.join(root, 'js', 'math-limits.js'));
const queries = require(path.join(root, 'scripts', 'steps-check', 'queries.js'));
const bad = []; let withDetails = 0;
/** @returns {string|null} błąd albo null */
function check(math) {
    const lines = String(math).split('\n');
    let n = 0, last = 0; const lineOf = {};
    lines.forEach((l, i) => { if (/^↳\d+ /.test(l)) return; (l.match(/⟪[^⟫]*⟫/g) || []).forEach((f) => { lineOf[++n] = i; if (f.includes('⟦')) last = -1; }); });
    if (last < 0) return '⟦⟧ wewnątrz ⟪⟫';
    const used = new Set();
    for (let i = 0; i < lines.length; i++) {
        const m = /^↳(\d+) /.exec(lines[i]); if (!m) continue;
        const k = +m[1]; used.add(k);
        if (!(k in lineOf)) return `↳${k} bez fragmentu ⟪⟫`;
        for (let j = lineOf[k] + 1; j < i; j++) if (!/^↳\d+ /.test(lines[j])) return `↳${k} nie stoi zaraz po linii z fragmentem`;
    }
    for (let k = 1; k <= n; k++) if (!used.has(k)) return `fragment ⟪⟫ nr ${k} bez linii ↳${k}`;
    return null;
}
for (const q of queries) {
    let r; try { r = S.run(q); } catch { continue; }
    if (!r || !r.explain) continue;
    for (const m of r.explain.methods || [r.explain]) for (const st of m.steps) {
        if (!String(st.math).includes('⟪')) continue;
        withDetails++;
        const why = check(st.math);
        if (why) bad.push(`${q} | „${st.label}”: ${why}`);
    }
}
// sam sprawdzacz też musi łapać błędy
const selfOk = check('a = ⟪b⟫\n↳1 b = c') === null && !!check('a = ⟪b⟫') && !!check('a\n↳1 b') && !!check('⟪⟦x⟧⟫\n↳1 y');
bad.forEach((b) => console.log('  ✗ ' + b));
console.log(bad.length || !selfOk ? `❌ step-details: ${bad.length} błędów${selfOk ? '' : ' (sprawdzacz nie łapie błędów)'}` : `✅ step-details: ${withDetails} kroków ze szczegółami, wszystkie spójne`);
process.exit(bad.length || !selfOk ? 1 : 0);
