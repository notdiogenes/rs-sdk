# Merlin’s Crystal · Outbound crate boarding

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#outbound-crate-boarding-evidence) · [Run JSON](../board-outbound-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 3 on the Catherby pier. Use Hide-in on crate 63 at `(2801, 3442, 0)`, then Continue, Yes, and Continue after the exterior boarding narration. The game sets the Catherby destination and teleports the player to `(2778, 9839, 0)`. The checkpoint ends at that teleport, before the voyage dialogue. [Mapped crate 63](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/maps/m43_53.jm2#L5924) · [Catherby boarding scene](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L2) · [Destination changes near the end of the voyage](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L33) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

## Gate result

**11/11 fresh passes, 0 failures, 0 expected blocks.** Each independently seeded account reloaded inside the crate at journal stage 3 with destination `45911409` (Catherby). All preserved equipment and quest points. The low-health fixture used one lobster. Candidate `de51959` and campaign seed `10290982724615`. [Run JSON](../board-outbound-runs.json)

Elapsed time includes world startup, the controller run, and the saved checkpoint reload. [Run JSON](../board-outbound-runs.json)

## Tests and results

### Clean controls · Board from both pier approaches

Start on each mapped pier tile and run the game’s boarding dialogue without injected faults. Both starts must lead to one real Hide-in, the same dialogue sequence, and the same saved interior. [Mapped crate 63](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/maps/m43_53.jm2#L5924) · [Catherby boarding scene](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L2) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** Hide-in dispatched from `(2802, 3441, 0)` at tick 13. The controller stopped inside at tick 21. Reloaded at `(2778, 9839, 0)`. [22.008 s · seed 210236385361974](../board-outbound-runs.json#L5476)

**Passed.** Hide-in dispatched from `(2801, 3441, 0)` at tick 15. The controller stopped inside at tick 22. Reloaded at `(2778, 9839, 0)`. [22.852 s · seed 258442333363639](../board-outbound-runs.json#L3230)

### N01 · The first Hide-in is rejected

Attempt Hide-in on crate 63 from `(2801, 3441, 0)`. Return `client_rejected` before forwarding the first Hide-in. The controller waits for current state and uses the other reachable pier tile after the failed interaction. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/AGENTS.md#L489) · [Hide-in interception](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L83) · [Mapped crate 63](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/maps/m43_53.jm2#L5924)

**Passed.** The first request was intercepted at tick 13. The controller retried once, and the real Hide-in dispatched from `(2802, 3441, 0)` at tick 18. Reloaded at `(2778, 9839, 0)`. [22.405 s · seed 190653474577976](../board-outbound-runs.json#L69)

### N02 · Hide-in reports success without opening the prompt

Attempt Hide-in on crate 63 from `(2802, 3441, 0)`. Acknowledge the first Hide-in without forwarding it. A successful dispatch result can leave the game unchanged, so the controller verifies a boarding page before it clicks anything. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/AGENTS.md#L489) · [Hide-in interception](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L87) · [Mapped crate 63](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/maps/m43_53.jm2#L5924)

**Passed.** The first request was intercepted at tick 14. The controller retried once, and the real Hide-in dispatched from `(2801, 3441, 0)` at tick 26. Reloaded at `(2778, 9839, 0)`. [25.377 s · seed 1073111240196](../board-outbound-runs.json#L8694)

### T01 · The first interaction reports the crate missing

Return `target_not_found` for the first Hide-in on crate 63, then forward the request at the alternate approach. This tests recovery from a target lookup failure, where the next usable observation should point to the same mapped crate. [Mapped crate 63](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/maps/m43_53.jm2#L5924) · [Missing and restored crate stimulus](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L90) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** The missing-target response came from `(2802, 3441, 0)` at tick 14. The next request reached crate 63 from `(2801, 3441, 0)` at tick 19, with one real dispatch. Reloaded at `(2778, 9839, 0)`. [23.823 s · seed 257003731971139](../board-outbound-runs.json#L4190)

### D01 · Yes uses an expired page guard

Replace the first Yes action’s page ID with an expired ID and send it through the SDK guard. A page may change between reading it and selecting an option. The guard must reject the earlier selection and let the controller reread the active prompt. [Expired page ID](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L101) · [Catherby boarding scene](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L2) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** The first Yes at tick 19 returned `stale_dialog`. After rereading the prompt, the controller sent one valid Yes at tick 23. Reloaded at `(2778, 9839, 0)`. [24.097 s · seed 132073404021954](../board-outbound-runs.json#L6436)

### A01 · Yes is acknowledged without effect and then rejected

Return success on the first Yes without forwarding it. Intercept the second with `client_rejected`. This combines the two response paths while the same choice remains visible, so the controller has to confirm page progress before advancing. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/AGENTS.md#L489) · [Intercepted Yes selections](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L108) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** The intercepted Yes attempts occurred at ticks 18 and 29. The third attempt at tick 33 was the only Yes delivered to the game. Reloaded at `(2778, 9839, 0)`. [24.464 s · seed 193324955743657](../board-outbound-runs.json#L9948)

### R01 · Boarding commits before the Continue response times out

Seed the old Keep destination `45518153`. Forward the last exterior Continue, wait until the SDK observes the interior tile, and return a synthetic timeout. This tests a confirmed game effect with a missing action response. The interior and the updated save distinguish successful boarding from a request that never reached the game. [Catherby boarding scene](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L2) · [Interior observed before timeout](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L120) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** Continue dispatched at tick 20 and the interior appeared at tick 21. The controller accepted the tile, recorded one boarding sequence, and the save held Catherby `45911409`. Reloaded at `(2778, 9839, 0)`. [18.961 s · seed 186698358536795](../board-outbound-runs.json#L11477)

### R02 · World updates stall before Hide-in and after Continue

Withhold SDK state frames for 1.4 seconds before Hide-in and again upon entering the crate. The fixture rejects movement, crate actions, or dialogue while the view is frozen. This models a stalled observation stream with the local world still ticking. [State holds and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/return-board-faults.ts#L73) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** The two holds withheld 3 and 4 frames and resumed at ticks 15 and 29. No boarding action went out during either hold. Reloaded at `(2778, 9839, 0)`. [23.580 s · seed 251826827499473](../board-outbound-runs.json#L7683)

### C01 · Recover from low Hitpoints before boarding

Seed 12 of 45 Hitpoints with lobster 379 and quest bread 2309 already carried. A run can arrive at the pier with low health. Check that the controller uses carried food to reach its half-health threshold before crossing into the crate scene and preserves the bread. [Pre-travel healing](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/tasks/quests/merlins-crystal.ts#L278) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** One lobster restored 12 to 24 Hitpoints before Hide-in. The save preserved the bread and remaining loadout. Reloaded at `(2778, 9839, 0)`. [21.471 s · seed 63856992085095](../board-outbound-runs.json#L2284)

### Q01 · Stop at the boarding boundary

Run the normal controller with the bench stop set to the outbound boarding handoff. The scene shows a wait page immediately on entry. The last action should be the exterior Continue, with the checkpoint saved before any voyage page advances. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Catherby boarding scene](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L2) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/de51959b6938eeb7ab7300ca7b479a0f7e4bc00c/control/bench/projects/merlins-crystal/adapter.py#L331)

**Passed.** The last audit event was the interior handoff at tick 22. The controller exited with code 75 and the world restarted from the saved crate checkpoint. Reloaded at `(2778, 9839, 0)`. [20.279 s · seed 61818481077971](../board-outbound-runs.json#L1324)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean-mapped` | Replay pass | [Fixture receipt](../board-outbound-runs.json#L12535) |
| `clean-alternate` | Replay pass | [Fixture receipt](../board-outbound-runs.json#L12834) |

The earlier diagnostic campaigns contributed zero fresh gate credit. [Run JSON](../board-outbound-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the baseline. [Check results](../board-outbound-runs.json)
