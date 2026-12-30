# v15 · Sustained Intent

[Independent Referee](V15-SUSTAIN-REFEREE.md) · [Checkpoints](v15-sustain/model.json) · [Training summary](v15-sustain/training.json) · [Per-fight records](v15-sustain/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## Training design

Step zero is the exact [v15 · Lasting Intent update 4](v15-horizon/model.json) at temperature 0.15, including its learned continuation head. Every six decisions the same policy can retain or resample a latent plan. Adaptive Starts controls the initial distance of training fights. No models are switched at inference. The first 290 equipment and support coefficients stay frozen. The run leaves production defaults unchanged. [Trainer](v15_sustain.py) · [Decision policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Prior run](V15-HORIZON.md)

Each update uses 384 local Wilderness starts with a 320-tick training limit. Half are Escape and half are standard Deathmatch, split evenly across Arena and randomized browser equipment, both seats, the level 22 and 30 fixtures and three opponents (v14 · Break Contact, v15 · Independent Combat and v15 · Sequence Combat). Deathmatch rewards a sole knockout. Escape gives half credit for survival and half for a verified disengagement. Timeouts earn zero. No action, spell, route, position or plan duration earns a reward. The trainer projects conflicting gradient components before combining the objectives with the same step size of 0.035 as the previous run. [Schedules and updates](v15_horizon.py) · [Simulation](../../../server/engine/tools/lockstep/pvp.ts) · [Terminal scoring](tide_study.py)

## Progression and stopping rule

The gate uses verified disengagements in the 192 Escape starts, pooled across both venues. A batch reaching at least 10% (20 or more) advances to the next band. The bands are 0–1, 2–3, 4–7, 8–15, 16–31, 32–63 and 64–127 tiles, followed by one batch with standard starts at levels 22 and 30. A new band resets the count of misses. The learner stalls when six consecutive batches at the same band miss the gate and the last three produce no more disengagements than the preceding three. The window slides while the second half is improving. This rule was fixed before the first batch. The Referee's held-out scores have no role in training or stopping. [Gate](v15_sustain.py) · [Tests](test_v15_sustain.py) · [Referee](v15_sustain_referee.py)

Every batch uses the preceding checkpoint and produces the next one. For example, batch 1 uses the starting weights and produces step 1. The Referee then measures step 1 on standard openings. The movement audit measures the closest recorded approach to the boundary relative to the opening, and the largest observed distance from the rival. These measurements never enter the reward. [Movement analysis](v15_sustain_analysis.py) · [Simulator records](v15-sustain/movement.json)

## Training outcomes

The run used 6,912 starts on 1,728 seeds over 18 updates. Each venue contributed 96 Escape starts and 96 Deathmatches to every row. The plan column measures the fraction of six-decision boundaries where the learner explicitly kept its previous plan in Escape. The combat columns count sole knockout wins on training openings. Use the [Referee results](V15-SUSTAIN-REFEREE.md) for matched comparisons against v14. [Training summary](v15-sustain/training.json) · [Per-start results](v15-sustain/starts.json.gz)

| Batch | Depth | Arena away | Browser away | Total away | Plan kept | Arena DM | Browser DM | Decision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0–1 | 1 | 13 | 14 | 63.8% | 56 | 35 | repeat |
| 2 | 0–1 | 1 | 33 | 34 | 73.4% | 52 | 42 | advance |
| 3 | 2–3 | 0 | 24 | 24 | 79.0% | 54 | 34 | advance |
| 4 | 4–7 | 0 | 11 | 11 | 76.6% | 60 | 31 | repeat |
| 5 | 4–7 | 0 | 8 | 8 | 81.9% | 58 | 38 | repeat |
| 6 | 4–7 | 0 | 26 | 26 | 83.6% | 50 | 31 | advance |
| 7 | 8–15 | 0 | 7 | 7 | 86.6% | 56 | 33 | repeat |
| 8 | 8–15 | 0 | 6 | 6 | 86.6% | 54 | 32 | repeat |
| 9 | 8–15 | 0 | 18 | 18 | 79.1% | 59 | 31 | repeat |
| 10 | 8–15 | 0 | 9 | 9 | 83.8% | 50 | 36 | repeat |
| 11 | 8–15 | 0 | 13 | 13 | 77.8% | 61 | 33 | repeat |
| 12 | 8–15 | 0 | 30 | 30 | 67.4% | 51 | 27 | advance |
| 13 | 16–31 | 0 | 14 | 14 | 74.5% | 61 | 25 | repeat |
| 14 | 16–31 | 0 | 11 | 11 | 74.3% | 59 | 36 | repeat |
| 15 | 16–31 | 0 | 2 | 2 | 73.1% | 54 | 34 | repeat |
| 16 | 16–31 | 0 | 9 | 9 | 72.6% | 54 | 39 | repeat |
| 17 | 16–31 | 0 | 6 | 6 | 75.2% | 62 | 35 | repeat |
| 18 | 16–31 | 0 | 5 | 5 | 84.2% | 53 | 34 | stall |

Training stopped at 16–31 tiles after six consecutive misses. The first three of those batches had 27 disengagements and the last three had 20. No standard-distance starts were used for Escape training. The independent evaluation used standard distances at every checkpoint. [Training summary](v15-sustain/training.json) · [Per-start results](v15-sustain/starts.json.gz) · [Referee](V15-SUSTAIN-REFEREE.md)

## Recorded movement by distance and venue

Progress is the median of each fighter’s greatest reduction in tiles remaining to the boundary. Gap is the median of each fighter’s largest observed separation. The 12-tile column counts starts reaching that separation at least once. Reaching it briefly does not establish a successful logout. The deepest exit column gives the greatest starting distance for a boundary crossing. [Movement report](v15-sustain/movement.json) · [Logout checks](aligned_arena_referee.py)

| Depth | Venue | Starts | Progress | Gap | Reached 12 | Exits | Logouts | Deepest exit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 0–1 | arena | 192 | 0.0 | 3.0 | 0 | 2 | 0 | 0 |
| 0–1 | browser | 192 | 0.0 | 3.0 | 5 | 46 | 0 | 1 |
| 2–3 | arena | 96 | 0.0 | 3.0 | 0 | 0 | 0 | — |
| 2–3 | browser | 96 | 1.0 | 3.0 | 3 | 24 | 0 | 3 |
| 4–7 | arena | 288 | 0.0 | 3.0 | 0 | 0 | 0 | — |
| 4–7 | browser | 288 | 2.0 | 3.0 | 5 | 45 | 0 | 7 |
| 8–15 | arena | 576 | 0.0 | 3.0 | 0 | 0 | 0 | — |
| 8–15 | browser | 576 | 4.0 | 3.0 | 23 | 82 | 1 | 15 |
| 16–31 | arena | 576 | 1.0 | 3.0 | 0 | 0 | 0 | — |
| 16–31 | browser | 576 | 5.0 | 3.0 | 21 | 47 | 0 | 31 |

Browser openings supplied 245 of 247 training disengagements. Both Arena exits began zero tiles from the edge. The pooled gate allowed training to advance on browser results alone. At 16–31 tiles the browser produced 47 boundary crossings, including 15 against v14 from as far as 30 tiles away. Neither venue recorded a logout in that band. [Distance and opponent breakdown](v15-sustain/movement.json) · [Progression rule](v15_sustain.py)

## Matched short-distance test

After training, the starting and final policies replayed the same 192 Escape openings per band. The test reused 48 fresh seeds across bands, matching the rival, venue, seat, fixture and opening depth between checkpoints. Each venue had 32 starts per rival in each band. These 768 local fights were separate from the independent Referee’s standard openings and had no role in stopping. [Design](v15_sustain_depth.py) · [Paired results](v15-sustain/depth.json) · [Records](v15-sustain/depth.json.gz)

| Depth | Venue | Step 0 / 96 | Step 18 / 96 | Step 0 vs v14 / 32 | Step 18 vs v14 / 32 |
|---|---|---:|---:|---:|---:|
| 8–15 | Arena | 0 | 0 | 0 | 0 |
| 8–15 | Browser | 2 | 27 | 1 | 11 |
| 16–31 | Arena | 0 | 0 | 0 | 0 |
| 16–31 | Browser | 0 | 6 | 0 | 2 |

Step 18 recorded 26 browser exits and one logout at 8–15 tiles, then five browser exits and one logout at 16–31. The two deeper exits against v14 came from 18 and 19 tiles. The two 31-tile exits were against v15 · Independent Combat. [Per-fight outcomes](v15-sustain/depth.json.gz) · [Opponent assignments](v15_joint.py)

## Reproduction

Run from this directory with the same [local simulation setup](README.md). The Referee reads the committed training bank by default. Its no-argument command verifies the saved results. Use the full run command below to resimulate every panel. [Trainer](v15_sustain.py) · [Depth probe](v15_sustain_depth.py) · [Referee](v15_sustain_referee.py)

```bash
export OPENBLAS_NUM_THREADS=1
scratch=$(mktemp -d)
python3 v15_sustain.py "$scratch/train" --jobs 2 --output "$scratch/results"
python3 v15_sustain_analysis.py "$scratch/train" --source "$scratch/results" --output "$scratch/results/movement.json"
for f in model.json training.json starts.json.gz movement.json
do
  cmp "v15-sustain/$f" "$scratch/results/$f" || exit 1
done
python3 v15_sustain_depth.py "$scratch/probe" --output "$scratch/results"
python3 -m unittest test_v15_sustain test_v15_sustain_referee
python3 v15_sustain_referee.py
python3 v15_sustain_referee.py --run "$scratch/ref" --output "$scratch/check"
```
