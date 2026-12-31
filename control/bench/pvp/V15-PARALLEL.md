# v16 · Parallel Starts

[Independent Referee](V15-PARALLEL-REFEREE.md) · [Training results](v15-parallel/training.json) · [All checkpoints](v15-parallel/model.json) · [Fight records](v15-parallel/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

## What changed

The previous run advanced both venues together when their combined Escape results reached 20 disengagements in 192 starts. Here Arena and browser each need 10 in their own 96 starts. Both use the same distance bands of 0–1, 2–3, 4–7, 8–15, 16–31, 32–63 and 64–127 tiles followed by standard level 22 and 30 starts. Only the initial Escape distance varies with progression. [Previous run](V15-SUSTAIN.md) · [New schedule](v15_parallel.py) · [Tests](test_v15_parallel.py)

At a given distance, six consecutive misses signal a stall if the latest three batches produced no more disengagements than the preceding three. While the other venue is progressing, a stalled venue keeps training at its current distance and can still advance. A venue reaching standard depth stays there. Training stops when both are stalled, both have completed standard starts or one has stalled while the other has completed standard starts. [Stopping rule](v15_parallel.py) · [Independent reconstruction](v15_parallel_referee.py)

## Matched comparison

Both runs start from v16 · Lasting Intent update 4 at temperature 0.15 with identical development seeds, opponent assignments, starting equipment and update code. The first batch produced identical records apart from the study name, and identical weights. The first difference in training fixtures occurs in batch two when the browser moves to 2–3 tiles. [Starting weights](v15-horizon/model.json) · [Equivalence tests](test_v15_parallel.py) · [Pooled run](v15-sustain/training.json)

Every update uses one vector across Arena and randomized browser equipment, both seats, levels 22 and 30, safety 50, and three opponents (v14 · Break Contact, v16 · Independent Combat and v16 · Sequence Combat). Each venue supplies 96 Escape starts and 96 standard Deathmatches. Deathmatch rewards sole knockouts. Escape splits credit between survival and verified disengagement. Timeouts earn zero. No action, movement direction, spell or plan duration earns reward. A batch uses the preceding weights and produces the checkpoint bearing its number. [Trainer](v15_parallel.py) · [Joint update](v15_horizon.py) · [Fixtures](v15_four.py) · [Scoring](tide_study.py)

## Where training stopped

Arena advanced through 64–127 tiles in batch 24 and completed two batches at standard depth. The browser stalled at 64–127 tiles. Its last six counts were 7, 5, 7 and 5, 7, 7. Both halves totaled 19, with no single batch reaching 10. Training ended after update 26. [Training ledger](v15-parallel/training.json)

In the two standard Arena batches, all 36 disengagements were logouts. Of 64 starts per opponent, the learner logged out 16 times against Independent Combat, 20 times against Sequence Combat and zero times against v14. None of the 64 v14 starts reached a 12-tile gap. The deepest Arena crossing against v14 during the run started eight tiles from safety. The browser crossed against v14 from as far as 127 tiles, recording 26 exits and three logouts in 416 starts against v14 in the last band. [Movement by opponent](v15-parallel/movement.json)

## Training outcomes

The run used 9,984 local starts over 26 updates on 2,496 development seeds. Exit counts verify the learner crossed the boundary. Logout counts verify a successful disengagement by separation. The last two columns count sole Deathmatch wins per 96 starts. Training has a 320-tick limit. See the [independent evaluation](V15-PARALLEL-REFEREE.md) for standard starts. [Ledger](v15-parallel/training.json) · [Recorded movement](v15-parallel/movement.json) · [Simulation](../../../server/engine/tools/lockstep/pvp.ts)

| Batch | Arena depth | Exits | Logouts | Decision | Browser depth | Exits | Logouts | Decision | Arena DM | Browser DM |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0–1 | 1 | 0 | repeat | 0–1 | 13 | 0 | advance | 56 | 35 |
| 2 | 0–1 | 1 | 0 | repeat | 2–3 | 10 | 0 | advance | 52 | 42 |
| 3 | 0–1 | 5 | 0 | repeat | 4–7 | 9 | 1 | advance | 59 | 37 |
| 4 | 0–1 | 8 | 0 | repeat | 8–15 | 3 | 0 | repeat | 58 | 32 |
| 5 | 0–1 | 19 | 0 | advance | 8–15 | 7 | 0 | repeat | 57 | 38 |
| 6 | 2–3 | 6 | 0 | repeat | 8–15 | 15 | 1 | advance | 54 | 34 |
| 7 | 2–3 | 13 | 0 | advance | 16–31 | 2 | 0 | repeat | 59 | 25 |
| 8 | 4–7 | 1 | 0 | repeat | 16–31 | 6 | 1 | repeat | 53 | 26 |
| 9 | 4–7 | 3 | 0 | repeat | 16–31 | 16 | 0 | advance | 59 | 31 |
| 10 | 4–7 | 8 | 0 | repeat | 32–63 | 3 | 0 | repeat | 54 | 34 |
| 11 | 4–7 | 37 | 0 | advance | 32–63 | 2 | 0 | repeat | 54 | 22 |
| 12 | 8–15 | 17 | 0 | advance | 32–63 | 8 | 0 | repeat | 50 | 14 |
| 13 | 16–31 | 2 | 0 | repeat | 32–63 | 10 | 1 | advance | 58 | 23 |
| 14 | 16–31 | 0 | 0 | repeat | 64–127 | 1 | 0 | repeat | 61 | 25 |
| 15 | 16–31 | 1 | 0 | repeat | 64–127 | 0 | 0 | repeat | 63 | 28 |
| 16 | 16–31 | 4 | 0 | repeat | 64–127 | 1 | 0 | repeat | 54 | 36 |
| 17 | 16–31 | 2 | 0 | repeat | 64–127 | 0 | 0 | repeat | 66 | 23 |
| 18 | 16–31 | 4 | 0 | repeat | 64–127 | 4 | 0 | repeat | 53 | 35 |
| 19 | 16–31 | 15 | 0 | advance | 64–127 | 2 | 0 | repeat | 57 | 29 |
| 20 | 32–63 | 4 | 0 | repeat | 64–127 | 6 | 0 | repeat | 60 | 20 |
| 21 | 32–63 | 4 | 1 | repeat | 64–127 | 6 | 1 | repeat | 57 | 25 |
| 22 | 32–63 | 15 | 2 | advance | 64–127 | 5 | 0 | repeat | 56 | 20 |
| 23 | 64–127 | 0 | 4 | repeat | 64–127 | 5 | 2 | repeat | 53 | 19 |
| 24 | 64–127 | 7 | 3 | advance | 64–127 | 2 | 3 | repeat | 61 | 19 |
| 25 | Standard | 0 | 12 | full | 64–127 | 2 | 5 | repeat | 50 | 27 |
| 26 | Standard | 0 | 24 | full | 64–127 | 6 | 1 | stall | 54 | 14 |

## How far the learner moved in training

Progress is the median maximum reduction in distance to the boundary. Gap is the median maximum separation from the opponent. Reaching 12 tiles is recorded separately from a successful logout. The last two columns give the deepest start with a verified boundary crossing. These measurements are computed from recorded positions after training. [Analysis](v15_parallel_analysis.py) · [Breakdown](v15-parallel/movement.json)

| Venue | Depth | Starts | Progress | Gap | Reached 12 | Exits | Logouts | Deepest | Deepest vs v14 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Arena | 0–1 | 480 | 0.0 | 3.0 | 0 | 34 | 0 | 1 | 0 |
| Arena | 2–3 | 192 | 0.0 | 3.0 | 0 | 19 | 0 | 3 | — |
| Arena | 4–7 | 384 | 3.0 | 3.0 | 0 | 49 | 0 | 7 | 4 |
| Arena | 8–15 | 96 | 7.0 | 3.0 | 0 | 17 | 0 | 15 | 8 |
| Arena | 16–31 | 672 | 8.0 | 3.0 | 4 | 28 | 0 | 30 | — |
| Arena | 32–63 | 288 | 23.0 | 4.0 | 6 | 23 | 3 | 63 | — |
| Arena | 64–127 | 192 | 35.5 | 5.0 | 12 | 7 | 7 | 102 | — |
| Arena | Standard | 192 | 35.5 | 6.0 | 47 | 0 | 36 | — | — |
| Browser | 0–1 | 96 | 0.0 | 3.0 | 5 | 13 | 0 | 1 | 0 |
| Browser | 2–3 | 96 | 0.0 | 3.0 | 0 | 10 | 0 | 3 | 2 |
| Browser | 4–7 | 96 | 0.0 | 3.0 | 4 | 9 | 1 | 6 | 5 |
| Browser | 8–15 | 288 | 2.0 | 3.0 | 6 | 25 | 1 | 15 | 11 |
| Browser | 16–31 | 288 | 7.0 | 3.0 | 13 | 24 | 1 | 30 | 30 |
| Browser | 32–63 | 384 | 11.0 | 3.0 | 22 | 23 | 1 | 62 | 60 |
| Browser | 64–127 | 1248 | 20.0 | 5.0 | 106 | 40 | 12 | 127 | 127 |

## Equal-budget transfer test

Both schedules use update 18, the last shared update number, in this separate test. Each checkpoint faces identical opponents on 96 Escape starts per venue and distance, including 32 against v14. Forty-eight fresh seeds are reused across bands. The table counts verified exits and logouts in 2,688 local fights. Distances outside a model’s training range are included. The Referee separately measures every new checkpoint and the pooled run’s final checkpoint at standard distances. [Probe](v15_parallel_depth.py) · [Results](v15-parallel/depth.json) · [Starts](v15-parallel/depth.json.gz) · [Referee](V15-PARALLEL-REFEREE.md)

| Venue | Depth | Pooled / 96 | Separate / 96 | Pooled vs v14 / 32 | Separate vs v14 / 32 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arena | 0–1 | 53 | 90 | 6 | 26 |
| Arena | 2–3 | 16 | 85 | 0 | 21 |
| Arena | 4–7 | 4 | 82 | 0 | 18 |
| Arena | 8–15 | 0 | 64 | 0 | 11 |
| Arena | 16–31 | 0 | 21 | 0 | 0 |
| Arena | 32–63 | 0 | 1 | 0 | 0 |
| Arena | 64–127 | 0 | 0 | 0 | 0 |
| Browser | 0–1 | 83 | 93 | 24 | 31 |
| Browser | 2–3 | 57 | 90 | 12 | 28 |
| Browser | 4–7 | 45 | 84 | 12 | 25 |
| Browser | 8–15 | 25 | 72 | 8 | 16 |
| Browser | 16–31 | 5 | 42 | 2 | 11 |
| Browser | 32–63 | 2 | 13 | 0 | 4 |
| Browser | 64–127 | 2 | 7 | 0 | 2 |

## Reproduction

Run from this directory with the same [local simulation setup](README.md). The Referee reads the committed training bank by default. Its no-argument command verifies the saved results. Use the full run command below to resimulate every panel. [Trainer](v15_parallel.py) · [Matched depth test](v15_parallel_depth.py) · [Referee](v15_parallel_referee.py)

```bash
export OPENBLAS_NUM_THREADS=1
scratch=$(mktemp -d)
python3 v15_parallel.py "$scratch/train" --jobs 2 --output "$scratch/results"
python3 v15_parallel_analysis.py "$scratch/train" --source "$scratch/results" --output "$scratch/results/movement.json"
for f in model.json training.json starts.json.gz movement.json
do
  cmp "v15-parallel/$f" "$scratch/results/$f" || exit 1
done
python3 v15_parallel_depth.py "$scratch/probe" --output "$scratch/results"
python3 -m unittest test_v15_parallel test_v15_parallel_referee
python3 v15_parallel_referee.py
python3 v15_parallel_referee.py --run "$scratch/ref" --output "$scratch/check"
```
