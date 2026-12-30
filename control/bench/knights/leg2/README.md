# Knights and banking · second training run

**Independent completed the whole routine on all three fresh seeds.** Its five cycles each included a new deposit, a net food withdrawal on that visit and a later successful steal. The script completed four. None of the twelve runs recorded a death. The [pilot](../README.md) had zero learned deposits in nine starts. [Scores](results/scores.json) · [Server ledger](results/balances.json.gz) · [Checks](report.py)

## Local Referee results

| Entry | Gross GP/h | Banked GP/h | Sharks used | Deposit returns | With resupply | Seeds with resupply and return |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Script | 133,296 | 103,911 | 11 | 4 | 4 | 3/3 |
| [Independent](results/independent.json) | 144,723 | 119,717 | 29 | 5 | 5 | 3/3 |
| [Collective](results/collective.json) | 151,660 | 0 | 19 | 0 | 0 | 0/3 |
| [Simulation-assisted](results/assisted.json) | 127,996 | 117,982 | 31 | 6 | 5 | 2/3 |

Rates pool elapsed game ticks including settlement. Counts are totals across three starts. Independent led the script by 8.6% in gross GP/h and 15.2% in banked GP/h. It banked more on all three starts and earned more total GP on two. The extra 10,050 GP came with 18 extra sharks consumed. At about 558 GP per shark the combined gross advantage is spent on food, assuming equal unit cost and no other costs. This is a break-even calculation. [Per-run records](results/scores.json) · [Rate formula](../referee.py)

## What happened on each seed

Each cell shows total GP / banked GP / full cycles at settlement. [Results](results/scores.json) · [Definition](METHOD.md)

| Seed | Script | Independent | Collective | Assisted |
| --- | ---: | ---: | ---: | ---: |
| 159552120 | 37,200 / 25,000 / 1 | 36,100 / 32,000 / 1 | 38,850 / 0 / 0 | 22,450 / 22,450 / 0 |
| 266054220 | 31,050 / 25,000 / 1 | 33,950 / 26,850 / 1 | 36,500 / 0 / 0 | 37,200 / 35,100 / 2 |
| 872913337 | 51,050 / 43,000 / 2 | 59,300 / 48,150 / 3 | 60,200 / 0 / 0 | 54,750 / 47,900 / 3 |

At the common time cutoffs independent had 129,100 GP versus 119,050 for the script. Bank totals were unchanged at 107,000 and 93,000. On the long start independent resumed earning at ticks 1,032, 2,225 and 2,871. Collective opened the bank at tick 3,525 during settlement and deposited nothing. Assisted ended its first start with 823 wait orders in the run and no earnings after its deposit. [Balances](results/balances.json.gz) · [Actions](results/orders.json.gz) · [Cutoffs](results/scores.json)

**Keep the script in service.** Independent merits a longer trial with more fresh seeds, food costs and uninterrupted sessions. One checkpoint per approach and three local starts leave reliability and long-run costs unresolved. All models trained on approximate rollouts and online district experience. Evaluation froze the weights. [Method and replay](METHOD.md) · [Training and evaluation records](results/scores.json)
