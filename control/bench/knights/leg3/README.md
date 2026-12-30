# Knights and banking · delayed inventory training

**Keep the previous independent checkpoint as the learned baseline.** The new model used pending requests to change its banking decisions. It completed four full cycles in the long trial and made no bank attempt in either short trial. It used 11 fewer sharks than its predecessor and banked 50,750 less GP. [Referee records](results/scores.json) · [Method and replay](METHOD.md)

## Native Referee

| Entry | Gross GP/h | Banked GP/h | Total banked | Sharks used | Full cycles | Seeds with full cycle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Script | 138,775 | 99,411 | 89,150 | 15 | 4 | 3/3 |
| [Previous independent](../leg2/results/independent.json) | 151,436 | 115,745 | 103,450 | 29 | 5 | 3/3 |
| [New independent](results/pending.json) | 148,023 | 58,963 | 52,700 | 18 | 4 | 1/3 |

Three fresh seeds per entry, one checkpoint per policy and zero deaths. Rates include settlement and any script overrun. At common time cutoffs total GP was 124,250 for the script, 135,000 for the previous model and 132,000 for the new model. Bank totals were unchanged. A full cycle requires a new deposit, net resupply in that visit and further earnings after leaving. [Scores](results/scores.json) · [Ledger](results/balances.json.gz) · [Verifier](report.py)

The new model finished the two 2,200-tick trials carrying 37,050 and 42,250 GP. Both started with eight sharks. Only pickpocket and eat orders appeared in those trials. The 3,500-tick trial started with three sharks. [Cases](benchmark.py) · [Actions](results/orders.json.gz)

## What changed at the bank

| Deposit tick | Deposited GP | HP at second decision after deposit order | Sharks received | Next successful steal |
| --- | ---: | ---: | ---: | ---: |
| 1,515 | 25,450 | 55 | 2 | 1,541 |
| 2,264 | 10,500 | 54 | 2 | 2,288 |
| 3,092 | 12,750 | 39 | 1 | 3,133 |
| 3,467 | 4,000 | 39 | 1 | 3,496 |

The [orders](results/orders.json.gz) record client decisions. The [ledger](results/balances.json.gz) records server effects. At each visit the policy ordered a one-shark withdrawal while its GP deposit was pending. Removing pending information from the same decision would have repeated the GP deposit. At the two 39 HP visits it closed with a withdrawal outstanding. Hiding that request would have caused another withdrawal. In total, hiding pending information changed 8 of 10 bank decisions with requests outstanding. Four later attempts to deposit food after sending close had no recorded effect. [Paired alternatives](results/scores.json) · [Audit](audit.ts)

**Why did it take fewer sharks at lower HP?** In a controlled reconstruction, changing only HP from 55 to 39 shifted the model from requesting a second shark in 982 of 1,000 samples to closing in all 1,000 at each of the four locations. Hiding the first pending withdrawal produced another withdrawal every time. This establishes sensitivity to HP and pending status in these states. It cannot establish intent. [Visit tests](results/visits.json) · [Probe](visits.ts)

A separate fixed market scene with 26,150 GP produced 1,000 pickpocket choices at 62 HP and zero food. At 40 HP the policy chose the bank with zero food and ate with two sharks in all samples. This scene does not identify a universal banking threshold. [Market tests](results/market.json)

## What the trainer saw

On the same practice visit the starting policy requested one shark on each of ticks 81–84. Generation 3 requested one, deposited GP, requested one and closed. Generation 24 requested three before depositing. The selected winner returned to the generation 3 sequence. Paired replay at ticks 82 and 84 changed the winner's deposit and close to withdrawals when pending information was hidden. [Training timeline](results/timeline.json) · [Leader checkpoints](results/leaders.json.gz)

In the five historical withdrawal states with one, two or three extra ticks of delay, the winner stopped at two requests in 4,152 of 5,000 samples and at one in 848 at each delay. The prior model requested two, three and four respectively. Immediate feedback exposed a failure mode. The winner tried to redeposit the visible shark in every sample. These probes assume successful requests and stop at the first other transfer. [Replay](results/replay.json) · [Procedure](replay.ts)

The separate randomized simulator test used 64 starts per condition. With zero to three extra ticks, the winner averaged 61,217 GP earned and 42,162 banked versus 58,009 and 40,953 with pending features hidden. The previous model averaged 57,726 and 51,443. This simulation simplifies movement, interactions and timing. Only the native Referee results above include the script. [Stress samples](results/stress.json.gz) · [Simulator test](stress.ts)

A next experiment could vary episode length and test visibility of outstanding interface commands alongside inventory requests. Keep the existing checkpoint frozen as the control. [Observed orders](results/orders.json.gz)
