# Inventory-based equipment policy selection

**Keep v16.4 as Frontier.** The challenger gained 83 matched wins across three environments. It missed the separate Duel confidence check, the native-kit check and the timeout check. [Qualification results](referee/comparison.json) · [Promotion criteria](../../v164_equipment_referee.py)

## Independent qualification

The Referee ran 3,200 fights on 416 fresh seeds. Matched comparisons use identical sides, opponents, inventories and openings against v15.3 and v16.3. Intervals show candidate minus v16.4 in percentage points, using 20,000 paired bootstrap resamples of seeds within environment and scenario. [Design](../../v164_context_referee.py) · [Calculation](../../v164_recheck.py) · [Report](referee/comparison.json)

| Environment | Starts each | v16.4 wins | Candidate wins | 97.5% interval |
|---|---:|---:|---:|---:|
| PvP Arena | 384 | 193 | 207 | −1.82 to +9.38 |
| Duel Arena | 384 | 214 | 226 | −1.56 to +7.81 |
| Wilderness | 384 | 170 | 227 | +8.33 to +21.09 |
| Combined | 1,152 | 577 | 660 | +3.99 to +10.42 |

In 384 separate head-to-head fights with assignments reversed, v16.4 won 80 of 192 controlled starts and the challenger won 105 of 192. The 97.5% interval was +3.13 to +23.44 points. [Direct comparison](referee/comparison.json)

## Equipment and remaining gaps

| Inventory | Starts each | v16.4 wins | Candidate wins |
|---|---:|---:|---:|
| Competing weapons | 576 | 256 | 297 |
| Unseen | 288 | 139 | 161 |
| Reconstructed | 144 | 61 | 85 |
| Native | 144 | 121 | 117 |

With both weapons available, the abyssal whip appeared in 271 starts and 15,215 observed ticks for the challenger versus 227 starts and 4,936 ticks for v16.4. The dragon longsword appeared in 61 starts versus 50. Observed weapon changes, including initial equips, increased from 4,490 to 7,134. The policy can change the attack or spell along with the weapon. These comparisons cannot attribute the gain to one item. [Equipment counters](referee/comparison.json) · [Alternatives](../counter/options.ts.in)

Combat timeouts increased from one to five. The 512 escape and pursuit checks required matching records except for trial ID. Both policies scored 82/128 on escape and 93/128 on pursuit. Equipment selection was disabled in those roles. All randomized evaluation kits were separate from training. Of 253 distinct randomized evaluation kits, 188 appeared in earlier tests. [Validation](../../v164_context_referee.py) · [Results](referee/comparison.json)

## Training and replay

The [trainer](../../v164_context.py) compared v16.4 and four [counterfactual finalists](../counter/README.md) on the same 512 openings across eight batches, totaling 2,560 fights. Each candidate rule learned from seven batches and was evaluated on the eighth, rotating the withheld batch. The selected depth-two tree scored 303/512 versus 267 for v16.4. It uses available ranged weapons, current equipment and duel context to choose one policy at the start. [Model and validation](model.json)

Run after the [first experiment](../counter/README.md) from the repository root with Python, NumPy and Bun available. To regenerate fights, append `train` to the trainer command and `run` to the Referee command. [Trainer](../../v164_context.py) · [Referee](../../v164_context_referee.py)

```sh
cd control/bench/pvp
python v164_context.py
python v164_context_referee.py
python -m unittest test_v164_context
```
