# v15 · Stride

**Hold the release.** Keep v14 · Break Contact as Frontier in Arena and browser. The [first](stride-referee/qualification.json) and [second](stride-referee/second/qualification.json) independent local qualifications rejected promotion. The earlier autonomous research line is now [v16](V15-TRIO.md). Historical filenames, machine identifiers and archived results stay intact for replay.

## What changed

One shared [policy](../../../server/engine/tools/lockstep/tide.ts) adds 16 learned coefficients to v14 and retunes its navigation horizon. The inputs include safety, health, supplies, elapsed time, recent motion and changes in separation. The same learned adjustment applies to both long-route scores. It can change whether to take a route, but cannot change their relative ranking in a fixed state. Deathmatch retains the parent parameters. There is no assigned runner role, scripted direction, contact switch for Stride routing or hand-labelled action target. Browser authorization, contact expiry and manual logout remain in force. See the [trainer](stride_train.py), [client adapter](../../../server/webclient/src/bot/stride-candidate.ts) and [packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts).

The [first search](stride/training.json) evaluated 120 parameter sets over 4,320 starts, then screened and refined them on development data. The reward uses terminal wins, Escape utility, verified disengagement and a timeout penalty. The [second search](stride-b/training.json) used the first failures as regression cases. Its 18 finalists each faced 160 development starts. The Referee used new seeds for each frozen model. The two rounds have different opponents' draws and must be compared within each round. [Design and seed audit](stride_referee.py)

## Arena

Each round used 4,096 starts over 768 seeds. Entries list Stride first and live v14 second. West means displacement exceeding eight tiles westward. The delayed runner takes contact before departing. [First ledger](stride-referee/qualification.json) · [Revised ledger](stride-referee/second/qualification.json) · [Scoring](stride_referee.py)

| Measure | First | Revised |
|---|---:|---:|
| Immediate runner wins out of 256 | 252 / 252 | 240 / 253 |
| Delayed runner wins out of 256 | 248 / 0 | 199 / 0 |
| Delayed runner post-contact west | 0 / 128 | 0 / 128 |
| General Escape post-contact west | 0 / 256 | 1 / 256 |
| General Escape wins out of 1,024 | 481 / 11 | 312 / 9 |
| Survived out of 1,024 | 865 / 1,013 | 919 / 1,012 |
| Verified disengagements out of 1,024 | 383 / 968 | 585 / 947 |
| Escape utility at safety 50 | 0.6094 / 0.9673 | 0.7344 / 0.9565 |
| Deathmatch wins out of 512 | 253 / 253 | 256 / 256 |

The revised model won more fights while surviving less often and disengaging less often. Its paired utility difference was −0.2222 with interval [−0.2500, −0.1943]. The lower bound had to reach −0.05. The difference against the hunter was −0.3525 and against live v14 was −0.0918. The remaining west event was nine tiles on Escape22 seed 4161102007, seat 1. [Results](stride-referee/second/qualification.json) · [Starts](stride-referee/second/arena.json.gz)

## Browser

Each round used 5,120 local starts over 768 seeds, including a paired five-setting safety sweep. The browser harness retains the wire key `v14` for the candidate slot. Its SHA-256 identifies [Stride A](stride/model.json) or [Stride B](stride-b/model.json). Browser comparisons use Reversal. [First study](stride-referee/browser/study.json) · [Revised study](stride-referee/second/browser/study.json)

| Measure | First | Revised |
|---|---:|---:|
| Gates passed | 4/5 | 3/5 |
| Escape utility at 50, Stride / Reversal | 0.5957 / 0.3379 | 0.7314 / 0.3594 |
| Changed action signatures at 100 vs 0 | 169/256 | 150/256 |
| Survived at 0 → 100 | 182 → 180 | 195 → 196 |
| Disengaged at 0 → 100 | 154 → 135 | 172 → 159 |
| Escape timeouts across all settings | 6 | 5 |
| Deathmatch lower bound vs Reversal | −0.0098 | −0.0176 |
| Duel lower bound vs Reversal | 0.0000 | −0.0039 |

[First safety](stride-referee/browser/safety.csv) · [Revised safety](stride-referee/second/browser/safety.csv) · [First scores](stride-referee/browser/scores.csv) · [Revised scores](stride-referee/second/browser/scores.csv) · [First paired differences](stride-referee/browser/paired.csv) · [Revised differences](stride-referee/second/browser/paired.csv)

The safety setting reached the model at all five values. Changed actions alone do not establish improved survival. The revised safety gate also requires an invariant control. On seed 4160102015 seat 0, Reversal produced different action signatures at 50 and 75 in a full batch, identical signatures in isolation and a knockout at tick 500 in every replay. The gate remains failed. [Control replay](stride-referee/second/browser/control-replay.json) · [Gate definition](adaptive_browser_referee.py)

Stride B turned [v14's timeout](v14-browser-recheck/study.json) on seed 4173002108 into a verified escape in 87 ticks. It also finished all six first-round timeout cases, three by escaping and three by dying. [Regression checks](test_stride.py) · [Replay data](stride-b/joint.json.gz)

All [six first-round failures](stride-referee/browser/timeouts.json) reached contact expiry. The [five new failures](stride-referee/second/browser/timeouts.json) were at level 22 across four seeds, one failure at each safety setting. Two expired and three lost the target. Their longest uninterrupted periods of unlocked separation were 4, 0, 0, 7 and 7 ticks. None reached the required 11. For example, on seed 4160102076 the gap opened at tick 69, the lock cleared at 88 and the gap closed at 92. The Referee checked the replay action digests against the original records. Keep the stop rules and count these as failures. [Audit code](stride_referee.py)

## Reproduction

From this directory, verify the saved ledgers and run the regression suites.

```sh
python3 -m unittest test_stride test_stride_referee test_unified_referee test_aligned_arena_referee
python3 stride_referee.py
python3 stride_referee.py --second
```

To repeat the local simulations and diagnostic replays, use a scratch checkout. These commands rewrite the qualification evidence on the published splits.

```sh
set -e
scratch=$(mktemp -d)
(cd ../../../server/webclient && STRIDE_ARCHIVE=1 bun test src/bot/PvpAssistant.test.ts) >"$scratch/first.log" 2>&1
python3 stride_referee.py --run "$scratch/first" --packets "$scratch/first.log" --trace
(cd ../../../server/webclient && bun test src/bot/PvpAssistant.test.ts) >"$scratch/second.log" 2>&1
python3 stride_referee.py --second --run "$scratch/second" --packets "$scratch/second.log" --trace
```

To reconstruct the searches in a separate checkout, run these phases in order. The diagnostic factorial sweep is excluded from model selection.

```sh
set -e
python3 stride_train.py
python3 -c 'import stride_select as s; s.screen(s.search()); s.validate(); s.matched({"parent":s.BASE,**s.cleared()},4166100000,16)'
python3 stride_fit.py
python3 stride_refine.py
python3 -c 'from stride_refine import blend; blend()'
python3 -c 'import stride_freeze as f; f.sweep(); f.check_short(); f.arena_short(); f.select()'
python3 -c 'import stride_retry as b; b.replay(b.generate()); b.check(); b.regression({25:[4160002020],75:[4160000035,4160000051],100:[4160000043,4160000051]}); b.calibrate(); b.search(); b.assess(); b.freeze()'
```
