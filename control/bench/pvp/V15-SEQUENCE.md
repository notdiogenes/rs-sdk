# v16 · Sequence Combat

**Keep v14 · Break Contact as Frontier.** Sequence Combat changed which commands the model issued, but none of the six paired comparisons established an improvement over [v16 · Independent Combat](V15.md). See the [independent Referee report](V15-SEQUENCE-REFEREE.md) for per-opponent scores and uncertainty.

## What changed

One [checkpoint](v15-sequence/model.json) serves both [Arena and browser research entry points](../../../server/webclient/src/bot/sequence-candidate.ts). The original v16 weights supplied the starting point. The first 290 coefficients retain the original layout, including learned gear and support preferences. The trainer updates 720 additional coefficients. [Initialization](v15_sequence_train.py) · [Action selection](../../../server/engine/tools/lockstep/v15.ts)

1. **Exploration.** During training the policy samples legal actions, movement and a latent code. Entropy regularization encourages a spread of action and code probabilities. Validation and qualification take the highest-scoring choice. [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Training](v15_sequence_train.py)
2. **Temporal credit assignment.** A linear value estimate and TD(λ) with λ = 0.97 propagate terminal outcomes back through each fight. Deathmatch rewards a sole knockout. Escape splits the reward between survival and verified disengagement. Timeouts score zero. No reward names a spell, distance, attack or sequence. [Training](v15_sequence_train.py) · [Scoring](tide_referee.py)
3. **Multi-step decisions.** The policy chooses among four unlabeled codes every six active decisions. The code, its phase, the previous action family and a decaying history of choices condition the next choice. No code has a prescribed meaning. [Policy](../../../server/engine/tools/lockstep/v15-sequence.ts) · [Replay checks](v15_sequence_replay.py)

## Training and selection

Six updates used 2,352 exploratory starts, 239,350 decisions and 40,874 code choices. The exploratory Wilderness cap was 320 ticks, with 80 training timeouts overall. Greedy Wilderness validation and qualification retained 3,000 ticks. The shorter development horizon is a limitation when interpreting transfer. [Training ledger](v15-sequence/training.json) · [Tick limits](../../../server/engine/tools/lockstep/pvp.ts)

The trainer gave equal weight to Arena Escape, browser Escape, Arena Deathmatch, browser Deathmatch and browser Duel. It selected step 2 before the Referee ran. Each checkpoint used the same 208 validation openings. [Selection](v15_sequence_train.py) · [Development starts](v15-sequence/starts.json.gz)

| Update | Mean score | Timeouts | Adjacent Snare selections |
| --- | ---: | ---: | ---: |
| 2 | 30.00% | 0 | 1 |
| 4 | 27.92% | 0 | 1 |
| 6 | 25.63% | 0 | 0 |

Across training, the policy sampled Snare 6,339 times, including 4,811 at melee distance. The selected checkpoint chose it once at melee distance in validation. In the separate matched staff test it chose it zero times in 3,725 eligible decisions. These are different sets of openings. Sampling an action during training establishes availability, while the matched test measures the preference that survived greedy selection. [Ledger](v15-sequence/training.json) · [Staff test](V15-SEQUENCE-REFEREE.md#water-staff-at-melee-distance)

## How much did the new inputs matter?

Across all six training policies, removing the code contribution changed the top-ranked action family at 2,875 recorded decisions. Removing the history contribution changed it at 4,253. These are one-decision comparisons at fixed observations. They do not replay the consequences or measure wins. [Replay](v15-sequence/replay.json) · [Procedure](v15_sequence_replay.py)

The independent check found different command histories on 382 of 918 starts where both v16 versions acted. Neither completed a disengagement in 384 Escape starts. My next experiment would compare sampled and greedy play on identical development openings with the weights fixed, tracking successful disengagements and completed fights. That would test whether selection discards useful sequences before increasing the training budget. [Referee evidence](V15-SEQUENCE-REFEREE.md)

## Reproduce locally

From this directory with the [local benchmark setup](README.md) and NumPy, verify the saved qualification and run the tests. [Referee](v15_sequence_referee.py) · [Training tests](test_v15_sequence_train.py) · [Referee tests](test_v15_sequence_referee.py)

```sh
python3 v15_sequence_referee.py
python3 -m unittest test_v15_sequence_train test_v15_sequence_referee test_v15_referee
```

To regenerate the outputs in a clean checkout, keep the temporary training directory until replay finishes. The repository includes the decision summaries and replay results. The trainer writes the full per-decision traces to the temporary directory. [Trainer](v15_sequence_train.py) · [Verifier](v15_sequence_replay.py)

```sh
scratch=$(mktemp -d)
python3 v15_sequence_train.py "$scratch/train"
python3 v15_sequence_replay.py "$scratch/train"
python3 v15_sequence_referee.py --run "$scratch/holdout"
```
