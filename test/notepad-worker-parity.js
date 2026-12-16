// @ts-check
// ============================================================
//  NOTEPAD ISOLATION & WORKER PARITY (Bug #1)
//  1. Notatnik nie nadpisuje STATE.calc.lastResult / lastUnit.
//  2. Notatnik nie mutuje globalnego CALC_UNITS / CALC_UNIT_DISPLAY / _UNIT_NAMES_RE.
//  3. Parzystość trybu sync (<120 linii) i workera (>=120 linii):
//     synonimy, jednostki case-sensitive (unitExact: kN vs kn), auto-jednostki, kroki.
//
//  Uruchom: node test/notepad-worker-parity.js
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { api } = require('./_bootstrap');

const ROOT = path.join(__dirname, '..');
const FX = { PLN: 1, EUR: 4.30, USD: 4.00, GBP: 5.00 };

let pass = 0;
let fail = 0;
const fails = [];

function check(name, cond, detail) {
  if (cond) {
    pass++;
  } else {
    fail++;
    fails.push({ name, detail });
    console.log('  ✗', name, detail !== undefined ? '→ ' + JSON.stringify(detail) : '');
  }
}

// ── Seed deterministycznych kursów ──────────────────────────────────────────
const savedFx = Object.assign({}, api.state.fx.rates);
const savedFxTs = api.state.fx.ts;
const savedSettings = Object.assign({}, api.state.settings);
api.state.fx.rates = Object.assign({}, FX);
api.state.fx.ts = Date.now();
api.state.fx.error = null;

// ── 1. Brak wycieku do STATE.calc.lastResult / lastUnit ─────────────────────
{
  api.evalCalcExpression('500 zł');
  check('setup: lastResult = 500, lastUnit = zł',
    api.state.calc.lastResult === 500 && api.state.calc.lastUnit === 'zł',
    { lastResult: api.state.calc.lastResult, lastUnit: api.state.calc.lastUnit });

  api.evalNotepadLines('Obiad: 42 km\nPaliwo: 100\nrazem');
  check('evalNotepadLines nie nadpisuje STATE.calc.lastResult',
    api.state.calc.lastResult === 500,
    { got: api.state.calc.lastResult, want: 500 });
  check('evalNotepadLines nie nadpisuje STATE.calc.lastUnit',
    api.state.calc.lastUnit === 'zł',
    { got: api.state.calc.lastUnit, want: 'zł' });
}

// ── 2. Brak mutowania globalnego CALC_UNITS / CALC_UNIT_DISPLAY / _UNIT_NAMES_RE ──
{
  const NP = global.window.MATM0_NP_ENGINE;
  const P = global.window.MATM0_PARSER;
  const D = global.window.MATM0_DATA;
  const F = global.window.MATM0_FMT;
  const reg = P.buildUnitRegistry(D.UNIT_CATEGORIES);
  const frozenUnits = Object.freeze(Object.assign({}, reg.units));
  const frozenDisplay = Object.freeze(Object.assign({}, reg.display));
  let rebuildCalls = 0;

  const baseRe = Object.keys(frozenUnits)
    .sort((a, b) => b.length - a.length)
    .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

  const eng = NP.createEngine({
    globals: {},
    globalUnits: {},
    settings: { notepadSumUnit: 'inherit', notepadUnitMix: 'strict' },
    constants: [],
    calcUnits: frozenUnits,
    calcUnitDisplay: frozenDisplay,
    evalCalc(raw, opts) {
      opts = opts || {};
      const r = P.evaluate(String(raw || '').trim(), {
        firstUnitWins: !!opts.firstUnitWins,
        keepWorkCurrency: !!opts.keepWorkCurrency,
        fxRates: FX,
        fxReady: true,
        defaultCurrency: 'PLN',
        currencyCompactSymbols: true,
        constants: [],
        lastAnswer: null,
        unitDefs: opts.unitDefs || frozenUnits,
        unitExact: opts.unitExact || reg.exact,
        unitDisplay: opts.unitDisplay || frozenDisplay,
        unitNamesRe: opts.unitNamesRe != null ? opts.unitNamesRe : baseRe,
        defaultUnits: {},
      });
      return r && (r.value != null || r.text != null || r.big)
        ? { value: r.value == null ? null : r.value, unit: r.unit || null, text: r.text != null ? r.text : null, error: r.error || null, kind: r.kind || null }
        : { value: null, unit: null, text: null, error: null, kind: null };
    },
    formatCalcResult(res) {
      if (!res) return '';
      if (res.text != null) return res.text;
      if (res.value === null) return '';
      return F.formatLocaleNumber(res.value, 6) + (res.unit ? '\u202f' + F.inflectDisplayUnit(res.value, res.unit) : '');
    },
    formatLocaleNumber: F.formatLocaleNumber,
    inflectDisplayUnit: F.inflectDisplayUnit,
    currencyTokenMap: () => P.currencyTokenMap(FX),
    currencyDisplay: (code) => P.currencyDisplay(code, { currencyCompactSymbols: true }),
    knownConstUnit: (u) => P.knownConstUnit(u, { unitDefs: frozenUnits, fxRates: FX }),
    isDateUnit: P.isDateUnit,
    rebuildUnitNamesRe() { rebuildCalls++; },
  });

  let threw = null;
  let rows = null;
  let vars = null;
  try {
    const sample = 'Kosz: 2 ziemniaki + 3 ziemniaki\nrazem(warzyw)';
    rows = eng.evalLines(sample);
    vars = eng.listVars(sample);
  } catch (e) {
    threw = String(e && e.message ? e.message : e);
  }

  check('evalLines + listVars nie mutują zamrożonego CALC_UNITS/CALC_UNIT_DISPLAY', !threw, threw);
  check('evalLines + listVars nie wołają globalnego rebuildUnitNamesRe', rebuildCalls === 0, { rebuildCalls });
  check('auto-jednostka lokalna nadal liczy 2 ziemniaki + 3 ziemniaki = 5',
    !!(rows && rows[0] && rows[0].value === 5 && /ziemniaki/.test(rows[0].text)),
    rows && rows[0]);
  check('razem(warzyw) nadal daje 5 warzyw',
    !!(rows && rows[1] && rows[1].value === 5 && /warzyw/.test(rows[1].text)),
    rows && rows[1]);
  check('listVars zachowuje zmienną lokalną z auto-jednostką',
    !!(vars && vars.locals && vars.locals.kosz === 5),
    vars && vars.locals);
}

// ── 3. Parzystość sync (<120 linii) vs worker (>=120 linii) ─────────────────
function loadWorkerRunner() {
  let posted = null;
  const sandbox = {
    console,
    Math,
    Date,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    TypeError,
    RangeError,
    JSON,
    Map,
    Set,
    BigInt,
    Intl,
    isFinite,
    isNaN,
    parseFloat,
    parseInt,
    postMessage(msg) { posted = msg; },
    importScripts(...files) {
      for (const f of files) {
        const full = path.join(ROOT, 'js', f);
        vm.runInContext(fs.readFileSync(full, 'utf8'), sandbox, { filename: 'js/' + f });
      }
    },
  };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const workerSrc = fs.readFileSync(path.join(ROOT, 'js', 'notepad-worker.js'), 'utf8');
  vm.runInContext(workerSrc, sandbox, { filename: 'js/notepad-worker.js' });

  let lastEvalOpts = null;
  const origEval = sandbox.MATM0_PARSER.evaluate;
  sandbox.MATM0_PARSER.evaluate = function (raw, opts) {
    lastEvalOpts = opts;
    return origEval.call(this, raw, opts);
  };

  return function runWorker(text, ctx) {
    posted = null;
    lastEvalOpts = null;
    sandbox.onmessage({ data: { type: 'eval', id: 1, text, ctx } });
    return { msg: posted, lastEvalOpts };
  };
}

{
  // Zbuduj snapshot taki sam, jaki app.js wysyła do workera
  const ctx = typeof api.npBuildWorkerCtx === 'function'
    ? api.npBuildWorkerCtx()
    : (() => {
        const P = global.window.MATM0_PARSER;
        const D = global.window.MATM0_DATA;
        const reg = P.buildUnitRegistry(D.UNIT_CATEGORIES);
        return {
          globals: {},
          globalUnits: {},
          settings: Object.assign({}, api.state.settings),
          constants: [],
          calcUnits: reg.units,
          calcUnitDisplay: reg.display,
          unitNamesRe: Object.keys(reg.units).sort((a, b) => b.length - a.length)
            .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
          fxRates: FX,
          fxReady: true,
          defaultCurrency: 'PLN',
          currencyCompactSymbols: true,
          defaultUnits: {},
          lastAnswer: null,
        };
      })();

  check('app.js eksponuje calcUnitsExact w snapshotcie workera',
    !!(ctx && ctx.calcUnitsExact && ctx.calcUnitsExact.kN && ctx.calcUnitsExact.kN.cat === 'force'),
    ctx && ctx.calcUnitsExact && ctx.calcUnitsExact.kN);

  const probeLines = [
    'Podział: podziel 250 zł na 4',
    'Średnia: średnia 2 4 6',
    'Czas: ile godzin od 8:00 do 16:30',
    'Siła: 10 kN na N',
    'Prędkość: 10 kn na km/h',
    'Owoce: 2 ziemniaki + 3 ziemniaki',
    'Równanie: rozwiąż 2x + 3 = 7',
    'Dzielenie: 1/0',
  ];
  // 120 pustych/prostych linii + linie testowe => łącznie >= 128 linii (ścieżka workera >= 120)
  const filler = Array.from({ length: 120 }, (_, i) => '// wiersz ' + (i + 1));
  const longNote = filler.concat(probeLines).join('\n');

  const syncInfos = api.evalNotepadLines(longNote);
  const runWorker = loadWorkerRunner();
  const workerRun = runWorker(longNote, ctx);
  const workerMsg = workerRun.msg;

  check('worker zwraca ok: true', !!(workerMsg && workerMsg.ok && Array.isArray(workerMsg.infos)), workerMsg);
  check('worker przekazuje unitExact (CALC_UNITS_EXACT) do parsera',
    !!(workerRun.lastEvalOpts && workerRun.lastEvalOpts.unitExact && workerRun.lastEvalOpts.unitExact.kN && workerRun.lastEvalOpts.unitExact.kN.cat === 'force'),
    workerRun.lastEvalOpts && workerRun.lastEvalOpts.unitExact && workerRun.lastEvalOpts.unitExact.kN);

  if (workerMsg && workerMsg.ok) {
    for (let j = 0; j < probeLines.length; j++) {
      const idx = filler.length + j;
      const s = syncInfos[idx];
      const w = workerMsg.infos[idx];
      check('parzystość sync vs worker: ' + probeLines[j],
        s && w && s.text === w.text && s.value === w.value,
        { sync: s && { text: s.text, value: s.value }, worker: w && { text: w.text, value: w.value } });
    }
    // Dodatkowa weryfikacja konkretnych wartości (nie może być parzystość „oba puste”)
    const wStart = filler.length;
    check('worker: synonim podziel 250 zł na 4 = 62,50 zł',
      workerMsg.infos[wStart + 0].value === 62.5 && /zł/.test(workerMsg.infos[wStart + 0].text),
      workerMsg.infos[wStart + 0]);
    check('worker: synonim średnia 2 4 6 = 4',
      workerMsg.infos[wStart + 1].value === 4,
      workerMsg.infos[wStart + 1]);
    check('worker: synonim ile godzin od 8:00 do 16:30 = 8,5',
      workerMsg.infos[wStart + 2].value === 8.5,
      workerMsg.infos[wStart + 2]);
    check('worker: unitExact 10 kN na N = 10000 N',
      workerMsg.infos[wStart + 3].value === 10000 && /N/.test(workerMsg.infos[wStart + 3].text),
      workerMsg.infos[wStart + 3]);
    check('worker: unitExact 10 kn na km/h ≈ 18,52 km/h',
      Math.abs((workerMsg.infos[wStart + 4].value || 0) - 18.52) < 0.05,
      workerMsg.infos[wStart + 4]);
    check('worker: równanie rozwiąż 2x + 3 = 7 → x = 2',
      /x\s*=\s*2/.test(workerMsg.infos[wStart + 6].text || ''),
      workerMsg.infos[wStart + 6]);
  }
}

// ── 4. Brak martwej gałęzi error === '∞' w notepad-worker.js ────────────────
{
  const workerSrc = fs.readFileSync(path.join(ROOT, 'js', 'notepad-worker.js'), 'utf8');
  check("notepad-worker.js nie zawiera martwej gałęzi res.error === '∞'",
    !/res\.error\s*===\s*['"]∞['"]/.test(workerSrc));
}

// ── Restore ─────────────────────────────────────────────────────────────────
api.state.fx.rates = savedFx;
api.state.fx.ts = savedFxTs;
api.state.settings = savedSettings;

console.log(`\n=== NOTEPAD WORKER PARITY: ${pass} checks, ${fail} FAIL ===`);
process.exit(fail ? 1 : 0);
