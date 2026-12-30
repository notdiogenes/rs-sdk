# Replaying the Knights pilot

Run from the repository root with Python 3.12 and Bun 1.3.14. Use the [local engine setup](../../../docs/agents/lockstep.md) and a newly packed engine. No VPS, remote account, fishing, alchemy or scripted demonstrations are involved.

```sh
bench=control/bench/knights
bun test "$bench/policy.test.ts"
python3 -m unittest discover -s "$bench"
python3 "$bench/evidence.py"
out=$(mktemp -d)
python3 "$bench/train.py" "$out/train"
python3 "$bench/referee.py" "$out/train" "$out/referee" 2
```

To replay just the frozen policies with the deterministic control, copy the three JSON files in [pilot](pilot) to `$out/train/<entry>/final.json` for the corresponding entries. Use a new Referee output directory. The optional worker count controls concurrency. Read the per-run and pooled results from `$out/referee/scores.json`. The [evidence exporter](evidence.py) takes the training and referee directories as arguments when intentionally replacing the committed pilot. Without arguments it checks the existing receipts.

## Decision boundary

One online softmax model chooses every action from the same menu. Each of eight command families has 25 learned coefficients. The input includes the last command and position, current health, inventory, visible targets, bank state, recent stun feedback and candidate parameters. Weights start at zero. A command family receives the same initial probability regardless of the number of targets. Choices within that family initially have equal probability. No scripted controller selects a tile, target, cooldown, eating threshold, quantity or banking phase for a learned run.

The [action vocabulary](policy.ts) covers idle, 16 evenly spaced district destinations and four adjacent moves, every visible Knight with Pickpocket, both visible booth options, eating a carried shark, closing an interface, and item transfers using 1, 5, 10 or all as applicable. Identical inventory items share one candidate slot. These are experiment limits. Native client routing of a click is retained. Individual NPC and scenery commands use the SDK packet dispatcher inside this local fixture to avoid automated approach selection. The [script control](../../tasks/adventure.ts) uses its normal SDK calls and banking, without optional coordination or alchemy.

On each training decision, add the log-probability gradient to the eligibility trace. Apply the reward times the trace with step size 0.012. Decay the trace by 0.9 per elapsed tick. Clip individual weights to ±2 and reward to ±10. The [objective](play.ts) gives 0.2 per fresh theft success plus 0.8 per newly observed 50 banked GP, capped at confirmed successes and prorated for partial deposits. Subtract 0.002 per tick and 10 for a life change across a decision. There is no reward for a particular action. Shark consumption is measured separately. Only weights and update count persist across blocks. The transient trace and observation history reset.

## Training exposure

| Entry | Base experience | Additional exposure |
| --- | --- | --- |
| Independent | Two 1,800-tick solo blocks | None |
| Collective | Two alternating streams A and B, two 900-tick blocks each, updating one policy in sequence | None |
| Assisted | Same base schedule as independent | One extra 900-tick simulation after each base block, starting near the bank with three sharks |


Each arm runs in its own thread with disposable local games. Accounts are isolated and re-created per block. The collective pools sequential updates across account streams. This pilot does not test simultaneous in-world cooperation. The assisted arm has 50% more decision time and different starting states. Its result cannot isolate the effect of extra simulation from the effect of the different starts. All three approaches use local lockstep, including the base experience.

## Scoring

The [Referee](referee.py) uses two 2,100-tick starts with eight sharks and one 1,300-tick start with three. Every account begins at (2654, 3300), with 1,000 cooked sharks banked, no GP, and 99 Attack, Strength, Defence, Hitpoints and Thieving. The script exits at its next checkpoint. Every entry gets 48 additional ticks for pending effects, included in rates. Only teardown may close a remaining modal after scoring. The learned policies sample from their frozen distributions. No training occurs on the evaluation seeds.

The [observer](observe.ts) reads server inventory and bank changes before each world cycle. A new deposit raises the highest observed bank balance. A completed return requires a subsequent increase in combined GP outside the bank. Multiple partial deposits before the next steal count as one return. Income uses the final balances after reload. The gross rate includes carried GP. The banked rate excludes it. Rates use pooled amounts multiplied by 9,000 ticks per hour and divided by elapsed ticks. The client success log is diagnostic. Serialized balances and reloaded XP are checked separately.


## Limits and excluded setup runs

The [world fixture](world.py) uses the packed terrain, objects and NPCs in a 3×3 region around East Ardougne plus the respawn square. It redirects the fixture's map archive read inside the disposable engine process. World population and random draws can differ from the full world. Seeds repeat starting conditions. Client timing and late dispatches can vary. These trials are local diagnostics, with one trained checkpoint per approach and three evaluation starts each. No real-time release qualification is claimed.

The full-map script smoke test (871031) and incomplete training attempts are excluded. The first attempts hit planner memory pressure, exposed only the first booth option or left effects pending after five ticks. All published training started from zero with both booth options, the district fixture and the longer drain. See [#225](https://github.com/notdiogenes/rs-sdk/issues/225) for the original baseline.
