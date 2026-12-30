# Project Zero · first recurrent self-play comparison

[Project Zero follow-up · does more self-play improve imitation?](ZERO-FOLLOWUP.md)

**Keep Timed v12 in Fleet Desk.** Imitation won the most fights among the three challengers in both independent blocks. It won 65 of 512 in Escape and 72 of 512 in Deathmatch. Every challenger finished below the v12 mirror in every setting. This pilot measures early learning on one loadout. It leaves the performance ceiling and transfer to other opponents open. [Study record](zero/referee/study.json) · [Scores](zero/referee/scores.csv) · [Paired comparisons](zero/referee/paired.csv)

## Independent Referee

The [Referee](zero_referee.py) played the finalists against the released [v12](TIMED-CLOSE.md) at safety 50 with matching Ancient staves, Ancient Magicks and two sharks. Each setting used two blocks of 64 fresh seeds, both seats and a v12 mirror. The 4,096 starts covered 512 seeds, 376,652 ticks and zero timeouts. All four arms played identical schedules. The mirror measures v12 against itself. Mutual knockouts give neither fighter a win. [Per-start records](zero/referee/starts.csv.gz)

| Fighter vs v12 | Escape 22 | Escape 30 | Deathmatch 22 | Deathmatch 30 | Escape wins | Deathmatch wins |
|---|---:|---:|---:|---:|---:|---:|
| [Pure self-play](zero/pure.json) | 22/256 | 24/256 | 29/256 | 30/256 | 8.98% | 11.52% |
| [Imitation + RL](zero/imitation.json) | 32/256 | 33/256 | 32/256 | 40/256 | 12.70% | 14.06% |
| [Evolution + RL](zero/evolution.json) | 5/256 | 6/256 | 7/256 | 8/256 | 2.15% | 2.93% |
| [Timed mirror](timed-close/policies.json) | 126/256 | 127/256 | 125/256 | 128/256 | 49.41% | 49.41% |

Imitation gained 3.71 percentage points over pure self-play in Escape (95% paired interval +0.20 to +7.42). The Deathmatch difference of +2.54 points remained uncertain (−1.76 to +6.64). The Referee resamples complete seeds 5,000 times within each level and block. These pointwise intervals describe the selected checkpoints. They exclude variation from retraining and selection. [Intervals](zero/referee/paired.csv#L1-L13)

## Where the finalists lost ground

Deathmatch aggregates across 512 starts per fighter. Cooldown coverage measures ticks covered by attack cooldowns. Incoming magic protected is the share of the opponent's spell rolls that met matching protection. Remaining HP includes unused sharks at 20 HP each. [Combat metrics](zero/referee/scores.csv#L6-L9) · [Definitions](DM-PRESSURE.md#reading-the-measurements)

| Fighter | DPS out / in | Attacks/min | Cooldown coverage | Incoming magic protected | Remaining HP advantage |
|---|---:|---:|---:|---:|---:|
| Pure | 2.26 / 3.23 | 28.83 | 81.72% | 7.97% | −48.90 |
| Imitation | 2.32 / 3.28 | 26.65 | 77.44% | 13.35% | −39.86 |
| Evolution | 2.25 / 4.17 | 29.25 | 80.33% | 14.50% | −70.54 |
| Timed mirror | 2.96 / 2.96 | 31.10 | 91.48% | 33.89% | 0 |

The next comparison should freeze the imitation model immediately before self-play and compare it with its RL successor on new paired seeds. This pilot has no teacher-only control, so it cannot attribute the finalist's results to the demonstration phase or the subsequent RL updates. No loadout transfer, tactical discovery or live qualification is claimed.

## Training budget

The [local throughput test](zero/throughput.json) ran before the comparison. It includes process startup, simulation and updates. One worker trained for 128 starts in 12.37 seconds (10.35 fights/s). Six simultaneous workers trained for 768 starts in 18.12 seconds (42.37 fights/s, 4,963 ticks/s). The parallel repeat of the single-worker schedule reproduced all rows, history and final weights. This is a short pure self-play benchmark. A million fights at the measured aggregate rate would take about 6.6 hours before validation.

The [announced pilot](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8221513457) used eight workers to train three methods in parallel, five initializations per method, and a fixed budget of 1,024 starts per initialization. Each group of eight starts covers Escape and Deathmatch at 22 and 30 in both seats. Two seats share a game seed. A self-play mirror can replay the same fight from the other learner's perspective. The counts below are scheduled starts. [Full training archive](zero/training.json.gz) · [Driver](project_zero.py)

| Method | Starts | Ticks | Updates | Training timeouts | Validation wins across all five runs |
|---|---:|---:|---:|---:|---:|
| Pure | 5,120 | 545,772 | 640 | 0 | 30/640 |
| Imitation | 5,120 | 587,480 | 1,120 | 2 | 58/640 |
| Evolution | 5,120 | 599,890 | 640 | 0 | 9/640 |

Each method received the same number of starts. Updates and ticks differ. The two imitation timeouts earned zero. The [selection table](zero/selection.json) and [validation starts](zero/validation.json.gz) cover another 1,920 fights against Timed. Each checkpoint played the same 128 starts. Minimize timeouts, then maximize the equal-weight mean of Deathmatch win fraction and Escape score divided by 1.8. Break ties by earlier initialization. The three finalists were training indices 0, 4 and 5.

## What the network controls

The [actor](../../../server/engine/tools/lockstep/zero.ts) sees 40 features derived from current and prior visible observations, the mode, starting level and its own previous orders. It sees no opponent identifier, private HP updates, server clocks, RNG state or reward. Each fight resets the [24-unit tanh recurrent network](../../../server/engine/tools/lockstep/zero-net.ts). Its seven categorical outputs select the primary order, movement, protection, offensive prayers, weapon, body and legs. It samples with a separate reproducible random stream shared across approaches for a given seed and seat.

Orders include waiting, attacking, Ice Barrage, eating, stepping onto the target or walking one cardinal tile. The adapter checks resources, meal spacing, line of sight, movement bounds and collision. It couples Barrage with the Ancient staff, pairs the two offensive prayers, and reserves one of the five user events for the primary order. Weapon and protection take priority if other switches exceed the remaining budget. The engine resolves cooldowns and queued inputs. Order counts include attempts that never turned into hits.

[Training](../../../server/engine/tools/lockstep/zero-train.ts) uses full-fight backpropagation through time and Adam. During RL, the policy gradient uses the terminal score minus a moving baseline by mode. Deathmatch rewards surviving wins. Escape rewards a win plus 0.8 for surviving, divided by 1.8. Training stops at 256 ticks with zero reward on timeout. Evaluation retains the normal 3,000-tick limit. DPS, meals and attack rates are diagnostics.

- **Pure** starts with random weights, plays itself and revisits archived champions.
- **Imitation** uses the first 256 starts to fit observed v12 orders, including auxiliary gear and prayers, with supervised updates every two fights. It resets the optimizer and removes the teacher for 768 RL starts.
- **Evolution** trains eight members over four generations of 32 learner starts per member. One member targets the current champion when possible. Ranking uses terminal returns. Selection preserves the top half and the most distinct remaining action distribution, then replaces other members with perturbed copies of the leader. Archived champions return as opponents.

All three update after eight RL starts. During validation and the Referee run the network is frozen. There is no fallback to Timed. The [Referee](zero_referee.py) checks the actor name and requires one decision per nonterminal tick.

## Reproduce locally

Use Python 3.12, NumPy, Bun 1.3.14 and the repository's lockfiles. From the repository root, audit the archived runs without starting any game.

```sh
export OPENBLAS_NUM_THREADS=1
(cd control/bench/pvp && python3 project_zero.py && python3 zero_referee.py)
(cd control/bench/pvp && python3 -m unittest test_project_zero test_zero_referee)
bun test server/engine/test/zero.test.ts
```

To repeat training and the Referee in new scratch directories, start from the repository root. Limit concurrent workers to fit local memory. The published run used six workers in the throughput probe, eight for training, four for validation and five for the Referee. The driver defaults to six for the first two stages. The new results stay under the temporary directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
bun install --frozen-lockfile --ignore-scripts
(cd server/engine && bun install --frozen-lockfile --ignore-scripts && bun run build)
cd control/bench/pvp
python3 project_zero.py --run "$out" --jobs 6
python3 zero_referee.py --models "$out/zero" --run "$out/holdout" --jobs 5
```

The [combat auditor](../../../server/engine/tools/lockstep/combat-audit.ts) resolves the packed Ancient spell names dynamically. This checkout assigns Ice Blitz and Ice Barrage [rows 48 and 52](../../../server/content/pack/dbrow.pack#L49-L53). The original audit expected 1541 and 1545 and stopped the first mirror run. The change is confined to observation of combat rolls.
