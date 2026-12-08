# Merlin’s Crystal · Freeing Merlin

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#freeing-merlin-evidence) · [Run JSON](../free-merlin-runs.json) · [Reports by test](../test-reports/README.md)

The controller reaches crystal 62 at `(2767, 3493, 2)`, uses Excalibur 35, finishes Merlin’s dialogue, and verifies journal stage 6. [Crystal RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L239) · [Journal stage 6](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L80) · [Camelot ladders and crystal](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/maps/m43_54.jm2#L7994)

## Gate result

**19/19 fresh passes, 0 failures, 0 expected blocks.** Each character reloaded in the crystal room with journal stage 6, component bits 0, and the same quest points. Candidate `af1830d` and campaign seed `52542999229716`. [Run JSON](../free-merlin-runs.json)

Elapsed time includes starting the local world, running the controller, and reloading after the checkpoint.

## Tests and results

### Clean controls · Reach the crystal and resume the saved release

Seed the journal before the crystal use at three starting positions. Also seed a journal 6 save in the crystal room to check whether a restart reads the existing result. [Camelot ladders and crystal](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/maps/m43_54.jm2#L7994) · [Crystal RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L239) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** Started on the crystal floor. One sword use shattered the crystal and four Continue actions closed Merlin’s dialogue. Reloaded at `(2767, 3492, 2)`. [24.275 s · seed 275170152193681](../free-merlin-runs.json#L3260)

**Passed.** Started one floor below the chamber and climbed the upper ladder before the single shatter. Reloaded at `(2767, 3492, 2)`. [24.991 s · seed 74722435424800](../free-merlin-runs.json#L13674)

**Passed.** Started at the prior handoff at `(2778, 3515, 0)`. Verified both ladder landings and one crystal use. Reloaded at `(2767, 3492, 2)`. [48.020 s · seed 160113242549282](../free-merlin-runs.json#L11082)

**Passed.** Read the saved journal 6 entry and completed the handoff with zero ladder or sword operations. Reloaded at `(2767, 3492, 2)`. [20.455 s · seed 242510318698597](../free-merlin-runs.json#L1189)

### N01 · The upper-ladder operation is rejected

Return `client_rejected` before the first upper-ladder operation can reach the game. The client can reject an interaction when its path or target checks fail. Check that the controller reads the floor and uses a verified alternate approach. [Camelot ladders and crystal](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/maps/m43_54.jm2#L7994) · [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/AGENTS.md#L489) · [Intercepted ladder operation](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L90)

**Passed.** The first attempt came from `(2767, 3492, 1)`. The retry climbed from `(2768, 3491, 1)` and landed at `(2768, 3491, 2)` before the crystal use. Reloaded at `(2767, 3492, 2)`. [28.056 s · seed 135533376028358](../free-merlin-runs.json#L12290)

### N02 · The upper-ladder operation reports success with no movement

Return success for the first upper-ladder request while withholding it from the game. The SDK’s dispatch result can report success without a resulting climb. Check that the controller reads the floor and uses a verified alternate approach. [Camelot ladders and crystal](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/maps/m43_54.jm2#L7994) · [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/AGENTS.md#L489) · [Intercepted ladder operation](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L90)

**Passed.** The first attempt came from `(2767, 3492, 1)`. The retry climbed from `(2768, 3491, 1)` and landed at `(2768, 3491, 2)` before the crystal use. Reloaded at `(2767, 3492, 2)`. [29.256 s · seed 133951521678910](../free-merlin-runs.json#L6444)

### T01 · The first location scan omits the crystal

Remove crystal 62 from the first SDK scan that sees it on plane 2. The object stays in the local game. A fresh scan should reacquire the same object before the controller uses the sword. [Filtered location scan](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L46) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** The scan omitted the object at `(2767, 3492, 2)`. The controller moved to `(2768, 3492, 2)`, reacquired crystal 62 and sent one sword operation. Reloaded at `(2768, 3492, 2)`. [25.497 s · seed 94132005650645](../free-merlin-runs.json#L7583)

### I01 · Backpack boundary

Fill the backpack to 26, 27, or 28 occupied slots. The game keeps Excalibur after the shatter. Check that each occupied slot survives once Merlin is free. [Crystal RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L239) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** Started and finished with 26 occupied slots and the same item counts. Reloaded at `(2767, 3492, 2)`. [22.710 s · seed 36373919003256](../free-merlin-runs.json#L10090)

**Passed.** Started and finished with 27 occupied slots and the same item counts. Reloaded at `(2767, 3492, 2)`. [23.211 s · seed 207375561162578](../free-merlin-runs.json#L1282)

**Passed.** Started and finished with 28 occupied slots and the same item counts. Reloaded at `(2767, 3492, 2)`. [21.738 s · seed 3250886063225](../free-merlin-runs.json#L8071)

### I02 · Excalibur is absent from the backpack

Seed the sword in the bank or the equipment slot to check that the controller reuses the owned item. For a sword missing from all containers, repeat the Lady’s test. At journal stage 5 her quest branch still asks for the test. [Sword recovery](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/tasks/quests/merlins-crystal.ts#L1078) · [Lady’s pre-release test](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2#L20) · [Bread exchange](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L35)

**Passed.** Withdrew one Excalibur from the bank before using the sword. The ritual items remained in the backpack. Reloaded at `(2767, 3492, 2)`. [57.943 s · seed 114053076119986](../free-merlin-runs.json#L12927)

**Passed.** Removed Excalibur from equipment slot 3 and used that same sword from the backpack. Reloaded at `(2767, 3492, 2)`. [23.967 s · seed 223830708225536](../free-merlin-runs.json#L11740)

**Passed.** Banked one cabbage (item 1965), moved Excalibur into the open slot and retained every other item. Reloaded at `(2767, 3492, 2)`. [75.327 s · seed 79420052712822](../free-merlin-runs.json#L3724)

**Passed.** Bought one loaf from the Baker for 12 coins, refreshed the Lady’s test, and traded the bread for one Excalibur. The replacement sword shattered the crystal. Reloaded at `(2767, 3492, 2)`. [204.464 s · seed 174875155860176](../free-merlin-runs.json#L2297)

### D01 · Merlin’s first page is delayed and its first Continue goes stale

Hold the first real Merlin page for 1.4 seconds, then send the first Continue with an expired page ID. A changed dialogue can invalidate a click based on a prior read. Check that the current page can still be continued. [Page hold and stale guard](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L114) · [Crystal RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L239)

**Passed.** The hold released 4 frames at tick 19. The game-facing client rejected the expired guard as `stale_dialog`. Four valid Continue actions closed the scene. Reloaded at `(2767, 3492, 2)`. [27.639 s · seed 148597394328759](../free-merlin-runs.json#L676)

### A01 · The sword operation is acknowledged and then rejected

Acknowledge the first item-on-location request without forwarding it. Return `client_rejected` for the second. The journal and the crystal should remain unchanged until a request actually reaches the game. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/AGENTS.md#L489) · [Intercepted sword operations](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L96) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** The controller tried from `(2767, 3492, 2)`, read the journal again, tried from `(2768, 3492, 2)`, and sent its only real operation from `(2767, 3492, 2)`. Reloaded at `(2767, 3492, 2)`. [36.840 s · seed 52792892524181](../free-merlin-runs.json#L63)

### R01 · The crystal shatters before the action response times out

Forward the actual item-on-crystal request and wait for Merlin’s first thank-you page. Return a synthetic timeout once the shatter is visible. RuneScript sets journal 6 before the page. The controller should finish the scene based on the observed game state. [Crystal RuneScript](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L239) · [Committed release before the timeout](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L105)

**Passed.** Use was sent at tick 12. Merlin’s page was observed at tick 14, before the fixture returned the timeout. The controller closed the dialogue with one crystal use. Reloaded at `(2767, 3492, 2)`. [22.636 s · seed 265637997721980](../free-merlin-runs.json#L7080)

### R02 · State pauses before use and on Merlin’s opening page

Hold SDK frames for 1.4 seconds after the crystal scan and again at the first visible Merlin page. Reject any movement, climb, sword use, or dialogue operation during either hold. Wait for fresh state before acting at both boundaries. [Dispatch guard and held state](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/crystal-faults.ts#L82) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** The sword hold released 3 frames at tick 15. The dialogue hold released 4 frames at tick 21. No action occurred during either hold. Reloaded at `(2767, 3492, 2)`. [25.829 s · seed 86061429072192](../free-merlin-runs.json#L9109)

### Q01 · Stop at the journal 6 handoff

Run the normal controller until it emits the verified release checkpoint. Check the stopped process and the save after the world restarts. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/af1830dc491fca169bb9785206a79b29bb76660e/control/bench/projects/merlins-crystal/adapter.py#L1032)

**Passed.** The controller stopped with exit 75 at tick 29. The handoff was its last audit event and the save retained zero quest points. Reloaded at `(2767, 3492, 2)`. [22.751 s · seed 233407267013390](../free-merlin-runs.json#L9625)

## Earlier attempts and verification

| Earlier case | Observed result | Evidence |
| --- | --- | --- |
| `from-thrantax-handoff` | Both climbs and the shatter completed live. The copied checkpoint had the same checksum as the starting journal 5 file. The passing gate shuts the world down gracefully before reading the save. | [Failed attempt](../free-merlin-runs.json#L14556) |
| `t01-free-merlin` | The old alternate tile `(2768, 3493, 2)` was blocked. The controller finished from the primary tile and failed the required alternate proof. | [Failed attempt](../free-merlin-runs.json#L17199) |
| `a01-free-merlin` | The blocked tile `(2768, 3493, 2)` used up two retries, so the controller ran out of attempts before it could send the real sword action. | [Failed attempt](../free-merlin-runs.json#L18022) |
| `n01-free-merlin` | A local port was occupied before the fixture could seed a character. | [Failed attempt](../free-merlin-runs.json#L18884) |

The SDK reached `(2768, 3492, 2)` during the blocked-tile run. That tile supplied the verified recovery in the passing campaign. [Fresh T01](../free-merlin-runs.json#L7583) · [Fresh A01](../free-merlin-runs.json#L63)

The successful diagnostic replays received zero fresh gate credit. [clean-mapped](../free-merlin-runs.json#L14290) · [clean-alternate](../free-merlin-runs.json#L14425) · [lost-sword](../free-merlin-runs.json#L15022)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 32 diagnostics for the baseline and the release candidate. [Check results](../free-merlin-runs.json)
