# Causal dip ladder

[![make.fun](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/EKXr/btc-race-24h-1201/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/EKXr/btc-race-24h-1201/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)

[Bounty page](https://make.fun/bounty/btc-race-24h-20261201-1800).

Anchor: `makefun anchor 228da9f8c29300585e5cb7868006a1f6082e8801 round 34450124`.

Uses only bars and confirmed fills received over the replay protocol. No external data,
clock, environment, randomness, trend layer, or time-specific trading schedule.
All money, price comparisons, and quantities use integer BigInt arithmetic.

## Rules

Rolling maximum of the most recent 60 bar highs, including the current completed bar.
Five levels: close drawdowns of 50, 75, 100, 125, 150 bps; each holds at most
one $200 tranche (200,000,000 micro-USDC). Buys require sufficient cash and start
at zero-based scored batch 90. Multiple eligible empty levels may buy together.
Confirmed fills reserve levels; rejected orders never create phantom positions.
A lot takes profit at its own actual fill price +100 bps; take profit is
judged lot by lot against each lot's own fill price, but only the oldest held
lot may sell, one lot per reply. A take-profit reply may also carry ladder
buys: the sold level stays occupied until its fill confirms, so it cannot be
re-bought in the same reply, while other empty levels may buy on the same bar.
Liquidation replies never also buy.

Liquidate all if remaining lots' value falls 200 bps below their total cash cost
(fees included), or the oldest remaining lot reaches 360 bars. From scored batch
1380 onward liquidate and never buy again. Rejects leave lots intact for retries.
All orders use max_slippage_bps=500. Missing bars produce an empty reply; the SDK
handles sequence echo and one reply per batch. No forecast of the next open.

## Local research and validation

The separate work directory contains independently written `sim.py`, `search.json`
and `sensitivity.json`. The simulator uses next-bar opens, integer fees (4 bps),
slippage (2 bps), exact rational constant-product pool updates across same-open
orders, per-fill truncation, cash bounds, slippage rejection and final flattening.
Seeded neighborhood search tested 2401 parameter vectors across all three datasets;
parameters vary tranche, ladder base/spacing, take profit, stop, entry and closure.
No dynamic programming or future-bar input is used by the trading rule.

Selected simulation results (USDC; drawdown as fraction of running equity peak):

| Kit dev | Net PnL | Max drawdown | Filled orders |
| --- | ---: | ---: | ---: |
| 20261201-1800 | 20.422343 | 0.988994% | 24 |
| 20261130-0200 | 20.131481 | 1.023268% | 19 |
| 4h-20261201-1000 | 12.056250 | 2.491596% | 22 |

The 4h-named kit contains 1440 dev bars, used in full. Baseline parameters produced
15.542674 / 21.410289 / 7.955549. The choice improves the weakest window, retains
the original stop and closure, and avoids the higher-ranked 1410 closure candidate.
One-factor checks of tranche, ladder spacing/base, take profit, entry and closure
remain profitable; tightening the stop to 160 bps loses on the third window.
With fees doubled, selected simulated PnLs are 18.165773 / 18.318097 / 9.967445.

Revision (amended into the strategy commit): the four structural candidates
were tested in the offline simulator on all three windows — take profit +80 bps
(11.033 / 18.508 / 8.437, rejected), selling the most profitable lot at target
(20.073 / 17.279 / 13.635, rejected: second window worse), stop −250 bps
(identical to −200 bps on all windows: the stop never binds), closure at
seq 1320 (20.751 / 21.212 / 11.062, rejected: third window worse). The adopted
revision is structural, not a parameter change: a take-profit reply may also
carry ladder buys (same-bar rebuy). The simulator predicted exactly
20.422343 / 20.131481 / 12.056250, and grade-local confirmed it to the micro-unit
on all three windows, so the revision improves the second window by +0.198501
with no window worse and no change in trades, win rate, or drawdown.

All three datasets informed selection; the older kits are cross-window checks,
not untouched statistical holdouts. This small, partly overlapping collection
cannot prove profitability in an unseen live market or a sustained downtrend.

Official local grades must read this repository's committed HEAD (default), never
`--worktree`. Docker is unavailable here; use the CLI's `--driver process`.
The grader itself executes each dataset twice and checks action-log equality.
Research scores above are simulator outputs; the separate work directory holds
full official grade JSON, commit checks, and the repeated-grade comparison.

## Reproduce

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot <entry> --driver process --json
```

`vendor/makefun-bars.ts` is byte-identical to the current kit SDK. MIT license.
