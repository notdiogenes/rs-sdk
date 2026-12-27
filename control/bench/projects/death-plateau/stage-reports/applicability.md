# Death Plateau scenario review

**Proposal for the eight active cohorts.** Each table cell below is a proposed stimulus and its required observation. These are open tests except where linked results record a particular variant. The [manifest](../suite.json), [receipt inventory](pending.md) and [reported diagnostics](../test-reports/README.md) remain separate. Use the [scenario contract](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios), [quest gate](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results) and [source behavior rules](../../../../../docs/agents/script-project.md#specify-and-test-item-fallbacks). A tested variant cannot discharge an unobserved one.

## Common conditions

- **H01 and H02 require a task owner transition.** Each [local entry](../adapter.py) starts on a fresh client. The four [in-process pairs](../stages.py) continue the original quest with no task switch at their internal boundary. An in-pair owner change is therefore inapplicable. At a real Fleet Desk launch into any of the eight cohorts, retain the separate handoff checks below. The current manifest exclusions cover only the direct isolated client. The [suite contract](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios) requires an actual switch to establish those behaviors.
- **S01 is inapplicable to each of these eight entries.** The [catalog](../../../../dashboard-task-catalog.ts) declares a once-only quest. The [controller](../../../../tasks/quests/death-plateau.ts) has no configured batch target or repeat cycle. Feeding ten trout and ten loaves to Tenzing is a one-time journal exchange. Check its exact debit under I02 and Q01. Training and other repeatable providers have their own finish rules.
- **V01 is a worker revision boundary.** The isolated [runner](../../../script-project/local_game.py) starts the pinned client directly. None of these steps installs a revision during the quest. A deployment test still needs to remove and restore a required runtime dependency in a disposable worker copy. Use a route requiring [navigation data](../../../../../sdk/navgrid/README.md). Require the missing-asset diagnosis before gameplay, then the first verified stage after restoring the pinned data. Check the real worker ownership and asset paths separately before claiming Fleet Desk integration.
- **For H01, H02 and V01 at launch**, use the corresponding starting stage in the following table. For H01 first stop a production menu on a full pack, compare the fresh-login control, preserve the named stock and require no inherited recipe selection. For H02 release one previous task result after replacement, prove one owner, no late changes and no false completion. Complete both named effects for a pair. [Launch rules](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios) · [Entry states](../suite.json)

| Starting stage and affected cohorts | Stock to protect | First observation |
| --- | --- | --- |
| Supplies, supplies–path | Iron, trout, bread and reserved purse | Denulth acceptance or exact kit at the active supply entry |
| Path, path–equipment, path–report | Food, boots, proof, and combination if unlocked | First outstanding Saba, smith, Tenzing or scout milestone |
| Equipment, equipment–report | Map, drinks, coins, IOU or combination | Next recorded guard, wager, puzzle or door state |
| Report | Remaining documents and reward space | Outstanding request or exactly one completion |

## How to read the proposed cases

The [persistent fields](../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant) use equipment progress, path progress and wager or delivery flags. Below, 10/4 means equipment 10 and path 4. Preserve the complete flags at each checkpoint. The [save reader](../chain.py) checks the accepted purse and the settled roll. Do not set the destination milestone in advance. For pairs observe both milestones in order on one invocation, including journal, inventory, position and interface at the transition. [Stage checks](../stages.py) · [Pair rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

Use the following variants wherever the corresponding case appears below.

- **N01** forces the direct route to fail before the supported transition. **N02** accepts one movement with no landing, then releases it. Require the right plane and side, no premature credit and a refreshed decision. **T01** removes or moves the current target and restores it. Verify target identity and reachability on reacquisition. For shared spawns also exercise another account winning the pickup. [Navigation and contention](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios)
- **I01** varies free slots over zero, one short, exact and one extra for the actual operation. Include mixed clutter, protected items, stackable inputs and all-protected packs. Verify the complete retained and banked inventory. An all-protected pack that cannot free a required slot needs its specific lossless refusal. When consuming the documents frees enough space the reward must succeed. **I02** requires separate representative sources, bank first, absent stock, short fill and recovery through the affected milestone. [Backpack results](../test-reports/I01.md) · [Item contracts](../items.md)
- **D01** changes or holds a page after it is read and then restores the intended page. Require no selection from the old options. **A01** needs separate accepted-without-effect and rejected requests, unchanged initial progress and actual recovery. A server refusal and a [negative SDK result](../../../../tasks/quests/death-plateau-stones.test.ts) are different observations. [Dialogue contract](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios)
- **R01** commits the effect, withholds its observation and stops before the local checkpoint. Restart from that state and compare deltas. **R02** freezes observations before dispatch and again mid-handoff in separate cases. Test reattachment and restart from the saved game separately. Require no stale clicks, fresh advancing ticks and reconciliation. For a pair, cuts before the pair or just after its second effect can accompany an uninterrupted pair. A cut between effects proves a restart only. [Restart and pair rules](../../../../../docs/agents/script-project.md#make-a-cohort-runnable)
- **C01** requires a death in flight, then two deaths at that same checkpoint in one invocation. Cover partial loss, whole carried and worn stock with replacements stored, and empty-bank recovery in separate cases. Capture life IDs, fresh living ticks, zero dead dispatch, loss, retained items, source, handoff and no duplicate debit. Use C01 and I02 together when required items are lost. Keep these separate from intentional blocks and restarts. The quest has no partner role. [Recovery rules](../../../../../docs/agents/script-project.md#test-death-and-catastrophic-loss) · [Life handler](../../../../tasks/quests/recover-life.ts)
- **Q01** verifies each reachable progression edge, including resumptions and an interrupted irreversible change. At completion check one point, one steel claws reward, Attack gain, closed interfaces, actual reload and separate same-account rerun. [Quest rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results) · [Rerun proof](../test-reports/Q01.md)

## Supplies

Start before Denulth or resume before preparing Tenzing's kit. Stop on the observed kit, before route action. [Controller](../../../../tasks/quests/death-plateau.ts) · [Opening](../test-reports/clean.md#earliest-stocked-entries) · [Supply entries](../supply/suite.json)

| Tests | Required case |
| --- | --- |
| N01, N02 | Start upstairs in Harold's room and force the inn exit. Suppress one accepted stair landing, release and verify ground floor before Denulth. |
| T01 | Exhaust a rod shop temporarily or contest a chicken or fishing spot. Verify a refreshed source before counting a rod, feathers or catch. |
| I01 | Use the [four-slot Catherby matrix](../test-reports/I01.md). Also test the final two-slot reserve after food preparation. |
| I02 | Start with empty or partial storage. Isolate bread, trout, raw fish, rod, feathers and iron, train missing skills before the dependent action, and verify purchases, consumption and ten of each food with one bar or spiked boots. |
| D01 | Replace the offer to find a path after Denulth presents the choice. Accept only the intended response and observe a single opening. |
| A01 | Suppress one bank withdrawal, then separately reject it. Verify one item removed from bank and added to the kit. |
| R01, R02 | Cut after a charged purchase before observing the item. Freeze before withdrawal and during the debit. Confirm no second payment or over-withdrawal. |
| C01 | Interrupt the tackle purchase or catch and lose the tools and food. Verify re-equipping or rebuilding only outstanding kit. |
| Q01 | Exercise unopened, after acceptance, after Saba and resumed partial kit. Require no second acceptance, correct journal, purse and free slots. |

## Path

Use the [Saba route](../chain.py), [hut transitions](../../../../tasks/quests/burthorpe-quest.ts), [smith](../../../../../server/content/scripts/quests/quest_death/scripts/death_smithy.rs2) and [Tenzing trades](../../../../../server/content/scripts/quests/quest_death/scripts/death_sherpa.rs2).

| Tests | Required case |
| --- | --- |
| N01, N02 | Start inside Saba's cave or beyond the hut gate. Accept one failed gate crossing, then verify side and scout trigger before the route journal advances. |
| T01 | Move Dunstan after targeting. Reconfirm him at a reachable tile and observe the correct exchange. |
| I01 | Fill the pack around receiving climbing boots and the certificate, including worn boots requiring an inventory slot. Verify reserve or exact protection. |
| I02 | Isolate lost certificate, lost climbing boots, both lost, stored or worn boots, already-spiked boots and the post-trade missing map. Verify one bar, one certificate and one pair exchanged only when due. |
| D01 | Substitute an unexpected knock page for the Tenzing agreement. Verify entry before accepting the intended choice. |
| A01 | Accept a smith interaction without effect and separately reject it. Require the original items intact before one successful exchange. |
| R01, R02 | Commit the certificate hand-in before observation. Freeze before speaking and during the exchange. Resume at the real 10/4 or 10/5 state without a second certificate or bar debit. |
| C01 | Kill during the smith trip with certificate outstanding. Recover from surviving proof, storage or fresh issuance. Test loss after the certificate is consumed separately. |
| Q01 | Seed the outstanding path values 0 through 7 separately. Observe Saba, agreement, certificate, smith, food, map and scout in order as applicable. Require map and route confirmation at 8. |

## Equipment

Use the [guard script](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2), [controller](../../../../tasks/quests/death-plateau.ts), [puzzle](../../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2) and [placement fault](../test-reports/A01.md).

| Tests | Required case |
| --- | --- |
| N01, N02 | Enter behind the inn door or above the castle. Withhold one accepted stair or door landing and verify ground-floor or upstairs position as appropriate. |
| T01 | Remove one uncollected stone, let a second account take it and wait for respawn. Verify the exact stone and mechanism after reacquisition. |
| I01 | Test free slots around the IOU and one stone pickup, including a reserved map and full protected backpack. |
| I02 | Restore missing ale and special through their supported sources, refill coins, replace lost IOU or combination from bank and Harold separately, and resume a partial puzzle. |
| D01 | Swap Harold's drink and wager menu after observation. Verify no stake or second drink on the wrong page. |
| A01 | Keep accepted-miss and refusal at the first mechanism. Also suppress a roll request and observe the real settlement before another stake. |
| R01, R02 | Commit a stake or IOU before withholding state. Freeze before submission and while dice are resolving. Reconcile purse and journal before reusing any menu. |
| C01 | Interrupt an outstanding wager or placement. Verify committed progress, original map recovery when requested and no duplicate charge, IOU or placement. |
| Q01 | Enter 10, 20, 30, 40, 50, 55 and 60 with path 8. Observe each guard transition, both drinks, actual wager, IOU read, five placements and unlocked door at 70. |

### Wager applicability

A normal completed roll after the special cannot lose by rolling lower. The [guard script](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2) sets `harold_verydrunk` on the special and tests a positive player roll with that flag **or** a higher score. Its displayed win or loss text uses the scores alone. Test actual coins, IOU and flags. Denulth [initializes 100 coins](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2). The [clean controller](../../../../tasks/quests/death-plateau.ts) stakes 101. Require 100 received once plus the IOU.

A zero player roll is a distinct path. Test a committed stake whose roll is interrupted before settlement. Confirm the queued calculation actually debits the stake, then require a reconciled next wager. Do not claim a loss from a suppressed click without seeing the debit. A sober contest is outside this controller's normal wager branch because it first serves the special. [Dice queue](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2) · [Flag layout](../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant)

## Report

Use [Denulth](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2), [document resolution](../../../../tasks/quests/death-plateau.ts), [the interrupted grant](../test-reports/R01.md) and [full pack replay](../test-reports/I01.md#report).

| Tests | Required case |
| --- | --- |
| N01, N02 | Enter upstairs at Harold or inside Tenzing's hut. Withhold a crossing then prove actual surface landing and arrival at Denulth. |
| T01 | Move Denulth or the requested replacement NPC after targeting. Reacquire and observe the outstanding item or reward. |
| I01 | With both documents carried, test exchange in a full pack. With one or both missing, vary space around the actual one- or two-slot recovery request. |
| I02 | Exercise bits 26 and 27 independently. For each outstanding document isolate storage and NPC replacement. Include both absent and mixed storage. Never recover a submitted item. |
| D01 | Retain the [delayed continuation](../test-reports/D01.md). Also replace the request page after reading it and verify the selected source follows the current request. |
| A01 | Accept the first submission action without effect or reject it. Require no document debit or flag change before the successful retry. |
| R01, R02 | Withhold state after the first document debit and separately after the award. Freeze before talking and mid-delivery. Confirm durable submission flags and no duplicate point, reward or Attack gain. |
| C01 | Trigger death while speaking with Denulth, once and repeatedly with both documents and with prior submission. Rebuild exactly the outstanding documents. |
| Q01 | Verify 70/8 for each reachable delivery state, one completion at 80/8, cleared flags and the same-account no-op after logout and login. |

## Supplies → path

Use the [bank-to-scout fixture](supplies--path.md) and [exchange logic](../../../../tasks/quests/death-plateau.ts). The full kit must be visible before any food or boot trade. Scouting requires the map and zero points.

| Tests | Required case |
| --- | --- |
| N01, N02 | Start across the hut gate with the final kit outstanding. Block one accepted return through the gate, then verify the actual crossing before Tenzing takes food. |
| T01 | Move Tenzing after preparation. Reacquire him without banking the finished kit or trading twice. |
| I01, I02 | Carry nine trout or nine loaves and one stored replacement. Vary free slots around kit preparation, protecting the other food, iron or spiked boots. Check one withdrawal, then one exact trade. |
| D01 | Replace the hut knock dialogue after the kit is ready. Confirm the real conversation starts inside and only the intended exchange occurs. |
| A01 | Suppress or reject the last withdrawal. See no kit credit until the missing quantity is present, then scout. |
| R01, R02 | Delay the last purchase observation before the pair and re-enter from actual quantities. Freeze after the kit marker before speaking to Tenzing. Observe both effects without an extra purchase. |
| C01 | Interrupt the walk with the completed kit. Require life recovery, fresh stock reconciliation and a route handoff in the original invocation. |
| Q01 | Start before Saba and separately after certificate submission. Prove the prepared kit remains intact until consumed and scouting remains pending until the trigger. |

## Path → equipment

Use the [route transition](path--equipment.md), [guard script](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2) and [journal](../../../../../server/content/scripts/quests/quest_death/scripts/death_journal.rs2). A short entry at 60/7 already has the combination. For the early branch, equipment must still be 10 when scouting completes.

| Tests | Required case |
| --- | --- |
| N01, N02 | Begin on the opposite side of Tenzing's gate before scouting. Hold the castle entrance after an accepted traversal and release it. Verify return from the trail and correct castle floor. |
| T01 | After scouting let a competing player take the first stone. Reacquire after respawn, preserving the map. |
| I01, I02 | Scout with map and missing drink or stake, vary backpack space around procurement and the IOU. Check one replenishment, both drink debits and untouched map through the puzzle. |
| D01 | Delay the last scout conversation or replace the first Eohric choice. Verify the guard action follows confirmed scouting. |
| A01 | Suppress or reject the first mechanism placement after scouting. Verify both documents and the door after retry. |
| R01, R02 | Freeze state at the scout-to-castle transition. Separately hold door credit after placement and restart from the unlocked save. A fresh controller must skip the puzzle. |
| C01 | Interrupt castle approach while carrying the map or placement while carrying the combination. Verify reacquisition when actually requested. If map recovery is deferred to Denulth, assert remaining journal state at the door and test the outstanding request in the next pair. |
| Q01 | Enter 10/0 through full scout and guard work, 10/7 for the transition, and 60/7 with the combination already known. Require one scout credit and five correct placements on an untouched puzzle. |

## Path → report

The [direct branch](path--report.md) begins with the room open. The [journal](../../../../../server/content/scripts/quests/quest_death/scripts/death_journal.rs2) makes another puzzle or wager inapplicable on this edge. Protect the combination through the path and hand it in once.

| Tests | Required case |
| --- | --- |
| N01, N02 | Start inside the hut or behind the trail gate. Withhold the first accepted exit and require surface arrival at Denulth after scouting. |
| T01 | Move the smith during the exchange or Denulth after scouting. Reacquire the current target without losing the combination. |
| I01, I02 | Start 70/4 with one or both certificate and boots missing. Test carried, banked and worn variants around free-slot boundaries. Observe a single exchange, map and unchanged combination. |
| D01 | Change the final Tenzing dialogue after reading, then make the map page available. Confirm that the report uses the newly received map. |
| A01 | Accept a Denulth interaction without effect or reject its dispatch. Verify no premature delivery or point and eventual completion. |
| R01, R02 | Freeze before handing over the map. Separately stop as the grant commits and restart. Confirm both prior handoffs on one run and no duplicate reward on re-entry. |
| C01 | Interrupt the exchange before scouting or the return with both documents. Restore retained or lost documents according to the actual delivery flags and complete in one invocation. |
| Q01 | Compare journal 70/4 against 70/7. Verify scout, direct report, no guard work, one reward and a separate completed-account check. |

## Equipment → report

Use the [puzzle-to-report control](equipment--report.md), [stone positions](../stages.py) and [submission logic](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2). Path 8 is a precondition. A second food exchange or repeated scouting is inapplicable.

| Tests | Required case |
| --- | --- |
| N01, N02 | Start inside the castle at 60/8. Suppress an accepted exit and prove surface arrival before submission. |
| T01 | Contend for a stone or move Denulth after the door opens. Verify the current target and exact handoff. |
| I01, I02 | Vary space at the last stone pickup and first report. Replace a missing combination before the door or a missing map when requested. Never source the intact document again. |
| D01 | Delay the report conversation after door confirmation and separately substitute an unexpected request. Verify no unintended selection or second puzzle. |
| A01 | Suppress or reject the last placement. Require witnessed door credit before any hand-in, then one point. |
| R01, R02 | Freeze just before leaving the puzzle or midway through submission. Separately hold the committed reward before receipt and reconcile on restart. |
| C01 | Interrupt final placement or the report walk, lose one or both documents and verify fresh recovery without reopening the door. |
| Q01 | Enter 55/8 before reading the IOU and 60/8 before the puzzle. Verify both documents, door, debit, one reward and unchanged second login. |

## Combining observed triggers

Use a combined fixture only if it records each activated fault and each expected effect separately. A clean control, a distinct failed branch, an expected refusal and a restart each retain their own outcome. [Planner rules](../../../../../docs/agents/script-project.md#make-a-cohort-runnable) · [Outcome checks](../../../script-project/main.py)

| Candidate combination | Why the evidence can coexist |
| --- | --- |
| N01 + N02 | Wrong-side start is visible before movement. The accepted crossing with no landing and eventual release are separately observable during that route. |
| I01 + I02 + Q01 | Mixed full pack, a one-unit deficit and exact bank deltas can be measured before a successful exchange. Keep the all-protected refusal separate. Use separate source cases where required by the item contract. |
| T01 + I02 | A contested pickup with no stored copy can prove both source unavailability and reacquisition if the original target, competing claim, respawn and held item are observed. |
| A01 + Q01 | At a pair's final mechanism record the first unchanged dispatch, then one completed placement, door and reward. Keep accepted and rejected requests separate. |
| D01 + Q01 | Delay a read page at a required handoff. Record the old and current page, actual choice, absence of wrong clicks and the resulting journal edge. |
| R01 + Q01 | Cut after the irreversible award and compare fresh state on restart. The [existing interruption](../test-reports/R01.md) saw the reward modal. A committed observation deliberately withheld before the checkpoint remains separate. |
| C01 + I02 | Force actual item loss during an outstanding exchange and prove the corresponding source and next handoff after each death. Do not combine with planned restart or block. |

The [native stone replay](../test-reports/A01.md#targeted-400-ms-replay) checks the wall-clock placement wait. If a case depends on an observation arriving across an SDK dispatch or on two actors winning a race, replay that specific timing condition on the 400 ms clock. Deterministic stock, flag and location checks use lockstep. [Clock policy](../../../../../docs/agents/lockstep.md#choose-the-clock)
