# Five Goondelf techniques against Pursuit

**Test the staff feint against a wider Deathmatch field. Keep Pursuit unchanged for now.** The feint beat Pursuit in both Deathmatch blocks at both levels. The deep Escape win difference remained uncertain. Following through stairs sharply reduced logouts but also exposed the hunter to deaths. [Paired estimates](encounter/paired.csv) · [Stair results](encounter/scores.csv) · [Plan on #235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8188700386)

## Head to head

Every row is a separate change to the [released Pursuit policy](PURSUIT-V8.md) against that same release. Each cell has 256 starts in two equal seed blocks with both seats. The two modes use their actual safety-50 Arena settings. Pursuit routes to Frontier outside level-30 Escape. The follow rule has no stairs to use here. All its ordinary results matched the control. [Schedule](encounter.py) · [Routing checks](test_pursuit_v8.py) · [Per-start evidence](encounter/starts.csv.gz)

Surviving KO rates are percentages. The three final-position rows are alternatives within technique 4. [All scores](encounter/scores.csv)

| Technique | Escape 1 | Escape 30 | Deathmatch 1 | Deathmatch 30 |
|---|---:|---:|---:|---:|
| Pursuit | 0.39 | 49.22 | 50.00 | 49.61 |
| 1 · Step out and return | 0.00 | 50.39 | 48.44 | 48.44 |
| 2 · Staff before whip | 0.39 | **53.91** | **75.78** | **77.73** |
| 3 · Restore defensive kit | 0.39 | 41.41 | 50.00 | 49.61 |
| 4 · Direct attack | 0.39 | 49.22 | 50.00 | 50.00 |
| 4 · Stand underneath | 0.00 | 47.66 | 46.88 | 48.83 |
| 4 · Move five tiles south | 0.00 | 42.58 | 47.27 | 48.05 |
| 5 · Follow at stairs | 0.39 | 49.22 | 50.00 | 49.61 |

## What changed

**1. Repeated step-outs.** On a visible Entangle, close to the same tile, step aside before the next expected whip attack, swing and return. In deep Escape the rule changed actions in 197 fights, completed 254 attack cycles and raised time underneath from 134 to 783 ticks. Incoming direct damage during a hold rose from 7.13 to 7.51 per hold. Incoming DPS during holds went from 1.096 to 1.228, a difference of +0.132 with a paired 95% interval of −0.027 to +0.299. The observed improvement in win rate was 1.17 points (−2.73 to +5.08). [Policy](../../../server/engine/tools/lockstep/encounter.ts) · [Counts](encounter/scores.csv) · [Intervals](encounter/paired.csv)

**2. Staff display.** Against visible melee protection, show the kit's Zamorak staff three ticks after a whip swing, then request the whip next tick. On level-30 Deathmatch, melee protection at actual whip rolls dropped from 99.63% to 52.41%. Damage per attack rose from 2.957 to 3.841 and direct DPS dealt/taken changed from 1.746/1.746 to 2.021/1.571. At level 1 damage per attack rose from 2.917 to 3.835. Win gains were +28.13 points at level 30 (+23.44 to +32.81) and +25.78 at level 1 (+21.09 to +30.47). [Roll audit](../../../server/engine/tools/lockstep/combat-audit.ts) · [Scores](encounter/scores.csv) · [Paired differences](encounter/paired.csv)

At level-30 Escape just 4 of 6,426 whip rolls immediately following a single staff tick were unprotected. The win gain was +4.69 points (−1.56 to +11.33). Against a separate reactive mage in that setting, damage per attack went from 3.629 to 4.325 (+0.696, interval +0.452 to +0.956). The comparison measures the entire intervention, including delays and later switches. It does not establish why a particular opponent changed prayer. [Per-opponent splits](encounter/splits.csv) · [Estimates](encounter/paired.csv)

**3. Defensive restoration.** After rune consumption, request black dragonhide, dragon platelegs and whip in that order, one available switch per input. In deep Escape, both armour pieces were back within three inputs on 342 of 345 eligible robe casts, versus 0 of 454 for control. Incoming magic DPS was 0.072 versus 0.071. Survival rose from 50.00% to 60.16% while wins fell from 126 to 106 and separations rose from 2 to 48. The score changed by only +0.003 (−0.098 to +0.105). Against the reactive mage, magic DPS taken rose from 0.899 to 0.943. No eligible robe casts occurred in the other three ordinary duel settings. [Scores](encounter/scores.csv) · [Intervals](encounter/paired.csv)

**4. Position at thaw.** In the last four estimated hold ticks, keep issuing attacks, stand on the target, or move five tiles south, capped at the edge. The separate runner test crosses the [three departures](../../../server/engine/tools/lockstep/breakaway.ts) at ticks 1, 12 and 24 with magic, melee and reactive protection. Each row below covers 864 starts at level-30 Escape. [Detailed results](encounter/scores.csv) · [Runner profiles](encounter/splits.csv)

| Position | KOs | Deaths | Crossings | Lost contact | South at thaw | First legal refreeze | Refreeze within 10 legal ticks |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pursuit | 290 | 7 | 519 | 48 | 0.0% | 17.50% | 73.44% |
| Direct | 285 | 8 | 503 | 68 | 0.0% | 17.98% | 72.83% |
| Underneath | 223 | 11 | 526 | 105 | 0.0% | 14.51% | 74.77% |
| South | 277 | 9 | 483 | 98 | 98.5% | 15.48% | 75.00% |

The south lead reduced crossings by 36 but lost contact 50 more times and won 13 fewer fights. Its KO difference was −1.50 points (−5.32 to +2.20). Direct attack and Pursuit each landed 1,323 first-legal refreezes on different numbers of opportunities. Standing underneath cost 7.75 points (−11.34 to −4.28). At level 1 every runner crossed in both policy settings. In the level-30 Deathmatch stress test, only the south variant scored a KO, once. All other starts there ended in separation. [Paired differences](encounter/paired.csv) · [Counts](encounter/scores.csv)

**5. Stair pursuit.** The hunter uses sight loss near the last visible stair to decide whether to climb. The control waits for sight to return. The runner attacks first, then attempts to alternate floors up to five times and requests logout every three ticks after the first crossing. The three departures are ticks 8, 16 and 24, with minimum waits of 3, 5 and 7 ticks between crossings. Each row has 384 paired starts per strategy. Values run from control to follow. [Local staircase](../../../server/engine/tools/lockstep/stair-chase.ts) · [Scores](encounter/scores.csv)

| Policy | Logouts | Sight regained after last crossing | Attack after last crossing | Surviving KOs | Hunter deaths |
|---|---:|---:|---:|---:|---:|
| Escape 1 | 379 → 105 | 9 → 378 | 3 → 327 | 5 → 279 | 0 → 0 |
| Escape 30 | 384 → 16 | 43 → 384 | 0 → 380 | 0 → 211 | 0 → 157 |
| Deathmatch 1 | 373 → 50 | 13 → 378 | 7 → 333 | 11 → 307 | 0 → 27 |
| Deathmatch 30 | 382 → 16 | 9 → 380 | 1 → 364 | 2 → 336 | 0 → 32 |

At level-30 Escape the hunter regained sight in 2.67 ticks on average across all successful returns, versus 7.27. Of 368 starts without a runner logout, 211 ended in a surviving KO and 157 in hunter death, including five mutual KOs. The test establishes a cost to always following. The dungeon is a flat local fixture with relocated [Wilderness stairs](../../../server/content/scripts/ladders+stairs/scripts/stairs.rs2#L125-L148). Stair interaction, combat and [logout processing](../../../server/engine/src/engine/World.ts#L881-L935) run on the server. The geography, runner script and timings are experimental. They do not reproduce the captured player's hidden inputs. [Per-start evidence](encounter/starts.csv.gz)

## Reproduction and scoring

The [schedule](encounter.py) uses 1,216 distinct seeds from 1,735,100,000 onwards. The seed audit checked 9,914 previous seeds. Only the original 8,192 duels are head-to-head results. The 13,824 southbound starts, 3,072 stair starts and 1,536 reactive-mage starts use scripted opponents. Stress cases keep the hunter's mode policy but permit the scripted opponent to flee in either mode. No stress start counts toward the ordinary Deathmatch score. [Schedule validation](test_encounter.py) · [All 26,624 starts](encounter/starts.csv.gz)

- A win requires a surviving KO. A mutual counts as a death. The [Escape score](BENCHMARK.md#reading-the-scorecard) is win fraction plus 0.8 times survival. Deathmatch uses win fraction. A 12-tile separation is unresolved. A stair logout requires a request and server removal after the combat restriction. The stair test suppresses the ordinary separation cutoff across floors. [Terminal checks](../../../server/engine/tools/lockstep/pvp.ts)
- Direct DPS divides positive combat hitmarks by 0.4 seconds per tick. Poison is separate. Incoming magic uses delivered hitmarks matched to damage rolls in order, checking amounts and delay. Damage per attack divides direct damage by attack rolls, including misses and individual dagger rolls. Protection is measured on the roll. The display count requires a whip before and after one tick of staff and a melee roll on return. [Measurements](encounter_report.py)
- Conversion counts surviving wins among fights with at least one observed Entangle impact. Hold damage counts hitmarks received on cycles starting with a positive target freeze timer. A cycle requires a shared tile, an adjacent attack and a return. Same-floor thaw positions exclude map changes. First-legal refreeze uses the first tick after the five-tick immunity window, conditional on reaching it. The ten-tick metric starts there. An empty denominator is blank. [Freeze checks](../../../server/content/scripts/skill_combat/scripts/pvp/pvp_magic.rs2#L86-L105) · [Reducer](encounter_report.py)
- A paired interval uses 5,000 within-block bootstrap resamples by seed, preserving both seats and every opponent profile together. These are exploratory 95% intervals without multiple-comparison adjustment. No training, policy selection or Fleet Desk change is included. [Block and profile splits](encounter/splits.csv) · [Differences from control](encounter/paired.csv)

Run from this directory with the [local lockstep prerequisites](README.md) and a fresh scratch directory. The first two commands verify the archived results without rerunning combat. [Harness](encounter.py) · [Report generator](encounter_report.py)

```sh
export OPENBLAS_NUM_THREADS=1
python3 -m unittest test_encounter test_pursuit_v8
python3 encounter_report.py
work=$(mktemp -d)
for panel in duel south stairs reactive
do
    python3 encounter.py "$panel" "$work" --jobs 4 || exit 1
done
python3 encounter_report.py --raw "$work" --output "$work/report"
diff -u encounter/scores.csv "$work/report/scores.csv"
```

## Local verification

The evaluation ran against the Pursuit release at [04c4891e](https://github.com/notdiogenes/rs-sdk/tree/04c4891e). Replaying the first four control seeds in both seats of each cell with the study and combat audit disabled reproduced all 32 outcomes, tick counts, death flags, poison totals and direct hitmark timelines. Rebuilding the three CSVs from the per-start archive matched. The original PvP suite passed 279 tests, the [study checks](test_encounter.py) passed three, and the five focused Bun files passed 96 tests including the [new action tests](../../../server/engine/test/encounter.test.ts). The full engine type check retained the two baseline errors in [websocket-compression.ts](../../../server/engine/tools/bench/websocket-compression.ts) at lines 20 and 64.
