# Doric’s Quest

[Tracking issue](https://github.com/notdiogenes/rs-sdk/issues/224) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/fc7443f654abf152605997bf855be4074141d620) · [Controller](../../../tasks/quests/dorics-quest.ts) · [Game script](../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2)

**Local qualification complete.** The owner starts the end-to-end VPS run on an eligible account with an untouched journal. Keep Fleet Desk unverified until that result is confirmed. Check the journal, reward, closed interfaces, attached client and clean exit. Record the result in the issue and [tracker](../../../../docs/agents/quest-progress.md).

## Observed results

| Cohort | Successful cases | Expected blocks | Verified outcomes | Lockstep | Real time |
| --- | ---: | ---: | ---: | ---: | ---: |
| [accept](stage-reports/accept.md) | 4 | 1 | 5 / 5 | 113.3 s | 345.4 s |
| [gather](stage-reports/gather.md) | 9 | 1 | 10 / 10 | 173.3 s | 729.4 s |
| [deliver](stage-reports/deliver.md) | 5 | 0 | 5 / 5 | 105.9 s | 275.3 s |
| [accept--gather](stage-reports/accept--gather.md) | 2 | 0 | 2 / 2 | 35.4 s | 89.4 s |
| [gather--deliver](stage-reports/gather--deliver.md) | 2 | 0 | 2 / 2 | 37.3 s | 121.8 s |
| [end-to-end](stage-reports/end-to-end.md) | 2 | 0 | 2 / 2 | 53.3 s | 232.6 s |

Times sum the individual fixture durations, including setup and reload. Fixtures can overlap. The campaigns use fresh seeds and may exercise different rolls. Only complete real-time campaigns count. Expected blocks verify safe stops and earn no passing credit.

[Results](evidence/results.json) · [Controller and helper hashes](evidence/inputs.json) · [Verified scopes](evidence/scope.json) · [Scenario reports](test-reports/README.md) · [Development failures and fixes](development.md)

## What changed

The [controller](../../../tasks/quests/dorics-quest.ts) starts from the journal and current materials. The [recovery helper](../../../tasks/quests/recover-life.ts) cancels interrupted work before waiting for a living player and advancing ticks. The local [bench](../../script-project/local_game.py) replaces Lite once for an injected disconnect. The same quest process must read the journal again. The [failure record](development.md) includes the old controller and the first unsuccessful replacement.

- [Recovery after complete loss](stage-reports/gather.md#replace-tool) took 378.31 s in real time. The character replaced the worn rune pickaxe with a bronze pickup and mined all twelve materials. Keep this case when changing banking, supply recovery or upper-floor travel.
- [Delivery](stage-reports/deliver.md) distinguishes death before payment from death after credit. The latter saved the three protected coins. A lost connection after payment preserved the entire reward. Rerunning on the completed account dispatched no actions.
- [Full quest](stage-reports/end-to-end.md) verifies quest credit, inventory, Mining XP and closed interfaces on reload. The [lockstep mining run](evidence/flight-end-to-end.json) and [real-time mining run](evidence/live-end-to-end.json) both saved one quest point, 180 coins, the rune pickaxe and 53,749 Mining XP. The real-time run took 192.993 s from setup through reload. The stocked run took 39.606 s.
- [Seed 102](evidence/iron-replay.json) forced rock 2093 to deplete on both clocks with fixture 190357881916493. Dispatches were 27 ticks apart in lockstep and 26 in real time. Durations through reload were 30.013 s and 198.406 s, a 6.61× ratio for this single pair. These diagnostic replays earned no qualification credit. [Run the regression](../../../../docs/agents/lockstep.md#doric-mining-regression)

## Other checks

The [final checks](evidence/results.json) include 302 quest tests, 50 progression checks and 22 selected Fleet Desk plan tests. TypeScript and the SDK documentation check passed. The offline bench passed 73 tests and skipped seven opt-in tests. Seed 100 reproduced both supervised interruptions with successful reloads. All 52 final campaign fixtures reported complete resource sampling.

The [broader check on the earlier controller](development.md#fleet-desk-adapter) had two failures. Both recurred in the isolated run on the final candidate. Unix socket listeners returned `EPERM` on `toolkit.sock` and `worker.sock`. The two TCP cases passed. Hosted client replacement and VPS verification remain open.

## Reproduce a case

Use the [local bench setup](../../../../docs/agents/quest-development.md#prepare-the-shared-bench) with a packed engine. Finish type checks before launching the worlds. Run from the repository root.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/dorics-quest/suite.json
out=$(mktemp -d)
python3 "$bench" run "$suite" gather "$out/recovery" --engine . --case replace-tool
```

Use the entire cohort with `--realtime` for final qualification. Each pair requires `--qualified` followed by its left and right parent summaries. For a diagnostic replay, match the receipt’s clock, campaign seed, case selection and optional fixture seed. The [manifest](suite.json) records starting conditions and applicability. The [adapter](adapter.py) asserts the actual effects and saved inventory. The [engine fixture](faults.ts) runs on disposable local profiles only.

## Material and recovery routes

Use carried items first. Check the bank for deficits, deposit removable clutter and withdraw up to the required count. Mine the remainder at the surface mine. A character below Mining 15 needs the two iron ores supplied. With no usable pickaxe, check for a banked tool and then use the shared [replacement provider](../../../tasks/supply-requirements.ts#L488-L516). The upper-floor pickup is the qualified empty-bank source. The shop and dwarf routes are shared alternatives with no independent Doric qualification here.

| Requirement | Source | Forced condition | Evidence |
| --- | --- | --- | --- |
| 6 × Clay (434) | bank | Start with a full backpack including logs and 17 coins. Bank the exact surplus and withdraw two clay and the other missing materials. | [partial-bank](stage-reports/gather.md#partial-bank) |
| 6 × Clay (434) | doric-mine | Carry five clay and the remaining materials. Inspect an empty bank, then obtain one clay through the mining provider. | [mine-clay](stage-reports/gather.md#mine-clay) |
| 4 × Copper ore (436) | bank | Free three slots for a four-item deficit. Verify the bank supplies copper and the rest of the missing kit. | [bank-copper](stage-reports/gather.md#bank-copper) |
| 4 × Copper ore (436) | doric-mine | Carry three copper ores and the other materials. Inspect an empty bank and mine one copper ore. | [mine-copper](stage-reports/gather.md#mine-copper) |
| 2 × Iron ore (440) | bank | Start with exactly four free slots and four missing materials. Verify the bank supplies iron before the controller considers mining. | [bank-iron](stage-reports/gather.md#bank-iron) |
| 2 × Iron ore (440) | doric-mine | Deplete the first active iron target. Verify the rejected yield, next dispatch and final iron count. | [mine-iron](stage-reports/gather.md#mine-iron) |
| 1 × Rune pickaxe (1275) | bank | Start with five free slots, a partial bank and a stored rune pickaxe. Withdraw the usable tool and mine the one remaining iron ore. | [bank-tool](stage-reports/gather.md#bank-tool) |
| 1 × Bronze pickaxe (1265) | pickaxe-spawn | Die with a skull while mining iron. Lose all carried materials and the worn rune pickaxe. Check the empty bank, pick up a bronze tool, descend from floor 2 and mine all twelve materials. | [replace-tool](stage-reports/gather.md#replace-tool) |

The [shared bench](../../script-project/test_doric_recovery.py) also retains the original drop and login-outage diagnostics. These replace Lite after a real disconnection while preserving the quest process. They do not establish hosted reconnection behavior.
