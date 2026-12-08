# Merlin’s Crystal · Sir Mordred fight

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence) · [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) · [Reports grouped by test](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/test-reports/README.md)

Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. [Checkpoint contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json)

## Gate result

**13/13 fresh passes, 1 expected block, 0 failures.** Candidate [`51b246e`](https://github.com/notdiogenes/rs-sdk/commit/51b246e933af1a95bf836990c1189855c0f6e317), campaign seed `258714262311066`. All thirteen passing fixtures reloaded with journal stage 4. The expected starter block reloaded with journal stage 3. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json)

## Tests and results

### Clean controls · Complete the fight and get the instructions

The controls start at `(2769, 3403, 2)` and `(2769, 3404, 2)` with the combat loadout. The game advances journal stage 3 when the player asks Morgan how to free Merlin and receives the instructions. The fixture requires verified damage to Mordred, the rescue and closing choices, and a saved journal stage 4. [Morgan’s in-game dialogue](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/sir_mordred.rs2#L18) · [Fight and journal checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L324)

**Passed (2/2).** Both accounts chose “Tell me how to untrap Merlin and I might.” and “OK I will go do all that.” They reloaded at `(2768, 3403, 2)` with journal stage 4. [Fixture 49612120810862 · 72.005 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L53) · [Fixture 172495907868239 · 83.15 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L205)

### N01 · The first Attack is rejected from the alternate starting tile

Start at `(2769, 3404, 2)` and return `client_rejected` for the first Attack on Mordred, NPC 247, without dispatching it. A failed send should leave the scripted fight in progress so the controller can reassess the target and verify damage on a later attack. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Rejected attack](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L90) · [Verified damage check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L324)

**Passed.** The controller recovered from the rejection, registered damage, and completed one Morgan offer. The handoff was at tick 221 and reloaded with journal stage 4. [Fixture 243250563179813 · 101.319 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L999)

### N02 · Attack returns success before any damage can occur

A successful dispatch result can reach the caller even when no game effect follows. The fixture returns success for the first Attack on NPC 247 without sending it. The controller should keep checking for damage and the actual Morgan handoff before counting progress. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Suppressed attack](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L96) · [Fight proof](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L324)

**Passed.** Later attack dispatches produced verified damage. One Morgan offer advanced the journal to stage 4 and the save reloaded at `(2769, 3403, 2)`. [Fixture 167663246392965 · 85.266 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L108)

### T01 · Mordred is missing from the world-state feed

A target can disappear from observed state while the controller is selecting it. The fixture filters NPC 247 out of delivered state for two seconds before the fight. It fails if the controller dispatches an attack before the target is visible again. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Target filter and guard](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L38)

**Passed.** Mordred was first hidden at tick 13 and visible again at tick 17. Attacking then produced verified damage, one Morgan offer, and a saved journal stage 4. [Fixture 148480935010278 · 79.891 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L664)

### I02 · A carried weapon is available when the weapon slot is empty

The fixture removes the equipped adamant mace and leaves a steel mace, item 1424, in the backpack. This checks the supported replacement path when the player has a usable weapon carried but unequipped. The controller should equip that exact item before damage is required. [Bench test contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/fleet-desk-bench-suite.md#L28) · [Backup weapon fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2565) · [Equipment prerequisite](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L273)

**Passed.** Item 1424 was equipped. The controller defeated Mordred and completed Morgan’s dialogue. The account reloaded at `(2768, 3403, 2)` with journal stage 4. [Fixture 256873227822929 · 63.076 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L929)

### A01 · A no-effect Attack is followed by a rejected Attack

The fixture simulates two ways a combat command can leave health unchanged. It returns success for the first Attack without forwarding it, then returns `client_rejected` for the second without forwarding it. The test requires verified damage and Morgan’s instructions after the fixture releases normal dispatch. [SDK action behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/AGENTS.md#L487) · [Both attack responses](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L90) · [Damage and offer checks](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L324)

**Passed.** The controller continued through both failures, dealt verified damage on a real Attack, and recorded one Morgan offer. The save reloaded with journal stage 4. [Fixture 265355528806598 · 76.721 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L260)

### D01 · Morgan’s offer is delayed in the client feed

A late dialogue page requires the controller to wait for the actual options. The fixture holds the world-state messages for 1.6 seconds as Morgan’s offer opens and rejects any Attack or choice sent during the hold. The expected recovery is to read the first fresh offer and choose the rescue instructions. [Guarded dialogue behavior](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/sdk/index.ts#L1298) · [Morgan state hold](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L50)

**Passed.** Four frames were held between ticks 86 and 91. The real offer was visible when state returned. The controller selected the two intended choices once and reloaded with journal stage 4. [Fixture 196861932170213 · 61.463 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1290)

### D01 · The first offer ends without the rescue instructions

The game lets a player select “Ok then.”, end the offer, and leave the journal at stage 3. The fixture swaps the first intended rescue click for that real choice by changing the option and guarded component. The controller should verify the unchanged journal, back away to release Mordred’s facing state, and finish a second offer. [Morgan’s in-game dialogue](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/server/content/scripts/quests/quest_arthur/scripts/sir_mordred.rs2#L18) · [Alternate choice injection](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L105) · [Release Mordred and retry](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L302)

**Passed.** The first offer ended without a journal advance. The controller stepped back to `(2767, 3400)` on the room floor, fought again, and chose the instructions on offer two. Journal stage 4 reloaded at `(2769, 3403, 2)`. [Fixture 137611480922013 · 127.952 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L455)

### R01 · The journal has advanced before its action result returns

The journal is the durable effect of Morgan’s instructions. After the intended dialogue choice, the fixture forwards the click on journal component 7368, waits for the journal 4 text, then waits three more ticks before returning the real result. The controller should finish once the new journal state is established without repeating Morgan’s offer. [SDK action timeout](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/sdk/index.ts#L1118) · [Delayed journal response](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L120) · [Journal proof](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L382)

**Passed.** The fixture observed journal stage 4 at tick 123 and released the response at tick 126. The handoff at tick 128 recorded one Morgan offer and the save reloaded at stage 4. [Fixture 31564957829218 · 60.356 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L779)

### R02 · State pauses before combat and during Morgan’s offer

The fixture holds updates for 1.6 seconds once before the fight and a second time when the offer appears. It fails if the controller dispatches an Attack or dialogue choice during either hold. This models a stall in observations at the two points where stale state could produce a wrong command. [State and restart cases](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/quest-development.md#L39) · [Two state holds and dispatch guard](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/fight-faults.ts#L33)

**Passed.** The before-fight feed advanced from tick 12 to 17 and the offer feed from tick 116 to 122. On fresh state the controller completed one Morgan offer. The account reloaded at `(2769, 3402, 2)` with journal stage 4. [Fixture 34263754864293 · 72.624 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L541)

### C01 · Heal at low Hitpoints before the first Attack

Enter Mordred’s room with 12 of 45 Hitpoints and food in the backpack. This models a low-health arrival where the controller should verify that a meal restored health before attempting combat. [Low-health fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2585) · [Heal before the fight](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/tasks/quests/merlins-crystal.ts#L317)

**Passed.** Item 379 healed the player from 12 to 24 Hitpoints before Attack. The fight and Morgan dialogue then produced a save with journal stage 4. [Fixture 188110778191670 · 88.14 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L379)

### C01 · Stop before combat when the starter loadout is unsafe

Enter with 10 maximum Hitpoints, empty food inventory and empty worn slots. This tests the prerequisite guard for an account that cannot use the supported fight setup. The expected result is a named block before any Attack and preservation of life and journal. [Starter fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/suite.json#L2594) · [Block assertions](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L310)

**Expected block.** The controller reported the Hitpoints and food prerequisites at tick 13 with zero Attack dispatches. The player remained at `(2769, 3403, 2)` with 10 Hitpoints and reloaded with journal stage 3. [Fixture 196925799791867 · 17.106 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L1094)

### Q01 · Stop as soon as journal stage 4 is observed

End the controller at the first verified Morgan handoff, then save and reload. This exercises an interruption directly after the journal change. The saved stage and location should match what the controller observed. [Bench test contract](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/docs/agents/fleet-desk-bench-suite.md#L28) · [Handoff stop fixture](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/boundary.ts#L6) · [Fight reload check](https://github.com/notdiogenes/rs-sdk/blob/9deeb1d42b9c0459de57f1628786ee26982e66ac/control/bench/projects/merlins-crystal/adapter.py#L612)

**Passed.** The boundary stopped the controller at tick 145. The account reloaded at `(2769, 3403, 2)` with journal stage 4. [Fixture 196954831460748 · 68.149 s](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L859)

## Earlier failures and retests

- The earlier declined-offer `D01` run timed out after the first offer. The controller now steps back to let Mordred’s facing state clear. The retest recorded the step back, both offers, and journal stage 4. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence) · [D01 retest](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L455)
- The earlier `N01` run exited because the fight exceeded its action budget. The revised controller allows a longer bounded fight. The retest completed the verified fight and dialogue after the injected rejection. [Run JSON](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) · [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-mordred-fight-evidence) · [N01 retest](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json#L999)

| Earlier candidate | Campaign seed | Passes | Expected blocks | Failures | Fresh passes | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `d13f12c` | `154451329727138` | 11 | 1 | 2 | 0 | [Archived result](https://github.com/notdiogenes/rs-sdk/blob/3f52286924fba7e2aca11764f504596de2023b9e/control/bench/projects/merlins-crystal/spare-mordred-runs.json) |
