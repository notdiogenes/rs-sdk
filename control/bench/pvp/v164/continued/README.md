# v16.4 pursuit follow-up

The [local Referee](referee/comparison.json) recorded 572 knockouts in 1,024 pursuit starts. Both paired comparisons passed. This checkpoint stays under v16.4. The [original experiment](../../V164.md) remains available for replay.

| Hunter | PvP Arena / 512 | Wilderness / 512 | Total / 1,024 | KO rate | Timeouts |
| --- | ---: | ---: | ---: | ---: | ---: |
| v16.3 | 89 | 168 | 257 | 25.1% | 20 |
| First v16.4 | 99 | 203 | 302 | 29.5% | 16 |
| Continued v16.4 | 242 | 330 | 572 | 55.9% | 33 |

The [paired estimates](referee/comparison.json) give a gain of 26.4 percentage points over the first v16.4 (97.5% interval +21.6 to +31.2) and 30.8 points over v16.3 (+25.9 to +35.6). On unseen loadouts the three hunters scored 135, 166 and 296 KOs respectively in 512 starts each. Subgroups are descriptive.

## What changed

The [trainer](../../v164_continue.py) adds a [learned choice](window.ts.in) to private simulator copies when the hunter has a walk or no primary action. It can keep the draft, request melee or ranged combat, cast a damage or freeze spell, or walk to the opponent's current or projected tile. The seven decision counters follow that order. The six alternatives score 16 visible features each. The [selected model](model.json) inherited the fourth starting policy, which keeps the incoming attack and uses v16.3 movement. The [fitness function](../../v164_train.py) counts clean solo knockouts and gives no bonus for any tactic.

The [training record](training.json) covers eight generations of eight policies on 32 openings each. Six finalists and two controls then played 128 development starts each. The winner scored 82 KOs against 48 for the first v16.4 and 42 for v16.3.

The [Referee](../../v164_confirm.py) used 256 fresh seeds, both seats and both runners (v15.3 and v16.3) for 3,072 fights. Each comparison resamples whole seeds within venue and level 20,000 times. Both 97.5% intervals must lie above zero for the checkpoint to pass. [Timeouts earn zero](../../v164_referee.py).

## Remaining gaps

- [Wilderness timeouts](referee/comparison.json) rose from 6 to 31 against the first v16.4. Of those 31, 28 came from level 22 and 19 of those involved unseen gear.
- [Walk-under requests](referee/comparison.json) rose from 1,034 to 7,332. Snare requests fell from 14 to 5. The [counters](../../freeze_parity_referee.py) count requests regardless of whether movement or spell hits succeed.
- The [fixture](../../v164_continue.py) enables the learned choice only for pursuit. This comparison does not establish improvements to escape, deathmatch, Duel Arena or live play.

## Replay

Use the [local setup](../../GUIDED.md#reproduction) from the repository root. These commands replay selection and verification from the saved rows.

```sh
export OPENBLAS_NUM_THREADS=1
bench=control/bench/pvp
python "$bench/v164_continue.py"
python "$bench/v164_confirm.py"
python -m unittest discover -s "$bench" -p 'test_v16*.py'
bun run test:progression
```

To regenerate the same simulations, run the [trainer](../../v164_continue.py) with `train`, then the [Referee](../../v164_confirm.py) with `run`. Reserve new seeds for any future comparison after further training.
