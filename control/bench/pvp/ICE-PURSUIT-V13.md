# Tribrid v13 · Ice Pursuit

In Fleet Desk, open **PvP Arena** and select **Tribrid v13 · Ice Pursuit**. Choose level 22 or 30 with safety 50. The two players have matched Ancient Goondelf kits. The **Frontier** marker identifies the current release. Ice Pursuit has no power rating. The [roster](arena-roster.json) keeps the original `blue` ID for saved fights. Older opponents, including Timed v12, remain selectable. [Arena guide](ARENA.md) · [Roster and settings](arena.py) · [Browser controls](arena.html)

| Objective | v13 behavior | Evidence |
|---|---|---|
| Escape | Qualified Blue | [Independent qualification](ZERO-ESCAPE.md) · [Frozen fighter](zero-replay/blue.json) |
| Deathmatch | Timed v12, unchanged | [Release](TIMED-CLOSE.md) · [Frozen fighter](timed-close/policies.json) |

## One policy for Escape and Deathmatch

Both objectives use the [v13 · Ice Pursuit model](ice-pursuit-v13-model.json). The [builder](build_ice_pursuit_v13.py) reads the frozen fighters offline and checks that their networks agree. It stores one shared network and one policy tree. The [loader](ice_pursuit_v13.py) reads only that file for Ice Pursuit. A [test](test_ice_pursuit_v13_model.py) checks the file access and compares both complete policies with their sources.

The public KO-only flag is 0 for Escape and 1 for Deathmatch. At round start, each varying numeric parameter is computed as bias + gain × flag. The same input enables optional features and sets the opening. Level, opponent name and seed play no part in this calculation. This preserves the specialists’ decisions through a single policy. There was no further training or claim of improved win rate. [Model construction](build_ice_pursuit_v13.py) · [Inference](ice_pursuit_v13.py)

## Local verification

The [paired check](ice_pursuit_v13_parity.py) ran each policy on 64 seeds against Timed v12, Frozen Range v11 and Interceptor v10, in both seats. All 384 pairs matched across 768 fights. Counts below are per policy. Coverage is limited to the four qualified combinations above. [Results and hashes](ice-pursuit-v13-parity.json) · [Fixture checks](test_ice_pursuit_v13.py)

| Objective | Level | Identical pairs | Ticks | Frames | Rolls |
|---|---:|---:|---:|---:|---:|
| Escape | 30 | 96/96 | 10,593 | 10,689 | 4,443 |
| Escape | 22 | 96/96 | 9,990 | 10,086 | 4,158 |
| Deathmatch | 30 | 96/96 | 9,427 | 9,523 | 3,825 |
| Deathmatch | 22 | 96/96 | 10,335 | 10,431 | 4,206 |
| **Total** | | **384/384** | **40,345** | **40,729** | **16,632** |

The first interleaved run differed in three timer columns that subtract the world tick. The [recorder](../../../server/engine/tools/lockstep/pvp.ts) uses the running world clock. Starting both policies in separate fresh worlds with the same ordering and four workers preserved every field, including timers. The comparison removes only the arm label. Use the same worker count for the [recorded digest](ice-pursuit-v13-parity.json).

The [packaged browser test](fleet_smoke.py) completed ten rounds in one world, including all four Ice Pursuit settings and switches to v12, v11, v10 and v8. A separate level 22 Deathmatch saved one 64-tick KO, 65 frames and five Ice Barrage rolls. The test verified both Ancient staves and the exported fight after Stop. The browser logged HTTP 410 and 503 while stopping the Arena. [Dashboard lifecycle](../../dashboard-pvp.ts) · [Runtime checksum](fleet-runtime.sha256)

Reproduce from this directory with the [local engine setup](README.md), four workers and a fresh scratch path. The browser checks use Playwright and Chromium. [Smoke test options](fleet_smoke.py)

```sh
python3 build_ice_pursuit_v13.py
python3 -m unittest test_ice_pursuit_v13 test_ice_pursuit_v13_model test_arena_ratings test_league_pool
python3 ice_pursuit_v13_parity.py "$(mktemp -d)" --jobs 4
python3 fleet_smoke.py --ice-pursuit-only
python3 fleet_smoke.py --ice-pursuit-only --capture
```
