# Merlin’s Crystal · Collecting beehive wax

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#wax-collection-evidence) · [Run JSON](../collect-wax-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 4 with the candle maker’s wax request active. Apply repellent 28 to the mapped beehive, then use Take-from and Continue on the gathering page. Verify empty bucket 1925 decreases by one and bucket of wax 30 increases by one. The checkpoint is the first observed swap. [Beehive 68 at (2759, 3444, 0)](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/maps/m43_53.jm2#L4967) · [Repelled bees and repeat application](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L16) · [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Wax collection controller](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/tasks/quests/merlins-crystal-supplies.ts#L268) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

## Gate result

**17/17 fresh passes, 0 failures, 0 expected blocks.** Every independently seeded account reloaded with one wax bucket, journal stage 4, and the active wax request. The hive flag was clear and quest points were unchanged. Candidate `1fa2055` and campaign seed `30437251485676`. [Run JSON](../collect-wax-runs.json)

Elapsed time includes world startup, collection, and saved checkpoint reload. [Run JSON](../collect-wax-runs.json)

## Tests and results

### Clean controls · Untreated, already repelled, and wax already carried

Seed three legal starts. The untreated hive checks the normal repellent and collection flow. The saved repelled flag checks recovery after applying repellent. A carried wax bucket checks the resume path after the swap has already happened. [Beehive 68 at (2759, 3444, 0)](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/maps/m43_53.jm2#L4967) · [Repelled bees and repeat application](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L16) · [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** Applied repellent once and used Take-from once. The gathering Continue led to the bucket swap by tick 26. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [23.221 s · seed 280452110660900](../collect-wax-runs.json#L5981)

**Passed.** The game confirmed the bees had already left at tick 19. One Take-from and one gathering Continue added the wax. The saved hive flag cleared. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [23.953 s · seed 164272849803861](../collect-wax-runs.json#L3718)

**Passed.** The controller found the existing wax bucket and stopped on the starting tile. Reloaded at `(2757, 3444, 0)` holding one wax bucket and the active request. [18.786 s · seed 64390313829844](../collect-wax-runs.json#L3040)

### N01 · The direct walk to the hive is rejected

Start at `(2757, 3446, 0)` and request `(2757, 3444, 0)`. Return `client_rejected` before forwarding the direct movement. This exercises a route failure before any hive interaction. [Intercepted first walk](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L97) · [SDK dispatch results](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/AGENTS.md#L489) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The first request left the player at `(2757, 3446, 0)`. The controller verified `(2757, 3445, 0)` at tick 17 before using repellent on the same mapped hive. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [28.032 s · seed 238050783555479](../collect-wax-runs.json#L791)

### N02 · The walk is accepted without reaching the hive approach

Start at `(2757, 3446, 0)` and request `(2757, 3444, 0)`. Return success without forwarding the movement. This exercises a dispatch receipt that does not establish arrival. [Intercepted first walk](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L97) · [SDK dispatch results](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/AGENTS.md#L489) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The first request left the player at `(2757, 3446, 0)`. The controller verified `(2757, 3445, 0)` at tick 25 before using repellent on the same mapped hive. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [29.833 s · seed 117708882468401](../collect-wax-runs.json#L4182)

### T01 · The exact beehive is missing from the first scan

Omit beehive 68 at `(2759, 3444, 0)` from the first scan that contains it and restore it on the next scan. An absent location observation should cause the controller to refresh the mapped target before spending an action. [Hive scan filter and release](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L38) · [Beehive 68 at (2759, 3444, 0)](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/maps/m43_53.jm2#L4967) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The first scan omitted the hive at tick 13. The next scan returned it at tick 14. One real repellent application and one Take-from used that hive. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [24.898 s · seed 90002128427783](../collect-wax-runs.json#L2497)

### I01 · Swap buckets with two, one, and zero free slots

Vary the number of free backpack slots while preserving the empty bucket, repellent, and quest kit. The game removes the empty bucket before adding the wax bucket, so the exchange fits even with 28 occupied slots. [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** Started with 2 free slots and kept 2 after the one-for-one exchange. The inventory proof preserved all other supplies and recorded zero bank transactions. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [27.371 s · seed 208557042037716](../collect-wax-runs.json#L75)

**Passed.** Started with 1 free slots and kept 1 after the one-for-one exchange. The inventory proof preserved all other supplies and recorded zero bank transactions. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [22.286 s · seed 214992086989610](../collect-wax-runs.json#L6911)

**Passed.** Started with 0 free slots and kept 0 after the one-for-one exchange. The inventory proof preserved all other supplies and recorded zero bank transactions. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [22.333 s · seed 270896498176172](../collect-wax-runs.json#L8685)

### I02 · Recover missing repellent or an empty bucket

Remove one required tool at a time. The controller must acquire the missing item from its game spawn before using the hive, then verify the normal bucket exchange. [Wax collection controller](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/tasks/quests/merlins-crystal-supplies.ts#L268) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** Picked up insect repellent 28 at `(2807, 3450, 0)`. The recovery route opened gate 1553, door 1533 before the hive interaction. The controller completed one verified wax swap with the recovered tool. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [60.620 s · seed 169416311839785](../collect-wax-runs.json#L1882)

**Passed.** Picked up empty bucket 1925 at `(2766, 3441, 0)`. The controller completed one verified wax swap with the recovered tool. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [30.314 s · seed 156483074641831](../collect-wax-runs.json#L7641)

### D01 · An expired guard rejects the gathering Continue

Replace the page ID on the first gathering Continue with an expired value and send it through the normal guard. The guard must reject a selection tied to an older page before the empty bucket is consumed. [Expired gathering page ID](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L129) · [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The expired request at tick 24 returned `stale_dialog`. The next guarded Continue at tick 25 committed the one-for-one swap. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [23.383 s · seed 203472085322307](../collect-wax-runs.json#L8151)

### A01 · Take-from is acknowledged without effect and then rejected

Intercept the first Take-from on the repelled hive and report success without forwarding it. Reject the second before dispatch. The controller must use dialogue and inventory evidence before treating a dispatch receipt as collection. [Intercepted Take-from requests](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L119) · [SDK dispatch results](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/AGENTS.md#L489) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The two ineffective requests at ticks 21 and 30 left one empty bucket and zero wax. The only real Take-from dispatched at tick 31 after the existing repellent application. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [26.038 s · seed 265308785515341](../collect-wax-runs.json#L5362)

### R01 · The bucket swap commits before Continue reports a timeout

Forward Continue on the gathering page. Wait for bucket 1925 to leave the backpack and bucket 30 to enter it, then return a synthetic timeout. The updated inventory is sufficient evidence to stop at the checkpoint without another Take-from or Continue. [Committed wax before timeout](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L141) · [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The Continue dispatched at tick 23. The observed swap at tick 25 left zero empty buckets and one wax bucket. The controller stopped with one completed exchange. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [23.109 s · seed 161655488937554](../collect-wax-runs.json#L3211)

### R02 · State pauses before repellent and after the swap

Hold advancing SDK frames for 1.4 seconds before repellent and again when the wax bucket first appears. Check that the controller waits for a refreshed view before committing an action or recording the exchange. [World-state holds](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L90) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The two holds withheld 3 and 4 frames. Releases at ticks 17 and 35 were followed by repellent and the verified handoff respectively. No stage mutation dispatched during either hold. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [30.997 s · seed 134552878353166](../collect-wax-runs.json#L1361)

### C01 · The untreated hive stings before collection

Replace the first repellent request with a real Take-from on the untreated hive while the player is healthy. The RuneScript inflicts a two-point sting without exchanging the bucket. [Beehive dialogue and inventory exchange](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/server/content/scripts/areas/area_seers/scripts/bees.rs2#L24) · [Real untreated hive sting](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/wax-faults.ts#L112) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The game lowered Hitpoints from 45 to 43 while leaving the empty bucket intact. The controller then applied repellent and gathered one wax bucket. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [25.296 s · seed 168137480350810](../collect-wax-runs.json#L4752)

### Q01 · Stop at the first verified wax inventory change

Run the normal quest entry point with the collection boundary. Save the first confirmed bucket swap and reload it with journal stage 4 and the wax request still active. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Wax checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/1fa205567d08d29240cc8d65f2bf4dcb87182395/control/bench/projects/merlins-crystal/adapter.py#L483)

**Passed.** The controller stopped with exit 75 at tick 26. The reloaded character held the wax and the saved repelled-hive flag was zero. Reloaded at `(2758, 3444, 0)` holding one wax bucket and the active request. [22.954 s · seed 32176870968367](../collect-wax-runs.json#L6445)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean` | Failed. The earlier controller exited at journal stage 4 without a wax handoff. | [Fixture receipt](../collect-wax-runs.json#L9484) |
| `clean` | Replay pass | [Fixture receipt](../collect-wax-runs.json#L9613) |
| `c01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L9824) |
| `d01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L10433) |
| `a01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L10964) |
| `clean-uncleared` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L11582) |
| `n02-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L12045) |
| `n01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L12614) |
| `r01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L13183) |
| `clean-repelled` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L13689) |
| `i02-collect-wax-repellent` | Failed. The replacement repellent and wax swap succeeded. The earlier assertion included a gate and a door opened during travel in its hive action count. The corrected assertion checks location 68 and verifies the recovery route separately. | [Fixture receipt](../collect-wax-runs.json#L14154) |
| `clean-wax-carried` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L16522) |
| `r02-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L16692) |
| `i01-collect-wax-full` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L17212) |
| `t01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L17951) |
| `i01-collect-wax-two-free` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L18493) |
| `i02-collect-wax-bucket` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L19210) |
| `i01-collect-wax-one-free` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L19721) |
| `q01-collect-wax` | Pass in failed campaign | [Fixture receipt](../collect-wax-runs.json#L20448) |

Earlier replays and failed campaigns contributed zero fresh gate credit. [Run JSON](../collect-wax-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the baseline. [Check results](../collect-wax-runs.json)
