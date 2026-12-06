// ============================================================
//  Regresja migracji domyślnych ustawień (T4-19: suggestOnEmpty ON od v1.02.81).
//
//  Chodzi o to, że sama zmiana domyślnej w STATE.settings NIE dociera do nikogo,
//  kto ma już zapisany matm0_settings — a to każdy, kto choć raz ruszył ⚙️.
//  Migracja podnosi opcję JEDEN raz i zostawia znacznik, żeby świadome
//  wyłączenie po migracji zostało na zawsze.
// ============================================================
const { api } = require('./_bootstrap.js');

const KEY = 'matm0_settings';
let failed = 0;

function check(name, got, want) {
    if (got !== want) {
        console.error('❌ ' + name + ': ' + JSON.stringify(got) + ' (oczekiwano ' + JSON.stringify(want) + ')');
        failed++;
    }
}

// [EN] Odtwarza pełny cykl: podstaw localStorage → wczytaj → zwróć stan + to, co zapisano.
function reload(stored) {
    if (stored === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(stored));
    api.loadFromStorage();
    const raw = localStorage.getItem(KEY);
    return { settings: api.state.settings, saved: raw ? JSON.parse(raw) : null };
}

// 1. Świeża instalacja — brak zapisanych ustawień → opcja ON.
{
    const r = reload(null);
    check('świeża instalacja: suggestOnEmpty', r.settings.suggestOnEmpty, true);
}

// 2. Stary użytkownik z zapisanym false (stan sprzed v1.02.81) → migracja podnosi.
{
    const r = reload({ defaultCurrency: 'PLN', suggestOnEmpty: false });
    check('stary użytkownik: podniesione do ON', r.settings.suggestOnEmpty, true);
    check('stary użytkownik: znacznik zapisany', r.saved && r.saved.suggestOnEmptyDefaultV2, true);
    check('stary użytkownik: zapisana wartość', r.saved && r.saved.suggestOnEmpty, true);
}

// 3. Stary użytkownik BEZ klucza w ogóle (starszy zapis) → też podniesione.
{
    const r = reload({ defaultCurrency: 'EUR' });
    check('brak klucza: podniesione do ON', r.settings.suggestOnEmpty, true);
    check('brak klucza: inne ustawienia nietknięte', r.settings.defaultCurrency, 'EUR');
}

// 4. NAJWAŻNIEJSZE: świadome wyłączenie PO migracji nie może zostać cofnięte.
{
    const r = reload({ suggestOnEmpty: false, suggestOnEmptyDefaultV2: true });
    check('opt-out po migracji: zostaje OFF', r.settings.suggestOnEmpty, false);
}

// 5. Migracja nie odpala się drugi raz na tym samym zapisie.
{
    reload({ suggestOnEmpty: false });                 // migracja → true + znacznik
    const afterFirst = JSON.parse(localStorage.getItem(KEY));
    afterFirst.suggestOnEmpty = false;                 // user wyłącza świadomie
    const r = reload(afterFirst);
    check('drugi start po opt-out: nadal OFF', r.settings.suggestOnEmpty, false);
}

// 6. Włączone u starego użytkownika zostaje włączone (bez efektów ubocznych).
{
    const r = reload({ suggestOnEmpty: true, suggestOnEmptyDefaultV2: true });
    check('opt-in zachowany', r.settings.suggestOnEmpty, true);
}

// 7–10. To samo dla chipów pod polem (standardLiveHint ON od v1.04.19).
{
    const r = reload(null);
    check('świeża instalacja: standardLiveHint', r.settings.standardLiveHint, true);
}
{
    const r = reload({ standardLiveHint: false, suggestOnEmptyDefaultV2: true });
    check('stary zapis false: podniesione do ON', r.settings.standardLiveHint, true);
    check('stary zapis: znacznik zapisany', r.saved && r.saved.standardLiveHintDefaultV2, true);
    check('stary zapis: suggestOnEmpty nietknięte', r.settings.suggestOnEmpty, true);
}
{
    const r = reload({ standardLiveHint: false, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true });
    check('opt-out chipów po migracji: zostaje OFF', r.settings.standardLiveHint, false);
}

// 11–13. Układ kalkulatora (calcLayout): domyślnie klawisze, zapis wraca, śmieć → klawisze.
{
    const r = reload(null);
    check('świeża instalacja: calcLayout', r.settings.calcLayout, 'keypad');
}
{
    const r = reload({ calcLayout: 'sentence', standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true });
    check('zapisany tryb zdania wraca', r.settings.calcLayout, 'sentence');
}
{
    const r = reload({ calcLayout: 'cokolwiek', standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true });
    check('nieznany układ → klawisze', r.settings.calcLayout, 'keypad');
}

// 14–16. „razem” w notatniku dziedziczy jednostkę (notepadSumUnit 'inherit' od v1.04.24).
{
    const r = reload(null);
    check('świeża instalacja: notepadSumUnit', r.settings.notepadSumUnit, 'inherit');
}
{
    const r = reload({ notepadSumUnit: 'off', standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true });
    check('stary zapis „off”: podniesione do inherit', r.settings.notepadSumUnit, 'inherit');
    check('stary zapis: znacznik notepadSumUnitDefaultV2', r.saved && r.saved.notepadSumUnitDefaultV2, true);
}
{
    const r = reload({ notepadSumUnit: 'off', notepadSumUnitDefaultV2: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true });
    check('świadome „off” po migracji zostaje', r.settings.notepadSumUnit, 'off');
}

// „Zawsze więcej miejsca na wzór” usunięte w v1.06.64 (jedna wersja ekranika): stary zapis nie może wrócić do ustawień.
{
    const r = reload({ calcFormulaRoomAlways: false, calcFormulaRoomDefaultV2: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true, notepadSumUnitDefaultV2: true });
    check('stary zapis calcFormulaRoomAlways pominięty', 'calcFormulaRoomAlways' in r.settings, false);
}

// v1.07.16: kursor w rysunku + lupka domyślnie ON (calcTextWhileEditing=false); stare true z v1.07.14 cofamy raz.
{
    const r = reload(null);
    check('świeża instalacja: calcTextWhileEditing', r.settings.calcTextWhileEditing, false);
}
{
    const r = reload({ calcTextWhileEditing: true, calcTextWhileEditingDefaultV2: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true, notepadSumUnitDefaultV2: true });
    check('stary zapis true z v1.07.14: cofnięte do OFF (kursor w rysunku)', r.settings.calcTextWhileEditing, false);
    check('stary zapis: znacznik calcTextWhileEditingDefaultV3', r.saved && r.saved.calcTextWhileEditingDefaultV3, true);
}
{
    const r = reload({ calcTextWhileEditing: true, calcTextWhileEditingDefaultV3: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true, notepadSumUnitDefaultV2: true });
    check('świadomy tryb tekstowy po migracji V3 zostaje', r.settings.calcTextWhileEditing, true);
}

// v1.07.87: domyślnie tryb hybrydowy (scannerAuto=false); stare true migrujemy raz do false, opt-in zostaje.
{
    const r = reload(null);
    check('świeża instalacja: scannerAuto OFF (tryb hybrydowy)', r.settings.scannerAuto, false);
}
{
    const r = reload({ scannerAuto: true, calcTextWhileEditingDefaultV3: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true, notepadSumUnitDefaultV2: true });
    check('stary zapis scannerAuto=true: cofnięty do OFF (hybryda)', r.settings.scannerAuto, false);
    check('stary zapis: znacznik scannerAutoDefaultV2', r.saved && r.saved.scannerAutoDefaultV2, true);
}
{
    const r = reload({ scannerAuto: true, scannerAutoDefaultV2: true, calcTextWhileEditingDefaultV3: true, standardLiveHintDefaultV2: true, suggestOnEmptyDefaultV2: true, notepadSumUnitDefaultV2: true });
    check('świadome włączenie „Łap sam” po migracji zostaje ON', r.settings.scannerAuto, true);
}

if (failed) {
    console.error('❌ settings-migration: ' + failed + ' błędów');
    process.exit(1);
}
console.log('✅ settings-migration: 33 asercji OK');
process.exit(0); // [EN] atrapa fetch/timerów trzyma event-loop przy życiu
