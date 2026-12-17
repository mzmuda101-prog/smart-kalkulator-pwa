// ============================================================
//  STRAŻNIK STANU EKRANIKA (2026-12-16)
//  Jedna reguła: co pokazuje wynik, ustala TYLKO showCalcScreen (app.js), a rysuje i animuje TYLKO potok dopasowania
//  (fitCalcResultSize → renderCalcResult / _drawCalcResult). Żadna ścieżka (Historia, AC, Cofnij, kursy, online…) nie może
//  wpisać wyniku bezpośrednio — wtedy omija animację i przygaszanie. Test czyta app.js i pada, gdy ktoś to zrobi.
//  Nowa funkcja rysująca wynik? Dopisz ją do RENDER poniżej (świadomie: musi animować od poprzedniego stanu).
// ============================================================
'use strict';
const fs = require('fs');
const path = require('path');

const FILES = ['app.js', 'js/calc-display-fit.js'];
let fail = 0, pass = 0;
function ok(name, cond, got) {
    if (cond) { pass++; return; }
    fail++; console.log('❌ ' + name + (got !== undefined ? '\n   ' + got : ''));
}
const indent = (s) => s.match(/^\s*/)[0].length;
function enclosing(lines, i) { // [EN] najbliższa funkcja nazwana z mniejszym wcięciem
    const ind = indent(lines[i]);
    for (let k = i; k >= 0; k--) {
        const m = /^\s*function\s+([\w$]+)\s*\(/.exec(lines[k]);
        if (m && (k === i || indent(lines[k]) < ind)) return m[1];
    }
    return '(top)';
}
function check(label, re, allowed) {
    const bad = [];
    let seen = 0;
    for (const file of FILES) {
        const lines = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split('\n');
        lines.forEach((l, i) => {
            if (/^\s*\/\//.test(l) || !re.test(l)) return;
            seen++;
            const fn = enclosing(lines, i);
            if (!allowed.includes(fn)) bad.push(file + ':' + (i + 1) + ' w ' + fn + '(): ' + l.trim().slice(0, 110));
        });
    }
    ok(label + ' (znaleziono ' + seen + ')', seen > 0 && bad.length === 0, bad.join('\n   '));
}

// [EN] 1. tekst wyniku do pokazania
check('_calcResultTargetDisplay ustawia tylko showCalcScreen', /\b_calcResultTargetDisplay\s*=(?!=)/, ['showCalcScreen', '(top)']);
// [EN] 2. klasy stanu ekranika
check('klasy stanu (is-stale/is-faded/is-noparse/is-loading) zmienia tylko showCalcScreen',
    /\b(?:calcResult|\w*[dD]isp\w*)\.classList\.(?:add|remove|toggle)\([^)]*'is-(?:stale|faded|noparse|loading)'/, ['showCalcScreen']);
// [EN] 3. zawartość #calcResult i #calcResultDraw — tylko potok rysowania (animuje od poprzedniego stanu)
const RENDER = ['renderCalcResult', '_renderZeroResult', '_drawCalcResult', '_clearResultDraw', '_applyResultMarkupFromFit', '_forceResultToFit', '_finalizeResultFit', '_shrinkWrapUntilLinesFit'];
check('zawartość wyniku pisze tylko potok rysowania',
    /\b(?:calcResult|calcResultDraw)\.(?:textContent|innerHTML|innerText)\s*=(?!=)|\b(?:calcResult|calcResultDraw)\.(?:appendChild|replaceChildren|insertBefore)\(|_setResultMarkup\(calcResult\b|_appendAnimatedDigits\(calcResult\b/,
    RENDER);

console.log(fail ? '❌ result-screen-guard: ' + fail + ' błędów, ' + pass + ' ok' : '✅ result-screen-guard: ' + pass + ' ok');
process.exit(fail ? 1 : 0);
