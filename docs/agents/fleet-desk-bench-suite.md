# Fleet Desk bench suite

The suite covers every quest, prep, skill, combat, setup, and legacy task, including scripts callable outside Fleet Desk. It uses shared tests for common failures and a task contract for what progress, completion, and recovery look like. [Fleet Desk task catalog](https://github.com/notdiogenes/rs-sdk/blob/a27db4f331701719089c362c2225a45a9fc03224/control/dashboard-task-catalog.ts)

## Applying the suite

Use [lockstep](lockstep.md#choose-the-clock) for quest development and qualification. Follow the same [development loop](lockstep.md) for activities with explicit `--lockstep`. The scenario IDs below determine the required evidence. Use the same manifest and assertions for lockstep diagnostics and real-time verification. Record the trigger once in the case and reuse its checks. An engine disturbance alone establishes no scenario result.

Assume every bot has 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints.
Use these base levels for new scripts, implementations and gameplay tests.
Verify them at login. A fresh account has the same melee levels. Seed other
skills, quests, equipment and supplies only as the test requires. Skip
low-melee and low-Hitpoints builds. Keep live health checks, damage,
death and recovery tests on the maxed build.
See the [account baseline](script-project.md#account-baseline).

For a new quest or activity, use [Start a script project](script-project.md) to initialize the issue, checkpoint matrix, and local runner. Start every issue with the [mandatory agent handoff](script-project.md#mandatory-agent-handoff). Verify it when resuming and refresh it after each assignment and merge.

Use [observed gameplay to write checkpoint test tasks](script-project.md#write-checkpoint-test-tasks-from-gameplay). Use audit events to choose replays for navigation, supplies, rejected actions, stale interfaces, and interrupted tasks. Regicide documents the applicable scenarios, fixture inputs, and results in [Issue #182](https://github.com/notdiogenes/rs-sdk/issues/182) and provides a [runnable implementation](https://github.com/notdiogenes/rs-sdk/blob/cae3de92ada49432cb7af4c61be1888370ac796a/control/bench/regicide-182/README.md).

## Contract required for each task

Register each catalog ID and maintained standalone script entry point, plus each option that changes a recipe, route, prerequisite, side effect, or finish condition. For each checkpoint, declare its legal entry states, authoritative observations, action, expected effect, allowed successors, restart rule, and conditions for a safe wait or a prerequisite block.

| Contract | Quest | Skill or repeatable task |
| --- | --- | --- |
| Entry state | Journal, prerequisite flags, location and plane, exact carried/banked/worn kit, and any partner or scene state. | Skill levels, equipped tool, raw materials and outputs, bank baseline, recipe or target, and selected finish mode. |
| Item fallback specifications | Include quest payments, replacements, intermediate supplies and everything needed to rebuild after loss. | Include tools, fees, recipe inputs, consumables and replenishment across cycles. |
| Progress | Every reachable journal or scene handoff and its required item, NPC, combat, or movement result. Include non-journal checkpoints and alternate entry paths. | Startup, acquisition, processing, output verification, banking where applicable, and the next work cycle. Cover every supported branch with a different effect. |
| Completion | Completed journal, exact reward or quest-point change, expected exit location and UI, and clean process exit. A completed-account rerun gives zero duplicate rewards. | The catalog's declared finish condition reaches its verified threshold. An indefinite run produces verified work across cycles, then stops or resumes safely on command. |
| Bounds | Allowed item and coin deltas, minimum health and recovery thresholds, bounded retry rules, and permitted prerequisite blocks. | Input and output conservation, action budget, verified XP or delivered output, applicable bank deltas, and no extra batch after completion. |

For one-shot setup and standalone scripts, declare the requested outcome and assert it directly. A prep check can prove the exact handoff kit, free-slot count, and starting location for the next task. A setup check can prove its resulting unlock, equipment, or position and declare the outcome of rerunning from that state. Derive quest checkpoints from the journal, RuneScript, and observed game state. Derive skill and plan finish conditions from the task catalog and its finish rules. [Quest stage and pair rules](quest-development.md#count-local-stage-and-pair-results) · [Fleet Desk task catalog](https://github.com/notdiogenes/rs-sdk/blob/a27db4f331701719089c362c2225a45a9fc03224/control/dashboard-task-catalog.ts) · [Plan finish rules](https://github.com/notdiogenes/rs-sdk/blob/a27db4f331701719089c362c2225a45a9fc03224/control/dashboard-plan.ts#L308)

## Mandatory scenarios

**No scheduled timeout.** Follow the [script lifetime rule](script-project.md#script-lifetime-and-audit-evidence) in both the controller and the harness. End a checkpoint probe on the observed handoff. A slow run must continue while the required effect is still pending and recovery remains possible.

**Death and catastrophic loss require a passing recovery case.** Exercise the [same-run tests](script-project.md#test-death-and-catastrophic-loss) under `C01` with `I02` for lost supplies. Keep these cases separate from partner disruption, prerequisite blocks and restart tests. Use the [closest legal seed and observed recovery boundary](script-project.md#choose-the-test-boundary) unless the repository owner explicitly requests a longer run. Exiting on death, including after repeated deaths, fails the case.

A trainable skill shortage requires a passing [prerequisite recovery](script-project.md#trainable-prerequisites). For I02, verify the acquired level before the dependent action and verify completion after reload.

Apply each relevant row at every checkpoint where its fault can occur. Each fixture declares one expected outcome before the run. A recoverable fixture passes by reaching its next milestone. A blocked fixture passes by reporting its specific prerequisite or exhausted source and preserving the required state. A wait fixture passes when it waits on the declared condition and advances when the condition is released.

| Test | Fixture and forced condition | Evidence required at pass |
| --- | --- | --- |
| H01 · Task switch | Stop production with its menu open and the backpack full of a mixture of prior-task stock and next-task supplies. Launch a different task on the same client. | Previous task exits before the new task can dispatch. Close the inherited menu without selecting a recipe, retain the approved kit, bank clutter as needed, and reach the new task's first milestone. Compare with the same starting state on a fresh client. |
| H02 · Late prior-task work | Hold a prior-task action or result across stop, update, or task replacement. Deliver it once the new task has started. | Zero old-task mutations after the handoff. The old result cannot finish or stop the new run. Exactly one task owns dispatch at each point. |
| N01 · Wrong side or plane | Start behind a closed transition, on a different floor, or just beyond the intended checkpoint. Force the direct route to fail. | Observe correct location and plane after a valid transition, or a specific bounded block for an unreachable fixture. Preserve the current quest or plan step until arrival is proved. |
| N02 · Movement with no progress | Produce an accepted movement toward a blocked tile or a crossing with no landing. Release a valid alternate route or checkpoint after the fault. | Confirm no lasting progress, refresh state, select the supported recovery, and observe landing. The same failed route cannot repeat indefinitely. |
| T01 · Target contention | Remove or move an expected NPC, object, or spawn. On a shared local world, let a second account claim a resource first, then allow it to return. | Refresh the target identity and reachability. Observe a legitimate alternate source, a wait tied to respawn, or the specified bounded block. |
| I01 · Backpack boundary | Use zero slots, one less than required, exactly the required slots, and one extra. Mix removable clutter, protected items, stackable inputs, and an all-protected pack. | Assert exact retained and banked IDs and quantities. Proceed once capacity is verified. For the all-protected fixture, require the stated block and zero loss. |
| I02 · Missing or exhausted supplies | For the supported items and dependencies in the [issue specification](script-project.md#specify-and-test-item-fallbacks), force one representative per distinct travel, acquisition or recovery behavior. Exercise empty and partial banks, missing or depleted stock, short fills, contention, lost tools and last-use consumption. Release a temporary shortage for a single source. | Link a passing normal-controller case per behavior. Show the injected fault, normal travel, attempted and skipped paths, transactions, exact items acquired, next handoff in one invocation and saved state. Record offline screens and teleport pickup checks separately. A separate no-source block needs proof that every supported route is unavailable. |
| D01 · Dialogue changes | Delay or replace a dialogue after the script reads it. Open an unexpected page and then make the intended page available. | The script re-reads and matches the current choice. Assert zero unintended clicks and verify the intended handoff. [Dialogue handling guide](quest-development.md#exercise-failure-and-recovery-branches) |
| A01 · Accepted action, zero effect | Accept a gather, craft, deposit, or interaction dispatch with zero game-state change. Later allow the action to succeed. Also test a rejected dispatch. | The first dispatch leaves progress at its original value. Verify the observed production, transfer, XP, or quest delta before counting progress. |
| R01 · Effect happened, receipt delayed | Commit the effect in the local game and hold its observation. Stop the task before it records the checkpoint, then restart on the resulting state. | Confirm the effect from fresh state or a verified save. The next milestone occurs with zero duplicate charges, consumption, transfers, rewards, or credits. |
| R02 · Stale state or client restart | Freeze or delay observations before dispatch and midway through a handoff. Reattach the same client or restart from the actual save in separate cases. | Assert zero dispatch from stale state, fresh game ticks before recovery, and reconciliation of actual position, pack, journal, and progress. |
| C01 · Death, survival or partner disruption | Force death in flight and again at the same checkpoint. Remove required gear and supplies with stocked and empty banks in separate cases. Enter at the supported health threshold, lose food or protection, or interrupt a multi-party handoff. Use both roles where applicable. | For death, verify fresh life IDs, losses and the declared replacement or recovery handoff in one invocation. For other disruptions, verify the declared retreat, recovery, or prerequisite block and the actual health, items, or partner state. Resume the next milestone when the recovery fixture restores the prerequisite. |
| Q01 · Quest checkpoints and reward | Start each reachable journal, preparation, and scene checkpoint. Exercise each reachable edge, two adjacent handoffs in one invocation, and a stop during an irreversible handoff. | Compare observed journal, location, consumed items and reward against the declared edge. A reload at completion and a completed-account rerun verify the reward was granted once. |
| S01 · Work cycle and finish | Start below, at, and above the configured target. Interrupt during production and just after depositing output. Run another cycle where appropriate. | Assert exact input and output or XP deltas and durable bank proof for bank-stock goals. Verify finish or continuation under the selected catalog mode and absence of an extra batch after finish. |
| V01 · Runtime dependency | Start a revision from its pinned worker checkout with one required data asset absent, then with the complete set present. | Require a specific startup diagnostic for the missing fixture and a successful dependency read and first applicable milestone for the complete fixture. |

## Seed generation and fault timing

1. **Keep known incidents.** Save the smallest pre-failure state that reproduces each audited incident. Reproduce it on the failing revision when available, then run the same fixture on the candidate. Resume past the original failure and through the next milestone. [Live replay requirements](quest-development.md#turn-each-live-failure-into-a-local-replay)
2. **Generate legal combinations.** Give each checkpoint dimensions for location and plane, pack occupancy, supplies, equipment, UI, target availability, state age, and fault timing where applicable. Require every legal pair of values to occur across the generated fixtures. Add explicit coupled cases for a dirty pack with a stale menu and delayed state, a wrong-floor start with a missing target and a blocked alternate route, and a partial transaction with a process stop before observation.
3. **Cut at observable boundaries.** Trigger faults before dispatch, after dispatch with no effect, and after game effect with delayed observation. Require the harness to prove the intended fault occurred. Seed initial state once. After launch, every recovery and resource change comes from game actions or the declared fault.
4. **Hold seeds back.** Use prior incidents and saved seeds for development. Generate a fresh, recorded batch on the candidate after changes stop. Keep the seed, initial save hash, world settings, fault schedule, and exact assertion that failed. Minimize a failing seed into a durable replay while retaining the original.

### Example case declaration

The Regicide courier cohort includes a full backpack and a prior fletching menu. It verifies that the stage closes the menu, banks eligible clutter, and retains the required kit through the saved handoff. [Regicide stage 0 results](https://github.com/notdiogenes/rs-sdk/issues/182#stage-0-verification)

```yaml
id: H01.R01.production-to-quest
applies_to: production task followed by a quest task
fixture:
  backpack: full with prior-task output and required quest supplies
  client: attached with the production quantity menu open
  checkpoint: saved eligible quest entry
faults:
  - stop previous task once production menu is visible
  - delay observation of first confirmed bank deposit
  - stop and resume recipient after deposit effect
assert:
  - zero old-task actions after recipient launch
  - zero recipe choices dispatched to the inherited menu
  - only approved clutter banked
  - committed deposit accounted for once
  - exact required kit present at next observed quest checkpoint
evidence:
  - live starting state
  - old exit and recipient start records
  - bank and backpack deltas
  - delayed observation and restart trace
  - next checkpoint and reloaded save state
```

## Execution and release evidence

| Layer | Required run | What it establishes |
| --- | --- | --- |
| Shared logic | Drive event ordering and fixture combinations through the actual decision code, including dropped and delayed observations. | Exact assertions for retry decisions, task ownership, effect reconciliation, and completion logic. |
| Lockstep diagnostics | Use the normal entry point to develop stages, pairs and recovery cases. Add relevant perturbations. | [Correctness and coverage](lockstep.md#read-the-result) for this run. Ordinary `--lockstep` earns zero fresh credit. |
| Local quest qualification | Run each entire reviewed cohort with `--lockstep --qualify-lockstep` on current inputs without filters or supplied seeds. Include all applicable errors, source deficits and recovery paths. | A `lockstep-pass` records the verified effects, handoffs and reloads for that cohort. |
| Native quest timing | Record why native timing is required or why lockstep suffices. Test timing-sensitive behavior at 400 ms with `--realtime --seed N --case ID`. Use a shared world to reproduce contention. | The actual timing condition, controller response and saved result. A seeded replay earns zero fresh credit. |
| Local activity qualification at 400 ms | Run the full cohort with `--realtime` using the normal entry point against disposable accounts. Use isolated worlds for independent replays and a shared world for contention. Include every applicable fault branch and a clean control. | The actual game effect, resulting save, recovery action, and next handoff on the candidate. [Local fixtures](quest-bench-fixtures.md) |
| Fleet Desk handoff | Use the local plan executor for mixed quest/skill switches, stop/restart, and compatible relaunch where supported. Record old exit, new start, and ownership of dispatch. | The same client can carry state to a new task and the new task can recover safely. |
| End-to-end | Run eligible untouched quests through rewards from stocked and empty-bank starts where supported. Run skill scripts through full acquire, work, and bank cycles and their configured finish or interruption. | Journal, reward, output, finish, and clean exit or saved next work cycle are consistent with the task contract. [Close-out requirements](quest-development.md#close-out-verification) |

Apply the [stage and overlapping-pair rules](quest-development.md#count-local-stage-and-pair-results) to quests. Track generated coverage separately by task profile, checkpoint, fault, and seed. Keep an explicit applicability matrix so missing cases remain visible. Each row reports verified success, verified safe block, or failure, with stimulus evidence. A script that never reached the fault, an unobserved handoff, and an interrupted worker with incomplete evidence receive zero passing credit.

Qualify each registered checkpoint and reachable adjacent pair with a fresh campaign on the [required clock](lockstep.md#choose-the-clock) that verifies its clean control, each applicable case and every planned variant. Include the declared boundaries, applicable legal starting states and failure and recovery conditions. Add explicit cases or seed variation for concrete risks observed during gameplay. The case plan determines the run count. Record a reason for every scenario marked inapplicable. Missing task contracts and untested applicable cases leave the campaign incomplete.

Use [scoped validation](scoped-validation.md) for quest and activity checkpoints, including setup, supply, work cycles and their transitions. Keep a completed campaign when its dependencies and runtime still match. Recheck every consumer of a changed shared helper or SDK method, including recovery paths. Before qualifying a pair, verify both individual passes against their respective current inputs. Declare dependency scopes for quest pair qualification. Verify both handoffs without relaunch or intervention. A transition-only change requires the pair again. A whole-script impact report identifies scripts to inspect. It cannot by itself disqualify every checkpoint or award any passes.

Record candidate and script/helper checksums, game and client revision, task options, seed, save hash, full initial state, fault schedule and observations, accepted and rejected actions, actual end state and post-reload state, task and worker exit causes, and the reason for the verdict. Keep every failing seed. Historical targeted receipts can support individual audited cases. Report their original outcomes separately from fresh cohort counts. After a shared helper changes, rerun the affected task contracts and replay the failing case with its recorded inputs. Verify the original trigger and recovery even if the timing or incidental rolls change. [Evidence requirements](quest-development.md#identify-the-first-missing-effect) · [Audit trace schema](https://github.com/notdiogenes/rs-sdk/blob/a27db4f331701719089c362c2225a45a9fc03224/sdk/audit-trace.ts)
