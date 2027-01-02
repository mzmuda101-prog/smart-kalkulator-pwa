// @ts-check
/* ============================================================
   [EN] Notepad eval worker — off-main-thread for long notes (P6)
   importScripts stack mirrors index.html order before notepad-engine.
   ============================================================ */
'use strict';

importScripts(
    'vendor/decimal.js',
    'money-decimal.js',
    'math-fns.js',
    'numeric-eval.js',
    'data-tables.js',
    'format-pl.js',
    'pl-fold.js',
    'chem-elements.js',
    'chem-parse.js',
    'chem-balance.js',
    'chem-ox.js',
    'chem-redox.js',
    'smart-parser.js',
    'color-calc.js',
    'smart-quantity.js',
    'quantity-algebra.js',
    'synonyms.js',
    'math-ast.js',
    'math-steps.js',
    'math-calculus.js',
    'math-limits.js',
    'notepad-format.js',
    'notepad-engine.js'
);

var _PARSER = self.MATM0_PARSER;
var _FMT = self.MATM0_FMT;
var _STEPS = self.MATM0_STEPS || null;
var _CALC_PLAIN_NUM_RE = /^[+\-−]?(?:\d{1,15}|\d{0,9}[.,]\d{1,6})$/;

function makeVal(o) { // [EN] same shape as app.js — worker has no STATE sync
    o = o || {};
    return {
        value: o.value == null ? null : o.value,
        unit: o.unit == null ? null : o.unit,
        text: o.text == null ? null : o.text,
        error: o.error == null ? null : o.error,
        kind: o.kind || null,
        exact: o.exact !== false,
        exactText: o.exactText != null ? o.exactText : null,
        preciseValue: o.preciseValue != null ? o.preciseValue : null,
        pendingFx: !!o.pendingFx,
        big: !!o.big,
        bigStr: o.bigStr != null ? o.bigStr : null,
    };
}

function rebuildUnitNamesRe(units) {
    return Object.keys(units || {})
        .sort(function (a, b) { return b.length - a.length; })
        .map(function (u) { return u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
        .join('|');
}

function createDeps(ctx) {
    var CALC_UNITS = ctx.calcUnits || {};
    var CALC_UNITS_EXACT = ctx.calcUnitsExact || {};
    var CALC_UNIT_DISPLAY = ctx.calcUnitDisplay || {};
    var unitNamesRe = ctx.unitNamesRe || rebuildUnitNamesRe(CALC_UNITS);
    var globalsObj = ctx.globals || {};
    var globalUnitsObj = ctx.globalUnits || {};

    function parserOpts(extra) {
        extra = extra || {};
        return {
            firstUnitWins: !!extra.firstUnitWins,
            notepad: !!extra.notepad,
            keepWorkCurrency: !!extra.keepWorkCurrency,
            fxRates: ctx.fxRates || {},
            fxReady: !!ctx.fxReady,
            defaultCurrency: ctx.defaultCurrency || 'PLN',
            currencyCompactSymbols: ctx.currencyCompactSymbols !== false,
            constants: ctx.constants || [],
            lastAnswer: ctx.lastAnswer,
            evalConstNumeric: function (c) {
                if (!c || _PARSER.isFuncConst(c)) return NaN;
                if (typeof c.value === 'number') return c.value;
                var r = evalCalc(String(c.value));
                return r && typeof r.value === 'number' && isFinite(r.value) ? r.value : NaN;
            },
            unitDefs: extra.unitDefs || CALC_UNITS,
            unitExact: extra.unitExact || CALC_UNITS_EXACT,
            unitDisplay: extra.unitDisplay || CALC_UNIT_DISPLAY,
            unitNamesRe: extra.unitNamesRe != null ? extra.unitNamesRe : unitNamesRe,
            defaultUnits: ctx.defaultUnits || {},
        };
    }

    function evalCalc(raw, extra) {
        var longRes = _PARSER.evaluateLong(raw); // jak w app.js: setki cyfr ze zmiennej, przed wzorcami
        if (longRes) return makeVal(longRes);
        var original = _PARSER.dropEmptyListSlots(String(raw || '').trim());
        var isPlainNum = original && _CALC_PLAIN_NUM_RE.test(original);
        var stepsApi = !isPlainNum ? _STEPS : null;
        var stepsRes = stepsApi ? stepsApi.run(original) : null;
        if (stepsRes) return makeVal(stepsRes);
        var r = _PARSER.evaluate(original, parserOpts(extra));
        if (!r) return makeVal({});
        if (stepsApi && r.value == null && r.text == null && !r.pendingFx) {
            var bareSteps = stepsApi.runBare(original);
            if (bareSteps) return makeVal(bareSteps);
        }
        return makeVal(r);
    }

    function _isCurrencyUnit(unit) {
        if (!unit || !_PARSER) return false;
        var s = String(unit).trim();
        if (!s) return false;
        var map = _PARSER.currencyTokenMap(ctx.fxRates || {});
        if (map[s.toLowerCase()]) return true;
        var upper = s.toUpperCase();
        var codes = {};
        Object.keys(map).forEach(function (tok) { codes[map[tok]] = true; });
        if (codes[upper]) return true;
        var dispOpts = { currencyCompactSymbols: ctx.currencyCompactSymbols !== false };
        for (var code in codes) {
            if (_PARSER.currencyDisplay(code, dispOpts) === s) return true;
        }
        return false;
    }

    function formatCalcResult(res) {
        if (!res) return '';
        if (res.text != null) return res.text;
        if (res.value === null) return '';
        var money = res.kind === 'money' || _isCurrencyUnit(res.unit);
        var str = money
            ? (_FMT.formatMoneyNumber ? _FMT.formatMoneyNumber(res.value) : _FMT.formatLocaleNumber(res.value, 2, 2))
            : _FMT.formatLocaleNumber(res.value, 6);
        if (res.unit) str += '\u202f' + _FMT.inflectDisplayUnit(res.value, res.unit);
        return str;
    }

    return {
        get globals() { return globalsObj; },
        get globalUnits() { return globalUnitsObj; },
        get settings() { return ctx.settings || {}; },
        get constants() { return ctx.constants || []; },
        calcUnits: CALC_UNITS,
        calcUnitDisplay: CALC_UNIT_DISPLAY,
        evalCalc: evalCalc,
        formatCalcResult: formatCalcResult,
        formatLocaleNumber: _FMT.formatLocaleNumber,
        inflectDisplayUnit: _FMT.inflectDisplayUnit,
        currencyTokenMap: function () { return _PARSER.currencyTokenMap(ctx.fxRates || {}); },
        currencyDisplay: function (code) {
            return _PARSER.currencyDisplay(code, {
                currencyCompactSymbols: ctx.currencyCompactSymbols !== false,
            });
        },
        knownConstUnit: function (u) {
            return _PARSER.knownConstUnit(u, { unitDefs: CALC_UNITS, fxRates: ctx.fxRates || {} });
        },
        isDateUnit: _PARSER.isDateUnit,
    };
}

self.onmessage = function (e) {
    var msg = e.data || {};
    if (msg.type !== 'eval') return;
    try {
        var wctx = msg.ctx || {};
        if (self.MATM0_DATA && self.MATM0_DATA.setUnitNameMode) {
            self.MATM0_DATA.setUnitNameMode(wctx.settings && wctx.settings.unitNames);
        }
        var engine = self.MATM0_NP_ENGINE.createEngine(createDeps(wctx));
        var infos = engine.evalLines(msg.text || '');
        self.postMessage({ type: 'eval', id: msg.id, ok: true, infos: infos });
    } catch (err) {
        self.postMessage({
            type: 'eval',
            id: msg.id,
            ok: false,
            error: String(err && err.message ? err.message : err),
        });
    }
};
