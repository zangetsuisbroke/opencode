import type { Series } from "../src/engine.js"

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeSeries(n: number, seed: number, start = "2000-01-03"): Series {
  const rand = mulberry32(seed)
  const dates: string[] = []
  const open: number[] = []
  const high: number[] = []
  const low: number[] = []
  const close: number[] = []
  const base = new Date(start)
  let price = 100
  for (let i = 0; i < n; i++) {
    const d = new Date(base)
    d.setUTCDate(base.getUTCDate() + i)
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1)
    if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2)
    const o = price
    const r = (rand() - 0.5) * 0.02 + 0.0002
    const c = o * (1 + r)
    const h = Math.max(o, c) * (1 + 0.004 * rand())
    const l = Math.min(o, c) * (1 - 0.004 * rand())
    dates.push(d.toISOString().slice(0, 10))
    open.push(o)
    high.push(h)
    low.push(l)
    close.push(c)
    price = c
  }
  return { dates, open, high, low, close }
}

export function trendingSeries(n: number, seed: number, drift: number): Series {
  const rand = mulberry32(seed)
  const dates: string[] = []
  const open: number[] = []
  const high: number[] = []
  const low: number[] = []
  const close: number[] = []
  const base = new Date("2000-01-03")
  let price = 100
  for (let i = 0; i < n; i++) {
    const d = new Date(base)
    d.setUTCDate(base.getUTCDate() + i)
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1)
    if (d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 2)
    const o = price
    const c = o * (1 + drift + 0.01 * (rand() - 0.5))
    const h = Math.max(o, c) * 1.005
    const l = Math.min(o, c) * 0.995
    dates.push(d.toISOString().slice(0, 10))
    open.push(o)
    high.push(h)
    low.push(l)
    close.push(c)
    price = c
  }
  return { dates, open, high, low, close }
}