# Does holding an attack help Blue?

**Keep Frontier as the general fighter and Rush for level 30 escape. Fleet is unchanged.** A repeated hold increased the frequency of attacks and lowered direct DPS. Giving Blue one learned attack and then returning to Rush was the strongest of the new choices, but it did not establish a score improvement over Rush. [Study design](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165481171) · [Paired estimates](hold-results.json) · [Learning when to intervene](INTERVENE.md)

## Primary test

The [referee](hold_reply.py) ran 64 fresh seeds in both seats against each of three previously unseen level 30 escape sequences. All used safety 50. Red tried darts from tick 8 for up to 13 ticks, weave from tick 10 for up to 15 ticks and whip from tick 7 for up to 10 ticks. Red could end the sequence on a visible opposing spell, darts or melee protection respectively. [Red controller](../../../server/engine/tools/lockstep/hybrid.ts) · [Records](league/hold-primary.jsonl.gz)

| Fighter | Wins / draws / losses | Survival | Direct DPS dealt / received | Safety score |
|---|---:|---:|---:|---:|
| Frontier | 51 / 284 / 49 | 87.24% | 1.533 / 1.347 | 0.8307 |
| Immediate Rush | 56 / 263 / 65 | 83.07% | 2.109 / 1.911 | 0.8104 |
| One learned attack | 40 / 291 / 53 | 86.20% | 1.504 / 1.336 | 0.7938 |
| Free per-tick | 41 / 234 / 109 | 71.61% | 1.841 / 2.197 | 0.6797 |
| Repeated holds | 28 / 245 / 111 | 71.09% | 1.719 / 2.105 | 0.6417 |

Holding the [same learned weights](tick-reply-model.json) changed the safety score by −0.0380 relative to free selection (paired 95% interval −0.1073 to +0.0281). Direct DPS fell by 0.1223 (−0.2050 to −0.0434). The one-attack challenger lost 16 wins and avoided 12 deaths relative to Rush. Its score difference was −0.0167 (−0.0813 to +0.0495). [Primary results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165578471) · [Full results](hold-results.json)

## What changed in combat?

The [controller](../../../server/engine/tools/lockstep/attack-hold.ts) stores the concrete style after the timing filter dispatches a weapon request, attack or Flames command. It releases on a matching whip or dart animation or a two-blood-rune spend. It continues evaluating protection every tick. Eating, movement, escape and Entangle retain their normal priorities. A held action can remain unfinished at the end of a fight. Repeated holds started 9,812 times and completed 9,707 times. The single-attack candidate completed one hold in each of 384 starts. [Action order](../../../server/engine/tools/lockstep/tactics.ts) · [Counts](hold-results.json)

Rates below use 100 observed game ticks. Commands include retries. An attacking tick has at least one combat roll, including misses. The [referee](../../../server/engine/tools/lockstep/combat-audit.ts) observes combat independently of the actor. Positive direct hitmarks come from the [engine](../../../server/engine/tools/lockstep/pvp.ts). A replacement means a different weapon was requested before a roll. Intentional feints also qualify, so this cannot count actual cancellations. [Measurements](hold_reply.py)

| Per 100 ticks | Free | Held | Held minus free, paired 95% interval |
|---|---:|---:|---:|
| Weapon requests | 17.63 | 14.65 | −2.97 (−3.56 to −2.38) |
| Replacements | 7.29 | 1.05 | −6.24 (−6.47 to −6.00) |
| Attack commands | 17.07 | 24.92 | +7.85 (+7.13 to +8.55) |
| Cast commands | 8.78 | 9.31 | +0.52 (+0.10 to +0.95) |
| Attacking ticks | 17.27 | 19.50 | +2.23 (+1.78 to +2.66) |
| Positive hitmarks | 7.37 | 7.80 | +0.42 (+0.13 to +0.71) |

Mean time from tick 5 to the first subsequent positive hitmark fell from 9.24 ticks to 8.75 (difference −0.49, interval −1.20 to +0.28). The first roll at or after the cue took 1.39 ticks on average in both cases. Ranged rolls rose from 152 of 8,903 to 1,973 of 10,804. Average damage per positive hit fell from 9.99 to 8.82. The traces do not assign delayed damage to individual commands. [Combat totals](hold-results.json) · [Trace archive](league/hold-primary.jsonl.gz)

## Could Blue preserve feints?

The [inherited offense](../../../server/engine/tools/lockstep/style-offense.ts) can equip darts to feint after a whip swing. In a [separate exploratory test](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165588172), Blue held only explicit learned overrides. The same opponents faced four fighters on 64 new seeds, both seats. [Records](league/hold-explicit.jsonl.gz)

| Fighter | Wins / draws / losses | Ranged rolls | Direct DPS | Safety score |
|---|---:|---:|---:|---:|
| Rush | 56 / 259 / 69 | 36 | 2.073 | 0.8021 |
| Free per-tick | 45 / 237 / 102 | 159 | 1.854 | 0.7047 |
| Repeated holds | 27 / 247 / 110 | 2,018 | 1.658 | 0.6411 |
| Explicit overrides only | 32 / 235 / 117 | 213 | 1.722 | 0.6396 |

Leaving inherited requests free sharply reduced ranged attacks. The score changed by −0.0016 vs repeated holds (−0.0568 to +0.0536) and −0.0651 vs free selection (−0.1271 to −0.0042). [Follow-up results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165670519)

## Selection and counterplay

Blue tried the [previous attack weights](tick-reply-model.json) and three pairs of opposite perturbations, each with learned protection or Rush protection. Four of 14 candidates produced distinct outcome signatures in the [screen](league/hold-screen.jsonl.gz). The three leading distinct candidates advanced. The winner used Rush prayer and returned offense to Rush after one observed attack. On [validation](league/hold-validation.jsonl.gz) it scored 527 against Rush’s 526 in fifths of a win across 128 starts each. On the primary block all 384 of its first rolls were ranged at tick 7. [Frozen choices](hold-model.json) · [Selection record](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165543939)

Red [screened six follow-ups](league/hold-red.jsonl.gz) and [validated three](league/hold-final.jsonl.gz), maximizing Rush’s score minus twice the one-attack challenger’s score. It chose Fire Wave from tick 10 for 12 ticks. In the [fresh rematch](league/hold-rematch.jsonl.gz) each fighter won 19 times in 128 starts. The challenger had 17 deaths against Rush’s 20. Its paired score change was +0.0188 (−0.0860 to +0.1281). On [ordinary Red Open](league/hold-ordinary.jsonl.gz) the reply never activated and each experimental fighter matched Rush’s 32 wins and 20 deaths. [Counter results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165638285)

## Frontier checks at safety 50

Both challengers matched Frontier in the five-opponent historical panel on result, deaths, duration, direct damage, poison and switch log. Neither learned response activated. Each cell uses 32 seeds with both seats. Outside level 30 escape, the specialists share a Frontier fallback run. [Comparison fields](rush_gate.py) · [Detailed counts](hold-results.json)

| Mode | Level | Each challenger vs Frontier W / D / L | Each fighter vs historical panel W / D / L |
|---|---:|---:|---:|
| [Escape](league/hold-escape1.jsonl.gz) | 1 | 0 / 64 / 0 | 61 / 259 / 0 |
| [Escape](league/hold-escape30.jsonl.gz) | 30 | 7 / 50 / 7 | 119 / 199 / 2 |
| [Deathmatch](league/hold-deathmatch1.jsonl.gz) | 1 | 32 / 0 / 32 | 289 / 1 / 30 |
| [Deathmatch](league/hold-deathmatch30.jsonl.gz) | 30 | 32 / 0 / 32 | 298 / 0 / 22 |

## Next experiment

Train Blue to decide **when to intervene**. Replay the same opening against each Red strategy with Rush, a single dart attack, a single melee attack and a single spell. Learn the score difference from Rush using only observations available before the choice. Allow Blue to stay with Rush and give Red a reward for drawing out a poor intervention. Reserve new opponents and seeds for a frozen test. [Motivation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165578471)

## Reproduction

The [schedule](hold_reply.py) covers 1,840 training and selection starts and 7,936 evaluation starts across 440 distinct seeds. Training blocks begin at 101000000. The primary, rematch, ordinary, historical and exploratory tests start at 1011000000, 1012000000, 1013000000, 1014000000 and 1015000000. Each [safety score](referee.py) is win fraction plus 0.8 times survival fraction. The 5,000 paired bootstrap resamples keep both seats and every opponent for a seed together. An additional 108 replays with combat logging disabled matched all non-audit fields for the first two seeds in each instrumented block. [Verification](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8165670519)

From this directory, verify the archives with Python 3.12 and NumPy 2.3.5.

```sh
export OPENBLAS_NUM_THREADS=1
python3 hold_reply.py verify
python3 -m unittest test_hold_reply
```

For fresh engine runs, complete the [local engine setup](README.md#reproduce) and use Bun 1.3.14.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
python3 hold_reply.py train "$out" --jobs 7
python3 hold_reply.py evaluate "$out" --jobs 7
cmp "$out/hold-model.json" hold-model.json
cmp "$out/hold-results.json" hold-results.json
```
