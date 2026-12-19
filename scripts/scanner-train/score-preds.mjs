// @ts-check
// Ocena odczytów: wejście (stdin) = JSON [{label, read}], wyjście = {cer, exact, n, tokens}. Ta sama miara co score.mjs (tokeny po normalizacji).
import fs from 'node:fs';
import { tokenEdits } from '../scanner-dataset/score.mjs';

/** @type {{ label: string, read: string }[]} */
const rows = JSON.parse(fs.readFileSync(0, 'utf8'));
let dist = 0, n = 0, exact = 0;
for (const r of rows) { const e = tokenEdits(r.label, r.read); dist += e.dist; n += e.n; if (e.dist === 0) exact++; }
console.log(JSON.stringify({ cer: n ? dist / n : 0, exact: rows.length ? exact / rows.length : 0, n: rows.length, tokens: n }));
