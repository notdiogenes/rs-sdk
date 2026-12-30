# Project Zero · Persistent opponents against Timed v12

See the [single-mode training study](ZERO-SPECIALIST.md) for a fresh comparison of Escape-only, Deathmatch-only and joint training.

**The population did not prevent the Escape regression.** At 4× both training methods won 215 of 1,280 Escape starts. The population model won 27 more Deathmatches at that budget. Neither budget showed a clear improvement over its same-budget control on any of the three registered measures. [Referee scores](zero-population/referee/scores.csv) · [Adjusted differences](zero-population/referee/family.csv)

## Fresh local results

| Checkpoint | Fights per learner | Escape wins | Deathmatch wins | Combined wins | Win rate |
|---|---:|---:|---:|---:|---:|
| Plain 1× | 7,680 | 441/1,280 | 491/1,280 | 932/2,560 | 36.41% |
| Original 2× | 15,360 | 409/1,280 | 560/1,280 | 969/2,560 | 37.85% |
| Population 2× | 15,360 | 400/1,280 | 561/1,280 | 961/2,560 | 37.54% |
| Original 4× | 30,720 | 215/1,280 | 588/1,280 | 803/2,560 | 31.37% |
| Population 4× | 30,720 | 215/1,280 | 615/1,280 | 830/2,560 | 32.42% |
| v12 mirror | — | 127/256 | 128/256 | 255/512 | 49.80% |

The Referee ran **13,312 starts**, 1,331,505 ticks and zero timeouts at safety 50. It retested the [original checkpoints](ZERO-BUDGET.md) alongside the new ones on the same 256 fresh seeds, with both seats at levels 30 and 22. The historical 4× worker stopped during local memory pressure before any completed result was saved. The retry reused the same schedule. Each scheduled start occurs once in the scored ledger. [Design and hashes](zero-population/referee/study.json) · [Start ledger](zero-population/referee/starts.csv.gz) · [Fixture validation](zero_population_referee.py)

Of the 215 Escape wins for each 4× method, **67** came on the same seed, seat and replica. Each method won 148 starts that the other missed. Every population replica lost Escape wins from 2× to 4×. [Start ledger](zero-population/referee/starts.csv.gz) · [By replica](zero-population/referee/scores.csv)

## Paired changes

Escape score awards one point for a win and 0.8 for survival. The other columns are percentage-point changes in win rate. Brackets show 95% familywise intervals across all 15 comparisons, using 50,000 paired seed draws within block, mode and level. Each draw keeps both seats and all five replicas together. [Registered rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8224945284) · [Adjusted results](zero-population/referee/family.csv) · [Separate pointwise results](zero-population/referee/paired.csv)

| Population checkpoint vs reference | Escape score | Deathmatch win rate | Combined win rate |
|---|---:|---:|---:|
| 2× vs original 2× | −0.010 [−0.090, +0.069] | +0.08 [−4.38, +4.45] | −0.31 [−3.42, +2.81] |
| 4× vs original 4× | −0.001 [−0.066, +0.064] | +2.11 [−2.73, +6.88] | +1.05 [−1.99, +4.06] |
| 2× vs Plain 1× | −0.057 [−0.153, +0.039] | +5.47 [+0.55, +10.47] | +1.13 [−2.50, +4.80] |
| 4× vs Plain 1× | −0.321 [−0.412, −0.229] | +9.69 [+3.59, +15.86] | −3.98 [−7.96, 0.00] |
| 4× vs population 2× | −0.264 [−0.367, −0.163] | +4.22 [−1.48, +9.77] | −5.12 [−9.06, −1.21] |

Both population checkpoints improved Deathmatch win rate over Plain. The 4× checkpoint also lost Escape score against Plain and 2×. No comparison cleared the requirement for positive adjusted lower bounds in both modes. The combined interval for 4× versus Plain touches zero. [Familywise comparisons](zero-population/referee/family.csv)

## What the Referee observed in Escape

Against v12, the share of incoming spells protected fell from **22.54%** at 1× to **14.85%** at population 2× and **4.54%** at population 4×. Attacks per minute fell from **31.30** to **28.99** to **21.99**. Original 4× recorded **4.27%** protection and **21.91** attacks per minute. These are descriptive observations. The experiment varied the opponent population as a whole and did not isolate individual combat decisions. [Scores by replica and mode](zero-population/referee/scores.csv) · [Incoming attack counts](ice_duel_referee.py) · [Design](zero_population_referee.py)

## What changed during training

The five models completed **115,200 additional starts** over 10,586,093 ticks. Nine starts reached the 256-tick limit and scored zero. All eligible frozen opponents appeared in every window, including all 35 founders. The founders supplied 5,764 of the final 19,200 starts across both modes. [Training records and counts](zero-population/training.json) · [Timeout rule](../../../server/engine/tools/lockstep/zero-train.ts)

Each row covers the preceding 9,600 Escape training starts across the five learners. Incoming magic is the share of incoming attack rolls, including misses. Protection is the fraction of rolls of that style that were protected. These are training observations. The [opponent sampler](zero_population.py) does not read these counts. [Exposure by mode and source](zero-population/exposure.csv) · [Computation](zero_population_exposure.py)

| Through | Frozen opponents used | Incoming magic, original | Incoming magic, population | Magic protected, population | Melee protected, population |
|---:|---:|---:|---:|---:|---:|
| 11,520 | 35 | 4.10% | 11.05% | 16.75% | 90.75% |
| 15,360 | 40 | 2.90% | 8.82% | 13.30% | 94.64% |
| 19,200 | 45 | 2.04% | 7.67% | 9.87% | 96.35% |
| 23,040 | 50 | 1.42% | 7.22% | 8.11% | 97.11% |
| 26,880 | 55 | 1.30% | 6.80% | 6.84% | 97.80% |
| 30,720 | 60 | 1.19% | 6.53% | 5.82% | 98.02% |

The last window contained **13,239** incoming magic rolls, up from **2,591** in the original run. The coverage quarter supplied **9,950** of them. Magic accounted for 25.06% of attacks in coverage, 3.46% in challenge, 1.25% against peers and 1.37% against current self. The models protected 5.82% of incoming magic versus 10.58% originally. Melee protection was 98.02% versus 98.27%. [Training exposure](zero-population/exposure.csv)

## Training design

All five learners resumed their [7,680-fight Plain states](zero-prayer/training.json). Each used its original training seeds, eight-fight updates, terminal reward, observation and action spaces, and measurement-only prayer logging. The branch changed opponent selection. It added no demonstrations, scripted tactics, action targets, or bonuses. Timed v12 never entered the continuation pool. [Registered plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8224945284) · [Engine](../../../server/engine/tools/lockstep/zero-train.ts) · [Training driver](zero_population.py)

The [pool](zero-population/training.json) started with five networks from each of seven cohorts. These were the [pure, evolution and imitation pilots](ZERO.md), the [demonstration-only, 3,072 and 5,376 checkpoints](zero_followup.py), and [Plain at 7,680](zero_prayer.py). Every 3,840 fights per learner, the trainer froze all five current networks and retained every older entry. The final five are available for future training. They did not participate as frozen opponents in their own window. [Snapshot verification](zero_population.py)

Each 32-start cycle shuffled four eight-fight updates. Each update included Escape and Deathmatch at levels 30 and 22, with the same opponent on both sides of each seed. The trainer used each of the following sources for 28,800 starts. [Pair schedule](zero_population.py) · [Fixtures](project_zero.py)

| Source | Selection |
|---|---|
| Self | Current learner |
| Peer | Each of the four other learners at the latest freeze |
| Coverage | Each of eight behavior groups once per 64 starts, with a uniform draw inside the group |
| Challenge | Frozen opponents weighted by the square of their smoothed score shortfall for this learner |

The [probe](zero_population_probe.ts) ran every network on the same [64 recorded Plain starts](zero-population/probes.json.gz), resetting memory for each fight. Each fingerprint contains the mean probabilities for all 21 outputs per fight, rounded to 0.0001. The first representative minimizes total absolute distance. Each next representative maximizes distance to the nearest existing representative. Each network joins its nearest group. [Clustering](zero_population.py) · [Network](../../../server/engine/tools/lockstep/zero-net.ts)

Challenge weights use `((2 + sum(1 - score)) / (4 + starts))²` over that learner's previous starts against each frozen opponent. The driver updates the counts every 768 fights. It excludes current self-play and all Referee results. The two training arms use the same seeds and score definition. Sharing frozen opponents connects the five new training histories. The adjusted intervals describe uncertainty over fresh seeds for these fixed models. [Sampling and replay](zero_population.py) · [Original continuation](zero_budget.py) · [Referee](zero_population_referee.py)

## Reproduction

Use the [pilot environment](ZERO.md) with Bun, Python and NumPy. From the repository root, verify the archived evidence without playing new games. The trainer checks the fingerprints, reconstructs opponent choices from earlier training results, checks each recorded fight and verifies the saved models against the training history. [Verifier](zero_population.py) · [Referee checks](test_zero_population_referee.py)

```sh
set -e
(cd server/engine && bun test test/pvp-duel.test.ts test/zero*.test.ts)
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_population.py
python3 zero_population_exposure.py
python3 zero_population_referee.py
python3 -m unittest test_zero_population test_zero_population_referee
```

To run the study again from that directory, use a fresh scratch directory. Pass `--states` to the [trainer](zero_population.py) to reuse the original Plain chunk directory. Otherwise it reconstructs the parents. Reuse the scratch directory for interrupted batches. Run training and the Referee sequentially to limit peak memory. [Local schedule](zero_population_referee.py)

```sh
out=$(mktemp -d)
python3 zero_population.py --run "$out" --jobs 5
python3 zero_population_exposure.py --write "$out/zero-population"
python3 zero_population_referee.py --models "$out/zero-population" --run "$out/holdout" --jobs 5
```

[restore()](zero_population.py) reads the five [30,720-fight states](zero-population), all 65 frozen policies, the next behavior groups and each learner's cumulative counts and score shortfalls. The five newest entries start with zero observations. [State and pool hashes](zero-population/training.json)
