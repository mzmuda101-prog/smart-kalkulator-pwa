// @ts-check
// Chemia K1 (plan docs/superpowers/plans/2026-12-13-chemia-k1.md): parser zapisu, bilansowanie na zestawie sprawdzonym SymPy
// (test/fixtures/chem-reactions.json, scripts/chem-check), pułapki „to matematyka, nie reakcja”, zapis tekstem i \ce.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
require(path.join(root, 'js', 'chem-elements.js'));
const C = require(path.join(root, 'js', 'chem-parse.js'));
const B = require(path.join(root, 'js', 'chem-balance.js'));
const OXM = require(path.join(root, 'js', 'chem-ox.js'));
const CORPUS = require(path.join(__dirname, 'fixtures', 'chem-reactions.json'));
require(path.join(root, 'js', 'solve-methods.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
const STEPS = require(path.join(root, 'js', 'chem-steps.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
// K2b/K2c: każda zbilansowana reakcja z korpusu ma szkolny sposób (Po kolei / Bilans elektronowy / Połówka)

let fails = 0;
/** @param {boolean} ok @param {string} msg */
function check(ok, msg) { if (!ok) { fails++; console.error('BŁĄD ' + msg); } }

// ── zestaw: każda reakcja jak w SymPy, każdy wynik „ok” przechodzi strażnika atomów i ładunku
for (const e of CORPUS) {
    const r = C.parseReaction(e.in);
    if (!r) { check(false, e.in + ': parser nie czyta'); continue; }
    const b = B.balance(r);
    if (e.out) {
        check(b.kind === 'ok' && b.coefs.join() === e.out.join(), e.in + ': ' + JSON.stringify(b, (_k, v) => typeof v === 'bigint' ? String(v) : v) + ' ≠ ' + e.out);
        if (b.kind === 'ok') check(B.isBalanced(r, b.coefs), e.in + ': strażnik atomów');
    } else {
        check(b.kind === e.error, e.in + ': rodzaj ' + b.kind + ' ≠ ' + e.error);
        if (b.kind === 'many') check(b.basis.length === e.dim, e.in + ': wymiar ' + b.basis.length + ' ≠ ' + e.dim);
    }
}

// ── to nie reakcje: zwykła matematyka, jednostki, tekst, fizyka z gwiazdką
for (const s of ['x + y = 2', 'B + C = BC', 'a = 5', 'Ala = Ola', 'P = UI', 'P = U*I', 'S = U*I', 'B*C = BC', 'C*H = O', '300 K -> C', '5 MPa -> kPa', '2 + 3 = 5', 'F = ma',
    'E = mc2', 'CO2 = 44', 'H2 + O2 = H2O', 'Fe + S = FeS', 'N2 + H2 <-> NH3', 'A ↔ B', 'C6H6 ↔ C6H6', 'NaCl = 58.44', 'H2O', 'C3H8 + O2 ->', '-> H2O', 'Xy2 + O2 -> XyO', 'co2 + h2o = c6h12o6', 'H2 + O2 -> H2O -> H2']) {
    check(C.parseReaction(s) === null, '„' + s + '” wzięte za reakcję');
}

// ── zapis: plus bez spacji, jony, hydraty, kompleksy, stany, znaki z kopiowania i skanera
/** @param {string} s */
const sides = (s) => { const r = C.parseReaction(s); return r ? C.allTerms(r).map((t) => t.formula + (t.charge ? '^' + t.charge : '') + (t.state ? '(' + t.state + ')' : '')).join(' | ') : null; };
const cases = [
    ['H2+O2->H2O', 'H2 | O2 | H2O'],
    ['H++OH-->H2O', 'H^1 | OH^-1 | H2O'],
    ['Fe^(3+) + e^(-) -> Fe^(2+)', 'Fe^3 | e^-1 | Fe^2'], // ładunek z klawisza potęgi □ⁿ
    ['H+ + OH- -> H2O', 'H^1 | OH^-1 | H2O'],
    ['Fe^3+ + 3OH^- -> Fe(OH)3', 'Fe^3 | OH^-1 | Fe(OH)3'],
    ['Fe³⁺ + e⁻ → Fe²⁺', 'Fe^3 | e^-1 | Fe^2'],
    ['C₃H₈ + O₂ → CO₂ + H₂O', 'C3H8 | O2 | CO2 | H2O'],
    ['CuSO4·5H2O -> CuSO4 + H2O', 'CuSO4*5H2O | CuSO4 | H2O'],
    ['CuSO4.5H2O -> CuSO4 + H2O', 'CuSO4*5H2O | CuSO4 | H2O'],
    ['K4[Fe(CN)6] + KMnO4 -> KCN', 'K4[Fe(CN)6] | KMnO4 | KCN'],
    ['NaCl(aq) + AgNO3(aq) -> AgCl(s) + NaNO3(aq)', 'NaCl(aq) | AgNO3(aq) | AgCl(s) | NaNO3(aq)'],
    ['N2 + 3H2 <=> 2NH3', 'N2 | H2 | NH3'],
    ['N2 + H2 ⇌ NH3', 'N2 | H2 | NH3'],
    ['Fe + O2 => Fe2O3', 'Fe | O2 | Fe2O3'], // „=>” to też strzałka, a „=” dalej zostaje dla matematyki (audyt 2027-01)
    ['H2+O2=>H2O', 'H2 | O2 | H2O'],
    ['SO4^{2-} + Ba^{2+} -> BaSO4↓', 'SO4^-2 | Ba^2 | BaSO4'],
    ['Fe + S -> FeS', 'Fe | S | FeS'],
    ['Cu2+ + NH3 -> [Cu(NH3)4]2+', 'Cu^2 | NH3 | [Cu(NH3)4]^2'], // nawias kwadratowy na cały wzór, cyfry i znak: ładunek jonu kompleksowego
    ['[Fe(CN)6]3- + e- -> [Fe(CN)6]4-', '[Fe(CN)6]^-3 | e^-1 | [Fe(CN)6]^-4'],
];
for (const [s, want] of cases) check(sides(s) === want, '„' + s + '” → ' + sides(s) + ' (miało być ' + want + ')');
check(C.parseReaction('N2 + H2 ⇌ NH3')?.arrow === '<=>', '⇌ to równowaga');
check(C.parseReaction('2H2 + O2 -> 2H2O')?.left[0].coef === '2', 'współczynnik wpisany zapamiętany');

// ── tekst i \ce
const r1 = /** @type {any} */ (C.parseReaction('C3H8 + O2 -> CO2 + H2O'));
const b1 = /** @type {any} */ (B.balance(r1));
check(C.reactionText(r1, b1.coefs) === 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O', 'tekst: ' + C.reactionText(r1, b1.coefs));
check(C.reactionCe(r1, b1.coefs.map((/** @type {bigint} */ c) => (c === 1n ? null : String(c)))) === 'C3H8 + 5O2 -> 3CO2 + 4H2O', '\\ce');
const r2 = /** @type {any} */ (C.parseReaction('MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O'));
check(C.reactionText(r2, [1, 5, 8, 1, 5, 4]) === 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O', 'jony tekstem: ' + C.reactionText(r2, [1, 5, 8, 1, 5, 4]));
check(C.reactionCe(r2, [null, '5', '8', null, '5', '4']) === 'MnO4^{-} + 5Fe^{2+} + 8H^{+} -> Mn^{2+} + 5Fe^{3+} + 4H2O', 'jony \\ce');
const hyd = /** @type {any} */ (C.parseSpecies('CuSO4*5H2O'));
check(C.speciesText(hyd) === 'CuSO₄·5H₂O', 'hydrat tekstem: ' + C.speciesText(hyd));
check(Math.abs(C.molarMass(hyd) - 249.68) < 0.01, 'masa molowa hydratu ' + C.molarMass(hyd));
check(C.parseSpecies('SO4^2-')?.charge === -2 && C.parseSpecies('Xy') === null, 'wzór z ładunkiem / nieznany pierwiastek');

// ── kroki: każde rozwiązanie poprawne w modelu, jeden polecany, każdy sposób kończy się wynikiem kalkulatora
let szkolny = 0;
for (const e of CORPUS.filter((x) => x.out)) {
    const sol = /** @type {any} */ (STEPS.solution(e.in));
    if (!sol) { check(false, e.in + ': brak kroków'); continue; }
    const err = M.validateSolution(sol, { rules: FORMULAS });
    check(!err.length, e.in + ': walidator ' + err.slice(0, 2).join('; '));
    check(sol.sposoby.filter((/** @type {any} */ sp) => sp.polecany).length === 1, e.in + ': polecany nie jest jeden');
    const want = B.evaluate(e.in).text;
    for (const sp of sol.sposoby) {
        const steps = M.flattenVariant(sp.elementy), last = steps[steps.length - 1];
        check(last.po.tekst === want && sol.wynik.tekst === want, e.in + ' [' + sp.nazwa + ']: koniec ' + last.po.tekst + ' ≠ ' + want);
        check(steps.every((/** @type {any} */ k) => k.stwierdzenie || (k.reguła && /\S/.test(k.dlaczego))), e.in + ' [' + sp.nazwa + ']: krok bez reguły albo bez „dlaczego”');
    }
    if (sol.sposoby.some((/** @type {any} */ sp) => sp.rodzaj === 'szkoła')) szkolny++;
}
check(szkolny === CORPUS.filter((x) => x.out).length, 'szkolny sposób w ' + szkolny + '/' + CORPUS.filter((x) => x.out).length + ' reakcjach');
check(STEPS.solution('Na + Cl2 -> NaBr') === null && STEPS.solution('x + 2 = 5') === null, 'kroki tylko dla reakcji, które da się zbilansować');

// ── ściąga: każdy przykład chemii daje dokładnie obiecaną reakcję (help-examples sprawdza tylko liczby)
global.window = global.window || /** @type {any} */ (globalThis);
require(path.join(root, 'command-definitions.js'));
const sec = global.window.MATM0_COMMAND_DEFINITIONS.calculator.find((/** @type {any} */ x) => /^Chemia/.test(x.title || ''));
check(!!sec, 'ściąga: brak sekcji Chemia');
for (const it of (sec && sec.items) || []) {
    if (!it.command || /^masa molowa/.test(it.command)) continue;
    const got = OXM.evaluate(it.command) || B.evaluate(it.command);
    check(!!got && got.text.replace(/\u00a0/g, ' ') === it.yields, 'ściąga: ' + it.command + ' → ' + (got && got.text) + ' (obiecane ' + it.yields + ')');
}
delete global.window; // dalej bez okna: wtyczki nie piszą ostrzeżeń jak w przeglądarce

// ── wynik albo komunikat dla wpisów z telefonu i literówek (przegląd 2026-12-13: nic „pewnie złego”)
for (const [s, want] of [
    ['Zn + H+ -> Zn2+ + H2', 'Zn + 2H⁺ → Zn²⁺ + H₂'], // metal, cyfra, znak: ładunek, nie indeks
    ['Fe3+ + e- -> Fe2+', 'Fe³⁺ + e⁻ → Fe²⁺'],
    ['Ca2+ + CO3^2- -> CaCO3', 'Ca²⁺ + CO₃²⁻ → CaCO₃'],
    ['MgSO4*H2O -> MgSO4 + H2O', 'MgSO₄·H₂O → MgSO₄ + H₂O'], // hydrat bez cyfry po kropce
    ['C3H8 + O2 -> CO2 + H2O =', 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O'],
]) { const got = B.evaluate(s); check(!!got && got.text === want && !got.error, '„' + s + '” → ' + (got && got.text)); }
for (const [s, re] of [
    ['O2- + H+ -> H2O', /niejednoznaczny: O\^2- .* O2\^-/], // niemetal: O²⁻ czy O₂⁻ — pytamy
    ['NaOH + HCL -> NaCl + H2O', /Nie znam pierwiastka L .*HCL/],
    ['co2 + h2o -> c6h12o6 + o2', /wielką literą/],
    ['Na -> Na', /te same substancje/],
    ['H + H -> H2', /dwa razy/],
]) { const got = B.evaluate(s); check(!!got && !!got.error && re.test(got.text), '„' + s + '” → ' + (got && got.text)); }
for (const s of ['lim x->0 sin(x)/x', '5 km -> m', 'x -> y', 'a -> b']) check(B.evaluate(s) === null, '„' + s + '” to nie chemia, a jest komunikat');

// ── polszczyzna kroków: dopełniacz po „brakuje”, bez „więc …, więc …” w jednym zdaniu
for (const e of CORPUS.filter((x) => x.out)) {
    const sol = /** @type {any} */ (STEPS.solution(e.in));
    for (const sp of (sol && sol.sposoby) || []) for (const k of M.flattenVariant(sp.elementy)) {
        check(!/brakuje \d+ atomy?(?=[ ,.])|brakuje 1 atomów/.test(k.dlaczego), e.in + ': „' + k.dlaczego + '”');
        check(!k.dlaczego.split('. ').some((z) => (z.match(/(?:^|[\s,])więc(?=\s)/g) || []).length > 1), e.in + ': podwójne „więc”: ' + k.dlaczego);
    }
}

// ── rysunek w polu (drawLatex): te same reakcje co odczyt, każdy znak wpisu ma swoje miejsce w rysunku, kawałki się nie nakładają.
//    Zestaw i każdy prefiks pisania znak po znaku — kursor (←/→, stuknięcie) stoi tam, gdzie w tekście
{
    const inputs = new Set(CORPUS.map((e) => e.in).concat(cases.map((c) => c[0]), ['zbilansuj C3H8 + O2 -> CO2 + H2O', 'C₃H₈ + O₂ → CO₂ + H₂O', 'C3H8 + O2 -> CO2 + H2O =']));
    for (const x of [...inputs]) for (let k = 1; k < x.length; k++) inputs.add(x.slice(0, k));
    let drawn = 0;
    for (const x of inputs) {
        const tex = C.drawLatex(x), ce = C.drawCe(x);
        check(!!tex === !!ce, '„' + x + '”: rysunek w polu ' + !!tex + ', mhchem ' + !!ce);
        if (!tex) continue;
        drawn++;
        const at = [...tex.matchAll(/at=(\d+)-(\d+)/g)].map((m) => [+m[1], +m[2]]).sort((p, q) => p[0] - q[0]);
        const cut = /^(?:zbilansuj|zbilansować|bilansuj|balance) |\s*[=?]+\s*$/gi;
        const want = x.replace(cut, (m) => ' '.repeat(m.length));
        for (let i = 0; i < want.length; i++) {
            if (/\s|[\^{}]/.test(want[i]) || (want[i] === '(' && /^\(\d*[+-]/.test(want.slice(i))) || (want[i] === ')' && /[+-]\)$/.test(want.slice(0, i + 1)))) continue; // ^{2+}, ^(2+) — opakowanie ładunku
            check(at.some(([a, b]) => a <= i && i < b), '„' + x + '”: znak ' + i + ' („' + want[i] + '”) bez miejsca w rysunku');
        }
        if (x.startsWith('zbilansuj ')) check(at[0][0] === 0 && at[0][1] === 9, '„' + x + '”: słowo „zbilansuj” jednym klockiem');
        for (let i = 1; i < at.length; i++) check(at[i][0] >= at[i - 1][1], '„' + x + '”: nakładają się ' + at[i - 1] + ' i ' + at[i]);
        check(at.every(([a, b]) => 0 <= a && a < b && b <= x.length), '„' + x + '”: zakres poza wpisem');
    }
    check(drawn > 1100, 'rysunków w polu tylko ' + drawn);
    // słowo polecenia z dwukropkiem: cały dwukropek w klocku, także bez spacji po nim
    for (const word of ['uzgodnij:', 'uzgodnij', 'uzgodnij reakcję:']) for (const gap of word.endsWith(':') ? ['', ' '] : [' ']) {
        const tex = String(C.drawLatex(word + gap + 'Fe + O2 => Fe2O3'));
        check(tex.startsWith('\\htmlData{at=0-' + word.length + ',unit=1}{\\text{' + word + '}}'), '„' + word + gap + '”: słowo z dwukropkiem jednym klockiem: ' + tex.slice(0, 60));
    }
    // ładunek to jeden kawałek u góry, nie cyfra w indeksie: Zn²⁺ (cyfra i znak razem), [Cu(NH₃)₄]²⁺
    check(/\^\{\\htmlData\{at=2-4\}\{2\{\+\}\}\}/.test(String(C.drawLatex('Zn2+ -> Zn'))), 'Zn2+: ładunek 2+ jednym kawałkiem: ' + C.drawLatex('Zn2+ -> Zn'));
}

// ── „CO2+” na końcu: na razie jon (jak w mhchem), → w polu robi z „+” plus między wzorami; podpowiedź zamiast „nie da się”
for (const [s, at] of [['C3H8 + O2 -> CO2+', 16], ['Na + Cl2 -> NaCl+', 16], ['zbilansuj H2 + O2 -> H2O+', 24]]) {
    const t = C.chargeTail(s);
    check(!!t && t.at === at, '„' + s + '”: końcowy + to ładunek do zamiany, jest ' + JSON.stringify(t));
    const got = /** @type {any} */ (B.evaluate(s));
    check(!!got && !got.error && got.text === null && got.chemHint === C.speciesText(/** @type {any} */ (C.allTerms(/** @type {any} */ (C.parseReaction(s))).pop())) + ' to jon. Plus: spacja przed +', '„' + s + '” → ' + JSON.stringify(got));
    const fixed = s.slice(0, at) + ' +';
    check(C.parseReaction(fixed) === null && !!C.drawCe(fixed) && /^\S/.test(C.drawCe(fixed)) && / \+$/.test(String(C.drawCe(fixed))), '„' + fixed + '”: po → plus czeka na następny wzór');
}
for (const s of ['Zn -> Zn2+', 'H2 -> 2H^+', 'Fe -> Fe^(2+)', 'C3H8 + O2 -> CO2 +', 'C3H8 + O2 -> CO2+ ', 'H2+', 'x -> y+']) check(C.chargeTail(s) === null, '„' + s + '”: to nie niejednoznaczny „+” na końcu');
for (const [s, text] of [['H2O -> OH- + H+', 'H₂O → OH⁻ + H⁺'], ['MnO4^- + Fe^{2+} + H^+ -> Mn^{2+} + Fe3+ + H2O+', 'MnO₄⁻ + Fe²⁺ + 8H⁺ → Mn²⁺ + Fe³⁺ + 4H₂O⁺']]) {
    const got = /** @type {any} */ (B.evaluate(s)); // bilansuje się z jonem na końcu: wynik zostaje, a podpowiedź mówi, jak czytamy „+”
    check(got.text === text && /to jon\. Plus/.test(got.chemHint), '„' + s + '” → ' + JSON.stringify(got));
}
check(!/** @type {any} */ (B.evaluate('C3H8 + O2 -> CO2 + H2O')).chemHint, 'zwykła reakcja bez podpowiedzi');
for (const [s, hint] of [['C3H8 + O2 ->', 'Wpisz produkty reakcji'], ['C3H8 + O2 -> CO2 +', 'Wpisz następny wzór'], ['zbilansuj C3H8 + O2 -> CO2 +', 'Wpisz następny wzór'], ['C3H8 + -> CO2', 'Wpisz następny wzór']]) {
    const got = /** @type {any} */ (B.evaluate(s));
    check(!!got && !got.error && got.chemHint === hint, '„' + s + '” w trakcie pisania → ' + JSON.stringify(got));
}
check(/Nie znam pierwiastka Xy/.test(String(/** @type {any} */ (B.evaluate('Xy + O2 -> CO2 +')).text)), 'zły wzór wcześniej dalej z komunikatem mimo „+” na końcu');
// plus bez spacji (H2S+HNO3, nagranie z telefonu 2026-12-13): komunikat wskazuje naprawdę zły wzór, nie dwa dobre sklejone
check(/** @type {any} */ (B.evaluate('H2S+HNO3 -> H2SO4 + NO +')).chemHint === 'Wpisz następny wzór', 'H2S+HNO3 … NO + to wpis w trakcie pisania');
for (const [s, re] of [['H2S+HNO3 -> H2SO4 + NO + Xy', /pierwiastka Xy/], ['NaOH+HCL -> NaCl + H2O', /we wzorze HCL/], ['co2+h2o -> c6h12o6 + o2', /nie co2\)/], ['O2-+H+ -> H2O', /Zapis O2- jest niejednoznaczny/]]) {
    check(re.test(String(/** @type {any} */ (B.evaluate(s)).text)), '„' + s + '” → ' + JSON.stringify(B.evaluate(s)));
}

// ── powody „nie da się”: pierwiastek tylko po jednej stronie
const none = /** @type {any} */ (B.balance(/** @type {any} */ (C.parseReaction('Na + Cl2 -> NaBr'))));
check(none.kind === 'none' && none.element === 'Cl' && none.side === 'left', 'powód: Cl tylko po lewej, jest ' + JSON.stringify(none));

// ── audyt 2027-01: „uzgodnij”, „=>”, kolejność sposobów i zdanie o wzorze startowym (współczynniki: uzgodnione ręcznie)
for (const [s, text] of [['uzgodnij Fe + O2 => Fe2O3', '4Fe + 3O₂ → 2Fe₂O₃'], ['uzgodnij: Fe + O2 => Fe2O3', '4Fe + 3O₂ → 2Fe₂O₃'], ['uzgodnij:Fe + O2 => Fe2O3', '4Fe + 3O₂ → 2Fe₂O₃'], ['uzgodnij reakcję:Fe + O2 => Fe2O3', '4Fe + 3O₂ → 2Fe₂O₃'], ['Zbilansuj: H2 + O2 -> H2O', '2H₂ + O₂ → 2H₂O'], ['uzgodnij reakcję: CH4 + O2 -> CO2 + H2O', 'CH₄ + 2O₂ → CO₂ + 2H₂O'], ['zbilansuj C3H8 + O2 -> CO2 + H2O', 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O']])
    check(/** @type {any} */ (B.evaluate(s)).text === text, s + ' → ' + JSON.stringify(/** @type {any} */ (B.evaluate(s)).text));
for (const s of ['x => 5', 'a => b', 'p => q']) check(C.parseReaction(s) === null, '„' + s + '” wzięte za reakcję');
/** @param {string} q */
const ids = (q) => /** @type {any} */ (STEPS.solution(q)).sposoby.map((/** @type {any} */ sp) => sp.id).join();
for (const q of ['C3H8 + O2 -> CO2 + H2O', 'CH4 + O2 -> CO2 + H2O', 'Fe + O2 -> Fe2O3', 'N2 + H2 -> NH3', 'C2H5OH + O2 -> CO2 + H2O', 'C + O2 -> CO'])
    check(ids(q).startsWith('chem-po-kolei,chem-bilans-e'), q + ': po kolei pierwsze, bilans elektronowy obok → ' + ids(q));
for (const q of ['Cu + HNO3 -> Cu(NO3)2 + NO + H2O', 'NH3 + O2 -> NO + H2O', 'FeS2 + O2 -> Fe2O3 + SO2', 'Zn + HCl -> ZnCl2 + H2'])
    check(ids(q).startsWith('chem-bilans-e'), q + ': prawdziwy redoks dalej zaczyna od elektronów → ' + ids(q));
/** @param {string} q */
const start = (q) => M.flattenVariant(/** @type {any} */ (STEPS.solution(q)).sposoby[0].elementy)[1].dlaczego;
check(/^Najwięcej atomów \(po 7\) mają H₂SO₄ i Na₂SO₄, więc bierzemy pierwszy z nich\./.test(start('NaOH + H2SO4 -> Na2SO4 + H2O')), start('NaOH + H2SO4 -> Na2SO4 + H2O'));
check(/^To wzór z największą liczbą atomów/.test(start('C3H8 + O2 -> CO2 + H2O')), start('C3H8 + O2 -> CO2 + H2O'));

console.log('chem: zestaw ' + CORPUS.length + ' reakcji' + (fails ? ', BŁĘDY: ' + fails : ', OK'));
process.exit(fails ? 1 : 0);
