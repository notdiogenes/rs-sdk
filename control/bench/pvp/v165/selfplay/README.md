# Extended independent weapon self-play

The [trainer](../../selfplay_train.py) starts from the [prior sequence weights](../sequence/training.json). The search updates the seven sets of weapon coefficients. Patched v16.5 movement, casting, base equipment logic and retry schedule stay fixed. The inherited order remains available alongside ordinary dagger, longsword or whip options and specials for those three plus the granite maul. The [bounded controller](../../../../../server/engine/tools/lockstep/sequence-weapons.ts) carries a legal choice through a switch for up to eight frames.

## Method

The [generation records](training.json) cover eight generations of 1,728 complete fights each. Each round compares the current policy and four pairs of opposite Gaussian perturbations. Each policy plays both seats on the same 96 seeds, 64 fights per environment. Three quarters of training seeds offer a maul. Half the starts use the current champion as opponent and half rotate through the checkpoint history, including the current champion. Opponents use the same option controller. Both sides must make weapon decisions in each venue for the generation to pass verification.

Fitness is the number of terminal wins, with fewer timeouts as the tie-breaker. The policy receives no weapon labels, bonus for damage, scripted openings or mandated sequences. The preserved base controller still determines when the weapon head is eligible. Each new search uses unseen seeds. Per-round scores compare policies within that round only.

A temporary simulator copy loads the sequence controller on both sides. Its opponent previously used a separate copy of the context selector without the sequence hook. This matters for a sequence challenger drawn in the opponent role. These edits stay in the temporary simulator, and the existing [Referee thresholds](../../v164_equipment_referee.py) are unchanged.

## Validation

The [validation records](training.json) use 96 fresh seeds and both seats against v15.3 and v16.3. Seven policies each play 384 fights. Indices 0 and 6 are controls, patched v16.5 and the previous sequence candidate. Indices 1 through 4 are generations 2, 4, 6 and 8. Index 5 averages the coefficient arrays from generations 5–8. Only indices 1–5 can advance. The highest win count wins, then fewer timeouts, then earliest index.

In each scorecard, selections count an explicit decision once, excluding later steps that carry it through. The order is inherited, ordinary poisoned dagger, longsword, whip, then specials for poisoned dagger, longsword, whip and granite maul. A selection can expire or be cancelled. The independent execution counters include button requests, observed energy use and server rolls. The dagger can have two rolls per attack. Counts include inherited actions where applicable.

| Policy | Validation wins out of 384 | Timeouts |
| --- | ---: | ---: |
| Patched v16.5 | 193 | 0 |
| Generation 2 | 200 | 0 |
| Generation 4 | 200 | 0 |
| Generation 6 | 205 | 0 |
| Generation 8 | 198 | 0 |
| Mean of generations 5–8 | 206 | 0 |
| Initial sequence checkpoint | 200 | 0 |

The averaged model advanced. The trainer retained generation 5 through generations 6 and 7, so three of the four terms in that mean were identical. The best validation score is a selection result. Only the frozen model’s fresh [Referee comparison](referee/comparison.json) determines qualification.

## Referee decision

**Keep patched v16.5.** The [fresh panel](referee/comparison.json) covered 416 seeds and 3,200 fights. Each matched venue had 384 starts per arm against v15.3 and v16.3. The candidate passed two of six checks, maintaining wins in every venue and matching the baseline's two combat timeouts.

| Matched combat | Patched v16.5 | Candidate | Change |
| --- | ---: | ---: | ---: |
| PvP Arena | 193 | 196 | +3 |
| Duel Arena | 218 | 221 | +3 |
| Wilderness | 180 | 187 | +7 |
| Total | 591 | 604 | +13 |

The paired 97.5% intervals were −0.78 to +3.13 percentage points overall and −1.56 to +3.39 in Duel. Both lower bounds were below zero. Direct play favored the baseline 102 to 96 on 192 starts per arm. Reconstructed kits declined from 82 to 80 wins. Escape and pursuit stayed level at 63 and 69 successes per arm respectively.

The kit audit found 248 of 353 randomized kit identities had appeared in training or validation. Across matched randomized starts, the candidate won 112 vs 106 on 244 starts with new kits, and 295 vs 290 on 620 with repeated kits. This additional split does not affect qualification.

## Weapon observations

When both ordinary weapons were legal, the selector chose the whip 213 times and the longsword 15 times. The breakdown was 5 vs 1 in PvP Arena, 208 vs 14 in Wilderness and 0 vs 0 in Duel. In Duel those 1,002 decisions instead kept the inherited order 670 times, chose a regular poisoned dagger 135 times, selected a whip special 172 times and selected Quick Smash 25 times. The counts describe decisions. They do not measure confirmed hits.

Across all matched fights the server recorded 49 maul special rolls, including four in Duel. Of the 49, 25 were accurate and rolled damage totalled 235. Maul kits finished 130 vs 129. Different kits and combat states prevent these counts from establishing a universally best weapon.

## Reproduction

From `control/bench/pvp` run the following to recompute the policy trajectory, selection and independent scorecard from the archived fights.

```sh
python selfplay_train.py
python selfplay_referee.py
python -m unittest test_selfplay
```

To regenerate fights locally, run `python selfplay_train.py train` and then `python selfplay_referee.py run`. The [Referee](../../selfplay_referee.py) checks disjoint seeds and requires both seats, unchanged frozen roles and no self-play opponents or exploratory prefixes in evaluation.
