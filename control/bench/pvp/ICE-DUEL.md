# Ancient Magicks Red and Blue self-play

**Recommendation.** Keep both finalists as training opponents. Blue won 149/192 against Red in each mode but only 27/128 in Escape and 40/128 in Deathmatch against Combined. Next, test enabling timed prayer switches only after observing repeated spell responses to melee protection. Include Combined and earlier opponents in every selection round. [Results](ice-duel/scores.csv) · [Intervals](ice-duel/paired.csv)

## Design

Red and Blue took turns choosing a response to a frozen opponent. Both used the same local engine, Goondelf equipment, two sharks, safety 50, both starting sides, and Wilderness levels 22 and 30. These are one-on-one policy searches with fixed network weights. Each Ancient fighter has its own runes, spellbook, input history and visible freeze estimate. Actual timers are checked after both fighters decide. [Fixture](../../../server/engine/tools/lockstep/pvp.ts) · [Decisions](../../../server/engine/tools/lockstep/ice.ts) · [Training](ice_duel.py) · [Referee](ice_duel_referee.py)

**Adjusted controls.** The original [Barrage and Blitz settings](ancient-ice/policies.json) use the same shared movement fixes as every new candidate here. Two Blitz bots originally stayed stacked to tick 3,000 on seed 2010000000. Separating according to the last approach direction resolved the replay by knockout at tick 101 in either role. A blocked south step now checks for a walkable alternative. The engine still enforces arena boundaries and movement checks. [Movement tests](../../../server/engine/test/ancient-blue.test.ts) · [Run note](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8198027873)

## What each side exploited

The first four rounds searched casting, armour, weapon display, movement and prayer choices. Both sides returned to the adjusted Barrage settings in round two. The next four rounds added timed changes of protection prayer and varied how long the bot waits before casting on an opponent showing melee protection. The selection used 10,944 training starts in total. Priority goes to fewer timeouts, then average and weakest-opponent reward, then HP plus remaining food margin. [Selection](ice-duel/training.csv) · [Policies](ice-duel/policies.json) · [Ranking](team_study.py)

| Response | Escape decision | Deathmatch decision | Escape wins | Deathmatch wins |
|---|---|---|---:|---:|
| Red 3 vs Barrage | Cast on first melee protection observation | Same | 103/192 | 99/192 |
| Blue 3 vs Red 3 | Match Red | Add prayer switch after three ticks | 94/192 | 112/192 |
| Red 4 vs Blue 3 | Switch after three ticks, cast threshold three | Switch after four ticks, cast threshold five | 118/192 | 154/192 |
| Blue 4 vs Red 4 | Switch after three ticks, cast threshold six | Switch after five ticks, cast threshold five | 149/192 | 149/192 |

The table uses [independent fights](ice-duel/scores.csv). The switch threshold counts consecutive observations of the fighter's own melee protection before requesting magic protection. The cast threshold counts consecutive observations of the opponent's melee protection. Other reasons to cast, such as distance or pursuit, remain active. [Protection](../../../server/engine/tools/lockstep/saradomin.ts) · [Casting](../../../server/engine/tools/lockstep/ice.ts)

**Melee openings.** In Deathmatch against Red 4, Blue 4 made 3,498 melee attempts. Of those, 1,144 faced no melee protection. Red made 2,905 melee attempts, with only 238 unprotected. These counts include misses. Blue's DPS was 3.532 against 2.794 incoming. In Escape, Blue's DPS was 3.381 against 2.371 incoming. The two finalists differ in the Escape cast threshold and the Deathmatch prayer threshold respectively. [Per-fight counts](ice-duel/duel.csv.gz) · [Settings](ice-duel/policies.json) · [Scores](ice-duel/scores.csv)

**The counter to constant magic protection.** Against the variant that repeatedly casts and maintains magic protection, the Barrage control had 2,344 unprotected melee opportunities in Escape and 2,707 in Deathmatch. The variant won 30/192 and 20/192 respectively. The control itself changes its attack choice in response to visible melee protection. [Flood variant](ice_duel.py) · [Combat rules](../../../server/engine/tools/lockstep/ice.ts) · [Fight records](ice-duel/duel.csv.gz)

## Transfer to other opponents

The independent Referee ran 7,248 starts on 344 fresh seeds with no timeouts. Identical ordered pairings within each mode reuse the same records. The source and opponent columns identify the underlying pairing. Both seats stay together in 5,000 bootstrap resamples within each level. Intervals are pointwise 95% estimates. [Schedule and scoring](ice_duel_referee.py) · [Verification](test_ice_duel.py) · [Scores](ice-duel/scores.csv)

| Opponent | Mode | Barrage control | Red 4 | Blue 4 | Blue minus control, points (95% interval) |
|---|---|---:|---:|---:|---:|
| Barrage control | Escape | 95/192 | 112/192 | 111/192 | +8.33 (+1.04 to +15.10) |
| Barrage control | Deathmatch | 96/192 | 52/192 | 78/192 | −9.38 (−16.15 to −2.60) |
| Combined | Escape | 71/128 | 27/128 | 27/128 | −34.38 (−44.53 to −24.22) |
| Combined | Deathmatch | 64/128 | 21/128 | 40/128 | −18.75 (−28.14 to −8.59) |
| Southbound runners | Escape | 423/432 | 419/432 | 421/432 | −0.46 (−2.78 to +2.08) |

A simultaneous KO gives neither fighter a win. Seed 2011000038 produced that result in both roles of the Escape control mirror. Southbound runners escaped cleanly five times against the control, seven against Red and six against Blue. [Paired differences](ice-duel/paired.csv) · [Duels](ice-duel/duel.csv.gz) · [Combined](ice-duel/combined.csv.gz) · [Runners](ice-duel/south.csv.gz)

## Reproduction

From this directory, verify archived results with the [Referee](ice_duel_referee.py) and [tests](test_ice_duel.py).

~~~sh
export OPENBLAS_NUM_THREADS=1
python3 ice_duel_referee.py verify
python3 -m unittest test_ice_duel test_ancient_study
~~~

Regenerate in a clean checkout with dependencies installed using the [training schedule](ice_duel.py) and [local engine](../../../server/engine/tools/lockstep/pvp.ts).

~~~sh
export OPENBLAS_NUM_THREADS=1
(cd ../../../server/engine && bun run build)
raw="$(mktemp -d)"
python3 ice_duel_referee.py train --raw "$raw/train" --jobs 5
python3 ice_duel_referee.py test --raw "$raw/test" --jobs 5
~~~
