# Three individual Adaptive Counterplay trials

**Advance Reserve for another Escape test. Keep Adaptive as the reference in Deathmatch.** Reserve added 15 direct Escape wins, 12 at level 22 and three at level 30. Split had the highest win rate against the four other opponents in each mode, but both paired intervals included zero. Confirm lost 15 direct Deathmatch wins. [Scores](counter-trials/scores.csv) · [Paired changes](counter-trials/paired.csv)

## Head to head against Adaptive Counterplay

Each row covers 96 starts per level. Win rates count all starts. The last column compares wins on the same seeds and sides with Adaptive facing the same opponent, in percentage points. [Scores](counter-trials/scores.csv) · [Paired 95% intervals](counter-trials/paired.csv)

| Mode | Fighter | Wins 22 | Wins 30 | Win rate | Survival | DPS out | DPS in | Net DPS | Net reserve | Change in wins (95% interval) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 48 | 47 | 49.48% | 50.52% | 2.96 | 2.96 | 0.00 | 0.00 | Reference |
| Escape | Confirm | 45 | 49 | 48.96% | 48.96% | 3.04 | 2.99 | 0.06 | 2.29 | -0.52 (-7.29 to +6.25) |
| Escape | Reserve | 60 | 50 | 57.29% | 57.81% | 3.08 | 2.89 | 0.19 | 7.62 | +7.81 (+2.60 to +13.54) |
| Escape | Split | 46 | 43 | 46.35% | 46.35% | 2.88 | 3.04 | -0.16 | -6.18 | -3.12 (-9.90 to +3.66) |
| Deathmatch | Adaptive | 48 | 48 | 50.00% | 50.00% | 2.97 | 2.97 | 0.00 | 0.00 | Reference |
| Deathmatch | Confirm | 36 | 45 | 42.19% | 42.19% | 3.02 | 3.21 | -0.19 | -7.17 | -7.81 (-13.54 to -2.08) |
| Deathmatch | Reserve | 49 | 47 | 50.00% | 50.00% | 2.95 | 2.95 | -0.01 | -0.24 | +0.00 (-5.73 to +5.21) |
| Deathmatch | Split | 51 | 53 | 54.17% | 54.17% | 2.90 | 2.94 | -0.04 | -1.63 | +4.17 (-2.08 to +9.90) |

## Barrage, Combined, Red 4 and Blue 4

Each row covers 384 starts per level. Win rates count all starts. The last column compares wins on the same seeds and sides with Adaptive facing the same opponent, in percentage points. [Scores](counter-trials/scores.csv) · [Paired 95% intervals](counter-trials/paired.csv)

| Mode | Fighter | Wins 22 | Wins 30 | Win rate | Survival | DPS out | DPS in | Net DPS | Net reserve | Change in wins (95% interval) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 233 | 222 | 59.24% | 59.38% | 3.17 | 2.90 | 0.27 | 10.27 | Reference |
| Escape | Confirm | 214 | 227 | 57.42% | 57.55% | 3.13 | 2.92 | 0.21 | 8.10 | -1.82 (-5.60 to +1.82) |
| Escape | Reserve | 235 | 220 | 59.24% | 59.64% | 3.14 | 2.91 | 0.23 | 8.95 | +0.00 (-3.26 to +3.12) |
| Escape | Split | 236 | 247 | 62.89% | 63.02% | 3.16 | 2.86 | 0.30 | 11.79 | +3.65 (-0.39 to +7.55) |
| Deathmatch | Adaptive | 231 | 229 | 59.90% | 59.90% | 3.21 | 2.89 | 0.33 | 12.73 | Reference |
| Deathmatch | Confirm | 226 | 237 | 60.29% | 60.29% | 3.31 | 3.00 | 0.31 | 11.83 | +0.39 (-2.86 to +3.52) |
| Deathmatch | Reserve | 235 | 235 | 61.20% | 61.20% | 3.24 | 2.90 | 0.34 | 13.11 | +1.30 (-0.78 to +3.39) |
| Deathmatch | Split | 235 | 248 | 62.89% | 62.89% | 3.28 | 2.86 | 0.42 | 16.11 | +2.99 (-0.52 to +6.51) |

## Combat and food against Adaptive

Meals are mean sharks used per start. Net reserve is our remaining HP plus 20 per uneaten shark, less the opponent’s equivalent. First freeze measures the change in that lead over the first hold, capped at 20 ticks and zero without a hold. [Accounting](refinements.py) · [All metrics](counter-trials/scores.csv)

| Mode | Fighter | Ticks | Meals | Rival meals | Net damage | First freeze | Held DPS out | Held DPS in | Refreeze % | Incoming magic protected % |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Adaptive | 99.10 | 1.72 | 1.72 | 0.00 | 8.01 | 3.95 | 2.97 | 6.50 | 29.13 |
| Escape | Confirm | 98.88 | 1.74 | 1.80 | 2.29 | 9.78 | 4.06 | 2.96 | 4.95 | 31.84 |
| Escape | Reserve | 99.18 | 1.69 | 1.81 | 7.62 | 9.70 | 4.08 | 2.90 | 5.18 | 22.03 |
| Escape | Split | 99.08 | 1.76 | 1.66 | -6.18 | 10.73 | 3.82 | 2.99 | 6.60 | 41.22 |
| Deathmatch | Adaptive | 100.68 | 1.79 | 1.79 | 0.00 | 6.15 | 3.96 | 3.04 | 3.63 | 32.79 |
| Deathmatch | Confirm | 94.80 | 1.77 | 1.70 | -7.19 | 7.04 | 4.10 | 3.30 | 1.38 | 36.01 |
| Deathmatch | Reserve | 100.49 | 1.78 | 1.75 | -0.25 | 7.54 | 3.86 | 2.96 | 5.33 | 24.26 |
| Deathmatch | Split | 101.73 | 1.77 | 1.71 | -1.62 | 8.21 | 4.00 | 2.97 | 4.50 | 48.41 |

## What changed

- **Reserve** turned 28 direct Escape starts into wins and gave up 13 wins. At level 22 it gained 16 and lost four. At level 30 it gained 12 and lost nine. It paused 138 times across 117 direct Escape starts and resumed 70 times. The Referee found a true deficit of at least 10 HP at every direct pause. One of 385 field Deathmatch pauses missed that threshold. The rule measures an existing deficit and does not establish its cause. [Matched changes](counter-trials/paired.csv) · [Decisions](counter-trials/scores.csv) · [Audit](counter_trials_referee.py)
- **Confirm** raised direct Deathmatch outgoing DPS from 2.97 to 3.02 but incoming DPS rose from 2.97 to 3.21. The mean ending reserve fell by 7.17 HP. [Metrics](counter-trials/scores.csv) · [Changes](counter-trials/differences.csv)
- **Split** gained 27 wins against Barrage in Escape and 16 in Deathmatch. Against Combined it changed no wins in either mode. Against Adaptive it improved the first-freeze swing by 2.72 HP in Escape while losing 6.18 HP in ending reserve. [Paired effects](counter-trials/paired.csv)

## Interpretation and limits

The Referee checked 7,680 starts across 192 held-out seeds, with 746,204 ticks and zero timeouts. The Escape sample recorded no stair starts, logouts or wilderness exits. These matches cannot establish how well the changes prevent those escapes. [Per-start data](counter-trials/starts.csv.gz) · [Scores](counter-trials/scores.csv)

Paired intervals use 5,000 bootstrap draws within each level, retaining both sides and all relevant rivals for each seed. Intervals are pointwise, without a correction for multiple comparisons. The [full differences](counter-trials/differences.csv) compare each variant with Adaptive across outcomes, damage, food, spell accuracy, prayers, freeze timing, movement and trigger counts. A blank rate has no denominator. [Bootstrap](ice_duel_referee.py) · [Referee](counter_trials_referee.py)

## Experiment

Each candidate starts with the [frozen Adaptive Counterplay policy](adaptive-counter/policies.json). The local Referee tests it directly against that parent, then against Barrage, Combined, Red 4 and Blue 4 on identical starts. Each mode and level has 48 fresh seeds with two starting sides, safety 50, Goondelf equipment and two sharks. The direct reference is Adaptive playing itself. The four other opponents form the equally weighted field. [Schedule](counter_trials.py) · [Referee](counter_trials_referee.py) · [Isolation tests](test_counter_trials.py)

- **Confirm** keeps the offensive rule. A timed defensive switch requires both repeated spell cues and two nearby changes from melee to magic protection within the observation window.
- **Reserve** suspends both counterplay decisions after five consecutive ticks with active evidence and an estimated HP-plus-food deficit of at least 10. It retains the ordinary Barrage behavior until estimated parity. A shark counts for 20 HP.
- **Split** gives the two triggers independent control. Repeated opponent prayer changes adjust offensive casting. Repeated spell cues control the defensive prayer switch, including when the offensive trigger is active.

[Decision rules](../../../server/engine/tools/lockstep/ice-counter.ts) · [Reserve estimate](../../../server/engine/tools/lockstep/blue-tactics.ts) · [Engine tests](../../../server/engine/test/ice-counter.test.ts)

Only Split needed a timing search. With the other timing fixed, each channel tried five settings. The shared reference played once per start. The search used 1,800 training starts, then 1,600 validation starts for the four combinations of the top two settings per channel. Both modes chose seven ticks for casting and eight for the timed defensive switch. Network weights stayed fixed. [Training](counter-trials/train.csv.gz) · [Validation](counter-trials/validation.csv.gz) · [Ranking](counter-trials/selection.csv) · [Selected policies](counter-trials/policies.json)

## Reproduce

From this directory, check the [saved trials](counter-trials/starts.csv.gz) and [regression tests](test_counter_trials.py).

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 counter_trials_referee.py verify
python3 -m unittest test_counter_trials test_adaptive_counter
~~~

To rerun the [local schedule](counter_trials.py) in a clean checkout with dependencies installed, use the following commands.

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 counter_trials_referee.py train --raw "$raw/train" --jobs 5
python3 counter_trials_referee.py test --raw "$raw/test" --jobs 5
~~~
