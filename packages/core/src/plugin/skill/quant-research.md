# Quant Research Loop

Turn quantitative-finance papers into backtested strategies, and log honest
verdicts. Each processed paper becomes a custom strategy module authored from
scratch; only a strategy that survives out-of-sample, parameter-perturbation,
and leak checks reaches the ledger. Verdicts are produced by shared runner
code, never by the module itself.

## When to use

Trigger on: researching quantitative trading papers (SSRN, arXiv preprints,
blog posts with a reproducible rule), "paper to strategy", "turn this paper
into a backtest", "find strategies from papers", or any request name-dropping
a trading rule (TSI, RSI mean reversion, dual momentum, cross-sectional
momentum, Bollinger reversion, intraday-bar-strength reversal).

Do NOT use for general coding, portfolio construction questions, or financial
advice.

## Loop stages

Run these stages in order. The workspace ledger lives at
`<workspace>/ledger/ledger.csv` (or `ledger.md` for human notes); every tested
strategy gets exactly one ledger row with its verdict and reason.

### 1. Discover

- arXiv: query the API for recent titles, e.g.
  `https://export.arxiv.org/api/query?search_query=all:%22trading%20strategy%22&start=0&max_results=20`.
- SSRN: fetch the search or abstract pages; if the site blocks scraping, fall
  back to a web search for the paper title/id and read the abstract from a
  summary page.
- Keep `inbox/processed.txt` updated so re-runs never reprocess the same
  paper.

### 2. Triage

For each paper decide, from the abstract alone:

1. Is there a **complete, unambiguous trading rule** (entry, exit, holding
   period)? Vague "momentum" or "low volatility" mentions usually are not.
2. Does it trade **price series** (daily OHLC or monthly closes)? Verdict
   rules, sectors, and sentiment signals usually require more than prices.
3. Can the paper's rule be expressed as a position rule over one or more
   price series?

Before authoring anything, read the community sanity file at
`<workspace>/obsidian/AlgoTrading Community Rules.md` (if present) and obey
its bans. Ban any **low-alpha** strategy — it must have an economic mechanism
(mean reversion of a stationary spread, momentum persistence, risk-premium
harvest, cross-asset mispricing) AND survive without lookback archaeology
(grid-searching indicator windows). Blocked indicator plays include MA
crossovers (golden/death cross), RSI divergence and plain RSI
overbought/oversold, MACD/stochastic/%R/CCI crosses, band-touch reversion,
SAR/SuperTrend, standalone candlestick patterns, and naive N-day breakouts.
Do not re-label a banned indicator to route around the ban. For bot-walled
sources like Reddit, use the `agent-browser` (Camoufox) skill; if its app is
unreachable, fall back to websearch on `site:`-indexed content and record the
provenance.

### 3. Plan the module

For every paper that passes triage, author
`strategies/<paperid>/PLAN.md` before writing code:

- Read the paper deeply; extract the exact rule (entry, exit, sizing,
  holding, lookbacks). If thresholds are vague, pick explicit defaults and
  state them as a caveat.
- Name the economic mechanism. Hard gate: no mechanism -> do not code.
- Choose `symbols`, `bench`, full `period`, `oos` split (paper's stated sample
  end minus ~one quarter, or the last 3-5 years), `freq` (252 daily).
- List the `PARAM_GRID`: the base config first, then ~4-10 perturbation
  variants (±10% steps on numeric params).
- Decide whether the rule maps cleanly onto an existing engine archetype
  (`quant_strategies`): if the paper is basically a known family (TSI, IBS,
  momentum, pairs z-score), take the fast path with `quant_backtest`. If it
  introduces new math, go custom.

### 4. Author the strategy module

Fork the contract at `strategies/TEMPLATE.md`. Produce
`strategies/<paperid>/strategy.py` (custom Python implementing ONLY the
paper's math: `PARAM_GRID` + `compute_positions(px, params) -> positions`)
and `strategies/<paperid>/meta.json` (id/symbols/bench/period/oos/freq/
mechanism). Do not implement costs, OOS splits, metrics, or verdicts inside
the module — the shared runner owns those.

Before running, do a **self code review** and write `REVIEW.md` (pass 1):
- signals depend only on rows at or before t (no `shift(-n)`, `iloc[-n]`,
  `tail()`, future bfill/ffill, full-history scaling);
- no same-bar fill; no survivorship/selection bias;
- mechanism declared and economic, not price-shape.

Run the mechanical leak check — it must PASS:

```
python engine/check_leak.py strategies/<paperid>/strategy.py --meta strategies/<paperid>/meta.json
```

If it FAILs, rewrite the module, re-review, re-run.

### 5. Run and ingest

```
python engine/ingest.py strategies/<paperid>/strategy.py --meta strategies/<paperid>/meta.json
```

The ingester re-runs the leak gate itself, recomputes gross returns with the
shared 5bps/side cost model, scores every `PARAM_GRID` variant, and writes one
ledger row with full/is/oos metrics, benchmark comparison, robustness
(fraction of variants with OOS Sharpe >= 0.5), and the verdict produced by
shared judge code:

- **WIN** — OOS Sharpe >= 0.5 AND OOS CAGR > 0 AND robustness >= 50% AND
  strategy MaxDD shallower than the benchmark.
- **PROMISING** — OOS Sharpe >= 0.3 and drawdown at least as good as the
  benchmark (or no benchmark).
- **LOSE** — everything else.
- **NO_DATA** — no OOS window or an empty OOS sample.

Do not relabel a LOSE. Do not cherry-pick parameters after seeing the OOS
result; adjust base params only if the paper itself gives different values.
For WIN (and PROMISING), run a **pass-2 code review** through a distinct
opencode agent instance before logging the result as conclusive.

### 6. Log

Ledger appends are automatic via `ingest.py`. Keep `inbox/processed.txt` up
to date. Record human caveats in the ledger reason/notes and in
`ledger.md`: e.g. "paper does not state thresholds, used defaults", "single
asset, 25 years", "survivorship possible".

### 7. Vault update

After logging, refresh the Obsidian vault scoreboard at
`<workspace>/obsidian/log.md` per the **Maintenance Contract** in that file:
recompute papers/backtests/verdict counts from the live ledger and
`inbox/processed.txt`, rewrite the Results table from the latest ledger rows,
prepend a dated Cycle Log bullet, and bump "Last updated". Never fabricate a
count and never delete cycle history.

## Honest limits

- Backtests are not evidence a strategy works live. Costs are 5 bps per side
  by default; illiquidity, slippage, and regime change are not modeled.
- Robustness here means "parameters 10% perturbed still clear OOS Sharpe".
  It does not mean statistical significance.
- A WIN is a license to continue exploring, not a buying signal.
- The leak check proves position independence from future bars mechanically;
  the mechanism gate and both code-review passes guard the parts that cannot
  be proven mechanically.