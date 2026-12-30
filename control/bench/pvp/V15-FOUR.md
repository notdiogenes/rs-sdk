# v15 · Four local PvP experiments

[Independent Referee results](V15-FOUR-REFEREE.md) · [Selected vectors](v15-four/model.json) · [Validation ledger](v15-four/training.json) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

Each candidate uses one vector for both venues and both objectives. The [research adapter](../../../server/webclient/src/bot/four-candidate.ts) exposes each separately. No live selection or promotion is part of the experiment. The baseline checkpoints are [v14 · Break Contact](UNIFIED-BROWSER.md), [v15 · Independent Combat](V15.md) and [v15 · Sequence Combat](V15-SEQUENCE.md).

## What the models learned from

The four studies started from the same Sequence Combat vector. Eight new inputs describe map position, distance from the boundary, displacement since the opening, observed movement and elapsed decisions. Their initial weights are zero. The first 290 parameters preserve the original equipment and support preferences. A six-decision code and history condition the action and movement scores. [Observation code](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Legal actions](../../../server/engine/tools/lockstep/v15.ts) · [Initialization](v15_four.py)

The trainer rewards only terminal outcomes. Escape awards half credit for survival and half for a verified disengagement. Deathmatch and Duel count sole knockout wins. Timeouts score zero. The water-staff probe is reserved for independent evaluation. Neither a specific spell nor a route, action sequence or distance earns training credit. [Scoring](tide_study.py) · [Trainer](v15_four.py) · [Referee](v15_four_referee.py)

### A. v15 · Temperature Sampling

The weights stayed frozen. A separate seeded random stream samples the code, action family and movement. The temperature scales the random term. Zero reproduces greedy Sequence Combat. The best positive temperature advances to the paired test against greedy Sequence. [Sampling code](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Validation](v15-four/training.json)

| Temperature | Mean score | Adjacent Snare selections | Own disengagements | Timeouts |
|---:|---:|---:|---:|---:|
| 0 | 28.06% | 0 | 0 | 7 |
| 0.15 | 35.56% | 109 | 0 | 13 |
| 0.40 | 28.89% | 466 | 0 | 14 |
| 1.00 | 22.50% | 651 | 0 | 10 |

### B. v15 · Branch Learning

A pair replays the same opening with identical combat randomness. After 6, 12, 18 or 24 decisions, the second copy switches its policy random stream. The trainer checks the shared decision prefix and matching observations at the fork. The difference in final scores weights the two remaining sequences in opposite directions. Each sequence's contribution is averaged over its length. [Branch implementation](v15_four.py) · [Simulator](../../../server/engine/tools/lockstep/mixed-fixture.ts)

Of 1,152 training pairs, 1,131 reached the fork and 295 had different terminal scores. There was one disengagement across 1,152 exploratory Escape starts. [Training ledger](v15-four/training.json)

### C. v15 · Expanding Starts

Only the training fixture changes the initial position. The simulator chooses a clear lane for both players with a three-tile gap. Escape depth is sampled uniformly from zero to the current limit. The limit grows when at least 10% of the round's Escape starts disengage. The learner compares each terminal return with the other returns for that venue and scenario. [Spawn checks](../../../server/engine/tools/lockstep/pvp.ts) · [Trainer](v15_four.py)

| Maximum starting depth in tiles | 1 | 3 | 7 | 15 | 31 | 63 |
|---|---:|---:|---:|---:|---:|---:|
| Disengagements per 192 training starts | 105 | 180 | 187 | 178 | 153 | 124 |

The selected fourth update had trained at depths up to 15 tiles. Standard validation returned to Wilderness levels 22 and 30. It recorded 59 disengagements in 144 Escape starts, plus 55 timeouts across all 336 validation starts. [Ledger](v15-four/training.json) · [Development outcomes](v15-four/starts.json.gz)

### D. v15 · Diverse Search

Each generation tests eight vectors. The archive groups policies by their observed fractions of attacks, casts, meals, walks and waits, then keeps the highest-scoring policy in each group. New vectors mix a sampled parent with the top policy and add noise. The consolidation step averages the best three distinct policies in the shared parameter space. [Trainer](v15_four.py)

The archive grew from six groups to 31. The three highest-scoring entries all came from generation one and remained unchanged. The three consolidated checkpoints are identical. Ties select the earliest checkpoint. Each population member faced just 48 training starts per generation, which limits confidence in those rankings. [Archive](v15-four/training.json) · [Vectors](v15-four/candidates.json)

## Selection and reproducibility

The three learning studies each used six rounds of 384 Wilderness starts. The cap was 320 ticks for these exploratory starts. No Duel or matched staff outcome entered a gradient or the diversity archive. Each of the 13 candidates then played the same 336 validation starts using the regular 3,000-tick limit, including 48 browser Duels. The trainer averages five group scores equally. They cover Escape and Deathmatch in both venues plus Duel. The ledger includes 11,280 development starts across 1,032 distinct seeds. [Design](v15_four.py) · [Engine limits](../../../server/engine/tools/lockstep/pvp.ts) · [Training records](v15-four/training.json)

| Candidate | Selected | Mean validation score |
|---|---|---:|
| Temperature Sampling | Temperature 0.15 | 35.56% |
| Branch Learning | Update 4 | 28.19% |
| Expanding Starts | Update 4 | 26.67% |
| Diverse Search | Generation 2 | 29.17% |

A held-out Duel exposed a projectile hitting the apparent winner after the first knockout. We replayed the affected evaluation path with the original seeds and an opt-in check for a second knockout during server settlement. All four studies use this check for both validation and independent qualification. It stops issuing commands at the first knockout. [Settlement code](../../../server/engine/test/sim/browser-qualification.sim.ts) · [Referee checks](test_v15_four_referee.py)

Use the [local benchmark setup](README.md) and NumPy. The four workers use separate local simulator directories. Repeating the training command with the same scratch directory replays updates from cached development traces. A clean scratch directory regenerates the engine runs. Use a clean checkout because regeneration writes the tracked reports and checkpoints. [Trainer](v15_four.py) · [Referee](v15_four_referee.py)

```sh
python3 -m unittest test_v15_four test_v15_four_referee
python3 v15_four_referee.py
scratch=$(mktemp -d)
python3 v15_four.py "$scratch/train" --jobs 4
python3 v15_four_referee.py --run "$scratch/holdout" --jobs 2 --pools 3
```
