# Merlin’s Crystal · Keep door exit

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#keep-door-exit-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) · [Reports grouped by test](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/test-reports/README.md)

Use the Keep door from the inside and observe the outside landing on plane 0. [Checkpoint contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**11/11 fresh passes, 0 expected blocks, 0 failures.** Candidate [`65016b4`](https://github.com/notdiogenes/rs-sdk/commit/65016b4cbac00d73a0ef707924d15e96b8bdae18), campaign seed `259004868472145`. Each account reloaded with journal stage 4 on its exact outside tile, either `(2763, 3402, 0)` or `(2763, 3401, 0)`. The bench performed a graceful world restart after the handoff to verify the save. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json)

## Tests and results

### Clean controls · Walk out or recognize an exit already completed

Start inside on planes 2, 1, and 0, and in a fourth run start already outside at `(2763, 3402, 0)`. These controls check that the controller uses the saved floor, opens the door once from the inside whenever a crossing is needed, and recognizes the outside tile on resume. [In-game west door behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L94) · [Exact stair and door checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L389)

**Passed (4/4).** The inside accounts used two, one, and zero stair descents respectively, then crossed door 71. The outside restart used zero door and staircase actions. All four reloaded at `(2763, 3402, 0)` with journal stage 4. [Fixture 134987457567684 · 20.853 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L52) · [Fixture 131607079776935 · 30.299 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L405) · [Fixture 234365079463632 · 23.633 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L826) · [Fixture 278061753712531 · 18.215 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L913)

### N01 · The first inside Open is rejected

Start at `(2765, 3401, 0)` on the ground floor. The first Open on door 71 at `(2763, 3402, 0)` receives `client_rejected` without dispatch. A reach rejection can leave the player inside, so the test requires the controller to approach the other door leaf and prove the crossing from that side. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [First Open rejection](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L81) · [In-game west door behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L94)

**Passed.** The controller next sent Open at door 72 from `(2764, 3401, 0)`. It landed at `(2763, 3401, 0)` at the recorded handoff tick 23 and reloaded there. [Fixture 277725109657629 · 22.888 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L971)

### N02 · Open says it was sent and the player remains inside

To reproduce an interaction that returns success without a game effect, the fixture returns success for the first Open on door 71 without dispatching it. Success requires a verified outside tile, so the controller should retry through a reachable leaf. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Open without crossing](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L85) · [Verified crossing assertion](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L389)

**Passed.** The controller used door 72 from inside and observed `(2763, 3401, 0)` at tick 51. The save reloaded on that tile with journal stage 4. [Fixture 237280383734176 · 34.695 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L271)

### T01 · The preferred door leaf is missing from the scan

Filter door 71 out of the first matching scan. The game has two leaves that can be used from the inside. This case checks what the controller does when its first object query is incomplete and a valid alternate object is available. [In-game west door behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L94) · [Hidden door 71](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L11) · [Verify an alternate crossing](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L359)

**Passed.** The controller dispatched one Open, on door 72. The observed landing at tick 40 and the reloaded tile were both `(2763, 3401, 0)`. [Fixture 245982190281871 · 29.907 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L1072)

### A01 · One door leaf does nothing and the other returns a rejection

The fixture intercepts successive Open attempts. It returns success without dispatch at door 71, then `client_rejected` without dispatch at door 72. The controller should stay inside until it can verify the effect of a real Open action. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Both Open responses](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L81) · [In-game west door behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L94)

**Passed.** The next real Open crossed door 71. One actual door action was recorded and the player reloaded at `(2763, 3402, 0)` with journal stage 4. [Fixture 110670836874114 · 34.485 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L663)

### R01 · The door crossing happened before a timeout returned

An action result can time out even after the game has moved the player. The fixture sends Open on door 71 from `(2764, 3402, 0)`, waits until live state shows `(2763, 3402, 0)`, then returns `success: false` and `reason: timeout`. The controller should recognize the outside position and finish the handoff without opening again. [SDK action timeout](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/sdk/index.ts#L1118) · [R01 door fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L89) · [Check the landing after an action failure](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L359)

**Passed.** Open was sent at tick 34 and took effect by tick 36. The controller recorded its handoff at tick 37 with one door dispatch and reloaded at `(2763, 3402, 0)` with journal stage 4. This covers recovery from the lost result when the outside tile is observable. [Fixture 215596478914177 · 30.31 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L122)

### R02 · State pauses on both sides of the west door

The fixture drops world-state updates for 1.4 seconds while the player is at the inside approach and again when the Open action is dispatched. A movement or location interaction during either hold fails the case. The test checks that fresh state governs the crossing and its confirmation. [State and restart cases](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/quest-development.md#L39) · [Door state holds and dispatch guard](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/exit-faults.ts#L35)

**Passed.** The inside feed advanced from tick 31 to 35. The next feed advanced from tick 35 to 39 and showed the outside tile. One Open was dispatched, and the same outside position reloaded. [Fixture 132051126603350 · 31.762 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L508)

### Q01 · Stop at the first observed outside tile

The harness ends the controller with exit code 75 at the first verified crossing. The player’s exact outside tile and journal should survive the save and world restart that follow the stop. [Handoff stop fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/boundary.ts#L6) · [Reload mode for this stage](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L535) · [Engine restart save check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/script-project/local_game.py#L185)

**Passed.** The process stopped at the tick 34 handoff. The account reloaded outside at `(2763, 3402, 0)` with journal stage 4. [Fixture 271497166036779 · 28.053 s](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json#L1203)

## Earlier failures and retests

- The original walker opened the door during approach and reached the outside tile before the controller’s explicit Open. Its clean run recorded 15 door dispatches, including attempts from `(2763, 3402, 0)` and `(2763, 3401, 0)` outside. Nine cases failed the dispatch assertion. The controller switched to a direct walk to the inside approach and checks the outside position before any retry. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#keep-door-exit-evidence)
- The clean replay on `d1bb628` reached a live journal 4 handoff with one door dispatch, then failed at the save wait. On `d9e5e40`, five cases reported that the expected save state was never observed, and `N01` timed out waiting 30 seconds for Lite. Combat at the landing could hold ordinary logout. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#keep-door-exit-evidence)
- The final campaign used the engine’s graceful shutdown save once each handoff had been verified. All eleven cases reloaded on their exact outside tile. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#keep-door-exit-evidence)

| Earlier candidate | Campaign seed | Passes | Expected blocks | Failures | Fresh passes | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `d9deca2` | `99645750365162` | 2 | 0 | 9 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) |
| `d1bb628` | `99645750365162` | 0 | 0 | 1 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) |
| `d9e5e40` | `419792212234` | 5 | 0 | 6 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/980a8711ef66eb91ce7bc59408c76fa5e5502845/control/bench/projects/merlins-crystal/leave-keep-door-runs.json) |
