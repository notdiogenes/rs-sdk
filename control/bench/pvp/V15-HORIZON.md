# v16 · Four approaches to learning Escape

[Independent retention measurements](V15-HORIZON-REFEREE.md) · [Frozen checkpoints](v15-horizon/model.json) · [Training summary](v15-horizon/training.json) · [Per-fight outcomes](v15-horizon/starts.json.gz) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

Each local workstream starts from v16 · Sequence Combat at temperature 0.15. Each checkpoint uses one policy for Arena, browser, Deathmatch and Escape. The first 290 equipment and support coefficients stay fixed. Lasting Intent adds 56 coefficients initialized to zero. The Referee measures this untrained variant separately because it introduces an extra random choice. Production defaults remain unchanged. [Trainer](v15_horizon.py) · [Baseline](v15_retention.py) · [Referee](v15_horizon_referee.py)

## What the policies experienced

Four parallel runs each performed four updates of 384 starts. Each update includes 192 Escape and 192 Deathmatch starts split across levels 22 and 30, Arena and randomized browser kits, both seats and three opponents (v14, v16 Independent Combat and v16 Sequence Combat). The four runs share seeds at each update. Adaptive Starts changes Escape positions. Shared Experience also collects 768 demonstration starts. This gives 6,144 learner starts and 768 demonstration starts across 480 distinct seeds. [Training schedule](v15_horizon.py) · [Fixtures](v15_four.py) · [Manifest](v15-horizon/training.json)

Training uses the 320-tick Wilderness limit. The only reward is terminal. Escape gives half credit for survival and half for a verified disengagement. Deathmatch gives credit for a sole knockout. A timeout earns zero. No route, spell, movement direction, action frequency or intermediate distance is rewarded. Each update projects conflicting gradient components for the two objectives before averaging them. All four runs use a step size of 0.035. [Scoring](tide_study.py) · [Simulator](../../../server/engine/tools/lockstep/pvp.ts) · [Gradient projection](v15_joint.py) · [Updates](v15_horizon.py)

## Learning results before each update

The counts below describe the rollouts that produced each update. Evaluation uses the resulting checkpoints on separate seeds. Each entry counts verified disengagements per 192 Escape starts. Adaptive Starts uses short openings. All other workstreams use the standard positions. [Training summary](v15-horizon/training.json) · [Individual starts](v15-horizon/starts.json.gz)

| Study | Batch 1 | Batch 2 | Batch 3 | Batch 4 |
|---|---:|---:|---:|---:|
| Adaptive Starts | 31 | 15 | 18 | 21 |
| Lasting Intent | 0 | 0 | 0 | 0 |
| Future Value | 0 | 2 | 0 | 0 |
| Shared Experience | 0 | 1 | 0 | 0 |

The three standard-distance successes all used the same browser opening at level 22 against v16 Independent Combat (seed 4230022013). Future Value disengaged in both seats and Shared Experience in one. [Individual starts](v15-horizon/starts.json.gz)

### v16 · Adaptive Starts

Each new depth band excludes the easier depths. The learner advances only when at least 10% of the current batch disengage. The sequence of upper limits is 1, 3, 7, 15, 31, 63 and 127 tiles, followed by standard starts. The first batch ran at zero to one tile. The next three used two to three tiles. Only the last of those three cleared the advancement threshold. Four updates therefore gave no training at four tiles or farther. [Schedule](v15_horizon.py) · [Progression test](test_v15_horizon.py)


### v16 · Lasting Intent

At each six-decision boundary the new head uses the current observation and previous latent code to choose whether to continue or resample. Resampling can draw the same code. No code is assigned a human meaning. In Escape the learner explicitly retained its plan at 1,367/2,881 boundaries in the first batch and 1,776/2,682 in the last. The benchmark includes an untrained continuation head as a control. [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Recorded choices](v15-horizon/training.json) · [Tests](../../../server/engine/test/v15-sequence.test.ts)

### v16 · Future Value

A 32-unit hidden layer predicts terminal utility from each observation. The trainer fits a new network for each objective and fold, keeping both seats and venues of each seed together. It estimates each trajectory using the opposite fold and computes temporal differences with lambda 0.97. The value networks are training aids. The evaluated actor is a single policy. [Value fitting and credit](v15_horizon.py) · [Temporal differences](v15_sequence_train.py) · [Fold test](test_v15_horizon.py)

### v16 · Shared Experience

Sequence Combat and Expanding Starts play the same 384 demonstration openings each at temperature 0.15. The trainer keeps all full-return trajectories. Expanding Starts contributed all 58 verified disengagements and 29 Deathmatch wins. Sequence Combat contributed 97 Deathmatch wins. The student recomputes probabilities for the demonstrated actions on their recorded observations and combines this gradient with its own on-policy update. No human selects moves or labels tactics. [Replay implementation](v15_horizon.py) · [Counts](v15-horizon/training.json) · [Demonstrations](v15-horizon/starts.json.gz)


The following diagnostic reuses the 58 successful Escape and 126 winning Deathmatch demonstrations. On each recorded observation, including the demonstrated plan and history, it measures the probability assigned to the demonstrated primary action family, averaging decisions within a fight and then fights equally. It does not measure direction choice, plan choice, complete trajectory likelihood or generalization. [Computation](v15_horizon_replay.py) · [Measurements](v15-horizon/replay.json)

| Demonstrations | Sequence 0.15 | Update 1 | Update 2 | Update 3 | Update 4 |
|---|---:|---:|---:|---:|---:|
| Escape | 1.63% | 2.78% | 4.45% | 7.59% | 11.78% |
| Deathmatch | 71.09% | 70.59% | 70.06% | 68.45% | 66.91% |

## Short-distance transfer after training

With both policies frozen, a separate local check compared Sequence Combat and Adaptive Starts update 4 on paired openings in the final training band and the next untrained band. Each band uses 48 distinct seeds, both seats and both venues with the same seeds across bands. The development simulator retains its 320-tick cap and three-opponent rotation. These 768 extra starts did not affect training, checkpoint selection or independent qualification. [Probe](v15_horizon_depth.py) · [Breakdown](v15-horizon/depth.json) · [Per-start outcomes](v15-horizon/depth.json.gz)

| Distance | Sequence Combat | Adaptive Starts | Adaptive vs v14 in browser | Adaptive vs original v16 in browser | Adaptive vs Sequence in browser |
|---|---:|---:|---:|---:|---:|
| 2–3 tiles | 5/192 | 29/192 | 3/32 | 10/32 | 16/32 |
| 4–7 tiles | 4/192 | 20/192 | 2/32 | 7/32 | 11/32 |

Every success was a browser boundary crossing. Neither policy disengaged in Arena. At exactly seven tiles, the adaptive policy crossed twice in 48 starts, both against original v16. Sequence Combat never crossed from seven. The adaptive policy preserved all nine baseline exits across the two bands. The opponent breakdown and short starting distances limit what these results establish about full-distance Escape. [Paired starts](v15-horizon/depth.json.gz) · [Summary](v15-horizon/depth.json) · [Standard openings against v14](V15-HORIZON-REFEREE.md)

## Reproduction

From this directory, use the [local simulator setup](README.md) with NumPy installed. A new training directory runs the simulator. Reusing it replays cached traces after checking the schedule. Compare artifacts with the same Python, NumPy and compression versions. [Trainer](v15_horizon.py) · [Simulator batching](counterplay.py) · [Referee](v15_horizon_referee.py)

```sh
set -e
export OPENBLAS_NUM_THREADS=1
scratch=$(mktemp -d)
python3 v15_horizon.py "$scratch/train" --jobs 4 --output "$scratch/results"
python3 v15_horizon_replay.py "$scratch/train" --output "$scratch/results"
python3 v15_horizon_depth.py "$scratch/depth" --output "$scratch/results"
for file in model.json training.json starts.json.gz depth.json depth.json.gz replay.json
do
    cmp "v15-horizon/$file" "$scratch/results/$file"
done
python3 -m unittest test_v15_horizon test_v15_horizon_referee
python3 v15_horizon_referee.py
```
