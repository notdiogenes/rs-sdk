# Reproducing the seventh Knights experiment

Run from the repository root with Bun 1.3.14, Python 3.12 and the [packed district](../METHOD.md). The following commands test the policy changes and verify the saved results offline. [Verifier](report.py) · [Simulator replays](analysis.ts)

```sh
bench=control/bench/knights
b=$bench/leg7
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$b/report.py"
bun "$b/analysis.ts" "$b/results" --verify
bun "$b/stalls.ts" "$b/results" --verify
bun "$b/reach.ts" "$b/results" --verify
```

Use a new directory for a local retraining run. The last command replaces the tracked results. For native benchmarking alone copy [progress.json](results/progress.json) to `$work/final.json` and run the benchmark command. Native client timings can vary. Reserve unused seeds before any new qualification. [Cases](benchmark.py)

```sh
work=$(mktemp -d)
bun "$b/train.ts" "$work"
bun "$b/analysis.ts" "$work"
bun "$b/stalls.ts" "$work"
bun "$b/reach.ts" "$work"
RS_KNIGHTS_CLOCK=snapshot python3 "$b/benchmark.py" "$work"
fixed=$(mktemp -d)
cp "$work/final.json" "$fixed/final.json"
RS_KNIGHTS_CLOCK=messages python3 "$b/benchmark.py" "$fixed" progress
python3 "$b/report.py" "$work" "$fixed"
```

## Policy changes

The [actor](../leg2/actor.ts) inherits the previous [614 weights](../leg6/results/spatial.json) and adds 44 zero-initialized weights. The existing ten walk terms are available separately for opening a bank and approaching a Knight. This covers every [action with a destination](../policy.ts). The last eight positions and requested destinations allow the model to score repeat targets, revisits, net displacement and direction. Each action family has separate weights. There are no required destinations or retry limits. [Spatial features](../leg6/features.ts) · [Tests](features.test.ts)

During training and the first native comparison the [progress clock](observations.ts) measures ticks since a new high in visible carried GP plus the most recently observed bank balance. It receives bank GP only when the bank appears open. Bank transfers can leave this estimate stale for long periods. The corrected native client uses the tick of the latest visible pickpocket success message, falling back to the start tick before the first success. This measures time since earnings even if the bank observation lags. This differs from a wealth high after losses. The Referee ledger is reserved for evaluation. Each of eight action families scores three continuous functions of elapsed time. The actor never sees the time left. The [native report](report.py) compares the estimate with ledger highs through each decision tick. [Client](../play.ts) · [Ledger](results/balances.json.gz)

The [training district](observations.ts) samples the five booth positions observed in the [prior native orders](../leg6/results/orders.json.gz). Each rollout keeps a random booth at each bank and includes each other booth with 75% probability. Additional starts cover the northern bank area and 1–20 current HP near the southern bank. The [simulator](../leg2/fast.ts) approximates movement and interactions. It does not model every obstacle or native menu visibility change. The [native harness](../world.py) verifies level 99 accounts and uses the actual local world and client.

## Search and evaluation

The [trainer](train.ts) runs 36 generations of 32 candidates on eight shared scenarios, using four local workers. It retains six parents. The first six generations mutate only the new weights. Later mutations can also change the inherited walk, quantity, recent history and pending request weights and one command family's coefficients and duration. The 288 distinct starts have zero to twelve sharks. Of these, 77 ended early, with realized budgets across training ranging from 5,166 to 21,932 ticks. Inventory and bank visibility vary independently by zero to three extra ticks. Each finalist faces 48 different episodes totaling 1,112,837 budget ticks. [Schedules](results/analysis.json.gz) · [Finalist weights and scores](results/finalists.json.gz)

The [selection objective](train.ts) retains the [previous valuation](../leg6/METHOD.md) of 85% of new gross GP and 15% of ending bank GP above starting loot. It deducts 390 GP per shark consumed or 20 HP lost, 50,000 per death and 20 GP per tick beyond 120 in each gap between new wealth highs. Values scale to 9,000 budget ticks. The final gap counts through the budget, including unused time on death. No action label, target, quantity or eating threshold receives direct credit. The older simulator score field in practice traces has no role in selection.

The [training timeline](results/timeline.json) saves leaders every three generations on three fixed practice cases. The first reproduces the [previous waiting failure](../leg6/results/stalls.json) using its original booth menu. The other two use the larger district. They do not rank candidates. The [probe](probe.ts) holds the final waiting observation's action menu, prior orders and positions constant while varying health or elapsed time. It logs each command family's best score before sampling noise. The [paired audit](../leg3/audit.ts) instead preserves the actual random draws while hiding one input group. In the new model's [native orders](results/orders.json.gz), fields after the [previous schema](../leg6/METHOD.md) are elapsed ticks, the choice with new destination scores disabled and the choice with elapsed time hidden. These comparisons show local sensitivity to the input. [Probe scores](results/probe.json)

The [stress test](analysis.ts) compares the parent, winner and three variants with the new destination terms, progress clock or both removed throughout 64 matched simulator starts. There are 16 starts each in the market, near the northern bank, at low health and at high health in the bank. Budget lengths are 18,000–28,000 ticks. Matching seeds does not fix future draws after trajectories diverge. Survival and elapsed gaps are reported separately. [Simulation data](results/analysis.json.gz)

Each [fresh Referee comparison](benchmark.py) uses 24,000 action ticks across three isolated worlds per entry. It runs an unchanged deterministic script or a frozen actor with no synthetic latency. Gross rates use held plus banked GP. Adjusted rates deduct 390 GP per shark consumed and per 20 missing HP at settlement. Rates use pooled elapsed ticks including settlement. A full return requires a new bank high, a net withdrawal of food on that visit and subsequent earnings outside the bank. Endurance requires at least one full return, no death and no gap of 600 ticks or more through the common cutoff. The known booth failure seed is a separate diagnostic, excluded from these totals. [Scoring code](report.py) · [Native results](results/scores.json)

The first pass used fresh seeds. After observing the clock discrepancy, we repeated only the new entry and its diagnostic using identical weights, seeds and budgets. This is a paired remeasurement on seen seeds. The corrected run is under `summary`, `rows` and `replay`. The initial run is under `original`, with `original-<seed>` keys in the compressed orders and balances. The client defaults to messages. For a future run on a constrained host, run the benchmark one entry at a time by appending the entry name. Six incomplete baseline attempts across five worlds timed out and were retried on their assigned seeds. Only completed, verified worlds are included. [Cases and execution](benchmark.py) · [Verification](report.py)
