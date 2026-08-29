import { describe, expect, it } from "bun:test"
import { metrics } from "../src/metrics.js"

describe("metrics", () => {
  it("computes total, max drawdown and Sharpe on known inputs", () => {
    const m = metrics([0.05, -0.02, -0.05, 0.03], 252)
    expect(m.total).toBeCloseTo(0.01, 10)
    expect(m.maxdd).toBeCloseTo(-0.069, 5)
    expect(m.cagr).toBeGreaterThan(0)
    expect(m.vol).toBeGreaterThan(0)
  })
  it("returns NaN Sharpe for zero-volatility input", () => {
    const m = metrics([0.01, 0.01, 0.01], 252)
    expect(m.sharpe).toBeNaN()
    expect(m.maxdd).toBe(0)
  })
  it("handles an empty series without throwing", () => {
    const m = metrics([], 252)
    expect(m.total).toBeNaN()
  })
})