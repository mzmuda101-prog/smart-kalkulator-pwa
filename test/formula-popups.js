// @ts-check
// Dymek reguły mówi jednym językiem: litery definiowane pod „W tym zadaniu:” (formula.here) stoją we wzorze, który dymek rysuje
// (js/step-formulas.js + formula.litery), nie są zarazem literami z zadania, a LaTeX dymku nie ma słów ani zapisu z klawiatury.
// Sprawdza wszystkie zadania z listy SymPy i te same wzory z innymi nazwami zmiennych (t, u, z, x₁, a, b…).
const S = require('../js/math-steps.js');
['math-calculus', 'math-limits', 'math-complex', 'math-matrix', 'math-series', 'math-ode'].forEach((m) => require('../js/' + m + '.js'));
require('../js/methods-limits.js');
const F = require('../js/step-formulas.js'), L = require('../js/solution-legacy.js'), V = require('../js/solution-model.js'), { stepToLatex } = require('../js/expr-to-latex.js');
/** @type {string[]} */
const QUERIES = require('../scripts/steps-check/queries.js');

let pass = 0, fail = 0;
/** @param {string} name @param {boolean} cond @param {unknown} [got] */
function ok(name, cond, got) { if (cond) pass++; else if (++fail <= 40) console.log('  ✗ ' + name + (got === undefined ? '' : ' → ' + JSON.stringify(got))); }

// te same rodzaje kroków, ale litera zadania zderza się z literą wzoru
const LITERY = ['pochodna f(x) = sin(3x)/(x^2 + sin(5x)cos(4x))', 'pochodna e^(sin(x^2))', 'pochodna ln(ln(ln(x)))', 'pochodna sqrt(1-t^2) po t', 'pochodna sin(3t)*t po t', 'pochodna sin(3u)*cos(u) po u', 'pochodna u/(u+1) po u',
    'pochodna v*sin(v) po v', 'pochodna f*sin(2f) po f', 'pochodna sin(u*x) po x', 'pochodna t*u*x*sin(3x) po x', 'pochodna ln(z^2+1) po z', 'pochodna sin(x)*cos(x)*e^(2x)*ln(3x)*x',
    'całka t*e^(t^2) dt', 'całka u*e^(u^2) du', 'całka u*e^u du', 'całka v*sin(v) dv', 'całka z*ln(z) dz', 'całka t*x*e^(x^2) dx', 'całka u*x*sin(x) dx', 'całka e^u*sin(u) du', 'całka e^(2t)*cos(t) dt', 'całka e^a*sin(a) da',
    'całka 1/(t^2+3t+2) dt', 'całka 1/(a^2-1) da', 'całka 1/(b^2-1) db', 'całka 1/(3x^2+5)',
    'rozwiąż t^2-5t+6=0', 'rozwiąż a^2-5a+6=0', 'rozwiąż b^2-5b+6>0', 'rozwiąż c^2-5c+6<0', 'rozwiąż x_1^2-5x_1+6>0', 'rozwiąż t^3-6t^2+11t-6=0', 'rozwiąż (t-1)(t-2)(t+3)>0', 'rozwiąż (a-1)(a-2)^2(a+3)>0', 'rozwiąż (k-1)(k-2)(k+3)>0', 'rozwiąż (r-1)(r-2)(r+3)=0',
    'rozłóż t^2-9', 'rozłóż a^2-9', 'rozłóż b^2-9', 'rozłóż b^3+8', 'rozłóż a^2-6a+9', 'uprość (b + 1)^2 + 2b', 'rozłóż a^2+5a', 'rozwiąż |a-2|=3', 'rozwiąż |r-2|<3', 'rozwiąż |t+1|=3', 'wierzchołek t^2-4t+3', 'okres sin(2t)', 'okres sin(2a)',
    'lim t→2 (t^2-4)/(t-2)', 'lim a→2 (a^2-4)/(a-2)', 'lim a→1 (a+1)/(a+2)', 'lim u→∞ (sqrt(u^2+u)-u)', 'lim b→∞ (sqrt(b^2+b)-b)', 'lim r→1 (r^3-3r+2)/(r^2-2r+1)', 'lim u→0 sin(3u)/u', 'lim t→0 sin(3t)/t',
    'lim c→2 (c^2-4)/(c-2)', 'lim g→2 (g^2-4)/(g-2)', 'lim h→0 ((2+h)^2-4)/h', 'okres sin(2f)', 'okres sin(2b)', 'całka 1/(p^2-1) dp', 'całka 1/(q^2-1) dq', 'całka f*e^(f^2) df', 'całka g*e^(g^2) dg',
    'pochodna sin((u+t+w+z+s+r+y)*x) po x', 'pochodna g*h*k*sin(2f) po f', 'całka 1/(a^2+3) da', 'całka 1/(3a^2+5) da', 'całka 1/(t^2+4) dt'];

const STAŁE = ['ulamki-proste', 'wartosc-bezwzgledna', 'calka-arctg', 'okres-funkcji', 'calka-cykliczna'];
/** litery pary bez nazw funkcji, słów i liczby e @param {string} t */
const letters = (t) => (t.replace(/[⟦⟧⦃⦄⦅⦆⦇⦈⟪⟫]/g, '').replace(/\bd([a-z])\b/g, '$1').match(/(?<!\p{L})[a-zA-Z](?!\p{L})/gu) || []).filter((l) => l !== 'e');
const seen = new Set();
let popups = 0;
/** @param {string} q @param {string} co @param {string} math @param {{id: string, here?: string, litery?: Record<string, string>}} f */
function check(q, co, math, f) {
    const where = q + ' / ' + co, key = JSON.stringify([f.id, f.here, f.litery, math]);
    if (seen.has(key)) return;
    seen.add(key);
    const tex = F.inLetters(F.FORMULAS[f.id], f.litery).tex, inTex = F.texLetters(tex);
    // dwie litery wzoru nie mogą dostać jednej nazwy: f(f) = sin(af + b), (pp + q)/…
    const from = [...F.texLetters(F.FORMULAS[f.id].tex)], to = from.map((l) => (f.litery || {})[l] || l);
    ok('każda litera wzoru ma własną nazwę: ' + where, new Set(to).size === from.length, [f.litery, tex]);
    // litery nazwane w samym kroku stoją w dymku także bez „W tym zadaniu”
    const named = f.id === 'pochodna-iloczynu' || f.id === 'pochodna-ilorazu' ? /(?:^|\n)([a-zA-Z]) = .+,  ([a-zA-Z]) = /.exec(math) : f.id === 'podstawienie-w-calce' ? /^Podstawienie: ([a-zA-Z]) = /.exec(co)
        : f.id === 'pochodna-zlozona' ? /^([a-zA-Z]) = .+,  \(.+\)′ = /.exec(math) || /\)′ = .*?,  ([a-zA-Z]) = /.exec(math) : F.FORMULAS[f.id].dzial === 'granice' ? /(?:^|\n)([a-z]) = [^\n]* → 0/.exec(math) : null;
    (named || []).slice(1).forEach((l) => { if (l) ok('litera ' + l + ' z kroku stoi we wzorze dymku: ' + where, inTex.has(l), [math, tex]); });
    if (!f.here) return;
    popups++;
    const pairs = F.herePairs(f.here).flat();
    /** @type {{n: string, rhs: string, arg: string}[]} */ const defs = [];
    for (const p of pairs) {
        const n = F.defined(p.zapis), eq = p.zapis.indexOf(' = '), arg = (/^[a-zA-Z]\(([a-z])\) = /.exec(p.zapis) || ['', ''])[1];
        ok('para pod „W tym zadaniu” mówi, czym jest litera: ' + where, !!n || eq < 0 || f.id === 'schemat-hornera', p.zapis);
        if (n) { ok('litera ' + n + ' jest we wzorze dymku: ' + where, inTex.has(n) || (n === 'Δ' && tex.includes('\\Delta')), [f.here, tex]); defs.push({ n, rhs: p.zapis.slice(eq + 3), arg }); }
        if (arg) ok('zapis ' + n + '(' + arg + ') jest we wzorze dymku: ' + where, tex.includes(n + '(' + arg + ')'), [f.here, tex]);
        const t = stepToLatex(p.zapis).join('');
        ok('LaTeX dymku bez słów i zapisu z klawiatury: ' + where, t !== '' && !/\\text\{|undefined|NaN|[√⟦⦃*]|\^\(/.test(t), [p, t]);
        ok('LaTeX dymku ma domknięte nawiasy: ' + where, (t.match(/\{/g) || []).length === (t.match(/\}/g) || []).length, t);
    }
    // „u = u · x” albo „a = b, b = 3”: litera wzoru nie może być zarazem literą z zadania
    defs.forEach((d) => defs.forEach((o) => ok('litera ' + d.n + ' nie jest literą z zadania: ' + where, !letters(o.rhs).filter((l) => l !== o.arg).includes(d.n), f.here)));
    const lim = /lim\(([a-z])→/.exec(math);
    if (lim) ok('litera wzoru nie jest zmienną granicy: ' + where, !defs.some((d) => d.n === lim[1]), f.here);
    if (f.id === 'pochodna-zlozona') { // góra kroku, wzór i „W tym zadaniu” nazywają środek tą samą literą
        const m = /^([a-z]) = (.+?),  \((.+?)\)′ = /.exec(math);
        if (m) ok('złożona: środek nazwany tak samo w kroku i w dymku: ' + where, f.here.endsWith('(' + m[1] + ') = ' + m[3] + ', ' + m[1] + ' = ' + m[2]) && inTex.has(m[1]), [math, f.here]);
    }
}
/** @param {any[]} els @returns {any[]} */
const cards = (els) => V.flattenVariant(els).flatMap((k) => [k, ...((k.zmiana && k.zmiana.jak) || [])]);
for (const q of new Set(QUERIES.concat(LITERY))) {
    /** @type {any} */ let r;
    try { r = S.run(q); } catch (e) { if (LITERY.includes(q)) ok('zadanie się liczy: ' + q, false, String(e)); continue; }
    if (!r || !r.explain || !r.explain.steps) { if (LITERY.includes(q)) ok('zadanie ma kroki: ' + q, false, r && r.text); continue; }
    // jedna reguła w jednym sposobie mówi jednymi literami (poza regułami, które każdy krok nazywa sam, i całką wewnętrzną w innej zmiennej)
    for (const m of r.explain.methods || [r.explain]) {
        /** @type {Record<string, string>} */ const first = {};
        for (const s of m.steps) {
            if (!s.formula || !STAŁE.includes(s.formula.id)) continue;
            const lit = s.formula.litery || {}, id = s.formula.id + ' ' + (lit.x || 'x'), now = [...F.texLetters(F.FORMULAS[s.formula.id].tex)].map((l) => lit[l] || l).join('');
            if (!first[id]) first[id] = now;
            ok('ta sama reguła, te same litery: ' + q + ' / ' + s.label, first[id] === now, [first[id], now]);
        }
        const x = (/^∫.* d([a-z])$/.exec(m.steps[0].math) || ['', ''])[1];
        if (x && !/[abc]/.test(x)) m.steps.forEach((/** @type {any} */ s) => { if (s.formula && STAŁE.includes(s.formula.id) && letters(s.math).includes(x)) ok('dymek w zmiennej zadania: ' + q + ' / ' + s.label, ((s.formula.litery || {}).x || 'x') === x, s.formula); });
    }
    let inSteps = 0, inCards = 0;
    for (const m of r.explain.methods || [r.explain]) for (const s of m.steps) if (s.formula) { check(q, s.label, s.math, s.formula); if (s.formula.here && !s.łącz) inSteps++; }
    // karty, które naprawdę rysuje ekran (natywne albo z adaptera), niosą te same litery
    const sol = r.explain.solution || L.legacyToSolution(r.explain, { zadanie: q, wynik: r.text, przybliżenie: r.value });
    for (const sp of (sol && sol.sposoby) || []) for (const k of cards(sp.elementy)) if (k.dawne && k.dawne.here) { inCards++; check(q, k.co, k.po.zapis || '', { id: k.reguła, here: k.dawne.here, litery: k.dawne.litery }); }
    ok('„W tym zadaniu” nie ginie w kartach: ' + q, !inSteps || inCards > 0, [inSteps, inCards]);
}
ok('sprawdzone dymki', popups > 600, popups);

// konkretne przypadki
/** @param {string} q @param {string} id @returns {any} */
const first = (q, id) => { const r = /** @type {any} */ (S.run(q)); return (r.explain.methods || [r.explain]).flatMap((/** @type {any} */ m) => m.steps).map((/** @type {any} */ s) => s.formula).find((/** @type {any} */ f) => f && f.id === id && f.here) || {}; };
/** @param {string} q @param {string} id @param {string} here @param {string} tex kawałek wzoru dymku */
const popup = (q, id, here, tex) => { const f = first(q, id), t = F.inLetters(F.FORMULAS[id], f.litery).tex; ok(q + ' → dymek ' + id, f.here === here && t.includes(tex), [f.here, t]); };
popup('pochodna f(x) = sin(3x)/(x^2 + sin(5x)cos(4x))', 'pochodna-zlozona', 'f(t) = sin(t), t = 3x', 'f^{\\prime}(t)\\cdot t^{\\prime}');
popup('pochodna sin(3u)*cos(u) po u', 'pochodna-zlozona', 'h(t) = sin(t), t = 3u', 'h^{\\prime}(t)\\cdot t^{\\prime}');
popup('pochodna u/(u+1) po u', 'pochodna-ilorazu', 'f = u, g = u + 1', '\\frac{f}{g}');
popup('całka u*e^u du', 'przez-czesci', 'f = u, dg = e^u du', '\\int f\\,dg=f\\cdot g-\\int g\\,df');
popup('rozłóż b^2-9', 'roznica-kwadratow', 'a = b, m = 3', 'a^{2}-m^{2}');
popup('lim t→2 (t^2-4)/(t-2)', 'skracanie-czynnika-w-granicy', 'c(t) = t − 2', '\\lim_{t\\to a}');
popup('rozwiąż (x-1)^2(x+2)>0', 'wezyk', 'a = 1, x₁ = −2, x₂ = 1, k₂ = 2', '(x-x_{2})^{k_{2}}');
popup('całka 1/(x^2-1)', 'ulamki-proste', 'A = 1/2, a = 1\nB = −1/2, b = −1', '\\frac{B}{x-b}');
popup('lim c→2 (c^2-4)/(c-2)', 'skracanie-czynnika-w-granicy', 'm(c) = c − 2', '\\frac{m(c)\\,g(c)}{m(c)\\,h(c)}');
popup('lim g→2 (g^2-4)/(g-2)', 'skracanie-czynnika-w-granicy', 'c(g) = g − 2', '\\frac{c(g)\\,f(g)}{c(g)\\,h(g)}');
popup('lim h→0 ((2+h)^2-4)/h', 'skracanie-czynnika-w-granicy', 'c(h) = h', '\\frac{c(h)\\,g(h)}{c(h)\\,f(h)}');
popup('okres sin(2f)', 'okres-funkcji', 'a = 2', 'g(f)=\\sin(af+b)');
popup('okres sin(2a)', 'okres-funkcji', 'k = 2', 'f(a)=\\sin(ka+b)');
popup('całka 1/(p^2-1) dp', 'ulamki-proste', 'A = 1/2, a = 1\nB = −1/2, b = −1', '\\frac{mp+q}{');
popup('całka 1/(q^2-1) dq', 'ulamki-proste', 'A = 1/2, a = 1\nB = −1/2, b = −1', '\\frac{pq+m}{');
popup('całka 1/(a^2-1) da', 'ulamki-proste', 'A = 1/2, r = 1\nB = −1/2, s = −1', '\\frac{A}{a-r}\\,da');
popup('całka 1/(a^2+3) da', 'calka-arctg', 'c = √3', '\\frac{1}{a^{2}+c^{2}}\\,da');
popup('pochodna g*h*k*sin(2f) po f', 'pochodna-zlozona', 'p(u) = sin(u), u = 2f', 'p^{\\prime}(u)\\cdot u^{\\prime}');
popup('pochodna sin((u+t+w+z+s+r+y)*x) po x', 'pochodna-zlozona', 'f(p) = sin(p), p = x(u + t + w + z + s + r + y)', 'f^{\\prime}(p)');
ok('\\mathrm i \\mathbf bez zmian', F.inLetters({ tex: '\\mathrm{ax}+\\mathbf{a}+a\\,dx' }, { a: 'm', x: 't', d: 'k' }).tex === '\\mathrm{ax}+\\mathbf{a}+m\\,dt');
ok('litery nie ruszają poleceń LaTeX-a', F.inLetters(F.FORMULAS.cramer, { a: 'p' }).tex.startsWith('W=\\begin{vmatrix}p_{1}'), F.inLetters(F.FORMULAS.cramer, { a: 'p' }).tex);

console.log('formula-popups: ' + pass + ' ok, ' + fail + ' błędów (dymków: ' + popups + ')');
process.exit(fail ? 1 : 0);
