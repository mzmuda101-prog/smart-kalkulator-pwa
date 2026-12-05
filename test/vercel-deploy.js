// @ts-check
// Strażnik wdrożenia: skrypty, które Vercel odpala przy `npm install` / `npm run build`
// (postinstall, build…), nie mogą być wycięte przez .vercelignore. 2026-12-05: `scripts/`
// w .vercelignore wyciął scripts/vendor-decimal.mjs → v1.07.66–68 nie weszły na stronę.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const rules = fs.readFileSync(path.join(root, '.vercelignore'), 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

// [EN] gitignore w skrócie: ostatnia pasująca reguła wygrywa; „dir/” wycina cały katalog (bez powrotu przez „!”)
const glob = (/** @type {string} */ p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$');
function ignored(/** @type {string} */ file) {
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) if (rules.includes(parts.slice(0, i).join('/') + '/')) return true;
    let out = false;
    for (const r of rules) {
        const neg = r.startsWith('!'), pat = (neg ? r.slice(1) : r).replace(/^\//, '');
        const re = glob(pat);
        if (re.test(file) || (!pat.includes('/') && re.test(parts[parts.length - 1]))) out = !neg;
    }
    return out;
}

let fail = 0;
const HOOKS = ['preinstall', 'install', 'postinstall', 'prepare', 'vercel-build', 'build'];
for (const h of HOOKS) {
    const cmd = pkg.scripts && pkg.scripts[h];
    if (!cmd) continue;
    for (const m of cmd.matchAll(/(?:^|\s)((?:\.\/)?[\w./-]+\.(?:m?js|cjs|sh))\b/g)) {
        const f = m[1].replace(/^\.\//, '');
        if (!fs.existsSync(path.join(root, f))) { fail++; console.log('  ✗ ' + h + ': brak pliku ' + f); continue; }
        if (ignored(f)) { fail++; console.log('  ✗ ' + h + ': ' + f + ' wycięty przez .vercelignore — wdrożenie padnie'); }
    }
}
// [EN] samosprawdzenie parsera reguł
if (ignored('docs/a.md') !== true || ignored('index.html') !== false) { fail++; console.log('  ✗ parser .vercelignore'); }

console.log(fail ? `❌ vercel-deploy: ${fail} błędów` : '✅ vercel-deploy: skrypty wdrożenia nie są wycięte');
process.exit(fail ? 1 : 0);
