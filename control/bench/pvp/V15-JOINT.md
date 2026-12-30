# v15 · Unified training from Expanding Starts

[Independent local Referee](V15-JOINT-REFEREE.md) · [Training ledger](v15-joint/training.json) · [Frozen candidates](v15-joint/model.json) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

The four studies start with the selected [Expanding Starts](V15-FOUR.md) checkpoint. Each candidate uses one vector for both environments and all objectives. The [research adapter](../../../server/webclient/src/bot/joint-candidate.ts) requires an explicit sampling seed. It does not change the production defaults. [Trainer](v15_joint.py)

## Four local workstreams

- **v15 · Sampled Starts** keeps the Expanding Starts weights frozen and varies only the sampling temperature. Greedy play is the temperature-zero control. The highest scoring positive temperature advances. [Initialization and selection](v15_joint.py)
- **v15 · Full Distance** continues joint training as randomized starts extend to full Wilderness depth. The update uses the terminal score relative to the other starts in the same cell and venue. [Update](v15_joint.py) · [Gradient](v15_four.py)
- **v15 · Balanced Updates** computes separate gradients for Escape and Deathmatch. Within each of 15 output rows, if the gradients oppose one another, each loses its component along the other before averaging. A second learner, **v15 · Mean Update**, simply averages the two gradients. Both use the same openings and policy random streams. The Referee compares the two learners at the update chosen for Balanced Updates. [Projection and training](v15_joint.py) · [Independent selection](v15_joint_referee.py)
- **v15 · Paired Paths** replays each opening up to decision 6, 12, 18 or 24, then switches the policy random stream in the second copy. Identical prefixes and matching observations at the fork are checked before the difference in terminal returns weights the remaining sequences. [Replay checks](v15_four.py) · [Matched decisions](v15-joint/branches.json)

All learning runs use the same terminal score. Escape gives half credit for survival and half for a verified disengagement. Deathmatch rewards a sole knockout. A timeout scores zero. No action, particular spell, movement direction, route or intermediate position earns credit. The prior equipment and support preferences are frozen. [Scoring](tide_study.py) · [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Parameter layout](v15_four.py)

## Training and validation

Across four updates, the three learning studies each ran 384 starts per update, for 4,608 exploratory starts overall. Full Distance used 24 seeds per cell. The other two studies used 12 seeds per cell with two learners or branches. Arena kept its standard kit. Browser rotated through eight randomized equipment groups. Both seats and all three opposing policies were represented. The training limit remained 320 Wilderness ticks. [Training records](v15-joint/starts.json.gz) · [Design](v15_joint.py) · [Kits](browser_qualifier.py) · [Simulator](../../../server/engine/tools/lockstep/pvp.ts)

The schedule below was fixed in advance. The first three rounds used standard openings for one quarter of Escape starts. Other openings used a uniformly sampled depth from zero to the listed limit, capped at the standard level's spawn depth. Round four used only standard starts. The selected second update of Full Distance therefore includes standard starts but precedes the all-standard round. [Schedule](v15_joint.py) · [Starting coordinates](../../../server/engine/tools/lockstep/gear.ts) · [Counts](v15-joint/training.json)

| Full Distance update | Maximum randomized depth | Standard disengagements | Total disengagements |
|---|---|---:|---:|
| 1 | 63 tiles | 13/48 | 105/192 |
| 2 | 127 tiles | 10/48 | 76/192 |
| 3 | 169 or 233 tiles | 13/48 | 81/192 |
| 4 | Standard only | 63/192 | 63/192 |

Each of 12 validation entries played the same 336 starts, including 48 settled browser Duels. Selection averages the two Escape, two Deathmatch and one Duel group means equally. These 4,032 starts used the standard 3,000-tick limit. The three learning studies use temperature 0.15 for validation and the Referee. The water-staff probe remains outside training and selection. [Selection](v15_joint.py) · [Development ledger](v15-joint/training.json) · [Referee](v15_joint_referee.py)

| Validation entry | Five-group mean | Disengaged / 144 | Timeouts / 336 |
|---|---:|---:|---:|
| Expanding Starts, greedy | 24.86% | 61 | 50 |
| Temperature 0.15 | 21.39% | 49 | 48 |
| **Sampled Starts, 0.40** | **27.08%** | 56 | 34 |
| Temperature 0.75 | 24.31% | 41 | 36 |
| **Full Distance, update 2** | **17.36%** | 54 | 79 |
| Full Distance, update 4 | 14.44% | 42 | 58 |
| Mean Update, update 2 | 14.31% | 43 | 69 |
| Balanced Updates, update 2 | 14.17% | 40 | 60 |
| Mean Update, update 4 | 16.11% | 50 | 78 |
| **Balanced Updates, update 4** | **21.11%** | 50 | 35 |
| **Paired Paths, update 2** | **23.61%** | 52 | 31 |
| Paired Paths, update 4 | 18.75% | 47 | 60 |

## How sensitive is the model to the objective?

At the first update, six of 15 output rows had opposing gradients. The adjusted learner encountered 6, 7, 7 and 7 conflicting rows over four updates. Only round one compares gradients at identical weights. From round two on, the policies can encounter different states even with matched openings. [Training ledger](v15-joint/training.json)

For a separate test, take one opening from each first-round control fight with a decision trace. Hold the legal menu, history, equipment and observation fixed. Change only the policy's mode input, average over all four latent codes using the learned code probabilities in each mode, and compare the distributions over the seven primary action families at temperature 0.15. [Procedure](v15_joint_modes.py) · [Inputs](../../../server/engine/tools/lockstep/v15.ts) · [Measurements](v15-joint/modes.json)

| Policy | Top family changed / 186 | Mean total variation | Escape walk probability | Deathmatch walk probability |
|---|---:|---:|---:|---:|
| Starting weights | 28 | 20.1% | 98.5% | 78.4% |
| Mean Update 2 | 2 | 2.5% | 99.9% | 97.3% |
| Balanced Updates 2 | 2 | 2.1% | 99.9% | 97.8% |
| Mean Update 4 | 0 | 0.6% | 100.0% | 99.4% |
| Balanced Updates 4 | 21 | 13.0% | 98.1% | 85.1% |

Total variation is half the sum of the absolute changes in action probabilities. By update four, the adjusted policy retained more sensitivity to the objective than the ordinary control. Movement still dominated both modes at these openings. This readout covers only the first decision and keeps legal options fixed, so it cannot measure the consequences of playing a different fight. [Mode probe](v15-joint/modes.json) · [Held-out matches](V15-JOINT-REFEREE.md)

## What changed after a fork?

Of 768 training pairs, 684 reached their scheduled fork and 159 ended with different scores. In 51 Escape pairs one branch disengaged and the other did not. Of those 51 pairs, 24 used standard starts. For each pair, compare the first six decisions after the fork or the shorter remaining sequence when it ends earlier. The following counts use 304 decisions per side. They describe associations across selected pairs and never enter the reward. [Branch records](v15-joint/branches.json) · [Comparison code](v15_joint_analysis.py) · [Training totals](v15-joint/training.json)

| Decision | Disengaged | Other branch |
|---|---:|---:|
| Walk | 134 | 153 |
| Immobilizing spell | 86 | 74 |
| Melee | 35 | 29 |
| Wait | 33 | 27 |
| Eat | 13 | 11 |
| Direct magic | 2 | 6 |
| Ranged | 1 | 4 |

## Reproduce locally

From this directory, follow the [local simulator setup](README.md) with Python and NumPy available. The first two commands verify existing records. The rest regenerate the outputs in scratch space. Use a new directory to rerun the engine. Reusing the same training directory replays parameter updates from the cached decisions. The independent Referee reads the tracked, frozen candidates. Compare the regenerated model with that file before benchmarking. [Trainer](v15_joint.py) · [Tests](test_v15_joint.py) · [Referee](v15_joint_referee.py)

```sh
set -e
python3 -m unittest test_v15_joint test_v15_joint_referee
python3 v15_joint_referee.py
scratch=$(mktemp -d)
python3 v15_joint.py "$scratch/train" --jobs 4 --output "$scratch/results"
python3 v15_joint_analysis.py "$scratch/train" --output "$scratch/results/branches.json"
python3 v15_joint_modes.py "$scratch/train" --output "$scratch/results"
for file in model.json training.json candidates.json branches.json modes.json starts.json.gz
do
    cmp "$scratch/results/$file" "v15-joint/$file"
done
python3 v15_joint_referee.py --run "$scratch/holdout" --output "$scratch/qualification" --jobs 2 --pools 3
```
