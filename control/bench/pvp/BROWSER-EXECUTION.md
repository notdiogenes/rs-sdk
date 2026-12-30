# Local browser execution checks

See the [Referee report](BROWSER-QUALIFICATION.md) for the five qualification criteria, seed schedule, results and reproduction commands.

## What the tests exercise

The [packet tests](../../../server/webclient/src/bot/PvpAssistant.test.ts) arm the [one browser candidate](../../../server/webclient/src/bot/tide-candidate.ts) on local client fixtures and inspect bytes in the client output buffer.

| Test | Client evidence |
| --- | --- |
| Duel Arena | No Fight during countdown or without incoming contact. Fight targets slot 1. Stop prevents another write. |
| Wilderness Deathmatch | The client waits for native authorization before writing Fight. Stop prevents another write. |
| Wilderness Escape | The client writes routed movement. Logout stays manual. |
| Standard spellbook | The client serializes a targeted spell for the assigned opponent in the ring. |

The client tests use no socket. The [Wilderness fixture](../../../server/engine/tools/lockstep/mixed-fixture.ts) and [Duel Arena simulation](../../../server/engine/test/sim/browser-qualification.sim.ts) run the [browser dispatcher](../../../server/engine/tools/lockstep/fleet-fixture.ts) against engine observations. The engine tests separately exercise handlers. These tests do not measure network latency or live account performance.

## Duel setup and scoring

The simulator sets the spellbook at login, checks both equipment sets and magic tabs after the countdown, and verifies the assigned target on attacks and casts. The match uses a no-stakes duel with no rule restrictions. If the initial distance exceeds 15 tiles, the initiator approaches the middle for visibility. The candidate receives no special opening instruction. The [map loader](../../../server/engine/src/engine/GameMap.ts) loads the adjacent eastern squares for this local world.

The first batch halted on seed 3980001159, seat 1, Reversal. The losing fighter showed 1 HP while [duel status](../../../server/content/scripts/minigames/game_duelarena/configs/duelarena.constant) was already 7. The simulator checks both HP and the [server loss state](../../../server/content/scripts/minigames/game_duelarena/scripts/duel_arena_finish.rs2) and verifies the winner screen for a sole knockout. Both fighters falling counts as zero wins.

The Referee restarted the batch on the same seeds. All 127 earlier rows matched on wins, tick counts, openings and action counts. Only the death flag on seed 3980001134, seat 0, v14 changed from 0 to 1. The original partial batch and setup pilots contribute zero starts to the report.
