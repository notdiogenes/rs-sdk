# Reserving Entangle during conventional pursuit at safety 50

**Stay in melee during the hold and prepare the next cast at thaw.** This combination won 897 of 2,304 level-30 starts (38.93%) versus 736 (31.94%) for conventional pursuit alone. The paired gain was **6.99 percentage points** (95% interval +4.73 to +9.16). Both blocks favored it, 445–374 and 452–362. The benefit was concentrated against immediate runners. Keep this as a local experiment given the increase in deaths against later runners. [Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187082690) · [Scores](chase-timing/scores.csv) · [Paired results](chase-timing/paired.csv)

## Level 30

Each strategy had 2,304 starts. Wins require a surviving KO. Deaths include mutual KOs. A crossing means the runner left the Wilderness. The [simulator](../../../server/engine/tools/lockstep/tactics.ts#L93-L103) ends the fight at a 12-tile gap, so the runner's eventual fate after lost contact is unknown. No hunter crossed. All five pursuit strategies landed at least one hold in every deep fight, so their hold-to-win conversion equals their win rate. Frontier converted 0 of 1,419 fights with a hold. [Scorecards](chase-timing/scores.csv)

| Strategy | Wins | Win rate | Crossings | Contact lost | Deaths | Escape score |
|---|---:|---:|---:|---:|---:|---:|
| Frontier | 0 | 0% | 0 | 2,304 | 0 | 0.80000 |
| Conventional | 736 | 31.94% | 1,562 | 4 | 2 | 1.11875 |
| Fixed south | 591 | 25.65% | 1,668 | 4 | 41 | 1.04227 |
| Adaptive south | 667 | 28.95% | 1,611 | 4 | 22 | 1.08186 |
| Adaptive + reserve | 709 | 30.77% | 1,321 | 217 | 57 | 1.08793 |
| Conventional + reserve | 897 | 38.93% | 1,094 | 219 | 94 | 1.15668 |

Adding reservation to conventional pursuit produced 468 fewer crossings, 161 more wins, 215 more lost contacts and 92 more deaths. On the 1,562 starts where the conventional strategy saw a crossing, reservation produced 405 wins, 146 lost contacts, 49 deaths and 962 crossings. Of the 736 original wins, 492 remained wins, 131 became crossings, 69 lost contact and 44 ended in death. [Paired transitions](chase-timing/transitions.csv)

The [Escape score](BENCHMARK.md#reading-the-scorecard) is win fraction + 0.8 × survival fraction. Reservation gained 0.0379 (95% interval +0.0139 to +0.0614) with conventional pursuit. Its win-rate gain with adaptive positioning was 1.82 points (−0.04 to +3.69). The difference in gains was 5.16 points (+2.95 to +7.42) in favor of conventional pursuit. Comparing the two reserved strategies directly, conventional won 188 more fights (+8.16 points, +6.60 to +9.81) and died 37 more times. [Effects](chase-timing/effects.csv) · [Paired results](chase-timing/paired.csv)

### When does reservation help?

Each row covers 768 paired starts. The arrows show conventional pursuit before and after adding reservation. [Runner scores](chase-timing/scores.csv) · [Paired intervals](chase-timing/effects.csv)

| First walk and protection | Wins | Win change in points (95% interval) | Crossings | Contact lost | Deaths |
|---|---:|---:|---:|---:|---:|
| Tick 1, magic | 112 → 258 | +19.01 (+14.84 to +23.44) | 656 → 510 | 0 → 0 | 0 → 0 |
| Tick 12, melee | 572 → 549 | −2.99 (−7.03 to +1.04) | 194 → 85 | 0 → 66 | 2 → 68 |
| Tick 24, reactive | 52 → 90 | +4.95 (+2.47 to +7.55) | 712 → 499 | 4 → 153 | 0 → 26 |

Immediate runners accounted for 146 of the 161 additional wins. The tick-12 group lost 0.0987 Escape score (95% interval −0.1443 to −0.0531). The reactive group gained 0.0224 (−0.0057 to +0.0510). Timing and protection vary together. A useful next comparison would reserve only after early visible flight and vary protection independently of departure time. This study covers scripted southbound retreat. Stairs, logout and alternate routes remain untested here. [Runner effects](chase-timing/effects.csv) · [Runner scripts](../../../server/engine/tools/lockstep/breakaway.ts)

### Recasting and positioning

A streak counts a fight with at least two consecutive successful Entangles. South measures how often the hunter was ahead at thaw. Gaps are mean distances in tiles. On time counts casts on the first legal tick, including splashes. The last column counts those casts that landed a hold. [Timing counts](chase-timing/scores.csv) · [Freeze rules](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L86-L102)

| Strategy | Streaks | Longest | South | Thaw gap | Gap at +5 | On time / live +5 | Holds on time |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frontier | 517 | 3 | 0% | 1.54 | 5.79 | 0 / 2,117 | 0 |
| Conventional | 2,268 | 12 | 0% | 1.04 | 5.59 | 0 / 20,304 | 0 |
| Fixed south | 2,264 | 13 | 76.62% | 3.91 | 4.24 | 0 / 20,742 | 0 |
| Adaptive south | 2,259 | 12 | 76.24% | 3.51 | 3.91 | 0 / 20,417 | 0 |
| Adaptive + reserve | 2,238 | 13 | 79.96% | 3.76 | 4.57 | 19,303 / 22,206 | 10,156 |
| Conventional + reserve | 2,233 | 11 | 0% | 1.04 | 5.13 | 18,076 / 21,088 | 9,538 |

Conventional + reserve cast on time in 85.72% of live opportunities despite never leading at thaw. Adaptive + reserve had a smaller gap at immunity expiry and cast on time in 86.93%. It landed 618 more of those holds yet won 188 fewer fights. [Scorecards](chase-timing/scores.csv)

### Direct damage

Adding reservation to conventional pursuit preserved damage through the first matched thaw. It cost 0.26 HP through immunity expiry (+0.16 to +0.39). Over the whole fight it dealt 5.48 more damage per start (+3.94 to +7.04) and took 27.10 more. Costs use conventional pursuit as the reference and differ in sample size. [Damage and DPS](chase-timing/scores.csv) · [Matched windows](chase-timing/paired.csv)

| Strategy | Dealt per start | Taken per start | DPS | Matched starts | Cost to thaw | Cost to +5 |
|---|---:|---:|---:|---:|---:|---:|
| Frontier | 19.87 | 8.89 | 1.394 | 428 | 3.36 | −0.34 |
| Conventional | 103.38 | 32.65 | 0.948 | Reference | 0 | 0 |
| Fixed south | 93.03 | 40.14 | 0.837 | 2,297 | 1.85 | 1.50 |
| Adaptive south | 96.31 | 41.12 | 0.879 | 2,297 | 0.73 | 0.39 |
| Adaptive + reserve | 97.89 | 48.20 | 0.897 | 1,678 | 0.98 | 1.47 |
| Conventional + reserve | 108.86 | 59.75 | 1.047 | 1,678 | 0 | 0.26 |

## Level 1

All 3,456 starts ended in a runner crossing. Each strategy had 576 starts, zero conversions, zero deaths, zero lost contacts, zero streaks and zero on-time casts from 52 live opportunities. Each hold occurred in a separate fight. Only 15 windows matched conventional pursuit for each experimental alternative. [Scorecards](chase-timing/scores.csv) · [Costs](chase-timing/paired.csv)

| Strategy | Holds | Thaw gap | Gap at +5 | Damage per start | Cost to thaw / +5 |
|---|---:|---:|---:|---:|---:|
| Frontier | 238 | 1.89 | 3.00 | 13.83 | No match |
| Conventional | 231 | 1.92 | 4.00 | 13.36 | Reference |
| Fixed south | 231 | 2.08 | 4.00 | 13.33 | 0.67 / 0.20 |
| Adaptive south | 231 | 2.08 | 4.00 | 13.37 | 0 / 0 |
| Adaptive + reserve | 231 | 2.08 | 4.00 | 13.36 | 0 / 0 |
| Conventional + reserve | 231 | 1.92 | 4.00 | 13.36 | 0 / 0 |

## Design and limits

[Plan recorded before play](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187082690) · [Schedule](chase_timing.py) · [Policy](../../../server/engine/tools/lockstep/breakaway.ts) · [Measurement](breakaway_report.py)

All six strategies use the same safety 50 Frontier opening and gear. Frontier stays unchanged. The five experiments switch on observed southward movement and share the [previous pursuit rules](BREAKAWAY.md#local-design-and-reproduction), including eating at 35 HP or below. The three runners order their first walk on tick 1 with magic protection, tick 12 with melee protection or tick 24 with reactive protection. They eat at 58 HP or below and use the same [southbound route](../../../server/engine/tools/lockstep/arena-map.ts). Timing and prayer vary together. No hunter reads the assigned runner, its orders, a future position or the engine clock.

The new arm, `repeatReserve`, uses the conventional whip attack through the estimated hold. At thaw it prepares the staff, withholds attacks and runs to the runner's visible tile if north of the runner and more than four tiles away. It requests Entangle at estimated immunity expiry subject to range, gear, supplies and higher priority actions. This tests the whole reservation routine, including its catch-up movement. It does not isolate a gear swap alone. The earlier `reserve` arm additionally tries to move ahead during the hold. The controls retain the behavior of the [original study](BREAKAWAY.md).

The primary comparison is surviving KOs per start at level 30 versus conventional pursuit. Each strategy has 2,304 deep starts and 576 edge starts. Two blocks per level, both seats and three runners use the same seeds across all six arms. The 384 deep seeds start at 1,591,000,000 and 1,592,000,000 in groups of 192. The 96 edge seeds start at 1,593,000,000 and 1,594,000,000 in groups of 48. The seed check covered 9,114 historical seeds including all 480 of the earlier study. Development seeds were separate.

The [paired estimates](chase-timing/paired.csv) and [per-runner effects](chase-timing/effects.csv) resample whole seeds 5,000 times within blocks, retaining the assigned runners and both seats. Intervals are individual 95% estimates. The primary interval uses the original estimator. The secondary effects use the same draws and include the [safety 50 score](BENCHMARK.md#reading-the-scorecard) times 100. Treat runner splits as exploratory. The [transition counts](chase-timing/transitions.csv) match outcomes for the same seed, runner and seat.

The referee counts consecutive successful rune-spending Entangles, resetting on a splash. Gaps use the greater coordinate difference at the actual thaw and five ticks later on live frames. An on-time cast spends runes at the first legal tick, whether it hits or splashes. For damage cost, match the first successful cast after observed flight by launch tick, deadline and recorded history. Positive cost means less direct damage dealt than the control. The held window ends at thaw and the extended window ends at immunity expiry. [Definitions and checks](breakaway_report.py)

## Verification

A second count over 3,277,474 ticks checked all 17,280 outcomes, 114,671 holds, 37,379 on-time casts, movement, streaks, gaps and damage windows. The first two seeds of each block reproduced all 288 sampled rows with two workers. Repeating the same check for the original study reproduced all 240 sampled rows. All four per-fight archives and four summary tables reproduced byte for byte from the raw traces. [Run update](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8187238900) · [Archive tests](test_chase_timing.py) · [Timing tests](../../../server/engine/test/breakaway.test.ts)

## Reproduction

After [local setup](README.md#reproduce), run from this directory. Verification reads the published archives. Use a fresh output directory for new simulations.

```sh
export OPENBLAS_NUM_THREADS=1
python3 chase_timing.py verify
python3 -m unittest test_breakaway test_chase_timing
out=$(mktemp -d)
python3 chase_timing.py run "$out" --jobs 7
for name in scores paired effects transitions; do
    cmp "chase-timing/$name.csv" "$out/$name.csv"
done
```
