// @ts-check
// Chemia K2b i K2c (plan docs/superpowers/plans/2026-12-13-chemia-k2.md):
// - K2b: bilans elektronowy (js/chem-redox.js), dokładne ułamki BigInt, NWW, dysproporcjonowanie,
//   synproporcjonowanie, wiele pierwiastków w jednym związku (FeS2, As2S3), ułamkowe stopnie średnie.
// - K2c: metoda jonowo-elektronowa (połówki w środowisku kwaśnym, zasadowym i obojętnym),
//   dopisywanie brakujących H2O/H+/OH-, pytanie o środowisko (decyzja 2), półreakcje jako wpis,
//   wiele rozwiązań (KMnO4 + H2O2 — decyzja 3).
// Każda połówka i całe równanie sprawdzane matematycznie na dokładnym BigInt (zachowanie atomów i ładunku).
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
require(path.join(root, 'js', 'chem-elements.js'));
const C = require(path.join(root, 'js', 'chem-parse.js'));
const B = require(path.join(root, 'js', 'chem-balance.js'));
const OX = require(path.join(root, 'js', 'chem-ox.js'));
const RX = require(path.join(root, 'js', 'chem-redox.js'));
require(path.join(root, 'js', 'solve-methods.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
const STEPS = require(path.join(root, 'js', 'chem-steps.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const CORPUS = require(path.join(__dirname, 'fixtures', 'chem-reactions.json'));

let fails = 0;
let passed = 0;
/** @param {boolean} ok @param {string} msg */
function check(ok, msg) {
    if (ok) { passed++; return; }
    fails++;
    console.error('BŁĄD ' + msg);
}

/**
 * niezależny strażnik zachowania atomów i ładunku dla dowolnej połówki { left: {sp, coef}[], right: {sp, coef}[] }
 * @param {{left: {sp: any, coef: bigint}[], right: {sp: any, coef: bigint}[]}} half
 * @returns {string|null} null = OK, inaczej opis błędu
 */
function verifyHalf(half) {
    /** @type {Record<string, bigint>} */ const atoms = {};
    let charge = 0n;
    for (const item of half.left) {
        if (item.coef <= 0n) return 'niedodatni współczynnik po lewej: ' + item.coef;
        for (const [el, n] of Object.entries(item.sp.atoms)) atoms[el] = (atoms[el] || 0n) + item.coef * BigInt(n);
        charge += item.coef * BigInt(item.sp.charge);
    }
    for (const item of half.right) {
        if (item.coef <= 0n) return 'niedodatni współczynnik po prawej: ' + item.coef;
        for (const [el, n] of Object.entries(item.sp.atoms)) atoms[el] = (atoms[el] || 0n) - item.coef * BigInt(n);
        charge -= item.coef * BigInt(item.sp.charge);
    }
    for (const [el, diff] of Object.entries(atoms)) {
        if (diff !== 0n) return 'niezgoda atomów ' + el + ': różnica ' + diff;
    }
    if (charge !== 0n) return 'niezgoda ładunku: różnica ' + charge;
    return null;
}

// ── 1. Zestaw ≥ 35 zróżnicowanych reakcji redoks (K2b + K2c)
/**
 * @typedef {{
 *   in: string,
 *   wantText?: string,
 *   wantCoefs?: number[],
 *   wantMedium?: 'acidic'|'basic'|'neutral'|null,
 *   ionic?: boolean,
 *   added?: string[],
 *   many?: boolean,
 *   cat: string
 * }} RedoxCase
 */
/** @type {RedoxCase[]} */
const REDOX_CASES = [
    // ── Molekularne klasyczne (szkoła + matura + studia)
    { in: 'KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', wantCoefs: [2, 16, 2, 2, 5, 8], cat: 'mol-klasyczne' },
    { in: 'K2Cr2O7 + FeSO4 + H2SO4 -> K2SO4 + Cr2(SO4)3 + Fe2(SO4)3 + H2O', wantCoefs: [1, 6, 7, 1, 1, 3, 7], cat: 'mol-klasyczne' },
    { in: 'Cu + HNO3 -> Cu(NO3)2 + NO + H2O', wantCoefs: [3, 8, 3, 2, 4], cat: 'mol-klasyczne' },
    { in: 'Cu + HNO3 -> Cu(NO3)2 + NO2 + H2O', wantCoefs: [1, 4, 1, 2, 2], cat: 'mol-klasyczne' },
    { in: 'Zn + HNO3 -> Zn(NO3)2 + NH4NO3 + H2O', wantCoefs: [4, 10, 4, 1, 3], cat: 'mol-klasyczne' },
    { in: 'KMnO4 + FeSO4 + H2SO4 -> K2SO4 + MnSO4 + Fe2(SO4)3 + H2O', wantCoefs: [2, 10, 8, 1, 2, 5, 8], cat: 'mol-klasyczne' },
    { in: 'KMnO4 + Na2SO3 + H2SO4 -> K2SO4 + MnSO4 + Na2SO4 + H2O', wantCoefs: [2, 5, 3, 1, 2, 5, 3], cat: 'mol-klasyczne' },
    { in: 'KMnO4 + K2C2O4 + H2SO4 -> K2SO4 + MnSO4 + CO2 + H2O', wantCoefs: [2, 5, 8, 6, 2, 10, 8], cat: 'mol-klasyczne' },
    // ── Wiele pierwiastków zmienia stopień w jednym związku (FeS2, As2S3, Cu2S)
    { in: 'FeS2 + O2 -> Fe2O3 + SO2', wantCoefs: [4, 11, 2, 8], cat: 'wielo-pierwiastkowe' },
    { in: 'As2S3 + HNO3 + H2O -> H3AsO4 + H2SO4 + NO', wantCoefs: [3, 28, 4, 6, 9, 28], cat: 'wielo-pierwiastkowe' },
    { in: 'Cu2S + HNO3 -> Cu(NO3)2 + H2SO4 + NO + H2O', wantCoefs: [3, 22, 6, 3, 10, 8], cat: 'wielo-pierwiastkowe' },
    // ── Dysproporcjonowanie i synproporcjonowanie + wewnątrzcząsteczkowy
    { in: 'Cl2 + NaOH -> NaCl + NaClO + H2O', wantCoefs: [1, 2, 1, 1, 1], cat: 'dysproporcjonowanie' },
    { in: 'Cl2 + KOH -> KCl + KClO3 + H2O', wantCoefs: [3, 6, 5, 1, 3], cat: 'dysproporcjonowanie' },
    { in: 'H2O2 -> H2O + O2', wantCoefs: [2, 2, 1], cat: 'dysproporcjonowanie' },
    { in: 'KI + KIO3 + H2SO4 -> I2 + K2SO4 + H2O', wantCoefs: [5, 1, 3, 3, 3, 3], cat: 'synproporcjonowanie' },
    { in: 'KClO3 + HCl -> KCl + Cl2 + H2O', wantCoefs: [1, 6, 1, 3, 3], cat: 'synproporcjonowanie' },
    { in: 'NH4NO3 -> N2O + H2O', wantCoefs: [1, 1, 2], cat: 'synproporcjonowanie' },
    { in: '(NH4)2Cr2O7 -> Cr2O3 + N2 + H2O', wantCoefs: [1, 1, 1, 4], cat: 'wewnatrzczasteczkowy' },
    // ── Organiczne i ułamkowe średnie stopnie (K2Cr2O7, C2H5OH, Na2S2O3, Fe3O4)
    { in: 'C2H5OH + K2Cr2O7 + H2SO4 -> CH3COOH + Cr2(SO4)3 + K2SO4 + H2O', wantCoefs: [3, 2, 8, 3, 2, 2, 11], cat: 'organiczne' },
    { in: 'C3H8 + O2 -> CO2 + H2O', wantCoefs: [1, 5, 3, 4], cat: 'organiczne' },
    { in: 'Na2S2O3 + I2 -> Na2S4O6 + NaI', wantCoefs: [2, 1, 1, 2], cat: 'ulamkowe' },
    { in: 'Fe3O4 + H2 -> Fe + H2O', wantCoefs: [1, 4, 3, 4], cat: 'ulamkowe' },
    // ── Jonowe kwaśne (pełne)
    { in: 'MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O', wantCoefs: [1, 5, 8, 1, 5, 4], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'Cr2O7^2- + I^- + H^+ -> Cr^3+ + I2 + H2O', wantCoefs: [1, 6, 14, 2, 3, 7], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'Cr2O7^2- + Fe^2+ + H^+ -> Cr^3+ + Fe^3+ + H2O', wantCoefs: [1, 6, 14, 2, 6, 7], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'MnO4^- + C2O4^2- + H^+ -> Mn^2+ + CO2 + H2O', wantCoefs: [2, 5, 16, 2, 10, 8], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'Cu + NO3^- + H^+ -> Cu^2+ + NO + H2O', wantCoefs: [3, 2, 8, 3, 2, 4], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'Zn + NO3^- + H^+ -> Zn^2+ + NH4^+ + H2O', wantCoefs: [4, 1, 10, 4, 1, 3], wantMedium: 'acidic', ionic: true, cat: 'jonowe-kwasne' },
    { in: 'Cr2O7^2- + C2H5OH + H^+ -> Cr^3+ + CH3COOH + H2O', wantCoefs: [2, 3, 16, 4, 3, 11], wantMedium: 'acidic', ionic: true, cat: 'jonowe-organiczne' },
    // ── Jonowe zasadowe i obojętne (pełne)
    { in: 'MnO4^- + SO3^2- + OH^- -> MnO4^2- + SO4^2- + H2O', wantCoefs: [2, 1, 2, 2, 1, 1], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    { in: 'Cl2 + OH^- -> Cl^- + ClO3^- + H2O', wantCoefs: [3, 6, 5, 1, 3], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    { in: 'P4 + OH^- + H2O -> PH3 + H2PO2^-', wantCoefs: [1, 3, 3, 1, 3], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    { in: 'NO2 + OH^- -> NO2^- + NO3^- + H2O', wantCoefs: [2, 2, 1, 1, 1], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    { in: 'MnO4^- + I^- + H2O -> MnO2 + IO3^- + OH^-', wantCoefs: [2, 1, 1, 2, 1, 2], wantMedium: 'basic', ionic: true, cat: 'jonowe-obojetne' },
    { in: 'Cr(OH)3 + ClO^- + OH^- -> CrO4^2- + Cl^- + H2O', wantCoefs: [2, 3, 4, 2, 3, 5], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    { in: 'Zn + NO3^- + OH^- + H2O -> [Zn(OH)4]^2- + NH3', wantCoefs: [4, 1, 7, 6, 4, 1], wantMedium: 'basic', ionic: true, cat: 'jonowe-zasadowe' },
    // ── Dopisywanie brakujących H2O / H+ / OH- (środowisko podane słowami PL/EN lub częściowo obecne)
    { in: 'MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+ w środowisku kwaśnym', wantText: 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O', wantMedium: 'acidic', ionic: true, added: ['H+', 'H2O'], cat: 'dopisywanie-kwasne' },
    { in: 'Cr2O7^2- + I^- -> Cr^3+ + I2 acidic', wantText: 'Cr₂O₇²⁻ + 6I⁻ + 14H⁺ → 2Cr³⁺ + 3I₂ + 7H₂O', wantMedium: 'acidic', ionic: true, added: ['H+', 'H2O'], cat: 'dopisywanie-kwasne' },
    { in: 'MnO4^- + C2O4^2- + H^+ -> Mn^2+ + CO2', wantText: '2MnO₄⁻ + 5C₂O₄²⁻ + 16H⁺ → 2Mn²⁺ + 10CO₂ + 8H₂O', wantMedium: 'acidic', ionic: true, added: ['H2O'], cat: 'dopisywanie-h2o' },
    { in: 'MnO4^- + I^- -> MnO2 + IO3^- w środowisku zasadowym', wantText: '2MnO₄⁻ + I⁻ + H₂O → 2MnO₂ + IO₃⁻ + 2OH⁻', wantMedium: 'basic', ionic: true, added: ['H2O', 'OH-'], cat: 'dopisywanie-zasadowe' },
    { in: 'MnO4^- + SO3^2- -> MnO4^2- + SO4^2- basic', wantText: '2MnO₄⁻ + SO₃²⁻ + 2OH⁻ → 2MnO₄²⁻ + SO₄²⁻ + H₂O', wantMedium: 'basic', ionic: true, added: ['OH-', 'H2O'], cat: 'dopisywanie-zasadowe' },
    { in: 'Cl2 -> Cl^- + ClO3^- w środowisku zasadowym', wantText: '3Cl₂ + 6OH⁻ → 5Cl⁻ + ClO₃⁻ + 3H₂O', wantMedium: 'basic', ionic: true, added: ['OH-', 'H2O'], cat: 'dopisywanie-zasadowe' },
    { in: 'MnO4^- + I^- -> MnO2 + IO3^- w środowisku obojętnym', wantText: '2MnO₄⁻ + I⁻ + H₂O → 2MnO₂ + IO₃⁻ + 2OH⁻', wantMedium: 'neutral', ionic: true, added: ['H2O', 'OH-'], cat: 'dopisywanie-obojetne' },
    { in: 'MnO4^- + SO3^2- -> MnO2 + SO4^2- w środowisku obojętnym', wantText: '2MnO₄⁻ + 3SO₃²⁻ + H₂O → 2MnO₂ + 3SO₄²⁻ + 2OH⁻', wantMedium: 'neutral', ionic: true, added: ['H2O', 'OH-'], cat: 'dopisywanie-obojetne' },
    { in: 'I2 + Cl2 -> IO3^- + Cl^- w środowisku obojętnym', wantText: 'I₂ + 5Cl₂ + 6H₂O → 2IO₃⁻ + 10Cl⁻ + 12H⁺', wantMedium: 'neutral', ionic: true, added: ['H2O', 'H+'], cat: 'dopisywanie-obojetne' },
    { in: 'As2S3 + NO3^- -> H3AsO4 + SO4^2- + NO w środowisku kwaśnym', wantText: '3As₂S₃ + 28NO₃⁻ + 10H⁺ + 4H₂O → 6H₃AsO₄ + 9SO₄²⁻ + 28NO', wantMedium: 'acidic', ionic: true, added: ['H+', 'H2O'], cat: 'dopisywanie-wielo' },
    // ── H2O2 (utlenianie, redukcja, wiele rozwiązań — decyzja 3)
    { in: 'I^- + H2O2 + H^+ -> I2 + H2O', wantCoefs: [2, 1, 2, 1, 2], wantMedium: 'acidic', ionic: true, cat: 'h2o2' },
    { in: 'MnO4^- + H2O2 -> Mn^2+ + O2 w środowisku kwaśnym', wantText: '2MnO₄⁻ + 5H₂O₂ + 6H⁺ → 2Mn²⁺ + 5O₂ + 8H₂O', wantMedium: 'acidic', ionic: true, added: ['H+', 'H2O'], cat: 'h2o2' },
    { in: 'KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O', wantCoefs: [2, 5, 3, 1, 2, 5, 8], many: true, cat: 'wiele-rozwiazan' },
    { in: 'MnO4^- + H2O2 + H^+ -> Mn^2+ + O2 + H2O', wantCoefs: [2, 5, 6, 2, 5, 8], wantMedium: 'acidic', ionic: true, many: true, cat: 'wiele-rozwiazan' },
    { in: 'Cr2O7^2- + H2O2 + H^+ -> Cr^3+ + O2 + H2O', wantCoefs: [1, 3, 8, 2, 3, 7], wantMedium: 'acidic', ionic: true, many: true, cat: 'wiele-rozwiazan' },
];

check(REDOX_CASES.length >= 35, 'zestaw testowy ma mieć >= 35 reakcji, ma ' + REDOX_CASES.length);

const SIMPLE = new Set(['C3H8 + O2 -> CO2 + H2O']);
for (const tc of REDOX_CASES) {
    const ev = B.evaluate(tc.in);
    check(!!ev && !ev.error && typeof ev.text === 'string', tc.in + ': evaluate → ' + JSON.stringify(ev));
    if (tc.wantText) check(ev && ev.text === tc.wantText, tc.in + ': tekst ' + (ev && ev.text) + ' ≠ ' + tc.wantText);

    const resolved = RX.resolve(tc.in);
    check(!!resolved && resolved.kind === 'ok', tc.in + ': RX.resolve → ' + JSON.stringify(resolved && resolved.kind));
    if (!resolved || resolved.kind !== 'ok') continue;
    check(B.isBalanced(resolved.r, resolved.coefs), tc.in + ': strażnik atomów i ładunku całego równania');
    if (tc.wantCoefs) check(resolved.coefs.join() === tc.wantCoefs.join(), tc.in + ': coefs ' + resolved.coefs.join() + ' ≠ ' + tc.wantCoefs.join());
    if (tc.wantText) check(C.reactionText(resolved.r, resolved.coefs) === tc.wantText, tc.in + ': reactionText ≠ ' + tc.wantText);
    if (tc.added) {
        const addedAll = (resolved.addedLeft || []).concat(resolved.addedRight || []).map((/** @type {any} */ x) => x.formula + (x.charge ? (x.charge > 0 ? '+' : '-') : ''));
        for (const a of tc.added) check(addedAll.includes(a), tc.in + ': oczekiwano dopisania ' + a + ', dopisano ' + addedAll.join(', '));
    }

    // K2b: bilans elektronowy
    const eb = RX.electronBalance(resolved.r, resolved.rx);
    check(!!eb, tc.in + ': brak bilansu elektronowego');
    if (eb) {
        check(eb.ox.e > 0n && eb.red.e > 0n, tc.in + ': e > 0');
        check(eb.ox.e * eb.multOx === eb.red.e * eb.multRed, tc.in + ': oddane e⁻ ≠ przyjęte e⁻');
        check(eb.ox.e * eb.multOx === eb.lcmE, tc.in + ': iloczyn ≠ NWW');
    }

    // K2c: połówki jonowo-elektronowe dla reakcji jonowych
    if (tc.ionic) {
        const hr = RX.halfReactions(resolved.r, resolved.medium || tc.wantMedium || undefined);
        check(!!hr, tc.in + ': brak połówek jonowo-elektronowych');
        if (hr) {
            const errOx = verifyHalf(hr.ox.final);
            const errRed = verifyHalf(hr.red.final);
            check(!errOx, tc.in + ': połówka utleniania: ' + errOx);
            check(!errRed, tc.in + ': połówka redukcji: ' + errRed);
            if (hr.ox.acidic) check(!verifyHalf(hr.ox.acidic), tc.in + ': połówka utleniania (etap kwaśny): ' + verifyHalf(hr.ox.acidic));
            if (hr.red.acidic) check(!verifyHalf(hr.red.acidic), tc.in + ': połówka redukcji (etap kwaśny): ' + verifyHalf(hr.red.acidic));
            check(hr.ox.e * hr.multOx === hr.red.e * hr.multRed, tc.in + ': połówki: oddane e⁻ ≠ przyjęte e⁻');
            check(B.isBalanced(hr.combined.r, hr.combined.coefs), tc.in + ': złożone połówki niezbilansowane');
            // zgodność ze zbilansowaniem (te same współczynniki po ujednoliceniu zbioru substancji)
            const mapA = new Map(C.allTerms(resolved.r).map((/** @type {any} */ t, /** @type {number} */ i) => [(i < resolved.r.left.length ? 'L:' : 'R:') + t.formula + '^' + t.charge, resolved.coefs[i]]));
            const mapB = new Map(C.allTerms(hr.combined.r).map((/** @type {any} */ t, /** @type {number} */ i) => [(i < hr.combined.r.left.length ? 'L:' : 'R:') + t.formula + '^' + t.charge, hr.combined.coefs[i]]));
            check(mapA.size === mapB.size && [...mapA.entries()].every(([k, v]) => mapB.get(k) === v), tc.in + ': złożenie połówek ≠ zbilansowanie K1');
        }
    }

    // Kroki (model + walidator + zgodność wyniku)
    const sol = /** @type {any} */ (STEPS.solution(tc.in));
    check(!!sol, tc.in + ': brak kroków');
    if (sol) {
        const err = M.validateSolution(sol, { rules: FORMULAS });
        check(!err.length, tc.in + ': walidator kroków: ' + err.slice(0, 3).join('; '));
        const ids = sol.sposoby.map((/** @type {any} */ s) => s.id);
        check(ids.includes('chem-bilans-e'), tc.in + ': brak sposobu Bilans elektronowy (' + ids.join(', ') + ')');
        if (tc.ionic) {
            check(ids.includes('chem-jonowo'), tc.in + ': brak sposobu Jonowo-elektronowo (' + ids.join(', ') + ')');
            const ord = M.orderSposoby(sol.sposoby).map((/** @type {any} */ s) => s.id);
            check(ord[0] === 'chem-bilans-e' && ord[1] === 'chem-jonowo', tc.in + ': kolejność sposobów ' + ord.join(' -> '));
        } else {
            check(!ids.includes('chem-jonowo'), tc.in + ': reakcja cząsteczkowa nie powinna mieć Jonowo-elektronowo');
            const ord = M.orderSposoby(sol.sposoby).map((/** @type {any} */ s) => s.id);
            // proste spalanie i synteza: „Po kolei” pierwsze, bilans elektronowy obok (audyt 2027-01)
            const want = SIMPLE.has(tc.in) ? 'chem-po-kolei,chem-bilans-e' : 'chem-bilans-e';
            check(ord.join().startsWith(want), tc.in + ': kolejność sposobów ma zaczynać się od ' + want + ' (' + ord.join(' -> ') + ')');
        }
        check(sol.sposoby.filter((/** @type {any} */ s) => s.polecany).length === 1, tc.in + ': dokładnie jeden polecany sposób');
        for (const sp of sol.sposoby) {
            const ks = M.flattenVariant(sp.elementy), last = ks[ks.length - 1];
            check(last.po.tekst === ev.text && sol.wynik.tekst === ev.text, tc.in + ' [' + sp.nazwa + ']: koniec ' + last.po.tekst + ' ≠ ' + ev.text);
            check(ks.every((/** @type {any} */ k) => k.stwierdzenie || (k.reguła && /\S/.test(k.dlaczego))), tc.in + ' [' + sp.nazwa + ']: krok bez reguły lub dlaczego');
            check(ks.every((/** @type {any} */ k) => !/\$[^$]*\\frac\{[^}]*\}\{1\}/.test(k.dlaczego)), tc.in + ' [' + sp.nazwa + ']: ułamek /1 w zdaniu');
        }
        if (tc.many) {
            const alg = sol.sposoby.find((/** @type {any} */ s) => s.id === 'chem-algebra');
            check(!!alg && M.flattenVariant(alg.elementy).some((/** @type {any} */ k) => /więcej|nieskończenie|niezależn/i.test(k.dlaczego)), tc.in + ': Algebraicznie ma wyjaśniać wiele rozwiązań');
            const be = sol.sposoby.find((/** @type {any} */ s) => s.id === 'chem-bilans-e');
            check(!!be && M.flattenVariant(be.elementy).some((/** @type {any} */ k) => /założen|więcej|cały/i.test(k.dlaczego)), tc.in + ': Bilans elektronowy ma podać założenie przy wielu rozwiązaniach');
        }
    }
}

// ── 2. Decyzja 2: wpis jonowy bez środowiska → komunikat „Podaj środowisko” + chemEnvPrompt (nie zgadujemy!)
for (const s of ['MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+', 'Cr2O7^2- + I^- -> Cr^3+ + I2', 'MnO4^- + I^- -> MnO2 + IO3^-', 'Cl2 -> Cl^- + ClO3^-']) {
    const ev = B.evaluate(s);
    check(!!ev && !!ev.error && ev.chemEnvPrompt === true && /Podaj środowisko/.test(ev.text), s + ': oczekiwano Podaj środowisko, jest ' + JSON.stringify(ev));
}

// ── 3. Genuinely ambiguous multi-reactions (NIE KMnO4 + H2O2): dalej komunikat „niezależne reakcje”
for (const s of ['C + O2 -> CO + CO2', 'H2 + O2 -> H2O + H2O2']) {
    const ev = B.evaluate(s);
    check(!!ev && !!ev.error && /niezależne reakcje/.test(ev.text), s + ': ma zostać błąd wielu reakcji, jest ' + JSON.stringify(ev));
}

// ── 4. Półreakcje jako wpis (K2c pkt 12): wynik + kroki połówki
const HALF_INPUTS = [
    ['MnO4^- + H^+ + e- -> Mn^2+ + H2O', 'MnO₄⁻ + 8H⁺ + 5e⁻ → Mn²⁺ + 4H₂O'],
    ['Fe^3+ + e- -> Fe^2+', 'Fe³⁺ + e⁻ → Fe²⁺'],
    ['Cr2O7^2- + H^+ + e- -> Cr^3+ + H2O', 'Cr₂O₇²⁻ + 14H⁺ + 6e⁻ → 2Cr³⁺ + 7H₂O'],
    ['MnO4^- + H2O + e- -> MnO2 + OH^-', 'MnO₄⁻ + 2H₂O + 3e⁻ → MnO₂ + 4OH⁻'],
    ['C2O4^2- -> CO2 + e-', 'C₂O₄²⁻ → 2CO₂ + 2e⁻'],
    ['I^- + OH^- -> IO3^- + H2O + e-', 'I⁻ + 6OH⁻ → IO₃⁻ + 3H₂O + 6e⁻'],
];
for (const [inp, want] of HALF_INPUTS) {
    const ev = B.evaluate(inp);
    check(!!ev && !ev.error && ev.text === want, 'półreakcja ' + inp + ' → ' + (ev && ev.text));
    const sol = /** @type {any} */ (STEPS.solution(inp));
    check(!!sol, 'półreakcja ' + inp + ': brak kroków');
    if (sol) {
        const err = M.validateSolution(sol, { rules: FORMULAS });
        check(!err.length, 'półreakcja ' + inp + ': walidator ' + err.join('; '));
        check(sol.sposoby.some((/** @type {any} */ s) => s.id === 'chem-polreakcja'), 'półreakcja ' + inp + ': brak sposobu chem-polreakcja');
        check(sol.sposoby[0].polecany === true, 'półreakcja ' + inp + ': polecany sposób');
    }
}

// ── 5. Cały korpus K1 (wszystkie 84 zbilansowane reakcje): każda reakcja ma szkolny sposób (Po kolei / Bilans elektronowy / Połówka)
for (const e of CORPUS.filter((x) => x.out)) {
    const sol = /** @type {any} */ (STEPS.solution(e.in));
    check(!!sol && sol.sposoby.some((/** @type {any} */ s) => s.rodzaj === 'szkoła'), 'korpus K1 ' + e.in + ': brak szkolnego sposobu');
}

// ── 6. Rysunek drawLatex ze środowiskiem na końcu: poprawna mapa pozycji (bez brakujących znaków i nakładania)
for (const s of ['MnO4^- + Fe^2+ -> Mn^2+ + Fe^3+ w środowisku kwaśnym', 'Cl2 -> Cl^- + ClO3^- basic']) {
    const tex = C.drawLatex(s);
    check(!!tex && tex.includes('\\text{'), 'drawLatex ze środowiskiem: ' + s);
}

console.log('chem-redox: ' + REDOX_CASES.length + ' reakcji redoks, ' + HALF_INPUTS.length + ' półreakcji, ' + passed + ' sprawdzeń' + (fails ? ', BŁĘDY: ' + fails : ', OK'));
process.exit(fails ? 1 : 0);
