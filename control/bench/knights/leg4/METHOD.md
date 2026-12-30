# Reproducing the fourth Knights experiment

Use the repository root with the [packed local district](../METHOD.md), Bun 1.3.14 and Python 3.12. For an offline check of the published scores, decisions, and samples run the following. [Verifier](report.py) · [Simulator replays](analysis.ts)

```sh
bench=control/bench/knights
b=$bench/leg4
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$b/report.py"
bun "$b/analysis.ts" "$b/results" --verify
```

To retrain and benchmark, use a fresh output directory. The final command replaces the tracked receipts. For only the native comparison, copy [interface.json](results/interface.json) to `$work/final.json` and run the benchmark command. Replaying the published seeds can give different client timings. Reserve unused [cases](benchmark.py) before a new comparison.

```sh
work=$(mktemp -d)
bun "$b/train.ts" "$work"
bun "$b/analysis.ts" "$work"
python3 "$b/benchmark.py" "$work"
python3 "$b/report.py" "$work"
bun "$b/diagnose.ts"
```

## What changed

One policy continues from the [previous pending-inventory checkpoint](../leg3/results/pending.json). It keeps the same orders, duration choices and inventory tracking. Four new observations count outstanding bank-open and bank-close commands and measure the oldest age of each divided by eight. A matching observed state clears that group. Unconfirmed commands expire after eight ticks. These are local estimates. They do not restrict the available orders. The actor adds four weights for each of eight action families, for 428 coefficients overall. [Tracker](interface.ts) · [Actor](../leg2/actor.ts) · [Controller](../play.ts)

The [simulator](../leg2/fast.ts) delays interface observations and inventory snapshots separately, drawing zero to three extra ticks per change and preserving order within each stream. When the observed and actual interface disagree, the simulator ignores the incompatible command. Simplified interaction, pathing, wandering and timing limit transfer to the game. The native Referee uses normal game timing throughout. [Native runner](benchmark.py)

## Training and selection

[Policy search](train.ts) evaluates 36 candidates per generation on eight shared scenarios and retains six parents. The first four generations vary the new weights. The next 32 can also change inventory weights and a randomly sampled action family's coefficients, including duration. The six finalists are ranked over 48 separate episodes. The 36 × 8 training schedule contains 288 distinct starts with nominal horizons of 4,000–9,600 ticks. A separate draw gives a 60% chance of stopping between 15% and 100% of that horizon. The schedule realized 171 early stops, with actual budgets from 700 through 9,552. The actor does not observe time remaining. [Schedules and samples](results/analysis.json.gz)

The selection value per 9,000 budget ticks uses 35% of new gross coins plus 65% of ending bank GP above starting cash, minus 390 GP per food unit and 50,000 per death. Training units count sharks consumed plus HP lost from starting health divided by 20. No action, route, transfer quantity or timing earns a direct bonus. The legacy simulator's separate score field in practice traces has no role in selection. This is local evolutionary policy search. The inherited online update counter stays fixed. [Trainer](train.ts) · [Prior simulator objective](../leg2/fast.ts)

The [native report](report.py) uses the [#225 sensitivity convention](https://github.com/notdiogenes/rs-sdk/issues/225) of 390 GP per shark plus 390 GP per 20 missing HP at settlement. This is an assumed food valuation. Net rates deduct that cost once from gross GP and use actual elapsed ticks including settlement. There is no additional bank weight or death penalty in reported net GP/h. The report includes unadjusted rates, a consumed-only variant, and balances at equal world-tick cutoffs. One full cycle requires a new bank high, a net shark withdrawal during that same visit and more GP earned after leaving. [Cycle definition](../leg2/report.py) · [Rate calculations](../referee.py)

## Decision evidence

The [timeline](results/timeline.json) records the inherited checkpoint, generation leaders every three rounds and the selected winner. For each, the trainer runs a fixed 6,400-tick practice episode, recording the first bank sequence and examples of orders changed by the interface signal. [Checkpoint weights](results/leaders.json.gz) and the [replay tool](analysis.ts) allow offline reproduction. The development seed is separate from selection and evaluation.

The [audit](../leg3/audit.ts) samples alternatives with identical previous state, options and action noise. One hides inventory requests and another hides interface requests. Only the real choice advances the original policy and gets sent. A switch identifies sensitivity to one group at that decision. It does not identify intent or establish the cause of a whole run. [Native orders](results/orders.json.gz) use the [prior schema](../leg3/METHOD.md) plus a pair of fields for the fourth policy, the interface vector and the order with it hidden. The vector contains counts for open and close followed by the two oldest ages divided by eight. An order can fail. Check server effects separately in the [balance ledger](results/balances.json.gz).

The [supplemental simulation](analysis.ts) runs 48 different seeds per model at each interface lag cap of zero, three and six extra ticks. Inventory lag stays randomized up to three ticks. The hidden policy uses the winner's weights with the new interface inputs removed. A stale transfer here means an attempted deposit or withdrawal while a close is unconfirmed. The native report separately counts a transfer immediately following a close order. Samples and training schedules are stored in [analysis.json.gz](results/analysis.json.gz).
