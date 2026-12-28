# Guarded hybrid at safety 50

The subsequent [Frontier v4 release](FRONTIER.md) adds timing changes and brings this hybrid to Fleet Desk. Results below are from the earlier five-opponent study.

[Confirmation data](hybrid-confirm.json) · [Development screen](hybrid-screen.json) · [First comparison](hybrid-first.json) · [Issue #235](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8152079412)

**Keep the guarded hybrid for both modes in the local benchmark.** The [loader](hybrid.py) returns the evaluated kit and policy via `guarded_policy(deep, deathmatch)`. This study kept the [then-current Fleet Desk lineup, ratings and default](https://github.com/notdiogenes/rs-sdk/blob/1cd2ab190b49ec0155b37ccfb56ae1dc009e52df/control/bench/pvp/RATINGS.md). This study combines frozen policies and screens decision rules. No network weights were updated.

## Independent confirmation

[Full results by mode, rival and depth](hybrid-confirm.json) · [Frozen choice](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151984634)

| Actor | Escape wins / 1,280 | HP/s | Survival | Deathmatch wins / 1,280 | HP/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Guarded hybrid** | **394 (30.78%)** | **2.742** | **98.44%** | **1,176 (91.88%)** | **2.857** |
| First hybrid | 345 (26.95%) | 2.685 | 93.36% | 986 (77.03%) | 2.667 |
| Tactical v2 | 342 (26.72%) | 2.024 | 93.98% | 791 (61.80%) | 2.207 |
| Whip Feint v3 | 86 (6.72%) | 1.470 | 97.34% | 681 (53.20%) | 1.522 |

On 256 reserved seeds, 91,200,000–91,200,255, each of the four actors played both seats against all five frozen releases in each mode at levels 1 and 30. One mode and depth per seed gives 10,240 starts. Parent self-play is included. Comparing versions on this shared schedule avoids mixing the [first comparison](hybrid-first.json) and confirmation seeds. [Schedule](hybrid.py)

### Head-to-head results

Each row reports the guarded hybrid's wins, draws and losses over 256 starts per mode. DPS pairs are direct HP/s dealt and received. [Confirmation matchups](hybrid-confirm.json)

| Rival | Escape W / D / L | HP/s for / against | Deathmatch W / D / L | HP/s for / against |
| --- | ---: | ---: | ---: | ---: |
| Tactical | 38 / 213 / 5 | 2.340 / 1.151 | 241 / 0 / 15 | 2.394 / 1.302 |
| Whip Feint | 30 / 223 / 3 | 2.049 / 1.513 | 202 / 4 / 50 | 2.204 / 1.690 |
| Classic Tribrid | 30 / 215 / 11 | 2.255 / 1.419 | 225 / 0 / 31 | 2.095 / 1.262 |
| Tick | 138 / 117 / 1 | 3.884 / 1.258 | 252 / 0 / 4 | 4.635 / 1.689 |
| Classic Melee | 158 / 98 / 0 | 4.335 / 0.920 | 256 / 0 / 0 | 5.222 / 1.417 |

The 866 escape draws split into 541 exits and 325 contact breaks. All four deathmatch draws were mutual deaths. Against melee the guarded hybrid matched Tactical on wins and direct damage rates in both modes. Against the three tribrids, escape wins rose from 49 to 98 and losses fell from 84 to 19 relative to the first hybrid. Deathmatch wins rose from 478 to 668. [Confirmation data](hybrid-confirm.json)

### Differences on the same seeds

The [paired bootstrap](hybrid_report.py) gives 95% intervals. Win differences are in percentage points. DPS differences use elapsed fight time. [Estimates](hybrid-confirm.json)

| Guarded minus | Escape wins | Escape HP/s | Deathmatch wins | Deathmatch HP/s |
| --- | ---: | ---: | ---: | ---: |
| First hybrid | +3.83 [2.11, 5.55] | +0.057 [−0.007, 0.124] | +14.84 [12.34, 17.34] | +0.190 [0.136, 0.243] |
| Tactical | +4.06 [2.34, 5.78] | +0.718 [0.656, 0.781] | +30.08 [27.81, 32.34] | +0.649 [0.597, 0.704] |
| Whip Feint | +24.06 [21.48, 26.64] | +1.271 [1.211, 1.332] | +38.67 [36.25, 40.94] | +1.335 [1.280, 1.392] |

Against the first hybrid, the interval for outgoing escape DPS includes zero. Incoming escape DPS fell from 1.726 to 1.290 (difference −0.436, interval −0.485 to −0.386). The final test measures the combined changes. Separate contributions are exploratory. [Confirmation](hybrid-confirm.json) · [Development arms](hybrid-screen.json)

## Independent review and revisions

[Review plan](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151879316) · [Decision before confirmation](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151984634)

The review challenged the pooled score, permanent switching on a single weapon display, and counting cast attempts as pressure. In the [fixed replay](hybrid_replay.py) at seed 91,100,128 both sides together sent 486 cast requests. The first hybrid and Whip Feint spent 247 of 252 frames two tiles apart. The first hybrid equipped a robe before seeing the rival's staff. These observations motivated three [changes](../../../server/engine/tools/lockstep/hybrid.ts).

1. Start Whip Feint provisionally at tick 1 when the gap holds beyond melee range and the rival shows melee protection. An incoming spell, visible bind or two consecutive non-melee weapon observations confirm it. Revert when unconfirmed after five ticks, once the flash ends and any reserved cast or armed special clears.
2. At distance two or three against magic protection, spend up to four ticks closing with the whip after two blood runes disappear. Ignore Charge, an observed bind or an armed special. The [controller](../../../server/engine/tools/lockstep/tactics.ts) still prioritizes food, defense, footwork and queued Entangle.
3. At melee range prefer melee protection against a whip, dagger or dart display. This can misread a genuine dart attack. The results cover this roster and its usual kits.

The [screen](hybrid-screen.json) used the three tribrids at both depths, 91,300,000–91,300,063. Each arm had 192 starts per mode. The [selection rule](hybrid_report.py) filters out lower win counts and ranks the remainder by wins + 0.8 × survival count. The guard narrowly beat rushing in escape, 169.6 to 168.8. Rushing had eight extra wins at the cost of eleven additional deaths. On the reserved seeds we required no regression in wins or score against tribrids and against each melee release. Both modes passed. [Decision record](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151984634)

| Development variant | Escape wins | Alive | Deathmatch wins |
| --- | ---: | ---: | ---: |
| First hybrid | 9 | 173 | 116 |
| Provisional opener | 15 | 185 | 138 |
| Opener with post-cast advance | 8 | 186 | 146 |
| Opener with advance and guard | 16 | 192 | 161 |
| Opener with immediate rush | 24 | 181 | 141 |

A [synthetic melee opponent](../../../server/engine/test/pvp-duel.test.ts) holding position with melee protection and showing darts for one tick exposed a dropped Entangle retry when the provisional opener expired. The [reservation check](../../../server/engine/tools/lockstep/freeze.ts) now defers fallback until visible rune consumption or expiry. The 5,120 hybrid confirmation records matched byte for byte after the fix. No mirror pairs disagreed on the confirmation panel. [Confirmation](hybrid-confirm.json)

### Genuine darts

The [separate stress test](hybrid-darts.json) kept Whip Feint's kit, substituted the existing darts offense and compared the same post-cast advance with and without the guard. The 128 fresh seeds starting at 91,400,000 were split across both depths and modes. The guard won 118/128 deathmatches vs 128/128 unguarded, a **7.81 point loss** (95% interval −13.28 to −3.13). Incoming DPS rose from 0.694 to 1.268. Escape wins were 21 vs 22, an inconclusive difference. This [diagnostic](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8152150313) was excluded from selection and pooled results. A next experiment could distinguish sustained darts from a one-tick flash using consecutive visible frames.

## First implementation

Both parents share a kit, tick decisions and a Q network. The [combined actor](hybrid.py) starts with Tactical's kite in escape or catch in deathmatch. A [visible cue](../../../server/engine/tools/lockstep/hybrid.ts) activates Whip Feint for the remainder of the fight. Food, prayer and attack state stay in a [single controller](../../../server/engine/tools/lockstep/tactics.ts). No rival ID, private inventory, referee or seed enters this decision.

### First comparison

[Full matchup counts and paired intervals](hybrid-first.json) · [Issue results](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151781142)

| Actor | Escape wins / 1,280 | Direct HP/s | Survival | Deathmatch wins / 1,280 | Direct HP/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hybrid | 348 (27.19%) | 2.642 | 95.23% | 983 (76.80%) | 2.699 |
| Tactical v2 | 315 (24.61%) | 1.972 | 93.59% | 782 (61.09%) | 2.243 |
| Whip Feint v3 | 111 (8.67%) | 1.417 | 97.03% | 704 (55.00%) | 1.549 |

Against Tactical, the improvement in win rate was 2.58 percentage points in escape (95% interval +1.25 to +3.98) and 15.70 in deathmatch (+13.52 to +17.89). Against Whip Feint, the corresponding gains were 18.52 and 21.80 points, with 1.80 points lower escape survival. In direct deathmatches Hybrid went 196–60 against Tactical and 114–138 against Whip Feint, with four mutual deaths against the latter. Both Hybrid and Tactical swept the 512 melee deathmatches. [First panel](hybrid-first.json)

### Selection and scoring

The [pilot](hybrid-pilot.json) used 48 development seeds beginning at 91,000,000. A non-melee weapon, incoming spell or visible bind sufficed. Allowing a ranged or magic protection icon as an additional cue produced identical pilot totals. Two consecutive protection recommendations before replacing a prayer gave 55 wins and 229 survivors vs 56 and 221 in escape. Immediate replacement won 193 vs 188 deathmatches. We selected the simpler weapon/spell rule and slower protection changes in escape only by [wins + 0.8 × survivals](mobile.py).

The [first panel](hybrid-first.json) used 256 new seeds starting at 91,100,000, with 64 in each combination of rules and Wilderness level 1 or 30. Each actor faces all five releases in both seats, including mirrors for the parents. The earlier [rating panel](RATINGS.md) excluded mirrors. Treat the 7,680 starts as paired observations. The [report](hybrid_report.py) resamples whole seeds 5,000 times within each depth and mode, retaining both seats and all opponents.

Wins require a surviving fighter and a dead rival. Boundary exits, contact breaks and simultaneous deaths count toward starts without a win. Direct DPS divides summed positive type-1 HP by all elapsed ticks × [0.4 seconds](ARENA.md). The [recorder](../../../server/engine/tools/lockstep/pvp.ts) separates poison. One self-play duration differed by nine ticks. Both original records and eight identical 410-tick reruns are in [durationChecks](hybrid-first.json). The cause is unresolved. See [audit](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8151732976).

## Local reproduction

Use the [packed engine](README.md#reproduce), Python 3.10+ and NumPy. The [four fixed Lite replays](hybrid_replay.py) matched all inputs and actions over 83, 82, 252 and 62 frames. The corresponding guarded cases matched over 69, 102, 194 and 82 frames. The local Python suite passed 121 tests. The engine duel and lockstep suites passed 61. Lockstep type checking passed. Full engine type checking also reports two existing errors in the [WebSocket compression benchmark](../../../server/engine/tools/bench/websocket-compression.ts), TS2558 and TS2353. Run the following from this directory.

```sh
set -e
out=$(mktemp -d)
python3 hybrid.py "$out" pilot weapon either patient guard
python3 hybrid_report.py "$out" pilot weapon either patient guard
python3 hybrid.py "$out" first field feint
python3 hybrid.py "$out" first hybrid
python3 hybrid_report.py "$out" first hybrid
python3 hybrid_replay.py "$out/first-lite" first hybrid
python3 hybrid.py "$out" screen hybrid probe advance guarded rush
python3 hybrid_report.py "$out" screen hybrid probe advance guarded rush
python3 hybrid.py "$out" confirm field feint
python3 hybrid.py "$out" confirm hybrid guarded
python3 hybrid_report.py "$out" confirm hybrid guarded
python3 hybrid_replay.py "$out/guarded-lite" confirm guarded
python3 hybrid.py "$out" darts advance guarded --jobs 4
python3 hybrid_report.py "$out" darts advance guarded
python3 -m unittest discover
(cd ../../../server/engine && bun test test/pvp-duel.test.ts test/lockstep.test.ts)
```
