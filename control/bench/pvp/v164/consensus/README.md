# Cross-opponent training

The [previous run](../transfer/README.md) missed the loadout check by one win. The [new selector](../../v164_consensus.py) refits the field decision tree from training records alone. Each proposed switch must clear the same paired win margin against v16.4, v15.3 and v16.3 individually. An unsupported switch defaults to the original v16.4 order. No tactic, weapon or spell receives a target or reward.

The [training record](model.json) contains the per-opponent comparisons, two retained field groups and 16 leave-one-batch-out results. During refitting the selector won 622 to 600 across 1,279 field starts with no extra timeouts. The feature set was selected in the earlier search using the same training corpus. The Duel branch is unchanged from the [cross-distribution model](../robust/model.json).

## Verification

After the [field replay](../transfer/README.md#reproduction), run the following from `control/bench/pvp` with the same setup. The trainer reads the existing simulator records. The Referee compares both models on identical starts against v15.3 and v16.3, then runs head-to-head against v16.4 and verifies the frozen roles. For a fresh simulation of the fixed schedule, use `python v164_consensus_referee.py run`. [Schedule](../../v164_consensus_referee.py) · [Scoring](../../v164_recheck.py) · [Checks](../../v164_equipment_referee.py)

```sh
python v164_consensus.py
python v164_consensus_referee.py
```
