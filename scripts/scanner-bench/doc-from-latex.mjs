// @ts-check
// Wzorzec bench:scanner-doc z prawdziwego LaTeX-a: oczekiwany zapis = nasz tłumacz na wzorze wpisanym ręcznie (mierzymy odczyt
// zdjęcia, nie tłumacza). Wejście TSV: strona, x, y, latex, notatka; linie „# zdjecia:”/„# pdf:” przechodzą bez zmian.
// Użycie: node scripts/scanner-bench/doc-from-latex.mjs test/fixtures-local/scanner-doc/podrecznik-zrodlo.tsv test/fixtures-local/scanner-doc/podrecznik.tsv
import fs from 'node:fs';
import { createRequire } from 'node:module';

const { latexToExpr } = createRequire(import.meta.url)('../../js/latex-to-expr.js');
const [src, out] = process.argv.slice(2);
const head = ['# strona\tat_x\tat_y\tbox\texpr (alternatywy przez ||)\tcalc\twant\tnotatka'];
const rows = [];
let bad = 0;
for (const line of fs.readFileSync(src, 'utf8').split('\n')) {
    if (/^# (zdjecia|pdf):/.test(line)) { head.push(line); continue; }
    if (!line.trim() || line.startsWith('#')) continue;
    const [page, x, y, latex, note = ''] = line.split('\t');
    const r = latexToExpr(latex);
    if (!r.expr) bad++;
    // łańcuch „A = B = C”: tłumacz zostawia jedno ogniwo, a odczyt każdego ogniwa jest dobry — druga alternatywa to całość
    // z ogniwami tłumaczonymi osobno (doc.mjs przyjmuje każde ogniwo alternatywy)
    const links = latex.split('=').map((l) => latexToExpr(l).expr || '');
    const chain = links.length > 2 && links.every(Boolean) ? links.join('=') : '';
    // błąd tłumacza na prawdziwym wzorze: zostaje LaTeX (wiersz nigdy nie wyjdzie dobry — widać go w raporcie)
    const alts = [r.expr || latex, chain].filter(Boolean).join('||');
    rows.push([page, x, y, '', alts, '-', '', [note, r.expr ? '' : 'tłumacz: ' + r.error, r.uncertain ? 'tłumacz: sprawdź ' + (r.check || '') : ''].filter(Boolean).join('; ')].join('\t'));
}
fs.writeFileSync(out, head.concat(rows).join('\n') + '\n');
console.log(`Wzorzec: ${rows.length} wzorów → ${out}${bad ? ` (tłumacz nie rozumie ${bad} prawdziwych wzorów)` : ''}`);
