# Quant Research Loop

Turn quantitative-finance papers into backtested strategies, and log honest
verdicts. This is a full loop with a hard gate: a strategy only becomes
recommendable when it survives out-of-sample and parameter-perturbation checks.

## When to use

Trigger on: researching quantitative trading papers (SSRN, arXiv preprints,
blog posts with a reproducible rule), "paper to strategy", "turn this paper
into a backtest", "find strategies from papers", or any request name-dropping
a trading rule (TSI, RSI mean reversion, dual momentum, cross-sectional
momentum, Bollinger reversion, intraday-bar-strength reversal).

Do NOT use for general coding, portfolio construction questions, or financial
advice.

## Loop stages

Run these stages in order. Keep a `ledger.md` in the workspace root that
appends one line per tested strategy; always include the verdict and reason.

### 1. Discover

- arXiv: query the API for recent titles, e.g.
  `https://export.arxiv.org/api/query?search_query=all:%22trading%20strategy%22&start=0&max_results=20`.
- SSRN: fetch the search or abstract pages; if the site blocks scraping, fall
  back to a web search for the paper title/id and read the abstract from a
  summary page.
- Keep a `inbox.md` of candidate paper ids so re-runs don't reprocess the same
  paper.

### 2. Triage

For each paper decide, from the abstract alone:

1. Is there a **complete, unambiguous trading rule** (entry, exit, holding
   period)? Vague "momentum" or "low volatility" mentions usually are not.
2. Does it trade **price series** (daily OHLC or monthly closes)? Verdict
   rules, sectors, and sentiment signals usually require more than prices.
3. Can the cash-flows be modeled with the archetypes below?

If yes, extract the rule parameters. If the paper is vague about exact
thresholds, state your chosen defaults explicitly in the backtest params and
count that as a caveat in the ledger row.

Before authoring any spec, read the community sanity file at
`<workspace>/obsidian/AlgoTrading Community Rules.md` (if present) and obey
its bans. Ban any **low-alpha** strategy — it must have an economic mechanism
(mean reversion of a stationary spread, momentum persistence, risk-premium
harvest, cross-asset mispricing) AND survive without lookback archaeology
(grid-searching indicator windows). Blocked indicator plays include MA
crossovers (golden/death cross), RSI divergence and plain RSI
overbought/oversold, MACD/stochastic/%R/CCI crosses, band-touch reversion,
SAR/SuperTrend, standalone candlestick patterns, and naive N-day breakouts.
The engine refuses blocklisted archetypes; do not re-label a banned indicator
to route around the ban. For bot-walled sources like Reddit, use the
`agent-browser` (Camoufox) skill; if its app is unreachable, fall back to
websearch on `site:`-indexed content and record the provenance.

### 3. Author the spec

Pick the closest archetype from `quant_strategies`. Write the params you will
test. For the OOS split date, use the paper's stated sample end minus ~one
quarter, or the last 3-5 years of data if the paper does not state a window.

Prefer one strategy per archetype + params combination, quoted as a single
backtest run.

### 4. Backtest

Call `quant_backtest` with:

- `archetype` and `symbol` (single-asset) or `symbols` (2+ for momentum).
- `params` overriding the defaults only where the paper or your reading says
  so.
- `oos` set to the out-of-sample split date.
- `bench` set to the same instrument, so drawdown is judged relative to
  buy-and-hold.

The tool returns full-period, in-sample, and out-of-sample metrics, a
benchmark comparison, a parameter-robustness fraction, and a verdict.

### 5. Judge

The `quant_backtest` verdict encodes these rules:

- **WIN** — OOS Sharpe >= 0.5 AND OOS CAGR > 0 AND robustness >= 50% AND
  strategy MaxDD shallower than the benchmark.
- **PROMISING** — OOS Sharpe >= 0.3 and drawdown at least as good as the
  benchmark (or no benchmark).
- **LOSE** — everything else.
- **NO_DATA** — no OOS window or an empty OOS sample.

Do not relabel a LOSE. Do not cherry-pick parameters after seeing the OOS
result; adjust the base params only if the paper itself gives different
values.

### 6. Log

Append to `ledger.md`:

```
| paper | source | url | archetype | symbol(s) | params | oos_sharpe | oos_cagr | oos_maxdd | bench_maxdd | robust | verdict | caveats |
```

Keep the caveats column honest: e.g. "paper does not state thresholds, used
defaults", "single asset, 25 years", "survivorship possible".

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