# Merlin’s Crystal · Boarding the return crate

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#return-crate-boarding-evidence) · [Run JSON](../board-return-runs.json) · [Reports grouped by test](../test-reports/README.md)

From journal 4, reach crate 64 on the ground-level Keep pier, use Hide-in, and verify the interior at `(2778, 9839, 0)`. The game sets the Keep destination at boarding and sets Catherby later in the voyage. [Game boarding and voyage](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L38) · [Engine bridge registration](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/engine/src/engine/GameMap.ts#L299)

## Gate result

**13/13 fresh passes, 0 expected blocks, 0 failures.** Candidate [`46b454c`](https://github.com/notdiogenes/rs-sdk/commit/46b454ca40f720feb676b72d2cd98d80de57af8a), campaign seed `65241945399536`. Every account reloaded inside the return crate at journal stage 4 with the Keep destination. [Run JSON](../board-return-runs.json)

## Tests and results

### Clean controls · Use the saved point on the route

The starts cover Mordred’s room, the middle floor, the pier with a stale Catherby destination, and the crate interior. These controls test the needed staircase descents and recognition of boarding after a restart. [Boarding controller](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/tasks/quests/merlins-crystal.ts#L465) · [Game boarding and voyage](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L38)

- **Pass.** Descended both Keep staircases and boarded crate 64 from the pier. [Fixture 155033760772417 · 31.11 s](../board-return-runs.json#L54)
- **Pass.** Descended the remaining staircase and boarded. [Fixture 168433627010154 · 22.644 s](../board-return-runs.json#L545)
- **Pass.** Started on the pier with Catherby saved and no route override. Hide-in boarded and reset the destination to the Keep. [Fixture 275743327499910 · 20.837 s](../board-return-runs.json#L2708)
- **Pass.** Recognized the saved interior without moving, clicking the crate, or advancing dialogue. [Fixture 42626610318556 · 16.53 s](../board-return-runs.json#L2644)

### N01 · The first Hide-in is rejected

Start at `(2777, 3400, 0)`, offset from the normal approach. Clients can reject an interaction before the game receives it. The fixture returns `client_rejected` for the first Hide-in without forwarding it. The controller should approach the same crate from the other side and verify boarding. [SDK interaction behavior](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/AGENTS.md#L489) · [Rejected Hide-in](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L77) · [Boarding assertions](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/adapter.py#L454)

**Passed.** The controller retried from `(2779, 3400, 0)` and reloaded inside the crate with journal stage 4. [Fixture 250756880066199 · 22.132 s](../board-return-runs.json#L2163)

### N02 · Hide-in reports success and the prompt stays closed

The SDK can report a successful dispatch that produces no game effect. The fixture returns success for the first Hide-in without forwarding it. Boarding should remain pending until the actual prompt and interior are observed. [SDK interaction behavior](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/AGENTS.md#L489) · [Suppressed Hide-in](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L81) · [Boarding assertions](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/adapter.py#L454)

**Passed.** The controller waited for the prompt, retried on the alternate approach, and reloaded inside at journal stage 4. A Renegade Knight interrupted the attempt at `(2779, 3400, 0)`. The controller identified the attacker at tick 59 and cleared the encounter at tick 226. [Fixture 175368580780240 · 104.876 s](../board-return-runs.json#L1479)

### T01 · The crate is unavailable on the first attempt

The server refuses a location action when it cannot find the object. The fixture returns `target_not_found` for the first Hide-in and forwards the next attempt for crate 64. This tests recovery when the exact target becomes available again. [Server location lookup](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/engine/src/network/game/client/handler/OpLocHandler.ts#L30) · [Missing and restored target](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L85)

**Passed.** The first forwarded Hide-in opened the prompt at `(2779, 3400, 0)`. A Renegade Knight interrupted it before the first Continue passed the page guard. The controller identified the attacker at tick 47 and cleared the encounter at tick 170. It then used Hide-in again from the same tile and reloaded inside the crate. [Fixture 232599567739223 · 82.261 s](../board-return-runs.json#L768)

### D01 · The first Yes has an expired dialogue guard

A guarded click can become invalid when the visible page changes. The fixture replaces the first Yes click’s page ID with `expired-return-crate-prompt` and sends it through the real guard. The controller should read the valid prompt before trying again. [Guarded dialogue](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/sdk/index.ts#L1306) · [Expired Yes injection](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L96)

**Passed.** The guard returned `stale_dialog`. A valid Yes led to the boarding narration and the saved interior. [Fixture 242387508003135 · 32.343 s](../board-return-runs.json#L186)

### A01 · A no-effect Yes is followed by a rejected Yes

The fixture returns success for the first Yes and `client_rejected` for the second, forwarding neither. This checks that the controller requires the observed boarding narration and interior after either action response. [SDK interaction behavior](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/AGENTS.md#L489) · [Two injected Yes responses](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L102) · [Boarding assertions](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/adapter.py#L454)

**Passed.** A later valid Yes reached the boarding narration and the confirmed transfer. The account reloaded at journal stage 4. [Fixture 144757101620110 · 33.564 s](../board-return-runs.json#L352)

### R01 · The result times out after the player has boarded

An action can time out after its game effect has already happened. The fixture forwards Continue on the actual boarding narration, waits for live state to show the interior, and returns a synthetic timeout. The controller should recognize the transfer from fresh position data and stop. [SDK timeout behavior](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/sdk/index.ts#L1126) · [Timeout after the confirmed transfer](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L114) · [Boarding controller](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/tasks/quests/merlins-crystal.ts#L465)

**Passed.** The fixture sent Continue at `(2778, 3401, 0)` at tick 45 and saw `(2778, 9839, 0)` at tick 46. The controller recorded the handoff and reloaded there. This proves recovery when the success result is unavailable and the new tile is observable. [Fixture 239807916348758 · 29.049 s](../board-return-runs.json#L2292)

### R02 · State stalls on the pier and on the first interior frame

The fixture holds incoming state for 1.4 seconds before Hide-in and again when the first frame shows the interior. A movement, location or dialogue action during either hold fails the case. The controller should await fresh state for the next input and the boarding handoff. [State and restart cases](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/docs/agents/quest-development.md#L42) · [Frame holds and dispatch guard](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/return-board-faults.ts#L25)

**Passed.** The pier hold resumed at tick 42 after 3 frames were held. The interior hold resumed at tick 53 after 4 frames. The account reloaded inside at journal stage 4. [Fixture 162034657863072 · 32.673 s](../board-return-runs.json#L2462)

### C01 · Recover health before crossing the Keep ground floor

Earlier boarding attempts on the pier took damage while the crate prompt expired. Seed the character at `(2769, 3403, 0)` with 12 Hitpoints. Require a carried lobster to restore Hitpoints before the first Hide-in. Verify the resulting inventory, preserved equipment, and the same life on arrival. [Renegade Knight behavior](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/content/scripts/quests/quest_arthur/configs/keep_le_faye.npc#L1) · [Low-health entry save](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/suite.json#L2735) · [Boarding assertions](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/adapter.py#L454)

**Passed.** One lobster was used at 12 Hitpoints and the next reported health was 24. The controller proceeded to Hide-in and the account reloaded at journal stage 4. The reserved loaf was preserved. [Fixture 6048726040937 · 22.639 s](../board-return-runs.json#L661)

### Q01 · Stop the script at the first observed interior

The boundary fixture stops the controller as soon as it records the verified boarding. The game advances the voyage on later dialogue, so this tests the position and Keep destination saved at the stop. [Boarding boundary](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Game boarding and voyage](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L38)

**Passed.** The controller exited with code 75 at tick 50. The save reloaded at `(2778, 9839, 0)` with journal stage 4 and the Keep destination. [Fixture 218362305280370 · 32.29 s](../board-return-runs.json#L2796)

## Earlier failures and retests

**Crate lookup.** The first probe reached the pier and reported “Could not find quest location 64 at 2779, 3401.” Lite indexes bridge objects by their raw plane. The engine registers the crate on playable plane 0. Using crate 64 at the mapped coordinates on the observed ground pier passed the same fixture seed. [Failed lookup](../board-return-runs.json#L2969) · [Engine bridge registration](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/engine/src/engine/GameMap.ts#L299) · [Lite location index](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/server/webclient/src/lite/world/LocIndex.ts#L13) · [Same-seed replay](../board-return-runs.json#L3097)

**R02 froze the wrong page.** The original fixture remembered an acknowledged Yes even though the game never opened the boarding narration. On the retry it armed the hold on the introductory Continue. The old verifier then rejected the repeated choices. The revised fixture holds the first actual interior frame. [Failed R02](../board-return-runs.json#L3801) · [Same-seed R02 replay](../board-return-runs.json#L4254)

**Combat interrupted boarding.** The earlier N02 lost its crate dialogue during combat after the suppressed Hide-in. Advancing each visible page promptly passed the first same-seed replay. Three later fixtures also exhausted retries during combat. The reduced-concurrency campaign still lost N02 after the same guard failure on the alternate pier tile. The controller now checks for an observed attacker after the prompt closes, can clear that Renegade Knight, and retries on the pier. C01 separately verifies healing before the first crate interaction. [First N02 failure](../board-return-runs.json#L4429) · [First N02 replay](../board-return-runs.json#L6557) · [Later N02 failure](../board-return-runs.json#L7288) · [Combat recovery](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/tasks/quests/merlins-crystal.ts#L444)

**Save verification.** The original clean case observed the interior and exited at the boundary. The Lite process then timed out during the ordinary logout path. This stage now uses the fixture’s graceful world restart to persist the account and verifies the result on a fresh client. [Logout failure](../board-return-runs.json#L4838) · [Boarding assertions](https://github.com/notdiogenes/rs-sdk/blob/46b454ca40f720feb676b72d2cd98d80de57af8a/control/bench/projects/merlins-crystal/adapter.py#L454)

**Local port conflict.** One R01 failed before the controller started because its local port was already in use. The passing campaign used two concurrent worlds and included a new R01. [Startup failure](../board-return-runs.json#L5655) · [Fresh R01](../board-return-runs.json#L2292)

The listed attempts observed the attacking Knight, cleared the interruption, and boarded. [t01-board-return](../board-return-runs.json#L768) · [n02-board-return](../board-return-runs.json#L1479)

The targeted retests used the original recorded cases and fixture seeds. [n02-board-return · pass](../board-return-runs.json#L7701) · [q01-board-return · pass](../board-return-runs.json#L7815)

## Campaign history

| Candidate | Gate result | Passed | Failed | Fresh credit | Evidence |
| --- | --- | ---: | ---: | ---: | --- |
| `6fe5a05` | Fail | 0 | 1 | 0 | [Campaign 7368](../board-return-runs.json#L2969) |
| `aa5f246` | Replay | 1 | 0 | 0 | [Campaign 7368](../board-return-runs.json#L3097) |
| `c976004` | Fail | 11 | 1 | 0 | [Campaign 72161154250235](../board-return-runs.json#L3801) |
| `95bfd05` | Replay | 1 | 0 | 0 | [Campaign 72161154250235](../board-return-runs.json#L4254) |
| `95bfd05` | Fail | 10 | 2 | 0 | [Campaign 164876846337385](../board-return-runs.json#L4429) |
| `98f2427` | Fail | 8 | 4 | 0 | [Campaign 92270911711800](../board-return-runs.json#L5655) |
| `98f2427` | Replay | 1 | 0 | 0 | [Campaign 164876846337385](../board-return-runs.json#L6557) |
| `98f2427` | Fail | 11 | 1 | 0 | [Campaign 27728616799618](../board-return-runs.json#L7288) |
| `5471dba` | Replay | 1 | 0 | 0 | [Campaign 27728616799618](../board-return-runs.json#L7566) |
| `5471dba` | Replay | 1 | 0 | 0 | [Campaign 27728616799618](../board-return-runs.json#L7701) |
| `5471dba` | Replay | 1 | 0 | 0 | [Campaign 92270911711800](../board-return-runs.json#L7815) |
