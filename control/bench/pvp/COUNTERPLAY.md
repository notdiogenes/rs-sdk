# Goondelf follow-up against Tribrid v8 Pursuit

**Advance concealed casting to broader local validation. Keep the fixed staff feint as the Deathmatch comparator.** Run both at levels 30 and 22. Keep level 1 for boundary and timeout regressions. These are isolated policy experiments with the frozen controller. The study leaves Fleet Desk and the released controller unchanged. [Results](counterplay/scores.csv) · [Paired intervals](counterplay/paired.csv) · [Study code](../../../server/engine/tools/lockstep/counterplay.ts) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235)

The local schedule used safety 50, two seats, two independent blocks per cell and 1,288 distinct scored seeds across 20,992 starts. Of those, 8,960 are ordinary duels. The remaining panels measure different opponents, switch timing, or forced departures. Never pool them into the duel score. [Schedule](counterplay.py) · [All starts](counterplay/starts.csv.gz) · [Blocks and rival profiles](counterplay/splits.csv)

## Level 30 against Pursuit

Every row has 320 starts per mode. A win is a surviving KO. A mutual counts as a death. Conversion is the win rate among fights with a visible Entangle impact. The denominator is given in parentheses. Hit counts and direct DPS run from outgoing to incoming. Intervals are paired 95% bootstrap intervals for the win difference from the Pursuit mirror, in percentage points. The last two rows repeat earlier alternatives on these same seeds. [Counts](counterplay/scores.csv) · [Differences](counterplay/paired.csv) · [Definitions](counterplay_report.py)

### Escape

| Policy | Wins | Win % | Difference [95% CI] | Survival % | Conversion % (n) | DPS out / in | Hits out / in | Damage / roll | Score |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Pursuit | 157 | 49.06 | — | 49.06 | 54.28 (269) | 1.619 / 1.619 | 4352 / 4352 | 3.046 | 0.883 |
| Magic step-outs | 155 | 48.44 | -0.62 [-4.38, +3.12] | 48.44 | 53.53 (269) | 1.611 / 1.617 | 4266 / 4350 | 3.026 | 0.872 |
| Concealed casting | 279 | 87.19 | +38.12 [+34.38, +41.88] | 88.44 | 89.24 (251) | 2.397 / 1.433 | 4807 / 3033 | 4.448 | 1.579 |
| Adaptive feint | 141 | 44.06 | -5.00 [-10.62, +0.32] | 44.69 | 51.38 (253) | 1.606 / 1.673 | 4343 / 4471 | 3.072 | 0.798 |
| Interception | 148 | 46.25 | -2.81 [-6.56, +0.62] | 46.56 | 56.02 (241) | 1.553 / 1.583 | 4344 / 4451 | 2.861 | 0.835 |
| Spear | 164 | 51.25 | +2.19 [-3.44, +7.81] | 51.88 | 58.05 (267) | 1.550 / 1.539 | 4479 / 4417 | 3.024 | 0.927 |
| Earlier fixed feint | 140 | 43.75 | -5.31 [-10.94, +0.31] | 44.06 | 48.69 (267) | 1.589 / 1.641 | 4408 / 4498 | 3.089 | 0.790 |
| Earlier whip cycle | 154 | 48.12 | -0.94 [-4.06, +2.19] | 48.12 | 53.16 (269) | 1.631 / 1.624 | 4366 / 4374 | 3.039 | 0.866 |

### Deathmatch

| Policy | Wins | Win % | Difference [95% CI] | Survival % | Conversion % (n) | DPS out / in | Hits out / in | Damage / roll | Score |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Pursuit | 159 | 49.69 | — | 49.69 | 70.91 (55) | 1.747 / 1.747 | 4399 / 4399 | 2.957 | 0.497 |
| Magic step-outs | 154 | 48.12 | -1.56 [-3.44, +0.00] | 48.12 | 61.82 (55) | 1.746 / 1.756 | 4360 / 4356 | 2.965 | 0.481 |
| Concealed casting | 220 | 68.75 | +19.06 [+14.69, +23.44] | 68.75 | 76.92 (26) | 2.003 / 1.687 | 4584 / 3998 | 3.472 | 0.688 |
| Adaptive feint | 230 | 71.88 | +22.19 [+17.50, +26.56] | 71.88 | 81.08 (37) | 2.025 / 1.587 | 3638 / 3673 | 3.866 | 0.719 |
| Interception | 159 | 49.69 | +0.00 [+0.00, +0.00] | 49.69 | 70.91 (55) | 1.747 / 1.747 | 4399 / 4399 | 2.957 | 0.497 |
| Spear | 159 | 49.69 | +0.00 [-2.50, +2.50] | 49.69 | 64.81 (54) | 1.673 / 1.664 | 4499 / 4479 | 2.963 | 0.497 |
| Earlier fixed feint | 243 | 75.94 | +26.25 [+21.88, +30.62] | 75.94 | 73.53 (34) | 2.058 / 1.603 | 3714 / 3698 | 3.917 | 0.759 |
| Earlier whip cycle | 153 | 47.81 | -1.88 [-4.38, +0.31] | 47.81 | 60.00 (55) | 1.746 / 1.756 | 4380 / 4385 | 2.955 | 0.478 |

## Which parts mattered?

**1. Magic step-outs.** During a visible Entangle the actor approaches, stacks, steps out to cast Flames and returns, switching to the whip against magic protection. In level-30 Escape it completed 201 cycles, 195 with magic. Incoming DPS during holds was 1.108 against 1.076 for Pursuit and 1.201 for the earlier whip cycle. The head-to-head difference from that cycle was +0.31 points [−4.06, +4.38]. Deathmatch produced just one completed magic cycle. Committing to the spell through prayer changes produced 183 magic cycles in Escape and 59 in Deathmatch on the separate timing panel, with 72 and 74 wins against 72 for each mirror. Movement and casting take separate inputs here. No exact shared–adjacent–shared three-frame magic attack was observed in the main step-out arm. Treat the late-retreat gain below as a specific result worth retesting. [Counts](counterplay/scores.csv) · [Timing checks](counterplay_report.py) · [Intervals](counterplay/paired.csv)

**2. Concealed casting.** Stage planned equipment locally, send the robe top, bottom and staff with the cast, then request the defensive body, legs and whip on the next available input. The actual server frames showed the full casting kit on 1,119/1,119 eligible Escape spells and defensive kit one frame later on 1,107. The complete defence–magic–defence sequence occurred 880 times. In Deathmatch those counts were 379/379, 378 and 256. The benchmark uses Pursuit's Zamorak staff, mystic robes and defensive kit. Multiple ordinary equipment packets can be processed in one local tick. Live client timing remains unverified. [Client](../../../server/engine/tools/lockstep/duel-client.ts) · [Equipment](../../../server/engine/tools/lockstep/gear.ts) · [Server observations](counterplay/scores.csv)

In a follow-up with fresh seeds, the two delayed arms both waited one extra input to cast. One displayed the kit immediately and one equipped with the spell. Both requested rapid restoration. Late versus early increased wins by 13.19 points [2.08, 25.00] in Escape and 23.61 [12.50, 34.72] in Deathmatch. The ordinary Escape mirror already had zero protected spell rolls. Its comparison with concealment includes gear, accuracy, timing and subsequent decisions, so a prayer change alone cannot explain that gain. [Timing arms](../../../server/engine/tools/lockstep/counterplay.ts) · [Paired estimates](counterplay/paired.csv) · [Roll counts](counterplay/scores.csv)

| Timing panel, 144 per row | Escape wins | Protected spells | Deathmatch wins | Protected spells |
|---|---:|---:|---:|---:|
| Pursuit | 72 | 0.00% | 72 | 55.38% |
| Normal preparation with rapid swaps | 83 | 1.15% | 69 | 87.27% |
| Concealed casting | 132 | 5.35% | 92 | 32.93% |
| Extra tick, early kit | 81 | 12.76% | 76 | 99.27% |
| Extra tick, late kit | 100 | 4.18% | 110 | 3.01% |

**3. Adaptive staff feint.** Probe after spells or whip swings. Two ignored displays pause feints for 24 ticks and permit Fire Wave from the whip. In Deathmatch, melee protection at whip rolls fell from 99.29% to 50.29%, against 52.47% for the fixed feint. Adaptive trailed fixed by 4.06 win points [−9.69, +1.56]. In Escape, only 1 of 1,109 adaptive display-linked whip rolls was unprotected. Against the separate reactive mage both feints won 91/96 Escape starts versus 87 for control. [Policy](../../../server/engine/tools/lockstep/counterplay.ts) · [Scores](counterplay/scores.csv) · [Intervals](counterplay/paired.csv)

**4. Route interception.** After a visible two-tile southward departure the hunter targets a two-tile lead near thaw, prepares the staff and attempts a rebind. In stair tests it can follow after losing sight by the stairs. This rule changed 286/320 Escape duels and zero Deathmatch duels at 30. In 576 early southbound Escape starts per policy, being ahead at thaw rose from 0% to 68.28% and the mean gap rose from 1.04 to 1.76 tiles. First-legal successes improved proportionally from 886/5,053 to 532/2,405. Refreezes within ten ticks fell from 73.12% to 44.95%. Crossings rose from 352 to 417, separations from 34 to 144 and surviving KOs fell from 189 to 15. At 22, surviving KOs fell from 38 to 3 in 288 starts. Keep the existing south pursuit. [Route](../../../server/engine/tools/lockstep/arena-map.ts) · [Results](counterplay/scores.csv) · [Splits by departure and prayer](counterplay/splits.csv)

At 30 the stair arm reacquired the opponent after the final crossing in 240/240 Escape starts and attacked again in 228. Mean sight recovery across successful returns improved from 7.41 to 2.59 ticks. The cost was 111 hunter deaths, including one mutual. Test a health or resource threshold before following. These are relocated Wilderness stairs and a flat cellar. The Mage Arena webs, real ladder and banking were outside this fixture. [Stair geometry and runner](../../../server/engine/tools/lockstep/stair-chase.ts) · [Results](counterplay/scores.csv)

| Stair policy, 240 each | Logouts | Surviving KOs | Hunter deaths |
|---|---:|---:|---:|
| Escape, wait | 239 | 1 | 0 |
| Escape, intercept and follow | 27 | 102 | 111 |
| Deathmatch, wait | 239 | 1 | 0 |
| Deathmatch, intercept and follow | 9 | 154 | 77 |

**5. Dragon spear.** The offensive rule attempts one shove at the first eligible adjacent opportunity from tick 6. Every primary spear start at 30 showed a stun. The target changed tile on 320 Escape and 307 Deathmatch stun frames. Against early southbound runners, the spear earned 178 surviving KOs with 13 deaths versus 189 with 2 for Pursuit. On the distinct recovery panel a spear-equipped Pursuit opponent shoved both variants. Retargeting after stun brought the mean delay to the next Deathmatch attack from 7.71 to 6.99 ticks. Returns in seven ticks rose from 36 to 128 of 128 while wins went from 62 to 58. Escape averaged seven ticks and 61/128 wins in both arms. [Spear script](../../../server/content/scripts/skill_combat/scripts/pvp/specs/scripts/pvp_dragon_spear.rs2) · [Counts](counterplay/scores.csv)

## A fight before a southbound escape

These are additional Escape starts. The opponent plays Pursuit until tick 80, then requests two southbound steps before resuming reactive protection and eating while fleeing. The table counts surviving KOs after the switch over starts still active at tick 80. The interval comparison uses all scheduled starts, preserving the original seed pairs even when a fight ends early. At level 30, three concealed-cast wins occurred before the switch. At 22 there were two. [Switch](../../../server/engine/tools/lockstep/pvp.ts) · [Runner](../../../server/engine/tools/lockstep/breakaway.ts) · [Post-switch results](counterplay/scores.csv) · [All-start intervals](counterplay/paired.csv)

| Policy | Level 30 KOs | Crossings / separations | Level 22 KOs | Crossings / separations |
|---|---:|---:|---:|---:|
| Pursuit | 121/160 | 27 / 6 | 20/96 | 73 / 3 |
| Magic step-outs | 138/160 | 16 / 6 | 35/96 | 58 / 3 |
| Concealed casting | 153/157 | 4 / 0 | 63/94 | 26 / 5 |
| Adaptive feint | 118/160 | 36 / 4 | 15/95 | 79 / 1 |
| Interception | 12/160 | 125 / 22 | 1/96 | 92 / 3 |
| Spear | 124/160 | 30 / 4 | 13/96 | 82 / 1 |

Concealed casting improved all-start wins by 21.88 points [15.00, 28.75] at 30 and 46.88 [36.46, 57.29] at 22. Magic step-outs gained 10.63 [3.13, 18.13] and 15.63 [4.17, 28.13] respectively. This is the setting in which I would retest step-outs. [Intervals](counterplay/paired.csv)

## Where to spend the next seed budget

Use level 30 for the primary comparison and 22 for confirmation. Retain a small level-1 check. Ordinary Escape at level 1 had zero surviving wins across all 640 starts even though concealed casting raised direct DPS from 1.749 to 2.715. Every early southbound start there ended with a runner crossing, including both policy settings. The later tick-80 test produced one surviving KO in 192 starts at level 1. The Deathmatch spear arm also exposed five 3,000-tick timeouts from seat 1 on seeds 1783201012, 1783201019, 1783201100, 1783201112 and 1783201115. Keep those for regression checks and keep the timeouts in the denominator. These fixtures measure outcomes conditional on a start. They do not estimate how frequently live fights start at each depth. [Scores](counterplay/scores.csv) · [Per-start evidence](counterplay/starts.csv.gz)

| Duel win rate | Escape 30 | Escape 22 | Escape 1 | Deathmatch 30 | Deathmatch 22 | Deathmatch 1 |
|---|---:|---:|---:|---:|---:|---:|
| Starts per policy | 320 | 160 | 80 | 320 | 160 | 80 |
| Pursuit | 49.06% | 48.75% | 0.00% | 49.69% | 50.00% | 50.00% |
| Magic step-outs | 48.44% | 48.75% | 0.00% | 48.12% | 48.12% | 52.50% |
| Concealed casting | 87.19% | 85.00% | 0.00% | 68.75% | 66.88% | 67.50% |
| Adaptive feint | 44.06% | 49.38% | 0.00% | 71.88% | 75.62% | 76.25% |
| Interception | 46.25% | 45.00% | 0.00% | 49.69% | 50.00% | 50.00% |
| Spear | 51.25% | 43.12% | 0.00% | 49.69% | 49.38% | 48.75% |
| Earlier fixed feint | 43.75% | 48.12% | 0.00% | 75.94% | 80.00% | 78.75% |
| Earlier whip cycle | 48.12% | 51.25% | 0.00% | 47.81% | 50.00% | 56.25% |

## Protocol and replay

- The [schedule](counterplay.py) uses the frozen [Pursuit choices](pursuit_v8.py) at safety 50. Level 22 uses the deep policy at (3099, 3689) and (3102, 3689), checked for walkability and sight. The same level-30 policy is used at its usual start. Terrain and distance both vary. Each ordinary duel gives both seats the same kit with a spare dragon spear. The early runner uses the earlier non-field tribrid kit. Both accounts have 99 Attack, Strength, Defence and Hitpoints. [Saves](seed.mjs) · [Fixture](../../../server/engine/tools/lockstep/gear.ts)
- Score equals wins per start in Deathmatch and wins per start plus 0.8 times survival in Escape. Damage is delivered direct damage over 0.4 seconds per tick. Poison is separate. Damage per roll includes misses. A 12-tile separation in deep Escape is unresolved. A crossing, logout or timeout never earns a win. Stairs require actual server removal for logout. The scorer reports both actors' boundary crossings, which can overlap. [Terminal rules](../../../server/engine/tools/lockstep/pvp.ts) · [Common metrics](encounter_report.py)
- The [reducer](counterplay_report.py) records the equipment before, on and after each spell with follow-up available. The ordinary cycle counts a shared tile before stepping adjacent, an attack there, then a return after the roll. The stricter exact cycle requires the attack snapshot to be the only adjacent frame. Protection is sampled at the damage roll. Equipment display responses are counted separately from actual whip rolls. Attack effects, frame clocks and damage records are evaluator data. Actor choices use observed equipment, movement, prayers, animations and personal inventory. [Policy](../../../server/engine/tools/lockstep/counterplay.ts) · [Audit](../../../server/engine/tools/lockstep/combat-audit.ts)
- [Intervals](counterplay/paired.csv) resample whole seeds 5,000 times within each block, retaining both seats and all profiles. They are exploratory and unadjusted for multiple comparisons. The timing and tick-80 panels are follow-ups on disjoint seeds. A blank ratio has no eligible denominator. [Block scores](counterplay/splits.csv)
- The [control replay](counterplay_replay.py) removes the wrapper, spare spear and audit. The first four control seeds per duel cell in both seats matched all 48 timelines for outcome, deaths, duration, poison and direct hitmarks. Rebuilding every report file independently from the full traces matched byte for byte. [Archive checks](test_counterplay.py) · [Action tests](../../../server/engine/test/counterplay.test.ts)

From this directory after [local setup](README.md), the first commands verify the checked-in archive. Use a new scratch directory for a complete rerun. [Runner](counterplay.py) · [Replay](counterplay_replay.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_counterplay test_encounter
python3 counterplay_report.py
work=$(mktemp -d)
python3 counterplay.py "$work" --jobs 4
python3 counterplay_replay.py "$work"
python3 counterplay_report.py --raw "$work" --output "$work/report"
diff -rq counterplay "$work/report"
```

## Local verification

The [PvP Python suite](test_counterplay.py) passed 286 tests. The [counterplay](../../../server/engine/test/counterplay.test.ts), encounter, lockstep, PvP duel, Arena clock and breakaway Bun suites passed 103 tests. The engine type checker repeated the two baseline errors in [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts) at lines 20 and 64. No new diagnostics appeared. The scored run used the [8842167b baseline](https://github.com/notdiogenes/rs-sdk/tree/8842167b).
