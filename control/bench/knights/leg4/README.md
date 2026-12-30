# Knights and banking · longer sessions and interface feedback

**Keep the script in service.** The new policy completed 14 resupplied returns, including at least two on every seed. It spent the final 1,220 decisions of the long trial at the bank and finished last on food-adjusted GP/h. The inventory-aware predecessor led on adjusted GP/h, while the script banked the most GP per hour. [Native scores](results/scores.json) · [Final bank visit](results/visit.json)

## Four-way local Referee

| Controller | Gross GP/h | Adjusted GP/h | Banked GP/h | Sharks used | Full cycles | Seeds with a cycle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Script | 142,417 | 133,448 | 121,657 | 20 | 6 | 3/3 |
| [Original independent](../leg2/results/independent.json) | 144,121 | 130,462 | 120,883 | 39 | 10 | 3/3 |
| [Inventory-aware](../leg3/results/pending.json) | 148,354 | 138,126 | 115,322 | 25 | 8 | 2/3 |
| [New independent](results/interface.json) | 125,364 | 113,161 | 119,347 | 34 | 14 | 3/3 |

Three fresh matched seeds, zero deaths and one frozen checkpoint per learned entry. Each full cycle includes a new bank high, a net shark withdrawal during that visit and another steal after leaving. Rates include settlement. The [#225 food scenario](https://github.com/notdiogenes/rs-sdk/issues/225) deducts 390 GP per shark consumed and per 20 HP below 99 at settlement. Treat this as a sensitivity estimate. The test does not measure fleet acquisition costs. [Method](METHOD.md) · [Scores](results/scores.json)

## New model by seed

| Seed | Budget | Starting sharks | Total GP | Banked GP | Full cycles |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1814302769 | 2,200 | 8 | 37,900 | 31,600 | 2 |
| 1842559129 | 3,500 | 3 | 55,150 | 54,200 | 5 |
| 1935206043 | 5,000 | 8 | 58,000 | 58,000 | 7 |

The two shorter starts ended with additional GP in inventory. The last start ended with no further earnings after the 3,200 GP deposit at the final visit. [Per-run results](results/scores.json) · [Server balances](results/balances.json.gz)

## What it chose and what changed its decisions

The starting model first opened the bank on the practice run at tick 3,086 with 52,550 GP and no food. Generation 9 requested a shark before depositing. Generation 21 chose to eat at 36 HP with an open request pending. The paired decision without that signal was to walk. Generation 33 first banked at tick 843 with 14,200 GP. The winner of the separate selection round first banked at tick 1,252 with 21,650 GP. The practice trajectory was never used to select a winner. [Decision timeline](results/timeline.json) · [Training](train.ts)

In the native trials, hiding pending interface requests changed 46 of 451 decisions outside the bank with that information present. All 46 actual choices were bank-open orders, and all 46 alternatives were to pickpocket. It changed zero of 14 decisions inside the bank with a close pending. Every close command was immediately followed by a deposit attempt. [Orders](results/orders.json.gz) · [Paired replay](../leg3/audit.ts) · [Counts](results/scores.json)

## Long-run failure

From client tick 3,785 through 5,004, the model submitted one coin deposit followed by 610 one-shark withdrawals and 609 deposit-all-sharks commands. No interface request was pending. Of 915 decisions with pending inventory commands, hiding them changed one. The [server ledger](results/balances.json.gz) shows the stock repeatedly falling and rising. [Visit summary](results/visit.json)

At tick 3,788, one shark was visible and another withdrawal was pending. Holding the reconstructed menu, previous order and pending observations fixed, the model chose to redeposit in 1,000/1,000 samples at 99 HP and to close in 1,000/1,000 at 55 HP. These are local sensitivities. The [probe](diagnose.ts) assumes no stun, fixed position and both bank items in stock. [Probe results](results/visit.json)

A next experiment could vary the initial HP of bank visits and test whether the model distinguishes a productive transfer from one that just reverses a previous transfer. Keep the decision vocabulary unrestricted. [Observed failure](results/visit.json)

## Supplemental delay test

Across 48 simulated starts per setting, hiding the new signal at a three-tick interface lag cap increased transfer attempts during outstanding close requests from 468 to 488. Both versions earned 122,304 adjusted GP/h. At the six-tick cap, the new model earned 121,793 adjusted GP/h versus 119,690 with the signal hidden. These approximate rollouts are separate from the native comparison. [Stress samples](results/analysis.json.gz) · [Implementation](analysis.ts)
