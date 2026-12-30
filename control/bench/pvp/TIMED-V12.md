# Timed v12 qualification

This is the initial decision. See [Timed close-range requalification](TIMED-CLOSE.md) for the later release.

**Hold v12.** Timed beat Interceptor and Frozen Range overall and in Deathmatch. It missed the level 22 Deathmatch field score by four wins. Frozen Range remains the newest selectable Arena opponent. [Decision](timed-v12/qualification.json) · [Announced gates](https://github.com/notdiogenes/rs-sdk/issues/235#issuecomment-8208649678) · [Roster](arena.py)

The local Referee verified 16,000 starts on 1,696 fresh seeds and 1,491,594 ticks with zero timeouts. Every setting used safety 50, two sharks and both starting positions. Timed used the [frozen finalist](dm-pressure/confirm/policies.json) with no refit. The staff pilot and equipment replays are outside the qualification sample. [Schedule and verifier](timed_v12.py) · [Decision](timed-v12/qualification.json)

## Arena comparisons

Each row covers 512 starts per policy. The control is Frozen Range playing the same opponent on the same seeds. Both ice fighters carry an Ancient staff. Interceptor keeps its Saradomin staff and standard spellbook. [Scores](timed-v12/scores.csv) · [All metric changes](timed-v12/differences.csv) · [Fight records](timed-v12/arena.csv.gz)

| Mode | Level | Opponent | v11 wins | Timed wins | Timed DPS out | Timed DPS in |
|---|---:|---|---:|---:|---:|---:|
| Deathmatch | 22 | Interceptor | 308 | 374 | 3.343 | 2.606 |
| Deathmatch | 30 | Interceptor | 304 | 346 | 3.333 | 2.666 |
| Deathmatch | 22 | Frozen Range | 252 | 348 | 3.157 | 2.609 |
| Deathmatch | 30 | Frozen Range | 251 | 321 | 3.048 | 2.663 |
| Escape | 22 | Interceptor | 301 | 301 | 2.994 | 2.670 |
| Escape | 30 | Interceptor | 303 | 303 | 2.921 | 2.643 |
| Escape | 22 | Frozen Range | 255 | 255 | 2.897 | 2.897 |
| Escape | 30 | Frozen Range | 251 | 251 | 2.866 | 2.866 |

Across both modes Timed won 1,324/2,048 against Interceptor and 1,175/2,048 against Frozen Range. Every one of the 2,048 paired Escape starts matched v11 across all recorded metrics. In Deathmatch the paired win gain across rivals was 13.38 percentage points, with a 95% interval of 10.89 to 15.97. The Referee resamples whole seeds within levels, keeping paired seats and rivals together. [Intervals](timed-v12/paired.csv) · [Decision](timed-v12/qualification.json) · [Methods](dm_pressure.py)

| Deathmatch metric across both rivals | Frozen Range | Timed |
|---|---:|---:|
| Wins / 2,048 | 1,115 | 1,389 |
| Outgoing DPS | 3.034 | 3.216 |
| Incoming DPS | 2.873 | 2.636 |
| Damage per attack | 5.92 | 6.36 |
| Attacks per minute | 30.73 | 30.33 |
| Incoming spells protected | 26.73% | 69.77% |
| Freeze holds | 4,960 | 4,638 |
| Shared-tile ticks during holds | 0 | 41,989 |
| Sharks eaten per fight | 1.71 | 1.53 |
| End HP | 18.11 | 24.80 |
| End prayer | 18.95 | 20.28 |
| Remaining HP advantage including food | +6.49 | +23.25 |

The HP advantage counts 20 HP per unused shark on either side. The [271 metrics](timed-v12/scores.csv) include attack cooldown coverage, opening and late damage, re-freezes, spacing, resources, exits, logouts, draws, starting seat and timeouts. [Metric definitions](dm_pressure.py) · [Referee](range_referee.py)

## Historical gates

Each setting requires field DPS above 3.5568, field score within 0.02 of v9 or higher, a direct majority over v9 and zero timeouts. Escape also requires fewer southbound crossings than v9. Each field row uses 576 starts per policy. Direct comparisons use 256 and runner tests use 288. [Historical rules](FROZEN-RANGE-V11.md#historical-qualification) · [Field](timed-v12/field.csv.gz) · [Direct](timed-v12/direct.csv.gz) · [Runners](timed-v12/south.csv.gz)

| Setting | Field DPS | Required score | Timed score | Direct wins | Crossings v9 → Timed |
|---|---:|---:|---:|---:|---:|
| Deathmatch 22 | 5.002 | 0.96611 | **0.96007** | 180 | — |
| Deathmatch 30 | 5.010 | 0.96958 | 0.99653 | 188 | — |
| Escape 22 | 4.521 | 1.71368 | 1.78750 | 236 | 209 → 5 |
| Escape 30 | 4.643 | 1.73903 | 1.76528 | 236 | 120 → 3 |

At Deathmatch 22, v9 won 568 of 576. Timed needed 557 wins and recorded 553. Seeds 2147203011 and 2147203008 accounted for 13 and six losses respectively across the paired seats and nine field opponents. Timed made 550 melee attacks, cast no Barrages, protected against 518 of 524 incoming melee attacks and used both sharks in all 23 losses. The paired design repeats seeds across opponents. All losses remain in the decision. [Individual fights](timed-v12/field.csv.gz) · [Paired effects](timed-v12/paired.csv)

## Equipment and spellbook compatibility

Both v11 Arena seats now start with a whip, an Ancient staff in inventory slot 2, Ancient Magicks and matching runes. The policy still observes the learned staff role. Normal and queued equip actions select the actual item from the kit. The spellbook is configured explicitly. This test covers Ice Barrage with the Ancient book and does not establish automatic fallback to Entangle. [Equipment mapping](../../../server/engine/tools/lockstep/saradomin.ts) · [Arena](../../../server/engine/tools/lockstep/manual.ts) · [Rune checks](../../../server/engine/tools/lockstep/ice-kit.ts)

The Referee checked the equipped staff on 111,400 recorded Barrage rolls from the measured side. The post-decision replay replaced the Ancient staff with a Saradomin staff on the ice fighters while retaining Ancient Magicks. All 576 Deathmatch 22 field outcomes matched. In a 512-start Arena subset, the switch to Ancient staves gained 25 wins and lost 23. Outgoing DPS changed from 3.024 to 3.075. This replay did not affect qualification. [Replay summary](timed-v12/staff.csv) · [Paired fights](timed-v12/staff.csv.gz) · [Replay code](timed_staff.py)

Local Chromium ran seven rounds in one packaged Arena, including both modes and depths, a switch to Interceptor and Pursuit, and a return to v11. A separate level 22 Deathmatch recorded a 73-tick KO and imported 74 frames. The browser logged HTTP 410 and 503 responses around shutdown. The rematch and capture checks both completed. [Browser evidence](timed-v12/browser.json) · [Smoke test](fleet_smoke.py)

## Reproduce

Run in `control/bench/pvp` with the [local builds](ARENA.md#local-launcher). The first commands verify the committed receipts. For fresh simulations of the recorded seeds, supply a new scratch directory in `WORK`. [Qualification script](timed_v12.py) · [Tests](test_timed_v12.py)

```sh
python3 timed_v12.py
python3 timed_staff.py
python3 -m unittest test_timed_v12 test_arena_ratings test_league_pool test_frozen_range_v11 test_dm_pressure test_goondelf
python3 timed_v12.py --run "$WORK/timed" --jobs 4
python3 timed_staff.py --run "$WORK/timed" --jobs 4
python3 fleet_smoke.py --frozen-only
python3 fleet_smoke.py --frozen-only --capture
```
