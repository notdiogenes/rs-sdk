# Retrained Blue against Combined and Interceptor

**Keep Combined as the comparison baseline.** Blue improved Escape wins by 9.60 percentage points against Interceptor on the six original opponent groups (paired 95% interval +7.81 to +11.36). Against Combined, the difference was −0.52 points (−1.50 to +0.47). Deathmatch matched both controls and improved on prior Blue by 6.18 points (+3.83 to +8.47). [Paired results](blue-retrained/summary-paired.csv) · [Earlier study](TEAMS.md)

The local Referee ran 17,024 starts on 896 fresh seeds at safety 50 with Goondelf gear on both fighters, both starting positions, levels 22 and 30. Each of four policies played 4,256 starts. The original groups account for 14,976 starts. The additional 2,048 against Combined are reported separately to keep the original weighting. No Fleet Desk changes. [Schedule](blue_referee.py) · [Checks](test_blue_retrain.py) · [Starts](blue-retrained/starts.csv.gz)

## Direct fights

Against **each** control Blue won 255 times, lost alone 255 times and died alongside the opponent twice. Each row below has 128 starts. The Referee counts mutual KOs as deaths and awards a win only for a surviving KO. [Head-to-head totals](blue-retrained/head-to-head.csv) · [Scoring](encounter_report.py) · [Per-setting results](blue-retrained/scores.csv)

| Opponent | Mode | Level | Blue wins | Mutual KOs | DPS out | DPS in |
|---|---|---:|---:|---:|---:|---:|
| Interceptor | Escape | 22 | 64 | 0 | 3.017 | 3.017 |
| Interceptor | Escape | 30 | 64 | 0 | 3.002 | 3.002 |
| Interceptor | Deathmatch | 22 | 64 | 0 | 3.119 | 3.119 |
| Interceptor | Deathmatch | 30 | 63 | 2 | 3.181 | 3.181 |
| Combined | Escape | 22 | 64 | 0 | 3.229 | 3.229 |
| Combined | Escape | 30 | 63 | 2 | 2.862 | 2.862 |
| Combined | Deathmatch | 22 | 64 | 0 | 3.212 | 3.212 |
| Combined | Deathmatch | 30 | 64 | 0 | 3.205 | 3.205 |

## Performance across opponent groups

Each opponent group and level gets the same weight within its mode. Escape score is the win fraction plus 0.8 times survival. Deathmatch score is the win fraction. Net reserve is the ending difference in HP plus 20 per remaining shark. Intervals resample whole seeds 5,000 times within each block and setting, keeping sides and opponents together. They are pointwise intervals for these opponents. [Means](blue-retrained/summary.csv) · [Level means](blue-retrained/levels.csv) · [Method](team_referee.py)

| Mode | Policy | Win 22 | Win 30 | Win overall | Survive | Score | DPS out | DPS in | Net DPS | Ticks | Meals used | Rival used | Net reserve |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Escape | Interceptor | 64.38% | 66.60% | 65.49% | 68.94% | 1.206 | 3.062 | 2.237 | 0.825 | 108.37 | 1.19 | 1.87 | 33.59 |
| Escape | Combined | 74.31% | 76.90% | 75.60% | 79.35% | 1.391 | 3.317 | 2.171 | 1.146 | 103.21 | 1.08 | 1.91 | 45.77 |
| Escape | Prior Blue | 74.19% | 77.43% | 75.81% | 79.62% | 1.395 | 3.198 | 2.103 | 1.095 | 106.37 | 1.10 | 1.91 | 45.73 |
| Escape | Retrained Blue | 73.19% | 76.99% | 75.09% | 78.86% | 1.382 | 3.328 | 2.182 | 1.147 | 102.71 | 1.08 | 1.91 | 45.60 |
| Deathmatch | Interceptor | 75.13% | 71.99% | 73.56% | 73.56% | 0.736 | 3.832 | 2.700 | 1.132 | 86.44 | 1.27 | 1.87 | 33.76 |
| Deathmatch | Combined | 75.13% | 71.99% | 73.56% | 73.56% | 0.736 | 3.832 | 2.700 | 1.132 | 86.44 | 1.27 | 1.87 | 33.76 |
| Deathmatch | Prior Blue | 71.21% | 63.55% | 67.38% | 67.38% | 0.674 | 3.279 | 2.680 | 0.599 | 96.82 | 1.49 | 1.86 | 21.86 |
| Deathmatch | Retrained Blue | 75.13% | 71.99% | 73.56% | 73.56% | 0.736 | 3.832 | 2.700 | 1.132 | 86.44 | 1.27 | 1.87 | 33.76 |

**Retreat and return.** Against scripted fighters who ran south and came back, Blue won 91/192 at Escape 30 versus 87 Combined and 32 Interceptor. At 22 Blue won 96/192 versus 102 and 43. Against the four held-out Red profiles, Blue trailed Combined by three wins at each level. [Scores](blue-retrained/scores.csv) · [Rivals](blue-retrained/rivals.csv)

**Committed runners.** Blue allowed 89 clean south exits at 22 and 36 at 30, compared with 87 and 37 for Combined and 83 and 32 for Interceptor. Each policy faced 288 starts per level. Blue also recorded one draw at 30. [Exit outcomes](blue-retrained/exits.csv) · [Scores](blue-retrained/scores.csv)

**Free hits during Entangle.** Among Blue's first full 20-tick holds against runners starting within 20 reserve HP, two or more follow-up hits without incoming damage produced 83 wins in 99 cases and a mean 26.38 HP reserve swing. Zero or one produced 17/23 and a 10.83 HP swing. In the first group Blue won 36/42 when the rival ate and 47/57 when it did not. These are conditional counts, with no randomized assignment of hits or meals. [Hold outcomes](blue-retrained/holds.csv) · [Window definition](refinements.py)

## Three changes

1. **Recover from blocked casts.** Following three consecutive spell requests with unchanged positions and rune counts, an unfrozen Blue checks for blocked sight and searches up to four walkable steps for a firing tile. All seven [old timeout rows](teams/current/timeouts.csv) had 20 consecutive blocked attempts at the end. Enabling just this move resolved all seven in 116–165 ticks. Frozen Blue also finished all seven, winning four of five distinct openings. [Recovery](../../../server/engine/tools/lockstep/cast-recovery.ts) · [Replays](blue-retrained/rescue.csv)
2. **Reconcile reserve from visible information.** Blue counts both target hitmarks once, including delayed damage when no longer facing the target. It reconciles HP and estimated meals only when the target bar refreshes. A full shark transfers 20 points from food into HP. Actual rival inventory is available only to the Referee. [Client observations](../../../server/engine/tools/lockstep/duel-client.ts) · [Estimator](../../../server/engine/tools/lockstep/blue-tactics.ts) · [Scoring](blue_referee.py)
3. **Limit timing changes.** Blue starts from Combined. Six configurations played 2,112 development starts. The reference and two finalists per mode played 2,112 separate validation starts against Red, both controls, return attacks, field opponents and, in Escape, runners. Ranking weights mean return four times as much as the weakest rival. Replacing the reference required a higher objective, no fewer points, no more deaths and no more timeouts. [Training](blue_retrain.py) · [Ranking](team_study.py) · [Selection](blue-retrained/selection.csv) · [Protocol](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8196413428)

Escape selected patient with 2,628 points and 82 deaths against 2,619 and 83. It changes contact or guard timing after a deficit adjusted for recent damage, a reversal or a switch to magic protection. Deathmatch kept Combined timing after pivot tied the reference at 1,060 points and 108 deaths. The retraining selected timing parameters on the existing controller. [Options](blue-retrained/options.json) · [Frozen policies](blue-retrained/policies.json) · [Validation](blue-retrained/selection.csv)

## Accuracy and timeouts

The old estimator ran in parallel on the same Blue fights. At tick 40, mean absolute error on the second block fell from 27.833 to 0.017 HP in Escape and 27.854 to 0.045 in Deathmatch. The corrected estimate matched the ledger in 1,200/1,201 and 895/897 active fights. It still overestimated food in 199 and 136 cases respectively. At tick 40 the held-out win forecast from the corrected reserve reached 79.18% accuracy in Escape and 77.26% in Deathmatch, up from 76.02% and 70.46%. [Calibration](blue-retrained/calibration.csv) · [Errors by setting](blue-retrained/estimates.csv) · [Meal errors](blue-retrained/meal-errors.csv)

Blue had zero timeouts and zero recovery moves on fresh seeds. Its benchmark wins therefore give no measurement of the move's benefit. Prior Blue had the only timeout, against pivot at Escape 30. A separate replay of prior Blue with only recovery enabled won at tick 134. Removing the entire matched opening raises prior Blue's DPS in that group from 2.959 to 3.525. All primary results retain the timeout. [Recovery counts](blue-retrained/recovery.csv) · [Timeout](blue-retrained/timeouts.csv) · [Replay](blue-retrained/followup.csv) · [Sensitivity](blue-retrained/sensitivity.csv)

## Full results and reproduction

The [scorecard](blue-retrained/scores.csv) contains 148 metrics per setting and policy. Differences cover [Interceptor](blue-retrained/differences.csv), [Combined](blue-retrained/blue-minus-combined.csv) and [prior Blue](blue-retrained/blue-minus-prior.csv). See [paired intervals](blue-retrained/paired.csv), [blocks by rival](blue-retrained/blocks.csv), [reference forecasts](blue-retrained/forecasts.csv), [reserve leads](blue-retrained/leads.csv), [development starts](blue-retrained/fit.csv.gz) and [validation starts](blue-retrained/validate.csv.gz).

From this directory, verify the archived selection and results without starting the engine. [Referee commands](blue_referee.py)

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 blue_referee.py verify
python3 -m unittest test_blue_retrain test_team_referee test_refinements
~~~

For a full rerun in a clean checkout with the benchmark dependencies installed, these commands regenerate the selection and tables. The final diagnostic replays the single archived holdout timeout. [Training and replays](blue_retrain.py) · [Referee](blue_referee.py)

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 blue_referee.py train --raw "$raw/train" --jobs 5
python3 blue_referee.py diagnose --raw "$raw"
python3 blue_referee.py test --raw "$raw/test" --jobs 5
python3 blue_referee.py followup --raw "$raw"
~~~
