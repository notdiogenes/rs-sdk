# v15 · Stride, distilled

**Hold promotion.** v14 · Break Contact remains Frontier. The Referee independently evaluated one [frozen checkpoint](distill/model.json) in Arena and simulated browser play. The earlier [v15 revisions](STRIDE.md) remain available for replay. [Arena decision](distill-referee/qualification.json) · [Browser decision](distill-referee/browser/study.json)

## Training

The [trainer](distill.py) paired [v14](unified/model.json) and [revised Stride](stride-b/model.json) by opponent, seat, equipment, seed and safety. The 3,840 [teacher starts](distill/teachers.json.gz) supplied 264,088 recorded decisions, capped at 160 eligible decisions per start. Training and calibration together used 13,272 starts. Historical timeout cases were development data. The Referee reserved separate seeds. [Training receipt](distill/training.json) · [Seed and hash checks](distill_referee.py)

The checkpoint retains all 230 v14 coefficients and adds one decision tree for Escape, shared by Arena and browser. The tree takes observations and safety, with no venue, scenario role, opponent identity or seed as inputs. The student runs without either teacher. Deathmatch uses the original combat path. [Routing code](../../../server/engine/tools/lockstep/tide.ts) · [Browser and Arena adapter](../../../server/webclient/src/bot/distilled-candidate.ts)

The tree scores the inherited combat order, direct route and alternate route independently. The previous learned adjustment moved both route scores together. The student can rank them separately, though neither teacher selected the direct head in the recorded examples. The legal routes, including the west detour, remain available. The training code supplies no action labels beyond teacher choices. Scripted runners supply opponents for the pursuit task. [Teacher records](distill/teachers.json.gz) · [Route tests](../../../server/engine/test/distilled-route.test.ts)

Escape utility uses survival weighted by safety and verified disengagement weighted by its complement. At safety 50 a surviving knockout scores 0.5 and a verified escape 1. Pursuit probes score sole wins. The earlier extra win bonus is removed. During distillation the teacher's return weights its demonstrated actions. Losing examples are discounted by the paired gap and timeouts supply negative examples. Selection considers timeouts and west displacement separately. [Objective](tide_study.py) · [Selection](distill.py) · [Rebuild tests](test_distill.py)

The [initial student](distill/validation.json.gz) cleared the 12 [old failures](distill/regression.json.gz) but timed out six times on a larger [sweep](distill/sweep.json.gz). [Fixed horizons](distill/timing.json.gz), [preference scaling](distill/sensitivity.json.gz) and [pruning](distill/pruning.json.gz) each left failures. Letting the student own the lookahead removed a second preference-dependent check in the inherited policy. Five students then finished the [expanded replay](distill/autonomy.json.gz), yet each had two timeouts in [new starts](distill/comparison.json.gz).

Final selection compared [other trees](distill/rescreen.json.gz), [linear safety slopes](distill/slopes.json.gz), [retention at a fixed ten-tile horizon](distill/retention.json.gz) and [separate safety extremes](distill/last.json.gz). The winner, `tree1h12_10`, ranges from 12 tiles at safety 0 to 10 at 100. It changed 79 of 128 paired signatures on the final development sweep and had one timeout. Its expanded regression had 23 escapes and 17 deaths in 40 starts. On v14's original timeout, seed 4173002108 seat 0, it died after 140 ticks. That regression remains open. [Training receipt](distill/training.json) · [Outcome records](distill/slopes.json.gz)

## Independent Arena results

The [Referee](distill_referee.py) ran 4,608 starts. No Arena timeouts or targeting errors occurred. The runner comparison uses the [previous Stride checkpoint](stride-b/model.json) and v14 on the same starts. [Qualification](distill-referee/qualification.json) · [Arena ledger](distill-referee/arena.json.gz)

| Measure | v14 | Previous Stride | Distilled Stride |
|---|---:|---:|---:|
| Immediate pursuit wins / 256 | 255 | 243 | 255 |
| Delayed pursuit wins / 256 | 0 | 203 | 252 |
| Delayed pursuit post-contact west / 256 | 128 | 0 | 0 |
| Escape sole wins / 1,024 | 6 | — | 133 |
| Survived / 1,024 | 1,016 | — | 1,023 |
| Verified disengagements / 1,024 | 969 | — | 889 |
| Escape utility at safety 50 | 0.96924 | — | 0.93359 |
| Deathmatch wins / 512 | 253 | — | 253 |

The student passed both pursuit retention checks. It had zero west events on either runner probe. In general Escape each policy moved over eight tiles west after contact 256 times, all against the level-30 hunter. Each disengaged on all 512 hunter starts. Against live v14 the utility gap was −7.129 percentage points. Overall the gap was −3.564 points with interval [−5.078, −2.051]. The lower bound missed the −5 point requirement. There were seven more survivors but 80 fewer disengagements. [Matched results](distill-referee/qualification.json) · [Per-fight records](distill-referee/arena.json.gz)

## Independent browser results

Four of five checks passed in 5,120 simulated starts. Equipment, packets, safety and Deathmatch passed. The venue check failed. Browser files retain the wire label `v14` for the candidate slot. Its hash identifies the frozen distilled policy. The comparison arm is Reversal. [Study](distill-referee/browser/study.json) · [Outcomes](distill-referee/browser/scores.csv)

| Neutral safety | Distilled | Reversal |
|---|---:|---:|
| Escape utility | 0.78223 | 0.34863 |
| Wilderness Deathmatch wins / 512 | 180 | 176 |
| Duel wins / 512 | 187 | 186 |

The [previous control discrepancy](stride-referee/second/browser/control-replay.json) followed preceding candidate games in a [crossover replay](distill-referee/crossover.json). The Referee placed controls first within each worker while preserving map coverage. Every control signature stayed fixed across the five settings. The student changed 152 of 256 signatures between 0 and 100. Survivors fell from 218 to 213, and settings 25 and 50 produced identical signatures. Passing the responsiveness check establishes neither monotonicity nor improved survival. [Safety sweep](distill-referee/browser/safety.csv) · [Paired scores](distill-referee/browser/paired.csv)

Three neutral Escape starts out of 512 timed out and seven more timed out in the sweep. All ten were level 22, across six distinct seeds. Six reached contact expiry and four lost the target. None reached 11 clear ticks. Authorization, stop and manual logout rules stayed in force. [Timeout evidence](distill-referee/browser/timeouts.json) · [Browser ledger](distill-referee/browser/starts.jsonl.gz)

## Reproduction

Run from this directory with the repository's engine fixtures, Bun, NumPy and scikit-learn 1.8.0. The [tests](test_distill.py) reconstruct the tree from saved teacher examples. The [Referee tests](test_distill_referee.py) check the frozen inputs and evidence. The [packet suite](../../../server/webclient/src/bot/PvpAssistant.test.ts) checks movement after one and five ticks at the old opening. The frozen student chose movement where the previous policy attacked. The attack packet is verified separately on open ground.

```sh
python3 -m unittest test_distill test_distill_referee test_stride test_stride_referee test_unified_referee test_aligned_arena_referee
python3 distill_referee.py
```

Use a scratch checkout to replay the full pipeline. It rewrites local artifacts on the recorded splits. The Referee rejects changes to the frozen hash. The crossover command replays the previous control discrepancy.

```sh
set -e
python3 distill.py
python3 distill_referee.py --crossover
scratch=$(mktemp -d)
(cd ../../../server/webclient && DISTILL=1 bun test src/bot/PvpAssistant.test.ts) >"$scratch/packets.log" 2>&1
python3 distill_referee.py --run "$scratch/raw" --packets "$scratch/packets.log"
```
