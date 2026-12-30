# Project Zero · four changes to self-play

[Next study · doubling and quadrupling the self-play budget](ZERO-BUDGET.md)

**None of the four changes improved both modes enough to replace ordinary self-play.** Keep Timed v12 in Fleet Desk. Extra capacity produced the largest tradeoff. The wider network won 56 more Deathmatches but 139 fewer Escape fights than the matched control. Credit assignment led on combined wins by five fights out of 2,560. Its paired win-rate difference was +0.20 percentage points, with a pointwise 95% interval from −2.11 to +2.54. [Decision rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8222993843) · [Paired outcomes](zero-systems/referee/paired.csv)

## Fresh results against v12

The independent Referee recorded 15,872 starts over 1,582,137 ticks with no timeouts. The first two rows are frozen controls re-evaluated on the new seeds. Each learned group includes five models, with 1,280 starts in each mode. The v12 mirror has 256 starts per mode. [Scores by setting, model and block](zero-systems/referee/scores.csv) · [Study record](zero-systems/referee/study.json)

| Policy | Escape wins | Deathmatch wins | Combined win rate |
|---|---:|---:|---:|
| Original at 5,376 | 508 | 444 | 37.19% |
| Plain at 7,680 | 509 | 471 | 38.28% |
| Capacity | 370 | 527 | 35.04% |
| Opponent diversity | 495 | 466 | 37.54% |
| Exploration | 491 | 491 | 38.36% |
| Credit assignment | 498 | 487 | 38.48% |
| v12 mirror | 127/256 | 128/256 | 49.80% |

## What the changes bought

The [adjusted intervals](zero-systems/referee/family.csv) compare each branch with Plain. Escape includes survival credit, so the left column shows changes in score per start. Deathmatch scores a win as one and a loss as zero, so the right column uses percentage points of win rate. Brackets give simultaneous 95% intervals across all eight comparisons.

| Intervention | Escape score change | Deathmatch win-rate change |
|---|---:|---:|
| Capacity | −0.202 [−0.286, −0.116] | +4.38 [−0.86, +9.61] |
| Opponent diversity | −0.023 [−0.107, +0.060] | −0.39 [−4.92, +4.30] |
| Exploration | −0.032 [−0.128, +0.065] | +1.56 [−3.13, +6.33] |
| Credit assignment | −0.020 [−0.103, +0.065] | +1.25 [−3.20, +5.70] |

**Capacity warrants a separate Deathmatch test.** Four of five wider models gained Deathmatch wins. Both levels gained, with 14 extra wins at 22 and 42 at 30. The pointwise 95% interval was +0.55 to +8.20 points, but the adjusted interval includes zero. Four of five models lost Escape wins, with losses of 70 at 22 and 69 at 30. Escape damage per second fell from 2.79 to 2.49 while incoming damage per second changed from 2.83 to 2.82. [Paired results](zero-systems/referee/paired.csv) · [Combat metrics](zero-systems/referee/scores.csv)

**The other changes were inconclusive.** Diversity finished 43 wins behind Plain in the first block and 24 ahead in the second. Exploration gained two wins overall. Credit assignment's five-win advantage included one model gaining 31 and another losing 39. [Blocks and individual models](zero-systems/referee/paired.csv)

**Where the curve stands.** Plain gained 1.09 percentage points overall against the 5,376-fight starting models, with a pointwise interval of −1.02 to +3.16. The [previous study](ZERO-PRAYER.md) found −0.63 on different seeds. These tests show no clear improvement from this additional training budget. The result covers one choice of width, rival pool, temperature and value estimator. A general ceiling remains unknown. [Current estimate](zero-systems/referee/paired.csv)

## What changed in training

Each experiment started from the [same five recurrent policies](zero-followup/training.json) after 256 pilot demonstrations and 5,376 self-play fights. The experiment added no demonstrations, prayer labels, action preferences, combat rewards or changes to the 40 visible inputs and seven action heads. The policies retained the [existing legal-action masks](../../../server/engine/tools/lockstep/zero.ts). The terminal objective remained a surviving win for Deathmatch and (win + 0.8 × survival) / 1.8 for Escape. [Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8222993843) · [Training code](../../../server/engine/tools/lockstep/zero-train.ts)

Each of the four parallel experiments added 2,304 starts per model in three batches. Training seeds matched the [Plain continuation](zero-prayer/training.json) to permit paired comparisons. Each group of eight starts covers both seats in each mode and level. The first 64 training starts of model 0 were also replayed for calibration and do not add to the training budget. [Training records](zero-systems/extensions.json.gz) · [Calibration](zero-systems/calibration.json) · [Checks](zero_systems.py)

| Change | Single intervention from Plain |
|---|---|
| [Capacity](zero-systems/capacity.json.gz) | Expand the recurrent layer from 24 to 48 units (2,085 to 5,301 parameters). Retain old weights, biases and Adam moments. Initialize the new units' incoming weights randomly and their connections to old units and outputs at zero. This preserves initial action probabilities. |
| [Diversity](zero-systems/diversity.json.gz) | Keep 75% current self-play. For the 576 archive starts per model, sample uniformly from each of the other four lineages at 768, 3,072 and 5,376 self-play starts. This replaces the rolling archive with a frozen cross-lineage pool. |
| [Exploration](zero-systems/exploration.json.gz) | Set the learner's sampling temperature to 1.25, with the corresponding 1/1.25 gradient factor. Opponents and evaluation use temperature 1. |
| [Credit](zero-systems/credit.json.gz) | Replace the scalar per-mode baseline with a separate logistic value predictor per mode. Each uses the observation, prior recurrent state and bias. Predict every frame before fitting the completed fight's return at learning rate 0.02. The policy gradient uses the final score minus each prediction. |

The [training manifest](zero-systems/training.json) covers 46,080 new starts and 4,458,764 ticks with no timeouts. Every diversity learner faced every alternate checkpoint, with 37 to 65 fights per pairing. The state checks covered all 60 batches. Replaying the calibration and rebuilding from the saved batches reproduced all seven training files byte for byte. A separate replay of model 0's 2,304 Plain starts matched the original fight records, generation history, final weights and full training state after removing the prior audit fields. [Control records](zero-prayer/extensions.json.gz) · [State and opponent checks](zero_systems.py)

The [network](../../../server/engine/tools/lockstep/zero-net.ts) and [training alternatives](../../../server/engine/tools/lockstep/zero-systems.ts) share the same recurrent policy gradient and optimizer schedule. The value predictor is separate from the actor and absent at evaluation. The [engine tests](../../../server/engine/test/zero-systems.test.ts) check the initial probabilities, new connections, legal masks, numerical gradients, value predictions, and archive draws.

## Independent Referee

The [Referee](zero_systems_referee.py) retested the five starting models, the five archived Plain controls, all twenty experimental checkpoints and a v12 mirror against [Timed v12](timed-close/policies.json). All used identical Ancient staves and two sharks at safety 50. Two fresh blocks covered Escape and Deathmatch at levels 22 and 30, with 32 seeds per setting in each block and both seats. This gives 256 fresh seeds, 512 starts per policy, 1,280 per five-model group per mode and 15,872 starts in total. [Frozen digests and schedule](zero-systems/referee/study.json) · [Per-start records](zero-systems/referee/starts.csv.gz)

The primary comparisons use the original Referee scores, with Escape measured as win + 0.8 × survival and Deathmatch as surviving win fraction. Each bootstrap draw keeps both seats and all five replicas together and resamples seeds within block and level. The [familywise intervals](zero-systems/referee/family.csv) use 50,000 draws, with Bonferroni adjustment across four alternatives and two modes. A replacement must clear zero on the lower bounds in both modes against Plain. The [other intervals](zero-systems/referee/paired.csv) use 5,000 draws and are pointwise. All are conditional on these five initializations, this training history, opponent and loadout. They do not cover the uncertainty from training new policies from scratch.

## Replay

Use the engine, Python and NumPy setup in [the pilot](ZERO.md). From the repository root, verify the evidence without replaying combat.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_systems.py
python3 zero_systems_referee.py
python3 -m unittest test_zero_systems test_zero_systems_referee
```

From the same directory, train the four arms and repeat the same evaluation schedule locally. To reuse the previous verified parent states, pass `--states` with the [prior run's](ZERO-FOLLOWUP.md) scratch chunks directory. Without it the driver first reconstructs the parents from the pilot. Reuse the same scratch directory to resume interrupted training. Use a new directory for a new study after evaluation. [Driver](zero_systems.py)

```sh
out=$(mktemp -d)
python3 zero_systems.py --run "$out" --jobs 5
python3 zero_systems_referee.py --models "$out/zero-systems" --run "$out/referee" --jobs 5
```
