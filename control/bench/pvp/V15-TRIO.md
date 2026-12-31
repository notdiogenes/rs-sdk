# v16 · Capacity, Observations and Temporal Credit

**Keep v14 · Break Contact as Frontier.** No v16 arm won a pursuit or reached the parent’s standard Escape count. Results support pausing v16 and addressing [v14’s Arena opening](#v14--break-contact-in-playable-arena) and [browser qualification](#v14-browser-requalification). The new browser run passed three of five gates. [Qualification](v15-trio-referee/qualification.json) · [Browser decision](v14-browser-recheck/study.json)

## Fresh qualification

Each row measures one frozen policy against v14 on matched seeds, seats and equipment. Escape counts personal disengagements, separately from knockout wins. A v14 row is the v14 control in the measured seat. No v16 checkpoint was selected using these results. The Referee scored 5,888 fights on 80 seeds across all panels. Four invalid Deathmatch exits were confined to reserve seed 4294603017. [Scored starts](v15-trio-referee/starts.json.gz) · [Unscored](v15-trio-referee/unscored.json.gz) · [Seed-level intervals](v15-trio-referee/qualification.json)

| Policy | Venue | Escaped | Pursuit wins | Deathmatch wins | Deathmatch timeouts |
|---|---|---:|---:|---:|---:|
| v14 | Arena | 99/128 | 29/128 | 61/128 | 0/128 |
| v14 | Browser | 115/128 | 0/128 | 46/128 | 0/128 |
| v14 | All | 214/256 | 29/256 | 107/256 | 0/256 |
| Curiosity | Arena | 14/128 | 0/128 | 52/128 | 0/128 |
| Curiosity | Browser | 5/128 | 0/128 | 52/128 | 22/128 |
| Curiosity | All | 19/256 | 0/256 | 104/256 | 22/256 |
| Capacity | Arena | 11/128 | 0/128 | 46/128 | 0/128 |
| Capacity | Browser | 5/128 | 0/128 | 50/128 | 16/128 |
| Capacity | All | 16/256 | 0/256 | 96/256 | 16/256 |
| Observations | Arena | 14/128 | 0/128 | 37/128 | 0/128 |
| Observations | Browser | 2/128 | 0/128 | 46/128 | 20/128 |
| Observations | All | 16/256 | 0/256 | 83/256 | 20/256 |
| Credit | Arena | 10/128 | 0/128 | 45/128 | 0/128 |
| Credit | Browser | 5/128 | 0/128 | 46/128 | 22/128 |
| Credit | All | 15/256 | 0/256 | 91/256 | 22/256 |

## Deathmatch retention

Wins per 64 paired starts against v14. Step 0 is Curiosity. The monitor has separate seeds from qualification. [Every update](v15-trio-referee/retention.json)

| Arm | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Capacity | 33 | 18 | 25 | 28 | 18 | 26 | 21 | 25 | 23 |
| Observations | 33 | 21 | 20 | 20 | 21 | 23 | 25 | 20 | 21 |
| Credit | 33 | 21 | 18 | 25 | 21 | 22 | 19 | 18 | 25 |

## Shorter starts

The gains from history and temporal credit were confined to shorter starts. The paired 95% intervals for standard Escape and Deathmatch differences against Curiosity included zero for all arms. These are individual seed-bootstrap intervals across multiple comparisons. [Results and intervals](v15-trio-referee/qualification.json)

| [Disengagements](v15-trio-referee/qualification.json) | Curiosity | Capacity | Observations | Credit |
|---|---:|---:|---:|---:|
| Training distances | 280/384 | 294/384 | 309/384 | 311/384 |
| Held-out kit and distance combinations | 85/128 | 87/128 | 102/128 | 100/128 |

## How the three runs differ

All arms start from [Curiosity step 8](v15-curiosity/model.json), retain the 24-decision manager period and sample at temperature 0.45. Each uses one vector across both venues and objectives. The trainer shares the opponent population, archived openings, exploration streams, intrinsic rewards and eight updates of 512 accepted fights. No new label, action target or path reward enters training. The scripted runner appears only in the separate v14 evaluation. [Trainer](v15_trio.py) · [Shared update](v15_novelty.py) · [Referee audit](v15_trio_referee.py)

| v16 study | Change from Curiosity | Width per head |
|---|---|---:|
| [Capacity](v15-trio-capacity/model.json) | 32 fixed nonlinear projections of existing features with trainable readouts | 112 |
| [Observations](v15-trio-observations/model.json) | Changes over 8 and 24 decisions in player and opponent positions, health, distance and prayer | 96 |
| [Temporal credit](v15-trio-credit/model.json) | Equal blend of sibling-relative credit and TD(λ) with λ = 0.97 | 80 |

The new columns start at zero. The [policy test](../../../server/engine/test/v15-agency.test.ts) checks that widening preserves sampled decisions, legal logits and movement scores. The [value estimator](v15_temporal.py) fits on a separate seed fold, weights each fight equally and removes the current plan and latent context identity. [Tests](test_v15_trio.py)

The original Deathmatch-22 blocks contained boundary exits on seeds 4183043004 and 4183053005. Each arm uses the same replacements eight seeds later at updates 4 and 5. The [Referee](v15_trio_referee.py) checks the common schedule and visit counts. There are 12,288 accepted training fights. Discarded batches never enter the published checkpoints. [Capacity](v15-trio-capacity/training.json) · [Observations](v15-trio-observations/training.json) · [Credit](v15-trio-credit/training.json)

The three runs test specific changes from one checkpoint and seed schedule. There is no contemporaneous unchanged continuation arm. The study cannot rule out other architectures, richer history or alternative estimators. [Experiment configuration](v15_trio.py)

## v14 · Break Contact in playable Arena

The level-30 Escape selector can choose a [wide west detour](../../../server/engine/tools/lockstep/arena-map.ts) from the opening tile. The [ablation](v14-route-probe/starts.json.gz) removed the direct and alternate scores separately. Removing the alternate cut early west turns against an immediate runner from 32/32 to 0/32, but browser survival against a v14 hunter fell from 51/64 to 18/64. Removing the direct score left the 32 west turns in place. [Probe](v14_route_probe.py)

The [manual Arena](../../../server/engine/tools/lockstep/manual.ts) now makes the corridor available after the first incoming hit event, including a zero. The [tracker](../../../server/engine/tools/lockstep/route-progress.ts) resets each round. This is an explicit Arena routing condition. It leaves the model weights, Escape scoring, combat authorization and player controls unchanged. Browser contact handling is independent. [Selector](../../../server/engine/tools/lockstep/tide.ts) · [Test](../../../server/engine/test/arena-route-contact.test.ts)

The [fresh comparison](v14-route-probe/contact.json.gz) tested the same tracker in the local engine fixture. West means over eight tiles west by tick 12. The scripted runner departs at tick 1 or attacks until tick 12. Against hunters, the measured fighter plays Escape. [Runner](../../../server/engine/tools/lockstep/breakaway.ts) · [Scoring](v15_roles_referee.py)

| [Matched metric](v14-route-probe/contact.json.gz) | Released | Contact change |
|---|---:|---:|
| Immediate runner, west at level 30 | 32/32 | 0/32 |
| Immediate runner, KOs across levels | 0/64 | 63/64 |
| Delayed runner, west at level 30 | 32/32 | 25/32 |
| Delayed runner, KOs across levels | 0/64 | 0/64 |
| Arena vs hunter, level 22 disengagement | 32/32 | 32/32 |
| Arena vs hunter, level 30 disengagement | 7/32 | 32/32 |
| Browser vs hunter, survival | 50/64 | 50/64 |

The fix covers the opening before the opponent lands a hit event. Once engaged, the bot can still choose its own westward escape. Neither policy stopped a delayed runner. These are engine fixtures, with no live player sessions. [Contact results](v14-route-probe/contact.json.gz)

## v14 browser requalification

**Three of five gates passed** over 5,120 starts on 768 fresh seeds, including all 2,048 supplemental safety starts. The previous [five-gate pass](UNIFIED-REFEREE.md) used different seeds. Both runs use the same frozen weights. [New receipt](v14-browser-recheck/study.json) · [Protocol](v14_browser_recheck.py)

| Browser gate | Decision | Evidence |
|---|---|---|
| Safety response | Fail | All 256 paired v14 starts had identical command signatures across five preferences. [Sweep](v14-browser-recheck/safety.csv) |
| Scenario completion | Fail | One level-22 Escape timeout. Escape score at safety 50 was 79.00% against 33.89% for Reversal. [Scores](v14-browser-recheck/scores.csv) |
| Equipment | Pass | Both spellbooks and all eight groups covered. [Equipment](v14-browser-recheck/scores.csv) |
| Browser execution | Pass | Six packet checks, including contact authorization, stopping and safety input. [Receipt](v14-browser-recheck/study.json) |
| Deathmatch | Pass | One-sided lower bounds of −0.59 and −0.78 points clear the −5 point margin in Wilderness and Duel Arena. [Paired results](v14-browser-recheck/paired.csv) |

Seed 4173002108, side 0, recorded lost contact and a stopped session. The fighter issued 45 walks and occupied one position over the last 100 ticks. The 3,000-tick fight had no verified logout. Keep this case for replay. Preserve the contact stop and test safety-sensitive decisions on separate development seeds before another independent qualification. [Starts](v14-browser-recheck/starts.jsonl.gz) · [Contact stop](../../../server/engine/tools/lockstep/duel-combat.ts)

## Reproduction

After [local setup](README.md), from this directory run the following. Use a new scratch directory for each study. Run trainers sequentially on memory-constrained hosts. [Trainer](v15_trio.py) · [Referee](v15_trio_referee.py) · [Browser](v14_browser_recheck.py)

```bash
set -e
scratch=$(mktemp -d)
export OPENBLAS_NUM_THREADS=1
for arm in capacity observations credit; do
    python3 v15_trio.py "$scratch/$arm" "$arm"
done
python3 v15_trio_referee.py "$scratch/referee" --workers 2
python3 v14_route_probe.py
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts) > "$scratch/packets.log" 2>&1
python3 v14_browser_recheck.py --run "$scratch/browser" --packets "$scratch/packets.log"
python3 -m unittest test_v15_trio test_v15_trio_referee test_v15_curiosity test_v15_hierarchy test_v15_agency test_unified_referee
```
