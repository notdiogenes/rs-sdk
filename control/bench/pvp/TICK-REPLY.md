# Can Blue choose its attack and protection every tick?

**Keep Frontier as the general fighter and immediate Rush as the level 30 escape specialist.** Blue’s learned policy lost 28 wins and 27 survivals relative to Rush against three unfamiliar Red strategies. It failed both selection and the independent test. No Fleet release changed. [Study plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164620856) · [Checkpoint](tick-reply-model.json) · [Paired estimates](tick-reply-results.json) · [Attack hold follow-up](HOLD.md)

## Primary test on unfamiliar opponents

Each fighter had 384 level 30 escape starts at safety 50. The [referee](tick_referee.py) held three Red behaviors out of both searches. Each strategy used 64 fresh seeds and both seats. The paired bootstrap kept the three strategies and both seats of each seed together. [Registered protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164643913) · [Fight records](league/tick-reply-reserved.jsonl.gz)

| Fighter | W / D / L | Win rate | Survival | Direct DPS dealt / taken | Safety score |
|---|---:|---:|---:|---:|---:|
| Per-tick Blue | 25 / 255 / 104 | 6.51% | 72.92% | 1.644 / 2.066 | 0.6484 |
| Immediate Rush | 53 / 254 / 77 | 13.80% | 79.95% | 1.887 / 1.880 | 0.7776 |
| Previous six-tick darts | 27 / 287 / 70 | 7.03% | 81.77% | 1.491 / 1.421 | 0.7245 |
| Frontier | 34 / 295 / 55 | 8.85% | 85.68% | 1.603 / 1.509 | 0.7740 |

Compared with Rush, per-tick Blue’s score fell **0.1292** (paired 95% interval −0.1964 to −0.0594). Its win rate fell 7.29 percentage points (−11.46 to −3.13) and survival fell 7.03 points (−13.02 to −1.04). Blue dealt 0.243 less direct damage per second and took 0.186 more. Rush had the highest observed score and Frontier the highest survival rate. [Primary outcome](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164739778) · [Full results](tick-reply-results.json)

| Red follow-up | Early exit cue | Per-tick Blue W / D / L | Rush W / D / L | Early exits against per-tick Blue |
|---|---|---:|---:|---:|
| Counter from tick 7 for up to 12 ticks | Blue equips darts | 7 / 88 / 33 | 22 / 82 / 24 | 49 / 128 |
| Flames from tick 8 for up to 9 ticks | Blue protects melee | 13 / 82 / 33 | 16 / 81 / 31 | 0 / 128 |
| Wave from tick 6 for up to 14 ticks | Incoming spell | 5 / 85 / 38 | 15 / 91 / 22 | 0 / 128 |

Red returned to its protection-aware attack after the cue or time limit. Against the candidate, only the first strategy ended early. Wave ran to its limit against all four fighters, so this test gives no evidence about an early Wave exit. [Red controller](../../../server/engine/tools/lockstep/hybrid.ts) · [End times](tick-reply-results.json)

## What cost Blue ground?

On a separate paired block against the original pivot and sustained weave, switching off the learned attack decisions brought survival back to Rush’s level. Disabling both learned decisions gives immediate Rush. [Isolation records](league/tick-reply-isolate.jsonl.gz) · [Results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164770768)

| Learned choices | Starts | Wins | Deaths | Safety score |
|---|---:|---:|---:|---:|
| Neither | 128 | 22 | 17 | 0.8656 |
| Prayer only | 128 | 21 | 17 | 0.8578 |
| Attack only | 128 | 19 | 24 | 0.7984 |
| Both | 128 | 17 | 29 | 0.7516 |

The joint score change vs Rush in this smaller diagnostic was −0.1141 (−0.2344 to +0.0125). Across the primary fights, Blue changed its preferred attack 15,767 times in 53,798 decisions. The [log](../../../server/engine/tools/lockstep/tick-reply.ts) counts preferences. It cannot establish how often a change interrupted an attack. [Decision counts](tick-reply-results.json)

**Next experiment.** Keep the per-tick observations, but compare free attack changes with keeping a weapon choice through the next observed swing or cast. Keep prayer changes independent. Record actual equip requests, successful attacks and ticks spent waiting for a hit before attributing the loss to weapon switching.

## Frontier checks at safety 50

Each cell used 32 fresh seeds in both seats against Frontier and against each of feint, field, tri, mixed and bis. Every historical matchup matched Frontier on result, duration, deaths, direct damage, poison and switch log. The per-tick reply never activated here. These runs check that the fallback still works. [Schedule and comparisons](tick_referee.py) · [Matching fields](rush_gate.py) · [Recount](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164885650)

| Mode | Level | Blue vs Frontier W / D / L | Blue vs five prior fighters W / D / L | Frontier vs five prior fighters W / D / L |
|---|---:|---:|---:|---:|
| [Escape](league/tick-reply-escape1.jsonl.gz) | 1 | 0 / 64 / 0 | 48 / 272 / 0 | 48 / 272 / 0 |
| [Escape](league/tick-reply-escape30.jsonl.gz) | 30 | 6 / 52 / 6 | 141 / 172 / 7 | 141 / 172 / 7 |
| [Deathmatch](league/tick-reply-deathmatch1.jsonl.gz) | 1 | 32 / 0 / 32 | 292 / 3 / 25 | 292 / 3 / 25 |
| [Deathmatch](league/tick-reply-deathmatch30.jsonl.gz) | 30 | 32 / 0 / 32 | 295 / 0 / 25 | 295 / 0 / 25 |

Outside level 30 escape the specialists share one Frontier fallback run per matchup, with a separate Frontier control against the five prior fighters. The three level 1 deathmatch draws were mutual deaths. The safety score is the win fraction plus 0.8 times the survival fraction. A mutual death earns neither credit. [Counts](tick-reply-results.json) · [Scoring](referee.py)

## How Blue and Red were selected

**Blue.** After the existing tick 5 cue, two linear policies score attacks and protection from 18 observable features every tick. Either choice can stay with Rush. A cross-entropy search trained ten candidates per generation for three generations on four opponents, using the top three duel scores to update the sampling distribution. The best policy from each generation faced Rush’s validation schedule. To qualify, it had to beat Rush overall and match or beat it against both the original pivot and the sustained weave. [Controller](../../../server/engine/tools/lockstep/tick-reply.ts) · [Search](tick_reply.py) · [Validation](league/tick-reply-validate.jsonl.gz)

Rush finished validation with 21 wins and 17 deaths in 128 starts. The strongest learned candidate, from the second generation, finished with 17 wins and 33 deaths. The selector retained Rush. The referee still tested the frozen learned candidate so we could measure where it lost ground. [Weights and scores](tick-reply-model.json) · [Validation decision](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164697311)

**Red.** Eight timed follow-ups competed to maximize Rush’s score minus twice the learned candidate’s score. Three finalists tied. The first, a three-tick whip starting at tick 6, matched the original pivot in all 512 paired comparisons across four fighters on fresh seeds. The table lists that outcome once. The raw `known` total includes both labels, so use the per-opponent results for comparisons. [Finalists](league/tick-reply-final.jsonl.gz) · [Matched fights](league/tick-reply-known.jsonl.gz) · [Comparison](tick-reply-results.json)

| Red opponent | Per-tick Blue wins / deaths | Rush wins / deaths | Darts wins / deaths | Frontier wins / deaths |
|---|---:|---:|---:|---:|
| Original pivot | 8 / 34 | 14 / 26 | 12 / 15 | 11 / 14 |
| Sustained weave | 19 / 8 | 27 / 1 | 19 / 0 | 25 / 0 |
| [Ordinary Red Open](league/tick-reply-ordinary.jsonl.gz) | 31 / 20 | 31 / 20 | 31 / 20 | 12 / 40 |
| [Eleven-tick whip from tick 9](league/tick-reply-distinct_test.jsonl.gz) | 13 / 36 | 11 / 30 | 10 / 25 | 10 / 21 |

Each entry covers 128 starts. The [follow-up search](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164719957) removed duplicates by comparing deaths, results, duration and damage. It found four alternatives and retested the top three on separate seeds. The [winner](tick-red-distinct.json) used the whip for eleven ticks. Against it, Blue gained two wins and suffered six more deaths than Rush. The paired score difference was −0.0219 (95% interval −0.1454 to +0.1031). [Results](tick-reply-results.json)

## Reproduction

The [training schedule](tick_reply.py) used 2,064 starts including selection. The [referee](tick_referee.py) evaluated 8,192 starts. Seeds began at 99000000 for training, 991100000 for unfamiliar Red strategies, 992100000 for known opponents, 993100000 for ordinary Red Open, 994100000 for Frontier checks, 995100000 for isolation and 996100000 for the distinct Red follow-up. [Intervals](referee.py) use 5,000 paired seed resamples. [Direct DPS](hybrid_report.py) excludes poison and uses 0.4 seconds per tick.

From this directory, reproduce the policy searches and all reported results from the [archived fights](league) with Python 3.12 and NumPy 2.3.5.

```sh
export OPENBLAS_NUM_THREADS=1
python3 tick_referee.py verify
python3 -m unittest test_tick_reply
```

To run the fights again after [local engine setup](README.md#reproduce), use Bun 1.3.14 and a fresh directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 tick_referee.py train "$out" --jobs 7
python3 tick_referee.py evaluate "$out" --jobs 7
cmp "$out/tick-reply-model.json" tick-reply-model.json
cmp "$out/tick-red-distinct.json" tick-red-distinct.json
cmp "$out/tick-reply-results.json" tick-reply-results.json
```
