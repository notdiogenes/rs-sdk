# Merlin’s Crystal · Reaching Sir Mordred

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json) · [Reports grouped by test](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/test-reports/README.md)

Reach Sir Mordred's room on plane 2 through the Keep stairs. [Checkpoint contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**12/12 fresh passes, 0 expected blocks, 0 failures.** Candidate [`a4ffe98`](https://github.com/notdiogenes/rs-sdk/commit/a4ffe985f476140efe3a89ee5bee56ad6d88deae), campaign seed `259331122195087`. All twelve fixtures reloaded in Sir Mordred’s room at `(2769, 3403, 2)` with journal stage 3. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json)

## Tests and results

### R01 · The climb succeeds before the controller gets its result

The gateway documents a case where a chat message was delivered but its caller reported a timeout because concurrent sends overwrote the ID used to return results. To test what the controller does when the same order of events occurs at a staircase, the fixture forwards Climb-up from `(2769, 3403, 0)` to staircase 1722 at `(2769, 3404, 0)`. It waits until live state puts the player at `(2769, 3407, 1)`, then returns `success: false` with `reason: timeout` in place of the successful result. The controller should read the new floor, recognize the first climb, and use the second staircase once. [Documented false timeout after delivery](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/gateway/gateway.ts#L797) · [SDK action timeout](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/sdk/index.ts#L1118) · [R01 fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L92) · [Fresh floor check on retry](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L222)

**Passed.** The first click was sent from plane 0 at tick 22, and the player was observed on plane 1 at tick 23. The record shows one Climb-up for each staircase. The second climb landed at `(2769, 3401, 2)`, and the room handoff at tick 37 reloaded at `(2769, 3403, 2)` with journal stage 3. This shows recovery from a timed-out result when fresh position data confirms the climb. [Fixture 197197930995764](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L200)

### Clean controls · Only climb the stairs still needed

Start from the Keep landing, the middle floor, the upper stair landing, and the room itself. These controls check that the route uses the saved floor on resume and dispatches only remaining climbs. [Route fixtures](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2485) · [Exact staircase checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L250)

**Passed (4/4).** The ground-floor route climbed twice, the middle-floor route climbed once, and the two upper-floor starts reached or confirmed the room without a climb. All four reloaded in the room with journal stage 3. [Fixture 55873310304733](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L622) · [Fixture 22171179721661](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1054) · [Fixture 82609980645544](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1107) · [Fixture 48221540981745](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1263)

### N01 · Retry the middle-floor climb from the other approach tile

A blocked path can cause the client to reject an interaction before it reaches the game. This starts on the middle floor at `(2767, 3404, 1)` and returns `client_rejected` for the first Climb-up from `(2769, 3397, 1)`. The controller should retry the same staircase from `(2770, 3397, 1)` while it is still on plane 1. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Injected rejection](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L83) · [Alternate approach check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L284)

**Passed.** The second approach dispatched Climb-up to `(2769, 3398, 1)` once. The player reached the room at tick 24 and reloaded on plane 2. [Fixture 174621281867535](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L941)

### N02 · A successful action response leaves the player on the ground floor

The SDK can report that an interaction was sent while the game applies no change. The fixture returns success for the first Climb-up without dispatching it. The player should remain on the ground floor until a real climb produces the expected landing. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Withheld stair action](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L87) · [Verify a floor change](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L222)

**Passed.** The controller retried and verified both staircase landings. Its two real Climb-up dispatches led to the room handoff at tick 50. [Fixture 225188249477492](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L683)

### T01 · The ground-floor staircase is missing from one observation

A target can be absent or out of view when queried. The first matching scan hides staircase 1722 at `(2769, 3404, 0)`. The test requires the controller to find the exact staircase on fresh observation and climb it. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Hidden staircase](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L12) · [Identify the stairs](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L234)

**Passed.** The staircase reappeared on a later lookup. The controller sent one Climb-up per staircase and entered the room at tick 42. [Fixture 241560290469791](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L813)

### A01 · A climb has no effect and the next attempt is rejected

The fixture exercises two documented interaction failure shapes in one approach. It suppresses the first ground-floor Climb-up with a successful return, suppresses the next with `client_rejected`, then lets the controller use normal actions. It should wait for a real floor change before proceeding to the upper stair. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Both injected results](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L83) · [Landing checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L250)

**Passed.** The third attempt reached the first landing. One real dispatch per staircase reached the room at tick 56. [Fixture 165566227044523](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L462)

### R02 · State pauses before approaching and just after the second climb

The fixture drops world-state updates for 1.4 seconds at the Keep landing before the walk and again after dispatching the second climb. It rejects a run that sends movement or a location click while state is held. The controller should act on the next advancing position and floor. [State and restart cases](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/quest-development.md#L39) · [Two state holds and dispatch guard](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/mordred-faults.ts#L38)

**Passed.** State advanced from tick 12 to 16 at the Keep landing and from tick 36 to 40 on the upper floor. No movement dispatched during either hold. The player reached the room at tick 42 and the save matched it. [Fixture 216135899552044](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L48)

### C01 · Heal before taking the stairs at low Hitpoints

Load the account at the Keep landing with 12 of 45 Hitpoints and food. The controller checks health before walking through the Keep. The fixture requires a confirmed heal before the first climb, then verifies the room handoff. [Heal before movement](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L206) · [Healing assertion](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L274)

**Passed.** One lobster, item 379, raised Hitpoints from 12 to 24. Both climbs followed the heal, and the player reached the room at tick 38. [Fixture 7710072518752](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L345)

### Q01 · Stop at the first observed room handoff

The fixture ends the controller at its first room handoff to check that an immediate stop leaves a usable saved checkpoint. It verifies the exact room tile and journal after reload. [Bench test contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/fleet-desk-bench-suite.md#L28) · [Handoff stop fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/boundary.ts#L6) · [Room handoff checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L240)

**Passed.** The controller stopped at tick 36. The account reloaded at `(2769, 3403, 2)` with journal stage 3. [Fixture 173434607319778](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json#L1160)

## Earlier failures and retests

- Both earlier route probes reached the room. Their first logout dispatch did not disconnect Lite within 30 seconds, so they failed the save check. The issue records the combat logout lock. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence)
- The final campaign waited for the lock before checking persistence. All twelve saves reloaded in the room. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/31b2d432c98b7e3bad14af256bc0ded31592ca19/control/bench/projects/merlins-crystal/reach-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#reaching-sir-mordred-evidence)
