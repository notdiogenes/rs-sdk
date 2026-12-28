# Tactical opening with Whip Feint at safety 50

[Issue and preselection](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151569947) · [Pilot data](hybrid-pilot.json) · [First comparison](hybrid-first.json) · [Rated releases](RATINGS.md)

This is an offline controller. The five Fleet Desk opponents, ratings and default stay unchanged. Both parents share a kit, tick decisions and a Q network. The [combined actor](hybrid.py) starts with Tactical's kite in escape or catch in deathmatch. A [visible cue](../../../server/engine/tools/lockstep/hybrid.ts) activates Whip Feint for the remainder of the fight. Food, prayer and attack state stay in a [single controller](../../../server/engine/tools/lockstep/tactics.ts). No rival ID, private inventory, referee or seed enters this decision.

## First comparison

[Full matchup counts and paired intervals](hybrid-first.json) · [Issue results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151781142)

| Actor | Escape wins / 1,280 | Direct HP/s | Survival | Deathmatch wins / 1,280 | Direct HP/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hybrid | 348 (27.19%) | 2.642 | 95.23% | 983 (76.80%) | 2.699 |
| Tactical v2 | 315 (24.61%) | 1.972 | 93.59% | 782 (61.09%) | 2.243 |
| Whip Feint v3 | 111 (8.67%) | 1.417 | 97.03% | 704 (55.00%) | 1.549 |

Against Tactical, the improvement in win rate was 2.58 percentage points in escape (95% interval +1.25 to +3.98) and 15.70 in deathmatch (+13.52 to +17.89). Against Whip Feint, the corresponding gains were 18.52 and 21.80 points, with 1.80 points lower escape survival. In direct deathmatches Hybrid went 196–60 against Tactical and 114–138 against Whip Feint, with four mutual deaths against the latter. Both Hybrid and Tactical swept the 512 melee deathmatches. [First panel](hybrid-first.json)

## Selection and scoring

The [pilot](hybrid-pilot.json) used 48 development seeds beginning at 91,000,000. A non-melee weapon, incoming spell or visible bind sufficed. Allowing a ranged or magic protection icon as an additional cue produced identical pilot totals. Two consecutive protection recommendations before replacing a prayer gave 55 wins and 229 survivors vs 56 and 221 in escape. Immediate replacement won 193 vs 188 deathmatches. We selected the simpler weapon/spell rule and slower protection changes in escape only by [wins + 0.8 × survivals](mobile.py).

The [first panel](hybrid-first.json) used 256 new seeds starting at 91,100,000, with 64 in each combination of rules and Wilderness level 1 or 30. Each actor faces all five releases in both seats, including mirrors for the parents. The earlier [rating panel](RATINGS.md) excluded mirrors. Treat the 7,680 starts as paired observations. The [report](hybrid_report.py) resamples whole seeds 5,000 times within each depth and mode, retaining both seats and all opponents.

Wins require a surviving fighter and a dead rival. Boundary exits, contact breaks and simultaneous deaths count toward starts without a win. Direct DPS divides summed positive type-1 HP by all elapsed ticks × [0.4 seconds](ARENA.md). The [recorder](../../../server/engine/tools/lockstep/pvp.ts) separates poison. One self-play duration differed by nine ticks. Both original records and eight identical 410-tick reruns are in [durationChecks](hybrid-first.json). The cause is unresolved. See [audit](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151732976).

## Local reproduction

Use the [packed engine](README.md#reproduce), Python 3.10+ and NumPy. The [four fixed Lite replays](hybrid_replay.py) matched all inputs and actions over 83, 82, 252 and 62 frames. Run the following from this directory.

```sh
set -e
out=$(mktemp -d)
python3 hybrid.py "$out" pilot weapon either patient guard
python3 hybrid_report.py "$out" pilot weapon either patient guard
python3 hybrid.py "$out" first field feint
python3 hybrid.py "$out" first hybrid
python3 hybrid_report.py "$out" first hybrid
python3 hybrid_replay.py "$out/first-lite" first hybrid
python3 -m unittest discover
(cd ../../../server/engine && bun test test/pvp-duel.test.ts)
```
