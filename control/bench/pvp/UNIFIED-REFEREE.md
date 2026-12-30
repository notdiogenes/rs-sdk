# Unified v14 · independent browser qualification

**v14 passed all five prespecified criteria.** The [Referee](unified_referee.py) verified the [development winner](unified/training.json) and tested the same [frozen checkpoint](unified/model.json) on 5,120 starts, 768 fresh seeds and 643,676 engine ticks. The safety result is narrow. Only two of 256 paired starts changed command signatures, with no change to survival or disengagement. [Decision](unified-referee/study.json) · [Preference sweep](unified-referee/safety.csv)

| Criterion | Result | Evidence |
|---|---|---|
| Adaptive safety | Pass | 2/256 v14 command signatures changed at safety 100 vs 0. Reversal changed 0/256. [Safety](unified-referee/safety.csv) |
| Scenario completion | Pass | Zero timeouts, targeting errors, premature actions, unconfirmed attacks, blocked commands or Wilderness skulls. [Starts](unified-referee/starts.jsonl.gz) |
| Equipment coverage | Pass | Both spellbooks and all eight groups were present for each policy in each panel. [Scores](unified-referee/scores.csv) |
| Browser execution | Pass | The [client tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) covered contact, Fight, route turns, a Standard spell, safety and stopping. [Receipt](unified-referee/study.json) |
| Deathmatch noninferiority | Pass | Both lower confidence bounds were above −5 percentage points. [Paired results](unified-referee/paired.csv) |

## Primary outcomes at safety 50

Each policy played 512 starts per panel against a Reversal initiator. Differences are v14 minus Reversal, with paired one-sided 95% lower bounds in percentage points. [Scores](unified-referee/scores.csv) · [Paired results](unified-referee/paired.csv)

| Metric | v14 | Reversal | Difference | Lower bound |
|---|---:|---:|---:|---:|
| Wilderness Escape score | 82.03% | 34.08% | +47.95 | +45.02 |
| Wilderness Deathmatch wins | 173 | 177 | −0.78 | −1.56 |
| Duel Arena wins | 195 | 192 | +0.59 | 0.00 |

The [Deathmatch comparisons](unified-referee/paired.csv) both cleared the prespecified −5-point margin. The [Escape panel](unified-referee/scores.csv) recorded 427 completed survivals and 413 verified disengagements for v14, compared with 253 and 96 for Reversal.

## Navigation

The [movement diagnostic](unified_referee.py) removes stationary ticks and marks each start with at least one six-position sequence alternating between the same two tiles. It does not affect qualification. No v14 start in the primary Escape panel met this definition. [Individual starts](unified-referee/starts.jsonl.gz)

| Wilderness level | Starts per policy | v14 score | Reversal score | v14 starts with alternation |
|---|---:|---:|---:|---:|
| 22 | 256 | 68.95% | 29.49% | 0 |
| 30 | 256 | 95.12% | 38.67% | 0 |

[Level splits](unified-referee/scores.csv) · [Navigation code](../../../server/engine/tools/lockstep/route-progress.ts)

The [Escape results](unified-referee/scores.csv) show 413 engine-accepted logouts and 14 knockout wins for v14. Reversal had 95 accepted logouts, one boundary crossing and 157 knockout wins. Browser logout stays manual. [Execution scope](BROWSER-EXECUTION.md)

## Equipment and safety

Each equipment cell gives v14 / Reversal counts out of 64 starts per policy. These are descriptive subgroup results at safety 50. [Scores](unified-referee/scores.csv)

| Equipment | Escape survivors | Disengaged | Wilderness wins | Duel wins |
|---|---:|---:|---:|---:|
| matched | 51 / 25 | 51 / 0 | 22 / 22 | 21 / 21 |
| different | 54 / 22 | 52 / 0 | 29 / 29 | 43 / 43 |
| mild- | 53 / 14 | 52 / 0 | 14 / 15 | 18 / 16 |
| mild+ | 52 / 34 | 51 / 0 | 36 / 39 | 42 / 41 |
| unarmed | 54 / 52 | 54 / 52 | 0 / 0 | 0 / 0 |
| depleted | 50 / 46 | 48 / 44 | 12 / 12 | 7 / 7 |
| strong- | 50 / 0 | 50 / 0 | 0 / 0 | 0 / 0 |
| strong+ | 63 / 60 | 55 / 0 | 60 / 60 | 64 / 64 |

The [safety sweep](unified-referee/safety.csv) paired the same 256 starts at each setting. Command changes, survivors and disengagements below are for v14. Reversal recorded 125 survivors and 47 verified disengagements at every setting.

| Safety | Changed vs 0 | Survivors | Disengaged | v14 score | Reversal score |
|---|---:|---:|---:|---:|---:|
| 0 | 0 | 207 | 202 | 78.91% | 18.36% |
| 25 | 0 | 207 | 202 | 79.39% | 25.98% |
| 50 | 0 | 207 | 202 | 79.88% | 33.59% |
| 75 | 0 | 207 | 202 | 80.37% | 41.21% |
| 100 | 2 | 207 | 202 | 80.86% | 48.83% |

The two changes occurred at level 22 on seed 4249002048, seat 0, and seed 4249002053, seat 1. Both ended in a verified logout at both extremes. The command signatures differed while counts and elapsed ticks matched. The apparent score increase across the sweep comes from the changing utility weights applied to unchanged survival and disengagement totals. [Start ledger](unified-referee/starts.jsonl.gz) · [Scoring rule](adaptive_browser_referee.py)

## Protocol fixed before the model freeze

The [Referee](unified_referee.py) keeps the [previous five gates](ADAPTIVE-REFEREE.md#protocol-fixed-before-the-model-freeze) and uses 256 fresh seeds for each of Wilderness Escape, Wilderness Deathmatch and Duel Arena Deathmatch. At safety 50 each seed produces two seats for each of two arms, the single v14 candidate and Reversal. Both face a Reversal initiator. Each Wilderness panel is split equally between levels 22 and 30. The [fixtures](browser_qualifier.py) retain all eight loadout groups and both spellbooks. Qualification excludes training, validation, previous evaluations and setup pilots. [Schedule and audit](unified_referee.py)

Schedule digest fixed before qualification is `b6904cdc593c9a340577eff2c92e3f0c5d8efe8e89e326a9334ae309724b954f`. The [test](test_unified_referee.py) checks it and requires 768 distinct seeds.

| Criterion | Requirement |
|---|---|
| Adaptive safety | On the first 64 Escape seeds per level, replay both seats and arms at 0, 25, 75 and 100. Reuse the primary runs at safety 50. Verify actual v14 preference input, a client safety test, and at least one paired change in v14 commands between 0 and 100. Require identical commands for Reversal across settings as a negative control. Report survival and disengagement separately. |
| Scenario completion | Require no timeouts, target errors, premature or unconfirmed commands or Wilderness skulls across all starts. Require verified escape and an Escape score above Reversal at 50. |
| Equipment coverage | Require every seeded pair on identical equipment across arms, with both spellbooks in each of eight strata per main panel. |
| Browser execution | Require fresh [client packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) for both venues covering authorization, movement, attacking, spell dispatch and stopping. |
| Deathmatch noninferiority | For each venue, require a one-sided 95% lower bound strictly above −5 percentage points on v14 minus Reversal. Bootstrap 50,000 draws within level and loadout group, keeping the seed, both seats and both arms together. |

Escape utility is the safety fraction times completed survival plus the remaining fraction times verified disengagement. A [verified escape](../../../server/engine/tools/lockstep/pvp.ts) requires the measured fighter to cross the boundary or complete an engine-accepted logout after separation. Browser logout stays manual. A sole knockout win earns one point in Deathmatch. Timeouts earn zero. Only the 3,072 main starts at 50 contribute to head-to-head comparisons. The 2,048 additional preference runs reuse 128 of the 768 unique seeds. [Scoring and schedule](unified_referee.py) · [Execution scope](BROWSER-EXECUTION.md)

## What counts as a safety response

The [client test](../../../server/webclient/src/bot/PvpAssistant.test.ts) captures the safety value passed into the same [policy factory](../../../server/webclient/src/bot/unified-candidate.ts) for all five inputs. The [dispatcher](../../../server/engine/tools/lockstep/fleet-fixture.ts) reports the session preference. The [Wilderness fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts) records a 32-bit rolling signature over the ordered pairs of tick and outgoing command. A change is counted once per seed and seat when those signatures differ. The [paired safety table](unified-referee/safety.csv) compares the same 256 starts per arm at each setting. Any change to Reversal's command signature across settings would invalidate this control. The test of responsiveness does not require a particular tactic or monotonic changes in outcomes.

The [Referee](unified_referee.py) checks the training files, final validation selection, checkpoint hash, paired opening positions, matching equipment, recorded outcomes and authorization. The head-to-head table uses only safety 50. The additional runs use separate engine simulations and the same world-seed order within workers. [Study receipt](unified-referee/study.json) · [Individual starts](unified-referee/starts.jsonl.gz) · [Loadout dictionary](unified-referee/kits.json.gz)

## Reproduction

After the [local setup](README.md), run these commands from this directory. The first two check the saved evidence. The last two repeat the client tests and simulations and regenerate the results. Use a fresh scratch path to avoid reusing a completed batch.

```sh
python3 unified_referee.py
python3 -m unittest test_unified_referee
scratch=$(mktemp -d)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts) > "$scratch/packets.log" 2>&1 &&
python3 unified_referee.py --run "$scratch" --packets "$scratch/packets.log"
```
