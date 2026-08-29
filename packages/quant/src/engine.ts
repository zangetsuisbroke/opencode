import { rollingMin, rollingStd, rsiWilder, sma, tsi } from "./indicators.js"

export type Series = {
  dates: string[]
  open: number[]
  high: number[]
  low: number[]
  close: number[]
}

export type DailyResult = {
  rets: number[]
  dates: string[]
  trades: number
}

export type MonthlyResult = {
  rets: number[]
  dates: string[]
  trades: number
}

export type Params = Record<string, number | string | boolean>

export const COST = 0.0005

export function simulateLongOnly(
  close: number[],
  open: number[],
  entry: boolean[],
  exit: boolean[] | null,
  maxHold: number | null,
  stopPct: number | null,
  cost = COST,
): { rets: number[]; trades: number } {
  const n = close.length
  const rets = new Array<number>(n).fill(0)
  let trades = 0
  let inPos = false
  let entryPx = 0
  let entryBar = 0
  for (let i = 1; i < n; i++) {
    if (inPos) {
      if (i === entryBar) {
        const r = close[i] / entryPx - 1 - cost
        if (stopPct !== null && r <= -stopPct) {
          trades++
          rets[i] = r
          inPos = false
          continue
        }
        rets[i] = r
      } else {
        const r = close[i] / close[i - 1] - 1
        const timed = maxHold !== null && i - entryBar >= maxHold
        const stopped = stopPct !== null && close[i] <= entryPx * (1 - stopPct)
        const crossed = exit !== null && exit[i]
        if (timed || stopped || crossed) {
          trades++
          rets[i] = r - cost
          inPos = false
        } else {
          rets[i] = r
        }
      }
    } else if (entry[i] && i + 1 < n) {
      inPos = true
      entryBar = i + 1
      entryPx = open[i + 1]
    }
  }
  return { rets, trades }
}

function num(p: Params, key: string, dflt: number): number {
  const v = p[key]
  return typeof v === "number" && Number.isFinite(v) ? v : dflt
}

function nullableNum(p: Params, key: string): number | null {
  const v = p[key]
  if (typeof v === "number" && Number.isFinite(v)) return v
  return null
}

function crossUp(fast: number[], slow: number[]): boolean[] {
  const out = new Array<boolean>(fast.length).fill(false)
  for (let i = 1; i < fast.length; i++) {
    out[i] = fast[i - 1] <= slow[i - 1] && fast[i] > slow[i]
  }
  return out
}

function crossDown(fast: number[], slow: number[]): boolean[] {
  const out = new Array<boolean>(fast.length).fill(false)
  for (let i = 1; i < fast.length; i++) {
    out[i] = fast[i - 1] >= slow[i - 1] && fast[i] < slow[i]
  }
  return out
}

function runDaily(
  s: Series,
  entry: boolean[],
  exit: boolean[] | null,
  p: Params,
  cost: number,
): DailyResult {
  const { rets, trades } = simulateLongOnly(
    s.close,
    s.open,
    entry,
    exit,
    nullableNum(p, "max_hold"),
    nullableNum(p, "stop_pct"),
    cost,
  )
  return { rets, trades, dates: s.dates }
}

export function archTsiMR(s: Series, p: Params, cost = COST): DailyResult {
  const t = tsi(s.close, num(p, "r", 25), num(p, "s", 13))
  const r = rsiWilder(s.close, num(p, "rsi_n", 14))
  const os = num(p, "oversold", -10)
  const ob = num(p, "overbought", 25)
  const rsw = num(p, "rsi_window", 6)
  const rsl = num(p, "rsi_level", 40)
  const rmin = rollingMin(r, rsw)
  const n = s.close.length
  const entry = new Array<boolean>(n).fill(false)
  const exit = new Array<boolean>(n).fill(false)
  for (let i = 1; i < n; i++) {
    // No look-ahead: the TSI cross uses the previous bar, direction is confirmed
    // today, and RSI must have dipped inside the window on or before today.
    entry[i] = t[i - 1] < os && t[i] >= os && rmin[i] < rsl
    exit[i] = t[i] >= ob
  }
  return runDaily(s, entry, exit, p, cost)
}

export function archRsiMR(s: Series, p: Params, cost = COST): DailyResult {
  const r = rsiWilder(s.close, num(p, "rsi_n", 14))
  const lo = num(p, "rsi_lo", 30)
  const hi = num(p, "rsi_hi", 70)
  const n = s.close.length
  const entry = new Array<boolean>(n).fill(false)
  const exit = new Array<boolean>(n).fill(false)
  for (let i = 1; i < n; i++) {
    entry[i] = r[i - 1] < lo && r[i] >= lo
    exit[i] = r[i] >= hi
  }
  return runDaily(s, entry, exit, p, cost)
}

export function archSmaCross(s: Series, p: Params, cost = COST): DailyResult {
  const fast = sma(s.close, num(p, "fast", 20))
  const slow = sma(s.close, num(p, "slow", 50))
  return runDaily(s, crossUp(fast, slow), crossDown(fast, slow), p, cost)
}

export function archBollRev(s: Series, p: Params, cost = COST): DailyResult {
  const w = num(p, "window", 20)
  const k = num(p, "k", 2)
  const mid = sma(s.close, w)
  const sd = rollingStd(s.close, w)
  const n = s.close.length
  const low = new Array<number>(n)
  const entry = new Array<boolean>(n).fill(false)
  const exit = new Array<boolean>(n).fill(false)
  for (let i = 0; i < n; i++) {
    low[i] = mid[i] - k * sd[i]
    if (i > 0) {
      entry[i] = s.close[i - 1] < low[i - 1] && s.close[i] >= low[i]
      exit[i] = s.close[i] >= mid[i]
    }
  }
  return runDaily(s, entry, exit, p, cost)
}

export function archIbsRev(s: Series, p: Params, cost = COST): DailyResult {
  const thr = num(p, "ibs_th", 0.15)
  const look = num(p, "lookback", 3)
  const exitLv = num(p, "exit_level", 0.6)
  const n = s.close.length
  const ibs = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const rng = s.high[i] - s.low[i]
    ibs[i] = rng === 0 ? NaN : (s.close[i] - s.low[i]) / rng
  }
  const entry = new Array<boolean>(n).fill(false)
  const exit = new Array<boolean>(n).fill(false)
  for (let i = 0; i < n; i++) {
    let weak = false
    for (let k = Math.max(0, i - look + 1); k <= i; k++) weak = weak || ibs[k] < thr
    entry[i] = weak && !Number.isNaN(ibs[i])
    exit[i] = ibs[i] >= exitLv
  }
  return runDaily(s, entry, exit, p, cost)
}

export function archLag1Rev(s: Series, _p: Params, cost = COST): DailyResult {
  const n = s.close.length
  const rets = new Array<number>(n).fill(0)
  let prevPos = 0
  for (let i = 1; i < n; i++) {
    const r = s.close[i - 1] === 0 ? 0 : s.close[i] / s.close[i - 1] - 1
    const prevRet = i > 1 && s.close[i - 2] !== 0 ? s.close[i - 1] / s.close[i - 2] - 1 : 0
    const pos = prevRet > 0 ? -1 : prevRet < 0 ? 1 : 0
    const flip = i > 1 ? Math.abs(pos - prevPos) : 0
    rets[i] = pos * r - flip * cost
    prevPos = pos
  }
  return { rets, trades: 0, dates: s.dates }
}