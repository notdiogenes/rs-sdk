# Adaptive Counterplay · local Referee

**Keep Combined as the overall benchmark.** Adaptive gained 14.06 percentage points over Barrage in Escape (paired 95% interval +9.38 to +18.75). The Deathmatch change was −0.39 points (−3.65 to +2.73). Against Combined's aggregate win rate, Adaptive was 0.78 points behind in Escape and 1.43 behind in Deathmatch. Both intervals against Combined include zero. [Scores](adaptive-counter/scores.csv) · [Paired changes](adaptive-counter/paired.csv)

## Head to head

Adaptive played 96 starts per opponent, mode and level. Damage rates and ending HP plus food leads below pool both levels. The last column compares Adaptive and Barrage against the same opponent on identical starts. [Results](adaptive-counter/scores.csv) · [Deltas](adaptive-counter/differences.csv)

| Mode | Opponent | Wins 22 | Wins 30 | Win rate | DPS out | DPS in | Net reserve | Change vs Barrage (pp) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Escape | Barrage | 52 | 47 | 51.56% | 3.01 | 2.96 | 1.90 | +1.56 |
| Escape | Combined | 48 | 49 | 50.52% | 3.22 | 3.20 | 0.41 | +0.00 |
| Escape | Red 4 | 64 | 69 | 69.27% | 3.39 | 2.69 | 26.78 | +28.12 |
| Escape | Blue 4 | 63 | 68 | 68.23% | 3.34 | 2.69 | 25.05 | +26.56 |
| Deathmatch | Barrage | 35 | 40 | 39.06% | 2.73 | 3.05 | -13.09 | -10.94 |
| Deathmatch | Combined | 51 | 55 | 55.21% | 3.33 | 3.15 | 6.55 | +0.00 |
| Deathmatch | Red 4 | 76 | 66 | 73.96% | 3.34 | 2.62 | 28.12 | -2.60 |
| Deathmatch | Blue 4 | 60 | 73 | 69.27% | 3.17 | 2.60 | 23.84 | +11.98 |

## Four-opponent comparison

Each row covers 768 fights. All five policies faced the same four opponents with equal weight, including mirror matches for the controls. DPS divides total delivered damage by total elapsed seconds. Net reserve includes 20 HP per remaining shark. [Full scorecard](adaptive-counter/scores.csv) · [Resource accounting](refinements.py)

| Mode | Fighter | Wins | Win rate | Survival | Score | DPS out | DPS in | Net DPS | Ticks | Meals | Rival meals | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Barrage | 352 | 45.83% | 46.48% | 0.83 | 2.92 | 3.06 | -0.14 | 98.89 | 1.81 | 1.69 | -5.71 |
| Escape | Combined | 466 | 60.68% | 61.33% | 1.10 | 3.36 | 2.85 | 0.51 | 93.05 | 1.52 | 1.85 | 19.01 |
| Escape | Red 4 | 301 | 39.19% | 39.19% | 0.71 | 2.62 | 2.99 | -0.36 | 103.56 | 1.82 | 1.58 | -15.06 |
| Escape | Blue 4 | 401 | 52.21% | 52.21% | 0.94 | 2.96 | 2.92 | 0.04 | 98.32 | 1.66 | 1.69 | 1.76 |
| Escape | Adaptive | 460 | 59.90% | 60.55% | 1.08 | 3.24 | 2.88 | 0.36 | 95.16 | 1.59 | 1.80 | 13.53 |
| Deathmatch | Barrage | 459 | 59.77% | 59.77% | 0.60 | 3.21 | 2.88 | 0.32 | 96.29 | 1.63 | 1.81 | 12.40 |
| Deathmatch | Combined | 467 | 60.81% | 60.81% | 0.61 | 3.24 | 2.90 | 0.34 | 95.07 | 1.60 | 1.81 | 13.05 |
| Deathmatch | Red 4 | 228 | 29.69% | 29.69% | 0.30 | 2.77 | 3.42 | -0.65 | 94.78 | 1.89 | 1.53 | -24.50 |
| Deathmatch | Blue 4 | 378 | 49.22% | 49.22% | 0.49 | 2.89 | 2.91 | -0.02 | 103.19 | 1.78 | 1.76 | -0.95 |
| Deathmatch | Adaptive | 456 | 59.38% | 59.38% | 0.59 | 3.13 | 2.85 | 0.29 | 98.95 | 1.64 | 1.83 | 11.35 |

## What changed

- **Escape against Red 4 and Blue 4.** Adaptive won 264/384 versus Barrage's 159/384. Adaptive had 1,822 melee opportunities against opponents without melee protection versus 757 for Barrage. These are attempts, including misses. Adaptive started 966 holds versus 1,033 for Barrage. Across all four opponents the first freeze improved reserve swing by 1.03 HP and terminal reserve by 19.24 HP. [Combat totals](adaptive-counter/scores.csv) · [Paired estimates](adaptive-counter/paired.csv)
- **Combined.** Neither detector fired in any of 384 starts. The full results matched Barrage, including the five Escape draws. [Scores](adaptive-counter/scores.csv) · [Inactive comparison](test_adaptive_counter.py)
- **Deathmatch against Barrage.** The spell response detector fired in 192/192 fights and the prayer cycle detector in zero. Barrage got 288 melee attempts without melee protection against Adaptive versus 16 against itself. Adaptive lost 10.94 points versus the mirror (95% interval −17.71 to −4.69). Next, isolate the timed prayer switch in Deathmatch and test requiring a visible opponent prayer cycle before enabling it. [Scores](adaptive-counter/scores.csv) · [Intervals](adaptive-counter/paired.csv)

## Method and reproducibility

This is a local policy search with fixed network weights. Ten candidates played 1,920 development fights. Three per mode advanced to 1,536 validation starts. Both modes selected the same counter settings, keeping the respective Barrage defaults until activation. The policy looks for two spell cues after showing melee protection at contact, or two nearby melee-to-magic prayer changes, within a 32-tick lookback. Spell cues enable a five-tick prayer switch. Repeated prayer changes take priority, suppress the switch and raise the cast threshold to seven observations outside pursuit. The fighter receives no opponent label, seed or private timer. [Search](adaptive_counter.py) · [Selection](adaptive-counter/selection.csv) · [Policies](adaptive-counter/policies.json) · [Detector](../../../server/engine/tools/lockstep/ice-counter.ts)

The Referee used 192 fresh seeds, both seats, Goondelf equipment, two sharks and safety 50. The 7,680 fights ran for 750,555 ticks without timeouts. The Referee checks pre-activation frames and rolls against Barrage, ignoring only differences in expired timers. Pointwise 95% bootstrap intervals resample whole seeds within each level, preserving sides and opponents. Escape is the fight mode here. These tests do not measure dedicated runner or stair scenarios. [Referee](adaptive_referee.py) · [Starts](adaptive-counter/starts.csv.gz) · [Checks](test_adaptive_counter.py)

From this directory, verify the saved [scorecards](adaptive-counter/scores.csv) and run regression tests.

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 adaptive_referee.py verify
python3 -m unittest test_adaptive_counter test_ice_duel test_ancient_study
~~~

To regenerate [development](adaptive-counter/fit.csv.gz), [validation](adaptive-counter/validation.csv.gz) and independent test results in a clean checkout with dependencies installed, run the following.

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 adaptive_referee.py train --raw "$raw/train" --jobs 5
python3 adaptive_referee.py test --raw "$raw/test" --jobs 5
~~~
