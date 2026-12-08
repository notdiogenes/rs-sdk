# Merlin’s Crystal · Accepting King Arthur’s quest

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#king-arthur-acceptance-evidence) · [Run JSON](../start-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 0 in Camelot with the stocked checkpoint loadout. Match King Arthur’s offer text, finish his dialogue, and read journal stage 1. The bench stops at that handoff before the next court conversation. [King Arthur’s first conversation](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L79) · [Stage 1 journal text](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L13) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

## Gate result

**10/10 fresh passes, 0 failures, 0 expected blocks.** Each account reloaded at journal stage 1 with unchanged inventory, equipment, and quest points. Candidate `cff902b` and campaign seed `255423589438218`. [Run JSON](../start-runs.json)

Elapsed time includes world startup, the controller run, and the saved checkpoint reload.

## Tests and results

### Clean controls · Accept the quest from two court approaches

Seed a journal 0 account on the mapped approach and another one tile south. Verify the exact offer, then check that the saved journal directs the player to the other knights. [King Arthur’s first conversation](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L79) · [Stage 1 journal text](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L13)

**Passed.** From `(2764, 3515, 0)`, one Talk-to and one selection of the offer opened the quest. The controller finished Arthur’s pages and read the stage 1 journal. Reloaded at `(2765, 3513, 0)`. [23.588 s · seed 2015708041767](../start-runs.json#L18163)

**Passed.** From `(2764, 3514, 0)`, one Talk-to and one selection of the offer opened the quest. The controller finished Arthur’s pages and read the stage 1 journal. Reloaded at `(2763, 3515, 0)`. [24.897 s · seed 132482743301605](../start-runs.json#L14324)

### N01 · The first approach walk is rejected

Request a walk from `(2764, 3514, 0)` to `(2764, 3515, 0)`. Return `client_rejected` before the first approach walk can reach the game. This exercises recovery after a direct client-side movement rejection. Verify the arrival before talking to Arthur. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/AGENTS.md#L489) · [Intercepted first walk](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L91) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** The travel fallback sent 11 subsequent walks before reaching `(2764, 3515, 0)`. The reachable Arthur received one Talk-to. Reloaded at `(2766, 3513, 0)`. [38.001 s · seed 86348716101110](../start-runs.json#L67)

### N02 · The approach walk reports success with no movement

Request a walk from `(2764, 3514, 0)` to `(2764, 3515, 0)`. Acknowledge the first approach walk without forwarding it. The SDK result represents dispatch even when a requested movement produces no displacement. Verify the arrival before talking to Arthur. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/AGENTS.md#L489) · [Intercepted first walk](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L91) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** The travel fallback sent 11 subsequent walks before reaching `(2764, 3515, 0)`. The reachable Arthur received one Talk-to. Reloaded at `(2762, 3514, 0)`. [34.664 s · seed 143510633190442](../start-runs.json#L10161)

### T01 · The first nearby-NPC lookup omits Arthur

Remove King Arthur from the first SDK lookup that sees him, then restore him in the next lookup. Check whether the controller can recover when its current NPC observation omits the target. [Filtered NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L40) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** Arthur 251 was omitted at tick 8 and reacquired at tick 12 at the same NPC index 4708. One real Talk-to opened the quest offer. Reloaded at `(2766, 3512, 0)`. [30.032 s · seed 141286001134478](../start-runs.json#L4269)

### D01 · The quest-choice menu is delayed and the first click goes stale

Hold the first offer menu for 1.4 seconds. Send the first guarded selection with an expired page ID. A changed or delayed dialogue can make a choice based on the previous observation stale. [Delayed menu and expired guard](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L99) · [King Arthur’s first conversation](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L79)

**Passed.** The menu hold released 5 frames at tick 18. The first click returned `stale_dialog`. One valid selection accepted the quest. Reloaded at `(2764, 3514, 0)`. [26.671 s · seed 80562728165289](../start-runs.json#L16153)

### A01 · The acceptance choice is acknowledged and then rejected

Report success on the first selection without sending it to the game, then return `client_rejected` for the second. The unchanged menu and journal test whether the controller checks for game progress before advancing. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/AGENTS.md#L489) · [Intercepted offer choices](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L104) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** The first two responses at ticks 13 and 20 left the journal unstarted. The valid selection at tick 22 was the only one forwarded. Reloaded at `(2766, 3512, 0)`. [30.865 s · seed 150859058700430](../start-runs.json#L6146)

### R01 · The journal advances before the Continue response times out

Forward Continue on Arthur’s explanation of Merlin’s crystal. The game sets the accepted journal before showing the next page. Return a synthetic timeout after the new journal and player reply are visible. [King Arthur’s first conversation](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2#L79) · [Journal observed before the withheld response](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L116)

**Passed.** The Continue was issued at tick 25. The journal and accepted reply arrived at tick 27. The controller finished those pages with one real offer selection across the run. Reloaded at `(2761, 3515, 0)`. [28.840 s · seed 73880359873675](../start-runs.json#L2399)

### R02 · State stalls before the offer choice and after the journal advances

Hold SDK frames for 1.4 seconds on the first offer menu and again on the first page with the accepted journal. Reject movement, dialogue clicks, and journal actions during the holds. [State holds and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/start-faults.ts#L82) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** The offer hold released 4 frames at tick 17. The second hold released 4 frames at tick 33. The controller waited for fresh state through both. Reloaded at `(2764, 3514, 0)`. [30.132 s · seed 274941573940237](../start-runs.json#L8278)

### Q01 · Stop the controller at the acceptance boundary

Run the normal entry point with the bench stop at the verified stage 1 handoff. Check the last audit event, closed interfaces, and the saved state after a world restart. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/cff902be2c3d933d491d7becf72d1f26bfcfeec7/control/bench/projects/merlins-crystal/adapter.py#L1259)

**Passed.** The process stopped with exit 75 at tick 35. King Arthur was the only NPC interaction and the save held journal stage 1. Reloaded at `(2765, 3514, 0)`. [24.656 s · seed 144642441412528](../start-runs.json#L12493)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean-mapped` | Replay pass | [Fixture receipt](../start-runs.json#L20049) |

The earlier diagnostic campaigns contributed zero fresh gate credit. [Run JSON](../start-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck produced the same 32 diagnostics on the baseline and acceptance candidate. [Check results](../start-runs.json)
