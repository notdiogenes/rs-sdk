# Merlin’s Crystal · Speaking to Sir Lancelot

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-lancelot-evidence) · [Run JSON](../lancelot-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 2 in Camelot. Reach Sir Lancelot on plane 1, ask about Morgan Le Faye’s stronghold, and finish both sea-route pages. The bench stops after the controller reads journal stage 3 and closes the scene. [Sir Lancelot’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/areas/area_camelot/scripts/sir_lancelot.rs2#L34) · [Stage 3 journal text](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L26) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/adapter.py#L1413)

## Gate result

**10/10 fresh passes, 0 failures, 0 expected blocks.** Each account reloaded at journal stage 3 with unchanged inventory, equipment, and quest points. Candidate `8db5862` and campaign seed `59230032554861`. [Run JSON](../lancelot-runs.json)

Elapsed time includes world startup, the controller run, and the saved checkpoint reload.

## Tests and results

### Clean controls · Reach Lancelot from both floors

Seed journal 2 on Lancelot’s floor and on the ground floor below him. The lower-floor control must verify the stair landing before opening the same stronghold dialogue. [Camelot stair and landing](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/sdk/travel-portals.ts#L126) · [Sir Lancelot’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/areas/area_camelot/scripts/sir_lancelot.rs2#L34) · [Stage 3 journal text](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L26)

**Passed.** Started at `(2759, 3515, 1)`. One Talk-to opened the briefing, and both route pages finished. Reloaded at `(2759, 3514, 1)`. [28.559 s · seed 264777689794454](../lancelot-runs.json#L71)

**Passed.** Started at `(2759, 3515, 0)`. The staircase landed at `(2750, 3513, 1)` before one Talk-to and the complete briefing. Reloaded at `(2758, 3515, 1)`. [40.813 s · seed 245388950145827](../lancelot-runs.json#L1600)

### N01 · The first staircase interaction is rejected

Request Climb-up on staircase 1725 at `(2750, 3510, 0)` from `(2751, 3509, 0)`. Return `client_rejected` before forwarding the first Climb-up. This exercises a rejected transition on the way to the correct floor. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/AGENTS.md#L489) · [Camelot stair and landing](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/sdk/travel-portals.ts#L126) · [Intercepted first stair operation](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L93)

**Passed.** The fixture intercepted the first attempt at tick 19. The real climb sent at tick 20 landed at `(2750, 3513, 1)` before Talk-to. Reloaded at `(2758, 3514, 1)`. [35.690 s · seed 109096996222094](../lancelot-runs.json#L11428)

### N02 · Climb-up reports success without moving the player

Request Climb-up on staircase 1725 at `(2750, 3510, 0)` from `(2751, 3509, 0)`. Acknowledge the first Climb-up while withholding it from the game. An SDK dispatch result can indicate success while the floor remains unchanged. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/AGENTS.md#L489) · [Camelot stair and landing](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/sdk/travel-portals.ts#L126) · [Intercepted first stair operation](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L93)

**Passed.** The fixture intercepted the first attempt at tick 19. The real climb sent at tick 38 landed at `(2750, 3513, 1)` before Talk-to. Reloaded at `(2760, 3512, 1)`. [45.130 s · seed 266083163774774](../lancelot-runs.json#L14617)

### T01 · The first NPC lookup omits Lancelot

Omit Lancelot from the first SDK lookup that sees him and restore the same actor on the next lookup. This tests target recovery when the current observation does not contain him. [Filtered NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L41) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/adapter.py#L1413)

**Passed.** Lancelot 239 was omitted at tick 11 and restored at tick 15 at index 4714. The controller sent one Talk-to to that actor from plane 1. Reloaded at `(2758, 3513, 1)`. [30.699 s · seed 154554744006371](../lancelot-runs.json#L6486)

### D01 · The opening menu arrives late and the inquiry click goes stale

Hold the inquiry menu for 1.4 seconds and send the first stronghold choice with an expired page ID. A delayed dialogue observation can invalidate a previously read guard. [Menu hold and stale guard](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L101) · [Sir Lancelot’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/areas/area_camelot/scripts/sir_lancelot.rs2#L34)

**Passed.** The hold released 4 frames at tick 23. The expired guard returned `stale_dialog`. One valid inquiry opened the route briefing. Reloaded at `(2761, 3516, 1)`. [28.529 s · seed 200985164920587](../lancelot-runs.json#L4775)

### A01 · The stronghold choice is acknowledged and then rejected

Report success for the first choice without forwarding it. Return `client_rejected` for the second. Require the controller to reread the unchanged menu until the real inquiry succeeds. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/AGENTS.md#L489) · [Intercepted stronghold inquiries](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L106) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/adapter.py#L1413)

**Passed.** The responses at ticks 18 and 25 left the same choice available. The third selection at tick 27 was the only one forwarded. Reloaded at `(2757, 3514, 1)`. [28.602 s · seed 249150266427911](../lancelot-runs.json#L8061)

### R01 · The sea-entrance page arrives before the Continue response times out

Forward Continue after Lancelot describes the rock in the sea. The game advances the journal before the sea-entrance page appears. Return a synthetic timeout after that page is visible. [Sir Lancelot’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/server/content/scripts/areas/area_camelot/scripts/sir_lancelot.rs2#L34) · [Committed route page before timeout](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L118)

**Passed.** The Continue dispatched at tick 24. The route page appeared at tick 26. The controller finished the sea-entrance and Catherby delivery pages after one real inquiry. Reloaded at `(2758, 3512, 1)`. [24.208 s · seed 111026312575626](../lancelot-runs.json#L13050)

### R02 · State stalls at the inquiry menu and at the sea-entrance page

Hold SDK frames for 1.4 seconds at both points. Reject interactions during the holds to verify the controller waits for the refreshed view before continuing. [State holds and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/lancelot-faults.ts#L83) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/adapter.py#L1413)

**Passed.** The menu hold released 4 frames at tick 21. The route page hold released 4 frames at tick 33. No action started during either hold. Reloaded at `(2758, 3515, 1)`. [31.903 s · seed 170744396308256](../lancelot-runs.json#L3194)

### Q01 · Stop after the verified Lancelot briefing

Run the normal controller with the bench stop set to the Lancelot handoff. Verify the last audit event, closed dialogue, and saved journal after the world restart. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/8db586216964c74804360bd5319f4f0595d681d0/control/bench/projects/merlins-crystal/adapter.py#L1413)

**Passed.** The process stopped with exit 75 at tick 34, with journal stage 3. Lancelot was the only Talk-to. Reloaded at `(2758, 3517, 1)`. [25.048 s · seed 162843337217412](../lancelot-runs.json#L9901)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean-mapped` | Replay pass | [Fixture receipt](../lancelot-runs.json#L16298) |
| `clean-alternate` | Replay pass | [Fixture receipt](../lancelot-runs.json#L16591) |

The earlier diagnostic campaigns contributed zero fresh gate credit. [Run JSON](../lancelot-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported 21 baseline diagnostics after removing the superseded dialogue path, down from 32. [Check results](../lancelot-runs.json)
