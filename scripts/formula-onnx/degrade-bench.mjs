// Pomiar odczytu na zepsutych obrazach (spec 2026-11-30-aparat-lap-sam, warstwa 3): wycinki środkowe z tap-bench
// (bez @l/@r) → degrade.py → app-read.mjs → score.js --json. WEAKCHECK=0|1 trafia do app-read.mjs.
// Użycie: npm run dev; node scripts/formula-onnx/degrade-bench.mjs <pdf> <folder> <wzorzec.json> [poziomy…]
// Kod wyjścia 1, gdy są cicho złe na poziomie realistycznym.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), repo = path.resolve(here, '../..');
const [pdf, work, ref, ...rest] = process.argv.slice(2);
if (!ref) { console.error('Użycie: degrade-bench.mjs <pdf> <folder> <wzorzec.json> [poziomy…]'); process.exit(2); }
const REALISTIC = ['clean', 'blur08', 'blur15', 'jpeg60', 'jpeg30', 'down2', 'down3', 'noise', 'dark', 'phone', 'rot6', 'persp', 'shadow', 'grid', 'dots'];
const HARD_NEW = ['rot6', 'persp', 'shadow', 'grid', 'dots'];
const ALL = ['clean', 'blur08', 'blur15', 'blur25', 'jpeg60', 'jpeg30', 'jpeg15', 'down2', 'down3', 'down4', 'noise', 'dark', 'phone'];
const levels = rest.length ? rest.flatMap((a) => (a === '--new' ? HARD_NEW : a === '--all' ? [...ALL, ...HARD_NEW] : [a])) : ALL;
const py = path.join(process.env.HOME, '.venvs/paddle-onnx/bin/python');
const run = (cmd, a) => execFileSync(cmd, a, { stdio: ['ignore', 'inherit', 'inherit'] });
fs.mkdirSync(work, { recursive: true });
const base = path.join(work, 'base');
if (!fs.existsSync(path.join(base, 'crops'))) run('node', [path.join(here, 'tap-bench.mjs'), pdf, base, path.join(work, 'base.json')]);
const center = path.join(work, 'center');
fs.rmSync(center, { recursive: true, force: true }); fs.mkdirSync(center);
for (const f of fs.readdirSync(path.join(base, 'crops'))) if (!f.includes('@')) fs.copyFileSync(path.join(base, 'crops', f), path.join(center, f));
const summary = {};
for (const lv of levels) {
    const dir = path.join(work, 'lv-' + lv), res = path.join(work, `res-${lv}.json`), js = path.join(work, `sum-${lv}.json`);
    run(py, ['-I', path.join(here, 'degrade.py'), center, dir, lv]);
    run('node', [path.join(here, 'app-read.mjs'), dir, res]);
    run('node', [path.join(here, 'score.js'), repo, res, path.resolve(ref), '-v', '--json', js]);
    summary[lv] = JSON.parse(fs.readFileSync(js, 'utf8'));
}
fs.writeFileSync(path.join(work, 'summary.json'), JSON.stringify(summary, null, 1));
console.log('poziom'.padEnd(8) + ['ok', 'niepewneDobre', 'niepewneZle', 'blad', 'cichoZle', 'n'].map((k) => k.padStart(14)).join(''));
for (const [lv, s] of Object.entries(summary)) console.log(lv.padEnd(8) + [s.ok, s.niepewneDobre, s.niepewneZle, s.blad, s.cichoZle, s.n].map((v) => String(v).padStart(14)).join(''));
process.exit(Object.entries(summary).some(([lv, s]) => REALISTIC.includes(lv) && s.cichoZle > 0) ? 1 : 0);
