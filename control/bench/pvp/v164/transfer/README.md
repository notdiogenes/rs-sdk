# Field retraining and Duel qualification

The [field trainer](../../v164_transfer.py) added 3,840 local fights across PvP Arena and Wilderness against v15.3 and v16.3, with both seats, two brackets and five policies. It selected inventory features on 16 training batches by withholding one batch at a time. The [selection results](model.json) show 691 versus 600 wins across 1,279 field starts with a decision and one fewer timeout. These figures measure model selection. See [earlier runs](../intent/README.md) for the sequence of revisions.

The [field selector](model.json) uses the opening spellbook, number of worn items and counts of melee, ranged and magic weapons. Four groups selected a policy. A group defaults to v16.4 if any alternative increased timeouts in training or if no policy cleared the paired win margin. The [Duel selector](../robust/model.json) retains one group supported on both training equipment distributions. The [controller](../../v164_intent.py) scores legal orders using the selected weights. No item or tactic receives a bonus for being used.

## Qualification

The [Referee](referee/comparison.json) used 768 fresh seeds for 6,016 fights, including 1,536 matched Duel starts per model. The candidate gained 66 matched wins overall and 23 in Duel. Direct wins were 105 to 93. The competing-loadout group recorded 591 wins to 592 for v16.4, failing one of the [six checks](../../v164_equipment_referee.py). The [next fit](../../v164_consensus.py) requires each field switch to clear the win margin separately against all three training opponents.

## Reproduction

Use the [local setup](../../GUIDED.md#reproduction), then run from the repository root. For a new simulation of these same seeds, append `train` to the trainers, `run` to the Referee commands. Without arguments the scripts use the saved fight records and verify the saved models and reports.

```sh
cd control/bench/pvp
export OPENBLAS_NUM_THREADS=1
python v164_paired.py
python v164_paired_referee.py
python v164_duel.py
python v164_intent.py
python v164_intent_referee.py
python v164_robust.py
python v164_robust_referee.py
python v164_risk.py
python v164_field.py
python v164_transfer.py
python v164_transfer_referee.py
python -m unittest discover -p 'test_v16*.py'
```
