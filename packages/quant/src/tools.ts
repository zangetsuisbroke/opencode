import path from "node:path"
import { tool } from "@opencode-ai/plugin/tool"
import { z } from "zod"
import { ARCHETYPES, runBacktest } from "./backtest.js"
import type { BacktestResult } from "./backtest.js"
import { fetchDaily } from "./data.js"
import type { Params, Series } from "./engine.js"

const SeriesToolSchema = z.object({
  dates: z.array(z.string()),
  open: z.array(z.number()),
  high: z.array(z.number()),
  low: z.array(z.number()),
  close: z.array(z.number()),
})

function fmt(v: number): string {
  return Number.isFinite(v) ? v.toFixed(2) : "n/a"
}

function pct(v: number): string {
  return Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : "n/a"
}

function metricsLine(label: string, m: { sharpe: number; cagr: number; maxdd: number } | null): string {
  if (m === null) return `${label}  no sample`
  return `${label}  Sharpe ${fmt(m.sharpe)} | CAGR ${pct(m.cagr)} | MaxDD ${pct(m.maxdd)}`
}

function renderBacktest(res: BacktestResult): string {
  const lines: string[] = []
  lines.push(`spec: ${res.archetype} on ${res.symbols.join("+")} | freq ${res.freq}/yr | costs ${res.params.costs_bps}bpts`)
  lines.push(`rows ${res.nRows} | oos ${res.hasOos ? `${res.oos} (${res.oosRows} rows)` : "none"} | bench ${res.bench ?? "none"}`)
  lines.push(metricsLine("full", res.full))
  lines.push(metricsLine("is  ", res.is))
  lines.push(metricsLine("oos ", res.os))
  lines.push(metricsLine("bench", res.benchMetrics))
  lines.push(`robustness ${(res.robustness * 100).toFixed(0)}% (${res.robustnessVariants} variants)`)
  lines.push(`VERDICT ${res.verdict}: ${res.reason}`)
  const payload = {
    archetype: res.archetype,
    symbols: res.symbols,
    freq: res.freq,
    params: res.params,
    oos: res.oos,
    is_sharpe: Number.isFinite(res.is?.sharpe) ? res.is?.sharpe : null,
    oos_sharpe: Number.isFinite(res.os?.sharpe) ? res.os?.sharpe : null,
    oos_cagr: Number.isFinite(res.os?.cagr) ? res.os?.cagr : null,
    oos_maxdd: Number.isFinite(res.os?.maxdd) ? res.os?.maxdd : null,
    bench_sharpe: Number.isFinite(res.benchMetrics?.sharpe) ? res.benchMetrics?.sharpe : null,
    bench_maxdd: Number.isFinite(res.benchMetrics?.maxdd) ? res.benchMetrics?.maxdd : null,
    n_rows: res.nRows,
    oos_rows: res.oosRows,
    robust_frac: res.robustness,
    verdict: res.verdict,
    reason: res.reason,
  }
  lines.push(JSON.stringify(payload))
  return lines.join("\n")
}

async function resolveHistory(
  symbols: string[],
  inline: Record<string, Series> | undefined,
  cacheDir: string,
): Promise<Record<string, Series>> {
  const out: Record<string, Series> = {}
  for (const sym of symbols) {
    if (inline?.[sym]) {
      out[sym] = inline[sym]
      continue
    }
    out[sym] = await fetchDaily(sym, cacheDir)
  }
  return out
}

function cacheDir(worktree: string, explicit?: string): string {
  return explicit ?? path.join(worktree, ".quant", "cache")
}

export const quantStrategies = tool({
  description:
    "List the available quantitative strategy archetypes (id, frequency, default parameters, and what each trades). Use this before deciding which archetype a trading paper's rules map onto.",
  args: {},
  async execute() {
    const lines = Object.values(ARCHETYPES).map((a) => {
      const params: string[] = []
      for (const [k, v] of Object.entries(a.params)) params.push(`${k}=${String(v)}`)
      return `${a.id} | ${a.multi ? "multi-asset" : "single-asset"} | ${a.freq}/yr | ${params.join(" ")}\n  ${a.description}`
    })
    return `Available archetypes:\n${lines.join("\n")}`
  },
})

export const quantData = tool({
  description:
    "Fetch and cache daily OHLC history for one or more symbols (Stooq, no API key). Returns per-symbol row counts and date range so you can sanity-check coverage before backtesting.",
  args: {
    symbols: z.array(z.string()).min(1).describe("Symbols such as sp500usd, btcusd, fxi, efa, agg ..."),
    cache_dir: z.string().optional().describe("Override the data cache directory"),
    refresh: z.boolean().optional().describe("Re-download and overwrite the cached copy"),
  },
  async execute(args, ctx) {
    const dir = cacheDir(ctx.worktree, args.cache_dir)
    const lines: string[] = []
    for (const sym of args.symbols) {
      try {
        if (args.refresh === true) {
          const { unlink } = await import("node:fs/promises")
          await unlink(path.join(dir, `${sym.toLowerCase()}.csv`)).catch(() => {})
        }
        const s = await fetchDaily(sym, dir)
        lines.push(`${sym}: ${s.dates.length} rows ${s.dates[0]}..${s.dates[s.dates.length - 1]}`)
      } catch (err) {
        lines.push(`${sym}: FAILED ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    return { title: `quant_data ${args.symbols.join(", ")}`, output: lines.join("\n") }
  },
})

export const quantBacktest = tool({
  description:
    "Run a full out-of-sample backtest of a strategy archetype on one or more symbols: buy/hold-style metrics on in-sample and out-of-sample windows, benchmark comparison, parameter robustness, and a WIN/PROMISING/LOSE/NO_DATA verdict. Supply params from the archetype defaults (see quant_strategies); set oos to a YYYY-MM-DD split date. Costs default to 5 basis points per side.",
  args: {
    archetype: z.string().describe("One of the ids returned by quant_strategies"),
    symbol: z.string().optional().describe("Single asset for single-asset archetypes"),
    symbols: z.array(z.string()).min(2).optional().describe("Universe for monthly momentum archetypes"),
    params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional().describe("Overrides of archetype default parameters"),
    start: z.string().optional().describe("YYYY-MM-DD in-sample window start"),
    end: z.string().optional().describe("YYYY-MM-DD in-sample window end"),
    oos: z.string().optional().describe("YYYY-MM-DD out-of-sample split date; returns after this date are never tuned"),
    bench: z.string().optional().describe("Benchmark symbol for relative MaxDD comparison"),
    costs_bps: z.number().optional().describe("Round-trip cost assumption per side in basis points (default 5)"),
    robust_scales: z.array(z.number()).optional().describe("Robustness parameter scales, default [0.9, 1.1]"),
    cache_dir: z.string().optional().describe("Override the data cache directory"),
    history: z.record(z.string(), SeriesToolSchema).optional().describe("Inline OHLC history keyed by symbol; skips the data fetch"),
  },
  async execute(args, ctx) {
    const archetype = ARCHETYPES[args.archetype]
    if (!archetype) return `Unknown archetype '${args.archetype}'. Known: ${Object.keys(ARCHETYPES).join(", ")}`
    const symbols = args.symbols ?? (args.symbol ? [args.symbol] : null)
    if (!symbols) return "Provide either symbol or symbols."
    if (archetype.multi && args.symbols && args.symbols.length < 2) return "momentum archetypes need at least 2 symbols"
    let history: Record<string, Series>
    try {
      history = await resolveHistory(symbols, args.history, cacheDir(ctx.worktree, args.cache_dir))
    } catch (err) {
      return `Failed to load data: ${err instanceof Error ? err.message : String(err)}. Pass inline history or fix the symbol.`
    }
    const res = runBacktest(
      {
        archetype: args.archetype,
        symbol: args.symbol,
        symbols: args.symbols,
        params: args.params,
        period: args.start || args.end ? { start: args.start, end: args.end } : undefined,
        oos: args.oos,
        bench: args.bench,
        costsBps: args.costs_bps,
        robustScales: args.robust_scales,
      },
      history,
    )
    const out = renderBacktest(res)
    return { title: `quant_backtest ${args.archetype} ${symbols.join("+")}`, output: out }
  },
})