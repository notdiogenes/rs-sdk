# Knights and banking · destination memory and time since earnings

**Keep the script in place pending a new holdout.** The original entry passed endurance once and died once. After a native input correction, the same weights passed three times and led adjusted earnings by 1,091 GP/h over history. History banked 41,358 GP/h more. The corrected measurement reuses the original three seeds. [Referee scores](results/scores.json) · [Method](METHOD.md)

## Native Referee results

| Entry | Gross GP/h | Adjusted GP/h | Banked GP/h | Sharks used or lost | Restocked returns | Longest gap in ticks | Deaths | Endurance |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| [Progress](results/progress.json), first pass | 122,788 | 114,196 | 105,101 | 55 | 13 | 2,144 | 1 | 1/3 |
| [Spatial](../leg6/results/spatial.json) | 144,297 | 131,613 | 126,982 | 82 | 10 | 757 | 0 | 2/3 |
| [History](../leg5/results/history.json) | 146,291 | 136,536 | 140,644 | 63 | 23 | 268 | 0 | 3/3 |
| [Pending interface](../leg4/results/interface.json) | 102,976 | 94,602 | 95,316 | 54 | 29 | 1,873 | 0 | 0/3 |
| [Pending inventory](../leg3/results/pending.json) | 137,568 | 128,817 | 132,629 | 52 | 36 | 119 | 0 | 3/3 |
| [Script](../referee.py) | 137,098 | 128,980 | 119,861 | 47 | 13 | 110 | 0 | 3/3 |
| **Progress, corrected clock on same seeds** | **149,236** | **137,627** | 99,286 | 74 | 5 | 104 | 0 | 3/3 |

Gross includes carried GP. Adjustment charges food and missing HP. Endurance requires a restocked return, survival and no gap of 600 ticks or more between new wealth highs, including the final gap. Each entry had 24,000 action ticks. The Referee also counted settlement time. [Scoring](report.py) · [Balances](results/balances.json.gz) · [Baseline orders](results/baseline-orders.json.gz)

## What changed after the first pass

The first [native clock](../play.ts) used visible coins plus the latest open-bank balance. On seed 1594672309 it agreed with the ledger to within two ticks for only 1,804 of 12,622 decisions. At tick 11,860 the agent had 2 HP and ten visible sharks. It chose to pickpocket. With the elapsed-time scores removed the same draw chose to eat. The agent died and later submitted 1,064 consecutive walks. On 1459807261 the first pass ended with 1,061 consecutive booth requests. [Original and corrected orders](results/orders.json.gz) · [Clock comparison](results/scores.json)

We changed the native input to time since the latest visible success message. The model weights and selection stayed fixed. On the long rerun 13,287 of 13,685 decisions were within two ticks of the ledger. The largest error was 103 ticks. Hiding the clock changed 282 decisions across the three corrected runs, including 261 from pickpocketing to eating. These comparisons keep one observation and random draw fixed. A complete rerun may follow a different trajectory. [Clock](observations.ts) · [Paired decisions](../leg3/audit.ts) · [Verification](report.py)

| Seed | Budget | Starting sharks | First pass GP | Corrected GP | Corrected banked GP | Sharks on corrected exits | Corrected longest gap |
|---:|---:|---:|---:|---:|---:|---|---:|
| 1203702517 | 4,000 | 3 | 67,500 | 68,650 | 20,500 | 20 | 60 |
| 1459807261 | 6,000 | 8 | 84,600 | 96,550 | 35,150 | 15 | 86 |
| 1594672309 | 14,000 | 5 | 177,300 | 235,150 | 210,700 | 25, 10, 10 | 104 |

Every one of the 24 corrected food requests was for five. With quantity scores hidden, 16 became singles, six became bank closes and two became deposits. The first long-run visit included seven five-shark requests, the last at tick 1,833 with 15 already visible. The agent exited with 25 at tick 1,836 and next exited at 9,805 with ten. The logs show a preference for five per order. They cannot establish a target pack size of 25. [Orders](results/orders.json.gz) · [Balances](results/balances.json.gz)

The native runs used [the same checkout](https://github.com/notdiogenes/rs-sdk/tree/9f64d5c67bc3bf683ba4e0c2390b97a5ef043698) plus the Knights changes. A subsequent [SDK update](https://github.com/notdiogenes/rs-sdk/commit/ab203ecb) was integrated after the runs.

## Separate replay of the previous booth loop

On seed 1853294791 the [spatial model](../leg6/README.md) ended with 786 consecutive booth requests. The first progress run made 3,502 in a row but recovered and finished alive with 160,750 GP. The corrected run's longest sequence was 31. It died and finished with 105,800 GP. This replay is excluded from both tables. [Replay rows](results/scores.json)

At tick 6,116 it left with 28 sharks, 99 HP and no carried coins. Over the next 1,685 logged decisions before respawn, food stayed at 28 and held GP at zero. The clock read zero 591 times, even though banked GP stayed at 105,800. The [game's success message](../../../../server/content/scripts/skill_thieving/scripts/thieving.rs2) does not certify a coin increase. Ticks 7,800–7,805 show six consecutive picks with 1 HP. Removing the new destination or clock scores separately left each of these choices unchanged. After respawn the last 3,076 orders were walks from the same tile. [Orders](results/orders.json.gz) · [Balances](results/balances.json.gz)

Before using this model, test time since actual observed coin gains across full inventories and transfers, include post-death starts, and qualify on new native seeds with the latest SDK. Keep the action menu and outcome objective unchanged.

## What the model chose during training

At the prior [low-HP failure](../leg6/results/stalls.json), the initial policy issued 2,445 consecutive waits. Generation 3 kept stealing at 1 HP and died. Generation 15 also died, with two visible sharks on all three final pickpocket decisions. Generation 18 took one shark on its first exit, earned 343,800 GP and survived. At generation 30 the agent ate at 13 HP. Hiding the new destination scores in that decision changed the choice to stealing. The selected model finished this scenario at 72 HP with 342,900 gross GP, 323,000 banked and no waits. [Checkpoint traces](results/timeline.json)

The northern and market practice starts used a broader booth menu. Generation 6 made 3,554 uninterrupted booth requests on the market seed. The winner's longest such sequence on that seed was 13. It made 88 in a row on the northern start. These are observations from fixed practice episodes and played no role in selection. [Training timeline](results/timeline.json) · [Practice code](train.ts)

## Why waiting persisted at 1 HP

The old model's final observation at tick 19,732 showed two sharks and allowed eating. With sampling noise removed, waiting scored 1.34 and eating −7.23. We used the same previous orders, menu and position history for all comparisons. At 1 HP the selected policy still ranked waiting first after 600 ticks without observed progress. At the recorded 19,575 ticks, walking ranked first. It avoided the original sequence over a complete episode, but this controlled test provides no evidence of a general preference to eat at 1 HP. [Score probe](probe.ts) · [Full scores](results/probe.json)

## Longer simulation tests

All variants shared 64 starts with 1,468,570 budget ticks each. Stalls count runs containing at least one observed gap of 600 ticks or more without a new total GP high. Death can end a run early. Adjusted rates charge food and health against the full budget. [Samples](results/analysis.json.gz) · [Calculation](analysis.ts)

| Simulated policy | Adjusted GP/h | Runs with a stall | Deaths | Longest gap | Longest booth sequence |
|---|---:|---:|---:|---:|---:|
| Winner | 136,831 | 14 | 0 | 12,122 | 99 |
| New destination scores disabled | 129,307 | 23 | 1 | 14,890 | 240 |
| Progress clock disabled | 122,025 | 27 | 0 | 16,398 | 100 |
| Both disabled | 124,080 | 26 | 0 | 13,606 | 153 |
| Previous spatial model | 127,142 | 24 | 1 | 24,641 | 335 |

Walking dominated the longest gap in all 14 affected stress runs and all 15 affected selection runs. The training simulator stops one tile short of every destination, even for explicit walks. A separate test made only explicit walks reach the requested tile. The winner's stalls rose from 14 to 25 runs, and adjusted GP/h fell to 123,784. Neither version lost a life. This sensitivity to the movement approximation limits what the simulated improvements tell us about the game. [Stalls](results/stalls.json) · [Walk comparison](results/reach.json) · [Reproduction](METHOD.md)
