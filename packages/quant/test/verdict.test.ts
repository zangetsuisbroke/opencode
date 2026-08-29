import { describe, expect, it } from "bun:test"
import type { Metrics } from "../src/metrics.js"
import { judge } from "../src/verdict.js"

const os = (sharpe: number, cagr: number, maxdd: number): Metrics => ({
  cagr,
  vol: 0.15,
  sharpe,
  maxdd,
  calmar: cagr / Math.abs(maxdd),
  total: 0.2,
})

describe("judge", () => {
  it("wins when OOS Sharpe, robustness and drawdown all clear", () => {
    const { verdict, reason } = judge(os(0.84, 0.04, -0.1), os(0.3, 0.02, -0.4), 0.71, true)
    expect(verdict).toBe("WIN")
    expect(reason).toContain("0.84")
  })
  it("marks PROMISING when Sharpe is ok but robustness is not", () => {
    const { verdict } = judge(os(0.4, 0.03, -0.1), os(0.3, 0.02, -0.4), 0.2, true)
    expect(verdict).toBe("PROMISING")
  })
  it("loses on a weak OOS Sharpe", () => {
    const { verdict } = judge(os(0.1, 0.001, -0.2), os(0.3, 0.02, -0.4), 0.9, true)
    expect(verdict).toBe("LOSE")
  })
  it("returns NO_DATA without an OOS window", () => {
    const { verdict } = judge(os(0.9, 0.05, -0.1), os(0.3, 0.02, -0.4), 1, false)
    expect(verdict).toBe("NO_DATA")
  })
})