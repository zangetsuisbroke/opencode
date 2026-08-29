export type Metrics = {
  cagr: number
  vol: number
  sharpe: number
  maxdd: number
  calmar: number
  total: number
}

function meanStd(values: number[]): { mean: number; std: number } {
  const n = values.length
  if (n === 0) return { mean: NaN, std: NaN }
  let s = 0
  for (const v of values) s += v
  const mean = s / n
  if (n < 2) return { mean, std: NaN }
  let v = 0
  for (const x of values) v += (x - mean) ** 2
  return { mean, std: Math.sqrt(v / (n - 1)) }
}

export function metrics(returns: number[], freq = 252): Metrics {
  const vals = returns.filter((v) => Number.isFinite(v))
  const n = vals.length
  if (n === 0) {
    return { cagr: NaN, vol: NaN, sharpe: NaN, maxdd: NaN, calmar: NaN, total: NaN }
  }
  let sum = 0
  for (const v of vals) sum += v
  const { mean, std } = meanStd(vals)
  const yrs = n / freq
  const cagr = yrs > 0 && 1 + sum > 0 ? (1 + sum) ** (1 / yrs) - 1 : NaN
  const vol = std * Math.sqrt(freq)
  const sharpe = std > 0 ? (mean / std) * Math.sqrt(freq) : NaN
  let eq = 1
  let peak = 1
  let maxdd = 0
  for (const v of vals) {
    eq *= 1 + v
    peak = Math.max(peak, eq)
    maxdd = Math.min(maxdd, eq / peak - 1)
  }
  return {
    cagr,
    vol,
    sharpe,
    maxdd,
    calmar: maxdd < 0 && Number.isFinite(cagr) ? cagr / Math.abs(maxdd) : NaN,
    total: sum,
  }
}

export function pctChange(close: number[]): number[] {
  const out = new Array<number>(close.length).fill(0)
  for (let i = 1; i < close.length; i++) {
    out[i] = close[i - 1] !== 0 ? close[i] / close[i - 1] - 1 : 0
  }
  return out
}