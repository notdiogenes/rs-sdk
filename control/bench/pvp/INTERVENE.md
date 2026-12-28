# When should Blue interrupt Rush?

**Keep Frontier as the general fighter and immediate Rush for level 30 escape.** Blue learned to defer or choose a single attack. Against three unseen Red tactics it scored 0.7786, behind Rush at 0.7984 and Frontier at 0.7964. Neither paired difference established a gain. An apparent advantage against reactive darts reversed on fresh seeds. Fleet is unchanged. [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165837282) · [Frozen choices](intervene-model.json) · [Results](intervene-results.json) · [Population self-play](POPULATION.md)

## Primary test at safety 50

The [independent referee](intervene_referee.py) reserved three reactive sequences from both searches. Each fighter faced the same 64 fresh seeds, three opponents and both seats for 384 level 30 escape starts. The [score](referee.py) is win fraction plus 0.8 times survival fraction. The 95% intervals use 5,000 paired bootstrap resamples, grouping every opponent and seat of one seed. [Fight records](league/intervene-primary.jsonl.gz)

| Fighter | Wins / draws / losses | Survival | Direct DPS dealt / taken | Score |
|---|---:|---:|---:|---:|
| Blue | 51 / 259 / 74 | 80.73% | 2.031 / 1.936 | 0.7786 |
| Rush | 57 / 255 / 72 | 81.25% | 2.222 / 2.050 | 0.7984 |
| Frontier | 45 / 281 / 58 | 84.90% | 1.549 / 1.435 | 0.7964 |

Blue scored **−0.0198 vs Rush** (−0.0807 to +0.0458) and **−0.0177 vs Frontier** (−0.0901 to +0.0604). It completed 234 dart interventions at tick 8 and 80 at tick 12. All 70 abstentions reproduced Rush’s result, deaths, duration, direct damage, poison and switch log. [Independent recount](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165951287) · [Matching fields](rush_gate.py)

| Reserved Red sequence | Blue W / D / L | Rush W / D / L | Frontier W / D / L | Blue minus Rush |
|---|---:|---:|---:|---:|
| Darts from tick 7, up to 16 ticks | 23 / 80 / 25 | 13 / 83 / 32 | 15 / 94 / 19 | +0.1219 |
| Weave from tick 9, up to 13 ticks | 14 / 92 / 22 | 24 / 84 / 20 | 15 / 94 / 19 | −0.0906 |
| Flames from tick 11, up to 17 ticks | 14 / 87 / 27 | 20 / 88 / 20 | 15 / 93 / 20 | −0.0906 |

Red could return early on visible melee protection, a spell or darts respectively. The original darts difference was +0.1219 (+0.0172 to +0.2281). We selected this opponent for a [separate confirmation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165929061) after viewing the primary results. [Red controller](../../../server/engine/tools/lockstep/hybrid.ts) · [Opponent estimates](intervene-results.json)

**The darts result reversed.** On 128 additional seeds in both seats, Blue finished 34 / 167 / 55, Rush 38 / 189 / 29 and Frontier 32 / 181 / 43. Blue scored −0.0969 vs Rush (−0.1547 to −0.0375) and −0.0297 vs Frontier (−0.1110 to +0.0539). The frozen model chose darts on 153 starts and stayed with Rush on 103. [Confirmation records](league/intervene-confirm.jsonl.gz) · [Recount](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8166006816)

## Did the timing decision help?

At tick 8 all three opponents produced identical feature vectors within each of the 128 matched seed and seat pairs. Blue chose early darts in 192 of 192 seat-0 starts and 42 of 192 seat-1 starts. Seat identity is absent from the [18 visible features](../../../server/engine/tools/lockstep/intervention.ts). The [diagnostics](intervene.py) reused the primary openings, so their comparisons are exploratory. [Seat counts](intervene-results.json) · [Timing test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165951287)

| Timing policy | W / D / L | Score | Score minus learned Blue |
|---|---:|---:|---:|
| [Always darts at 8](league/intervene-fixed.jsonl.gz) | 55 / 258 / 71 | 0.7953 | +0.0167 (−0.0297 to +0.0615) |
| [Always Flames at 8](league/intervene-fixed.jsonl.gz) | 47 / 265 / 72 | 0.7724 | −0.0063 (−0.0771 to +0.0656) |
| [Disable only tick 8](league/intervene-late.jsonl.gz) | 43 / 266 / 75 | 0.7557 | −0.0229 (−0.0807 to +0.0323) |

With tick 8 disabled, Blue used darts at tick 12 in 158 fights and abstained in 226. None of the timing comparisons established an advantage for learned Blue. [Results](intervene-results.json)

**Next test.** Train a policy that can wait for the first observable change in the opponent’s behavior. Compare it with Rush and a fixed dart attack on new opponents and seeds. Track the decisions and gains separately by seat. Require a gain over Rush on an independent repeat before considering promotion. [Motivation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165951287)

## What the agents learned

**Blue.** After the existing tick 5 cue, the [controller](../../../server/engine/tools/lockstep/rush-read.ts) can continue Rush or commit to one whip, darts or Flames attack at ticks 8, 12 or 16. Protection stays with Rush. The [hold](../../../server/engine/tools/lockstep/attack-hold.ts) ends on a matching visible swing or the two-blood-rune spend for Flames. The logs record observed completions. They do not establish that a hit dealt damage. [Training records](league/intervene-blue.jsonl.gz)

The [learner](intervene_blue.py) compared ten paths from each of 256 openings. The nine intervention paths matched Rush’s visible observations through their decision and completed 2,304 single attacks. Blue fit ridge regressions backward from tick 16, estimating the value of waiting with later policies trained without the current seed’s fold. All opponents and seats for each seed stayed together in eight folds. The selected penalty was 32. Blue acts only when the highest estimated gain exceeds 0.02. Its validation score was 1,011 in fifths of a win against 1,022 for Rush. [Model](intervene-model.json) · [Selection record](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165897963)

**Red.** The [search](intervene_red.py) prioritized repeatable interventions and ranked their cost against matched Rush returns. Ten sequences produced eight distinct results on the [screen](league/intervene-screen.jsonl.gz). Three reached [validation](league/intervene-final.jsonl.gz). Red selected a 19-tick weave from tick 7. Blue’s score difference vs Rush went from −0.0875 in validation to +0.0188 (−0.0844 to +0.1219) in the [fresh rematch](league/intervene-counter.jsonl.gz). Blue and Rush each won 13 times with 26 and 29 deaths respectively. Frontier won 15 with 7 deaths. On [ordinary Red Open](league/intervene-ordinary.jsonl.gz), Blue abstained and matched Rush with 29 wins and 12 deaths. Frontier won 13 with 21 deaths. [Audit](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165951287)

## Direct matches and historical checks

Each cell used 32 fresh seeds and both seats against each control and five prior opponents. No intervention activated. Outside level 30 escape all labels use Frontier. The three fighters’ historical records also matched exactly at level 30 escape. The single level 1 deathmatch draw was a mutual death. [Direct results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165983895) · [Referee](intervene_referee.py)

| Mode | Level | Blue vs Frontier W / D / L | Blue vs Rush W / D / L | Each fighter vs historical panel W / D / L |
|---|---:|---:|---:|---:|
| [Escape](league/intervene-escape1.jsonl.gz) | 1 | 0 / 64 / 0 | 0 / 64 / 0 | 56 / 262 / 2 |
| [Escape](league/intervene-escape30.jsonl.gz) | 30 | 6 / 52 / 6 | 6 / 52 / 6 | 138 / 176 / 6 |
| [Deathmatch](league/intervene-deathmatch1.jsonl.gz) | 1 | 32 / 0 / 32 | 32 / 0 / 32 | 293 / 1 / 26 |
| [Deathmatch](league/intervene-deathmatch30.jsonl.gz) | 30 | 32 / 0 / 32 | 32 / 0 / 32 | 302 / 0 / 18 |

## Reproduction

The [run records](intervene-results.json) contain 11,440 starts across 498 distinct seeds. Training and selection used 3,248 starts, the referee used 6,272, the separate darts confirmation used 768 and the timing diagnostics reused primary seeds for 1,152 additional starts. The [schedule](intervene.py) keeps the confirmation, main evaluation and training seeds disjoint.

Verify from this directory with Python 3.12 and NumPy 2.3.5.

```sh
export OPENBLAS_NUM_THREADS=1
python3 intervene.py verify
python3 -m unittest test_intervene test_intervene_blue test_intervene_red test_intervene_referee
```

For a fresh engine run after [local setup](README.md#reproduce), use Bun 1.3.14.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 intervene.py train "$out" --jobs 7
python3 intervene.py evaluate "$out" --jobs 7
cmp "$out/intervene-model.json" intervene-model.json
cmp "$out/intervene-results.json" intervene-results.json
```
