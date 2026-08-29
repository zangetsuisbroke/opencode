import { describe, expect, it } from "bun:test"
import { runBacktest } from "../src/backtest.js"
import { parseCsv, toCsv } from "../src/data.js"
import { archMomentumCS, monthEnds } from "../src/momentum.js"
import { makeSeries, trendingSeries } from "./helpers.js"

describe("runBacktest", () => {
  it("produces a full result on synthetic daily data", () => {
    const history = { spy: makeSeries(1500, 42) }
    const res = runBacktest(
      { archetype: "tsi_mean_reversion", symbol: "spy", oos: "2003-01-01", bench: "spy" },
      history,
    )
    expect(res.nRows).toBe(1500)
    expect(res.hasOos).toBe(true)
    expect(res.verdict).toBeOneOf(["WIN", "PROMISING", "LOSE"])
    expect(res.robustness).toBeGreaterThanOrEqual(0)
    expect(res.robustness).toBeLessThanOrEqual(1)
    expect(res.robustnessVariants).toBe(1 + 2 * 10)
    expect(res.os).not.toBeNull()
    expect(res.benchMetrics).not.toBeNull()
  })
  it("is deterministic across repeated runs", () => {
    const history = { q1: makeSeries(900, 5) }
    const a = runBacktest({ archetype: "rsi_mean_reversion", symbol: "q1", oos: "2002-01-01" }, history)
    const b = runBacktest({ archetype: "rsi_mean_reversion", symbol: "q1", oos: "2002-01-01" }, history)
    expect(a).toEqual(b)
  })
})

describe("momentum", () => {
  it("computes aligned month-end closes", () => {
    const symbols = { a: makeSeries(400, 1), b: makeSeries(400, 2) }
    const { months, closes } = monthEnds(symbols)
    expect(months.length).toBeGreaterThan(12)
    expect(closes.a).toHaveLength(months.length)
    expect(closes.b).toHaveLength(months.length)
  })
  it("returns finite monthly returns after the 12-month warmup", () => {
    const symbols = { a: trendingSeries(1500, 1, 0.004), b: trendingSeries(1500, 2, -0.002) }
    const res = archMomentumCS(symbols, {})
    const active = res.rets.slice(13)
    expect(active.length).toBeGreaterThan(30)
    for (const r of active) expect(Number.isFinite(r)).toBe(true)
    expect(res.dates).toHaveLength(res.rets.length)
  })
})

describe("data", () => {
  it("round-trips through the CSV parser", () => {
    const s = makeSeries(5, 9)
    const parsed = parseCsv(toCsv(s))
    expect(parsed.dates).toEqual(s.dates)
    expect(parsed.close).toEqual(s.close)
  })
  it("ignores malformed rows and sort-orders ascending", () => {
    const csv = "Date,Open,High,Low,Close,Volume\n2020-05-02,1,2,1,1.5,0\njunk,1,2,3,4,0\n2020-05-01,2,3,2,2.5,0\n"
    const parsed = parseCsv(csv)
    expect(parsed.dates).toEqual(["2020-05-01", "2020-05-02"])
    expect(parsed.close).toEqual([2.5, 1.5])
  })
})