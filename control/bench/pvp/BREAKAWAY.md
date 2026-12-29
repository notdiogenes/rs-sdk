# Pursuing committed Wilderness runners at safety 50

**Use repeated Entangle with conventional pursuit as the research baseline.** It won 743 of 2,304 deep starts with three deaths. Getting ahead and reserving the next cast won 735 with 49 deaths. The strongest observed finish against reactive runners came from reservation. Keep this experiment local. [Plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8186648621) · [Scorecards](breakaway/scores.csv) · [Paired results](breakaway/paired.csv)

## Level 30

Each row has 2,304 starts. A win requires a surviving knockout. Conversion measures those wins among fights with at least one confirmed hold. A runner exit requires a southern boundary crossing. At 12 tiles the [simulator](../../../server/engine/tools/lockstep/tactics.ts#L93-L103) stops the fight as a draw. No hunter crossed the boundary. Deaths include mutual KOs.

| Strategy | Wins | Win rate | Conversion | Runner exits | Contact lost | Deaths |
|---|---:|---:|---:|---:|---:|---:|
| Current Frontier | 0 | 0% | 0 / 1,464 | 0 (0%) | 2,304 | 0 |
| Repeat, conventional | 743 | 32.25% | 743 / 2,304 | 1,553 (67.40%) | 5 | 3 |
| Fixed south | 588 | 25.52% | 588 / 2,304 | 1,673 (72.61%) | 5 | 38 |
| Adaptive south | 652 | 28.30% | 652 / 2,304 | 1,627 (70.62%) | 5 | 20 |
| Adaptive + reserve | 735 | 31.90% | 735 / 2,304 | 1,314 (57.03%) | 206 | 49 |

Frontier lost contact every time, so its zero crossings give no evidence of a stop. Versus conventional chase, reservation cut crossings by 10.37 points (95% interval −12.24 to −8.55) and increased contact loss by 8.72 points (+7.68 to +9.77). The win difference was −0.35 points (−2.17 to +1.48). Conventional led 369–362 in [block one](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8186804223) and 374–373 on [repeat](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8186847588).

Fixed and adaptive south trailed conventional by 6.73 and 3.95 win points. Reserving the cast recovered 3.60 points over adaptive (+1.74 to +5.34). These are individual paired intervals from 5,000 seed resamples within blocks, preserving seats and runners. [Estimator](breakaway_report.py)

### What changed during the chase

A streak requires at least two successive rune-spending Entangles with confirmed holds and no splash between them. Gap is mean tile distance at the actual freeze deadline and five ticks later, over live observations only. South is the percentage of thaws with the hunter farther south. On time counts rune expenditure on the first tick after immunity, including misses. [Game rules](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L86-L102) · [Raw counts by strategy](breakaway/scores.csv)

| Strategy | Streaks per 2,304 | Longest | South | Thaw gap | Gap at +5 | On time / live +5 |
|---|---:|---:|---:|---:|---:|---:|
| Frontier | 544 | 3 | 0% | 1.56 | 5.78 | 0 / 2,194 |
| Repeat | 2,257 | 14 | 0% | 1.04 | 5.58 | 0 / 20,159 |
| Fixed | 2,256 | 13 | 76.17% | 3.90 | 4.24 | 0 / 20,725 |
| Adaptive | 2,262 | 14 | 75.96% | 3.52 | 3.91 | 0 / 20,250 |
| Reserve | 2,239 | 13 | 79.33% | 3.74 | 4.55 | 19,373 / 22,344 |

Reservation cast on time in 86.70% of live opportunities. Those casts resulted in 10,154 confirmed new holds. Adaptive closed the gap most by immunity expiry but never spent runes on that exact tick. [Detailed scorecards](breakaway/scores.csv)

### Damage sacrificed

The first comparison window starts with the first successful cast after visible southward movement and ends at thaw. The second extends through immunity. Positive cost means less direct damage dealt than conventional pursuit. Match on seed, runner, seat, cast tick, freeze deadline, movement, cooldowns, recorded action categories, rune use and damage history. These conditional subsets differ by strategy. Damage per start includes the whole fight, excluding poison. [Paired damage](breakaway/paired.csv)

| Strategy | Damage per start | Matched | HP cost through thaw | HP cost through +5 |
|---|---:|---:|---:|---:|
| Frontier | 21.17 | 422 | 3.06 | 0.17 |
| Repeat | 103.51 | Reference | 0 | 0 |
| Fixed | 93.43 | 2,296 | 1.75 | 1.41 |
| Adaptive | 95.53 | 2,296 | 0.84 | 0.54 |
| Reserve | 98.10 | 1,630 | 1.17 | 1.66 |

### Which runners were caught?

Surviving kills per 768 deep starts. The three scripts change both departure timing and protection, so this breakdown cannot isolate either cause. [By runner](breakaway/scores.csv)

| Strategy | Tick 1, magic protection | Tick 12, melee protection | Tick 24, reactive protection |
|---|---:|---:|---:|
| Frontier | 0 | 0 | 0 |
| Repeat | 122 | 584 | 37 |
| Fixed | 45 | 534 | 9 |
| Adaptive | 47 | 586 | 19 |
| Reserve | 108 | 565 | 62 |

Against the reactive runner, reserve gained 25 kills over repeat but lost contact 147 times versus five. Against the tick 12 runner it recorded 48 deaths versus three. [Scores](breakaway/scores.csv)

## Level 1

All 576 runners per strategy crossed south. Every strategy had zero wins, zero losses, zero conversions, zero consecutive successful holds and zero on-time recasts. Each had 51 live observations at immunity expiry. Most holds here precede observed southward movement. Damage samples after observed flight are very small. [Scorecards](breakaway/scores.csv) · [Paired damage](breakaway/paired.csv)

| Strategy | Fights with hold | Thaw gap | Gap at +5 | Damage per start | HP cost through thaw / +5 | Matched |
|---|---:|---:|---:|---:|---:|---:|
| Frontier | 232 | 1.88 | 3.00 | 13.92 | 9.00 / 9.00 | 1 |
| Repeat | 229 | 1.89 | 4.00 | 13.80 | Reference | — |
| Fixed | 229 | 2.10 | 4.00 | 13.70 | 3.41 / 2.77 | 22 |
| Adaptive | 229 | 2.10 | 4.00 | 13.81 | 0 / 0 | 22 |
| Reserve | 229 | 2.10 | 4.00 | 13.80 | 0 / 0 | 22 |

## Local design and reproduction

[Schedule](breakaway.py) · [Runner and hunter decisions](../../../server/engine/tools/lockstep/breakaway.ts) · [Direct referee](../../../server/engine/tools/lockstep/pvp.ts) · [Analysis](breakaway_report.py) · [Archives](breakaway/)

The two level 30 blocks start at 1,581,000,000 and 1,582,000,000 with 192 consecutive seeds each. The two level 1 blocks start at 1,583,000,000 and 1,584,000,000 with 48 each. The [seed check](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8186648621) covered 172 archived logs and the Arena tournament. Each seed uses both seats and all three runners. All 14,400 starts had a verified retreat command followed by southward movement. The straight edge exit and [deep route](../../../server/engine/tools/lockstep/arena-map.ts) are scripted. These results do not cover stairs, logout or a pursuit beyond 12 tiles.

All starts use the safety 50 Frontier kit and opening. The control retains Frontier throughout, including Tactical's own repeat attempts. The scripted opponent fights with the whip before departure and orders repeated walks thereafter, eating at 58 HP or below and using its assigned protection. The four challengers switch at the first observed southward step. Their dedicated pursuit phase uses a common 35 HP food threshold, retains the opening prayers and pursues to the end. They equip robes and staff for casts, run to the last observed tile after splashes and attack with the whip during holds. Comparisons against Frontier include these shared changes.

- Repeat follows by melee attack. Fixed aims five tiles ahead with four estimated ticks remaining.
- Adaptive chooses one to six tiles using the gap and time left, allowing a nearby whip swing when time permits. Leads stop at bends and the boundary. Both south variants can use darts after repositioning.
- Reserve uses the same lead decision and prepares the staff instead of taking late attacks. The hunter estimates thaw from visible impact, prayer and movement. Only the referee sees the actual clocks.

The private recorder reconstructed 91,825 holds from 2,654,797 ticks, matching each deadline to rune expenditure and a visible impact. A separate recount checked the outcomes, gaps, on-time casts and damage windows. The first two seeds of each block reproduced all 240 sampled rows with two workers instead of seven. [Verification tests](test_breakaway.py)

After [local setup](README.md#reproduce), use this directory. Verification reads the four compressed CSV archives. A new run also keeps the tick traces in scratch.

```sh
export OPENBLAS_NUM_THREADS=1
python3 breakaway.py verify
python3 -m unittest test_breakaway test_pursuit test_frontier_ii
out=$(mktemp -d)
python3 breakaway.py run "$out" --jobs 7
cmp breakaway/scores.csv "$out/scores.csv"
cmp breakaway/paired.csv "$out/paired.csv"
```
