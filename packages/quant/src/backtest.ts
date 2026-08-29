import {
  archBollRev,
  archIbsRev,
  archLag1Rev,
  archRsiMR,
  archSmaCross,
  archTsiMR,
} from "./engine.js"
import type { DailyResult, Params, Series } from "./engine.js"
import { archDualMomentum, archMomentumCS } from "./momentum.js"
import { metrics, pctChange } from "./metrics.js"
import type { Metrics } from "./metrics.js"
import { judge } from "./verdict.js"
import type { Verdict } from "./verdict.js"

export type ArchetypeDef = {
  id: string
  freq: number
  multi: boolean
  params: Params
  description: string
}

export const ARCHETYPES: Record<string, ArchetypeDef> = {
  tsi_mean_reversion: {
    id: "tsi_mean_reversion",
    freq: 252,
    multi: false,
    params: { r: 25, s: 13, rsi_n: 14, oversold: -10, overbought: 25, rsi_window: 6, rsi_level: 40, max_hold: 6, stop_pct: 0.03 },
    description: "Long reversion when the double-smoothed TSI breaks back up from a deeply oversold level while RSI recently bottomed; exit on overbought, time stop, or stop-loss.",
  },
  rsi_mean_reversion: {
    id: "rsi_mean_reversion",
    freq: 252,
    multi: false,
    params: { rsi_n: 14, rsi_lo: 30, rsi_hi: 70 },
    description: "Long when Wilder RSI recovers above the lower band; exit when it reaches the upper band.",
  },
  sma_crossover: {
    id: "sma_crossover",
    freq: 252,
    multi: false,
    params: { fast: 20, slow: 50 },
    description: "Trend-following: long when the fast simple moving average crosses above the slow one, flat on cross-down.",
  },
  bollinger_reversion: {
    id: "bollinger_reversion",
    freq: 252,
    multi: false,
    params: { window: 20, k: 2 },
    description: "Long when price re-enters the lower Bollinger band; exit back at the middle band.",
  },
  ibs_reversion: {
    id: "ibs_reversion",
    freq: 252,
    multi: false,
    params: { ibs_th: 0.15, lookback: 3, exit_level: 0.6 },
    description: "Long after the intraday bar closes near the low (Internal Bar Strength) for N straight bars; exit on recovery.",
  },
  lag1_reversal: {
    id: "lag1_reversal",
    freq: 252,
    multi: false,
    params: {},
    description: "Always-in reversal: long after a down day, short after an up day, paying turnover cost on flips.",
  },
  momentum_cs: {
    id: "momentum_cs",
    freq: 12,
    multi: true,
    params: { top_q: 0.25 },
    description: "Monthly cross-sectional momentum: long the top quartile of the eligible universe by 12-1 return, skip the most recent month.",
  },
  dual_momentum: {
    id: "dual_momentum",
    freq: 12,
    multi: true,
    params: {},
    description: "Monthly dual momentum: hold the single best positive 12-1 asset, else cash.",
  },
}

export type BacktestSpec = {
  archetype: string
  symbol?: string
  symbols?: string[]
  params?: Params
  period?: { start?: string; end?: string }
  oos?: string
  bench?: string
  costsBps?: number
  robustScales?: number[]
}

export type BacktestResult = {
  archetype: string
  symbols: string[]
  freq: number
  params: Params
  period?: { start?: string; end?: string }
  oos?: string
  bench: string | null
  nRows: number
  oosRows: number
  hasOos: boolean
  full: Metrics
  is: Metrics | null
  os: Metrics | null
  benchMetrics: Metrics | null
  trades: number
  robustness: number
  robustnessVariants: number
  verdict: Verdict
  reason: string
}

export function sliceRets(
  dates: string[],
  rets: number[],
  period?: { start?: string; end?: string },
): { dates: string[]; rets: number[] } {
  const d: string[] = []
  const r: number[] = []
  for (let i = 0; i < dates.length; i++) {
    if (period?.start && dates[i] < period.start) continue
    if (period?.end && dates[i] > period.end) continue
    d.push(dates[i])
    r.push(rets[i])
  }
  return { dates: d, rets: r }
}

function computeStrategyReturns(def: ArchetypeDef, history: Record<string, Series>, params: Params): { rets: number[]; dates: string[]; trades: number } {
  if (def.multi) {
    const symbols: Record<string, Series> = {}
    for (const sym of Object.keys(history)) symbols[sym] = history[sym]
    const res =
      def.id === "dual_momentum" ? archDualMomentum(symbols, params) : archMomentumCS(symbols, params)
    return { rets: res.rets, dates: res.dates, trades: 0 }
  }
  const sym = Object.keys(history)[0]
  const series = history[sym]
  if (!series) throw new Error(`no data for ${sym ?? "missing symbol"}`)
  const fns: Record<string, (s: Series, p: Params, cost?: number) => DailyResult> = {
    tsi_mean_reversion: archTsiMR,
    rsi_mean_reversion: archRsiMR,
    sma_crossover: archSmaCross,
    bollinger_reversion: archBollRev,
    ibs_reversion: archIbsRev,
    lag1_reversal: archLag1Rev,
  }
  const fn = fns[def.id]
  if (!fn) throw new Error(`unknown archetype ${def.id}`)
  const cost = params.costs_bps !== undefined && typeof params.costs_bps === "number" ? params.costs_bps / 10000 : 0.0005
  const res = fn(series, params, cost)
  return { rets: res.rets, dates: res.dates, trades: res.trades }
}

export function robustness(
  base: Params,
  spec: { oos?: string; robustScales?: number[] },
  history: Record<string, Series>,
  def: ArchetypeDef,
): { frac: number; variants: number } {
  const scales = spec.robustScales ?? [0.9, 1.1]
  const variants: Params[] = [base]
  for (const [k, v] of Object.entries(base)) {
    if (typeof v !== "number") continue
    for (const s of scales) {
      variants.push({ ...base, [k]: Number.isInteger(v) ? Math.max(1, Math.round(v * s)) : v * s })
    }
  }
  let pass = 0
  let total = 0
  for (const v of variants) {
    const { rets, dates } = computeStrategyReturns(def, history, v)
    const osPart = spec.oos ? sliceRets(dates, rets, { start: spec.oos }) : sliceRets(dates, rets)
    if (osPart.rets.length > 3) {
      total++
      if (metrics(osPart.rets, def.freq).sharpe >= 0.5) pass++
    }
  }
  return { frac: total === 0 ? 0 : pass / total, variants: total }
}

export function runBacktest(spec: BacktestSpec, history: Record<string, Series>): BacktestResult {
  const def = ARCHETYPES[spec.archetype]
  if (!def) throw new Error(`unknown archetype ${spec.archetype}`)
  const params: Params = { ...def.params, ...(spec.params ?? {}) }
  const costBps = typeof spec.costsBps === "number" ? spec.costsBps : 5
  if (params.costs_bps === undefined) params.costs_bps = costBps

  const { rets, dates, trades } = computeStrategyReturns(def, history, params)
  const sliced = sliceRets(dates, rets, spec.period)
  const full = metrics(sliced.rets, def.freq)
  const osPart = spec.oos ? sliceRets(sliced.dates, sliced.rets, { start: spec.oos }) : null
  const isPart = spec.oos ? sliceRets(sliced.dates, sliced.rets, { end: spec.oos }) : null
  const os = osPart && osPart.rets.length > 3 ? metrics(osPart.rets, def.freq) : null
  const is = isPart && isPart.rets.length > 3 ? metrics(isPart.rets, def.freq) : null

  let benchMetrics: Metrics | null = null
  if (spec.bench) {
    const benchSeries = history[spec.bench]
    if (benchSeries) {
      const bs = pctChange(benchSeries.close)
      const bslice = sliceRets(benchSeries.dates, bs, spec.period)
      benchMetrics = metrics(bslice.rets, def.freq)
    }
  }

  const { frac, variants } = robustness(params, spec, history, def)
  const { verdict, reason } = judge(os, benchMetrics, frac, spec.oos !== undefined)

  return {
    archetype: spec.archetype,
    symbols: spec.symbols ?? (spec.symbol ? [spec.symbol] : Object.keys(history)),
    freq: def.freq,
    params,
    period: spec.period,
    oos: spec.oos,
    bench: spec.bench ?? null,
    nRows: sliced.rets.length,
    oosRows: osPart?.rets.length ?? 0,
    hasOos: spec.oos !== undefined,
    full,
    is,
    os,
    benchMetrics,
    trades,
    robustness: frac,
    robustnessVariants: variants,
    verdict,
    reason,
  }
}