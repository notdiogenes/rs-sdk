# Longer equipment comparisons on v16.4

**Keep v16.4.** The candidate won 12 fewer matched fights across the three environments. The paired 97.5% interval for the overall difference ran from −7.81 to +1.56 percentage points. [Qualification report](referee/comparison.json) · [Promotion checks](../../v164_equipment_referee.py)

## Matched fights

Each policy faced v15.3 and v16.3 with the same seeds, inventories, openings and sides. The three environments contributed 128 starts each per policy. [Referee](../../v164_long_referee.py) · [Results](referee/comparison.json)

| Environment | v16.4 wins | Candidate wins |
|---|---:|---:|
| PvP Arena | 60 | 54 |
| Duel Arena | 69 | 64 |
| Wilderness | 45 | 44 |
| Combined | 174 | 162 |

| Inventory | Starts per policy | v16.4 wins | Candidate wins |
|---|---:|---:|---:|
| Competing weapons | 192 | 74 | 70 |
| Unseen | 96 | 41 | 39 |
| Reconstructed | 48 | 22 | 16 |
| Native | 48 | 37 | 37 |

With both weapons available, the challenger wore the abyssal whip in 93 starts for 2,870 ticks, versus 60 starts and 1,600 ticks for v16.4. It wore the dragon longsword in zero starts versus eight. Observed weapon changes, including first equips, rose from 1,340 to 2,318 in this subset. Across all matched fights the counts were 3,092 for v16.4 and 6,161 for the candidate. [Equipment counters](referee/comparison.json)

## Local selection

The search continued from the [prior checkpoint](../equipment/model.json). Eight new weights let the scorer use the previous item and elapsed time since a slot changed. Their initial values were zero. Each of three rounds evaluated six policies over 48 starts each. Opposite perturbations were compared against the same incumbent on both sides of each opening. Only verified wins determined the ranking. No preference for an item, switch count or duration was rewarded. [Trainer](../../v164_long.py) · [Ranking](../../v164_equipment.py)

In the separate 144-start selection round, v16.4 won 73, the previous checkpoint 66 and the best learned finalist 71. The finalist changed weapons 2,763 times compared with 10,199 for the previous checkpoint. [Training and selection](training.json)

Disabling only the eight new weights on the same development starts yielded 75 wins and 3,098 weapon changes. The 97.5% paired interval for the win-rate difference with history enabled spanned −9.72 to +3.47 points. This post-selection diagnostic had no role in qualification. [Ablation](ablation.json)

## Independent evaluation

The Referee used 176 fresh seeds for 1,472 fights. None of the 145 randomized kit identities matched training or development for either experiment. Of these, 52 appeared in the previous evaluation. In 192 direct fights with assignments reversed, v16.4 won 50 of its 96 controlled starts and the candidate 35 of 96. The 512 escape and pursuit fights required identical records apart from trial ID. Both policies scored 68/128 on escape and 82/128 on pursuit. The equipment experiment was disabled for those roles. Only the timeout check passed among the six promotion criteria. [Results](referee/comparison.json) · [Validation](../../v164_long_referee.py)

## Replay

From the repository root with NumPy and Bun available, run the following. To regenerate fights, append `train` to the trainer command and `run` to the ablation and Referee commands. [Trainer](../../v164_long.py) · [Ablation](../../v164_long_ablation.py) · [Referee](../../v164_long_referee.py)

```sh
cd control/bench/pvp
python v164_long.py
python v164_long_ablation.py
python v164_long_referee.py
python -m unittest test_v164_long
```
