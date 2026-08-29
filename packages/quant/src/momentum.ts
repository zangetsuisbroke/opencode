import { COST as COST_DEFAULT } from "./engine.js"
import type { MonthlyResult, Params, Series } from "./engine.js"

export function monthEnds(symbols: Record<string, Series>): {
  months: string[]
  closes: Record<string, number[]>
} {
  const perSym: Record<string, Map<string, number>> = {}
  let allKeys = new Set<string>()
  for (const [sym, s] of Object.entries(symbols)) {
    const m = new Map<string, number>()
    for (let i = 0; i < s.dates.length; i++) {
      const key = s.dates[i].slice(0, 7)
      allKeys.add(key)
      m.set(key, s.close[i])
    }
    perSym[sym] = m
  }
  const months = Array.from(allKeys).sort()
  const closes: Record<string, number[]> = {}
  for (const sym of Object.keys(symbols)) {
    const arr = new Array<number>(months.length)
    const m = perSym[sym]
    let carried: number | undefined
    for (let i = 0; i < months.length; i++) {
      const v = m.get(months[i])
      arr[i] = v === undefined ? (carried as number) : v
      if (v !== undefined) carried = v
    }
    closes[sym] = arr
  }
  return { months, closes }
}

function momentumReturns(
  symbols: Record<string, Series>,
  p: Params,
  cost: number,
  dual: boolean,
): MonthlyResult {
  const { months, closes } = monthEnds(symbols)
  const syms = Object.keys(closes)
  const M = months.length
  const sig: Record<string, number[]> = {}
  const nxt: Record<string, number[]> = {}
  for (const sym of syms) {
    const c = closes[sym]
    const s = new Array<number>(M).fill(NaN)
    const nx = new Array<number>(M).fill(NaN)
    for (let m = 1; m < M; m++) {
      nx[m] = c[m - 1] !== 0 && !Number.isNaN(c[m - 1]) ? c[m] / c[m - 1] - 1 : 0
      if (m >= 13 && !Number.isNaN(c[m - 13]) && c[m - 13] !== 0) {
        s[m] = c[m - 1] / c[m - 13] - 1
      }
    }
    sig[sym] = s
    nxt[sym] = nx
  }

  const topQ = typeof p.top_q === "number" ? p.top_q : 0.25
  const short = p.short === true
  const wts: Record<string, number[]> = {}
  for (const sym of syms) wts[sym] = new Array<number>(M).fill(0)

  for (let m = 13; m < M; m++) {
    const scored = syms
      .map((sym) => ({ sym, v: sig[sym][m] }))
      .filter((x) => Number.isFinite(x.v))
    if (scored.length < 4) continue
    if (dual) {
      if (scored.some((x) => x.v > 0)) {
        const best = scored.reduce((a, b) => (b.v > a.v ? b : a)).sym
        wts[best][m] = 1
      }
      continue
    }
    scored.sort((a, b) => b.v - a.v)
    const k = Math.max(1, Math.round(scored.length * topQ))
    for (const entry of scored.slice(0, k)) wts[entry.sym][m] = short ? 0.5 / k : 1 / k
    if (short) {
      for (const entry of scored.slice(scored.length - k)) wts[entry.sym][m] = -0.5 / k
    }
  }

  const rets = new Array<number>(M).fill(0)
  for (let m = 13; m < M; m++) {
    let sum = 0
    let turn = 0
    for (const sym of syms) {
      sum += wts[sym][m - 1] * nxt[sym][m]
      turn += Math.abs(wts[sym][m] - wts[sym][m - 1])
    }
    rets[m] = sum - 0.5 * turn * cost
  }

  const monthDates = months.map(
    (mk) => `${mk}-${new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7), 0)).getUTCDate().toString().padStart(2, "0")}`,
  )
  return { rets, trades: 0, dates: monthDates }
}

export function archMomentumCS(symbols: Record<string, Series>, p: Params, cost = COST_DEFAULT): MonthlyResult {
  return momentumReturns(symbols, p, cost, false)
}

export function archDualMomentum(symbols: Record<string, Series>, p: Params, cost = COST_DEFAULT): MonthlyResult {
  return momentumReturns(symbols, p, cost, true)
}