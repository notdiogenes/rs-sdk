# Merlin’s Crystal · Speaking to Sir Gawain

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#sir-gawain-evidence) · [Run JSON](../gawain-runs.json) · [Reports by test](../test-reports/README.md)

Start at journal stage 1 in Camelot. Ask Sir Gawain who trapped Merlin and use his thank-you option after he describes Morgan Le Faye and Sir Mordred. The bench stops after the controller reads journal stage 2 and closes the scene. [Sir Gawain’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/areas/area_camelot/scripts/sir_gawain.rs2#L40) · [Stage 2 journal text](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L19) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

## Gate result

**10/10 fresh passes, 0 failures, 0 expected blocks.** Each account reloaded at journal stage 2 with unchanged inventory, equipment, and quest points. Candidate `c530451` and campaign seed `195917014851193`. [Run JSON](../gawain-runs.json)

Elapsed time includes world startup, the controller run, and the saved checkpoint reload.

## Tests and results

### Clean controls · Ask Gawain from two court tiles

Seed separate journal 1 accounts on the mapped Gawain tile and one tile south. Check that each account asks who trapped Merlin, thanks Gawain, and reads the journal entry about the stronghold. [Sir Gawain’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/areas/area_camelot/scripts/sir_gawain.rs2#L40) · [Stage 2 journal text](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2#L19)

**Passed.** From `(2763, 3506, 0)`, one Talk-to opened the scene. The controller selected the inquiry and thank-you options, then closed the dialogue and read stage 2. Reloaded at `(2762, 3505, 0)`. [28.455 s · seed 273259575092900](../gawain-runs.json#L18166)

**Passed.** From `(2763, 3505, 0)`, one Talk-to opened the scene. The controller selected the inquiry and thank-you options, then closed the dialogue and read stage 2. Reloaded at `(2762, 3506, 0)`. [27.639 s · seed 154820083899137](../gawain-runs.json#L10562)

### N01 · The direct approach walk is rejected

Request movement from `(2763, 3505, 0)` to `(2763, 3506, 0)`. Return `client_rejected` before forwarding the first movement. Exercise the recovery after a client-side rejection. Require a verified approach before Talk-to. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/AGENTS.md#L489) · [Intercepted first movement](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L92) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** The planner sent 6 subsequent walk requests. The only Talk-to was sent from `(2763, 3506, 0)`. Reloaded at `(2762, 3505, 0)`. [37.634 s · seed 161630355621041](../gawain-runs.json#L6209)

### N02 · The approach walk reports success without moving the player

Request movement from `(2763, 3505, 0)` to `(2763, 3506, 0)`. Acknowledge the first walk while withholding it from the game. An SDK dispatch result can indicate success while the player remains on the same tile. Require a verified approach before Talk-to. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/AGENTS.md#L489) · [Intercepted first movement](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L92) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** The planner sent 6 subsequent walk requests. The only Talk-to was sent from `(2763, 3506, 0)`. Reloaded at `(2764, 3505, 0)`. [39.599 s · seed 122678262799573](../gawain-runs.json#L2127)

### T01 · Gawain is missing from the first NPC lookup

Omit Gawain from the first SDK lookup that sees him and restore the same actor on the next lookup. This checks whether the controller refreshes its target when the current observation omits him. [Filtered NPC lookup](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L41) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** The lookup omitted Gawain 240 at tick 12. The controller saw him again at tick 16 at index 4707 and opened one conversation. Reloaded at `(2764, 3505, 0)`. [28.525 s · seed 273257604837895](../gawain-runs.json#L14312)

### D01 · The inquiry menu arrives late and the first click goes stale

Hold the opening menu for 1.4 seconds. Modify the first inquiry click to use an expired page ID, exercising a guarded selection based on an older dialogue. [Menu hold and stale guard](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L100) · [Sir Gawain’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/areas/area_camelot/scripts/sir_gawain.rs2#L40)

**Passed.** The hold released 4 frames at tick 22. The expired guard returned `stale_dialog`. The controller sent one valid inquiry and used the follow-up thank-you option. Reloaded at `(2766, 3504, 0)`. [32.911 s · seed 281073242655707](../gawain-runs.json#L68)

### A01 · The same inquiry is acknowledged and then rejected

Report success on the first inquiry without sending it to the game. Return `client_rejected` on the second. The controller should keep checking the current menu until a real selection advances it. [SDK action results](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/AGENTS.md#L489) · [Intercepted inquiries](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L105) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** Responses at ticks 16 and 23 left the inquiry menu unchanged. The third selection at tick 25 was the only one forwarded. Reloaded at `(2762, 3506, 0)`. [32.326 s · seed 10166322137635](../gawain-runs.json#L8372)

### R01 · The follow-up menu appears before the Continue response times out

Forward Continue after the description of Sir Mordred’s stronghold. The game advances the journal before offering the follow-up choices. Return a synthetic timeout once those choices are visible. [Sir Gawain’s dialogue and journal advance](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/server/content/scripts/areas/area_camelot/scripts/sir_gawain.rs2#L40) · [Follow-up seen before timeout](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L117)

**Passed.** The Continue was sent at tick 26, and the follow-up menu appeared at tick 28. The controller selected the thank-you option once and read journal stage 2 after the conversation closed. Reloaded at `(2761, 3507, 0)`. [30.214 s · seed 64659980514341](../gawain-runs.json#L4290)

### R02 · State stalls on the inquiry and the follow-up menu

Hold SDK frames for 1.4 seconds at each dialogue menu. Reject movement, dialogue operations, or journal actions during either hold to verify the controller waits for fresh state. [State holds and dispatch checks](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/gawain-faults.ts#L83) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** The inquiry hold released 4 frames at tick 21. The follow-up hold released 4 frames at tick 35. No action was sent during either hold. Reloaded at `(2762, 3506, 0)`. [30.599 s · seed 15843893136125](../gawain-runs.json#L16235)

### Q01 · Stop at the verified Gawain boundary

Run the normal quest controller with the bench configured to stop on the Gawain handoff. Verify its last audit event and the saved journal after a local world restart. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/c530451c1d61c3b7b0e8737c12ad70546dfc2614/control/bench/projects/merlins-crystal/adapter.py#L1337)

**Passed.** The process stopped with exit 75 at tick 39. Gawain was the only Talk-to, and the save held journal stage 2. Reloaded at `(2762, 3505, 0)`. [27.319 s · seed 59922959868780](../gawain-runs.json#L12437)

## Earlier runs and verification

| Earlier fixture | Result | Evidence |
| --- | --- | --- |
| `clean-mapped` | Replay pass | [Fixture receipt](../gawain-runs.json#L20099) |

The earlier diagnostic campaigns contributed zero fresh gate credit. [Run JSON](../gawain-runs.json)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck produced the same 32 diagnostics on the baseline and Gawain candidate. [Check results](../gawain-runs.json)
