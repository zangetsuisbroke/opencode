# @opencode-ai/quant

Paper-to-strategy loop for opencode. Reads an academic/trading paper's rule and runs an out-of-sample backtest with parameter robustness. Two paths share one honest ledger:

1. **Archetype fast path** — map the rule onto a built-in backtesting archetype.
2. **Custom module path** (preferred) — author a fully custom `strategy.py` per paper (only the paper's math: `PARAM_GRID` + `compute_positions(px, params) -> positions`), guarded by a mechanical look-ahead leak check and a shared runner that recomputes metrics, robustness, and the verdict with one cost model. Contract in `strategies/TEMPLATE.md`.

Both paths write rows into `ledger/ledger.csv` (WIN / PROMISING / LOSE / NO_DATA) so a session can log results and move on.

## Tools

- `quant_strategies` — list the strategy archetype catalog (id, frequency, default params, what it trades).
- `quant_data` — fetch and cache daily OHLC history from Stooq (no API key), per-symbol coverage report.
- `quant_backtest` — run a full backtest: in-sample / out-of-sample metrics, benchmark comparison, robustness sweep, verdict with a plain-text reason plus a JSON payload for greppability.

## Archetypes

| id | freq | params | notes |
| --- | --- | --- | --- |
| `tsi_mean_reversion` | 252 | `r=4`, `s=18`, `rsi_n=6`, `oversold=-3`, `overbought=3`, `rsi_window=10`, `rsi_level=0.35`, `max_hold=2`, `stop_pct=0.03` | TSI cross + RSI-dampened reversion, exits via RSI or stop |
| `rsi_mean_reversion` | daily | `rsi_window=14`, `oversold=25`, `overbought=70`, `max_hold=3` | Wilder RSI pullback entries |
| `sma_crossover` | daily | `fast=20`, `slow=60` | trend-following, long on golden cross |
| `bollinger_reversion` | daily | `window=20`, `k=2`, `max_hold=5` | band-touch reversion |
| `ibs_reversion` | daily | `window=20`, `thresh_min=-0.2`, `thresh_max=1.2`, `max_hold=3` | internal-bar-strength reversion |
| `lag1_reversal` | daily | `window=10`, `z=2`, `max_hold=3` | contrarian on 1-day move Z-score |
| `momentum_cs` | 12/yr | `lookback=12`, `hold=1`, `rebal_frac=0.2`, skips `n_months=12` | cross-sectional momentum, monthly rebalance |
| `dual_momentum` | 12/yr | `lookback=6`, `cash_lookback=4`, `top=1`, `rebal_frac=0.1`, `skips=4` | 12-1 absolute/relative momentum vs cash |

## Verdict rules

- **WIN** — OOS Sharpe ≥ 0.5, OOS CAGR > 0, robustness ≥ 0.5, MaxDD shallower than benchmark.
- **PROMISING** — OOS Sharpe ≥ 0.3 (MaxDD off-hook).
- **LOSE** — otherwise. **NO_DATA** — insufficient out-of-sample rows to judge.

`robustness` = fraction of the ±10% parameter grid (`robust_scales`, default `[0.9, 1.1]`; integer params rounded, min 1) whose OOS Sharpe clears the 0.5 bar.

## Conventions

- Costs default to 5 bps per side (`costs_bps`, round-trip assumption).
- Positions execute at the next open; signals never peek at the bar they trade.
- Out-of-sample data (dates ≥ the `oos` split) is never used for tuning.
- `fetchDaily` caches under `<worktree>/.quant/cache/<sym>.csv`.

## Usage

```json
// opencode.json — plugin binary
{
  "plugin": ["@opencode-ai/quant/plugin"]
}
```

Or drop config tools into the repo (also registers `quant_strategies`, `quant_data`, `quant_backtest`):

```
.opencode/tool/quant.ts       // re-exports the three tools
.opencode/command/quant.md    // /quant — paper-to-strategy loop
```

The bundled `quant-research` skill drives the loop end-to-end (discover → triage → plan → author module → self-review → leak check → ingest → vault).

## Autopilot (around the clock)

The fork ships a fully self-driving mode. Launch opencode normally and switch to the `quant-autopilot` agent (`.opencode/agent/quant-autopilot.md`), or drive it headlessly with `opencode run --agent quant-autopilot --auto "<message>"`. From then on it autonomously cycles skim → triage → implement → backtest → archive against D:/Git/quant_lab without further prompts, resuming persistent state across sessions.

For unattended, around-the-clock operation, `quant-daemon.ts` (repo root) spawns one `opencode run` iteration after another until the agent writes a stop marker:

```sh
bun quant-daemon.ts                # keep going until a stop marker
bun quant-daemon.ts --one-shot     # exactly one iteration
bun quant-daemon.ts --dry-run      # print the iteration prompt, run nothing
QUANT_PAUSE_MS=600000 bun quant-daemon.ts   # 10 min between iterations
```

Stop markers the agent writes into the workspace: `autopilot.done` (ledger has ≥ 20 WIN rows) or `autopilot.stale` (a full skim+repeat cycle returned only already-processed papers).

## Limits

Backtests are evidence, not proof. Cost and Execution models are deliberately simple: fixed bps per side, next-open fills, monthly rebalancing on momentum. No slippage curves, borrow, or position sizing above 100% weight. Treat verdicts as a triage threshold, then trade smaller than the backtest suggests.

## Development

```sh
bun test       # deterministic, no network (mulberry32 fixtures)
bun typecheck  # tsgo --noEmit from the package dir
```