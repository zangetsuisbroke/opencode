---
description: Run the paper-to-strategy research loop (quant plugin)
---

Turn the following research target into a backtested strategy using the quant tools:

1. `quant_strategies` — show the archetype catalog, then map the paper's rule onto the best-fit archetype (single-asset mean reversion vs dual/multi-asset momentum).
2. `quant_data` — fetch daily history for the assets (Stooq, cached). Sanity-check coverage before backtesting.
3. `quant_backtest` — run it with an explicit `oos` split date so returns after that date are never tuned, and keep `symbol`/`symbols`/`params` grounded in the paper.
4. `quant_backtest` again with `robust_scales` if the initial verdict is WIN or PROMISING, to confirm robustness.
5. Record a `ledger.md` line with the verdict (WIN/PROMISING/LOSE/NO_DATA), params, OOS Sharpe/CAGR/MaxDD, robustness, and the exact command that reproduced it.

Loop until the verdict is stable. Defaults: 5bps/side costs, execution at next open, no look-ahead.

$ARGUMENTS