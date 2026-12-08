# Merlin’s Crystal · Collecting bat bones

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#bat-bones-collection-evidence) · [Run JSON](../collect-bat-bones-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 4 near the Keep. Check the backpack and reachable drops. When neither contains bat bones, fight Giant bat 78 and verify its drop, item 530, in the backpack. The bench verifies the start at `(2752, 3424, 0)` before walking to the bat area and stops at the collection handoff. [Giant bat and its drop](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/server/content/scripts/_unpack/225/all.npc#L1934) · [Mapped Giant bat spawns](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/server/content/maps/m43_53.jm2#L7262-L7264) · [Collection controller](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal-supplies.ts#L253) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

## Gate result

**14/14 fresh passes, 0 failures, 0 expected blocks.** Every independently seeded account reloaded at journal stage 4 holding one set of bat bones. Quest points and component flags were preserved. Candidate `0e1a692` and campaign seed `224688370617274`. [Run JSON](../collect-bat-bones-runs.json)

Elapsed time includes world startup, collection, and saved checkpoint reload. [Run JSON](../collect-bat-bones-runs.json)

## Tests and results

### Clean controls · Hunt once or resume with bones

Use the mapped checkpoint with and without item 530 in the backpack. The first start checks the normal hunt and pickup. The second start verifies that an account which already collected the item can resume without movement, combat, or another pickup. [Mapped Giant bat spawns](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/server/content/maps/m43_53.jm2#L7262-L7264) · [Collection controller](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal-supplies.ts#L253) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The controller defeated Giant bat 78 at NPC index 4684 and picked up its bones at `(2750, 3409, 0)`. Reloaded at `(2750, 3409, 0)` with journal stage 4. [49.798 s · seed 32366537800744](../collect-bat-bones-runs.json#L1448)

**Passed.** The controller found item 530 already carried and stopped on the starting tile. Reloaded at `(2752, 3424, 0)` with journal stage 4. [17.232 s · seed 279079864438643](../collect-bat-bones-runs.json#L3451)

### N01 · The direct walk is rejected

From `(2752, 3424, 0)` request the direct approach at `(2752, 3410, 0)`. Return `client_rejected` before forwarding the first walk. A direct approach can become unusable, so the alternate route must prove its landing before the controller attacks. [Intercepted walk](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L105) · [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/AGENTS.md#L489) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The first response left the player at `(2752, 3424, 0)`. The controller verified the alternate landing at `(2753, 3411, 0)` at tick 23 before the first real attack. Reloaded at `(2752, 3409, 0)` with journal stage 4. [52.513 s · seed 234903884961905](../collect-bat-bones-runs.json#L2703)

### N02 · Walk reports success without moving the character

From `(2752, 3424, 0)` request the direct approach at `(2752, 3410, 0)`. Acknowledge the first walk but withhold it from the client. The controller must detect the unchanged tile and choose the other approach before engaging. [Intercepted walk](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L105) · [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/AGENTS.md#L489) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The first response left the player at `(2752, 3424, 0)`. The controller verified the alternate landing at `(2753, 3411, 0)` at tick 32 before the first real attack. Reloaded at `(2753, 3408, 0)` with journal stage 4. [43.348 s · seed 136400445570357](../collect-bat-bones-runs.json#L6210)

### T01 · Giant bats are absent from the current roster

Filter Giant bat 78 out of newer SDK state frames, then restore the live roster. This exercises a missing target observation while the world is still advancing. [Roster filtering and release](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L64) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The roster omitted the bats starting at tick 23 and restored them at tick 31. The controller waited, then selected NPC index 4684 from the restored view. Reloaded at `(2752, 3411, 0)` with journal stage 4. [40.361 s · seed 39569151300101](../collect-bat-bones-runs.json#L6852)

### I01 · Collect with two, one, and zero free slots

Vary backpack space while keeping the quest supplies and food. One set of bones needs one slot. The controller must use an open slot when available and bank one unprotected filler when all 28 slots are occupied. [Collection controller](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal-supplies.ts#L253) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** Started with 2 free slots. Used the available backpack space. Finished with 1 free slots and the required prep supplies. Reloaded at `(2749, 3403, 0)` with journal stage 4. [45.052 s · seed 93559685889068](../collect-bat-bones-runs.json#L7482)

**Passed.** Started with 1 free slots. Used the available backpack space. Finished with 0 free slots and the required prep supplies. Reloaded at `(2752, 3411, 0)` with journal stage 4. [51.333 s · seed 80810207231481](../collect-bat-bones-runs.json#L5451)

**Passed.** Started with 0 free slots. Banked one cabbage (1965). Finished with 0 free slots and the required prep supplies. Reloaded at `(2755, 3405, 0)` with journal stage 4. [80.624 s · seed 280752899066688](../collect-bat-bones-runs.json#L670)

### I02 · The worn mace is missing and a backup is carried

Remove the worn adamant mace and place steel mace 1424 in the backpack. A character may have a usable weapon carried when the checkpoint starts. Verify the backup is equipped before any attack. [Collection controller](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal-supplies.ts#L253) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The controller equipped steel mace 1424 at tick 26 before the first attack at tick 26. The save retained the worn mace. Reloaded at `(2752, 3411, 0)` with journal stage 4. [50.991 s · seed 123885960165578](../collect-bat-bones-runs.json#L72)

### A01 · The pickup is acknowledged without effect and then rejected

At the Giant bat drop at `(2756, 3401, 0)`, intercept the first pickup and return success without sending it. Return `client_rejected` on the second. Both responses leave the bones on the ground, so the controller must verify inventory and use the same surviving drop. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/AGENTS.md#L489) · [Intercepted pickups](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L116) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The intercepted attempts at ticks 75 and 102 left the carried count at zero. The third attempt dispatched at tick 105 and put the bones in the backpack. Reloaded at `(2756, 3401, 0)` with journal stage 4. [55.933 s · seed 94871997618451](../collect-bat-bones-runs.json#L4767)

### R01 · The bones arrive before the pickup reports a timeout

Forward the real pickup at `(2752, 3408, 0)`, wait until item 530 is visible in inventory, and then return a synthetic timeout. A missing action result can follow a committed transfer. The inventory count is the evidence that allows the controller to stop. [Committed pickup before timeout](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L124) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The bones appeared at tick 69. The controller used the carried item to confirm the handoff after one pickup and one defeat. Reloaded at `(2752, 3408, 0)` with journal stage 4. [39.630 s · seed 124728430184628](../collect-bat-bones-runs.json#L8803)

### R02 · World updates stall before combat and after the pickup

Hold SDK state frames for 1.4 seconds before combat and again when item 530 first enters inventory. Reject dispatches during the holds so the controller has to wait for a fresh view. [State holds and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/bat-bones-faults.ts#L98) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The two holds withheld 3 and 4 frames and resumed at ticks 17 and 129. The post-pickup frame showed one set of bones, and neither hold caused a mutation. Reloaded at `(2755, 3405, 0)` with journal stage 4. [67.064 s · seed 204731247980794](../collect-bat-bones-runs.json#L2075)

### C01 · Restore Hitpoints before engaging a Giant bat

Start at 12 of 45 Hitpoints with lobsters and a reserved quest bread. The controller needs to restore its combat health reserve before using Attack and preserve the bread. [Combat health reserve](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/quest-combat.ts#L173) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** Lobster healing restored Hitpoints in the following steps (12 to 24, 24 to 36). The first attack dispatched at 24 Hitpoints. The bread stayed in the backpack. Reloaded at `(2750, 3410, 0)` with journal stage 4. [57.399 s · seed 63378107585898](../collect-bat-bones-runs.json#L8177)

### Q01 · Stop at the first verified bones checkpoint

Run the normal quest script with the bench boundary set to collection. Stop after the observed pickup and reload the exact saved tile and inventory. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/bench/projects/merlins-crystal/adapter.py#L466)

**Passed.** The last event was the collection handoff at tick 175. The controller exited with code 75 and the saved account reloaded with item 530. Reloaded at `(2747, 3404, 0)` with journal stage 4. [84.565 s · seed 89470109281001](../collect-bat-bones-runs.json#L3828)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean` | Failed. The earlier controller skipped collection at journal stage 4 and exited without a handoff. | [Fixture receipt](../collect-bat-bones-runs.json#L9479) |
| `clean` | Replay pass | [Fixture receipt](../collect-bat-bones-runs.json#L9673) |
| `i02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L10087) |
| `r01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L10479) |
| `q01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L10806) |
| `c01-collect-bat-bones` | Failed. The player healed from 12 to 24 Hitpoints, took a hit, and first attacked at 22 HP. The first assertion required more than 24 HP. The current fixture checks the confirmed heal and the actual combat reserve. | [Fixture receipt](../collect-bat-bones-runs.json#L11120) |
| `n01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L12004) |
| `t01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L12394) |
| `clean-missing` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L12747) |
| `clean-carried` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L13048) |
| `i01-collect-bat-bones-one-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L13209) |
| `i01-collect-bat-bones-two-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L13514) |
| `r02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L13832) |
| `a01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L14199) |
| `i01-collect-bat-bones-full` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L14592) |
| `n02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L14947) |
| `c01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L15412) |
| `i02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L15778) |
| `i01-collect-bat-bones-two-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L16127) |
| `n02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L16415) |
| `t01-collect-bat-bones` | Failed. The journal click was acknowledged during combat, then the expected page timed out before collection started. | [Fixture receipt](../collect-bat-bones-runs.json#L16820) |
| `q01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L16968) |
| `i01-collect-bat-bones-full` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L17284) |
| `i01-collect-bat-bones-one-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L17626) |
| `clean-carried` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L17931) |
| `n01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L18090) |
| `r02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L18495) |
| `a01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L18847) |
| `clean-missing` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L19240) |
| `r01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L19524) |
| `t01-collect-bat-bones` | Replay pass | [Fixture receipt](../collect-bat-bones-runs.json#L19911) |
| `clean-carried` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L20561) |
| `a01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L20721) |
| `q01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L21128) |
| `i01-collect-bat-bones-full` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L21415) |
| `r02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L21771) |
| `n02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L22124) |
| `r01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L22545) |
| `clean-missing` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L22875) |
| `i01-collect-bat-bones-one-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L23162) |
| `n01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L23451) |
| `i02-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L23857) |
| `c01-collect-bat-bones` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L24265) |
| `t01-collect-bat-bones` | Failed. The seeded character entered combat before the fixture attached and loaded at 42 Hitpoints. The current fixture verifies starting health outside bat attack range. | [Fixture receipt](../collect-bat-bones-runs.json#L24645) |
| `i01-collect-bat-bones-two-free` | Pass in failed campaign | [Fixture receipt](../collect-bat-bones-runs.json#L24766) |
| `journal-timeout-before-target-fix` | Failed. The journal retry succeeded. A different Giant bat entered combat, and the earlier controller kept ordering attacks on its original target. The current controller checks recent combat observations for the engaged Giant bat. | [Fixture receipt](../collect-bat-bones-runs.json#L25539) |
| `journal-timeout-replay` | Replay pass | [Fixture receipt](../collect-bat-bones-runs.json#L27129) |
| `active-bat-replay` | Replay pass | [Fixture receipt](../collect-bat-bones-runs.json#L28069) |

Earlier replays and failed campaigns contributed zero fresh gate credit. [Run JSON](../collect-bat-bones-runs.json)

In the journal diagnostic, acknowledge the first journal click without opening the page and publish an in-combat view until retreat starts. The controller moved to `(2752, 3424, 0)`, cleared combat, reread journal stage 4, and finished the collection checkpoint. [Journal recovery](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal.ts#L133) · [Diagnostic receipt](../collect-bat-bones-runs.json#L27129)

The combat diagnostic forwarded the first attack to Giant bat index 4686 after the controller selected index 4684. The controller observed a combat event at tick 32, continued against the engaged bat, and collected its bones. [Active combat evidence](https://github.com/notdiogenes/rs-sdk/blob/0e1a69252956df207c1f777781052db550e8b639/control/tasks/quests/merlins-crystal-supplies.ts#L208) · [Diagnostic receipt](../collect-bat-bones-runs.json#L28069)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the baseline. [Check results](../collect-bat-bones-runs.json)
