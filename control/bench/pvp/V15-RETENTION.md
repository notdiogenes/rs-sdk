# v15 · Steady Combat

[Independent Referee](V15-RETENTION-REFEREE.md) · [Checkpoints](v15-retention/model.json) · [Run summary](v15-retention/training.json) · [Starts](v15-retention/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

Step 0 is the exact [Sequence Combat vector at 0.15](v15-four/model.json) from the inference study. Steps 1 through 4 are consecutive updates of one shared policy. The same weights and temperature apply across modes, venues, levels and equipment. All five snapshots were frozen before the update benchmarks. The experiment leaves the production model unchanged. [Trainer](v15_retention.py) · [Baseline check](test_v15_retention.py) · [Referee](v15_retention_referee.py)

## What the learner experienced

Each batch uses the preceding checkpoint. The four batches total 1,536 starts on 384 seeds. Each includes 192 Escape and 192 Deathmatch starts, evenly distributed across Arena and randomized browser equipment, levels 22 and 30, both seats and three opponents (v14, original v15 and Sequence Combat). Wilderness training stops at 320 ticks. Duels and the dedicated water-staff fixture are reserved for evaluation. [Schedule](v15_retention.py) · [Opponents](v15_four.py) · [Simulator](../../../server/engine/tools/lockstep/pvp.ts)

Half of the Escape starts use standard positions. The remaining half draw a depth uniformly from zero to the stated maximum, measured from the Wilderness boundary. Each row describes the fights **before** its update. The gradient conflict count is the number of output rows with opposing Escape and Deathmatch gradients out of 15. [Starts](v15-retention/starts.json.gz) · [Update statistics](v15-retention/training.json)

| Update | Maximum short depth | Arena short disengaged | Browser short disengaged | Standard disengaged | Conflicting rows |
|---|---:|---:|---:|---:|---:|
| 1 | 1 | 2/48 | 13/48 | 0/96 | 8 |
| 2 | 3 | 0/48 | 17/48 | 0/96 | 11 |
| 3 | 7 | 1/48 | 14/48 | 0/96 | 9 |
| 4 | 15 | 2/48 | 10/48 | 0/96 | 5 |

Of 768 Escape starts, 368 ended in a knockout win and 59 in a disengagement. All 59 disengagements came from starts within six tiles of the boundary. All five Arena disengagements started at depth zero. For standard starts the learner received survival credit for winning fights but never earned the other half of the Escape score. [Per-start records](v15-retention/starts.json.gz) · [Scoring](tide_study.py)

## How learning works

The only rewards are the final Escape score (half survival, half verified disengagement) and the Deathmatch score (sole knockout). Timeouts earn zero. Actions, directions, spells and intermediate positions receive no direct reward. The first 290 coefficients retain the prior equipment and support preferences. [Trainer](v15_retention.py) · [Policy](../../../server/engine/tools/lockstep/v15.ts)

The simulator records decisions at the same 0.15 temperature used for evaluation. The trainer divides the primary, latent and movement logits by 0.15 before computing probabilities. It subtracts the mean return of the other starts at the same venue, level and objective. Each trajectory contributes its average log probability gradient weighted by that advantage. The three gradient blocks are normalized separately for each objective. Each opposing pair of output rows is projected using the previous Balanced Updates method. The trainer averages the two objectives and applies a step size of 0.035. [Sampling](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Gradient](v15_four.py) · [Projection](v15_joint.py) · [Tests](test_v15_retention.py)

## Reproduce locally

Use the [simulator setup](README.md) with NumPy installed. Run from this directory. The commands compare a clean training run to the recorded artifacts and verify the independent scorecard. [Trainer](v15_retention.py) · [Referee](v15_retention_referee.py)

```sh
set -e
scratch=$(mktemp -d)
python3 v15_retention.py "$scratch/train" --output "$scratch/results" --jobs 3
for f in model.json training.json starts.json.gz
do
    cmp "v15-retention/$f" "$scratch/results/$f"
done
python3 -m unittest test_v15_retention test_v15_retention_referee
python3 v15_retention_referee.py
```
