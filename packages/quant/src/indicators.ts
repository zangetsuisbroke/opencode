export function diff(values: number[]): number[] {
  const out = new Array<number>(values.length)
  out[0] = 0
  for (let i = 1; i < values.length; i++) out[i] = values[i] - values[i - 1]
  return out
}

export function ewma(values: number[], span: number): number[] {
  const out = new Array<number>(values.length)
  if (values.length === 0) return out
  const a = 2 / (span + 1)
  let prev = values[0]
  out[0] = prev
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * a + prev * (1 - a)
    out[i] = prev
  }
  return out
}

export function sma(values: number[], w: number): number[] {
  const out = new Array<number>(values.length).fill(NaN)
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= w) sum -= values[i - w]
    if (i >= w - 1) out[i] = sum / w
  }
  return out
}

export function rollingMin(values: number[], w: number): number[] {
  const out = new Array<number>(values.length).fill(NaN)
  for (let i = 0; i < values.length; i++) {
    let m = Infinity
    for (let k = Math.max(0, i - w + 1); k <= i; k++) m = Math.min(m, values[k])
    out[i] = m
  }
  return out
}

export function tsi(close: number[], r = 25, s = 13): number[] {
  const pc = diff(close)
  const s1 = ewma(pc, r)
  const s2 = ewma(s1, s)
  const a1 = ewma(pc.map(Math.abs), r)
  const a2 = ewma(a1, s)
  const out = new Array<number>(close.length)
  for (let i = 0; i < close.length; i++) out[i] = a2[i] === 0 ? NaN : (100 * s2[i]) / a2[i]
  return out
}

export function rsiWilder(close: number[], n = 14): number[] {
  const out = new Array<number>(close.length)
  out[0] = NaN
  let ag = 0
  let al = 0
  for (let i = 1; i < close.length; i++) {
    const d = close[i] - close[i - 1]
    const g = Math.max(d, 0)
    const l = Math.max(-d, 0)
    ag = (i === 1 ? g : g / n + ag * (1 - 1 / n))
    al = (i === 1 ? l : l / n + al * (1 - 1 / n))
    out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al)
  }
  return out
}

export function rollingStd(values: number[], w: number): number[] {
  const out = new Array<number>(values.length).fill(NaN)
  for (let i = 0; i < values.length; i++) {
    const lo = Math.max(0, i - w + 1)
    if (i - lo + 1 < 2) continue
    let mean = 0
    for (let k = lo; k <= i; k++) mean += values[k]
    mean /= i - lo + 1
    let v = 0
    for (let k = lo; k <= i; k++) v += (values[k] - mean) ** 2
    out[i] = Math.sqrt(v / (i - lo + 1))
  }
  return out
}