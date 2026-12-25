# Doric’s Quest saw all three diagnostic outcomes

24 December 2026 · [Tested revision](https://github.com/notdiogenes/rs-sdk/commit/82ebedab346441bdd95e4b87fc3049a5becbe50b) · [Sanitized results](doric-verdicts.json) · [Decision table](../../../../docs/agents/lockstep.md#read-the-result)

**All three retained mining replays completed and reloaded.** Together they showed delivery and a retry. The original set also showed a first-pass run and multiple consecutive misses. The new bench reported both gaps and exited 0. [Replay](doric-verdicts.json#L24-L58)

| Local check | Result | Evidence |
| --- | --- | --- |
| Mining baseline 101 | PASS | [I02 delivery and reload](doric-verdicts.json#L12-L23) |
| Original cases 101, 15472 and 16065 | COVERAGE GAP | [The latter two each lost one behavior](doric-verdicts.json#L24-L58) |
| Disconnect scheduled at tick offset 10,000 | COVERAGE GAP | [The quest finished before the disconnect](doric-verdicts.json#L59-L76) |
| Retry, sapphire and competition probes | PASS | [Repeated misses, a saved sapphire, and both rock recovery paths](doric-verdicts.json#L77-L177) |
| Seed 102 with competition, then a separate replay | FAIL twice | [Both commands retained the failed case and exited 1](doric-verdicts.json#L216-L280) |

The two-run search stopped before screening because its second calibration failed. Reprocessing the [archived discovery set](doric-seeds.json#L557-L576) offline preserved its selected pair and three original gaps. The [historical regression](../test_seed_coverage.py) also checks the five earlier replays. Three seeds changed behavior, but only repeated misses disappeared from the combined results.

## Iron loss exposed a clock difference

In both competition failures the engine depleted the selected iron rock at tick 262. The bot had six clay, four copper and zero iron. Its [8.5-second observation](../../../../sdk/actions.ts#L4486-L4490) spanned 219 and 201 ticks. The [quest stops after 150 ticks without ore](../../../tasks/quests/dorics-quest.ts#L55-L70) and made no second iron attempt. [Both failure traces](doric-verdicts.json#L281-L376)

To isolate the interruption, I used the [local engine preload](doric-iron-loss.ts) on byte-identical starting saves with campaign seed 102. It depleted the first targeted iron rock at a world tick boundary. The [ordinary competition probe](../../../../server/engine/tools/lockstep/mining.ts#L13-L37) instead intervenes inside the first swing. These are different timings. The real-time engine used its normal randomness. [Controlled comparison](doric-verdicts.json#L377-L500)

| Controlled case | Client ticks during the wait | Result |
| --- | ---: | --- |
| [Lockstep](doric-verdicts.json#L380-L426) | 281 | Stopped before retry or reload |
| [400 ms](doric-verdicts.json#L427-L500) | 21 | Retried at tick 279, collected both iron by tick 292, delivered and reloaded |

Keep the lockstep failure open. A follow-up should recheck the target and inventory after an interrupted swing and verify recovery under both clocks. This change leaves the quest and SDK unchanged. The real-time result is one local diagnostic and earns no release credit. [Recovery guidance](../../../../docs/agents/lockstep.md#read-the-result)

## Reproduction and validation

Use a [prepared local engine](../../../../docs/agents/lockstep.md#run-one-case) and a separate output directory for every command. The final command uses random competition. Check for actual target loss before comparing it with the failure above.

```sh
out=$(mktemp -d)
bench=control/bench/script-project
python3 "$bench/doric_seeds.py" "$out/replay" --engine . --replay "$bench/reports/doric-seeds.json"
python3 "$bench/doric_seeds.py" "$out/retry" --engine . --probe retry
python3 "$bench/doric_seeds.py" "$out/sapphire" --engine . --probe sapphire
python3 "$bench/doric_seeds.py" "$out/competition" --engine . --probe competition
python3 "$bench/doric_seeds.py" "$out/search" --engine . --screen 1024 --budget 2
```

The controlled comparison used [run_fixture](../main.py#L66-L140) directly for the same planned `mine-440` variant on each clock. I copied the preload into the disposable project, declared it in `adapterFiles`, returned its path and `RS_BENCH_ACTOR=game.account` from the adapter’s preparation hook, disabled other disturbances and checked the `IRON_LOSS` engine event. I corrected two rejected preload paths before gameplay. Those setup attempts are excluded. [Runner checks](../local_game.py#L118-L128) · [Recorded fixture and preload hash](doric-verdicts.json#L377-L398)

[128 automated checks passed](doric-verdicts.json#L1-L11), including four opt-in checks run separately. The diagnostics above include three failed mining attempts. All [eleven completed mining runs](doric-verdicts.json#L501-L693) passed the three resolver checks and the saved inventory and reload checks. The [stocked Doric and Tutorial Island smoke tests](doric-verdicts.json#L178-L215) are separate from those mining counts.
