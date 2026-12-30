# Knights and banking · online RL pilot

[Seventh training run](leg7/README.md) · Destination memory, expanded booth layouts, progress timing and low-health decisions.

[Sixth training run](leg6/README.md) · Movement memory, variable withdrawal sizes and long-run earnings.

[Fifth training run](leg5/README.md) · Recent action history, high-HP bank visits and longer endurance trials.

[Fourth training run](leg4/README.md) · Longer sessions, food costs and pending interface requests.

[Third training run](leg3/README.md) · Randomized inventory timing and pending requests.

[Second training run](leg2/README.md) · Independent completed the full routine on three fresh seeds. The results below describe the original pilot.

**Keep the deterministic script.** All three policies earned coins. Across nine fresh evaluation starts they issued 272 bank-booth commands, opened the bank zero times and deposited zero GP. The script opened the bank and deposited on all three starts. It resumed stealing on two. The third ended at the bank after restocking. [Per-start scores](pilot/scores.json) · [Server balances](pilot/balances.jsonl) · [Issue #225](https://github.com/notdiogenes/rs-sdk/issues/225)

## Referee results

| Entry | Updates | Steals | Stuns | Gross GP/h | Banked GP/h | Sharks used | Deposits | Returns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Script | — | 1,510 | 112 | 120,032 | 111,924 | 6 | 3 | 2 |
| [Independent](pilot/independent.json) | 3,600 | 887 | 43 | 70,721 | 0 | 19 | 0 | 0 |
| [Collective](pilot/collective.json) | 3,600 | 790 | 49 | 62,987 | 0 | 19 | 0 | 0 |
| [Simulation-assisted](pilot/assisted.json) | 5,400 | 920 | 52 | 73,352 | 0 | 19 | 0 | 0 |

Rates pool all three starts and include the settling interval. Each model consumed every starting shark. No deaths occurred. The script recorded one late acknowledgement per start. No learned run recorded one. The script's two deposit-to-next-steal gaps were 58 and 43 ticks. [Raw scores](pilot/scores.json) · [Referee calculations](referee.py)

## Equal-time check

The Referee also samples the last server balances at or before world tick 2,100 for each eight-shark start and 1,300 for the three-shark start. Amounts below show combined GP and banked GP at that instant. [Cutoff calculation](evidence.py) · [Ledger](pilot/balances.jsonl)

| Seed | Script | Independent | Collective | Assisted |
| --- | ---: | ---: | ---: | ---: |
| 504002475 | 27,650 / 25,000 | 14,450 / 0 | 12,900 / 0 | 14,700 / 0 |
| 130812177 | 27,100 / 25,000 | 15,350 / 0 | 13,300 / 0 | 16,150 / 0 |
| 633102550 | 20,400 / 0 | 14,250 / 0 | 13,100 / 0 | 15,000 / 0 |

The script's last checkpoint overran its action budget by 16 ticks. Its 20,400 GP deposit appeared at server tick 1,316 and its six-shark withdrawal at 1,319. Counting only common cutoffs reduces total script deposits from 70,400 to 50,000 GP. All three learned entries still have zero. [Server observations](pilot/balances.jsonl) · [Run boundaries](pilot/scores.json)


## What the pilot establishes

There were 1,476 steals across training, and no new coin deposit in any of the ten blocks. The 80% deposit component of the learning signal therefore paid nothing. During the first assisted bank start the agent opened the bank 24 times, made nine withdrawals, consumed 60 sharks and earned zero coins. In evaluation, the 42 independent, 113 collective and 117 assisted booth commands produced no server-confirmed bank opening. The logs do not identify why each attempted interaction failed. [Training and action records](pilot/scores.json) · [Server observations](pilot/balances.jsonl) · [Objective](play.ts)

For another experiment, sample a wider range of initial inventory, location and health states, including carried loot, and track how often any trajectory reaches the deposit reward. Keep one policy responsible for every order and reserve new seeds for evaluation. The current runs provide no evidence of sustained banking. The extra simulation budget and starting states both changed in the assisted arm. A single checkpoint per approach cannot establish a general ranking. [Design, limitations and replay](METHOD.md)
