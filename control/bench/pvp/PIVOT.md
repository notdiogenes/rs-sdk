# Can Red fool Blue’s opening read?

**Yes. Keep Frontier as the general fighter and retain the previous tick 3 Blue as the level 30 specialist.** Red copied the opening, then changed its attacks on tick 4. Blue entered Rush in 256/256 fights. The new Blue recognized the change every time, but returning to Frontier on tick 11 cost three wins and six survivals compared with staying in Rush. The interval for the score difference includes zero. No Fleet release changed. [Frozen model](pivot-model.json) · [Paired results](pivot-results.json) · [Previous study](RUSH-GATE.md) · [Short attack and protection responses](SHORT-REPLY.md)

## Main test at safety 50

Each row covers 128 fresh seeds and both seats in level 30 escape. Frontier is the general benchmark, previous Blue is the best of the two Blue policies on the pivot, and current Blue is the new candidate. Both Blues use the same tick 3 opening read. Current Blue alone can return to Frontier. [Registered test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161558428) · [Frozen choices](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161650220) · [Fight records](league/pivot-primary.jsonl.gz)

| Opponent | Fighter | W / D / L | Wins | Survival | Direct DPS dealt / taken | Score |
|---|---|---:|---:|---:|---:|---:|
| Red pivot | Current Blue | 28 / 172 / 56 | 10.94% | 78.13% | 1.967 / 1.993 | 0.7344 |
| Red pivot | Previous Blue | 31 / 175 / 50 | 12.11% | 80.47% | 2.003 / 2.024 | 0.7648 |
| Red pivot | Frontier | 26 / 190 / 40 | 10.16% | 84.38% | 1.525 / 1.469 | 0.7766 |
| Original Red Open | Current Blue | 52 / 166 / 38 | 20.31% | 85.16% | 2.134 / 1.725 | 0.8844 |
| Original Red Open | Previous Blue | 52 / 166 / 38 | 20.31% | 85.16% | 2.134 / 1.725 | 0.8844 |
| Original Red Open | Frontier | 19 / 182 / 55 | 7.42% | 78.52% | 1.916 / 2.264 | 0.7023 |

The main comparison against the pivot was **−0.0305** safety score for current vs previous Blue (paired 95% interval −0.0969 to +0.0375). Previous Blue vs Frontier was −0.0117 (−0.0852 to +0.0602). The pivot triggered the read reliably, but the main test leaves its effect on the score uncertain. Against original Red Open, neither Blue returned to Frontier. Both beat Frontier by +0.1820 (+0.1063 to +0.2594). [Estimates](pivot-results.json) · [Primary result](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161692495)

## What if Blue waits before entering Rush?

After the main result, a [separate exploratory test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161704847) used the original [Frontier training observations](league/rush-gate-fit.jsonl.gz) through tick 5. The later entry required at least eight matching Red examples and no matching examples from other opponents. These are different seeds from the main comparison. [Timing records](league/pivot-waiting.jsonl.gz)

| Opponent | Delayed activations | Tick 5 W / D / L | Previous Blue W / D / L | Frontier W / D / L |
|---|---:|---:|---:|---:|
| Red pivot | 0 / 128 | 14 / 94 / 20 | 9 / 84 / 35 | 14 / 94 / 20 |
| Original Red Open | 128 / 128 | 4 / 85 / 39 | 23 / 88 / 17 | 3 / 97 / 28 |

Waiting avoided every imitation but lost 19 wins and 22 survivals against original Red Open. The next experiment should preserve early pressure and learn the next attack or protection choice after the cue. [Timing comparison](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161760468)

## Other Red finalists

Each alternative triggered both Blues on tick 3 in all 64 starts. The new return fired zero times. Red’s manual Wave change cost both Blues nine wins relative to Frontier. The two counter timings favored Blue. These comparisons are exploratory. [Fight records](league/pivot-finalists.jsonl.gz) · [Breakdown](pivot-results.json)

| Red change | Previous and current Blue W / D / L | Frontier W / D / L |
|---|---:|---:|
| Tick 4 manual Wave | 16 / 48 / 0 | 25 / 36 / 3 |
| Tick 8 counter | 3 / 51 / 10 | 0 / 40 / 24 |
| Tick 12 counter | 5 / 45 / 14 | 2 / 43 / 19 |

## Historical regression checks

On the five earlier releases, current Blue, previous Blue and Frontier matched on every start, including damage and duration. Neither Blue entered Rush in these panels or in direct duels with Frontier. Level 1 and deathmatch use unchanged Frontier in the new candidate. Both deathmatch draws were mutual deaths. [Panel and direct results](pivot-results.json)

| Mode and match | Fighters | W / D / L | Win rate | Survival | Direct DPS dealt / taken |
|---|---|---:|---:|---:|---:|
| Escape panel | All three | 197 / 436 / 7 | 30.78% | 98.91% | 2.720 / 1.296 |
| Deathmatch panel | All three | 597 / 2 / 41 | 93.28% | 93.28% | 2.888 / 1.458 |
| Escape against Frontier | Both Blues | 8 / 112 / 8 | 6.25% | 93.75% | 1.661 / 1.661 |
| Deathmatch against Frontier | Both Blues | 64 / 0 / 64 | 50.00% | 50.00% | 1.678 / 1.678 |

Records by Wilderness level are available for [escape 1](league/pivot-escape1.jsonl.gz), [escape 30](league/pivot-escape30.jsonl.gz), [deathmatch 1](league/pivot-deathmatch1.jsonl.gz) and [deathmatch 30](league/pivot-deathmatch30.jsonl.gz).

## Training and decisions

- **Red** kept the original opening through tick 3. The [controller](../../../server/engine/tools/lockstep/tactics.ts) then changed to guard pressure, kite movement and confirmed prayer changes with one of nine attack policies. The [screen](league/pivot-screen.jsonl.gz) tested 27 candidates at ticks 4, 8 and 12 in 864 starts. Four advanced to [validation](league/pivot-validation.jsonl.gz) for another 512 starts. Red maximized Frontier’s score minus twice previous Blue’s score, rewarding both a low Blue score and a relative penalty for switching. Tick 4 protection-aware switching won both stages. [Red selection](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161614548)
- **Blue** used 192 [post-trigger traces](league/pivot-traces.jsonl.gz) to find the earliest frame with maximum coverage of the pivot. A cue needed eight or more pivot examples and zero ordinary matches. All 96 pivot examples showed distance 1, a staff, magic protection, no dagger and no incoming spell on tick 5. The [read](../../../server/engine/tools/lockstep/rush-read.ts) uses these visible features without opponent labels, seeds or referee state. It can return only once. Existing cooldowns and pending casts persist. [Fitted rule](pivot-model.json)
- **Selection** used 768 additional [validation starts](league/pivot-blue.jsonl.gz). Returning on tick 11 kept 11 wins and cut deaths from 20 to 17 against the pivot. Earlier returns on ticks 5 and 7 won 10 and 9 fights respectively. All four choices tied on ordinary Red Open. A change required a higher score against the pivot and no loss on ordinary Red Open. The combat networks remained fixed. [Validation rule](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161596312) · [Checkpoint](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8161650220)

## Reproduction

The [trainer and evaluator](pivot.py) ran 2,336 training and validation starts and 7,232 test starts. All used both seats at safety 50. The four training blocks begin at 98200000, 98201000, 98202000 and 98203000. Fresh test seeds were 980100000–980100127 for the primary comparison, 981100000–981100127 for historical and direct comparisons, 983100000–983100031 for the other finalists and 984100000–984100063 for delayed entry. The last block is a separate follow-up. Each comparison uses 5,000 paired bootstrap resamples of seeds within a block, keeping both seats together. [Scoring](referee.py) uses wins per start plus 0.8 times survival. [Direct DPS](hybrid_report.py) excludes poison and uses 0.4 seconds per tick.

From this directory, verify the archived results using Python 3.12 and NumPy 2.3.5.

```sh
export OPENBLAS_NUM_THREADS=1
python3 pivot.py verify
python3 -m unittest test_pivot
```

To replay the full study with Bun 1.3.14 after [local engine setup](README.md#reproduce), use a fresh output directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 pivot.py train "$out" --jobs 7
python3 pivot.py test "$out" --jobs 7
cmp "$out/pivot-model.json" pivot-model.json
cmp "$out/pivot-results.json" pivot-results.json
```
