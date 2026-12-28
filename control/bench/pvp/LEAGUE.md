# Red and Blue at safety 50

[Issue 235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8157592262) · [Frontier](FRONTIER.md) · [Held-out results](referee-results.json) · [Fight outcomes](league/)

**Blue improved escape wins against the five earlier releases.** It won 186 of 640 starts (29.06%) against 173 (27.03%) for Frontier. The paired gain was 2.03 percentage points (95% interval +0.31 to +3.91). Eleven extra wins came from level 30 and two from level 1. Survival rose by four starts, with an interval that includes zero.

The strongest Red counter in both training rounds was **Frontier itself**. Blue 2 learned to eat and retreat at the Sustain thresholds in escape. Giving Red zero weight on exactly the same training sample yields 172 held-out wins instead of 186. The extra weight improved the result here even though Red introduced no new strategy.

Blue's direct escape record against Frontier was 11 wins, 108 draws and 9 losses. All 64 level 1 duels ended in draws. The five-opponent improvement does not establish a head-to-head advantage.

**Deathmatch tied at 582 wins per 640 starts.** Blue 2 dealt an additional 0.021 HP per second (95% interval −0.010 to +0.051). The direct result was 67 wins and 61 losses. The paired intervals for the direct win margins include zero in both modes.

Blue 2 gained nine escape wins against Whip Feint and six against Tick. It dropped one each against Tactical and Classic Melee and tied the Classic Tribrid count. Direct escape damage rates increased on both sides, by 0.104 HP/s dealt and 0.043 HP/s received. Keep Frontier as the release and independently confirm the Sustain thresholds in escape before promotion.

All 4,864 training starts and 7,168 held-out starts were verified from the [compressed outcome logs](league/). The [verification script](verify_league.py) identified 3,840 repeated starts by matching the fighter configurations, seed and seat. Every repeated outcome matched.

## Escape against the five earlier releases

| Fighter | W / D / L | Win rate | Survival | Direct DPS dealt / received | Score |
|---|---:|---:|---:|---:|---:|
| Blue 2 | 186 / 450 / 4 | 29.06% | 99.38% | 2.784 / 1.333 | 1.0856 |
| Blue 1 | 172 / 458 / 10 | 26.88% | 98.44% | 2.689 / 1.289 | 1.0562 |
| Blue 2, history alone | 172 / 458 / 10 | 26.88% | 98.44% | 2.689 / 1.289 | 1.0562 |
| Red 2 | 173 / 459 / 8 | 27.03% | 98.75% | 2.680 / 1.290 | 1.0603 |
| Frontier | 173 / 459 / 8 | 27.03% | 98.75% | 2.680 / 1.290 | 1.0603 |

Paired changes in percentage points with 95% intervals.

| Comparison | Win rate | Survival |
|---|---:|---:|
| Blue 2 minus Frontier | +2.03 (+0.31 to +3.91) | +0.62 (-0.31 to +1.56) |
| Blue 2 minus Blue 1 | +2.19 (+0.47 to +4.06) | +0.94 (+0.00 to +2.03) |
| Blue 2 minus history alone | +2.19 (+0.47 to +4.06) | +0.94 (+0.00 to +2.03) |

## Deathmatch against the five earlier releases

| Fighter | W / D / L | Win rate | Survival | Direct DPS dealt / received | Score |
|---|---:|---:|---:|---:|---:|
| Blue 2 | 582 / 3 / 55 | 90.94% | 90.94% | 2.874 / 1.446 | 1.6369 |
| Blue 1 | 581 / 1 / 58 | 90.78% | 90.78% | 2.873 / 1.453 | 1.6341 |
| Blue 2, history alone | 582 / 3 / 55 | 90.94% | 90.94% | 2.874 / 1.446 | 1.6369 |
| Red 2 | 582 / 4 / 54 | 90.94% | 90.94% | 2.854 / 1.443 | 1.6369 |
| Frontier | 582 / 4 / 54 | 90.94% | 90.94% | 2.854 / 1.443 | 1.6369 |

Paired changes in percentage points with 95% intervals.

| Comparison | Win rate | Survival |
|---|---:|---:|
| Blue 2 minus Frontier | +0.00 (-1.56 to +1.56) | +0.00 (-1.56 to +1.56) |
| Blue 2 minus Blue 1 | +0.16 (-1.41 to +1.72) | +0.16 (-1.41 to +1.72) |
| Blue 2 minus history alone | +0.00 (+0.00 to +0.00) | +0.00 (+0.00 to +0.00) |

## Direct duels

Results are from the first fighter’s perspective.

| Mode | Match | W / D / L | Direct DPS dealt / received |
|---|---|---:|---:|
| Escape | Blue vs Frontier | 11 / 108 / 9 | 1.582 / 1.629 |
| Escape | Red vs Frontier | 7 / 114 / 7 | 1.518 / 1.518 |
| Escape | Blue vs Red | 11 / 108 / 9 | 1.582 / 1.629 |
| Deathmatch | Blue vs Frontier | 67 / 0 / 61 | 1.762 / 1.731 |
| Deathmatch | Red vs Frontier | 64 / 0 / 64 | 1.762 / 1.762 |
| Deathmatch | Blue vs Red | 67 / 0 / 61 | 1.762 / 1.731 |

## What the teams learned

[Blue](blue.py) fitted a table of decisions for each fight mode and Wilderness depth. It chose one of four policies for when to eat and when to retreat after food runs out. Each policy uses five bands of visible enemy HP. In deathmatch the retreat threshold is always zero. [Red](red.py) chose an attack policy per mode against a frozen Blue. Both used complete fight returns. The underlying Q weights, game rules, observation limits and tick execution stayed fixed.

| Training step | First seed | Starts | Opponents |
|---|---:|---:|---|
| [Blue 1](blue-initial.json) | 93000000 | 1,536 | Six Fleet releases with equal weight |
| [Red 1](red-initial.json) | 93100000 | 768 | Frozen Blue 1 |
| [Blue 2](blue-model.json) | 93001000 | 1,792 | Six releases collectively given half the weight, Red 1 given half |
| [Red 2](red-model.json) | 93110000 | 768 | Frozen Blue 2 |

All choices saw the same seeds in both seats. Blue used eight seeds per mode and depth, Red used sixteen. The score was win rate + 0.8 × survival rate. Ties favored Blue's incumbent and then option order. Red broke ties by total direct damage dealt minus received, then option order.

Red compared Frontier with five attack plans using the Whip Feint controller. Frontier's hybrid routing requires feint offense, so the comparison also changes the controller. Both rounds selected unchanged Frontier for both modes. The extra Red slot raised Frontier's effective weight from 1/6 to 7/12. All 256 repeated Red and Frontier starts in Blue's second batch matched apart from the rival label.

| Mode and depth | Blue 1 | Blue 2, history alone | Blue 2, including Red |
|---|---|---|---|
| Escape, 1 | Press | Press | Sustain |
| Escape, 30 | Frontier | Frontier | Sustain |
| Deathmatch, 1 | Sustain | Sustain | Sustain |
| Deathmatch, 30 | Sustain | Frontier | Frontier |

The history-only column uses Blue 2's exact games against the original six opponents, with Red's weight set to zero. Comparing the last two columns isolates the extra weight. Changing the training seeds alone also changed deep deathmatch. This experiment cannot measure the benefit of a distinct adaptive opponent or exclusive self-play.

## Independent scoring

The [referee](referee.py) reserved the [seed block](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8157592262) before training. Each mode used 32 new seeds at each of levels 1 and 30, with seats reversed for every matchup. The panel gave each fighter 640 starts per mode against Whip Feint, Tactical, Classic Tribrid, Tick and Classic Melee. The direct matches used 128 starts per pairing per mode on the same seeds. Repeated policies were played separately. Their records do not increase the number of independent seeds.

A win requires a surviving fighter and a dead rival. Draws include simultaneous deaths, boundary exits and loss of contact. Survival excludes simultaneous deaths. Direct DPS divides total non-poison HP removed by total elapsed ticks × 0.4 seconds. The 95% intervals use 5,000 paired bootstrap resamples of whole seeds within each depth, keeping seats and opponents together. They describe variation over evaluation seeds for these frozen fighters. Training was run once.

## Reproduce

Use the [local setup](README.md#reproduce) with Bun 1.3.14, Python 3.12 and NumPy. The training and scoring runs used the [Frontier engine](https://github.com/notdiogenes/rs-sdk/commit/2bbe9faee5b27b016c0ef68c4a96bb8699ab0554) in direct mode. From this directory, check the saved outcomes without running any fights.

```sh
export OPENBLAS_NUM_THREADS=1
python3 verify_league.py
python3 -m unittest test_blue test_red test_referee
```

To rerun the entire sequence, use a disposable checkout. The trainers write their checkpoints in this directory. The referee writes its report to the output directory.

```sh
set -e
export OPENBLAS_NUM_THREADS=1
out=$(mktemp -d)
for round in 1 2; do
    python3 blue.py "$out" "$round" --jobs 6
    python3 red.py "$out" "$round" --jobs 6
done
python3 referee.py "$out" --first 530469000 --count 32 --jobs 8
python3 verify_league.py --logs "$out"
```
