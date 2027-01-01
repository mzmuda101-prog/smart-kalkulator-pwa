// ============================================================
//  NOTEPAD ORACLE — niezależny tor vs evalNotepadLines (app.js).
//  GOLDEN: znane scenariusze domeny PL (razem, @vars, sekcje).
//  INVARIANT: fast-check — suma pozycji = razem, reset po ---.
//  FORMAT: prefixy wyrównania + markery inline nie psują eval.
//
//  Uruchom: npm run test:notepad
// ============================================================
'use strict';

const fc = require('fast-check');
const { api } = require('./_bootstrap');

const FX = { PLN: 1, EUR: 4.30, USD: 4.00, GBP: 5.00 };
const RUNS = parseInt(process.env.PROP_RUNS || '200', 10);

let pass = 0;
let fail = 0;
const fails = [];

function near(a, b, tol) {
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  if (!isFinite(a) || !isFinite(b)) return a === b;
  return Math.abs(a - b) <= (tol != null ? tol : Math.max(1e-9, Math.abs(b) * 1e-9));
}

function check(tag, ok, detail) {
  if (ok) pass++;
  else fail++;
  if (!ok) fails.push({ tag, ...detail });
}

function np(text) {
  return api.evalNotepadLines(text);
}

function saveEnv() {
  return {
    fx: Object.assign({}, api.state.fx.rates),
    fxTs: api.state.fx.ts,
    settings: Object.assign({}, api.state.settings),
    constants: JSON.parse(JSON.stringify(api.state.constants || [])),
  };
}

function restoreEnv(saved) {
  api.state.fx.rates = Object.assign({}, saved.fx);
  api.state.fx.ts = saved.fxTs;
  api.state.settings = Object.assign({}, saved.settings);
  api.state.constants = saved.constants;
}

function seedFx() {
  api.state.fx.rates = Object.assign({}, FX);
  api.state.fx.ts = Date.now();
  api.state.fx.error = null;
}

function itemSum(lines) {
  return lines
    .filter((l) => l && l.isItem && typeof l.value === 'number')
    .reduce((s, l) => s + l.value, 0);
}

const env0 = saveEnv();
seedFx();

// ── GOLDEN — oracle liczy sumę niezależnie od silnika ───────────────────────
function gold(tag, text, idx, want, opts) {
  opts = opts || {};
  const lines = np(text);
  const row = lines[idx];
  const got = row ? row.value : undefined;
  let ok;
  if (opts.empty) {
    ok = row && row.text === '' && got == null;
  } else if (opts.exact === false) {
    ok = got !== want;
  } else if (want == null) {
    ok = got == null;
  } else {
    ok = near(got, want, opts.tol);
  }
  check('GOLDEN', ok, { tag, text: text.replace(/\n/g, ' | '), idx, want, got, textOut: row && row.text });
}

gold('razem suma surowych', 'A: 100\nB: 200\nC: 34\nrazem', 3, 334);
gold('półsuma bez pozycji w sumie', 'X: 100\nY: 50\npółsuma', 2, 150);
gold('sekcja reset', 'A: 10\nB: 20\n---\nC: 5\nrazem', 4, 5);
gold('nagłówek prozy bez wyniku', 'Wyjazd w góry\nA: 1', 0, null, { empty: true });
gold('@zmienna lokalna', 'Budżet: 5000\nKoszt: 100 + 194\nZostało: @budżet - @koszt', 2, 4706);
gold('@def nie wlicza do razem', '@stawka: 50\nKoszt: @stawka * 3\nrazem', 2, 150);
gold('kompaktowe x = mnożenie', 'Bilety 2x 45 eur', 0, 90);
gold('x ze spacjami = mnożenie', 'Bilety 2 x 45 eur', 0, 90);
// Audyt #31d: suma kwot na końcu zdania bez dwukropka (także z polskim przyimkiem „w” i przecinkiem)
gold('zdanie z przyimkiem w + suma kwot bez dwukropka', 'Zakupy na kolację i śniadanie w markecie 145 zł + 32 zł', 0, 177);
gold('zdanie z przecinkiem + suma kwot bez dwukropka', 'Obiad, kawa 145 zł + 32 zł', 0, 177);
gold('spotkanie bez działania nadal puste', 'spotkanie o 15 z Anią', 0, null, { empty: true });
// Audyt #41: czytelny czas w Notatniku (6 h 50 min zamiast 6,833333 h)
{
  const durLines = np('3 h 25 min * 2');
  const durRow = durLines[0];
  check('GOLDEN', !!(durRow && durRow.text === '6 h 50 min'), {
    tag: 'czas w Notatniku pokazuje czytelne 6 h 50 min',
    got: durRow && { text: durRow.text, value: durRow.value, unit: durRow.unit },
  });
}
{
  const eurLines = np('eur 100 + 20');
  const eurRow = eurLines[0];
  check('GOLDEN', !!(eurRow && near(eurRow.value, 120) && eurRow.unit === '€'), {
    tag: 'eur 100 + 20 zachowuje sens waluty (nie zdejmuje eur jako etykiety)',
    got: eurRow && { value: eurRow.value, unit: eurRow.unit, text: eurRow.text },
  });
}

// Audyt #61: przeliczenie „… w zł” liczy całe wyrażenie (wcześniej samo 80 EUR) — także ze zmienną i w nawiasie
gold('konwersja waluty liczy całe wyrażenie', 'Jedzenie: 80 EUR * 6 w zł', 0, 2064);
gold('konwersja waluty ze zmienną', 'osoby: 6\nJedzenie: (80 EUR * osoby) w zł', 1, 2064);
gold('etykieta bez dwukropka + konwersja na zł', 'Pamiątki 40 eur na zł', 0, 172);
gold('zdanie z przyimkiem w + nieliczona nazwa nie zgaduje konwersji', 'spotkanie o 15 w biurze', 0, null, { empty: true });
{
  const row = np('Jedzenie: 80 EUR * 6 w zł')[0];
  check('GOLDEN', !!(row && row.unit === 'zł'), { tag: 'konwersja „w zł” w Notatniku zostaje w zł', got: row && { value: row.value, unit: row.unit } });
}

// Audyt #64: goła liczba przy kwotach („osoby: 6”) to parametr — nie wchodzi do żadnej sumy, suma zostaje w zł;
// zmienna bez @ działa też w linii z „razem”. Jedno źródło (_npSumParts) dla razem, suma wszystkiego, Łącznie i sekcji.
{
  const T = 'osoby: 6\nNocleg: 2070 zł\nPaliwo: 300 zł\nrazem\nNa osobę: razem / osoby\nsuma wszystkiego';
  const L = np(T);
  check('GOLDEN', !!(L[3] && near(L[3].value, 2370) && /zł/.test(L[3].text) && JSON.stringify(L[3].sumExcluded) === '[1]'),
    { tag: '#64 razem bez gołej liczby, w zł, z informacją o pominiętej linii', got: L[3] && { v: L[3].value, t: L[3].text, ex: L[3].sumExcluded } });
  check('GOLDEN', !!(L[4] && near(L[4].value, 395)), { tag: '#64 razem / osoby (zmienna bez @)', got: L[4] && { v: L[4].value, t: L[4].text } });
  check('GOLDEN', !!(L[5] && near(L[5].value, 2370)), { tag: '#64 suma wszystkiego bez gołej liczby', got: L[5] && L[5].value });
  const S = api.summarizeNotepad(L);
  check('GOLDEN', near(S.value, 2370) && S.unit === 'zł' && JSON.stringify(S.excluded) === '[1]', { tag: '#64 pasek Łącznie', got: S });
  const H = np('# Wyjazd\nosoby: 6\nNocleg: 2070 zł\nPaliwo: 300 zł');
  const sec = api.notepadSectionTotals(H);
  check('GOLDEN', !!(sec[0] && near(sec[0].value, 2370) && /zł/.test(sec[0].text)), { tag: '#64 suma sekcji', got: sec[0] });
}
// Audyt #71: „// komentarz” po dowolnej linii nie zmienia jej wyniku (pozycja, etykieta-zmienna, użycie zmiennej, razem);
// sama linia-komentarz nic nie liczy; słowa z komentarza nie stają się jednostkami.
{
  const plain = np('Obiad: 45 zł\ncena: 3 zł\ncena * 2\n2 ziemniaki\nrazem');
  const withC = np('// zakupy na weekend\nObiad: 45 zł // z Anią\ncena: 3 zł // za sztukę\ncena * 2 // dwie\n2 ziemniaki // 5 marchewek\nrazem // koniec');
  for (let i = 0; i < plain.length; i++) {
    check('GOLDEN', withC[i + 1].value === plain[i].value && withC[i + 1].text === plain[i].text,
      { tag: '#71 komentarz nie zmienia linii ' + plain[i].raw, got: { c: withC[i + 1].text, p: plain[i].text } });
  }
  check('GOLDEN', withC[0].value == null && !withC[0].noResult, { tag: '#71 linia-komentarz bez wyniku i bez „?”', got: withC[0] });
}
// Audyt #73: „nazwa = wartość” podpowiada zapis z dwukropkiem; liczba na końcu linii nie robi jednostki ze słowa z NASTĘPNEJ linii
{
  const L = np('osoby = 6\nNocleg = 2070 zł\n2+2 = 5');
  check('GOLDEN', L[0].noResultHint === 'osoby: 6', { tag: '#73 podpowiedź osoby: 6', got: L[0].noResultHint });
  check('GOLDEN', L[1].noResultHint === 'Nocleg: 2070 zł', { tag: '#73 podpowiedź po linii z liczbą (słowo z kolejnej linii to nie jednostka)', got: L[1].noResultHint });
  check('GOLDEN', !L[2].noResultHint, { tag: '#73 równanie liczb bez podpowiedzi zmiennej', got: L[2].noResultHint });
}
gold('#64 same gołe liczby nadal się sumują', 'A: 100\nB: 200\nrazem', 2, 300);

// waluty + razem(zł) / inherit
const savedSum = api.state.settings.notepadSumUnit;
const savedMix = api.state.settings.notepadUnitMix;
api.state.settings.notepadUnitMix = 'first';
api.state.settings.notepadSumUnit = 'inherit';
gold('razem inherit zł', 'Nocleg: 110pln×10os\npaliwo: 5,60pln×100km\nrazem', 2, 1660);
api.state.settings.notepadSumUnit = 'off';
gold('razem bez jednostki (off)', 'A: 100 zł\nB: 50 zł\nrazem', 2, 150);
api.state.settings.notepadSumUnit = savedSum;
api.state.settings.notepadUnitMix = savedMix;

// ── PRZYKŁAD DO NAUKI („Przykład: wyjazd") — każda linia liczy się przy DOMYŚLNYCH ustawieniach.
// Stary tekst działał tylko z ⚙️ „Pierwsza jednostka wygrywa", więc nowy użytkownik widział „—".
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'notepad-ui.js'), 'utf8');
  const m = src.match(/id: 'przyklad-jednostki'[^\n]*?text: '((?:[^'\\]|\\.)*)'/);
  check('learn example: znaleziony w js/notepad-ui.js', !!m, {});
  if (m) {
    const text = m[1].replace(/\\n/g, '\n');
    const saved = saveEnv();
    api.state.fx.rates = Object.assign({}, FX); api.state.fx.ts = Date.now();
    api.state.settings.notepadUnitMix = 'strict';
    api.state.settings.notepadSumUnit = 'inherit';
    np(text).forEach((l, i) => {
      if (!String(l.raw || '').trim()) return;
      check('learn example linia ' + (i + 1) + ' liczy się', !!l.text && typeof l.value === 'number', { raw: l.raw, got: l.text });
    });
    restoreEnv(saved);
  }
}

// ── FORMAT — markery i prefixy nie zmieniają eval ───────────────────────────
gold('bold strip', '**Paliwo**: 100 + 194', 0, 294);
gold('align center', '< Nocleg: 3 * 180', 0, 540);
gold('align right razem', 'A: 10\nB: 20\n> razem', 2, 30);

// ── INVARIANT A: itemSum(lines) === razem.value ─────────────────────────────
try {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 1, max: 50000 }), { minLength: 2, maxLength: 12 }),
      (nums) => {
        const body = nums.map((n, i) => `L${i + 1}: ${n}`).join('\n') + '\nrazem';
        const lines = np(body);
        const total = lines[lines.length - 1];
        const oracle = nums.reduce((a, b) => a + b, 0);
        return total && total.isTotal && near(total.value, oracle) && near(itemSum(lines), oracle);
      }
    ),
    { numRuns: RUNS }
  );
  check('INVARIANT', true, { tag: 'razem = suma pozycji', runs: RUNS });
} catch (e) {
  check('INVARIANT', false, { tag: 'razem = suma pozycji', err: String(e) });
}

// ── INVARIANT B: --- resetuje sumę ──────────────────────────────────────────
try {
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 2, maxLength: 6 }),
      fc.array(fc.integer({ min: 1, max: 10000 }), { minLength: 1, maxLength: 4 }),
      (before, after) => {
        const head = before.map((n, i) => `A${i}: ${n}`).join('\n');
        const tail = after.map((n, i) => `B${i}: ${n}`).join('\n') + '\nrazem';
        const lines = np(head + '\n---\n' + tail);
        const total = lines[lines.length - 1];
        const oracle = after.reduce((a, b) => a + b, 0);
        return total && near(total.value, oracle);
      }
    ),
    { numRuns: Math.min(RUNS, 120) }
  );
  check('INVARIANT', true, { tag: 'sekcja --- reset sumy', runs: Math.min(RUNS, 120) });
} catch (e) {
  check('INVARIANT', false, { tag: 'sekcja --- reset sumy', err: String(e) });
}

// ── INVARIANT C: @nazwa po definicji etykiety ───────────────────────────────
try {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 9999 }),
      fc.integer({ min: 1, max: 99 }),
      (base, mul) => {
        const text = `Cena: ${base}\nRazem: @cena * ${mul}`;
        const lines = np(text);
        return lines[1] && near(lines[1].value, base * mul);
      }
    ),
    { numRuns: RUNS }
  );
  check('INVARIANT', true, { tag: '@etykieta po definicji', runs: RUNS });
} catch (e) {
  check('INVARIANT', false, { tag: '@etykieta po definicji', err: String(e) });
}

// ── INVARIANT D: odporność — notatnik nie rzuca ─────────────────────────────
try {
  fc.assert(
    fc.property(fc.string({ minLength: 0, maxLength: 80 }), (raw) => {
      const lines = np(raw);
      return Array.isArray(lines);
    }),
    { numRuns: RUNS }
  );
  check('INVARIANT', true, { tag: 'odporność na losowy tekst', runs: RUNS });
} catch (e) {
  check('INVARIANT', false, { tag: 'odporność na losowy tekst', err: String(e) });
}

// ── META: razem w działaniu = runningSum w resolved ─────────────────────────
{
  const text = 'A: 10\nB: 20\nKoszt: razem + 5';
  const lines = np(text);
  const row = lines[2];
  check('META', row && near(row.value, 35), { tag: 'razem w wyrażeniu', want: 35, got: row && row.value });
}

restoreEnv(env0);

// ── Raport ──────────────────────────────────────────────────────────────────
{ // suma miliwatów zostaje miliwatami (była etykieta MW)
  const sum = np('5 mW\n7 mW\nrazem')[2];
  check('suma mW', sum.text.replace(/\s/g, ' ') === '12 mW', { got: sum.text, expected: '12 mW' });
}
{ // „:” w Notatniku zostaje proporcją, nie dzieleniem
  const r = np('16:9\n3:2\n5\nrazem').map((l) => l.text);
  check('„:” bez dzielenia', r.join('|') === '||5|5', { got: r.join('|'), expected: '||5|5' });
}
console.log(`\n=== NOTEPAD ORACLE: ${pass} checks, ${fail} FAIL ===`);
if (fails.length) {
  console.log('\nNIEPRZESZŁE:');
  fails.forEach((f) => console.log('  ✗', `[${f.tag}]`, JSON.stringify(f)));
}
process.exit(fail ? 1 : 0);
