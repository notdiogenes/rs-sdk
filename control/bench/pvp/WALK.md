# Walking under at Wilderness level 30

**Keep the current arena policy.** Walking under reduced return hits against slower simulated opponents. Across all delays, the learned policy won 39.64% versus 39.63% for ordinary pressure and survived 71.98% versus 71.96%. Converting a freeze to a win within 30 ticks fell from 42.39% to 37.59%. Eventual conversion moved from 62.30% to 62.41%. [Held-out counts and paired intervals](walk-results.json)

## Does reaction time matter?

Each delay uses the same 4,608 starts and 427 confirmed freezes. The bot walked under in 251 fights per delay. Hits count positive combat hitmarks in the 24 ticks after impact. Both damage slots count, including two hits on one tick. Poison, misses and the impact tick are excluded. KO rates use all freezes, including terminal impacts. Wins require surviving the opponent's death. Survival includes draws and escapes. Both rates use all starts. [Scoring](walk_rl.py) · [Hitmarks](../../../server/engine/tools/lockstep/pvp.ts)

| Delay | Hits for / against | KO ≤30 | KO by end | Win | Survival |
|---|---:|---:|---:|---:|---:|
| Pressure (each) | 849 / 534 | 42.39% | 62.30% | 39.63% | 71.96% |
| 0 | 779 / 518 | 36.53% | 60.89% | 39.50% | 71.88% |
| 1 | 774 / 425 | 38.41% | 62.30% | 39.63% | 71.96% |
| 2 | 775 / 357 | 37.00% | 63.00% | 39.69% | 72.07% |
| 3 | 783 / 337 | 38.41% | 63.47% | 39.74% | 72.01% |

Three ticks versus zero reduced hits received by 181 while adding four landed. Net hits per freeze rose by 0.43 (paired 95% interval +0.32 to +0.55). Win rate rose by 0.24 percentage points (−0.04 to +0.52). These are simulated delays. The study did not measure human reaction times. [Delay comparisons](walk-results.json)

## Pressure → learned walking under

Each row pools four equally weighted delays over 768 starts. Hits are pooled totals after freezes. The next table shows per-fight means over the entire round. [Counts for every safety, mode, delay and policy](walk-results.json)

| Mode | Safety | Hits for / against | KO ≤30 | KO by end | Win | Survival |
|---|---:|---:|---:|---:|---:|---:|
| Escape | 0 | 532 / 252 → 542 / 224 | 53.85% → 50.00% | 66.15% → 64.23% | 29.17% → 29.00% | 73.44% → 73.47% |
| Escape | 50 | 968 / 684 → 869 / 477 | 6.42% → 6.65% | 27.52% → 29.36% | 19.27% → 19.53% | 87.89% → 87.83% |
| Escape | 100 | 252 / 148 → 236 / 93 | 51.43% → 48.57% | 62.86% → 63.57% | 15.10% → 15.14% | 96.22% → 96.42% |
| Deathmatch | 0 | 360 / 240 → 335 / 161 | 70.21% → 64.89% | 91.49% → 89.36% | 60.94% → 60.81% | 60.94% → 60.81% |
| Deathmatch | 50 | 800 / 520 → 698 / 428 | 37.00% → 30.25% | 68.00% → 71.50% | 54.17% → 54.62% | 54.17% → 54.62% |
| Deathmatch | 100 | 484 / 292 → 431 / 254 | 71.83% → 60.56% | 84.51% → 80.28% | 59.11% → 58.72% | 59.11% → 58.72% |

| Mode | Safety | Freezes | Full-fight hits for / against | Full-fight hits with walking |
|---|---:|---:|---:|---:|
| Escape | 0 | 65 | 12.42 / 11.52 | 12.40 / 11.51 |
| Escape | 50 | 109 | 12.00 / 11.74 | 12.02 / 11.70 |
| Escape | 100 | 35 | 10.67 / 10.33 | 10.66 / 10.31 |
| Deathmatch | 0 | 47 | 13.59 / 12.79 | 13.58 / 12.77 |
| Deathmatch | 50 | 100 | 13.90 / 13.44 | 13.91 / 13.43 |
| Deathmatch | 100 | 71 | 13.68 / 12.88 | 13.68 / 12.89 |

Safety 50 gained 8 wins with escape enabled and 14 in deathmatches. Safety 100 lost 12 deathmatch wins. The pooled change was +2 wins and +3 survivals across 18,432 delay-weighted results. The paired 95% intervals were −0.25 to +0.27 percentage points for wins and −0.19 to +0.23 for survival. A fixed one-tick step-out recorded 3,036 / 1,354 hits, 37.76% quick and 63.70% eventual conversion, 39.76% wins and 72.08% survival. Test that simpler rule independently before promotion. [Paired results](walk-results.json)

## How it works

- After a confirmed adjacent Entangle on the clear spawn row, the model chooses ordinary pressure or stepping out one or two ticks before the next expected spell. It estimates recovery from air rune use and tries to step back under after casting. It cancels if rooted or if the target leaves. Eating, retreat and prayer checks take priority. [Movement](../../../server/engine/tools/lockstep/walk-under.ts) · [Action order](../../../server/engine/tools/lockstep/tactics.ts)
- During the 24 ticks after a freeze, the simulated opponent cannot request fresh target clicks while stacked. Separation starts the assigned delay of zero to three ticks. Existing attacks, auto-retaliation, prayer, eating and escape remain available. The policy never sees the assigned delay. [Reaction and timing tests](../../../server/engine/test/pvp-duel.test.ts)
- The two training passes used 1,728 and 2,304 controls and 1,176 and 1,680 timing trials. The second included the first checkpoint in self-play. A regularized contextual bandit fits reward gains over pressure, averaging the four delays first. Reward adds 0.10 for a quick KO and 0.04 per net hit to the safety-weighted win and survival objective. [Training](walk-training.json) · [Learner](walk_rl.py) · [Weights](walk-model.json)
- The test used seeds 81300000–81300383, ordinary retreat rules, both seats and a mix of release, frozen self-play, darts, robes, rush, exit and tactical opponents. All 392 adjacent decisions were replayed for three policies and four delays (4,704 branches). Other starts share the control outcome. The 35 remaining impacts were checked at maximum delay. The 5,000 paired bootstrap samples resample seeds together with all associated seats, settings and delays. [Schedule](pursuit_rl.py) · [Evaluation](walk_rl.py)

## Reproduce

Use the [local benchmark setup](README.md#reproduce) in a packed checkout. The replay checks both Lite clients against direct observations and actions on seeds 81300034 (escape, safety 50, immediate, 160 frames) and 81300040 (deathmatch, safety 100, three ticks, 188 frames). [Replay checks](walk_rl.py) · [Comparator](mobile_compare.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 control/bench/pvp/walk_rl.py /tmp/rs-walk --jobs 4
cmp /tmp/rs-walk/walk-results.json control/bench/pvp/walk-results.json
python3 control/bench/pvp/walk_rl.py /tmp/rs-walk-lite --replay
python3 -m unittest discover -s control/bench/pvp
bun test server/engine/test/pvp-duel.test.ts server/engine/test/lockstep.test.ts
```
