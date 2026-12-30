# Knights and banking · movement memory and withdrawal size

**Keep the script in place.** The new policy earned the most gross GP on the two shorter seeds and made fewer restocked trips overall. It consumed the most sharks and lost time repeatedly opening bank booths on the long seed. The script led adjusted GP/h. The previous history policy led gross and banked GP/h. [Referee scores](results/scores.json)

## Native results

| Entry | Gross GP/h | Adjusted GP/h | Banked GP/h | Sharks consumed | Restocked returns | Worst gap in ticks | Endurance |
|---|---:|---:|---:|---:|---:|---:|---:|
| [New spatial model](results/spatial.json) | 143,123 | 132,067 | 113,693 | 71 | 8 | 795 | 2/3 |
| [Previous history](../leg5/results/history.json) | 146,254 | 136,964 | 136,264 | 61 | 21 | 214 | 3/3 |
| [Pending interface](../leg4/results/interface.json) | 112,910 | 104,616 | 111,400 | 54 | 33 | 2,122 | 2/3 |
| [Pending inventory](../leg3/results/pending.json) | 137,401 | 129,078 | 134,437 | 49 | 34 | 320 | 3/3 |
| [Script](../referee.py) | 146,192 | 137,993 | 129,381 | 49 | 14 | 95 | 3/3 |

All five entries made a full return on all three seeds with zero deaths. Endurance also requires no gap of 600 ticks or more without a new total coin high. Adjusted earnings deduct 390 GP per shark consumed and per 20 missing HP. Rates pool actual elapsed time including settlement. [Scoring rules](METHOD.md) · [Verifier](report.py)

| Fresh seed | Budget | Starting sharks | Winner gross GP | Banked GP | Food after each restock | Longest gap |
|---:|---:|---:|---:|---:|---|---:|
| 1639405823 | 4,000 | 3 | 69,800 | 31,650 | 6 | 63 |
| 1723508161 | 6,000 | 8 | 103,500 | 87,750 | 6, 10 | 60 |
| 1853294791 | 14,000 | 5 | 210,650 | 185,600 | 6, 6, 11, 6, 10 | 795 |

On the medium seed the policy requested one shark at tick 2,793 and five at 2,794 with 70 HP. At 51 HP it requested five twice at ticks 5,040 and 5,041. Hiding the quantity scores turned all three five-shark requests into singles when replayed with the same random draws. [Paired decisions](results/orders.json.gz) · [Server balances](results/balances.json.gz)

## What failed in the long world

The model earned its last coins at tick 13,205. Its final 786 client orders, ticks 13,219–14,004, all requested a booth interaction. The client changed position 784 times and never saw the bank open during those orders. The server recorded an opening at tick 14,007 during settlement. The remaining 25,050 GP stayed in inventory. [Longest sequence](results/scores.json) · [Ledger](results/balances.json.gz)

Hiding movement memory changed none of those 786 choices. The [movement terms](../leg2/actor.ts) score explicit walks. A booth interaction can move the player too. The [training simulator](../leg2/fast.ts) offers two booth positions around x=2656, whereas 779 of those 786 native orders targeted the booths at x=2615, 2618 or 2619. A follow-up could train on a wider range of booth layouts and let movement history influence all actions that specify destinations. [Order evidence](results/orders.json.gz)

## Decisions during training

At the inherited checkpoint the first 12 market withdrawal requests were all singles. Generation 3 requested five at a time on 11 of those 12 decisions. At tick 3,405 the paired choice with quantity scores removed was one. Generation 6 requested both five and ten at 50 HP during the same visit. It left with 25 sharks. Generation 9 left with 15 on all three visits, and generation 12 left with ten on all five. [Requests and paired alternatives](results/timeline.json) · [Exit balances](results/analysis.json.gz)

On the fixed 15,000-tick market start the winner's first visible bank decision came at tick 2,913 compared with 3,403 for the parent. Its successive exit packs held 15, 10, 5, 10 and 11 sharks. Several transfers can land before inventory catches up. The final count at exit cannot identify the model's intended target. [Market trace](results/timeline.json) · [Bank ledger replay](analysis.ts)

On seed 752325018, the [previous model](../leg5/README.md) went 9,374 ticks without increasing total GP. The new model's longest gap was 165 ticks and its gross GP rose from 43,000 to 205,550. The trainer used this known failure for observation only. [Checkpoints](results/analysis.json.gz) · [Trainer](train.ts)

## Does the new information help?

Each variant faced the same 64 additional simulated starts, totaling 1,468,570 ticks. A stall here means a gap of at least 600 ticks without increasing total GP. All variants survived all runs. [Samples](results/analysis.json.gz) · [Test design](analysis.ts)

| Policy | Adjusted GP/h | Runs with a stall | Bank exits | Time with bank open |
|---|---:|---:|---:|---:|
| Winner | 121,132 | 35 | 514 | 0.35% |
| Movement memory disabled | 112,344 | 54 | 474 | 0.33% |
| Quantity scoring disabled | 117,511 | 45 | 1,581 | 1.23% |
| Both disabled | 103,385 | 55 | 1,318 | 1.02% |
| Previous history model | 103,679 | 52 | 1,312 | 1.14% |

The winner reduced the frequency of long stalls, but its worst gap lasted 19,864 ticks versus the parent's 16,844. Walking was the most frequent command in the longest gap of each of the 35 affected runs. [Gap traces](results/stalls.json) · [Paired runs](results/analysis.json.gz)

The 48 selection episodes exposed a different failure. On seed 824112790 the winner started with 13 HP and 11 sharks, earned 1,800 GP and ended with 1 HP. In the 19,581-tick gap after its last gain, it issued 2,445 waits. The last four observations show two sharks, the bank closed and waits of eight ticks each. A useful next experiment would test how recent health changes and elapsed time without progress affect the choice to wait or move. [Failure replay](results/stalls.json) · [Reproduction](METHOD.md)
