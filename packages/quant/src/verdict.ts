import type { Metrics } from "./metrics.js"

export type Verdict = "WIN" | "PROMISING" | "LOSE" | "NO_DATA"

export const WIN_OOS_SHARPE = 0.5
export const ROBUST_FRAC = 0.5

export function judge(
  os: Metrics | null,
  bench: Metrics | null,
  robustFrac: number,
  hasOos: boolean,
): { verdict: Verdict; reason: string } {
  if (!hasOos || os === null || Number.isNaN(os.sharpe)) {
    return { verdict: "NO_DATA", reason: "no OOS window or empty OOS period" }
  }
  const c1 = os.sharpe >= WIN_OOS_SHARPE
  const c2 = os.cagr > 0
  const c3 = robustFrac >= ROBUST_FRAC
  const c4 = bench !== null && os.maxdd > bench.maxdd
  if (c1 && c2 && c3 && c4) {
    return { verdict: "WIN", reason: `OOS Sharpe ${os.sharpe.toFixed(2)}, robust ${(robustFrac * 100).toFixed(0)}%, shallower DD` }
  }
  if (os.sharpe >= 0.3 && (bench === null || c4)) {
    return { verdict: "PROMISING", reason: `OOS Sharpe ${os.sharpe.toFixed(2)}, robustness ${(robustFrac * 100).toFixed(0)}%` }
  }
  return { verdict: "LOSE", reason: `OOS Sharpe ${os.sharpe.toFixed(2)}` }
}