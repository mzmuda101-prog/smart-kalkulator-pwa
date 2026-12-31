// ============================================================
//  WARSTWA SYNONIMÓW — js/synonyms.js
//
//  Audyt 2026-09-20: silnik rozumiał JEDNO sformułowanie, a bliski wariant
//  o tym samym znaczeniu już nie. Dla użytkownika to wygląda jak losowa
//  awaria, nie jak brak funkcji.
//
//  Ten test pilnuje TRZECH rzeczy — i druga jest ważniejsza od pierwszej:
//
//    1. DZIAŁA        — warianty, które miały zacząć się liczyć, liczą się
//                       i dają POPRAWNĄ wartość (nie „jakąkolwiek").
//    2. NIE UKRADŁA   — wyrażenia, które działały wcześniej, dają DOKŁADNIE
//                       to samo. Warstwa jest fallbackiem: ma prawo odezwać
//                       się tylko tam, gdzie rdzeń milczał.
//    3. NIE ZGADUJE   — rzeczy niejednoznaczne mają dalej milczeć. Cichy zły
//                       wynik jest gorszy niż brak wyniku.
//
//  Uruchom:  node test/synonyms.js   (albo npm run test:syn)
// ============================================================
'use strict';
const { api } = require('./_bootstrap');

// [PL] Dni do najbliższego 25.12 liczone OD DZIŚ. Wcześniej stało tu na sztywno 87
// (prawda tylko 2026-09-29) — test czerwieniał następnego dnia bez żadnej zmiany w kodzie.
const DAYS_TO_XMAS = (() => {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    let xmas = Date.UTC(now.getFullYear(), 11, 25);
    if (xmas < today) xmas = Date.UTC(now.getFullYear() + 1, 11, 25);
    return Math.round((xmas - today) / 86400000);
})();

api.state.fx.rates = { PLN: 1, EUR: 4.30, USD: 3.95 };
api.state.fx.ts = Date.now();

let pass = 0, fail = 0;
const fails = [];

function val(expr) {
    let r = null;
    try { r = api.evalCalcExpression(expr); } catch (e) { return { err: e.message }; }
    return r || {};
}
function isEmpty(r) {
    return !r || (r.value == null && r.text == null && !r.big);
}
function near(a, b, tol) {
    return a != null && b != null && Math.abs(a - b) <= (tol == null ? 1e-6 : tol);
}

// ── 1. DZIAŁA — [wyrażenie, oczekiwana wartość, oczekiwana jednostka (opc.)] ──
const WORKS = [
    // zakres zegarowy z pytajnikiem (forma kanoniczna zwraca minuty)
    ['ile godzin od 8:00 do 16:30', 8.5],
    ['ile minut od 8:00 do 16:30', 510],
    ['how many hours from 8:00 to 16:30', 8.5],
    ['ile czasu od 8:00 do 16:30', 510],     // bez konwersji — forma kanoniczna
    // odliczanie do daty w innej jednostce
    ['ile tygodni do 25.12', DAYS_TO_XMAS / 7, 'tyg'],
    // od TERAZ do północy 25.12 (nie dni × 24), a w samym dniu 25.12 zero — tolerancja na sekundy między liczeniem a testem
    ['ile godzin do 25.12', (() => { const n = new Date(); let x = new Date(n.getFullYear(), 11, 25); if (x < new Date(n.getFullYear(), n.getMonth(), n.getDate())) x = new Date(n.getFullYear() + 1, 11, 25); return Math.max(0, x - n) / 3600000; })(), null, 0.01],
    // procent z WIELKOŚCI (jednostka musi przeżyć)
    ['20% z 5 km', 1, 'km'],
    ['60% z 2 godzin', 1.2, 'godziny'],  // jednostka echem słowa z wejścia, odmiana po wartości (1,2 godziny)
    // dzielenie opisowe
    ['podziel 250 zł na 4', 62.5],
    ['250 zł na 4 osoby', 62.5],
    ['250 zł podzielić na 4', 62.5],
    ['rachunek 250 zł na 4 osoby', 62.5],
    ['split 250 by 4', 62.5],
    // agregacja bez przyimka
    ['średnia 2 4 6', 4],
    ['avg of 2 4 6', 4],
    ['suma 2 4 6', 12],
    ['sum of 2 4 6', 12],
    ['min 8 2 5', 2],
    ['maksimum 8 2 5', 8],
    ['mediana 9 1 5', 5],
    ['median of 1 9 3 7', 5],
    // pytanie wokół działania (K17)
    ['ile to 15% z 200', 30],
    ['ile jest 2+2?', 4],
    ['oblicz 3*4', 12],
    ['what is 5 km in m', 5000, 'm'],
    // zapis naukowy i pierwiastek jako znak (K17, parseNaturalShortcuts)
    ['1e3', 1000],
    ['2e-3', 0.002],
    ['1,5e6', 1500000],
    ['3e5 zł', 300000, 'zł'],
    ['sqrt 16', 4],
    ['√16', 4],
    ['√(9+7)', 4],
    // naprzemienność szyku offline (Task 2)
    ['przelicz 2 kg na lb', 4.409245, 'lb'],
    ['zamień 100 eur na pln', 430],
    ['konwertuj 5 km na m', 5000, 'm'],
    ['ile kosztuje 100 eur w zł', 430],
    ['ile godzin między 8:00 a 16:30', 8.5],
    ['ile dni między 1.01 a 11.01', 10],
    ['do 25.12 ile dni', DAYS_TO_XMAS],
    ['do 25.12 ile tygodni', DAYS_TO_XMAS / 7, 'tyg'],
    ['5000 na rękę', val('pensja netto 5000').value],
    ['7000 netto pensja', val('pensja netto 7000').value],
    ['pit od 90000 wspólnie', val('pit wspólnie 90000').value],
    ['90000 pit liniowy', val('pit liniowy 90000').value],
    ['brutto z 1000', 1230],
    ['brutto z 1000 8%', 1080],
    ['150 - 20% rabatu', 120],
    ['150 z rabatem 20%', 120],
    ['połowa z 300', 150],
    ['pierwiastek 144', 12],
    ['pierwiastek sześcienny 27', 3],
    ['3 do kwadratu', 9],
    ['2 do sześcianu', 8],
];

// ── 1b. DZIAŁA (wynik tekstowy, offline) — [wyrażenie, wzorzec RegExp lub dokładny tekst] ──
const WORKS_TEXT = [
    ['25.12.2026 jaki dzień tygodnia', /piątek/i],
    ['w jaki dzień tygodnia wypada 25.12.2026', /piątek/i],
    ['Tokio czas', /^\d{2}:\d{2} \(Tokio/],
    ['w Tokio która godzina', /^\d{2}:\d{2} \(Tokio/],
    ['jaka godzina w Tokio', /^\d{2}:\d{2} \(Tokio/],
    ['binarnie 255', val('255 na bin').text],
    ['hex 255', val('255 na hex').text],
    ['ósemkowo 64', val('64 na oct').text],
];

// Liczba Eulera zostaje: „2e” = 2·e, „2e - 3” ze spacjami ≠ zapis naukowy.
for (const [expr, want] of [['2e', 2 * Math.E], ['2e - 3', 2 * Math.E - 3]]) {
    const r = val(expr);
    if (!r || !near(r.value, want)) { fail++; fails.push(`${expr} — oczekiwano ${want} (got ${r && r.value})`); }
    else pass++;
}

for (const [expr, want, unit, tol] of WORKS) {
    const r = val(expr);
    if (isEmpty(r)) {
        fail++; fails.push(`${expr} — dalej nic nie zwraca`);
    } else if (!near(r.value, want, tol)) {
        fail++; fails.push(`${expr} — wartość ${r.value}, oczekiwano ${want}`);
    } else if (unit && r.unit !== unit) {
        fail++; fails.push(`${expr} — jednostka "${r.unit}", oczekiwano "${unit}"`);
    } else {
        pass++;
    }
}

for (const [expr, want] of WORKS_TEXT) {
    const r = val(expr);
    if (isEmpty(r) || r.pendingOnline) {
        fail++; fails.push(`${expr} — brak wyniku offline (pendingOnline=${!!(r && r.pendingOnline)})`);
    } else if (want instanceof RegExp) {
        if (!want.test(String(r.text || ''))) {
            fail++; fails.push(`${expr} — tekst "${r.text}", oczekiwano dopasowania ${want}`);
        } else pass++;
    } else if (String(r.text || '').trim() !== String(want).trim()) {
        fail++; fails.push(`${expr} — tekst "${r.text}", oczekiwano "${want}"`);
    } else {
        pass++;
    }
}

// ── 2. NIE UKRADŁA — musi być identycznie jak przed warstwą ──────────────────
// Wartości wpisane RĘCZNIE z przebiegu na HEAD sprzed warstwy synonimów.
const UNCHANGED = [
    ['od 8:00 do 16:30', 510],
    ['ile dni do 25.12', DAYS_TO_XMAS],
    ['średnia z 2 4 6', 4],
    ['average of 2 4 6', 4],
    ['20% z 5', 1],
    ['20% ze 100', 20],
    ['15% z 200 zł', 30],
    ['19m + 47%', 27.93],
    ['250 zł / 4', 62.5],
    ['2 kg na lb', 4.409245243697551],   // „na" = konwersja, NIE dzielenie
    ['5 km + 300 m', 5.3],
    ['100 zł + 23% vat', 123],
    ['2+2', 4],
    // wynik zegarowy ma value null, a odpowiedź w text — porównujemy tekstem
    ['17:00 + 3h', '20:00'],
    ['55h in workdays', undefined],       // czas roboczy — tylko „nie znikło"
    // „5000 na rękę" NIE może ukraść „5000 brutto na rękę" (rdzeń brutto → netto)
    ['5000 brutto na rękę', val('pensja 5000').value],
    ['5000 zł brutto na rękę', val('pensja 5000').value],
];

for (const [expr, want] of UNCHANGED) {
    const r = val(expr);
    if (isEmpty(r)) {
        fail++; fails.push(`${expr} — PRZESTAŁO działać (warstwa coś zepsuła)`);
    } else if (want === undefined) {
        pass++;
    } else if (typeof want === 'string') {
        if (String(r.text).trim() !== want) {
            fail++; fails.push(`${expr} — było "${want}", jest "${r.text}" (warstwa przejęła)`);
        } else pass++;
    } else if (!near(r.value, want, 1e-6)) {
        fail++; fails.push(`${expr} — było ${want}, jest ${r.value} (warstwa przejęła)`);
    } else {
        pass++;
    }
}

// ── 3. NIE ZGADUJE — ma dalej milczeć ────────────────────────────────────────
const SILENT = [
    'ile miesięcy do 25.12',  // miesiąc nie jest przeliczalną jednostką czasu —
                              // odpowiedź „87 dni" byłaby odpowiedzią na INNE pytanie
    'podziel na 4',           // nie ma czego dzielić
    'średnia',                // nie ma z czego liczyć
    'ile godzin od 8:00',     // brak końca zakresu
    'suma',                   // nie ma z czego liczyć
    'mediana z 10 zł 20 zł',  // agregacje nie zgadują, jak łączyć jednostki/waluty
    'w 5 minut',              // brak odwróconego „w <unit> <X>" — nie zgaduje zdań
    'przelicz',               // goły czasownik bez argumentu
    'zamień',                 // goły czasownik bez argumentu
    'do 25.12 ile miesięcy',  // miesiąc nie jest przeliczalną jednostką czasu
];

for (const expr of SILENT) {
    const r = val(expr);
    if (!isEmpty(r)) {
        fail++; fails.push(`${expr} — miało milczeć, zwróciło ${r.value != null ? r.value : r.text}`);
    } else {
        pass++;
    }
}

// ── 4. Reguły są zakotwiczone (^…$) — inaczej łapią fragment czegoś innego ──
const SYN = global.window.MATM0_SYN;
if (!SYN || !Array.isArray(SYN.RULES)) {
    fail++; fails.push('brak window.MATM0_SYN.RULES');
} else {
    for (const rule of SYN.RULES) {
        const src = rule.re.source;
        if (!src.startsWith('^') || !src.endsWith('$')) {
            fail++; fails.push(`reguła "${rule.id}" nie jest zakotwiczona (^…$)`);
        } else {
            pass++;
        }
    }
}

console.log('');
if (fail) {
    console.error('=== SYNONIMY: ' + pass + '/' + (pass + fail) + ' PASS ===');
    for (const f of fails) console.error('  ✗ ' + f);
    process.exit(1);
}
console.log('  ✓ synonimy (działa / nie ukradła / nie zgaduje): ' + pass + '/' + pass + ' PASS');
process.exit(0);
