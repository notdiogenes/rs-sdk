# Tribrid v9 · Adaptive

**Local candidate for #235.** The comparison below uses the final policy on fresh starts. V8 Pursuit remains the Arena opponent. The model reuses Pursuit's weights and learns decision rules over its existing controller. [Issue](https://github.com/notdiogenes/rs-sdk/issues/235) · [Candidate](adaptive-v9/final/candidate.json) · [Controller](../../../server/engine/tools/lockstep/successor.ts)

[Compare every metric](adaptive-v9/final/comparison.csv) · [All scorecards](adaptive-v9/final/scores.csv) · [Paired estimates](adaptive-v9/final/paired.csv) · [Rivals](adaptive-v9/final/rivals.csv) · [Block splits](adaptive-v9/final/blocks.csv) · [All starts](adaptive-v9/final/starts.csv.gz)

## What changed

- **Deep duels.** Adaptive won 250/288 and 190/224 Escape duels at levels 30 and 22. The paired differences against concealed casting alone include zero at both depths. In Deathmatch it won 257/288 and 206/224, ahead of the fixed feint at both depths. [Duels](adaptive-v9/final/scores.csv) · [Intervals](adaptive-v9/final/paired.csv)
- **Stopping escapes.** Early southbound Escape KOs rose from 100 to 196 at 30 and from 17 to 90 at 22 against Pursuit. After the tick-80 turn, Adaptive stopped 137/137 and 106/110. The forced Deathmatch runners broke contact in every deep start with both policies. [Active departures](adaptive-v9/final/comparison.csv)
- **Stair tradeoff.** In Deathmatch at 22, always following with Adaptive added 11 wins and one death while preventing 12 more logouts than conditional following. At level 1 in Escape the conditional policy trailed always-follow Pursuit by 25.00 win points [−41.25, −11.25]. Keep this regression visible when evaluating the next stair rule. [Stairs](adaptive-v9/final/scores.csv) · [Differences](adaptive-v9/final/paired.csv)

## Against Pursuit

A win means the candidate survived and the opponent died. Each column uses the same seeds and both seats. Pursuit in the first results column is the mirror. Differences in win percentage points use 95% paired intervals. [Scores](adaptive-v9/final/scores.csv) · [Differences](adaptive-v9/final/paired.csv)

| Mode and level | Starts each | Pursuit | Conceal | Staff | Adaptive | Adaptive % | vs Pursuit [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | 288 | 143 | 252 | 130 | 250 | 86.81 | +37.15 [+32.99, +40.97] |
| Deathmatch 30 | 288 | 144 | 194 | 219 | 257 | 89.24 | +39.24 [+35.42, +42.71] |
| Escape 22 | 224 | 111 | 189 | 93 | 190 | 84.82 | +35.27 [+29.91, +39.73] |
| Deathmatch 22 | 224 | 112 | 165 | 175 | 206 | 91.96 | +41.96 [+38.39, +45.09] |
| Escape 1 | 64 | 0 | 0 | 0 | 0 | 0.00 | +0.00 [+0.00, +0.00] |
| Deathmatch 1 | 64 | 32 | 36 | 48 | 52 | 81.25 | +31.25 [+20.31, +40.62] |

The specialist comparator is concealed casting for Escape and the fixed staff feint for Deathmatch. [Paired estimates](adaptive-v9/final/paired.csv)

| Mode and level | vs specialist [95% CI] | Survival % v8 / v9 | Score v8 / v9 | Death count v8 / v9 |
|---|---:|---:|---:|---:|
| Escape 30 | -0.69 [-2.08, +0.69] | 49.65 / 87.15 | 0.894 / 1.565 | 145 / 37 |
| Deathmatch 30 | +13.19 [+7.29, +18.75] | 50.00 / 89.24 | 0.500 / 0.892 | 144 / 31 |
| Escape 22 | +0.45 [-0.89, +2.23] | 50.45 / 86.16 | 0.899 / 1.538 | 111 / 31 |
| Deathmatch 22 | +13.84 [+7.59, +19.64] | 50.00 / 91.96 | 0.500 / 0.920 | 112 / 18 |
| Escape 1 | +0.00 [+0.00, +0.00] | 100.00 / 100.00 | 0.800 / 0.800 | 0 / 0 |
| Deathmatch 1 | +6.25 [-6.25, +18.75] | 50.00 / 81.25 | 0.500 / 0.812 | 32 / 12 |

### Duel mechanics

Conversion counts surviving KOs among fights with at least one visible Entangle impact. Parentheses show the qualifying fights. DPS and hit counts list outgoing before incoming. Damage per attack includes misses. [Event definitions](encounter_report.py) · [Scores](adaptive-v9/final/scores.csv)

| Mode and level | Policy | DPS | Hits | Damage / attack | Accuracy % | Conversion % (n) | Mean ticks |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | v8 | 1.614 / 1.614 | 4022 / 4022 | 3.004 | 37.80 | 56.47 (232) | 185.0 |
| Escape 30 | v9 | 2.283 / 1.428 | 4415 / 2877 | 4.200 | 50.46 | 89.38 (226) | 148.5 |
| Deathmatch 30 | v8 | 1.750 / 1.750 | 3949 / 3949 | 2.965 | 35.70 | 69.81 (53) | 173.0 |
| Deathmatch 30 | v9 | 2.510 / 1.548 | 3456 / 2707 | 4.870 | 44.47 | 81.08 (37) | 137.1 |
| Escape 22 | v8 | 1.568 / 1.568 | 3141 / 3141 | 2.928 | 36.45 | 57.50 (160) | 190.5 |
| Escape 22 | v9 | 2.311 / 1.478 | 3303 / 2263 | 4.191 | 48.79 | 89.54 (153) | 145.6 |
| Deathmatch 22 | v8 | 1.688 / 1.688 | 3162 / 3162 | 2.843 | 34.79 | 55.88 (34) | 182.2 |
| Deathmatch 22 | v9 | 2.476 / 1.498 | 2752 / 2115 | 4.780 | 45.16 | 92.00 (25) | 139.2 |
| Escape 1 | v8 | 1.711 / 1.711 | 739 / 739 | 2.966 | 34.94 | 0.00 (14) | 152.0 |
| Escape 1 | v9 | 2.568 / 1.579 | 827 / 536 | 4.520 | 50.20 | 0.00 (5) | 118.5 |
| Deathmatch 1 | v8 | 1.789 / 1.789 | 851 / 851 | 3.023 | 35.42 | 50.00 (14) | 166.8 |
| Deathmatch 1 | v9 | 2.527 / 1.602 | 755 / 612 | 4.920 | 44.19 | 80.00 (5) | 136.1 |

## Eight additional opponents

The panel includes Frontier, Rush, Depth, Reaper, redOpen, redDM, redEscape and Wide. Each rival contributes 32 starts per mode and level. The weakest matchup is selected by the safety-50 score. [Rivals](adaptive-v9/final/rivals.csv) · [Field](adaptive_v9.py) · [Estimates](adaptive-v9/final/paired.csv)

| Mode and level | Pursuit | Specialist | Adaptive | v9 deaths | vs Pursuit [95% CI] | Lowest v9 score |
|---|---:|---:|---:|---:|---:|---:|
| Escape 30 | 134/256 | 236/256 | 237/256 | 4 | +40.23 [+33.59, +47.66] | redDM 25/32 |
| Deathmatch 30 | 118/256 | 190/256 | 216/256 | 40 | +38.28 [+30.47, +45.70] | redDM 22/32 |
| Escape 22 | 145/256 | 220/256 | 222/256 | 17 | +30.08 [+25.00, +35.16] | frontier 27/32, rush 27/32, redOpen 27/32 |
| Deathmatch 22 | 128/256 | 184/256 | 226/256 | 30 | +38.28 [+30.08, +46.48] | reaper 25/32 |

## Active retreats

### Early southbound runners in Escape

Nine scripted profiles cross three first-walk ticks with three protection strategies. A separation at 12 tiles is unresolved. A boundary exit, a logout and a separation each earn zero wins. The initial arm on these same seeds isolates the final recast change in Escape. [Runner code](../../../server/engine/tools/lockstep/breakaway.ts) · [Comparisons](adaptive-v9/final/comparison.csv) · [Paired results](adaptive-v9/final/paired.csv)

| Level | Policy | KOs | Deaths | Runner exits | Separated | Conversion % | DPS | vs Pursuit [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | control | 100/288 | 1 | 178 | 11 | 35.34 | 0.948 / 0.363 | — |
| Escape 30 | conceal | 53/288 | 0 | 235 | 0 | 18.40 | 0.891 / 0.255 | -16.32 [-24.65, -7.29] |
| Escape 30 | initial | 179/288 | 0 | 109 | 0 | 62.15 | 1.418 / 0.248 | +27.43 [+21.88, +32.99] |
| Escape 30 | adaptive | 196/288 | 0 | 92 | 0 | 68.06 | 1.450 / 0.253 | +33.33 [+28.12, +38.54] |
| Escape 22 | control | 17/216 | 0 | 186 | 13 | 8.17 | 0.927 / 0.347 | — |
| Escape 22 | conceal | 7/216 | 0 | 209 | 0 | 3.26 | 0.833 / 0.224 | -4.63 [-8.33, -1.39] |
| Escape 22 | initial | 72/216 | 0 | 144 | 0 | 33.49 | 1.499 / 0.200 | +25.46 [+17.59, +35.19] |
| Escape 22 | adaptive | 90/216 | 0 | 126 | 0 | 41.86 | 1.601 / 0.215 | +33.80 [+25.00, +43.06] |

The first legal tick is five ticks after thaw. Refreeze percentages use every legal window that occurs before the fight ends. A fight can contribute several windows. South and gap use same-floor thaws. [Scorer](encounter_report.py) · [Metrics](adaptive-v9/final/scores.csv)

| Level | Policy | Casts / holds | South % | Gap | Held DPS | Legal | Attempts | Landed | First % | Within 10 % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | control | 5269 / 2827 | 0.00 | 1.05 | 1.653 / 0.579 | 2670 | 876 | 444 | 16.63 | 75.02 |
| Escape 30 | initial | 2738 / 1464 | 47.30 | 1.00 | 2.735 / 0.428 | 1299 | 0 | 0 | 0.00 | 52.12 |
| Escape 30 | adaptive | 3128 / 1666 | 52.86 | 1.00 | 2.723 / 0.415 | 1453 | 1044 | 543 | 37.37 | 69.03 |
| Escape 22 | control | 2336 / 1210 | 0.08 | 1.01 | 1.761 / 0.511 | 1124 | 415 | 219 | 19.48 | 68.95 |
| Escape 22 | initial | 1517 / 778 | 59.78 | 1.00 | 3.026 / 0.272 | 696 | 0 | 0 | 0.00 | 48.71 |
| Escape 22 | adaptive | 1718 / 868 | 63.12 | 1.00 | 3.120 / 0.285 | 744 | 609 | 287 | 38.58 | 70.43 |

Wins per protection and first-walk profile. The interval for Adaptive minus initial was +5.90 [+0.69, +11.11] points at 30 and +8.33 [+1.39, +15.28] at 22. [By profile](adaptive-v9/final/rivals.csv) · [Intervals](adaptive-v9/final/paired.csv)

| First walk | Prayer | 30 v8 | 30 initial | 30 v9 | 22 v8 | 22 initial | 22 v9 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | magic | 14/32 | 13/32 | 12/32 | 4/24 | 2/24 | 2/24 |
| 1 | melee | 22/32 | 25/32 | 28/32 | 5/24 | 10/24 | 13/24 |
| 1 | reactive | 1/32 | 20/32 | 24/32 | 0/24 | 11/24 | 10/24 |
| 12 | magic | 7/32 | 6/32 | 12/32 | 0/24 | 4/24 | 3/24 |
| 12 | melee | 24/32 | 27/32 | 29/32 | 3/24 | 8/24 | 14/24 |
| 12 | reactive | 0/32 | 25/32 | 25/32 | 0/24 | 10/24 | 13/24 |
| 24 | magic | 4/32 | 14/32 | 13/32 | 0/24 | 2/24 | 5/24 |
| 24 | melee | 27/32 | 28/32 | 28/32 | 5/24 | 14/24 | 15/24 |
| 24 | reactive | 1/32 | 21/32 | 25/32 | 0/24 | 11/24 | 15/24 |

### Fighting first, then turning south

The opponent plays Pursuit for 80 ticks, then flees with reactive protection. Conditional counts exclude fights that already ended. Use the all-start intervals for paired comparisons because the policy can change who reaches tick 80. [Schedule](adaptive_v9.py) · [After departure](adaptive-v9/final/scores.csv) · [Paired estimates](adaptive-v9/final/paired.csv)

| Level | Policy | All KOs | KOs after turn | Deaths after | Exits after | Lost after | All starts vs v8 [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | control | 107/144 | 107/144 | 7 | 27 | 3 | — |
| Escape 30 | conceal | 139/144 | 135/140 | 0 | 5 | 0 | +22.22 [+15.97, +29.17] |
| Escape 30 | initial | 143/144 | 136/137 | 0 | 1 | 0 | +25.00 [+18.75, +31.94] |
| Escape 30 | adaptive | 144/144 | 137/137 | 0 | 0 | 0 | +25.69 [+19.44, +31.94] |
| Escape 22 | control | 27/112 | 27/112 | 0 | 82 | 3 | — |
| Escape 22 | conceal | 76/112 | 74/110 | 0 | 31 | 5 | +43.75 [+33.04, +54.46] |
| Escape 22 | initial | 108/112 | 106/110 | 0 | 1 | 3 | +72.32 [+63.39, +80.36] |
| Escape 22 | adaptive | 108/112 | 106/110 | 0 | 1 | 3 | +72.32 [+63.39, +80.36] |
| Escape 1 | control | 0/32 | 0/32 | 0 | 32 | 0 | — |
| Escape 1 | conceal | 0/32 | 0/30 | 0 | 30 | 0 | +0.00 [+0.00, +0.00] |
| Escape 1 | adaptive | 0/32 | 0/30 | 0 | 30 | 0 | +0.00 [+0.00, +0.00] |

### Boundary and Deathmatch checks

The deep pursuit signal is set in deep Escape only. In Deathmatch, the forced runner still walks south. The fixture can end by separation. Level 1 is a regression check for boundary behavior. [Inputs](../../../server/engine/tools/lockstep/duel-client.ts) · [Termination](../../../server/engine/tools/lockstep/tactics.ts) · [Scores](adaptive-v9/final/scores.csv)

| Early runner | Policy | KOs | Deaths | Rival exits | Lost | Timeout | DPS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Deathmatch 30 | control | 0/288 | 0 | 0 | 288 | 0 | 1.178 / 0.711 |
| Deathmatch 30 | adaptive | 0/288 | 0 | 0 | 288 | 0 | 0.889 / 0.789 |
| Deathmatch 22 | control | 0/216 | 0 | 0 | 216 | 0 | 1.431 / 1.090 |
| Deathmatch 22 | adaptive | 0/216 | 0 | 0 | 216 | 0 | 1.075 / 1.076 |
| Escape 1 | control | 0/72 | 0 | 72 | 0 | 0 | 1.162 / 1.927 |
| Escape 1 | adaptive | 0/72 | 0 | 72 | 0 | 0 | 0.956 / 1.611 |
| Deathmatch 1 | control | 0/72 | 0 | 72 | 0 | 0 | 1.218 / 1.510 |
| Deathmatch 1 | adaptive | 0/72 | 0 | 72 | 0 | 0 | 1.352 / 1.327 |

## Stairs and logout

Each cell combines five departures at ticks 8, 16, 24, 56 and 88. The two-floor fixture relocates the Wilderness stairs. Logout counts require an actual server removal. The first table includes KOs before a crossing. Entries show wins / deaths / accepted logouts. Pursuit wait had one timeout at Escape 22. At Escape 1 each Adaptive arm had one own exit. All remain in the denominators. [Stair fixture](../../../server/engine/tools/lockstep/stair-chase.ts) · [Terminal checks](../../../server/engine/tools/lockstep/pvp.ts) · [Scorecards](adaptive-v9/final/scores.csv)

| Mode and level | Starts | Pursuit wait | Pursuit follow | Adaptive wait | Adaptive always follow | Adaptive conditional |
|---|---:|---:|---:|---:|---:|---:|
| Escape 30 | 320 | 24 / 0 / 296 | 212 / 102 / 6 | 71 / 0 / 249 | 304 / 12 / 4 | 302 / 12 / 6 |
| Deathmatch 30 | 320 | 45 / 0 / 275 | 304 / 8 / 8 | 17 / 0 / 303 | 304 / 6 / 10 | 297 / 2 / 21 |
| Escape 22 | 240 | 27 / 0 / 212 | 150 / 80 / 10 | 40 / 0 / 200 | 219 / 14 / 7 | 213 / 10 / 17 |
| Deathmatch 22 | 240 | 24 / 0 / 216 | 222 / 11 / 7 | 6 / 0 / 234 | 235 / 4 / 1 | 224 / 3 / 13 |
| Escape 1 | 80 | 15 / 0 / 65 | 65 / 0 / 15 | 9 / 0 / 70 | 45 / 0 / 34 | 45 / 0 / 34 |
| Deathmatch 1 | 80 | 12 / 0 / 68 | 65 / 1 / 14 | 2 / 0 / 78 | 69 / 2 / 9 | 66 / 0 / 14 |

For the conditional policy, the next table counts starts where the runner crossed. Sight and attack counts refer to events at or after the last crossing. Win differences against unconditional followers use all starts. [Stair event definitions](encounter_report.py) · [Paired estimates](adaptive-v9/final/paired.csv)

| Mode and level | Crossed | Sight | Attack | KOs after crossing | Mean ticks to regain | vs v8 follow [95% CI] | vs v9 always [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | 255 | 249 | 247 | 237 | 2.66 | +28.12 [+22.19, +33.44] | -0.62 [-1.56, +0.00] |
| Deathmatch 30 | 306 | 273 | 263 | 283 | 2.76 | -2.19 [-5.62, +1.25] | -2.19 [-4.06, -0.62] |
| Escape 22 | 204 | 187 | 187 | 177 | 2.95 | +26.25 [+19.17, +34.17] | -2.50 [-4.17, -0.83] |
| Deathmatch 22 | 234 | 212 | 210 | 218 | 2.98 | +0.83 [-4.18, +6.25] | -4.58 [-6.67, -2.92] |
| Escape 1 | 71 | 66 | 37 | 37 | 2.43 | -25.00 [-41.25, -11.25] | +0.00 [+0.00, +0.00] |
| Deathmatch 1 | 78 | 72 | 63 | 64 | 2.95 | +1.25 [-7.50, +10.00] | -3.75 [-7.50, -1.25] |

## Stress opponents

Each cell has 48 starts per policy. The reactive mage and the opponent that shoves with a spear are separate opponents. Adaptive never issued a spear shove. Recovery time counts ticks to the next actual attack among starts that returned. [Stress controllers](../../../server/engine/tools/lockstep/counterplay.ts) · [Scores](adaptive-v9/final/scores.csv)

| Mode and level | Test | v8 wins | v9 wins | v9 deaths | v9 DPS | Return ticks v8 / v9 | vs v8 [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| Escape 30 | reactive | 46/48 | 47/48 | 0 | 2.386 / 0.901 | — / — | +2.08 [-4.17, +8.33] |
| Escape 30 | recovery | 28/48 | 44/48 | 3 | 2.470 / 1.421 | 7.00 / 7.60 | +33.33 [+16.67, +47.92] |
| Deathmatch 30 | reactive | 48/48 | 48/48 | 0 | 2.331 / 0.805 | — / — | +0.00 [+0.00, +0.00] |
| Deathmatch 30 | recovery | 23/48 | 44/48 | 4 | 2.335 / 1.461 | 7.54 / 7.08 | +43.75 [+29.17, +56.25] |
| Escape 22 | reactive | 45/48 | 47/48 | 0 | 2.340 / 0.945 | — / — | +4.17 [-4.17, +14.58] |
| Escape 22 | recovery | 27/48 | 42/48 | 6 | 2.321 / 1.512 | 7.00 / 7.48 | +31.25 [+12.50, +47.92] |
| Deathmatch 22 | reactive | 48/48 | 47/48 | 1 | 2.395 / 0.819 | — / — | -2.08 [-6.25, +0.00] |
| Deathmatch 22 | recovery | 25/48 | 44/48 | 4 | 2.541 / 1.708 | 7.92 / 7.12 | +39.58 [+29.17, +47.92] |

## How Adaptive decides

One Pursuit controller keeps the fight history. The added policy receives visible combat state, mode and the map, with no opponent label, seed or evaluator clock. The selected rules come from matched continuations with the existing v8 weights fixed. The candidate has two subsequent timing changes. [Policy code](../../../server/engine/tools/lockstep/successor.ts) · [Training](adaptive_v9.py) · [Wiring](../../../server/engine/tools/lockstep/pvp.ts)

- **Casting.** Plan the magic outfit locally and send its equipment requests with the real cast. Restore defensive gear immediately when possible. Deathmatch adds a fixed staff display and one input of delay for real spells during ordinary combat. [Concealment](../../../server/engine/tools/lockstep/counterplay.ts) · [Staff timing](../../../server/engine/tools/lockstep/encounter.ts)
- **Retreat.** In deep Escape, look for at least two tiles of net southward movement, a recent low and a confirmed hold on the route. Step out to the south, use Flames of Zamorak against exposed targets and hand movement back to Pursuit four ticks before estimated thaw. The final version bundles the next Entangle and gear requests when the predicted window opens against a southbound target in range. It preserves meals and special attacks. [Policy](../../../server/engine/tools/lockstep/successor.ts) · [Route](../../../server/engine/tools/lockstep/breakaway.ts)
- **Stairs.** Use the last visible state at a nearby staircase. The first decision requires at least 40 HP counting each remaining food at 20. Check that reserve and more than 20 current HP on each new loss of sight. After an approved Deathmatch pursuit, discard the queued feint and use immediate casting on reacquisition. The fixture supplies the climb interaction and visible local coordinates on each floor. [Guard](../../../server/engine/tools/lockstep/successor.ts) · [Fixture](../../../server/engine/tools/lockstep/stair-chase.ts)

## Evidence and limits

| Stage | Distinct seeds | Starts | Purpose |
|---|---:|---:|---|
| [Training](adaptive-v9/training.json.gz) | 184 | 1,536 | 768 paired choices, matching history up to each decision |
| [First evaluation](adaptive-v9/scores.csv) | 1,168 | 18,976 | Freeze the trained policy and identify failure cases |
| [Deathmatch stair confirmation](adaptive-v9/reacquire/scores.csv) | 64 | 2,560 | Test immediate attacks after sight returns |
| [Final evaluation](adaptive-v9/final/scores.csv) | 1,168 | 19,736 | Test both timing changes together on new seeds |

The initial Deathmatch stair policy won 145 of 320 at level 30. On the separate confirmation seeds the revision won 295 of 320 against 157 for the initial version. On early Escape departures the initial policy recorded zero first-legal casts at both deep levels. The final test includes a paired initial arm in the deep Escape runner panels. Each pilot used the reserved seed range and is excluded from all tables. [Initial results](adaptive-v9/scores.csv) · [Stair confirmation](adaptive-v9/reacquire/paired.csv) · [Final schedule](adaptive_v9_final.py)

The training search compared opening timings, step-out eligibility and a minimum stair reserve. It selected delayed Deathmatch casting, all qualifying step-outs and the lowest allowed reserve threshold. Stair training used immediate casting. The HP floor, movement conditions and final timing changes are hand-coded. [Search and training pairs](adaptive_v9.py) · [Frozen rules](adaptive-v9/policy.json) · [Final parameters](adaptive-v9/final/candidate.json)

At safety 50, Escape score equals win fraction plus 0.8 times survival fraction. Deathmatch uses win fraction. A mutual KO counts as a death. Damage rates divide delivered direct hitmarks by elapsed seconds at 0.4 seconds per tick. Poison is separate. The damage audit allows a short-range Fire Wave to land at delay three and a terminal hit to be capped by remaining HP after poison. The final tables retain the engine's recorded hitmarks. [Scoring](encounter_report.py) · [Hitmarks](../../../server/engine/src/engine/entity/Player.ts)

The intervals resample whole seeds within each of two blocks 5,000 times. Seats, rivals and arms remain paired. The [comparison file](adaptive-v9/final/comparison.csv) lists each measure and Adaptive minus Pursuit. Blank cells indicate an untested arm or a missing denominator. Percent differences are percentage points. The [paired file](adaptive-v9/final/paired.csv) includes both block differences and percentile intervals for key outcomes. These intervals are per comparison. [Implementation](counterplay_report.py)

The trials run in local direct lockstep with the study inventory. The standard early runners use the non-field kit. Cases have fixed departure times and a relocated staircase. Their frequencies describe this schedule only. No Lite or packaged Arena qualification is included here. [Fixtures](adaptive_v9.py) · [Engine](../../../server/engine/tools/lockstep/pvp.ts)

## Reproduce locally

Run from `control/bench/pvp` with the local lockstep engine built and Python dependencies installed. Use a fresh scratch directory because completed blocks are reused by seed. The first group verifies the checked-in scorecards. The second creates raw traces, refits the three choices, replays both policies without roll auditing and compares the entire archive. [Runner](adaptive_v9.py) · [Final schedule](adaptive_v9_final.py) · [Replay](counterplay_replay.py) · [Tests](test_adaptive_v9.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_adaptive_v9
python3 adaptive_v9_report.py
python3 adaptive_v9_stairs.py
python3 adaptive_v9_final.py

work=$(mktemp -d)
raw="$work/raw"
results="$work/results"
python3 adaptive_v9.py train "$raw" --model "$results" --jobs 5
cmp "$results/policy.json" adaptive-v9/policy.json
python3 adaptive_v9.py score "$raw" --model "$results" --jobs 5
python3 adaptive_v9_report.py --raw "$raw" --model "$results" --output "$results"
python3 adaptive_v9_stairs.py --raw "$raw" --output "$results/reacquire" --jobs 5
python3 adaptive_v9_final.py --raw "$raw" --output "$results/final" --jobs 6
python3 counterplay_replay.py --adaptive "$raw"
diff -rq adaptive-v9 "$results"
```

## Verification

The final run scored 19,736 starts and 2,641,486 ticks. An independent reduction from raw traces matched all final files byte for byte. Removing the combat roll audit and using the ordinary control inventory reproduced outcome, duration, deaths, poison and landed damage in 96 sampled duels. The suite passed 290 Python tests, then five Adaptive checks including the final archive. The seven targeted Bun suites passed 112 tests. TypeScript retained the two pre-existing WebSocket benchmark diagnostics at lines 20 and 64. [Replay](counterplay_replay.py) · [Python checks](test_adaptive_v9.py) · [Policy tests](../../../server/engine/test/successor.test.ts) · [WebSocket benchmark](../../../server/engine/tools/bench/websocket-compression.ts) · [Baseline](https://github.com/notdiogenes/rs-sdk/tree/309a493939630f9c9ac0b34b6389136524d49361)
