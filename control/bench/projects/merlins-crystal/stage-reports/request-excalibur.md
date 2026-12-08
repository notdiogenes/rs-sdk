# Merlin’s Crystal · Activating the Lady of the Lake’s Excalibur test

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#excalibur-test-evidence) · [Run JSON](../request-excalibur-runs.json) · [Reports by test](../test-reports/README.md)

At journal stage 4, select the Lady’s sword request, hear the Port Sarim jeweller directions, and finish her dialogue at the lake. The game sets bit index 2 (mask 4) after the last page. The saved checkpoint verifies that bit. [Lady of the Lake dialogue](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L1) · [Test activation in RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L39) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/adapter.py#L734)

## Gate result

**11/11 fresh passes, 3 expected blocks, 0 failures.** All positive saves retained journal stage 4 and the test-started flag. Sword owners received the two-option opening menu and stopped with their previous test flags intact. Candidate `af33f7b`, campaign seed `187778620175636`. [Run JSON](../request-excalibur-runs.json)

## Tests and results

### Clean controls · New test and resume at the lake

The Lady sets the test-started flag at the end and clears the later beggar and reward flags on a new request. The resume control seeds the start flag alone. Another control checks that the activation preserves the learned-words and wax-request bits. [Test activation in RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L39) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/adapter.py#L734)

- **Pass.** Selected the sword request once, completed the directions, and reloaded at the lake with the test started. [23.405 s · seed 191311951543833](../request-excalibur-runs.json#L3064)
- **Pass.** The account started beside the Lady with component value 4. Completing the lake dialogue again left the value at 4. [22.532 s · seed 143838042459443](../request-excalibur-runs.json#L2671)
- **Pass.** The component value changed from 3 to 7. The saved Catherby destination and inventory were preserved. [23.488 s · seed 74942032440071](../request-excalibur-runs.json#L1000)

### Expected blocks · Excalibur already owned

The Lady checks the combined count in the player’s backpack, equipment, and bank. Seed one sword in each of those locations on separate saves. The controller should close the opening menu when it offers only the introduction and greeting. [Lady of the Lake dialogue](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L1) · [Owned item count](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/general/scripts/misc/inv_procs.rs2#L233)

- **Expected block.** One sword was in the backpack. The Lady withheld the request option, and the existing sword stayed in the backpack. Component value 28 was preserved. [15.546 s · seed 158850747893753](../request-excalibur-runs.json#L4303)
- **Expected block.** One sword was equipped. The Lady withheld the request option, and the equipment stayed unchanged. Component value 28 was preserved. [16.247 s · seed 260290771717793](../request-excalibur-runs.json#L2576)
- **Expected block.** The fixture seeded one sword in the bank and none on the player. The Lady withheld the request option. Component value 28 was preserved. [16.839 s · seed 37232422341592](../request-excalibur-runs.json#L915)

### N01 · The first walk receives a client rejection

Start at `(2928, 3405, 0)` outside the lake approach tolerance. Intercept the first walk towards `(2928, 3406)` before forwarding it. The controller should use the current tile to finish reaching the Lady. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/AGENTS.md#L489) · [Suppressed approach walk](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L78) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/adapter.py#L734)

**Passed.** The fixture rejected the first walk. A later walk reached the Lady at `(2924, 3405, 0)`. The account completed the test dialogue and reloaded near the lake. [49.615 s · seed 13065201878640](../request-excalibur-runs.json#L1824)

### N02 · The first walk reports success with no movement

Start at `(2926, 3408, 0)` outside the lake approach tolerance. Intercept the first walk towards `(2926, 3407)` before forwarding it. The controller should use the current tile to finish reaching the Lady. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/AGENTS.md#L489) · [Suppressed approach walk](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L78) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/adapter.py#L734)

**Passed.** The first walk reported success while the player stayed put. A later walk reached the Lady at `(2924, 3405, 0)`. The account completed the test dialogue and reloaded near the lake. [27.229 s · seed 73672021553967](../request-excalibur-runs.json#L57)

### T01 · The Lady is temporarily unavailable

The server can reject an NPC interaction if the slot no longer resolves or the target leaves visibility. Withhold the first Talk-to and return `target_not_found`. The next attempt should reacquire the Lady by her NPC type. [NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/engine/src/network/game/client/handler/OpNpcHandler.ts#L22) · [Missing target](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L86)

**Passed.** The fixture withheld the first Talk-to for type 250 at index 5639. The subsequent Talk-to opened the expected scene and the test flag saved. [27.179 s · seed 192751396807830](../request-excalibur-runs.json#L490)

### D01 · The Excalibur choice expires before dispatch

A guarded click can become invalid between reading and acting on a page. Send the first request choice with the page ID `expired-excalibur-choice` and let the real guard evaluate it. [Guarded dialogue](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/sdk/index.ts#L1306) · [Expired page](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L94)

**Passed.** The guard returned `stale_dialog`. The controller used the valid sword choice once, heard the directions and verified the saved activation. [23.592 s · seed 246548364582256](../request-excalibur-runs.json#L4830)

### A01 · The guarded choice returns success without an effect

Intercept the first sword choice and report success without forwarding it. Intercept the second choice and return `client_rejected`. The actual menu should remain open so the controller can recover the current choice. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/AGENTS.md#L489) · [Injected choice results](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L100)

**Passed.** After the two intercepted responses, one valid sword choice reached the directions and committed the test. [27.968 s · seed 51621036354570](../request-excalibur-runs.json#L3457)

### R01 · The final Continue commits the test before the result times out

Forward Continue on the final page. Wait for the game to close that dialogue, then return a synthetic timeout. The controller should reconcile the new closed state after observing the directions. [Test activation in RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L39) · [Result withheld after the game effect](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L111)

**Passed.** The final Continue was sent at tick 32 and the game closed the scene at tick 34. The controller recorded that closure after the timeout. One Talk-to and one request choice were dispatched. [22.522 s · seed 108457960569947](../request-excalibur-runs.json#L1393)

### R02 · The initial choice and final closed frame arrive late

Hold incoming state for 1.4 seconds when the sword choice first appears and again when the final dialogue closes. The fixture fails movement or dialogue dispatch while a hold is active. [State timing recovery](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/docs/agents/quest-development.md#L42) · [State-frame holds](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/excalibur-faults.ts#L46)

**Passed.** The choice hold released 4 frames at tick 20. The closure hold released 4 frames at tick 42. The released closure frame confirmed the handoff, and reload verified the flag. [26.464 s · seed 65237016384803](../request-excalibur-runs.json#L4384)

### Q01 · Stop at activation of the Lady’s test

Exit the controller at the test handoff. Require that event to be the final controller audit event and reload to verify the saved test beside the lake. [Stage boundary stop](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af33f7bb64a000561e99bdd749d52ff8a674e25f/control/bench/projects/merlins-crystal/adapter.py#L734)

**Passed.** The planned stop exited with code 75 at tick 34. The save reloaded at the same lake tile with the test started and journal stage 4. [22.487 s · seed 71239176892413](../request-excalibur-runs.json#L3909)

## Failures and verification

The gameplay gate recorded no failures. The sword ownership cases stopped as expected and are recorded separately. [Run JSON](../request-excalibur-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck returned the same 32 diagnostics on the published baseline and the Excalibur candidate. [Check results](../request-excalibur-runs.json)
