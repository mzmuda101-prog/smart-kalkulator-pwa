// @ts-check
// Chemia K2a (plan docs/superpowers/plans/2026-12-13-chemia-k2.md): stopnie utlenienia (js/chem-ox.js) i rozpoznanie redoksu.
// Wzorzec: niezależna tabela 152 wzorów (test/fixtures/chem-ox-states.json, przygotowana bez zaglądania do kodu, suma = ładunek
// sprawdzona osobnym skryptem), niezmienniki na całym zestawie reakcji, pułapki z Review Focus 1–2 i kroki w walidatorze.
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
require(path.join(root, 'js', 'chem-elements.js'));
const C = require(path.join(root, 'js', 'chem-parse.js'));
const B = require(path.join(root, 'js', 'chem-balance.js'));
const OX = require(path.join(root, 'js', 'chem-ox.js'));
require(path.join(root, 'js', 'solve-methods.js'));
const M = require(path.join(root, 'js', 'solution-model.js'));
const STEPS = require(path.join(root, 'js', 'chem-steps.js'));
const { FORMULAS } = require(path.join(root, 'js', 'step-formulas.js'));
const FIX = require(path.join(__dirname, 'fixtures', 'chem-ox-states.json'));
const CORPUS = require(path.join(__dirname, 'fixtures', 'chem-reactions.json'));

let fails = 0;
/** @param {boolean} ok @param {string} msg */
function check(ok, msg) { if (!ok) { fails++; console.error('BŁĄD ' + msg); } }
/** @param {[bigint, bigint]} x */ const k = (x) => x[0] + '/' + x[1];
/** „8/3”, -2 → klucz ułamka skróconego @param {number|string} v */
function fk(v) {
    const [a, b] = String(v).split('/').map(BigInt), d = B.Q.gcd(a < 0n ? -a : a, b || 1n) || 1n;
    return a / d + '/' + (b || 1n) / d;
}

// ── tabela: każdy pierwiastek dokładnie z oczekiwanymi stopniami (dwa tylko w NH₄NO₃, NH₄NO₂)
for (const e of FIX) {
    const sp = C.parseSpecies(e.f), a = sp && OX.analyze(sp);
    if (!a) { check(false, e.f + ': brak stopni'); continue; }
    /** @type {Record<string, Set<string>>} */ const got = {};
    for (const x of a.log) (got[x.el] = got[x.el] || new Set()).add(k(x.q));
    for (const [el, want] of Object.entries(e.states)) {
        const W = [].concat(/** @type {any} */ (want)).map(fk).sort().join(), G = [...(got[el] || [])].sort().join();
        check(W === G, e.f + ' ' + el + ': ' + G + ' (miało być ' + W + ')');
    }
    check(Object.keys(got).sort().join() === Object.keys(e.states).sort().join(), e.f + ': inne pierwiastki ' + Object.keys(got));
}

// ── niezmiennik na każdej substancji z zestawu reakcji i tabeli: suma (liczba atomów × stopień) = ładunek, każdy atom ma stopień
const all = FIX.map((/** @type {any} */ e) => C.parseSpecies(e.f)).concat(CORPUS.flatMap((/** @type {any} */ e) => { const r = C.parseReaction(e.in); return r ? C.allTerms(r) : []; }));
let analysed = 0;
for (const sp of all) {
    if (!sp || sp.electron) continue;
    const a = OX.analyze(sp);
    if (!a) continue; // CuFeS₂-podobne: komunikat zamiast zgadywania (sprawdzone niżej)
    analysed++;
    let s = B.Q.q(0n);
    for (const e of a.log) s = B.Q.add(s, B.Q.mul(e.q, B.Q.q(BigInt(e.tot || e.n))));
    check(k(s) === k(B.Q.q(BigInt(sp.charge))), C.speciesText(sp) + ': suma stopni ' + k(s) + ' ≠ ładunek ' + sp.charge);
    const cnt = /** @type {Record<string, number>} */ ({});
    for (const e of a.log) cnt[e.el] = (cnt[e.el] || 0) + (e.tot || e.n);
    check(Object.keys(sp.atoms).every((el) => cnt[el] === sp.atoms[el]), C.speciesText(sp) + ': nie każdy atom ma stopień ' + JSON.stringify(cnt) + ' vs ' + JSON.stringify(sp.atoms));
}
check(analysed > 350, 'przeanalizowano tylko ' + analysed);

// ── pułapki (Review Focus 1–2) i komunikaty komendy
for (const [x, want] of [
    ['stopnie utlenienia K2Cr2O7', 'K +I, Cr +VI, O −II'],
    ['stopnie utlenienia NH4NO3', 'N −III (NH₄⁺), N +V (NO₃⁻), H +I, O −II'],
    ['stopnie utlenienia FeS2', 'Fe +II, S −I'],
    ['stopnie utlenienia Fe3O4', 'Fe +8/3 (średni), O −II'],
    ['stopnie utlenienia KO2', 'K +I, O −1/2 (średni)'],
    ['stopnie utlenienia OF2', 'O +II, F −I'],
    ['stopnie utlenienia NaH', 'Na +I, H −I'],
    ['stopnie utlenienia K4[Fe(CN)6]', 'K +I, Fe +II, C +II, N −III'],
    ['stopień utlenienia Mn w KMnO4', 'Mn +VII'],
    ['oxidation states of SO4^2-', 'S +VI, O −II'],
    ['stopnie utlenienia Cu + HNO3 -> Cu(NO3)2 + NO + H2O', 'Cu: 0 → +II (utlenianie), N: +V → +II (redukcja)'],
    ['stopnie utlenienia Cl2 + OH^- -> Cl^- + ClO3^- + H2O', 'Cl: 0 → −I (redukcja), Cl: 0 → +V (utlenianie)'],
    ['stopnie utlenienia KI + KIO3 + H2SO4 -> I2 + K2SO4 + H2O', 'I: −I → 0 (utlenianie), I: +V → 0 (redukcja)'],
    ['stopnie utlenienia NH4NO3 -> N2O + H2O', 'N: −III → +I (utlenianie), N: +V → +I (redukcja)'],
    ['stopnie utlenienia NaOH + HCl -> NaCl + H2O', 'To nie redoks: stopnie utlenienia się nie zmieniają'],
    // przegląd K2a: stopień obecny po obu stronach liczy się w nadwyżce (KClO₃ + HCl, NaH + H₂O)
    ['stopnie utlenienia KClO3 + HCl -> KCl + Cl2 + H2O', 'Cl: −I → 0 (utlenianie), Cl: +V → 0 (redukcja)'],
    ['stopnie utlenienia NaH + H2O -> NaOH + H2', 'H: −I → 0 (utlenianie), H: +I → 0 (redukcja)'],
    // średni stopień, który tylko się rozdziela, to nie redoks
    ['stopnie utlenienia Fe3O4 + HCl -> FeCl2 + FeCl3 + H2O', 'To nie redoks: średni stopień Fe +8/3 tylko rozdziela się na stopnie, które już w nim były'],
    ['stopnie utlenienia Pb3O4 + HNO3 -> Pb(NO3)2 + PbO2 + H2O', 'To nie redoks: średni stopień Pb +8/3 tylko rozdziela się na stopnie, które już w nim były'],
    ['stopnie utlenienia Fe3O4 + H2 -> Fe + H2O', 'Fe: +8/3 → 0 (redukcja), H: 0 → +I (utlenianie)'],
    // pary uporządkowane, bez krzyżówek
    ['stopnie utlenienia H2S + H2SO4 -> S + SO2 + H2O', 'S: −II → 0 (utlenianie), S: +VI → +IV (redukcja)'],
    // kilka reakcji naraz: najmniej par (tlen z H₂O₂ do O₂)
    ['stopnie utlenienia KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O', 'O: −I → 0 (utlenianie), Mn: +VII → +II (redukcja)'],
    ['stopnie utlenienia Fe^2+ -> Fe^3+', 'Fe: +II → +III (utlenianie)'],
    // wzory: średnie całkowite, ligandy, jony z tabeli, kation na końcu
    ['stopnie utlenienia S2Cl2', 'S +I (średni), Cl −I'],
    ['stopnie utlenienia CaOCl2', 'Ca +II, O −II, Cl 0 (średni)'],
    ['stopnie utlenienia Ca(OCl)Cl', 'Ca +II, O −II, Cl +I (OCl⁻), Cl −I'],
    ['stopnie utlenienia Na2[Fe(CN)5NO]', 'Na +I, Fe +II, C +II, N −III (CN⁻), N +III (NO⁺), O −II'],
    ['stopnie utlenienia K[PtCl3(C2H4)]', 'K +I, Pt +II, Cl −I, C −II (średni), H +I'],
    ['stopnie utlenienia CH3COONa', 'C 0 (średni), H +I, O −II, Na +I'],
    ['stopnie utlenienia C2H6', 'C −III (średni), H +I'],
    ['stopnie utlenienia Na2S2O4', 'Na +I, S +III (średni), O −II'],
    // komenda: symbol dokładnie, dopełniacz, „=” i „?” na końcu, dwukropek, „w reakcji”
    ['stopień utlenienia W w WO3', 'W +VI'],
    ['stopień utlenienia siarki w H2SO4', 'S +VI'],
    ['stopnie utlenienia manganu w KMnO4 =', 'Mn +VII'],
    ['Stopnie utlenienia: K2Cr2O7?', 'K +I, Cr +VI, O −II'],
    ['stopnie utlenienia w reakcji Cu + HNO3 -> Cu(NO3)2 + NO + H2O', 'Cu: 0 → +II (utlenianie), N: +V → +II (redukcja)'],
]) { const got = OX.evaluate(x); check(!!got && !got.error && got.text.replace(/\u00a0/g, ' ') === want && (/^To nie/.test(want) || !/ /.test(got.text.replace(/, /g, ''))), x + ' → ' + (got && got.text)); }
for (const [x, re] of [
    ['stopnie utlenienia kmno4', /wielką literą/], ['stopnie utlenienia Xy2O', /Nie znam pierwiastka Xy/],
    ['stopnie utlenienia Fe w KMnO4', /nie ma pierwiastka Fe/], ['stopnie utlenienia CuFeS2', /nie da się jednoznacznie/],
    ['stopnie utlenienia C6H5NO2', /zależą od budowy cząsteczki/], ['stopnie utlenienia CH3NO2', /zależą od budowy/],
    ['stopnie utlenienia K2S2O8', /nie da się jednoznacznie/], // nie S +III z zapasowego O −I
    ['stopnie utlenienia Na + Cl2 -> NaBr', /Cl jest tylko po lewej/], ['stopnie utlenienia e-', /Elektron nie ma stopnia/],
    ['stopnie utlenienia mn w KMnO4', /wielką literą: Mn/],
]) { const got = OX.evaluate(x); check(!!got && !!got.error && re.test(got.text), x + ' → ' + (got && got.text)); }
for (const x of ['30 stopni na radiany', 'stopnie', 'utlenienia', 'KMnO4', 'stopnie utlenienia']) check(OX.evaluate(x) === null, '„' + x + '” to nie komenda stopni utlenienia');
// budżet: długi wzór z wieloma pierwiastkami kończy się komunikatem, nie zawieszeniem
{ const t = Date.now(), got = OX.evaluate('stopnie utlenienia CNSClBrCrMnFeVTiMoW'); check(!!got && !!got.error && Date.now() - t < 2000, 'długi wzór: ' + (Date.now() - t) + ' ms'); }

// ── redoks w całym zestawie: każda reakcja z kategorii redoks ma zmiany, kwas-zasada nie ma żadnych
for (const e of CORPUS) {
    const r = C.parseReaction(e.in), rx = r && OX.redox(r);
    if (!rx) { check(!/redoks|dyspro|polre/.test(e.cat), e.in + ': brak rozpoznania'); continue; }
    if (/redoks|dysproporcjonowanie|polreakcje/.test(e.cat)) check(rx.changes.length > 0, e.in + ': redoks bez zmian');
    if (e.cat === 'kwas-zasada') check(!rx.changes.length, e.in + ': kwas-zasada ze zmianami ' + rx.changes.map(OX.changeText));
    if (/redoks/.test(e.cat)) check(rx.changes.some((c) => c.kind === 'utlenianie') && rx.changes.some((c) => c.kind === 'redukcja'), e.in + ': brak pary utlenianie–redukcja');
}

// ── kroki: przechodzą walidator, każda substancja w reakcji ma krok z regułą, zapis jak w podręczniku (rzymskie nad symbolem)
for (const z of ['stopnie utlenienia K2Cr2O7', 'stopnie utlenienia NH4NO3', 'stopnie utlenienia [Cu(NH3)4]^2+', 'stopnie utlenienia CuSO4*5H2O',
    'stopnie utlenienia KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O', 'stopnie utlenienia MnO4^- + H^+ + e- -> Mn^2+ + H2O', 'stopnie utlenienia NaOH + HCl -> NaCl + H2O']) {
    const sol = /** @type {any} */ (STEPS.solution(z));
    if (!sol) { check(false, z + ': brak kroków'); continue; }
    const err = M.validateSolution(sol, { rules: FORMULAS });
    check(!err.length, z + ': walidator ' + JSON.stringify(err));
    const ks = sol.sposoby.flatMap((/** @type {any} */ s) => M.flattenVariant(s.elementy));
    check(ks.some((/** @type {any} */ x) => x.reguła === 'chem-stopnie'), z + ': brak kroku chem-stopnie');
    check(ks.every((/** @type {any} */ x) => !/\$[^$]*\\frac\{[^}]*\}\{1\}/.test(x.dlaczego)), z + ': ułamek /1 w zdaniu');
    check(/\\overset\{\\scriptscriptstyle (\{-\})?\\mathrm\{[IVX0]+\}\}/.test(sol.wynik.ce) && sol.wynik.latex === true, z + ': wynik bez rzymskich nad symbolem');
}
const kmno4 = /** @type {any} */ (STEPS.solution('stopnie utlenienia KMnO4 + HCl -> KCl + MnCl2 + Cl2 + H2O'));
const last = M.flattenVariant(kmno4.sposoby[0].elementy).slice(-2);
check(/Mn: \+VII → \+II/.test(last[0].dlaczego) && last[0].reguła === 'chem-redoks', 'rozpoznanie: ' + last[0].dlaczego);
check(/Utleniaczem jest KMnO₄: atomy Mn się redukują/.test(last[1].dlaczego) && /Reduktorem jest HCl: atomy Cl się utleniają/.test(last[1].dlaczego), 'utleniacz/reduktor: ' + last[1].dlaczego);
// rodzaj reakcji: nagłówek i zdanie ostatniego kroku
for (const [z, co, re] of [
    ['stopnie utlenienia Cl2 + NaOH -> NaCl + NaClO + H2O', 'Dysproporcjonowanie', /Cl₂ jest jednocześnie utleniaczem i reduktorem.*dysproporcjonowanie/],
    ['stopnie utlenienia KClO3 -> KCl + O2', 'Utleniacz i reduktor', /KClO₃ jest jednocześnie.*redoks wewnątrzcząsteczkowy/],
    ['stopnie utlenienia HgO -> Hg + O2', 'Utleniacz i reduktor', /redoks wewnątrzcząsteczkowy/],
    ['stopnie utlenienia NH4NO3 -> N2O + H2O', 'Utleniacz i reduktor', /NH₄NO₃ jest jednocześnie utleniaczem i reduktorem\. .*synproporcjonowanie w jednej substancji/],
    ['stopnie utlenienia KClO3 + HCl -> KCl + Cl2 + H2O', 'Utleniacz i reduktor', /Utleniaczem jest KClO₃.*Reduktorem jest HCl.*synproporcjonowanie\./],
    ['stopnie utlenienia MnO4^- + H^+ + e- -> Mn^2+ + H2O', 'Połówka reakcji', /elektrony po lewej, czyli redukcja/],
    ['stopnie utlenienia Fe^2+ -> Fe^3+', 'Brakuje drugiej połówki', /tylko się utleniają/],
    ['stopnie utlenienia Fe3O4 + HCl -> FeCl2 + FeCl3 + H2O', 'To nie jest reakcja redoks', /mieszanina stopni \+II i \+III/],
    ['stopnie utlenienia KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O', 'Utleniacz i reduktor', /Reduktorem jest H₂O₂: atomy O/],
]) {
    const sol = /** @type {any} */ (STEPS.solution(/** @type {string} */ (z)));
    const ks = sol ? M.flattenVariant(sol.sposoby[0].elementy) : [], e = ks[ks.length - 1];
    check(!!e && e.co === co && /** @type {RegExp} */ (re).test(e.dlaczego) && !/dysproporcjonowanie/.test(z === 'stopnie utlenienia KClO3 -> KCl + O2' ? e.dlaczego : ''), z + ': ' + (e && e.co + ' | ' + e.dlaczego));
    if (sol) { const err = M.validateSolution(sol, { rules: FORMULAS }); check(!err.length, z + ': walidator ' + JSON.stringify(err)); }
}
{ const sol = /** @type {any} */ (STEPS.solution('stopnie utlenienia KMnO4 + H2O2 + H2SO4 -> K2SO4 + MnSO4 + O2 + H2O'));
    check(/2KMnO₄ \+ 5H₂O₂ \+ 3H₂SO₄ → K₂SO₄ \+ 2MnSO₄ \+ 5O₂ \+ 8H₂O/.test(M.flattenVariant(sol.sposoby[0].elementy)[0].dlaczego), 'KMnO₄ + H₂O₂: współczynniki z podręcznika'); }
// zdania bez złej odmiany: „spośród pozostałych”, bez „siarka … elektroujemny”
{ const sol = /** @type {any} */ (STEPS.solution('stopnie utlenienia KSCN')), ks = M.flattenVariant(sol.sposoby[0].elementy);
    check(ks.some((/** @type {any} */ x) => /spośród pozostałych to siarka/.test(x.dlaczego)), 'KSCN: S spośród pozostałych'); }
check(/Część Cl zostaje na −I/.test(last[0].dlaczego), 'część Cl bez zmiany: ' + last[0].dlaczego);
check(STEPS.solution('stopnie utlenienia CuFeS2') === null, 'bez stopni nie ma kroków');
// dotychczasowe reakcje dalej bilansowane jak w K1 (sama komenda zmienia tylko „stopnie utlenienia …”)
check(B.evaluate('C3H8 + O2 -> CO2 + H2O').text === 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O', 'bilansowanie bez zmian');

console.log('chem-ox: tabela ' + FIX.length + ' wzorów, ' + analysed + ' substancji' + (fails ? ', BŁĘDY: ' + fails : ', OK'));
process.exit(fails ? 1 : 0);
