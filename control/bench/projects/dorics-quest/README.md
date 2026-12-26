# Doric’s Quest

[Tracking issue](https://github.com/notdiogenes/rs-sdk/issues/224) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/525b8f4d988c93e3545acd417d3041e70f97d098) · [Controller](../../../tasks/quests/dorics-quest.ts) · [Game script](../../../../server/content/scripts/quests/quest_doric/scripts/quest_doric.rs2)

**25 December 2026 · Local qualification complete.** All 28 outcomes matched on both clocks. The fresh 400 ms runs earned 27 passes. The unreachable start stopped as expected. [Both hosted runs](development.md#hosted-outcomes) completed on an earlier revision. Fleet Desk shows **Lockstep Verified**. The owner will promote it to **Verified** after confirming a clean VPS run from an untouched journal.

## Starting at Mining 1

| Case | Lockstep | Real time | Saved result |
| --- | ---: | ---: | --- |
| [One iron supplied](stage-reports/gather.md#train-iron) | 44.989 s | 417.796 s | Kit ready, five copper banked |
| [Resume at Falador East Bank](stage-reports/gather--deliver.md#resume-level-one) | 40.401 s | 497.709 s | Complete, one point, 180 coins |
| [Fresh quest](stage-reports/end-to-end.md#level-one) | 50.194 s | 532.011 s | Complete, one point, 180 coins |

[Stocked control](stage-reports/gather--deliver.md#short-one) started with one iron ore in the bag and one in the bank. The character completed the quest without mining.

## Observed results

| Cohort | Successful cases | Expected blocks | Verified outcomes | Lockstep | Real time |
| --- | ---: | ---: | ---: | ---: | ---: |
| [accept](stage-reports/accept.md) | 4 | 1 | 5 / 5 | 100.472 s | 352.041 s |
| [gather](stage-reports/gather.md) | 10 | 0 | 10 / 10 | 203.686 s | 1113.802 s |
| [deliver](stage-reports/deliver.md) | 5 | 0 | 5 / 5 | 99.703 s | 270.255 s |
| [accept--gather](stage-reports/accept--gather.md) | 2 | 0 | 2 / 2 | 37.720 s | 93.742 s |
| [gather--deliver](stage-reports/gather--deliver.md) | 3 | 0 | 3 / 3 | 77.819 s | 614.037 s |
| [end-to-end](stage-reports/end-to-end.md) | 3 | 0 | 3 / 3 | 95.973 s | 770.796 s |

Times sum the individual fixture durations, including setup and reload. Fixtures can overlap. The campaigns use fresh seeds and may exercise different rolls. Only complete real-time campaigns count. Expected blocks verify safe stops and earn no passing credit.

[Results](evidence/mining/results.json) · [Controller and helper hashes](evidence/mining/inputs.json) · [Verified scopes](evidence/mining/scope.json) · [Scenario reports](test-reports/README.md) · [Development failures and fixes](development.md)

## Other checks

[Local results](evidence/mining/results.json) include 316 focused tests, 50 progression tests and 74 offline bench passes with seven opt-in skips. TypeScript passed. See the [development record](development.md) for the wider check, the interrupted campaign and the [earlier qualification](https://github.com/notdiogenes/rs-sdk/blob/525b8f4d988c93e3545acd417d3041e70f97d098/control/bench/projects/dorics-quest/README.md).

## Reproduce a case

Use the [local bench setup](../../../../docs/agents/quest-development.md#prepare-the-shared-bench) with a packed engine. Finish type checks before launching the worlds. Run from the repository root.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/dorics-quest/suite.json
out=$(mktemp -d)
python3 "$bench" run "$suite" gather--deliver "$out/recovery" --engine . --case resume-level-one
python3 "$bench" run "$suite" end-to-end "$out/fresh" --engine . --case level-one
```

Use the entire cohort with `--realtime` for final qualification. Each pair requires `--qualified` followed by its left and right parent summaries. For a diagnostic replay, match the receipt’s clock, campaign seed, case selection and optional fixture seed. The [manifest](suite.json) records starting conditions and applicability. The [adapter](adapter.py) asserts the actual effects and saved inventory. The [engine fixture](faults.ts) runs on disposable local profiles only.

## Material and recovery routes

Use carried items first. Check the bank for deficits, deposit removable clutter and withdraw up to the required count. Mine the remainder at the surface mine. If iron is short and base Mining is below 15, the [shared resolver](../../../tasks/resolve-activity.ts) trains on copper. Reopen the bank, reuse that copper, and gather the remaining deficit. With no usable pickaxe, check for a banked tool and then use the shared [replacement provider](../../../tasks/supply-requirements.ts#L488-L516). The upper-floor pickup is the qualified empty-bank source. The shop and dwarf routes are shared alternatives with no independent Doric qualification here.

| Requirement | Source | Forced condition | Evidence |
| --- | --- | --- | --- |
| 6 × Clay (434) | bank | Start with a full backpack including logs and 17 coins. Bank the exact surplus and withdraw two clay and the other missing materials. | [partial-bank](stage-reports/gather.md#partial-bank) |
| 6 × Clay (434) | doric-mine | Carry five clay and the remaining materials. Inspect an empty bank, then obtain one clay through the mining provider. | [mine-clay](stage-reports/gather.md#mine-clay) |
| 4 × Copper ore (436) | bank | Free three slots for a four-item deficit. Verify the bank supplies copper and the rest of the missing kit. | [bank-copper](stage-reports/gather.md#bank-copper) |
| 4 × Copper ore (436) | doric-mine | Carry three copper ores and the other materials. Inspect an empty bank and mine one copper ore. | [mine-copper](stage-reports/gather.md#mine-copper) |
| 2 × Iron ore (440) | bank | Start with exactly four free slots and four missing materials. Verify the bank supplies iron before the controller considers mining. | [bank-iron](stage-reports/gather.md#bank-iron) |
| 2 × Iron ore (440) | doric-mine | Deplete the first active iron target. Verify the rejected yield, next dispatch and final iron count. | [mine-iron](stage-reports/gather.md#mine-iron) |
| 2 × Iron ore (440) | mine-iron-bank prerequisite | Start one iron short at Mining 1 and train before the first iron attempt. | [train-iron](stage-reports/gather.md#train-iron) |
| 1 × Rune pickaxe (1275) | bank | Start with five free slots, a partial bank and a stored rune pickaxe. Withdraw the usable tool and mine the one remaining iron ore. | [bank-tool](stage-reports/gather.md#bank-tool) |
| 1 × Bronze pickaxe (1265) | pickaxe-spawn | Die with a skull while mining iron. Lose all carried materials and the worn rune pickaxe. Check the empty bank, pick up a bronze tool, descend from floor 2 and mine all twelve materials. | [replace-tool](stage-reports/gather.md#replace-tool) |

The [shared bench](../../script-project/test_doric_recovery.py) also retains the original drop and login-outage diagnostics. These replace Lite after a real disconnection while preserving the quest process. They do not establish hosted reconnection behavior.
