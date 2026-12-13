// Ściąga kalkulatora: każdy przykład liczy się prawdziwym silnikiem, a gdy „→” obiecuje wartość, wynik się zgadza.
// Pilnuje też podziału na działy (spec 2026-11-29-sciaga-dzialy-i-szukanie): każda sekcja ma dział albo jest legendą.
const assert = require('assert');
const { api } = require('./_bootstrap');
const w = global.window;
const GROUPS = ['Podstawy', 'Procenty i pieniądze', 'Równania', 'Jednostki', 'Daty i czas', 'Liczby', 'Kolory', 'Online', 'Moje stałe'];
// Wyniki zależne od stanu aplikacji — w czystym silniku nie ma czego policzyć.
const STATEFUL = {
  '10 * DESKA': 'stała użytkownika z zakładki Moje Stałe',
  'ans * 2': 'poprzedni wynik z pola',
  '12 zł + 20 eur': 'kursy walut z sieci',
  '20 eur na zł': 'kursy walut z sieci',
  '50 usd na eur': 'kursy walut z sieci',
  'pogoda w Paryżu': 'zapytanie online (Open-Meteo)',
  'czas dojazdu z Gdańska do Krakowa autem': 'zapytanie online (OSRM)',
  '$AAPL': 'zapytanie online (Yahoo Finance)',
  '1 BTC na PLN': 'zapytanie online (Coinbase + FX)',
};
const isValue = (y) => /^[−\-0-9∞√][0-9\/,.\s−√eπ⁰-⁹]*$/.test(y);
let n = 0, cmp = 0;
const featured = {};
for (const sec of w.MATM0_COMMAND_DEFINITIONS.calculator) {
  if (!sec.title) continue;
  assert(sec.legend || GROUPS.includes(sec.group), 'sekcja bez działu: ' + sec.title);
  for (const it of sec.items || []) {
    if (it.featured) featured[sec.group] = (featured[sec.group] || 0) + 1;
    if (!it.command) continue;
    const cmd = w.fillHelpDefaults(it.command);
    if (STATEFUL[cmd]) continue;
    n++;
    const r = api.evalCalcExpression(cmd);
    const shown = r && (r.display || r.text || (r.value != null ? String(r.value) : ''));
    assert(shown, 'przykład się nie liczy: ' + cmd + ' (' + sec.title + ')');
    if (it.yields && isValue(it.yields)) {
      cmp++;
      assert.strictEqual(String(shown), it.yields, 'obiecany wynik: ' + cmd);
    }
  }
}
for (const g of GROUPS) {
  const k = featured[g] || 0;
  assert(k >= 1 && k <= 3, 'karta „' + g + '”: ' + k + ' przykładów (1–3)');
}
// Szukanie: bez ogonków, od początku wyrazu, każde słowo osobno.
const fold = api.helpFoldText, match = api.helpQueryMatch;
assert.strictEqual(fold('Zł ŁÓDŹ  pensja'), 'zl lodz pensja');
assert(match(fold('brutto 100 → netto / VAT'), ['netto', 'vat']));
assert(match(fold('pensja 7000 zł'), ['zl']));
assert(match(fold('Procenty: 20% z 150'), ['proc']));
assert(!match(fold('kalkulator'), ['lat']), 'tylko od początku wyrazu');
assert(!match(fold('brutto 100'), ['brutto', 'pensja']), 'wszystkie słowa muszą pasować');
assert(match(fold('20% z 150'), ['20%']));
console.log('✓ help-examples: ' + n + ' przykładów liczy się, ' + cmp + ' z obiecaną wartością; szukanie OK');

// Instrukcja Komendy (engineering + graph): brak słowa „Ściąga”, wszystkie klikalne komendy
// parsują się przez parseCommandSeries bez „unknown”, a pokrycie możliwości = 100%.
let cmdCount = 0;
const expandCmd = (s) => w.fillHelpDefaults(s)
  .replace(/\{PIPE\}/g, ',,').replace(/\{SERIES\}/g, ';;').replace(/\{MODE\}/g, '@');
for (const kind of ['engineering', 'graph']) {
  for (const sec of w.MATM0_COMMAND_DEFINITIONS[kind] || []) {
    assert(sec.group, kind + ': sekcja bez group: ' + sec.title);
    for (const it of sec.items || []) {
      const txt = JSON.stringify(it);
      assert(!/ściąg/i.test(txt), kind + ': niedozwolone słowo „ściąga” w instrukcji: ' + sec.title);
      if (!it.command) continue;
      const cmd = expandCmd(it.command);
      cmdCount++;
      const parsed = api.parseCommandSeries(cmd, true);
      assert(Array.isArray(parsed) && parsed.length > 0, kind + ': pusta seria dla ' + cmd);
      for (const p of parsed) {
        assert(p.type !== 'unknown', kind + ': nieznana komenda z instrukcji: ' + cmd + ' (' + (p.error || '') + ')');
      }
    }
  }
}
const cov = api.getHelpCoverageReport();
assert.strictEqual(cov.engineering.length, 0, 'luki w instrukcji engineering: ' + JSON.stringify(cov.engineering));
assert.strictEqual(cov.graph.length, 0, 'luki w instrukcji graph: ' + JSON.stringify(cov.graph));
console.log('✓ help-examples (komenda): ' + cmdCount + ' klikalnych przykładów parsuje się poprawnie; pokrycie 100%');
process.exit(0);
