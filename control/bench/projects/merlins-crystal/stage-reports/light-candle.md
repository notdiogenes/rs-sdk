# Merlin’s Crystal · Lighting the black candle

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#candle-lighting-evidence) · [Run JSON](../light-candle-runs.json) · [Reports by test](../test-reports/README.md)

At journal stage 4, use tinderbox 590 on unlit black candle 38. The game removes one unlit candle and adds one lit black candle 32 without consuming the tinderbox. The lighting script skips its usual message for black candles, so the controller checks inventory counts before handing off. [Tinderbox operation](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/skill_firemaking/scripts/firemaking.rs2#L13-L28) · [Lighting effect](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/skill_firemaking/scripts/light_source.rs2#L1-L11) · [Black candle item](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/quests/quest_arthur/configs/quest_arthur.obj#L79-L94) · [Lighting controller](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/tasks/quests/merlins-crystal.ts#L763)

## Gate result

**11/11 fresh passes, zero failures, zero expected blocks.** Every independently seeded account reloaded with one lit black candle, one tinderbox, journal stage 4, and the same quest flags. Candidate `70db1af` and campaign seed `10670732416008`. Elapsed times include world startup, the checkpoint and reload (16.208–42.272 seconds). [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L2708) · [Run JSON](../light-candle-runs.json)

## Tests and results

### Clean · Unlit candle and a saved lit candle

Start the first save at the candle shop with tinderbox 590 and unlit black candle 38. In the second save, add lit black candle 32 and leave the spare unlit candle in the pack. The first tests the normal item use. The second tests whether a restart recognizes that one lit candle is already available without lighting the spare. [Lighting controller](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/tasks/quests/merlins-crystal.ts#L763) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L746)

**Passed.** One real use at tick 13 changed unlit 1→0 and lit 0→1 by tick 15. The tinderbox remained at one. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [16.208 s · seed 91080505612724](../light-candle-runs.json#L4653)

**Passed.** The controller made zero item uses and handed off at tick 12. The lit candle, spare unlit candle, and tinderbox each remained at one. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [17.507 s · seed 21353229626841](../light-candle-runs.json#L636)

### I01 · Lighting with two, one, and zero free slots

Vary only the backpack filler around a tinderbox and an unlit black candle. Seed the altar-words flag in component value 1. The script removes the unlit candle before adding its lit form. The swap should need no extra slot and leave the altar-words flag and every other item unchanged. [Tinderbox operation](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/skill_firemaking/scripts/firemaking.rs2#L13-L28) · [Lighting effect](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/skill_firemaking/scripts/light_source.rs2#L1-L11) · [Black candle item](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/quests/quest_arthur/configs/quest_arthur.obj#L79-L94) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L746) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L2708)

**Passed.** Free slots stayed 2→2. The candle changed 38→32 in one real use, and the saved component value stayed 1. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [20.382 s · seed 32210959058548](../light-candle-runs.json#L2393)

**Passed.** Free slots stayed 1→1. The candle changed 38→32 in one real use, and the saved component value stayed 1. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [18.923 s · seed 246479643975351](../light-candle-runs.json#L822)

**Passed.** Free slots stayed 0→0. The candle changed 38→32 in one real use, and the saved component value stayed 1. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [18.833 s · seed 156599922350331](../light-candle-runs.json#L3032)

### I02 · Missing tinderbox with stocked and empty banks

Remove the tinderbox and coins from the backpack. Put one spare tinderbox in the first fixture’s Catherby bank and leave the second bank empty. The controller should recover the stocked tool without spending coins. With no stocked tool it should earn the shop price, buy one from Arhein, and use it only after the shop has closed. [Tinderbox recovery](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/tasks/quests/merlins-crystal-supplies.ts#L200) · [Arhein’s tinderbox stock](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/server/content/scripts/areas/area_catherby/configs/catherby.inv#L79) · [Catherby coin source](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/tasks/quests/merlins-crystal-supplies.ts#L12)

**Passed.** Withdrew one tinderbox at tick 27. No shop purchase occurred. The tool was recovered before the real lighting use at tick 33. Reloaded at `(2807, 3441, 0)` with one lit black candle and one tinderbox. [25.129 s · seed 125131478899309](../light-candle-runs.json#L4027)

**Passed.** Earned 3 coins in Catherby and spent 1 on one tinderbox from Arhein. The tool was present before the real use at tick 73. The remaining purse held 2 coins. Reloaded at `(2803, 3431, 0)` with one lit black candle and one tinderbox. [42.272 s · seed 203378827445809](../light-candle-runs.json#L1815)

### A01 · Accepted use with no swap, then rejected use

Intercept the first two tinderbox-on-candle requests before sending them to the game. Acknowledge the first without an effect and return `client_rejected` for the second. The SDK documents actions that can be accepted without a game trigger running. The controller should confirm that the unlit candle is still present before trying again. [Intercepted item uses](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/light-candle-faults.ts#L76) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/1c717e35eaaa2cd8ef99170f9c571ee1dabdee42/AGENTS.md#L493)

**Passed.** The intercepted uses at ticks 12 and 21 left one unlit candle and zero lit candles. The controller retried twice. Its third request was the sole real use and completed at tick 32. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [25.970 s · seed 71241862304249](../light-candle-runs.json#L75)

### R01 · Candle lights before the use result is seen

Forward the real tinderbox use, wait until the unlit candle is gone and a lit one is present, then return `timeout` in place of the successful dispatch result. This tests a missing result after the game has changed the inventory. The controller should finish from the observed swap without trying to light a second candle. [Timeout after the swap](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/light-candle-faults.ts#L87) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L746)

**Passed.** The game recorded the lit candle by tick 16. The controller received `timeout`, checked one lit candle, zero unlit candles, and one tinderbox, and handed off at tick 16 with no retry. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [18.823 s · seed 241554698484847](../light-candle-runs.json#L3703)

### R02 · Delayed state before use and after the swap

Hold incoming state for 1.4 seconds when the journal first closes and again when the lit candle first appears. Suppress fresh frames during each hold. These cuts test whether the controller waits for current inventory before issuing the use and for the swapped item before handing off. [State holds and releases](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/light-candle-faults.ts#L48) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L746)

**Passed.** The ready-state release advanced tick 10→15 and withheld 4 frames. The swap-state release advanced tick 18→23 and withheld 4 frames. No item use occurred during either hold. One real use and the refreshed lit candle led to handoff at tick 23. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [23.315 s · seed 79504616502619](../light-candle-runs.json#L1476)

### Q01 · Stop at the lit candle and verify the saved state

Start with the unlit candle and stop at the first verified lighting handoff. Restart the local world from that save and confirm the lit candle, remaining tinderbox, position, and journal stage. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/70db1af8df1e3d67bf5fe346575bb8a8b1e55026/control/bench/projects/merlins-crystal/adapter.py#L2708)

**Passed.** The controller emitted only `light-candle` at tick 15 and exited with code 75. The restarted world reloaded journal stage 4 with unchanged quest points and component flags. Reloaded at `(2800, 3439, 0)` with one lit black candle and one tinderbox. [17.580 s · seed 209395686267203](../light-candle-runs.json#L4371)

## Earlier runs and verification

| Earlier fixture | Outcome | Observation | Elapsed | Evidence |
| --- | --- | --- | --- | --- |
| `clean` | Failed | The prior controller recorded the wax-exchange handoff, then exited at journal stage 4 without using the tinderbox. | 9.065 s | [Run record](../light-candle-runs.json#L4994) |

Earlier attempts contributed zero fresh gate credit. All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the prior checkout. [Checks and earlier receipts](../light-candle-runs.json)
