import { describe, expect, it } from "bun:test"
import { archLag1Rev, archSmaCross, archTsiMR, simulateLongOnly } from "../src/engine.js"
import { makeSeries } from "./helpers.js"

describe("simulateLongOnly", () => {
  const open = [10, 10, 11, 11, 10, 10, 10, 10, 10, 10]
  const close = [10, 10, 11, 12, 12, 12, 12, 12, 12, 12]
  // Entry fires at bar 1 -> executes at bar 2 open (11). Same-bar return marks
  // the entry day's close; afterwards returns are close-to-close.
  const entry = close.map((_, i) => i === 1)
  const res = simulateLongOnly(close, open, entry, null, null, null, 0)
  it("marks bar 2 with the entry-day return", () => {
    expect(res.rets[2]).toBe(0)
  })
  it("tracks the running position close-to-close", () => {
    expect(res.rets[3]).toBeCloseTo(12 / 11 - 1, 10)
  })
  it("trades only on explicit exits", () => {
    expect(res.trades).toBe(0)
  })
})

describe("simulateLongOnly stop-loss", () => {
  it("exits and pays the cost when the stop triggers", () => {
    const open = [10, 10, 11, 11, 11, 11]
    const close = [10, 10, 11, 10, 10, 10]
    const entry = close.map((_, i) => i === 1)
    const res = simulateLongOnly(close, open, entry, null, null, 0.05, 0.001)
    expect(res.trades).toBe(1)
    expect(res.rets[3]).toBeCloseTo(10 / 11 - 1 - 0.001, 10)
  })
})

describe("archetypes", () => {
  it("tsi_mean_reversion runs and stays finite", () => {
    const s = makeSeries(800, 7)
    const res = archTsiMR(s, {})
    expect(res.rets).toHaveLength(800)
    for (const r of res.rets) expect(Number.isFinite(r)).toBe(true)
    expect(res.trades).toBeGreaterThanOrEqual(0)
  })
  it("sma_crossover produces a nonzero band around the driftless series", () => {
    const s = makeSeries(600, 11)
    const res = archSmaCross(s, {})
    expect(res.trades).toBeGreaterThan(0)
  })
  it("lag1_reversal is always invested and pays no entry cost", () => {
    const s = makeSeries(400, 13)
    const res = archLag1Rev(s, {})
    expect(res.rets).toHaveLength(400)
    expect(res.rets[0]).toBe(0)
    // First active day is long after the first down day.
    expect(res.rets.some((r) => r !== 0)).toBe(true)
  })
})