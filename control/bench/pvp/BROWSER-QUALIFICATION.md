# Browser qualification · v14 Break Contact

## Decision

**Keep Reversal in the browser.** The single frozen v14 passed two of five gates over 1,536 local fights on 384 fresh seeds. [Referee decision and hashes](browser-qualification/study.json) · [Seed audit](browser_qualifier.py)

| Gate | Verdict | Evidence |
|---|---|---|
| Safety response | Fail | The [browser policy](../../../server/webclient/src/bot/tide-candidate.ts) has no safety input. The [five scores](browser-qualification/safety.csv) measure different preferences applied to the same behavior. |
| Scenario completion | Fail | v14 timed out twice in Wilderness Escape. Its score at safety 50 was 76.56% against 33.01% for Reversal. [Scores](browser-qualification/scores.csv) |
| Equipment coverage | Pass | All eight groups had 32 starts per policy per panel, with both spellbooks represented in each. [Pair checks](browser_qualifier.py) · [Starts](browser-qualification/starts.jsonl.gz) |
| Browser execution | Pass | Four [local client tests](BROWSER-EXECUTION.md) passed, covering authorization, stopping, movement, attack and spell packets. [Test receipt](browser-qualification/study.json) |
| Deathmatch noninferiority | Fail | The [Duel Arena lower bound](browser-qualification/paired.csv) fell below the required −5 percentage points. Wilderness cleared the margin. |

The [paired analysis](browser-qualification/paired.csv) reports v14 minus Reversal and a one-sided 95% lower bound, both in percentage points. Each policy played 256 starts per panel against a Reversal initiator. [Scores](browser-qualification/scores.csv)

| Outcome | v14 | Reversal | Difference | Lower bound |
|---|---:|---:|---:|---:|
| Wilderness Escape score at safety 50 | 76.56% | 33.01% | +43.55 | +39.45 |
| Wilderness Deathmatch wins | 77 | 77 | 0.00 | −3.52 |
| Duel Arena wins | 81 | 86 | −1.95 | −5.47 |

## Escape outcomes and command checks

The [Escape ledger](browser-qualification/scores.csv) records 192 accepted logouts, eight knockout wins and 54 deaths for v14. Reversal recorded 47 accepted logouts, 75 knockout wins and 134 deaths. Neither side crossed the boundary.

Two v14 Wilderness Escape timeouts account for the difference between the 200 completed survivals and the 202 starts that did not end in death. Both affected seat 1 at level 22. On seed 3980002011 the last attack roll was tick 24, on 3980002061 it was tick 21. Both sessions recorded contact expiry. At tick 3,000 the players were at (3109, 3699) and (3107, 3690), nine tiles apart. The final 100 coordinate samples were identical within each start. Neither met the 12-tile separation requirement. The score awards zero to each. [Start ledger](browser-qualification/starts.jsonl.gz) · [Logout check](../../../server/engine/tools/lockstep/pvp.ts) · [Expiry check](../../../server/engine/tools/lockstep/duel-combat.ts)

The [Wilderness scores](browser-qualification/scores.csv) include two starts per policy per objective with no observed contact and no commands. Both arms had zero target errors, premature commands, unconfirmed attacks, blocked commands and skulls in the Wilderness.

The [Duel Arena ledger](browser-qualification/starts.jsonl.gz) passed the [opening check](browser_qualifier.py) for positions and player slots across all 256 pairs. Each side recorded two starts with contact and no commands. Both had zero premature, blocked or unconfirmed actions and zero target errors. [Scores](browser-qualification/scores.csv) · [Duel status correction and replay](BROWSER-EXECUTION.md)

## Equipment and safety breakdown

Each pair shows Break Contact / Reversal, each out of 32 starts in that stratum. Comparisons within a stratum are descriptive. [Scores](browser-qualification/scores.csv)

| Equipment | Escape survivors | Disengaged | Wilderness DM wins | Duel wins |
|---|---:|---:|---:|---:|
| matched | 26 / 10 | 26 / 0 | 9 / 7 | 17 / 13 |
| different | 17 / 7 | 15 / 0 | 15 / 15 | 20 / 19 |
| mild+ | 26 / 19 | 25 / 0 | 13 / 16 | 16 / 20 |
| mild- | 26 / 10 | 26 / 0 | 8 / 6 | 2 / 5 |
| strong+ | 30 / 28 | 25 / 0 | 27 / 28 | 25 / 28 |
| strong- | 24 / 0 | 24 / 0 | 0 / 0 | 0 / 0 |
| unarmed | 26 / 24 | 26 / 24 | 0 / 0 | 1 / 0 |
| depleted | 25 / 24 | 25 / 23 | 5 / 5 | 0 / 1 |

Both Deathmatch panels retain the sole-win objective at every safety level. The five Escape scores reuse the same policy trajectories. [Sensitivity](browser-qualification/safety.csv)

| Safety | v14 Escape | Reversal Escape |
|---:|---:|---:|
| 0 | 0.7500 | 0.1836 |
| 25 | 0.7578 | 0.2568 |
| 50 | 0.7656 | 0.3301 |
| 75 | 0.7734 | 0.4033 |
| 100 | 0.7812 | 0.4766 |

## Rules fixed before evaluation

The [independent Referee](browser_qualifier.py) compares the [frozen candidate](tide/model.json) with [Reversal](../../../server/engine/tools/lockstep/reversal-model.ts). All five gates must pass. No fitting, checkpoint selection or changes to released defaults are part of this test.

1. The browser must carry safety preferences into inference and demonstrate a change in decisions. Inspect 0, 25, 50, 75 and 100. When no safety input exists, report sensitivity of the Escape score to the five weights using identical outcomes and fail the gate. For s = safety / 100, the score is s × completed survival + (1 − s) × verified disengagement. This follows the [training objective](tide_study.py).
2. Complete all paired Wilderness Escape, Wilderness Deathmatch and Duel Arena Deathmatch starts. Require no timeouts, target errors, premature Wilderness commands or Wilderness skulls. Require verified Wilderness disengagement and higher Escape score than Reversal at safety 50. Survival requires a completed start alive. A verified Escape requires the measured fighter to cross the boundary or an engine-accepted logout after separation. A Deathmatch win requires a sole knockout.
3. Check all eight strata per panel with identical equipment across policies, both spellbooks and no missing starts. Matched and independent equipment, mild and strong advantages in either direction, unarmed and depleted openings each receive one eighth of the seeds. Report disaggregated results without selecting favorable groups.
4. Require separate local webclient packet tests of the candidate in both environments, including authorization, action dispatch and stopping. Engine simulation alone cannot satisfy this gate.
5. For each Deathmatch venue separately require a one-sided paired 95% lower confidence bound on the candidate win rate minus Reversal strictly above −5 percentage points. Resample complete seeds within level and loadout group, keeping both seats together. Use 50,000 deterministic bootstrap draws. The five-point margin is the test design choice.

The three panels each use 128 distinct fresh seeds drawn from disjoint blocks starting at 3,980,000,000. Each arm faces the same Reversal opponent on both seats. The two Wilderness levels are 22 and 30. The unit of independent replication is the seed. [Fixture code](browser_qualifier.py)

## Reproduction and interpretation

The [browser factory](../../../server/engine/tools/lockstep/duel-port.ts) accepts an objective. The [candidate resolver](../../../server/webclient/src/bot/tide-candidate.ts) takes that objective and loads the same [167 weights](tide/model.json). Its [features](../../../server/engine/tools/lockstep/tide.ts) omit safety. The [source audit](browser_qualifier.py) rejects changes to this assessment until a new input can be exercised. Safety weighting in [training](tide_study.py) does not give the runtime a safety control. Each row in [sensitivity](browser-qualification/safety.csv) reuses the original 256 starts for one objective and policy.

The [Wilderness harness](../../../server/engine/tools/lockstep/mixed-fixture.ts) routes visible observations via the [fleet fixture](../../../server/engine/tools/lockstep/fleet-fixture.ts) into the [browser dispatcher](../../../server/engine/tools/lockstep/duel-combat.ts). This includes the native-turn and expiry checks that the [earlier direct session experiment](TIDE-REFEREE.md) excluded. The defender has native retaliation enabled. The [logout check](../../../server/engine/tools/lockstep/pvp.ts) requires separation of at least 12 tiles for 11 clear ticks after combat lock and engine acceptance. Only the isolated test attempts logout. The browser leaves it manual.

The [Duel Arena simulation](../../../server/engine/test/sim/browser-qualification.sim.ts) starts fresh players with no stakes or additional restrictions and native retaliation off. A pilot discovered a ring opening outside initial visibility. When the initial gap exceeds 15 tiles, the initiator approaches the midpoint. The Referee checks the paired positions, slots, equipment, contact and first command. Both harnesses feed the local engine. The [separate webclient tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) exercise packet dispatch. No live account or network latency is involved.

Both deployment arms face a Reversal initiator. Mild advantage uses the same gear, three versus two sharks, and 50 versus 40 prayer. Strong advantage compares armored versus unarmored body and legs, four versus one shark, and 70 versus ten prayer. Both preserve weapon and spellbook within a start. The under-equipped side reverses for negative strata. Unarmed players carry food only. Depleted players retain worn items with zero prayer and an empty pack. [Equipment generator](browser_qualifier.py) · [Equipment dictionary](browser-qualification/kits.json.gz)

From this directory after the [local setup](README.md), the first commands verify saved results. The final commands rerun packet tests and regenerate the ledgers in this checkout. Use a fresh path for independent simulations.

```sh
python3 browser_qualifier.py
python3 -m unittest test_browser_qualifier
scratch=$(mktemp -d)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts) > "$scratch/packets.log" 2>&1 &&
python3 browser_qualifier.py --run "$scratch" --packets "$scratch/packets.log"
```
