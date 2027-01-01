/** Smart Kalkulator — MATM0_PARSER (js/smart-parser.js) */

export type EvaluateKind =
  | 'number'
  | 'duration'
  | 'clock'
  | 'date'
  | 'money'
  | 'physical'
  | 'percent'
  | null;

/** Wynik `_PARSER.evaluate()` — app opakowuje w `makeVal()`. */
export interface EvaluateResult {
  value?: number | null;
  unit?: string | null;
  text?: string | null;
  /** „ile % dnia / roku”: czego dotyczy procent */
  label?: string;
  /** np. '∞', 'div0', 'overflow' */
  error?: string | null;
  kind?: EvaluateKind;
  exact?: boolean;
  exactText?: string | null;
  /** Rozpisanie podatku / pensji: [podpis, kwota albo tekst] */
  explain?: { title: string; rows: Array<Array<string | number>> };
  preciseValue?: number | null;
  pendingFx?: boolean;
  big?: boolean;
  bigStr?: string | null;
  /** app zeruje STATE.calc.lastResult (strefy czasowe) */
  _stateClear?: boolean;
  /** wynik z algebry wymiarowej (js/quantity-algebra.js) */
  _qalg?: boolean;
  /** wiadomo, czy wynik jest dokładny (rachunek na ułamkach) */
  _exactKnown?: boolean;
  /** Tylko gdy `options.debug === true` */
  _debugCode?: string | null;
  _debugDetail?: string | null;
}

export interface UnitDef { cat?: string; factor?: number; base?: string; custom?: boolean; dimensionless?: boolean }

export interface ParserEvaluateOptions {
  firstUnitWins?: boolean;
  /** Linia Notatnika: „16:9” zostaje tekstem, bez dzielenia. */
  notepad?: boolean;
  keepWorkCurrency?: boolean;
  fxRates?: Record<string, number>;
  fxReady?: boolean;
  defaultCurrency?: string;
  currencyCompactSymbols?: boolean;
  constants?: Array<{ name?: string; value?: unknown; kind?: string; unit?: string; dimensionless?: boolean }>;
  lastAnswer?: number | null;
  /** Dokładny ułamek „ans” („1÷30”), null = przybliżenie, '' = dokładnie to, co w lastAnswer; bez tego jak ''. */
  lastAnswerRatio?: string | null;
  /** Liczby wstawione do działania zamiast widocznego wyniku (js/result-carry.js, open). */
  literals?: Array<{ text: string; ratio: string | null }>;
  evalConstNumeric?: (c: { value?: unknown }) => number;
  unitDefs?: Record<string, UnitDef>;
  unitDisplay?: Record<string, string>;
  unitNamesRe?: string;
  defaultUnits?: Record<string, string>;
  debug?: boolean;
}

export interface CurrencyResolveResult {
  expr: string;
  unit: string | null;
  hasCurrency: boolean;
  pending: boolean;
  valueInBase?: number;
  curMul?: number;
  workCode?: string;
}

export interface Matm0Parser {
  evaluate(raw: string, options?: ParserEvaluateOptions): EvaluateResult;
  /** Bardzo długie liczby (≥ 100 cyfr) liczone dokładnie; null = zwykła droga. */
  evaluateLong: (raw: string, options?: ParserEvaluateOptions) => EvaluateResult | null;
  dropEmptyListSlots: (s: string) => string;
  classifyConstValue: (val: unknown) => { mode: 'func' | 'simple' | 'op' | 'expr'; sub: string; norm: string };
  isFuncConst: (c: { value?: unknown } | null) => boolean;
  knownConstUnit: (u: string, options?: ParserEvaluateOptions) => string | null;
  buildUnitRegistry: (unitCategories?: Record<string, unknown>) => {
    units: Record<string, UnitDef>;
    exact?: Record<string, unknown>;
    display: Record<string, string>;
  };
  resolveCurrencyExpression: (raw: string, options?: ParserEvaluateOptions) => CurrencyResolveResult;
  resolveUnitsExpression: (raw: string, options?: ParserEvaluateOptions) => Record<string, unknown>;
  analyzeUnitMix: (raw: string, options?: ParserEvaluateOptions) => Record<string, unknown> | null;
  evalClockExpression: (raw: string) => EvaluateResult | null;
  evalDateExpression: (raw: string) => EvaluateResult | null;
  evalTimezoneExpression: (raw: string) => EvaluateResult | null;
  evalPercentQuery: (raw: string) => EvaluateResult | null;
  evalPercentOfPercent: (raw: string) => EvaluateResult | null;
  evalPercentDifference: (raw: string) => EvaluateResult | null;
  evalPercentBaseQuery: (raw: string, options?: ParserEvaluateOptions) => EvaluateResult | null;
  evalPeriodPercentage: (raw: string) => EvaluateResult | null;
  evalAverage: (raw: string) => EvaluateResult | null;
  evalAggregate: (raw: string) => EvaluateResult | null;
  evalRouteCost: (raw: string) => EvaluateResult | null;
  /** PIT (skala, liniowy, ryczałt, wspólnie) + pensja UoP brutto↔netto — parametry w taxParams. */
  evalTaxExpression: (raw: string) => EvaluateResult | null;
  taxParams: Record<string, number | number[]>;
  resolveCalcAnswer: (raw: string, lastAnswer?: number | null) => string;
  resolveCalcConstants: (raw: string, options?: ParserEvaluateOptions) => string;
  resolveFunctionConstants: (raw: string, options?: ParserEvaluateOptions) => string;
  expandNumericShorthands: (raw: string) => string;
  expandCurrencyShorthands: (raw: string, options?: { fxRates?: Record<string, number> }) => string;
  parseNaturalShortcuts: (raw: string) => string;
  resolveTrigDegrees: (raw: string) => string;
  preprocessShorthands: (raw: string, options?: { fxRates?: Record<string, number> }) => string;
  preprocessNatural: (raw: string) => string;
  formatDurationSeconds: (sec: number) => string;
  hasCurrencyInInput: (raw: string, options?: { fxRates?: Record<string, number> }) => boolean;
  currencyCodesInInput: (raw: string, options?: { fxRates?: Record<string, number> }) => string[];
  currencyCodeOfUnit: (unit: string | null, options?: { fxRates?: Record<string, number> }) => string | null;
  currencyTokenMap: (fxRates?: Record<string, number>) => Record<string, string>;
  currencyTokenRe: (map?: Record<string, string>) => string;
  currencyDisplay: (code: string, options?: { currencyCompactSymbols?: boolean }) => string;
  isDateUnit: (w: string) => boolean;
  setTodayForTests: (d: Date | null) => void;
  clearTodayForTests: () => void;
  setNowForTests: (d: Date | null) => void;
  clearNowForTests: () => void;
}

declare global {
  interface Window {
    MATM0_PARSER: Matm0Parser;
  }
}

export {};
