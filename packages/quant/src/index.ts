export { ARCHETYPES, runBacktest, robustness, sliceRets } from "./backtest.js"
export type { ArchetypeDef, BacktestResult, BacktestSpec } from "./backtest.js"
export { fetchDaily, parseCsv, toCsv } from "./data.js"
export {
  archBollRev,
  archIbsRev,
  archLag1Rev,
  archRsiMR,
  archSmaCross,
  archTsiMR,
  COST,
  simulateLongOnly,
} from "./engine.js"
export type { DailyResult, Params, Series } from "./engine.js"
export { metrics, pctChange } from "./metrics.js"
export type { Metrics } from "./metrics.js"
export { archDualMomentum, archMomentumCS, monthEnds } from "./momentum.js"
export { judge, ROBUST_FRAC, WIN_OOS_SHARPE } from "./verdict.js"
export type { Verdict } from "./verdict.js"