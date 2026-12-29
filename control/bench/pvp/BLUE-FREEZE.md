# Blue freeze optimization against Combined

**Keep Combined as the baseline and the freeze rule experimental.** Blue split the direct matches 256–256, 64 wins in each group of 128. Its new strike was requested in just two of these starts. The six original groups put Blue 0.25 percentage points ahead of Combined in Escape (paired 95% interval −0.87 to +1.38) and 0.07 points behind prior Blue (−0.85 to +0.74). The Deathmatch difference was zero. [Direct totals](blue-freeze/head-to-head.csv) · [Per-setting results](blue-freeze/scores.csv) · [Action counts](blue-freeze/freeze.csv) · [Intervals](blue-freeze/summary-paired.csv)

**Next experiment.** Reserve the first legal Entangle tick by declining a late melee attack if its cooldown would overlap that tick. Run that check against prior Blue and the current variant on both levels, tracking any loss of KO opportunities. The evidence for trying this comes from the [missed casts](blue-freeze/runners.csv) below.

## Local Referee

Safety 50, Goondelf equipment for both sides, mirrored starting positions, 17,024 fights on 896 fresh seeds. Each policy played 4,256 starts. The original opponent groups cover 14,976 starts and the direct Combined panel adds 2,048 separately scored starts. The original groups weight each opponent family and level equally within a mode. [Schedule and controls](freeze_referee.py) · [Checks](test_freeze_study.py) · [Fights](blue-freeze/starts.csv.gz)

| Mode | Policy | Win 22 | Win 30 | Win overall | Survival | Score | DPS out | DPS in | Net DPS | Ticks | Meals used | Rival used | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Interceptor | 66.43% | 69.08% | 67.76% | 71.30% | 1.248 | 3.089 | 2.147 | 0.942 | 108.50 | 1.13 | 1.88 | 38.23 |
| Escape | Combined | 74.01% | 77.41% | 75.71% | 79.36% | 1.392 | 3.257 | 2.039 | 1.218 | 106.15 | 1.03 | 1.91 | 49.17 |
| Escape | Prior Blue | 75.00% | 77.04% | 76.02% | 79.53% | 1.396 | 3.364 | 2.117 | 1.247 | 101.94 | 1.04 | 1.92 | 49.35 |
| Escape | Blue | 74.72% | 77.18% | 75.95% | 79.39% | 1.395 | 3.355 | 2.130 | 1.225 | 102.05 | 1.04 | 1.91 | 48.43 |
| Deathmatch | Interceptor | 73.19% | 75.38% | 74.28% | 74.28% | 0.743 | 3.928 | 2.638 | 1.291 | 85.39 | 1.19 | 1.90 | 36.49 |
| Deathmatch | Combined | 73.19% | 75.38% | 74.28% | 74.28% | 0.743 | 3.928 | 2.638 | 1.291 | 85.39 | 1.19 | 1.90 | 36.49 |
| Deathmatch | Prior Blue | 73.19% | 75.38% | 74.28% | 74.28% | 0.743 | 3.928 | 2.638 | 1.291 | 85.39 | 1.19 | 1.90 | 36.49 |
| Deathmatch | Blue | 73.19% | 75.38% | 74.28% | 74.28% | 0.743 | 3.928 | 2.638 | 1.291 | 85.39 | 1.19 | 1.90 | 36.49 |

Escape score equals win fraction plus 0.8 times survival. Deathmatch score equals win fraction. The Referee awards wins for surviving KOs. Net reserve is the terminal HP lead plus 20 per extra shark. [Level means](blue-freeze/levels.csv) · [Mode means](blue-freeze/summary.csv) · [Scoring](encounter_report.py)

Three 3,000-tick stalls for Combined at Escape 30 affected the DPS comparison. Removing all three openings for every policy changes Escape DPS from 3.355 vs 3.257 to 3.356 vs 3.363 for Blue vs Combined. Net DPS then becomes 1.225 vs 1.247. The primary comparison retains all three. [Stalls](blue-freeze/timeouts.csv) · [Matched exclusions](blue-freeze/summary-no-timeouts.csv) · [Per-setting sensitivity](blue-freeze/sensitivity.csv)

## Did the freeze improve escape prevention?

Across 576 south runs per policy Blue recorded 462 wins and 109 clean exits. Combined and prior Blue each recorded 458 and 115. Versus Combined the 95% interval for the win change was −1.74 to +2.95 percentage points. [Runner outcomes](blue-freeze/runners.csv) · [Paired results](blue-freeze/swing-paired.csv)

| South runs | Wins at 22 | Exits at 22 | Wins at 30 | Exits at 30 | First hold HP swing | Follow-up hits | Follow-up damage | Incoming | Rival meals |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Interceptor | 196 | 92 | 261 | 26 | 13.47 | 757 | 8049 | 1384 | 222 |
| Combined | 191 | 97 | 267 | 18 | 15.99 | 842 | 9446 | 1326 | 252 |
| Prior Blue | 192 | 96 | 266 | 19 | 15.69 | 833 | 9325 | 1379 | 249 |
| Blue | 199 | 89 | 263 | 20 | 16.72 | 785 | 9909 | 1371 | 257 |

The first hold window starts when the Referee confirms a freeze and ends after 20 ticks, thaw or termination, whichever comes first. No hold contributes zero. Follow-up damage excludes the bind itself. Reserve swing measures the actual change in the HP-plus-food lead over the window. The table totals follow-up hits, damage and meals, and averages swing per start. [Window definition](refinements.py) · [Hold totals](blue-freeze/freeze.csv)

Against runners, the first-hold swing rose by 1.03 HP versus prior Blue (95% interval −0.05 to +2.14) and 0.72 versus Combined (−0.41 to +1.87). Across the original groups the gain over prior Blue was 0.05 HP (−0.27 to +0.37). Blue ended fights 0.92 reserve HP behind prior Blue on average (−1.71 to −0.08). [First holds](blue-freeze/swing-paired.csv) · [Ending reserve](blue-freeze/summary-paired.csv)

**The level 30 tradeoff.** Against melee-protected runners Blue gained 18.71 HP in the first hold versus Combined's 15.56, yet won 87/96 versus 91/96. Wins against magic and reactive protection were unchanged. The following counts include every first legal rebind window, five ticks after a thaw. [Runner breakdown](blue-freeze/runners.csv) · [Legal windows](encounter_report.py)

| Level 30 vs melee protection | Windows | Attempts | Accurate | Missed on cooldown | Recent melee | Recent strike |
|---|---:|---:|---:|---:|---:|---:|
| Combined | 321 | 278 | 115 | 37 | 12 | 25 |
| Prior Blue | 327 | 286 | 117 | 38 | 13 | 25 |
| Blue | 311 | 181 | 66 | 113 | 84 | 28 |

The last two columns count cooldown misses with a melee roll in the previous three ticks or a strike in the previous four. These are timing observations. A separate test is needed to measure the effect of skipping those attacks. [Counts](blue-freeze/runners.csv) · [Referee](freeze_referee.py)

Against returning opponents Blue won 183/384 versus Combined's 180 and prior Blue's 190. The first-hold swing was negative for all three at −3.32, −4.23 and −3.11 HP per start respectively. [Retreat and return](blue-freeze/freeze.csv)

## What changed

During a visible stationary hold in Escape, the selected policy requests Saradomin Strike after three consecutive observations of melee protection. The adjustment requires available runes, casting range, attack readiness, more than four estimated hold ticks remaining and a visible reserve gain below 20 HP relative to impact. Movement cancels the hold. Blue retains the existing walk-under logic, retreat detection and Deathmatch policy. The Referee compares against the exact [previous Blue](blue-retrained/policies.json) for isolation. [Chase](../../../server/engine/tools/lockstep/sara-chase.ts) · [Spell translation](../../../server/engine/tools/lockstep/saradomin.ts) · [Frozen configurations](blue-freeze/policies.json)

Six variants plus the previous policy played 1,568 development starts. Two variants plus the previous policy played 2,016 disjoint validation starts. Each faced nine runners, three return timings and two feints. Selection required higher total first-hold swing, at least as many runner wins and overall points, and no more runner exits, deaths or timeouts. The three-tick rule qualified with 7,135 vs 6,789 total HP swing and 95 deaths each. The five-tick rule reached 7,281 but had 98 deaths. [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8196988101) · [Training](freeze_study.py) · [Options](blue-freeze/options.json) · [Selection](blue-freeze/selection.csv)

Intervals use 5,000 paired whole-seed resamples within blocks, preserving seats and rivals. They cover these simulated opponents and are pointwise. No Fleet Desk or Arena change. [Method](team_referee.py) · [Hold intervals](freeze_referee.py)

## Scorecards and reproduction

[All 148 metrics](blue-freeze/scores.csv) · [Blue minus Combined](blue-freeze/blue-minus-combined.csv) · [Blue minus prior Blue](blue-freeze/blue-minus-prior.csv) · [Against Interceptor](blue-freeze/differences.csv) · [Paired intervals](blue-freeze/paired.csv) · [Rivals](blue-freeze/rivals.csv) · [Blocks](blue-freeze/blocks.csv) · [Exits](blue-freeze/exits.csv) · [Recovery](blue-freeze/recovery.csv)

[Entangle follow-ups](blue-freeze/holds.csv) · [Forecasts](blue-freeze/forecasts.csv) · [Reserve leads](blue-freeze/leads.csv) · [Calibration](blue-freeze/calibration.csv) · [Estimator errors](blue-freeze/estimates.csv) · [Meal errors](blue-freeze/meal-errors.csv)

From this directory, verify the archived results and test the previous and new studies. [Referee commands](freeze_referee.py)

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 freeze_referee.py verify
python3 -m unittest test_freeze test_freeze_study test_blue_retrain
~~~

To regenerate training and evaluation data in a clean checkout with dependencies installed, run the following. [Development records](blue-freeze/fit.csv.gz) · [Validation records](blue-freeze/validate.csv.gz)

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 freeze_referee.py train --raw "$raw/train" --jobs 5
python3 freeze_referee.py test --raw "$raw/test" --jobs 5
~~~
