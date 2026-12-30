# Project Zero · did prayer practice win more fights?

[Project Zero · capacity, opponent diversity, exploration and credit assignment](ZERO-SYSTEMS.md)

**Keep Timed v12 in Fleet Desk and retain the 5,376-fight checkpoints as the research baseline.** Another 2,304 self-play fights per model produced no clear gain. Prayer practice improved magic protection and reduced melee protection. It did not meet the [predeclared requirement](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8222402730) for a new default. [Scores](zero-prayer/referee/scores.csv) · [Paired outcomes](zero-prayer/referee/paired.csv) · [Protection](zero-prayer/referee/protection.csv)

## Fresh fights against Timed v12

The Referee played 10,752 starts over 1,052,760 ticks without a timeout. Each model group used the same schedule. The baseline was remeasured on these seeds. Compare within this table, since the [previous study](ZERO-FOLLOWUP.md) used different seeds. [Study record](zero-prayer/referee/study.json) · [Win counts](zero-prayer/referee/scores.csv)

| Training condition | Escape wins | Deathmatch wins | Combined win rate |
|---|---:|---:|---:|
| 5,376 self-play fights | 483/1,280 | 491/1,280 | 38.05% |
| 7,680 · Plain | 468/1,280 | 490/1,280 | 37.42% |
| 7,680 · Drill | 489/1,280 | 485/1,280 | 38.05% |
| 7,680 · Prayer | 448/1,280 | 485/1,280 | 36.45% |
| v12 mirror | 123/256 | 126/256 | 48.63% |

**Where the curve flattened.** The [preceding 2,304-fight increase](zero-followup/referee/long/paired.csv) gained 11.02 percentage points overall. This equal increase with Plain yielded −0.63 points (95% interval −2.93 to +1.84). Three of five models won more fights, but model 4 fell from 215 to 181 wins in 512 starts. This supports a local plateau for this schedule. A general performance ceiling remains unknown. [Per-model comparisons](zero-prayer/referee/paired.csv)

**Primary comparison.** Relative to Plain, Prayer's combined win rate changed by −0.98 percentage points (−3.55 to +1.76). Its Escape score changed by −0.03063 (−0.0955 to +0.0370) and its Deathmatch win rate by −0.39 points (−3.83 to +3.20). Against Drill, Prayer had 41 fewer Escape wins and the same Deathmatch win count. All six pairwise comparisons had intervals containing zero on both mode scores. [Paired results](zero-prayer/referee/paired.csv)

## What changed in combat

The following figures measure protection against incoming rolls. Values in brackets are 95% intervals on percentage-point changes from Plain. [Raw counts and intervals](zero-prayer/referee/protection.csv)

| Incoming attacks | Plain | Drill | Prayer | Prayer minus Plain |
|---|---:|---:|---:|---:|
| Escape magic | 23.48% | 24.73% | 32.34% | +8.86 [7.50, 10.20] |
| Escape melee | 90.27% | 88.64% | 79.48% | −10.79 [−11.71, −9.91] |
| Deathmatch magic | 5.96% | 6.71% | 15.33% | +9.37 [8.59, 10.16] |
| Deathmatch melee | 79.89% | 77.57% | 74.95% | −4.94 [−5.91, −3.90] |

Against the same spell-heavy treatment, Prayer improved Deathmatch magic protection over Drill by 8.63 points [7.87, 9.41] and lost 2.62 points of melee protection [−3.56, −1.66]. In Escape, Prayer dealt 2.95 damage per second versus Drill's 2.80 and took 3.16 versus 2.92. [Protection](zero-prayer/referee/protection.csv) · [Combat metrics](zero-prayer/referee/scores.csv)

**Did the models switch?** On consecutive incoming Deathmatch rolls that changed from melee to magic, Plain protected against both attacks 290/4,626 times (6.27%), Prayer 950/6,232 times (15.24%) and the v12 mirror 726/1,617 times (44.90%). On the reverse transition the rates were 12.75%, 16.73% and 52.51%. These are descriptive rates. The attack mix differs between opponents. The [ledger](zero-prayer/incoming.json.gz) stores each start's attack order. Uppercase means protected, S denotes spells and M melee. The [checker](zero_switches.py) reconciles every count against the Referee. [Transitions](zero-prayer/switches.csv)

**Next experiment.** I would start again from 5,376 and compare ordinary self-play with practice limited to style changes. Track protection of both consecutive attacks alongside each mode's score. Keep v12 as the reference. The present run stops at 7,680 self-play fights per model. [Current evidence](zero-prayer/training.json)

## Experiment

We kept [all five starting models](zero-followup/training.json) and used matched seeds across three continuations. Each started with 256 demonstrations and 5,376 self-play fights. Each added 2,304 fights, with one quarter against archived opponents and the rest against the current policy. The arms shared the initial optimizer, reward baselines and random draw position. The models and their archives then evolved independently. [Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8222402730) · [Training records](zero-prayer/extensions.json.gz)

| Branch | Archived opponent | Additional training signal |
|---|---|---|
| [Plain](zero-prayer/plain.json.gz) | Original policy | None |
| [Drill](zero-prayer/drill.json.gz) | Stronger preference for legal Ice Barrage | None |
| [Prayer](zero-prayer/prayer.json.gz) | Same casting adjustment as Drill | Learn matching protection after combat |

The [casting adjustment](../../../server/engine/tools/lockstep/zero-net.ts) adds 4 to a copy of the archived opponent's cast logit. The [actor](../../../server/engine/tools/lockstep/zero.ts) still masks illegal casts. In a separate 64-fight [calibration](zero-prayer/calibration.json), archived rivals cast 34 times in Plain, 282 in Drill and 273 in Prayer. Recording combat alone reproduced all ordinary training rows and the complete resulting state. [Calibration checks](zero_prayer.py)

Across the full experiment, archived opponents made 4,683 magic attacks in Plain, 44,174 in Drill and 41,630 in Prayer. Altogether the three arms played 34,560 new starts over 3,269,501 ticks with zero timeouts. [Counts and hashes](zero-prayer/training.json)

The [trainer](../../../server/engine/tools/lockstep/zero-train.ts) uses the incoming roll on the decision immediately before each world cycle. After a fight ends, an eligible spell labels Protect from Magic and an eligible melee attack labels Protect from Melee. Misses count. Decisions with no prayer points receive no label. The auxiliary log likelihood has weight 0.25. It updates the protection head and shared recurrent state. Fighter observations, action masks and terminal scores remain unchanged. [Roll timing](../../../server/engine/tools/lockstep/pvp.ts) · [Gradient](../../../server/engine/tools/lockstep/zero-net.ts) · [Tests](../../../server/engine/test/zero.test.ts)

## Referee and uncertainty

The [Referee](zero_prayer_referee.py) tested 20 frozen checkpoints and a v12 mirror on the same 256 fresh seeds. Each of two blocks included 32 seeds per mode and level, both seats, safety 50, levels 22 and 30, Ancient staves and two sharks. Each branch had 1,280 starts per mode. The mirror had 256. Escape scores a win plus 0.8 for survival. Deathmatch scores a surviving knockout. [Design and weights](zero-prayer/referee/study.json) · [All starts](zero-prayer/referee/starts.csv.gz) · [Scoring](zero_stage_referee.py)

Intervals are pointwise 95% ranges from 5,000 bootstrap draws of whole seeds within block, level and mode. Each draw preserves both seats and all five fixed replicas. For protection rates the Referee divides the sum of protected rolls by the sum of incoming rolls in each draw. The intervals describe these models on this loadout. They exclude retraining variability. [Paired outcomes](zero-prayer/referee/paired.csv) · [Protection comparisons](zero-prayer/referee/protection.csv)

## Reproduction

Use the [local pilot setup](ZERO.md). From the repository root these commands verify the saved study. [Training driver](zero_prayer.py) · [Referee](zero_prayer_referee.py) · [Style transitions](zero_switches.py)

```sh
set -e
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_prayer.py
python3 zero_prayer_referee.py
python3 zero_switches.py
python3 -m unittest test_zero_prayer test_zero_prayer_referee
```

To repeat training, stay in the same directory and run the following. The driver rebuilds the parent states from the pilot. Pass `--states` with the previous study's scratch chunks directory to reuse them. Resuming an interrupted run rechecks the saved batches. Replaying the same schedule supplies a reproducibility check. [State validation](zero_followup.py) · [Calibration](zero-prayer/calibration.json)

```sh
out=$(mktemp -d)
models="$out/zero-prayer"
python3 zero_prayer.py --run "$out" --jobs 5
python3 zero_prayer_referee.py --models "$models" --run "$out/holdout" --jobs 5
python3 zero_switches.py --models "$models" --run "$out/holdout"
```
