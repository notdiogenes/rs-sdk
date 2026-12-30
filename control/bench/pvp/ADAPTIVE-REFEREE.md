# Adaptive v14 · independent browser qualification

**Do not promote v14.** The single frozen candidate passed four of five criteria in 5,120 local starts over 768 fresh seeds. Both Deathmatch venues missed the −5-point margin. [Decision and checkpoint hashes](adaptive-referee/study.json) · [Paired results](adaptive-referee/paired.csv)

| Safety response | Scenario completion | Equipment | Browser execution | Deathmatch |
|---|---|---|---|---|
| Pass | Pass | Pass | Pass | Fail |

Five [client checks](../../../server/webclient/src/bot/PvpAssistant.test.ts) passed, covering preference propagation and outgoing packets in both venues. The [receipt](adaptive-referee/study.json) lists the tests. These were local checks without a live account. [Execution scope](BROWSER-EXECUTION.md)

## Main panels at safety 50

Each arm played 512 starts per panel against a Reversal initiator. Differences and one-sided 95% lower bounds are in percentage points. [Outcomes](adaptive-referee/scores.csv) · [Paired analysis](adaptive-referee/paired.csv)

| Metric | v14 | Reversal | Difference | Lower bound |
|---|---:|---:|---:|---:|
| Wilderness Escape score | 50.29% | 34.77% | +15.53 | +12.89 |
| Wilderness Deathmatch wins | 144 (28.12%) | 188 (36.72%) | −8.59 | −11.72 |
| Duel Arena wins | 139 (27.15%) | 169 (33.01%) | −5.86 | −8.20 |

v14 recorded 265 completed survivals, 240 accepted logouts, 10 boundary crossings, 15 knockout wins and 247 deaths. [Escape outcomes](adaptive-referee/scores.csv)

Reversal recorded 259 completed survivals, 92 accepted logouts, 5 boundary crossings, 162 knockout wins and 253 deaths. [Escape outcomes](adaptive-referee/scores.csv)

All 5,120 starts finished. The Referee recorded no timeouts, target errors, premature actions, unconfirmed attacks, blocked actions or Wilderness skulls. [Start ledger](adaptive-referee/starts.jsonl.gz)

## Paired Escape safety runs

Changing safety from 0 to 100 changed the v14 command sequence on 154 of 256 paired starts. Reversal’s sequence stayed the same across all settings. Reversal survived 130 starts and disengaged in 47 at each setting. Its score changes with the weight given to those outcomes. The changes column compares each v14 setting with zero. [Sweep results](adaptive-referee/safety.csv)

| Safety | v14 changes | v14 survived | v14 disengaged | v14 score | Reversal score |
|---:|---:|---:|---:|---:|---:|
| 0 | 0 | 122 | 119 | 46.48% | 18.36% |
| 25 | 60 | 127 | 121 | 47.85% | 26.46% |
| 50 | 112 | 132 | 124 | 50.00% | 34.57% |
| 75 | 135 | 133 | 126 | 51.27% | 42.68% |
| 100 | 154 | 133 | 126 | 51.95% | 50.78% |

## Loadout results at safety 50

With a strong equipment disadvantage, v14 survived 30 of 64 Escape starts against zero for Reversal. Unarmed, v14 survived 28 against Reversal’s 50. Each pair below gives v14 / Reversal counts out of 64. Plus and minus denote an equipment advantage and disadvantage for the measured fighter. These subgroup counts are descriptive. [Scores and spellbook splits](adaptive-referee/scores.csv)

| Loadout | Survived Escape | Disengaged | Wilderness wins | Duel wins |
|---|---:|---:|---:|---:|
| matched | 36 / 23 | 33 / 0 | 15 / 26 | 16 / 20 |
| different | 33 / 21 | 32 / 0 | 16 / 25 | 26 / 31 |
| mild- | 31 / 15 | 31 / 0 | 14 / 26 | 9 / 20 |
| mild+ | 31 / 40 | 31 / 0 | 29 / 37 | 33 / 38 |
| unarmed | 28 / 50 | 28 / 50 | 0 / 2 | 0 / 0 |
| depleted | 33 / 52 | 31 / 47 | 13 / 13 | 0 / 0 |
| strong- | 30 / 0 | 30 / 0 | 0 / 0 | 0 / 0 |
| strong+ | 43 / 58 | 34 / 0 | 57 / 59 | 55 / 60 |

## Protocol fixed before the model freeze

The [Referee](adaptive_browser_referee.py) keeps the [previous five gates](BROWSER-QUALIFICATION.md#rules-fixed-before-evaluation) and doubles the main sample to 256 fresh seeds for each of Wilderness Escape, Wilderness Deathmatch and Duel Arena Deathmatch. At safety 50 each seed produces two seats for each of two arms, the single v14 candidate and Reversal. Both face a Reversal initiator. Each Wilderness panel is split equally between levels 22 and 30. The [fixtures](browser_qualifier.py) retain all eight loadout groups and both spellbooks. Qualification excludes training, validation, previous evaluations and setup pilots. [Schedule and audit](adaptive_browser_referee.py)

| Criterion | Requirement |
|---|---|
| Adaptive safety | On the first 64 Escape seeds per level, replay both seats and arms at 0, 25, 75 and 100. Reuse the primary runs at safety 50. Verify actual v14 preference input, a client safety test, and at least one paired change in v14 commands between 0 and 100. Require identical commands for Reversal across settings as a negative control. Report survival and disengagement separately. |
| Scenario completion | Require no timeouts, target errors, premature or unconfirmed commands or Wilderness skulls across all starts. Require verified escape and an Escape score above Reversal at 50. |
| Equipment coverage | Require every seeded pair on identical equipment across arms, with both spellbooks in each of eight strata per main panel. |
| Browser execution | Require fresh [client packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) for both venues covering authorization, movement, attacking, spell dispatch and stopping. |
| Deathmatch noninferiority | For each venue, require a one-sided 95% lower bound strictly above −5 percentage points on v14 minus Reversal. Bootstrap 50,000 draws within level and loadout group, keeping the seed, both seats and both arms together. |

Escape utility is the safety fraction times completed survival plus the remaining fraction times verified disengagement. A [verified escape](../../../server/engine/tools/lockstep/pvp.ts) requires the measured fighter to cross the boundary or complete an engine-accepted logout after separation. Browser logout stays manual. A sole knockout win earns one point in Deathmatch. Timeouts earn zero. Only the 3,072 main starts at 50 contribute to head-to-head comparisons. The 2,048 additional preference runs reuse 128 of the 768 unique seeds. [Scoring and schedule](adaptive_browser_referee.py) · [Execution scope](BROWSER-EXECUTION.md)

## What counts as a safety response

The [client test](../../../server/webclient/src/bot/PvpAssistant.test.ts) captures the safety value passed into the same [policy factory](../../../server/webclient/src/bot/adaptive-candidate.ts) for all five inputs. The [dispatcher](../../../server/engine/tools/lockstep/fleet-fixture.ts) reports the session preference. The [Wilderness fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts) records a 32-bit rolling signature over the ordered pairs of tick and outgoing command. A change is counted once per seed and seat when those signatures differ. The [paired safety table](adaptive-referee/safety.csv) compares the same 256 starts per arm at each setting. Any change to Reversal's command signature across settings would invalidate this control. The test of responsiveness does not require a particular tactic or monotonic changes in outcomes.

The [Referee](adaptive_browser_referee.py) checks the training files, final validation selection, checkpoint hash, paired opening positions, matching equipment, recorded outcomes and authorization. The head-to-head table uses only safety 50. The additional runs use separate engine simulations and the same world-seed order within workers. [Study receipt](adaptive-referee/study.json) · [Individual starts](adaptive-referee/starts.jsonl.gz) · [Loadout dictionary](adaptive-referee/kits.json.gz)

## Reproduction

After the [local setup](README.md), run these commands from this directory. The first two check the saved evidence. The last two repeat the client tests and simulations and regenerate the results. Use a fresh scratch path to avoid reusing a completed batch.

```sh
python3 adaptive_browser_referee.py
python3 -m unittest test_adaptive_browser_referee
scratch=$(mktemp -d)
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts) > "$scratch/packets.log" 2>&1 &&
python3 adaptive_browser_referee.py --run "$scratch" --packets "$scratch/packets.log"
```
