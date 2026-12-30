# Project Zero · how much does self-play add?

[Project Zero · prayer switching and the next 2,304 fights](ZERO-PRAYER.md)

**Keep Timed v12 in Fleet Desk. Project Zero is still climbing.** After 256 demonstrations and 5,376 self-play fights per model, the five models won **33.98% in Escape** and **35.78% in Deathmatch** against v12. The v12 mirror won 49.61% in each mode. Both equal increases in training delivered double-digit percentage point gains in each mode. [Latest scores](zero-followup/referee/long/scores.csv) · [Pilot](ZERO.md)

## Gains against the same opponent

Each row compares the same five models at different stages on one shared set of starts. Wins are out of 1,280 per stage and mode. The intervals cover the paired change in win rate in percentage points. [Independent Referee](zero_stage_referee.py)

| Self-play fights per model | Escape wins | Escape gain (95%) | Deathmatch wins | Deathmatch gain (95%) |
|---|---:|---:|---:|---:|
| [0 → 768](zero-followup/referee/paired.csv) | 102 → 135 | +2.58 [0.55, 4.53] | 70 → 133 | +4.92 [3.05, 6.88] |
| [768 → 3,072](zero-followup/referee/scale/paired.csv) | 141 → 308 | +13.05 [10.23, 15.94] | 124 → 327 | +15.86 [12.81, 18.91] |
| [3,072 → 5,376](zero-followup/referee/long/paired.csv) | 296 → 435 | +10.86 [7.50, 14.14] | 315 → 458 | +11.17 [7.89, 14.38] |

Escape score rose by 0.04578 [0.0092, 0.0816], 0.23672 [0.1867, 0.2889] and 0.19609 [0.1358, 0.2563] in sequence. Deathmatch score is the win fraction. In the final comparison all five models gained wins in both modes. For model 2 the intervals still included zero in both. [First](zero-followup/referee/paired.csv) · [Second](zero-followup/referee/scale/paired.csv) · [Third](zero-followup/referee/long/paired.csv)

**Where are we on the S-curve?** The last 2,304 fights per model produced a Deathmatch gain 4.69 percentage points smaller than the previous 2,304 (later minus earlier −4.69, 95% interval −9.14 to −0.23). Escape's difference was −2.19 points (−6.64 to +2.27). Deathmatch shows an early sign of slowing. Escape's pace is uncertain. Both modes still improved substantially, and these observations cannot locate a ceiling. [Difference of gains](zero-followup/curve.json) · [Calculation](zero_curve.py)

## Where v12 still leads

Deathmatch figures come from the last comparison. Damage per second is averaged over combat time. Cooldown coverage measures time spent under attack cooldown. Magic protection (`rivalMagicProtectedPct`) is the share of incoming magic rolls met with matching protection. [Final scores](zero-followup/referee/long/scores.csv) · [Metric definitions](DM-PRESSURE.md#reading-the-measurements)

| Fighter | DPS out | DPS in | Cooldown coverage | Magic protection |
|---|---:|---:|---:|---:|
| 3,072 self-play | 2.67 | 3.29 | 83.40% | 13.50% |
| 5,376 self-play | 2.80 | 3.05 | 83.43% | 7.88% |
| v12 mirror | 2.98 | 2.98 | 91.31% | 35.06% |

The last extension raised protection against incoming melee from 64.91% to 76.78% while protection against incoming magic fell from 13.50% to 7.88%. I would next compare the same training schedule with a branch that rehearses prayer switching against spell-heavy opponents. This study measures both changes but does not establish what caused them. [Scores](zero-followup/referee/long/scores.csv) · [Attack direction](ice_duel_referee.py#L20-L50)

## What the Referee compared

The [plan on #235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8221888108) required a positive lower bound on the paired 95% score interval in both modes to extend self-play. The first comparison met it. The second also met it. We added the third comparison to measure another 2,304 fights per model. The change in gains is exploratory. [First comparison](zero-followup/referee/paired.csv) · [First extension](zero-followup/referee/scale/paired.csv) · [Second extension](zero-followup/referee/long/paired.csv)

Each model started from the same 256 demonstrations as its [pilot counterpart](zero/training.json.gz). All five initializations stayed in the study. Each comparison used fresh seeds, so a shared checkpoint can have different win counts across comparisons. Each panel had two blocks, levels 22 and 30, both modes, 32 seeds per setting per block, and both seats. The opponent and the mirror used [Timed v12](timed-close/policies.json) at safety 50 with Ancient staves and two sharks. [Fixtures](zero_stage_referee.py) · [Pilot setup](ZERO.md)

The three panels covered 16,896 starts and 1,623,070 ticks without a timeout. The checks compare 768 pairs of mirror fights after reversing seats. [Panel 1](zero-followup/referee/study.json) · [Panel 2](zero-followup/referee/scale/study.json) · [Panel 3](zero-followup/referee/long/study.json)

The Referee scores Escape as a win plus 0.8 for surviving. Deathmatch requires a surviving knockout. A mutual knockout awards neither fighter a win. Intervals are pointwise, with 5,000 seed resamples within each block, level and mode. Both seats and all five fixed replicas stay together. They describe these models on this loadout. Variation from retraining, choosing the method, and deciding to extend it remains unmeasured. [Scoring](ice_duel_referee.py) · [Pairing](zero_stage_referee.py)

## Training and replay checks

The [driver](zero_followup.py) recovered the [five pre-RL models](zero-followup/before.json.gz) by replaying 5,120 pilot starts and checking every fight, generation history and final weight. Splitting the demonstration phase at 128 starts reproduced all five prefixes. One full 1,792-start replay matched the interrupted run through its first extension, including every row and the entire saved state. [League](../../../server/engine/tools/lockstep/zero-train.ts) · [Optimizer](../../../server/engine/tools/lockstep/zero-net.ts) · [Tests](../../../server/engine/test/zero.test.ts)

Both extensions ran five learners in parallel. Each completed six batches of 768 fights, adding 23,040 starts over 2,262,269 ticks with zero timeouts. The [manifest](zero-followup/training.json) links the [3,072](zero-followup/scaled.json.gz) and [5,376](zero-followup/long.json.gz) weights to the [per-fight records](zero-followup/extensions.json.gz). The total across the five imitation runs, including their original demonstrations and self-play, was 28,160 training starts. The million-fight figure in the [pilot throughput estimate](ZERO.md) remains a projection.

Reusing the scratch directory after an interrupted extension checks and reuses completed batches. Local files preserve Adam moments, reward baselines, archived opponents and random draw counts. Only weights, training records and hashes go into the repository. Use a fresh output directory for a new study once Referee results exist. [Continuation code](zero_followup.py)

## How to reproduce the study

From the repository root, use the [pilot setup](ZERO.md) with the built local engine, Python and NumPy. The default commands verify the saved evidence. They do not train or play new fights. [Training driver](zero_followup.py) · [Referee](zero_stage_referee.py) · [Curve comparison](zero_curve.py)

```sh
set -e
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_followup.py
python3 zero_stage_referee.py
python3 zero_stage_referee.py --scale-against after
python3 zero_stage_referee.py --scale-against scaled
python3 zero_curve.py
python3 -m unittest test_project_zero test_zero_referee test_zero_followup test_zero_stage_referee
```

To retrain and evaluate locally in a new directory, stay in the same working directory and run the following commands. These reproduce the schedules, so the resulting fights count as replays. [Study protocol](zero_stage_referee.py)

```sh
set -e
out=$(mktemp -d)
models="$out/zero-followup"
python3 zero_followup.py --run "$out" --jobs 5
python3 zero_stage_referee.py --models "$models" --run "$out/first" --jobs 5
python3 zero_stage_referee.py --models "$models" --run "$out/second" --scale-against after --jobs 5
python3 zero_stage_referee.py --models "$models" --run "$out/third" --scale-against scaled --jobs 5
python3 zero_curve.py --models "$models" --write
```
