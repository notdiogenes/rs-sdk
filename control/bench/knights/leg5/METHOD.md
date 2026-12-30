# Reproducing the fifth Knights experiment

Use the repository root with the [packed local district](../METHOD.md), Bun 1.3.14 and Python 3.12. For an offline check of the published scores, decisions, and samples run the following. [Verifier](report.py) · [Simulator replays](analysis.ts)

```sh
bench=control/bench/knights
b=$bench/leg5
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$b/report.py"
bun "$b/analysis.ts" "$b/results" --verify
```

To retrain and benchmark, use a fresh output directory. The final command replaces the tracked receipts. For only the native comparison, copy [history.json](results/history.json) to `$work/final.json` and run the benchmark command. Replaying the published seeds can give different client timings. Reserve unused [cases](benchmark.py) before a new comparison.

```sh
work=$(mktemp -d)
bun "$b/train.ts" "$work"
bun "$b/analysis.ts" "$work"
python3 "$b/benchmark.py" "$work"
python3 "$b/report.py" "$work"
```


## Training

The [trainer](train.ts) starts from [the fourth policy](../leg4/results/interface.json) and adds 96 zero weights. Each action family can score the last eight orders by frequency of each command family and frequency of visible food and coin increases and decreases. Each count is divided by four. These are summaries of observations and issued commands, including requests that may fail. They do not identify which request caused a delayed change. [History](history.ts) · [Actor](../leg2/actor.ts) · [Native client](../play.ts)

The [simulator](../leg2/fast.ts) adds high-health open-bank starts at 85–99 HP with zero to three sharks and varying coin balances. Two of eight scenarios per generation use those starts. Inventory and bank visibility each vary by zero to three extra ticks. Nominal horizons span 5,500–11,500 ticks, with a 60% chance of cutting off between 15% and 100% of that budget. Of 288 scheduled training scenarios, 181 ended early. The policy cannot see the cutoff. [Schedule](results/analysis.json.gz)

Each of 36 generations ranks 32 independent-policy candidates on the same eight scenarios and retains six. Mutations initially affect only history. After four generations, they can also change pending-inventory, pending-interface and action-family coefficients including duration. Six finalists face 48 separate scenarios. The inherited online update counter stays fixed. [Policy search](train.ts) · [Saved leaders](results/leaders.json.gz)

Selection uses 35% of new gross GP plus 65% of ending bank GP less starting loot, minus 390 GP per food unit, 50,000 per death and 20 GP per tick beyond 120 in each gap between new highs in held plus banked coins. The last gap counts through the budget. A food unit is a consumed shark or 20 HP lost from starting health. Values scale to 9,000 ticks. The inherited practice score in the trace has no effect on selection. No order, path, withdrawal amount or HP threshold earns direct credit. The script participates only in evaluation. [Objective](train.ts) · [Progress counter](history.ts) · [Benchmark](benchmark.py)

## What a decision comparison measures

The [training timeline](results/timeline.json) includes the parent, leaders every three generations and the winner. Each faces the same 2,200-tick high-health bank start and a 7,200-tick market start. The trainer saves the first ten decisions at the open bank, total switches, and first six changed decisions. [Trace generator](train.ts)

The [audit](../leg3/audit.ts) hides one group of observations at a time, holding prior state, menu, weights and random draws fixed. Only the actual decision reaches the world. A switch identifies a local influence on the choice. It cannot explain intent. For the latest policy the [orders](results/orders.json.gz) append the history vector and the history-hidden choice to the [previous schema](../leg4/METHOD.md). Compare these requests with [server effects](results/balances.json.gz) before attributing a quantity to the policy.

The [visit test](visit.ts) reconstructs the previous [bank failure](../leg4/results/visit.json) at tick 3,785 with eight preceding orders. It holds position and HP fixed, assumes no stun, reconstructs available quantities with the [bank menu](../leg3/explain.ts), and applies transfers immediately with fixed visibility delays. Each of four delays uses 128 matched random streams. Success requires issuing close within 128 orders with more GP banked and fewer sharks in stock. It does not require returning to a Knight. The [longer simulator test](analysis.ts) uses 48 other seeds per start type and 5,000–12,000 tick budgets. Both tests include the winner with its history removed for the whole rollout. They never select weights. [Replay results](results/analysis.json.gz)

## Referee

Each [case](benchmark.py) uses an isolated local world, unchanged controller or frozen policy, 99 HP, zero coins and 1,000 banked sharks. The action budgets total 20,000 ticks per entry before settlement. No artificial latency is applied. [Referee](../referee.py) · [World](../world.py)

Gross counts held plus banked GP. Adjusted GP/h deducts 390 GP per consumed shark and per 20 missing HP at settlement, using the [issue's food valuation](https://github.com/notdiogenes/rs-sdk/issues/225). The report divides pooled totals by elapsed ticks including settlement and scales to 9,000 ticks. It also records balances at the common budget cutoff and rates without the health adjustment. [Calculations](report.py)

A [full return](../leg2/report.py) requires a new bank high, net shark withdrawal in that visit and subsequent earnings outside the bank. For this experiment a run passes endurance if it records a full return, no deaths and no gap of 600 ticks or more between new total GP highs through the common cutoff, including the beginning and end. This four-minute threshold is a reporting choice. It is separate from the 120-tick training allowance. The [verifier](report.py) checks seed disjointness, model hashes, frozen counters, action totals, ledger balances and scores.
