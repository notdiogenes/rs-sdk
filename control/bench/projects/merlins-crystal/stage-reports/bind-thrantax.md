# Merlin’s Crystal · Binding Thrantax

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#thrantax-binding-evidence) · [Run JSON](../bind-thrantax-runs.json) · [Reports by test](../test-reports/README.md)

Drop bat bones 530 in the Camelot symbol area while carrying the lit black candle and knowing the binding words. Match `Snarthon Candtrick Termanto` by text. At the handoff the player stands at `(2778, 3515, 0)`, the dialogue is closed, and the journal reads stage 5. [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

## Gate result

**19/19 fresh passes, 0 expected blocks, 0 failures.** Each save reloaded at the forced-step tile with journal stage 5 and the ritual items and Excalibur in the backpack. Candidate `ddaab77`, campaign seed `218574572028855`. [Run JSON](../bind-thrantax-runs.json)

## Tests and results

### Clean controls · Summon and resume

Use one save ready to summon and one already bound save at the same checkpoint. The fresh ritual and the resume should reach the same journal and position. [Ritual controller](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/tasks/quests/merlins-crystal.ts#L943) · [Correct binding branch](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L186)

- **Pass.** Summoned once, chose the learned phrase, and reloaded with Excalibur, the candle, and the bones intact. [26.942 s · seed 277810200959204](../bind-thrantax-runs.json#L11612)
- **Pass.** Read the journal 5 resume state and verified the saved tile without another drop or choice. [13.440 s · seed 273920670772894](../bind-thrantax-runs.json#L8441)

### N01 · The first bones drop is rejected

Start at `(2780, 3513, 0)`, walk to the symbol, and return `client_rejected` for the first requested drop. The SDK can reject an interaction during client-side checks. Require a verified symbol-area retry after reading fresh state. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/AGENTS.md#L489) · [Intercepted drop](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L111) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

**Passed.** The first response came from `(2780, 3515, 0)`. The action at `(2779, 3515, 0)` triggered the only summon and led to the verified journal 5 save. [29.101 s · seed 224627248339230](../bind-thrantax-runs.json#L6526)

### N02 · The first bones drop reports success without summoning

Return success for the first requested drop while withholding it from the game. The SDK documents that writing a packet can return success even when the server discards the action. Require a verified symbol-area retry after reading fresh state. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/AGENTS.md#L489) · [Intercepted drop](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L111) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

**Passed.** The first response came from `(2780, 3515, 0)`. The action at `(2779, 3515, 0)` triggered the only summon and led to the verified journal 5 save. [33.291 s · seed 37978334667944](../bind-thrantax-runs.json#L7701)

### T01 · Thrantax is missing from the client’s NPC list

Filter the spawned NPC type 238 out of the SDK’s published NPC list. The actual spirit and dialogue stay active in the game. The controller should use the live dialogue and journal to verify the ritual. [Filtered NPC observation](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L59) · [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

**Passed.** The fixture observed and hid the NPC. One summon and one valid choice advanced the journal and saved the checkpoint. [26.499 s · seed 208197676058851](../bind-thrantax-runs.json#L7267)

### I01 · Backpack capacity

The binding branch uses the lit candle and bat bones as prerequisites. Run the same action with 26, 27, and 28 occupied slots to check whether the ritual needs space or can proceed with a full pack. Compare exact item counts after reload. [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

- **Pass.** Completed the ritual with 26 occupied slots and preserved every inventory item. [26.442 s · seed 270221660768603](../bind-thrantax-runs.json#L2203)
- **Pass.** Completed the ritual with 27 occupied slots and preserved every inventory item. [26.141 s · seed 65710779212531](../bind-thrantax-runs.json#L10136)
- **Pass.** Completed the ritual with 28 occupied slots and preserved every inventory item. [26.432 s · seed 133933770863284](../bind-thrantax-runs.json#L3030)

### I02 · Missing ritual inputs

Remove either the lit candle, carried bones, or learned-words flag. Probe the corresponding recovery in game before allowing the first summon. [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Chaos altar inscription](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L142) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

- **Pass.** Used the tinderbox on the carried unlit black candle. The lit replacement was present before the only summon. [30.837 s · seed 133176143835120](../bind-thrantax-runs.json#L62)
- **Pass.** Withdrew one unit of bat bones from Seers’ Village bank and reached the symbol with it. [50.614 s · seed 247725867590831](../bind-thrantax-runs.json#L8530)
- **Pass.** Read the Chaos altar, confirmed the words in the journal, and spent the seeded teleport runes to return to Camelot. [45.760 s · seed 13670479389915](../bind-thrantax-runs.json#L5946)

### D01 · Delayed prompt in each of the three menu orders

The game script has three orders of the binding choices. The fixture presents each order in the SDK’s option list, retaining the game’s actual component IDs and indices. It holds the first prompt for 1.4 seconds and sends an expired page ID for the first correct click. A changed dialogue can invalidate an earlier click. The controller should reread the prompt and match the current text in every order. [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Menu orders and guards](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L10)

- **Pass.** Matched the correct phrase in the first displayed position after the stale-page rejection. The hold released 4 state frames at tick 26. The guarded game action used option index 2. [31.426 s · seed 72423103682737](../bind-thrantax-runs.json#L648)
- **Pass.** Matched the correct phrase in the second displayed position after the stale-page rejection. The hold released 4 state frames at tick 25. The guarded game action used option index 1. [27.936 s · seed 182999830852068](../bind-thrantax-runs.json#L10981)
- **Pass.** Matched the correct phrase in the third displayed position after the stale-page rejection. The hold released 4 state frames at tick 25. The guarded game action used option index 3. [28.449 s · seed 206049118014113](../bind-thrantax-runs.json#L9092)

### A01 · The correct choice is acknowledged and then rejected

Intercept two attempts to select the exact phrase. Return success on the first interception and `client_rejected` on the second, leaving the current game menu in place. This exercises an accepted SDK result with no game effect followed by an explicit rejection. [SDK dispatch semantics](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/AGENTS.md#L489) · [Intercepted choices](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L128)

**Passed.** The next valid click dispatched the correct phrase once. One summon led to the journal 5 save. [31.710 s · seed 118206928289761](../bind-thrantax-runs.json#L3891)

### R01 · The binding commits before the result times out

Forward Continue after the second roar. The game sets the quest state before showing Thrantax’s completion page. Return a synthetic timeout after that page appears to exercise a committed action with a missing receipt. The controller should recognize the page and finish the dialogue without another summon. [Correct binding branch](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L186) · [Result withheld after completion](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L146)

**Passed.** The Continue was issued at tick 35, and the completion page was observed at tick 37. The controller closed the scene and verified journal stage 5 with one summon. [28.245 s · seed 180129104538104](../bind-thrantax-runs.json#L1745)

### R02 · State stalls before the drop and after the forced step

Hold incoming state for 1.4 seconds before dropping the bones and again when the first frame places the player west of the symbol. Reject movement, ritual drops, or dialogue clicks during either hold. The controller should wait for fresh state at both points so a delayed view cannot trigger a stale action. [Stale-state recovery](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/docs/agents/quest-development.md#L42) · [Frame holds](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L76)

**Passed.** The drop hold released 3 frames at tick 15. The forced-step hold released 4 frames at tick 23. The resumed state led to the single verified binding. [30.994 s · seed 272458618734304](../bind-thrantax-runs.json#L1279)

### C01 · A wrong choice consumes a candle and makes Thrantax hostile

Forward one of the game’s actual wrong options on the first guarded selection. The game consumes the lit candle and makes Thrantax hostile on that branch. Seed a spare unlit candle and tinderbox to check that the controller can leave combat and restore the missing ritual item. [Ritual and quest result](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L150) · [Wrong option dispatch](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/thrantax-faults.ts#L136) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

**Passed.** The first summon used the decoy `Snarthtrick Candanto Termon`. The lit candle count fell from 1 to 0. The player withdrew to `(2768, 3515, 0)` at 42 Hitpoints, and the journal still read 4. The controller waited outside the symbol area, lit the spare, and bound Thrantax on the second summon. [75.682 s · seed 53262139415114](../bind-thrantax-runs.json#L4675)

### Q01 · Stop at the journal 5 handoff

Stop the controller on the verified binding event. Require that event to be the final audit record and verify the save after reloading. [Stage boundary](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Stage assertions](https://github.com/notdiogenes/rs-sdk/blob/ddaab7703d0a482ad9bf83d6af3a0194fa6c77b1/control/bench/projects/merlins-crystal/adapter.py#L923)

**Passed.** The controller exited with code 75 at tick 42. The account reloaded at `(2778, 3515, 0)` in journal stage 5. [25.554 s · seed 54453850620247](../bind-thrantax-runs.json#L9723)

## Earlier runs and code checks

The controller probe reloaded at journal stage 5 with the ritual items and Excalibur. It ran before the full fault suite and contributed zero fresh passes. [Probe receipt](../bind-thrantax-runs.json#L12074)

All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 32 diagnostics in the baseline and the binding candidate. [Check results](../bind-thrantax-runs.json)
