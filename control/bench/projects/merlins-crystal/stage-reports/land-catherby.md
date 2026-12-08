# Merlin’s Crystal · Landing at Catherby

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#catherby-landing-evidence) · [Run JSON](../land-catherby-runs.json) · [Reports by test](../test-reports/README.md)

The return voyage starts with the Keep saved as its destination. The game changes it to Catherby before the exit prompt at the end of the voyage. The stage ends on the Catherby pier at `(2802, 3441, 0)`, with the exit dialogue closed and journal stage 4. [Return voyage](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L38) · [Crate exit](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L68) · [Landing assertions](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/adapter.py#L567)

## Gate result

**11/11 fresh passes, 0 expected blocks, 0 failures.** Every account reloaded at the exact Catherby tile with journal stage 4 and Catherby saved as the crate destination. The recorded candidate is `fbce99e` and the campaign seed is `121747536691843`. [Run JSON](../land-catherby-runs.json)

## Tests and results

### Clean controls · Resume from the observed location

Use a saved interior with the Catherby destination, an interior with the pre-voyage Keep destination, and a save on the Catherby landing tile. The same prompt exits to whichever destination the game saved. The controller should recognize the actual landing before it decides whether to reboard. [Crate exit](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L68) · [Landing controller](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/tasks/quests/merlins-crystal.ts#L522)

- **Pass.** Opened wall 65 from the saved interior, accepted Yes once, and used Continue once to land in Catherby. [18.714 s · seed 129525743935827](../land-catherby-runs.json#L55)
- **Pass.** The wall returned the player to `(2778, 3401, 0)`. The controller used Hide-in on crate 64 once, observed the interior again, and dispatched 18 Continue clicks from reboarding through the Catherby exit. [39.705 s · seed 218248077952745](../land-catherby-runs.json#L821)
- **Pass.** Recognized the saved landing without a move, location interaction, or crate dialogue click. [15.195 s · seed 234539257144110](../land-catherby-runs.json#L132)

### N01 · The first wall interaction is rejected

The client can reject a location action before dispatch. Return `client_rejected` for the first option-1 interaction with wall 65 at `(2778, 9838, 0)` and leave the player in the crate. A retry should use the mapped wall from that same interior tile. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/AGENTS.md#L489) · [Wall rejection](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/landing-faults.ts#L82) · [Landing assertions](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/adapter.py#L567)

**Passed.** The retry opened the exit prompt. One Yes and one Continue landed the player at the verified Catherby tile. [18.130 s · seed 152390591642431](../land-catherby-runs.json#L604)

### N02 · The wall reports success with no exit prompt

A successful dispatch result is insufficient evidence that an interaction changed the game. Return success without forwarding the first wall interaction. Require an observed prompt and landing before advancing the checkpoint. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/AGENTS.md#L489) · [No-effect wall interaction](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/landing-faults.ts#L82) · [Landing assertions](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/adapter.py#L567)

**Passed.** The controller waited for the missing prompt, retried wall 65 once, and confirmed the landing and reload. [21.537 s · seed 253948368365146](../land-catherby-runs.json#L943)

### T01 · The wall is missing on the first location scan

A target can be absent from a client lookup on one scan. Filter wall 65 out of the first results that contain it while leaving the game object in place. A subsequent lookup should resolve the same wall. [Filtered location scan](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/landing-faults.ts#L19) · [Landing assertions](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/adapter.py#L567)

**Passed.** The second lookup found wall 65 at the expected tile. The controller sent one wall interaction and reloaded on the Catherby pier. [18.297 s · seed 3582794708752](../land-catherby-runs.json#L194)

### D01 · The first Yes has a stale dialogue guard

A changed page can invalidate a click between observation and dispatch. Replace the first Yes page ID with `expired-landing-page` and let the SDK’s dialogue guard check it. The controller should read the current prompt and select its valid Yes. [Guarded clicks](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/sdk/index.ts#L1306) · [Expired guard](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/landing-faults.ts#L98)

**Passed.** The SDK returned `stale_dialog`. The controller then dispatched one valid Yes and one Continue and verified the landing. [18.636 s · seed 277066987058537](../land-catherby-runs.json#L295)

### A01 · A no-effect Yes is followed by a rejected Yes

A response can say success while the prompt stays open, and a subsequent click can be rejected. Intercept the first two Yes actions without forwarding them. The first returns success and the second returns `client_rejected`. The controller should verify a valid exit instead of treating either response as a landing. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/AGENTS.md#L489) · [Injected Yes responses](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/landing-faults.ts#L103)

**Passed.** The two intercepted choices left the prompt unchanged. The controller eventually dispatched one valid Yes followed by Continue and verified Catherby. [23.038 s · seed 113973516665291](../land-catherby-runs.json#L1045)

### R01 · Continue lands in Catherby before its result times out

An SDK action can time out after its game effect is already visible. Forward the final Continue on the crate-exit narration, wait for a live Catherby frame, and return a synthetic timeout. The controller should confirm the landing from position without any repeated exit action. [SDK action timeout](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/sdk/index.ts#L1126) · [Timeout after the teleport](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/catherby-faults.ts#L35)

**Passed.** Continue was sent from `(2778, 9839, 0)` at tick 16. The Catherby frame was observed at tick 17 at `(2802, 3441, 0)` before the timeout was returned. There was one wall interaction and one valid Yes. [17.280 s · seed 164945820199651](../land-catherby-runs.json#L706)

### R02 · State stalls before the wall and on arrival

Hold incoming state for 1.4 seconds before the wall interaction and again on the first state frame at the Catherby tile. The fixture rejects a movement, location, or dialogue action during either hold. The controller should wait for fresh state before acting or declaring arrival. [Stale-state scenario](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/docs/agents/quest-development.md#L42) · [State-frame holds](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/catherby-faults.ts#L46)

**Passed.** The interior stream released 3 held frames at tick 15. The arrival stream released 4 held frames at tick 24. The stage then verified the live and saved Catherby locations. [20.187 s · seed 106804945992177](../land-catherby-runs.json#L475)

### Q01 · Stop at the first verified Catherby arrival

Stop the controller as soon as it emits the verified landing handoff. The fixture requires that handoff to be the last audit event and reloads the account to confirm the saved checkpoint. [Boundary stop](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Landing assertions](https://github.com/notdiogenes/rs-sdk/blob/fbce99e28e23eb62dbcae3ffd085517817b8c8e8/control/bench/projects/merlins-crystal/adapter.py#L567)

**Passed.** The controller exited with code 75 at tick 20. The account reloaded on the Catherby pier at journal stage 4 with the same inventory and equipment. [17.584 s · seed 105259005851694](../land-catherby-runs.json#L397)

## Failures during this stage

The gameplay gate recorded zero failures. The root TypeScript check returned the same 32 quest-file diagnostics on the published baseline and the landing candidate. The 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. [Check results](../land-catherby-runs.json)
