# Reproducing the sixth Knights experiment

Use the repository root with the [packed local district](../METHOD.md), Bun 1.3.14 and Python 3.12. These offline checks recompute the native scores, decision traces, finalist values and long simulations. [Verifier](report.py) · [Replay](analysis.ts)

```sh
bench=control/bench/knights
b=$bench/leg6
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$b/report.py"
bun "$b/analysis.ts" "$b/results" --verify
bun "$b/stalls.ts" "$b/results" --verify
```

Use a fresh output directory for retraining. The last command replaces the tracked results. To rerun just the native comparison, copy [spatial.json](results/spatial.json) to `$work/final.json` before running the benchmark command. Client timings can vary. Choose unused [cases](benchmark.py) before another qualification.

```sh
work=$(mktemp -d)
bun "$b/train.ts" "$work"
bun "$b/analysis.ts" "$work"
bun "$b/stalls.ts" "$work"
python3 "$b/benchmark.py" "$work"
python3 "$b/report.py" "$work"
```

## What changed

The [independent policy](../leg2/actor.ts) inherits the [previous weights](../leg5/results/history.json). It adds ten movement coefficients and 80 withdrawal coefficients, all initially zero. The 614 weights control the full routine. The script is a comparison entry only. [New features](features.ts) · [Tests](features.test.ts)

For a candidate walk, the model scores visits to the current or candidate position, previously requested destinations, prior positions near the destination, repeats, displacement and alignment between the proposed direction and recent movement. The buffer holds positions at the last eight decisions and submitted targets, even when a command fails. A request to revisit a tile can receive either a positive or negative score. [Actor](../leg2/actor.ts) · [Feature definitions](features.ts)

There are four withdrawal choices per item when stock allows them. Each gets its own weights for an intercept, health, food and coin readings, pending withdrawals of food and deposits of coins, recent withdrawals and observed food increases. The [existing menu](../policy.ts) is unchanged. Several requests may precede the next visible update. [Quantity calculation](features.ts) · [Inventory observations](../leg3/pending.ts)

## Training and selection

[Local evolutionary search](train.ts) runs 36 generations, 30 candidates each, eight shared scenarios per generation. Three local workers evaluate candidates. They exchange no actions or trajectories. Six parents survive each generation. Mutations vary only the new inputs for six generations. Later mutations can also change the existing order-history, inventory and interface weights, plus one randomly chosen command family's coefficients and duration. The inherited online update counter stays fixed. [Checkpoint weights](results/leaders.json.gz)

Starts vary from zero to 12 sharks. The [simulator](../leg2/fast.ts) retains the market, bank and varied-health starts and separately randomizes inventory and bank visibility by zero to three extra ticks. Training budgets span 12,000–22,000 ticks before a 25% chance of truncation. Of 288 scenarios, 58 ended early. Realized budgets ranged from 5,512 to 21,918. The six finalists each face the same 48 new 18,000–28,000 tick scenarios, totaling 1,102,706 budget ticks per finalist. The model cannot see remaining time. [Schedules](results/analysis.json.gz) · [Finalists](results/finalists.json.gz)

I changed the [previous 35/65 weighting](../leg5/train.ts) to 85% of new gross GP and 15% of ending bank GP above starting loot, giving earnings more weight over long trips. Selection deducts 390 GP per consumed shark or 20 HP lost, 50,000 per death and 20 per tick beyond 120 in each gap between new total coin highs. Rates use 9,000 budget ticks. No route, quantity, banking interval or action receives a direct reward. The older score field in practice traces does not affect ranking. [Selection code](train.ts) · [Progress counter](../leg5/history.ts)

## Decision evidence

The [timeline](results/timeline.json) covers the parent, leaders every three generations and the selected model. Two practice episodes track the [previous walking failure](../leg5/README.md) and a separate market start. Their actions never enter the selection value. The trainer saves the first ten open-bank orders, the first twelve withdrawal orders, longest walk sequence and paired decision changes. The [replay](analysis.ts) verifies identical earnings and walk lengths with logging and reconstructs food and bank balances at actual simulated exits. [Exit data](results/analysis.json.gz)

The [audit](../leg3/audit.ts) reuses the actual order's random draws, menu, prior observation and prior commands while hiding one input group per comparison. Only the original action is sent. For the new policy, the [client](../play.ts) appends the movement-hidden and quantity-hidden actions to the [existing order schema](../leg5/METHOD.md), using null for comparisons outside their context. A change indicates sensitivity in that state. It does not establish intent. [Native orders](results/orders.json.gz)

A separate [stress test](analysis.ts) compares the previous model, winner, and three variants with either or both new coefficient sets disabled throughout. All five face the same 64 seeds, 32 per start type, with variable food and 18,000–28,000 ticks. Commands can change subsequent trajectories and random draws. These are approximate simulations, separate from selection and the native Referee. [Samples](results/analysis.json.gz)

## Native Referee

Three [fresh shared seeds](benchmark.py) give 24,000 action ticks per entry. The [world](../world.py) checks login levels, starting position and inventory. The script and four frozen policies run in separate local worlds with normal inventory timing. [Referee](../referee.py)

The [report](report.py) reuses the [prior scoring rules](../leg5/METHOD.md). Gross GP includes banked and held coins. Adjusted GP/h deducts 390 GP for each shark consumed and each 20 HP missing at settlement. Rates use pooled elapsed ticks including settlement. A full return requires a new bank high and a net food withdrawal on the same visit, then subsequent earnings outside the bank. Endurance requires at least one full return, no deaths and no gap of 600 ticks or more without a new total coin high through the common cutoff. [Ledger](results/balances.json.gz) · [Scores](results/scores.json)
