# Merlin’s Crystal · Preparation through King Arthur’s acceptance

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#preparation-and-acceptance-pair-evidence) · [Fixtures](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702) · [Run JSON](../prepare--start-runs.json) · [Standalone qualifications](prepare--start-qualification.md) · [Reports by test](../test-reports/README.md)

## Gate result

**16/16 fresh passes, 0 failures.** Campaign seed `128262981819340`. Each trial started in Catherby at journal 0 and ran both stages in one normal controller invocation. The preparation snapshot and acceptance handoff had the same pack and gear, with unchanged quest points and Holy Grail status. Each world restarted and reloaded at journal 1. [Candidate](https://github.com/notdiogenes/rs-sdk/commit/b29b101c3b78b7efa8140b12e0612ad972de1f2f) · [Run JSON](../prepare--start-runs.json)

Elapsed time covers world startup, both stages, and the saved reload.

## Tests and results

### Clean · Stocked-bank control

Start the untouched quest in Catherby with a stocked bank and an empty backpack. This establishes the normal route and loadout that the fault cases should carry to Camelot. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

**Passed.** Banked kit supplied all four items and three lobsters. Adamant mace 1430 was worn at (2807, 3441, 0). Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 51 and the accepted journal 1 on tick 144. Reloaded at `(2764, 3515, 0)` with journal 1 and the same prepared inventory and equipment. [68.109 s · seed 77800961362875](../prepare--start-runs.json#L21024)

### H01 · An inherited fletching menu

Open the arrow-shaft menu by using a knife on logs with a full backpack. Hold the production result and cancel the previous task. This represents a task switch on a client with an open recipe menu. Preparation must clear the menu and preserve the log and Fletching experience. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-prior-task.ts)

**Passed.** The controller closed the inherited menu at tick 14 with no recipe, log consumption, or Fletching gain. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 41 and the accepted journal 1 on tick 134. Reloaded at `(2762, 3513, 0)` with journal 1 and the same prepared inventory and equipment. [64.213 s · seed 185631582717419](../prepare--start-runs.json#L24445)

### H02 · A late result from the cancelled task

Hold the real knife-on-logs result, cancel its execution scope, and release the result once the quest opens the bank. This exercises dispatch ownership when an earlier operation settles after the switch. The old task must dispatch no recipe and the quest must finish preparation. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-prior-task.ts)

**Passed.** The controller closed the inherited menu at tick 14 with no recipe, log consumption, or Fletching gain. The old task had disconnected when its held result arrived at tick 26. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 41 and the accepted journal 1 on tick 135. Reloaded at `(2766, 3512, 0)` with journal 1 and the same prepared inventory and equipment. [64.594 s · seed 35961245865825](../prepare--start-runs.json#L18307)

### N01 · The first walk toward Camelot is rejected

Return `client_rejected` for the first `walkTo` dispatch during the court trip. The recovery must reach a verified Arthur approach before opening dialogue. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/start-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The fixture intercepted the walk from (2807, 3441, 0) toward (2807, 3440) at tick 51. The controller recovered from walk-rejected and talked to Arthur once from (2764, 3515, 0). Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 50 and the accepted journal 1 on tick 155. Reloaded at `(2764, 3513, 0)` with journal 1 and the same prepared inventory and equipment. [72.043 s · seed 118905235399542](../prepare--start-runs.json#L8088)

### N02 · The first walk reports success without movement

Return success without forwarding the first `walkTo` dispatch during the court trip. The reported dispatch can precede or lack displacement. The controller must observe court arrival before talking to Arthur. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/start-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The fixture intercepted the walk from (2807, 3441, 0) toward (2807, 3440) at tick 52. The controller recovered from walk-acknowledged-without-effect and talked to Arthur once from (2764, 3515, 0). Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 51 and the accepted journal 1 on tick 146. Reloaded at `(2762, 3515, 0)` with journal 1 and the same prepared inventory and equipment. [71.725 s · seed 64729688858009](../prepare--start-runs.json#L93)

### T01 · The bank booth is missing on the first request

Return `target_not_found` for the first Use-quickly on Catherby booth 2213. The controller must look up the booth again and verify that the bank opens. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-bank-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The booth request at tick 15 reported no target. The next request on the same booth at tick 42 opened the bank after one retry. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 78 and the accepted journal 1 on tick 171. Reloaded at `(2764, 3513, 0)` with journal 1 and the same prepared inventory and equipment. [81.774 s · seed 21635235651259](../prepare--start-runs.json#L6353)

### I01 · Two, one, and zero free backpack slots

Seed bread, tinderbox, an iron mace, a lobster, and a seeded mix of grain and cabbage. Vary free slots across 2, 1, and 0. The controller must bank clutter to bring the remaining supplies and three meals while preserving the quest items and using the carried mace. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

**Passed.** The run began with 0 free slots and banked 4 × item 1947. It finished preparation with 1 free slots, three lobsters, and iron mace 1420 worn. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 36 and the accepted journal 1 on tick 129. Reloaded at `(2764, 3515, 0)` with journal 1 and the same prepared inventory and equipment. [62.086 s · seed 35658727371537](../prepare--start-runs.json#L13157)

**Passed.** The run began with 2 free slots and banked 2 × item 1965. It finished preparation with 1 free slots, three lobsters, and iron mace 1420 worn. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 32 and the accepted journal 1 on tick 125. Reloaded at `(2763, 3516, 0)` with journal 1 and the same prepared inventory and equipment. [61.756 s · seed 128528403170983](../prepare--start-runs.json#L15746)

**Passed.** The run began with 1 free slots and banked 3 × item 1965. It finished preparation with 1 free slots, three lobsters, and iron mace 1420 worn. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 35 and the accepted journal 1 on tick 129. Reloaded at `(2766, 3512, 0)` with journal 1 and the same prepared inventory and equipment. [63.448 s · seed 4619738317242](../prepare--start-runs.json#L27174)

### I02 · An empty bank and zero coins

Seed no bank items, backpack items, gear, or coins. This exercises preparation when there is no stocked supply source. The controller must earn coins in game, pick up the bucket and repellent, and prove vendor stock and purchases for the mace, bread, meals, and tinderbox. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

**Passed.** The controller earned 249 coins, picked up the bucket at (2766, 3441) and repellent at (2807, 3450). It spent 229 coins on Flynn’s iron mace, Arhein’s tinderbox, and the baker’s bread and three cakes. The iron mace was worn at the first handoff. Observed the prepared journal 0 at `(2654, 3308, 0)` on tick 1624 and the accepted journal 1 on tick 1799. Reloaded at `(2764, 3515, 0)` with journal 1 and the same prepared inventory and equipment. [735.281 s · seed 168070136140385](../prepare--start-runs.json#L3111)

### D01 · Arthur’s offer changes before the first selection

Hold the offer state for 1.4 seconds and submit the first guarded selection with an expired page ID. A stale dialogue observation must trigger a fresh read and one valid acceptance. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/start-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The hold released after 4 frames at tick 126. The expired selection returned `stale_dialog` and the controller made one valid selection of Arthur’s offer. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 50 and the accepted journal 1 on tick 150. Reloaded at `(2765, 3512, 0)` with journal 1 and the same prepared inventory and equipment. [70.837 s · seed 65319053006404](../prepare--start-runs.json#L22667)

### A01 · An acknowledged withdrawal has no effect

Report success for the first bucket withdrawal without forwarding it, then reject the second. The missing item must keep the controller in preparation until a genuine withdrawal puts the bucket in the backpack. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-bank-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The first two actions left zero buckets carried. Attempt 3 reached the game at tick 56 after 2 retries and supplied one bucket. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 87 and the accepted journal 1 on tick 181. Reloaded at `(2761, 3513, 0)` with journal 1 and the same prepared inventory and equipment. [86.219 s · seed 212827999991617](../prepare--start-runs.json#L4621)

### R01 · The bucket arrives before the withdrawal times out

Start with two buckets in the bank. Forward one withdrawal, wait for the bucket in the backpack, then return a timeout. This models a committed effect with a delayed receipt. The controller must carry one bucket and leave the other banked. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-bank-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The bucket was visible at tick 21 before the timeout. The controller carried one, left one banked, and recorded 0 bank retries. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 50 and the accepted journal 1 on tick 143. Reloaded at `(2765, 3513, 0)` with journal 1 and the same prepared inventory and equipment. [68.688 s · seed 177374416329500](../prepare--start-runs.json#L11445)

### R02 · The world state pauses around a bank transfer

Hold delivery before the bank opens and again after the real bucket transfer. Delayed state leaves the controller with an outdated inventory. It must wait through each hold and verify the single transfer before leaving. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/prepare-bank-faults.ts) · [SDK action semantics](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/AGENTS.md#sdk-api-reference)

**Passed.** The pre-bank hold released 3 frames at tick 12 with zero buckets. The post-transfer hold released 4 frames at tick 29 with one bucket. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 58 and the accepted journal 1 on tick 152. Reloaded at `(2762, 3516, 0)` with journal 1 and the same prepared inventory and equipment. [71.956 s · seed 138532650005199](../prepare--start-runs.json#L33037)

### C01 · The food reserve starts at one lobster

Carry one lobster and the quest bread with more lobsters in the bank. A partially depleted reserve must be restored to three meals before the character leaves for Camelot. The bread must survive both handoffs. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

**Passed.** The bank supplied exactly two lobsters. All three lobsters and the original bread carried through acceptance. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 48 and the accepted journal 1 on tick 142. Reloaded at `(2761, 3515, 0)` with journal 1 and the same prepared inventory and equipment. [69.378 s · seed 59721877825086](../prepare--start-runs.json#L29748)

### Q01 · Journal boundaries and saved quest ownership

Start with Merlin’s Crystal and Holy Grail untouched. Observe journal 0 with the prepared pack, then journal 1 after Arthur’s dialogue. The save must retain the prepared pack and gear, with no reward or Holy Grail progress. [Test setup](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

**Passed.** The controller stopped after the accepted journal with exit 75. The saved profile held component bits 0, 0 quest points, and Holy Grail stage 0. Observed the prepared journal 0 at `(2807, 3441, 0)` on tick 50 and the accepted journal 1 on tick 143. Reloaded at `(2763, 3516, 0)` with journal 1 and the same prepared inventory and equipment. [70.129 s · seed 157711377639070](../prepare--start-runs.json#L31394)

## Coverage and verification

S01 is inapplicable because this quest kickoff has no repeated skill cycle, configurable target, or bank finish mode. V01 is inapplicable because the kickoff uses the standard packed game without a quest-specific worker asset. [Applicability decisions](https://github.com/notdiogenes/rs-sdk/blob/b29b101c3b78b7efa8140b12e0612ad972de1f2f/control/bench/projects/merlins-crystal/suite.json#L3702)

Quest unit tests passed 168/168. Python bench tests passed 7 with 2 skips. Repository-wide `bun run check` stopped at the same 21 baseline TypeScript diagnostics. [Verification record](../prepare--start-runs.json)

## Earlier pair attempts

The earlier campaign completed 15 case receipts. The workspace session changed during the empty-bank case, and the local world refused a connection. The interrupted campaign carries zero fresh credit. [Earlier campaign evidence](../prepare--start-interrupted-runs.json)

| Case | Result | Observation | Receipt |
| --- | --- | --- | --- |
| `i02-prepare` | Interrupted · zero fresh credit | Workspace session ended before the case produced a receipt. The local world refused a connection after the session changed. The last inventory snapshot held 180 coins at tick 916. | [Run record](../prepare--start-interrupted-runs.json#L33219) |
