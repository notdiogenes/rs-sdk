# Independent policy with delayed inventory observations

## Reproduce

Use the [local district setup](../METHOD.md) with a packed engine, Bun 1.3.14 and Python 3.12. Run from the repository root. To check the published receipts without starting a world, run the following commands. [Verifier](report.py)

```sh
bench=control/bench/knights
b=$bench/leg3
bun test "./$bench"
python3 -m unittest discover -s "$bench"
python3 "$b/report.py"
```

A full retrain writes temporary checkpoints and runs three competitors on each of the published seeds. To evaluate a new model on fresh seeds, change [CASES](benchmark.py) before running the comparison. Passing a directory to the last command replaces tracked receipts. Client timing may vary. [Runner](benchmark.py) · [Referee](../referee.py)

```sh
work=$(mktemp -d)
bun "$b/train.ts" "$work"
bun "$b/explain.ts" "$work"
bun "$b/replay.ts" "$work"
bun "$b/market.ts" "$work"
bun "$b/stress.ts" "$work"
python3 "$b/benchmark.py" "$work"
bun "$b/visits.ts" "$work" # post-hoc probe for this specific recorded run
python3 "$b/report.py" "$work"
```

To run just the frozen comparison, copy [pending.json](results/pending.json) to `$work/final.json` in a fresh directory and run the benchmark command. The other model comes from the [previous independent checkpoint](../leg2/results/independent.json). [Model paths](benchmark.py)

## Training

The [trainer](train.ts) starts with the previous 316 coefficients and adds 80 zero-initialized weights, ten per action family. It optimizes a single policy via evolutionary search in the [approximate simulator](../leg2/fast.ts). The first six generations mutate only the added weights. The next 30 may also change a randomly selected action family's coefficients, including duration. The simulator scores wealth, bank balance, late production, health, food use and survival. It gives no reward for specific orders. No script demonstrations or tactical overrides are used. [Policy](../leg2/actor.ts) · [Controller](../play.ts)

Each generation ranks 44 candidates on eight shared episodes and keeps seven. The final ranking uses 48 separate simulations each. Only this search changes the weights. The inherited online update count stays fixed. Native trials use frozen policies and the unchanged script with normal timing. [Search](train.ts) · [Native trials](benchmark.py)

The [feed](pending.ts) delays inventory and bank snapshots by zero to three extra ticks sampled per changed snapshot, with next-tick visibility at zero and ordered delivery. Execution still uses actual simulated holdings. The tracker estimates outstanding eats, GP deposits, food deposits, GP withdrawals and food withdrawals using submitted commands and visible deltas. Each type contributes a count and oldest age divided by eight. Unmatched requests expire after eight ticks. These estimates are not server acknowledgements. Other state, including HP, remains current. The tracker neither blocks nor retries any command. [Simulator](../leg2/fast.ts) · [Client](../play.ts)

Legacy simulation passed a mutable object as both previous and current position. The delayed path uses separate observations like the native controller. Tests isolate that movement feature and compare zero-delay snapshots with direct reads under the same position history. The legacy replay path remains available. [Tests](pending.test.ts)

## Reading the traces

[Training snapshots](results/timeline.json) contain the initial policy, the leader every three generations and the winner selected from the final seven. [Leader weights](results/leaders.json.gz) are keyed by checkpoint. The first six logged development decisions come from fixed practice seeds. The [probe](explain.ts) samples each fixed bank state 1,000 times at temperature 0.1 with matched random draws. The holding state has 5,750 GP and 99 HP. The empty-purse state has 54 HP, zero food and 32,000 GP banked. In each case the preceding command was a one-shark withdrawal. The one-older and two-pending probes hold oldest age at two ticks. These are local decision comparisons. They cannot establish intent.

[Orders](results/orders.json.gz) extend the [previous schema](../leg2/METHOD.md) on the new entry with the pending vector and the alternative order with the vector removed. The [audit](audit.ts) reuses the actual draw for each option and the same prior state. Only the actual order is sent. The [verifier](report.py) counts differences in order kind, item ID or amount. The [balances](results/balances.json.gz) determine completed transfers and returns. Rates include the 48-tick settling interval and script checkpoint overrun. A full cycle needs a new deposit, net shark withdrawal on the same visit and a later increase in total GP outside the bank. [Scoring](../leg2/report.py)

[Delay replay](replay.ts) holds the five previous second-decision states fixed after one submitted withdrawal. Every request succeeds in this probe. It counts one-shark requests through close, or stops at another command, recorded by kind, item and amount. It compares the old model, new model and new model with pending features removed. [Visit sensitivity](visits.ts) samples 1,000 actions for each HP and location with the same preceding withdrawal, a stationary player, no stun, both bank items available and all transfer sizes. This is a controlled reconstruction. The paired alternatives in the native orders use the actual options. [Market probe](market.ts) uses a fixed menu with one nearby Knight. [Stress rollouts](stress.ts) use 64 fresh simulator seeds at each lag cap. Neither simulator nor probe results enter the native scores.
