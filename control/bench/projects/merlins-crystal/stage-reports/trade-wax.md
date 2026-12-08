# Merlin’s Crystal · Trading wax for a black candle

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#wax-exchange-evidence) · [Run JSON](../trade-wax-runs.json) · [Reports by test](../test-reports/README.md)

The candle maker, NPC 562, spawns at `(2800, 3439, 0)` in Catherby. With the wax request active, the player answers the reminder and advances the exchange page. The game removes bucket of wax 30, gives unlit black candle 38, and clears bit mask 2 of varp 15. Journal stage 4 remains the same. [Candle maker game script](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1-L13) · [Candle maker spawn](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/maps/m43_53.jm2#L7268) · [Exchange controller](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/tasks/quests/merlins-crystal.ts#L690)

## Gate result

**12/12 fresh passes, zero failures, zero expected blocks.** Every independently seeded account reloaded with one unlit candle, the request cleared and journal stage 4. Candidate `b75949f` and campaign seed `159674096675032`. Elapsed times include world startup, the checkpoint, and reload (16.838–62.109 seconds). [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L2560) · [Run JSON](../trade-wax-runs.json)

## Tests and results

### Clean · Pending exchange and a saved candle

The pending save has one wax bucket and an active request. The resume save has an unlit candle, a spare wax bucket, and the request cleared. Starting from both saves checks the first exchange and verifies that a restart does not spend the spare. [Candle maker game script](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1-L13) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L613)

**Passed.** One Talk-to and three Continue dispatches swapped wax 1→0 and candle 0→1 at tick 27. Reloaded at `(2800, 3439, 0)` with one unlit black candle and the request cleared. [28.251 s · seed 242409089762272](../trade-wax-runs.json#L2998)

**Passed.** The controller did not walk, talk, or continue dialogue. It left the spare wax count at one and the candle count at one. Reloaded at `(2800, 3439, 0)` with one unlit black candle and the request cleared. [16.838 s · seed 197757151314906](../trade-wax-runs.json#L9459)

### T01 · Candle maker unavailable on the first request

Intercept the first Talk-to to NPC 562 and return `target_not_found` before sending it to the game. Forward the next Talk-to. This tests the SDK failure when a previously selected target cannot be resolved. The controller must select the candle maker again and make one real exchange. [Target interception](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/trade-wax-faults.ts#L76) · [Candle maker spawn](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/maps/m43_53.jm2#L7268)

**Passed.** The first request was withheld at tick 13. The second resolved the same NPC index 4690 at tick 14. One real Talk-to and three Continues produced one candle. Reloaded at `(2799, 3439, 0)` with one unlit black candle and the request cleared. [26.396 s · seed 240595878894034](../trade-wax-runs.json#L4279)

### I01 · The swap at two, one, and zero free slots

Seed the pack with one wax bucket and enough filler to leave two, one or zero free slots. Set both the altar-words mask (1) and the wax-request mask (2) in the component value. The game removes the wax before adding the candle. The exchange should preserve all the other items and clear only the request. [Candle maker game script](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1-L13) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L613) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L2560)

**Passed.** Free slots remained 2→2. Wax changed 1→0, candle 0→1, and the saved component value changed 3→1. Reloaded at `(2799, 3439, 0)` with one unlit black candle and the request cleared. [25.024 s · seed 72765779245146](../trade-wax-runs.json#L6935)

**Passed.** Free slots remained 1→1. Wax changed 1→0, candle 0→1, and the saved component value changed 3→1. Reloaded at `(2800, 3439, 0)` with one unlit black candle and the request cleared. [22.645 s · seed 36756789980176](../trade-wax-runs.json#L8181)

**Passed.** Free slots remained 0→0. Wax changed 1→0, candle 0→1, and the saved component value changed 3→1. Reloaded at `(2799, 3439, 0)` with one unlit black candle and the request cleared. [24.759 s · seed 55591217007501](../trade-wax-runs.json#L5625)

### I02 · Recover a missing wax bucket

Start at the shop with an active request and repellent, with neither an empty bucket nor a wax bucket. The candle maker checks for wax before offering the exchange. The controller should recover a bucket from the map, treat the hive, collect wax, and trade once. [Candle maker game script](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1-L13) · [Previously verified collection](../stage-reports/collect-wax.md) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L613)

**Passed.** Picked up empty bucket 1925 at `(2766, 3441, 0)`, used repellent 28 on hive 68 at `(2759, 3444, 0)`, and used Take-from. At tick 64 the controller had one wax bucket and zero empty buckets. It exchanged that bucket at tick 110, leaving both bucket counts at zero. Reloaded at `(2799, 3439, 0)` with one unlit black candle and the request cleared. [62.109 s · seed 51212852908788](../trade-wax-runs.json#L74)

### D01 · Stale dialogue guard on the player’s answer

When the player says “Yes, I have some now,” replace the outgoing Continue guard’s page ID with an expired ID. This exercises the SDK guard used when a click refers to an obsolete dialogue page. The rejected click must leave the live answer available so the controller can continue it and reach the exchange. [Stale page stimulus](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/trade-wax-faults.ts#L85) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L613)

**Passed.** The guarded click returned `stale_dialog` at tick 21. At tick 22 the controller used the live guard and advanced the answer. It completed one inventory swap. Reloaded at `(2799, 3438, 0)` with one unlit black candle and the request cleared. [27.917 s · seed 171035102647235](../trade-wax-runs.json#L3570)

### A01 · Ineffective Continue attempts on the exchange

Intercept the first two Continues on the exchange page. Return success for the first without forwarding it. Return `client_rejected` for the second. The SDK documents actions that can be accepted without their game trigger running. This fixture checks that a returned success alone cannot finish the checkpoint. [Intercepted Continue](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/trade-wax-faults.ts#L93) · [SDK action dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/AGENTS.md#L493)

**Passed.** At ticks 24 and 33, wax was one and candles were zero. The controller retried twice and forwarded the third final-page attempt once. The actual swap completed at tick 36. Reloaded at `(2800, 3438, 0)` with one unlit black candle and the request cleared. [31.395 s · seed 123206698751110](../trade-wax-runs.json#L954)

### R01 · Trade commits before its result is seen

Forward the real final Continue, wait for the game to subtract one wax and add one candle, then return `timeout` to the controller in place of the success result. This injects a missing action result after a committed exchange. The controller should read the inventory and complete without repeating the irreversible click. [Timeout after the real swap](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/trade-wax-faults.ts#L105) · [Candle maker game script](https://github.com/notdiogenes/rs-sdk/blob/74ff0fccb47a603faed1adc01c27d65e40e8cd75/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2#L1-L13)

**Passed.** The real Continue started at tick 24. At tick 26 wax was zero and the unlit candle count was one. The controller recorded the timeout and stopped at tick 26 with no retry. Reloaded at `(2800, 3438, 0)` with one unlit black candle and the request cleared. [23.635 s · seed 78879053047418](../trade-wax-runs.json#L5010)

### R02 · Delayed state before the reminder and after the swap

Hold the first ready wax-reminder snapshot and the first candle snapshot for 1.4 seconds each. Drop new state frames during each hold. These cuts model a delayed observation at the two points where the controller needs a fresh page or fresh inventory before proceeding. [State hold and release](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/trade-wax-faults.ts#L51) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L613)

**Passed.** The reminder release advanced tick 15→20 and held 4 frames. The candle release advanced tick 28→33 and held 4 frames. The controller continued after the first release and handed off at tick 33 after the second release. Reloaded at `(2800, 3439, 0)` with one unlit black candle and the request cleared. [29.964 s · seed 20367555499494](../trade-wax-runs.json#L2369)

### Q01 · Stop exactly at the saved exchange

Run from the pending wax request and stop at the first verified exchange handoff. The game changes the items and component flag while the journal stays at stage 4. Restart the world from that save to verify the handoff before the candle-lighting checkpoint. [Boundary stop](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/b75949f6088abfd63b96788b73988831d3b2b910/control/bench/projects/merlins-crystal/adapter.py#L2560)

**Passed.** The controller emitted only `trade-wax` at tick 26 and exited with code 75. The reloaded account held candle 38 with the component value 0 and quest points unchanged. Reloaded at `(2799, 3438, 0)` with one unlit black candle and the request cleared. [26.851 s · seed 125622528886973](../trade-wax-runs.json#L1797)

## Earlier runs and verification

| Earlier fixture | Outcome | Observation | Elapsed | Evidence |
| --- | --- | --- | --- | --- |
| `clean` | Failed | The earlier controller left the carried wax untouched and exited at journal stage 4 without a trade handoff. | 14.250 s | [Run record](../trade-wax-runs.json#L9701) |
| `clean` | Replay pass | The diagnostic replay completed the exchange and reloaded with one candle and the request cleared. | 20.545 s | [Run record](../trade-wax-runs.json#L10236) |

The earlier attempts contributed zero fresh gate credit. The 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported 21 existing diagnostics, with no new diagnostics. [Checks and earlier receipts](../trade-wax-runs.json)
