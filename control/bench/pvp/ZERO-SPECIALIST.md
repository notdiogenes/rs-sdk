# Project Zero · Does single-mode training help against Timed v12?

**Neither specialist improved its own mode over joint training at the same budget.** At 4× the Escape specialist scored significantly below the joint policy in Escape. Every learner lost Escape wins between 2× and 4×, including all five trained exclusively in Escape after 1×. Removing Deathmatch updates from this continuation did not prevent that regression. [Adjusted comparisons](zero-specialist/referee/family.csv) · [Replica scores](zero-specialist/referee/scores.csv)

## Fresh local results

| Continuation | Fights per learner | Escape wins | Deathmatch wins | Combined wins | Win rate |
|---|---:|---:|---:|---:|---:|
| Plain 1× | 7,680 | 490/1,280 | 522/1,280 | 1,012/2,560 | 39.53% |
| Joint 2× | 15,360 | 422/1,280 | 571/1,280 | 993/2,560 | 38.79% |
| Escape only 2× | 15,360 | 421/1,280 | 555/1,280 | 976/2,560 | 38.13% |
| Deathmatch only 2× | 15,360 | 489/1,280 | 556/1,280 | 1,045/2,560 | 40.82% |
| Joint 4× | 30,720 | 264/1,280 | 562/1,280 | 826/2,560 | 32.27% |
| Escape only 4× | 30,720 | 196/1,280 | 551/1,280 | 747/2,560 | 29.18% |
| Deathmatch only 4× | 30,720 | 217/1,280 | 536/1,280 | 753/2,560 | 29.41% |
| v12 mirror | — | 126/256 | 125/256 | 251/512 | 49.02% |

The [Referee](zero_specialist_referee.py) played 18,432 starts over 1,828,386 ticks with zero timeouts. All groups faced the same frozen Timed v12 on 256 fresh seeds with both seats, two levels, both modes and safety 50. The 1× and joint results above are fresh evaluations. Compare within this panel, since [previous results](ZERO-POPULATION.md) used other seeds. [Study design and model hashes](zero-specialist/referee/study.json) · [All starts](zero-specialist/referee/starts.csv.gz)

## Matched comparisons

Escape score is win + 0.8 × survival. Deathmatch and combined columns are percentage-point changes in raw win rate. Brackets are simultaneous 95% intervals over 39 comparisons. The [registered procedure](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8225858942) uses 50,000 paired bootstrap draws within block, level and mode, keeping both seats and all five policies together for each seed. [Familywise intervals](zero-specialist/referee/family.csv) · [Separate pointwise intervals](zero-specialist/referee/paired.csv)

| Candidate vs reference | Escape score | Deathmatch win rate | Combined win rate |
|---|---:|---:|---:|
| Escape only vs joint, 2× | −0.005 [−0.109, +0.095] | −1.25 [−7.34, +4.77] | −0.66 [−4.84, +3.36] |
| Escape only vs joint, 4× | −0.097 [−0.167, −0.027] | −0.86 [−5.94, +3.91] | −3.09 [−6.33, −0.04] |
| Deathmatch only vs joint, 2× | +0.095 [+0.006, +0.185] | −1.17 [−6.48, +4.22] | +2.03 [−1.64, +5.66] |
| Deathmatch only vs joint, 4× | −0.069 [−0.148, +0.010] | −2.03 [−6.56, +2.42] | −2.85 [−6.09, +0.35] |
| Joint 4× vs joint 2× | −0.225 [−0.326, −0.125] | −0.70 [−7.58, +6.17] | −6.52 [−10.94, −2.11] |
| Escape only 4× vs 2× | −0.318 [−0.405, −0.232] | −0.31 [−6.41, +5.70] | −8.95 [−12.73, −5.08] |
| Deathmatch only 4× vs 2× | −0.389 [−0.513, −0.259] | −1.56 [−8.28, +5.08] | −11.41 [−16.17, −6.45] |

Deathmatch-only 2× led on combined wins. Its Escape score exceeded joint 2× but was close to Plain, a +0.002 difference [−0.098, +0.101]. Its combined gain over Plain was +1.29 points [−2.54, +5.16]. No adjusted Deathmatch interval excluded zero, and no comparison met the two-mode gain rule. All three 4× combined results were below Plain and below their respective 2× results. [All 39 comparisons](zero-specialist/referee/family.csv)

## Escape behavior against v12

These are descriptive measures. The study changed the training schedule and did not isolate a particular combat decision. Each list shows Escape wins out of 256 for the five lineages in initialization order. [Replica and combat records](zero-specialist/referee/scores.csv) · [Protection calculation](ice_duel_referee.py)

| Policy | Escape wins by learner | Incoming spells protected | Attacks/min | Damage/s |
|---|---|---:|---:|---:|
| Plain 1× | 91, 108, 104, 92, 95 | 22.58% | 31.36 | 2.819 |
| Joint 2× | 87, 85, 81, 84, 85 | 15.08% | 29.09 | 2.690 |
| Joint 4× | 72, 30, 33, 54, 75 | 4.44% | 22.43 | 2.182 |
| Escape only 2× | 84, 83, 65, 109, 80 | 13.02% | 28.06 | 2.639 |
| Escape only 4× | 55, 22, 36, 52, 31 | 3.28% | 21.10 | 2.069 |
| Deathmatch only 2× | 83, 92, 109, 105, 100 | 18.25% | 30.48 | 2.841 |
| Deathmatch only 4× | 63, 26, 28, 50, 50 | 3.33% | 21.17 | 2.082 |

## What changed in training

All three arms resumed the same five [Plain policies at 7,680 fights](zero-prayer/training.json), including the optimizer moments, random-stream positions, reward baselines and archive. The [driver](zero_specialist.py) interleaved the 15 learners across five local engines. Each learner added 7,680 starts to reach 2× and 23,040 in total to reach 4×. The [specialist schedule](zero_population.py) replaced the other mode's starts at the same level, seed and seat. Both modes used safety 50, levels 22 and 30, and paired seats. [Schedule tests](test_zero_specialist.py)

The branches used the same [persistent opponent rules](ZERO-POPULATION.md#training-design) with independent pools. Each kept 35 founders, added five snapshots every 3,840 starts per learner and split starts equally among self, frozen peers, behavior coverage and opponents weighted by past score shortfalls. Every eligible opponent appeared in each window. The models received no new demonstrations, tactical targets or bonuses, and no training against v12. Referee outcomes had no role in training. [Escape](zero-specialist/escape/training.json) · [Deathmatch](zero-specialist/deathmatch/training.json) · [Joint](zero-specialist/joint/training.json)

The [training archive](zero-specialist/training.json) covers 345,600 new fights over 31,623,864 ticks. Each arm completed 115,200 fights. The [21 timeouts](zero-specialist/exposure.csv) scored zero under the unchanged [terminal rule](../../../server/engine/tools/lockstep/zero-train.ts). All 17 files from the joint rerun matched their [original counterparts](zero-population) byte for byte.

| Training arm | Ticks | Timeouts | Additional Escape starts per model at 4× | Additional Deathmatch starts per model at 4× |
|---|---:|---:|---:|---:|
| Joint | 10,586,093 | 9 | 11,520 | 11,520 |
| Escape only | 10,498,614 | 8 | 23,040 | 0 |
| Deathmatch only | 10,539,157 | 4 | 0 | 23,040 |

The test matched total starts. Each specialist therefore received twice the additional practice in its own mode. Removing one mode and increasing practice in the other were tested together. The adjusted intervals describe fresh seeds for these fixed policies. [Registered design](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8225858942) · [Training exposure](zero-specialist/exposure.csv)

## Reproduction

Use the [pilot environment](ZERO.md). From the repository root, verify the archived training and Referee results without playing new games. The [training verifier](zero_specialist.py) rebuilds opponent plans and reward baselines, verifies the parent and checkpoint hashes and checks the exposure table. The [Referee verifier](zero_specialist_referee.py) checks actor identity and seed separation before scoring.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
cd control/bench/pvp
python3 zero_specialist.py
python3 zero_specialist_referee.py
python3 -m unittest test_zero_specialist test_zero_specialist_referee
```

Run the following from that directory for new games. The trainer reconstructs the parents unless given `--states` pointing to the previous [Plain chunks](zero_prayer.py). Reuse the same scratch directory to resume interrupted batches. Run the Referee after training to limit peak memory. [Driver](zero_specialist.py) · [Evaluation](zero_specialist_referee.py)

```sh
out=$(mktemp -d)
python3 zero_specialist.py --run "$out" --jobs 5
python3 zero_specialist_referee.py --models "$out/zero-specialist" --run "$out/holdout" --jobs 5
```

Next study · [Contrastive replay, Red/Blue and learned credit against v12, v11 and v10](ZERO-TRANSFER.md)
