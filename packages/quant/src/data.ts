import fs from "node:fs/promises"
import path from "node:path"
import type { Series } from "./engine.js"

export function parseCsv(text: string): Series {
  const dates: string[] = []
  const open: number[] = []
  const high: number[] = []
  const low: number[] = []
  const close: number[] = []
  const rows = text.split(/\r?\n/)
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i]) continue
    const cols = rows[i].split(",")
    if (cols.length < 5) continue
    const d = cols[0].trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue
    const o = Number(cols[1])
    const h = Number(cols[2])
    const l = Number(cols[3])
    const c = Number(cols[4])
    if (![o, h, l, c].every((v) => Number.isFinite(v))) continue
    dates.push(d)
    open.push(o)
    high.push(h)
    low.push(l)
    close.push(c)
  }
  const order = dates.map((d, i) => ({ d, i })).sort((a, b) => (a.d < b.d ? -1 : 1))
  return {
    dates: order.map((o) => o.d),
    open: order.map((o) => open[o.i]),
    high: order.map((o) => high[o.i]),
    low: order.map((o) => low[o.i]),
    close: order.map((o) => close[o.i]),
  }
}

export function toCsv(s: Series): string {
  const lines = ["Date,Open,High,Low,Close,Volume"]
  for (let i = 0; i < s.dates.length; i++) {
    lines.push(`${s.dates[i]},${s.open[i]},${s.high[i]},${s.low[i]},${s.close[i]},0`)
  }
  return lines.join("\n")
}

function cacheFile(cacheDir: string, symbol: string): string {
  return path.join(cacheDir, `${symbol.toLowerCase()}.csv`)
}

export async function fetchDaily(symbol: string, cacheDir: string): Promise<Series> {
  const file = cacheFile(cacheDir, symbol)
  try {
    const existing = await fs.readFile(file, "utf8")
    const parsed = parseCsv(existing)
    if (parsed.dates.length > 2) return parsed
  } catch {
    // no cached copy yet
  }
  const url = `https://stooq.com/q/d/l/?s=${symbol}&i=d`
  const res = await fetch(url, { headers: { "User-Agent": "opencode-quant/1.0" } })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${symbol} from ${url}`)
  const text = await res.text()
  const parsed = parseCsv(text)
  if (parsed.dates.length < 2) throw new Error(`no usable rows for ${symbol} from ${url}`)
  await fs.mkdir(cacheDir, { recursive: true })
  await fs.writeFile(file, toCsv(parsed))
  return parsed
}