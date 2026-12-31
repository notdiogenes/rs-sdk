# v15 · Stride — continued distillation

**[v15 · Stride](stride-stable/model.json) is Frontier in PvP Arena and browser Full Combat.** Both default to the same frozen checkpoint. v14 · Break Contact remains selectable in each. Stop the assistant before changing models. [Arena roster](arena-roster.json) · [Browser selection](../../fleet-browser-game.js)

The release uses an approved exception to the [Arena superiority rule](stride_referee.py). The [independent Arena result](stride-stable-referee/qualification.json) passed qualification and pursuit retention. Its adjusted Escape interval included zero. The [browser](stride-stable-referee/browser/study.json) passed all five criteria. The original automated promotion result remains false. The release decision reflects delayed pursuit performance, the timeout results and unchanged Arena Deathmatch wins. No checkpoint or Referee threshold changed for release.

## Training and development

The [frozen checkpoint](stride-next/model.json) continues [distilled Stride](DISTILL.md). It preserves all 230 original combat coefficients and the tree structure. Arena and browser use the same weights. Training changed route scores and lookahead through paired outcomes. No runtime runner label, opponent identity, scripted action target or new combat rule was introduced. The existing legal routes, authorization, contact stops and manual logout are unchanged. [Trainer](stride_next.py) · [Model adapter](../../../server/webclient/src/bot/stride-next-candidate.ts)

The [training receipt](stride-next/training.json) covers 12,402 local development starts on 2,369 distinct seeds, including repeated regression cases. The [Referee](stride_next_referee.py) checked separation from the fresh holdout before running the frozen model.

### Arena

The first update imitated v14 at the first differing choice where its aggregate paired return was higher. Escape utility increased from 0.9453 to 0.9844, but delayed pursuit fell from 95/96 to 0/96. Excluding decisions also used in successful pursuit trajectories retained four of five updates. That version achieved 0.9766 Escape utility and 127/128 delayed wins on the next development block. [Paired trajectories](stride-next/paired.json.gz) · [First update](stride-next/arena.json.gz) · [Protected update](stride-next/protected.json.gz)

### Browser

The search evaluated all three route choices at frequently visited leaves from the last 15 decisions before the original timeouts. It then varied lookahead and used additional failure traces to refine the affected decisions. The first combined model had zero timeouts against four for the parent on 640 matched level-22 starts. Both had 432 survivors. [Parent](stride-next/baseline.json.gz) · [Combined](stride-next/stress.json.gz) · [New traces](stride-next/trace.json.gz)

Two finalists each timed out once on different seeds. The final calibration takes the low-safety endpoint from the first and high-safety endpoint from the second, preserving the shared action scores. All 34 targeted regression starts ended before the limit. The ten original timeout cases became two knockout wins and eight deaths, with no verified escapes. A separate 320-start development sweep still had one level-22 timeout at safety 0, seed 4146402014, seat 0. [Finalist screen](stride-next/selection.json.gz) · [Regression outcomes](stride-next/regression.json.gz) · [Development sweep](stride-next/preferences.json.gz) · [Rebuild and outcome tests](test_stride_next.py)

## Independent qualification

The Arena comparison uses live v14 and the hunter. Both runner probes also include the earlier revised Stride. Browser scores compare with Reversal. The browser harness retains the wire key `v14` for the candidate. Its SHA-256 identifies the new v15 weights. [Arena receipt](stride-next-referee/qualification.json) · [Browser receipt](stride-next-referee/browser/study.json)

### Arena — passed

| Metric | v14 · Break Contact | v15 · Stride |
|---|---:|---:|
| Escape utility at safety 50 | 0.95508 | 0.96484 |
| Survived / 1,024 | 1,008 | 1,021 |
| Verified disengagements / 1,024 | 948 | 955 |
| Deathmatch wins / 512 | 254 | 254 |
| Immediate pursuit wins / 256 | 253 | 253 |
| Delayed pursuit wins / 256 | 0 | 252 |
| Delayed pursuit west after contact / 256 | 128 | 0 |

The paired Escape difference was +0.977 percentage points with adjusted interval [+0.146, +1.953]. Against live v14 the difference was +1.953 points. Against the hunter it was zero. Previous revised Stride won 247 immediate and 199 delayed pursuit trials. Both pursuit retention checks passed. The zero-west result applies to the runner probes. Both policies recorded 259 post-contact west events in general Escape. [4,608 Arena starts](stride-next-referee/arena.json.gz) · [Scores and intervals](stride-next-referee/qualification.json)

### Browser — four of five criteria passed

Safety, equipment, packets and Deathmatch passed. Venues failed. At safety 50, Stride recorded 388 survivors and 360 disengagements in 512 Escape starts, with utility 0.73047 versus Reversal's 0.32715. Wilderness Deathmatch wins were 194 versus 192. Duel wins were 185 each. One level-22 start at safety 100 reached 3,000 ticks. This checkpoint was withheld. [Scores](stride-next-referee/browser/scores.csv) · [Timeout](stride-next-referee/browser/timeouts.json) · [Decision](stride-next-referee/browser/study.json)

## Second update

The first holdout's failure became development data. The [second trainer](stride_stable.py) used two terminal decision leaves observed on that failure and the development timeout. It compared 32 shared parameter changes, then 16 independent combinations of the unchanged scores or any of three actions, then seven lookahead fits. Selection minimized timeouts, then maximized survival and utility, with ties resolved by proximity to the parent. No locations, opponents, seeds or preferred combat actions were added to inference. [Screen](stride-stable/screen.json.gz) · [Pairs](stride-stable/pair.json.gz) · [Fits](stride-stable/lines.json.gz)

The first screen winner cleared both new cases but reopened one old timeout. The pair winner reopened two others. The final fit preserved one endpoint of the learned lookahead and refitted the other. Of 19 historical failures, three disengaged, two won by knockout and 14 died. Both seats finished on all 19 starts. The first qualification failure disengaged at tick 75. The development failure died at tick 139. The broader matched and safety development panels describe the first screen winner only. [Training receipt](stride-stable/training.json) · [Final replay](stride-stable/final.json.gz) · [Regression tests](test_stride_stable.py)

## Final independent qualification

The [Referee](stride_stable_referee.py) used a disjoint schedule of 1,536 seeds and 9,728 starts for the [frozen policy](stride-stable/model.json). Neither venue changed its default during qualification. The first and second results are reported separately because the second policy trained on a failure from the first evaluation. [Arena](stride-stable-referee/qualification.json) · [Browser](stride-stable-referee/browser/study.json)

### Arena — qualified, automatic promotion withheld

| Measure | v14 · Break Contact | v15 · Stride |
|---|---:|---:|
| Escape utility | 0.95313 | 0.96094 |
| Survival / 1,024 | 1,007 | 1,020 |
| Verified disengagements / 1,024 | 945 | 948 |
| Deathmatch wins / 512 | 254 | 254 |
| Immediate pursuit wins / 256 | 254 | 254 |
| Delayed pursuit wins / 256 | 0 | 249 |
| Delayed west after contact / 256 | 128 | 0 |

The adjusted interval for the +0.781 percentage point Escape difference was [−0.098, +1.807]. Promotion requires a lower bound above zero. Against live v14, level-22 utility rose from 0.8750 to 0.8867 and level-30 from 0.9375 to 0.9570. Against the hunter both scored 1.0 at each level. Both recorded 257 westward events after contact in general Escape. Neither pursuit probe recorded any for Stride. [Records](stride-stable-referee/arena.json.gz) · [Breakdown and intervals](stride-stable-referee/qualification.json)

### Browser — five of five passed

Stride had zero timeouts across 768 level-22 Escape starts on 128 seeds, including repeated safety settings. All finished by tick 359. Of these results, 424 were logged as logout and 344 as knockout. At safety 50, Stride survived 148/256 level-22 starts and disengaged in 136. Across both levels at safety 50, it disengaged 343/512 times versus 85 for Reversal. Wilderness Deathmatch wins were 181 versus 183 and Duel wins were 168 versus 169. Both lower bounds cleared the −5 point margin. [Starts](stride-stable-referee/browser/starts.jsonl.gz) · [Scores](stride-stable-referee/browser/scores.csv) · [Paired bounds](stride-stable-referee/browser/paired.csv)

Safety changed 151/256 action signatures between 0 and 100. Settings 25 and 75 matched 50 on every comparison. Only two signatures changed between 50 and 100. The browser test still requires manual logout. [Safety](stride-stable-referee/browser/safety.csv) · [Packet and venue checks](stride-stable-referee/browser/study.json)

## Reproduction

From `control/bench/pvp`, verify the archived receipts with the commands below. The two local trainers run in order, with the first Referee run between them. For a new simulation of either fixed schedule, capture the matching packet log, then run the corresponding Referee script with `--run <unused-directory> --packets <log>`. Replaying the published seeds reproduces this comparison and does not provide another independent holdout. [First protocol](stride_next_referee.py) · [Final protocol](stride_stable_referee.py)

```sh
python3 stride_next_referee.py
python3 stride_stable_referee.py
python3 -m unittest test_stride_next test_stride_stable test_stride_next_referee test_stride_stable_referee
(cd ../../../server/webclient && STRIDE_NEXT=1 bun test src/bot/PvpAssistant.test.ts) >next.log 2>&1
(cd ../../../server/webclient && STRIDE_STABLE=1 bun test src/bot/PvpAssistant.test.ts) >stable.log 2>&1
```
