# Can Blue keep early pressure and change just one decision?

**Keep Frontier as the general fighter and immediate Rush as the level 30 escape specialist.** A short switch to darts improved survival against Red’s first change, and the effect repeated on independent seeds. Red then changed tactics again after showing the same cue. Against that opponent, darts lost 16 wins and four survivals relative to Rush. A tick 5 observation alone does not distinguish those opponents. No Fleet release changed. [Results](short-reply-results.json) · [Frozen policies](short-reply-model.json) · [Study design](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164249721) · [Per-tick follow-up](TICK-REPLY.md)

## What held up on independent seeds

Darts stood out in the first comparison across several options. We [registered a separate check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164378171) before using 256 more seeds and both seats against the original pivot. Darts gained **36 survivals in 512 starts** over Rush. Its survival rate rose 7.03 percentage points (paired 95% interval +2.14 to +11.91). The win rate difference of +1.37 points had a wider range of possible outcomes (−2.34 to +5.08). [Confirmation records](league/short-reply-confirm.jsonl.gz) · [Paired estimates](short-reply-results.json)

| Fighter | W / D / L | Wins | Survival | Direct DPS dealt / taken | Safety score |
|---|---:|---:|---:|---:|---:|
| Short darts response | 59 / 385 / 68 | 11.52% | 86.72% | 1.507 / 1.421 | 0.8090 |
| Immediate Rush | 52 / 356 / 104 | 10.16% | 79.69% | 2.001 / 1.995 | 0.7391 |
| Frontier | 63 / 372 / 77 | 12.30% | 84.96% | 1.536 / 1.403 | 0.8027 |

Darts dealt 0.494 less direct DPS and received 0.574 less than Rush. The score rose by 0.0699 vs Rush (+0.0117 to +0.1273). The difference from Frontier was only +0.0063 (−0.0500 to +0.0629). [Confirmation results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164445451)

## Main comparison and Red’s response

Red copied the opening that triggers Rush on tick 3. On tick 4 it switched attacks according to Blue’s protection. Both Red versions showed the same staff, distance and protection on tick 5. The second Red then began weaving manual spells into melee on tick 6. All new Blue options applied only on ticks 5–10 after a match. Both comparisons used safety 50, level 30 escape, 128 seeds and both seats. [Original pivot](league/short-reply-pivot.jsonl.gz) · [Second change](league/short-reply-rematch.jsonl.gz) · [Component controls](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164346991)

| Fighter | Original W / D / L | Score | Second change W / D / L | Score |
|---|---:|---:|---:|---:|
| Frontier | 34 / 182 / 40 | 0.8078 | 54 / 200 / 2 | 1.0047 |
| Immediate Rush, retained | 26 / 178 / 52 | 0.7391 | 62 / 194 / 0 | 1.0422 |
| Whip + melee protection, challenger | 16 / 205 / 35 | 0.7531 | 60 / 191 / 5 | 1.0188 |
| Previous tick 11 return | 23 / 185 / 48 | 0.7398 | 65 / 189 / 2 | 1.0477 |
| Darts only | 30 / 191 / 35 | 0.8078 | 46 / 206 / 4 | 0.9672 |
| Melee protection only | 25 / 199 / 32 | 0.7977 | 43 / 209 / 4 | 0.9555 |
| Whip only | 19 / 194 / 43 | 0.7398 | 71 / 177 / 8 | 1.0523 |

The primary comparison was the strongest distinct challenger from validation, whip plus melee protection, against immediate Rush on the original pivot. It traded ten wins for 17 survivals. The safety difference of +0.0141 (−0.0625 to +0.0875) was inconclusive. Against the second change the difference was −0.0234 (−0.0906 to +0.0438). [Main result](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164374255) · [Rematch](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164407871)

The other options are exploratory. Against the second change, darts fell 0.0750 below Rush (−0.1414 to −0.0063). Whip alone produced the most wins there but also eight deaths against Rush’s zero. The extra [whip control for the pivot](league/short-reply-pivot-components.jsonl.gz) and [whip control for the rematch](league/short-reply-rematch-components.jsonl.gz) isolate the two components of the frozen challenger. [All estimates](short-reply-results.json)

## Regression checks

Against ordinary Red Open the new cue never fired. Immediate Rush and the challenger each won 22/128 and died 20 times, compared with 9 wins and 39 deaths for Frontier. The safety advantage over Frontier was +0.2203 (+0.0953 to +0.3531). [Original Red Open fights](league/short-reply-open.jsonl.gz) · [Results](short-reply-results.json)

The three entries matched in each historical panel, including damage and fight length. Both Blue versions use Frontier in level 1 escape and both deathmatch settings. Each of those settings used one shared Blue entry plus a separate Frontier replay. The deathmatch draw was a mutual death. [Escape level 1](league/short-reply-escape1.jsonl.gz) · [Escape level 30](league/short-reply-escape30.jsonl.gz) · [Deathmatch level 1](league/short-reply-deathmatch1.jsonl.gz) · [Deathmatch level 30](league/short-reply-deathmatch30.jsonl.gz)

| Mode and opponent | Fighters | W / D / L | Wins | Survival | Direct DPS dealt / taken |
|---|---|---:|---:|---:|---:|
| Escape, five earlier releases | All three | 182 / 452 / 6 | 28.44% | 99.06% | 2.708 / 1.296 |
| Deathmatch, five earlier releases | All three | 579 / 1 / 60 | 90.47% | 90.47% | 2.831 / 1.452 |
| Escape against Frontier | Both Blues | 3 / 122 / 3 | 2.34% | 97.66% | 1.578 / 1.578 |
| Deathmatch against Frontier | Both Blues | 64 / 0 / 64 | 50.00% | 50.00% | 1.781 / 1.781 |

## What the two fighters learned

The [trainer](short_reply.py) selects among tactics from paired fight outcomes. The combat network and [previous opening read](PIVOT.md) stay fixed. The [controller](../../../server/engine/tools/lockstep/tactics.ts) changes only the local attack or protection preference after a [visible match](../../../server/engine/tools/lockstep/rush-read.ts). Food, movement, armed specials, spell queues and prayer cooldowns remain in force. A trigger records activation of that preference, not a guaranteed hit or prayer change.

- **Blue** screened five attacks crossed with three protection choices in [480 starts](league/short-reply-screen.jsonl.gz). The leading attack-only, prayer-only and combined options faced immediate Rush in [384 validation starts](league/short-reply-validation.jsonl.gz). Immediate Rush won 12/96 with 16 deaths. The strongest distinct option won 9 with 16 deaths. Immediate Rush retained the selection. The distinct option remained available for testing. [Blue selection](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164316870)
- **Red** kept the same first change and trained 12 follow-ups at ticks 6 and 10 in [576 starts](league/short-reply-red.jsonl.gz). The objective was immediate Rush’s score minus twice the challenger’s score. The tick 6 weave won the [384-start validation](league/short-reply-redcheck.jsonl.gz), though none of the finalists lowered the challenger’s score relative to Rush in validation. [Freeze record](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164336031)

**Next test.** Preserve early pressure and compare a one-tick decision with the six-tick commitment. Let Blue reconsider on the first visible attack or weapon change after tick 5. Train against both Red behaviors and reserve other follow-ups for evaluation. Require gains against the first pivot without a score loss against the second change. [Rematch evidence](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8164407871)

## Reproduction

The [schedule](short_reply.py) contains 1,824 training and validation starts and 8,704 evaluation starts. Training blocks start at 98500000, 98501000, 98502000 and 98503000. Tests use 985100000–985100127 for the first pivot, 986100000–986100127 for the second change, 987100000–987100063 for ordinary Red Open, 988100000–988100127 for the historical panels and 989100000–989100255 for independent darts confirmation. Component controls intentionally reuse their comparison seeds. Every matchup includes both seats. [Score](referee.py) is wins per start plus 0.8 times survival rate. Integer training scores use five times wins plus four times survivals. Each interval uses 5,000 paired seed resamples keeping seats together. [Direct DPS](hybrid_report.py) uses 0.4 seconds per tick and excludes poison.

In the [machine-readable results](short-reply-results.json), `previous` is immediate Rush and `return` is the prior tick 11 fallback. Each block names its experimental `reply` because the independent confirmation uses darts. From this directory, verify the saved records with Python 3.12 and NumPy 2.3.5.

```sh
export OPENBLAS_NUM_THREADS=1
python3 short_reply.py verify
python3 -m unittest test_short_reply
```

For a fresh replay after [local engine setup](README.md#reproduce), use Bun 1.3.14 and a new output directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 short_reply.py train "$out" --jobs 7
python3 short_reply.py test "$out" --jobs 7
cmp "$out/short-reply-model.json" short-reply-model.json
cmp "$out/short-reply-results.json" short-reply-results.json
```
