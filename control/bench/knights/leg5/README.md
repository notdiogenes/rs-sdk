# Knights and banking · independent RL with short-term history

The new policy earned the most gross GP and completed the full routine on all three fresh seeds. After food and health costs the earlier pending-inventory policy led by 163 GP/h. Keep the script in place pending broader endurance tests. [Referee results](results/scores.json) · [Simulator failures](results/analysis.json.gz)

## Frozen local Referee comparison

| Entry | Gross GP/h | Adjusted GP/h | Banked GP/h | Sharks consumed | Restocked returns | Worst gap in ticks | Endurance |
|---|---:|---:|---:|---:|---:|---:|---:|
| [History](results/history.json) | 143,842 | 134,023 | 130,662 | 53 | 16 | 118 | 3/3 |
| [Pending inventory](../leg3/results/pending.json) | 143,038 | 134,186 | 136,425 | 44 | 25 | 140 | 3/3 |
| [Pending interface](../leg4/results/interface.json) | 56,116 | 50,174 | 52,988 | 31 | 11 | 6,488 | 0/3 |
| [Script](../referee.py) | 136,586 | 128,163 | 122,829 | 40 | 11 | 131 | 3/3 |

All four entries survived all three runs. Each passed at least one full cycle on every seed. Endurance additionally requires no gap of 600 ticks or longer without increasing held plus banked coins. Rates pool actual elapsed ticks. Adjusted GP/h deducts 390 GP per shark and per 20 missing HP at settlement. [Scoring](report.py) · [Per-run data](results/scores.json)

| Fresh seed | Starting sharks | Budget | New policy GP | Banked GP | Full returns | Longest gap |
|---:|---:|---:|---:|---:|---:|---:|
| 1965301087 | 3 | 3,500 | 54,750 | 47,600 | 3 | 88 |
| 1978391243 | 8 | 6,500 | 109,250 | 89,700 | 3 | 98 |
| 2013468857 | 8 | 10,000 | 157,950 | 155,150 | 10 | 118 |

Across the 16 restocks the new agent left with two sharks 12 times and three sharks four times. The ledger also recorded 12 exits with no transfer. The script left with eight on all 11 visits. The longest uninterrupted sequence of walk requests from the new agent was five on each seed. [Server ledger](results/balances.json.gz) · [Exit and walk counts](results/scores.json)

Hiding recent history changed 22 of 109 native decisions inside the bank and 50 of 19,534 outside it when the signal was available. On seed 1978391243 at tick 3,988, the model saw 67 HP and one shark. It chose close. The paired choice was deposit all sharks. At tick 4,716 the same switch occurred at 64 HP. [Orders and alternatives](results/orders.json.gz) · [Counts](results/scores.json)

## How the decisions changed

On one fixed 7,200-tick market start, the inherited policy first acted at an open bank on tick 939. The generation 12 leader did so on tick 443 and the generation 24 leader on tick 3,383. Generation 36 won the separate 48-scenario selection. Its first bank command on the market test came at tick 2,571, with 126,450 gross GP earned by the end. These are individual examples. [Timeline](results/timeline.json) · [Selection](train.ts)

On the 99 HP open-bank test, the selected model chose close at tick 20 with no visible food. Hiding only its eight-order history produced a one-shark withdrawal. The same comparison outside the bank changed a pickpocket to an eat at tick 814 and an eat to a pickpocket at tick 836. This measures which input changed a choice, without claiming to know the model's intent. [Winner trace](results/timeline.json) · [Paired audit](../leg3/audit.ts)

## Did the model learn a fixed shark quantity?

The [old failure](../leg4/results/visit.json) started with 99 HP, 3,200 coins and no sharks. In a simplified replay, success required depositing coins, taking food and issuing close within 128 orders. The table counts successes out of 128 per extra inventory delay. The last column counts actual sharks at close for the winner. [Probe](visit.ts) · [Samples](results/analysis.json.gz)

| Extra ticks | Pending inventory | Pending interface | New history | New with history hidden | Sharks at close |
|---:|---:|---:|---:|---:|---|
| 0 | 0 | 0 | 128 | 0 | 2 on 7 trials, 3 on 121 |
| 1 | 128 | 0 | 128 | 0 | 2 on 105 trials, 4 on 23 |
| 2 | 128 | 128 | 128 | 0 | 3 on all 128 |
| 3 | 127 | 128 | 128 | 128 | 4 on all 128 |

On draw 761250000 with one extra tick, the winner deposited the coins, sent four one-shark requests, sent two deposit-all-sharks orders, requested one shark twice more and closed with two. The parent continued alternating transfers through the 128-order limit. The winner can interrupt the reversal, but its final inventory still varies with timing. [Matched draws](results/analysis.json.gz)

## Remaining failure in the simulator

Across 48 additional high-health starts and 48 market starts, the new model survived all 96. In 25 of them its longest gap without increasing total coins was at least 600 ticks, compared with 35 for its parent and 63 when recent history was hidden. The hidden version died 24 times. These are separate simulated stress tests. [Samples](results/analysis.json.gz) · [Replay](analysis.ts)

In all 25 gaps walking was the most frequent order, with targets (2665, 3303) and (2675, 3283). On seed 752325018 the policy banked 43,000 GP, went 9,374 ticks without a new coin high and issued 2,330 walk orders within that gap. A useful next test would expose recent movement and displacement to the model, then measure whether it escapes repeated paths without prescribing a destination. [Stall traces](results/analysis.json.gz) · [Method and reproduction](METHOD.md)
