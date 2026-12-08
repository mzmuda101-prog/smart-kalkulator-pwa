// Tłumacz apki dla wielu odczytów naraz (prototyp wiązki, beam.py): stdin = JSON lista LaTeX, stdout = JSON lista
// wyników `latexToExpr` ({ expr, uncertain, check } albo { error }). Ten sam plik co w apce: js/latex-to-expr.js.
// Bez argumentu `--cmds`; z `--cmds`: lista nazw poleceń LaTeX, które tłumacz zna (dla maski wiązki).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const file = path.join(repo, 'js/latex-to-expr.js');
if (process.argv.includes('--cmds')) {
    // wszystkie „\\nazwa” z kodu tłumacza + funkcje pisane bez ukośnika (FUNCS)
    const src = readFileSync(file, 'utf8');
    const names = new Set([...src.matchAll(/\\\\([a-zA-Z]+)/g)].map((m) => m[1]));
    const funcs = /const FUNCS = new Set\(\[([^\]]*)\]\)/.exec(src);
    if (funcs) for (const m of funcs[1].matchAll(/'([a-z]+)'/g)) names.add(m[1]);
    process.stdout.write(JSON.stringify([...names].sort()));
} else {
    const { latexToExpr } = createRequire(import.meta.url)(file);
    const list = JSON.parse(readFileSync(0, 'utf8'));
    process.stdout.write(JSON.stringify(list.map((s) => latexToExpr(s))));
}
