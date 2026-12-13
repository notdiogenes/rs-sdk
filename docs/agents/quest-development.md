# Quest Development

Use this guide when implementing, fixing, or verifying an RS SDK quest script. Follow the [script lifetime and audit guidance](script-project.md#script-lifetime-and-audit-evidence) from the first checkpoint. Verify individual journal stages and overlapping pairs in an isolated world in the local workspace. The user starts the final end-to-end test on the VPS and reports the result. [Quest progress](quest-progress.md) · [Fleet Desk task catalog](../../control/dashboard-task-catalog.ts)

## Open a quest development Issue

Begin the issue body with the [mandatory agent handoff](script-project.md#mandatory-agent-handoff). When resuming an existing quest, read or restore **Agent handoff — start here** first. Include the next journal stage, pair or fallback case, its seed or entry state, exact game effects and required test gate. Refresh the handoff after each assignment and merge, preserving the stage tables and prior evidence.

Include [item fallback specifications](script-project.md#specify-and-test-item-fallbacks) in the issue body before the first cohort. Populate the generated table for every item required by the quest, including replacement and recovery branches. For an existing quest, add the missing rows while preserving prior results. Mark gaps pending or failed and link the affected stages and pairs.

Open one GitHub Issue for each new quest script and link it from the quest progress tracker. Use separate tables for preparation and supplies, journal and scene stages, overlapping pairs, and completion and rerun. Give each stage a row with its entry fixture, observable completion criteria, counts, and evidence. Give each pair a row with the first stage's fixture and both required handoffs. Show local and production readiness separately. [Quest progress](quest-progress.md) · [Issue template](../../.github/ISSUE_TEMPLATE/script-project.md)

| Stage | Status | Seeded entry | Completion criteria | Fresh passes | Expected blocks | Failed attempts | Evidence | Stage report |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Journal stage ID | 🟡 Pending | Tile, journal, inventory, equipment, and other required state | Next journal state and the relevant game effects | 0 | 0 | 0 | — | — |

Use 🟢 for a passed gate, 🟡 for pending, ready, running, or waiting work, and 🔴 for a failed, reset, or blocked gate. On each row, link the Markdown postmortem in **Stage report** and the run JSON in **Evidence**. Keep the per-test reports linked from the Issue’s **Test reports** section. [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

## Count local stage and pair results

On every new or resumed quest, compare the last passing result for each checkpoint with the proposed checkout. A new commit alone leaves that result intact. Apply the [retain or requalify table](scoped-validation.md#decide-what-to-rerun) to prep, journal, scene and finish checkpoints and their adjacent pairs. Identify the affected rows and the changed input in the issue before rerunning gameplay.

1. Seed a fresh account at each journal stage's entry and run the normal controller in the local workspace. Verify the starting state after login and record the observed journal handoff and other completion criteria. Set the bench to stop after the target handoff.
2. [Write the stage's test tasks from gameplay](script-project.md#write-checkpoint-test-tasks-from-gameplay). Qualify the stage when its clean control and every applicable case and planned variant produce their declared outcomes without in-run assistance in one fresh campaign on stable inputs. For a fault case, require evidence that the trigger fired and the recovery or safe block was observed. Record the SHA-256 of the quest script and participating helpers. A failed, partial or assisted campaign leaves the row unqualified. Preserve its receipts and use [scoped validation](scoped-validation.md) to determine which rows require another campaign.
3. Once both individual stages are qualified on their respective current inputs, seed the first stage and run both stages in one controller invocation. Write cases for how the first hands journal, items, location and interface state to the second. Verify both handoffs and complete the pair's applicable suite cases and planned variants. Apply this to each reachable overlap, such as stages 1 and 2, then 2 and 3.
4. Require a passing [I02 case for each feasible source](script-project.md#specify-and-test-item-fallbacks) and replay known failures on the candidate. Record the setback, the controller's recovery and the next confirmed handoff. Record a completed-account rerun separately and verify it exits cleanly with the same quest points and no duplicate reward.
5. Run the [seeded death and catastrophic loss tests](#verify-death-and-catastrophic-loss). Record each outcome separately from the fresh stage and pair counts. A restart-only recovery leaves this requirement unmet.

For each attempt, record its fixture, checksums, start and finish times, exit code or planned stop, and final observed state. Record verified passes, partial results, failures, expected prerequisite blocks, and interruptions. Update the issue row, its stage report, and the report for each test that ran. [Quest Bench Fixtures](quest-bench-fixtures.md) · [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

## Bring up a playable local account

1. Use a full checkout of [notdiogenes/rs-sdk](https://github.com/notdiogenes/rs-sdk) and record the commit. Use the Bun version pinned in CI and record the version used. Run `bun install --frozen-lockfile` at the root and in `server/engine`, `server/webclient`, and `server/gateway`. In `server/engine`, run `BUILD_VERIFY=false bun run build` to pack the game content, then `bun run start`. Keep the default 400 ms tick for verification runs. Wait for `http://127.0.0.1:8888/api/version` to answer and record the game revision. [CI setup](../../.github/workflows/ci.yml) · [Engine setup](../../README.md#running-the-server-locally) · [Tick configuration](../../server/engine/src/util/Environment.ts)
2. Start a separate gateway with `(cd server/gateway && LOGIN_SERVER=false GATEWAY_HOSTNAME=127.0.0.1 bun run gateway)`. From the root, run `bun bots/create-bot.ts questtest --local` and then `bun server/webclient/src/lite/runner.ts questtest` in its own terminal. Verify that the generated `bot.env` points to `SERVER=localhost:8888` and `GATEWAY_URL=ws://localhost:7780`. Keep the client attached. Record the Lite backend and use the same backend as the live run being reproduced when available. Record differences in game revision, client backend, or starting state that affect what the replay covers. [Gateway canary](../../server/lite-rust/integration/pool-canary.ts) · [Account generator](../../bots/create-bot.ts) · [Lite runner](../../server/webclient/src/lite/runner.ts) · [Fleet Desk runtime pools](../../control/dashboard-runtime-pools.ts)
3. Run `bun sdk/cli.ts questtest state --json` twice. Check that the player is in game and ticks advance. If there is no state, check the gateway address, credentials, Lite login, and registration. For a revision or CRC error, confirm that Lite and the engine match the intended checkout and retry with a fresh, writable `RS_LITE_CACHE_DIR`. For a new account, run `bun --env-file=bots/questtest/bot.env control/tasks/skip-tutorial.ts` and recheck the position. [CLI diagnostics](../../sdk/cli.ts) · [Lite login and cache](../../server/webclient/src/lite/session.ts) · [Tutorial task](../../control/tasks/skip-tutorial.ts)

## Derive each stage from observed state

Read the quest's RuneScript, its journal, and an existing quest helper. List entry states for the untouched journal, every intermediate stage, and completion. Give each stage an entry check, action, result to observe, and a resume path. Use the journal with exact item IDs and counts, worn gear, and the player's tile and plane. Confirm each item transfer, kill, door crossing, teleport landing, and journal advance before proceeding. When an action observation window ends, read fresh state before repeating an action that can consume supplies or advance the quest. [Quest RuneScript](../../server/content/scripts/quests) · [SDK dispatch semantics](../../AGENTS.md#sdk-api-reference)

Build out each stage's test tasks as you play through the quest. Record what actually advances it, where a player can resume and what combat, dialogue, missing items or partial effects can interrupt it. Bring those findings into the issue and the suite before qualifying the stage or pair. [Checkpoint test task workflow](script-project.md#write-checkpoint-test-tasks-from-gameplay)

Run the normal quest entry point with `RS_ACTIVITY_AUDIT=1 bun --env-file=bots/questtest/bot.env control/tasks/quests/<quest>.ts`. Publish a readable activity label at startup, at major stages, and while waiting for supplies, respawns, or a partner. Keep stage IDs stable in audits. Record the action actually dispatched, its expected effect, and the resulting state or failure feedback. [Audit fields](../../sdk/audit-trace.ts)

Use the quest's own evidence to confirm an interaction. Capture the message baseline before dispatch so an older result cannot satisfy the wait. When a generic SDK action cannot recognize a quest-specific effect, use the exact SDK dispatch and wait for that effect. If RuneScript uses an item-on-NPC trigger, exercise that interaction directly. The wool helper uses shears on the sheep and confirms the wool gain. [Bench examples](quest-bench-fixtures.md) · [Wool helper](../../control/tasks/quests/wool.ts) · [SDK action results](../../sdk/API.md)

## Exercise failure and recovery branches

For each stage, list the failure branches in RuneScript and in the SDK actions it uses. Choose a local fixture that reaches each applicable branch and record the result that proves recovery. Exercise expected failures and combinations at irreversible handoffs. For a chance-based action, keep a replay in which the failure actually occurs. The audit should show the failure, what the script changed or waited for, and the next observed handoff. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

| Exercise | Verify |
| --- | --- |
| Stale or delayed state, reconnect, stop midway through a handoff | Wait for fresh state. Re-read the journal, life, tile, inventory, and equipment. Resume on the saved account and observe the next handoff. [Runner](../../sdk/runner.ts) |
| Death and catastrophic loss | Require a new life, verified recovery of missing prerequisites and the next handoff in the same invocation. [Required fixtures](#verify-death-and-catastrophic-loss) |
| Wandering or absent NPC, occupied target, open or closed door, wrong side or plane, late landing | Rescan the options and reachable approaches. Inspect the actual action and verify arrival. [Shared movement helpers](../../control/tasks/quests/shared.ts) |
| Delayed, stale, unexpected, or interrupted dialogue | Match the current text. Re-read stale pages, cap repeats without progress, and reopen a handoff when its outcome is still missing. Exercise a retry prompt that arrives after the initial action. [Shared dialogue helpers](../../control/tasks/quests/shared.ts) |
| Full backpack, empty bank, zero coins, duplicate item names, depleted shops, contested drops | Match exact IDs and counts. Preserve quest items and exercise the applicable acquisition and replacement paths. [Supply helpers](../../control/tasks/quests/shared.ts) |
| Low stats or HP, depleted food or prayer, missing or delayed partner | Verify prerequisites and loadout before a dangerous commitment. Exercise supported fallback loadouts, retreat or resupply, and both roles for a partnered quest. [Combat planning](../../control/tasks/quests/quest-combat.ts) |

### Verify death and catastrophic loss

Run the [script recovery tests](script-project.md#test-death-and-catastrophic-loss) across seeded preparation, intermediate journal and scene stages, and the reward boundary. Include the highest-risk crossing or encounter. Trigger death during play and again at the same stage. An exit on any death fails the test. Keep the original controller and client attached. [Player state](../../sdk/types.ts) · [Local fixtures](quest-bench-fixtures.md#fixture-setup)

Compare the pre-death and respawn ticks, life IDs, HP, tile, plane, inventory and equipment. Re-read the journal and check bank stock before choosing the next step. Exercise loss of quest items, tools, food and travel supplies with and without banked replacements. Verify each necessary replacement by ID and count, the return route and the next confirmed handoff without manual help. Preserve completed steps and retained items.

Trigger death immediately before reward credit and after credit while the receipt is outstanding. Verify the completed journal, exact quest-point delta, closed interfaces and zero duplicate rewards. Publish the audit evidence and identify any probe stopped at a named handoff. [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

### Verify movement and partial effects

Exercise quest doors, gates, ladders, lifts, and other interactions that change location, inventory, or journal. Start on each side used by the quest. Include a transition that triggers during approach and one that arrives after the first observation window. Check the object ID and option that actually dispatched. Wait for the tile, plane, or region to change before issuing another action. If a walker can click the wrong object or repeat a crossing, approach from a safe tile and issue the exact interaction. Exercise lost or unequipped quest gear before transitions that depend on it. [SDK actions](../../sdk/actions.ts)

Treat partial effects as stage inputs. Exercise a failed action that opens a retry prompt, a movement setback that costs HP, a failed craft that consumes materials, and an interrupted handoff that depends on equipped gear, wherever the quest supports those outcomes. Confirm that recovery handles the changed state and reaches the next handoff. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

Reproduce awkward start tiles as well as clean approaches. Preserve the observed crossing in the audit even if a later step fails. [Movement examples](quest-bench-fixtures.md#temple-of-ikov)

### Use disposable checkpoint accounts

When a failure leaves a usable save, copy the save to an isolated profile and use the same starting tile, journal stage, and gear for the replay. Record where the copy actually loads. For a synthetic fixture, use the save generator to set only the state the checkpoint needs and confirm it after login. Label each run by its start condition. A new character seeded beside the final boss is a final-encounter checkpoint even when it earns the quest reward. [Save generator](../../sdk/test/utils/save-generator.ts) · [Ikov checkpoint fixtures](https://github.com/notdiogenes/rs-sdk/blob/543cf4f098cb8ce9def007791132af62f78ce0a7/sdk/test/benchmarks/temple-of-ikov-fixture.ts)

Set up synthetic fixtures before launching the quest. When a fixture needs staff commands, use a disposable non-production world and grant only the state the fixture needs. Record the commands, starting journal and tile, items and equipment, and the outcome being tested. [Fixture setup](quest-bench-fixtures.md#fixture-setup)

## Source every required item in game

Use the [shared requirements workflow](script-project.md#specify-and-test-item-fallbacks) for every dependency. Search existing acquisition code before adding a source. Reuse or extend [global supply resolvers](../../control/tasks/supply-requirements.ts) and [shared quest helpers](../../control/tasks/quests/quest-world-supplies.ts). Promote a reusable quest-local fallback into a shared helper with a quantity parameter and shared regressions. Add missing reusable sources there as you discover them, including during incident recovery. Link the source IDs, prerequisites, eligibility, code and tests in the issue. Keep journal-specific choices and exchanges in the quest.

List each required item's exact ID, minimum count, first stage that needs it, and whether the quest can consume or lose it. Include payments, tools, food, weapons, runes, transport supplies, and replacements for quest items. Verify reachable sources on the supported build using local RuneScript, maps, skill configs, drops, and shop stock. [Quest scripts](../../server/content/scripts/quests) · [Maps](../../server/content/maps) · [Drop tables](../../server/content/scripts/drop%20tables) · [Supply helpers](../../control/tasks/quests/shared.ts)

- Check carried, equipped and banked supplies. Enumerate and implement every feasible route on the supported builds, including alternate shops, ground spawns, NPC handouts, gathering, drops, crafting, refills and quest reissues. Rank routes and cite the reason for each exclusion. For a single source, document it and exercise a missing NPC, spawn or restock followed by successful recovery.
- Cover dependencies of each fallback. Earn coins for an unavoidable purchase and verify the balance. Pickpocket compatible NPCs, switch when unavailable, and account for food and health. When gathering or crafting is the fallback, verify the required tools, skill levels, and intermediate materials before starting it. [Pickpocket loot](../../server/content/scripts/skill_thieving/configs/pickpocking/pickpocket.dbrow)
- Verify each withdrawal, purchase, pickup, craft, and coin gain from fresh inventory. Recalculate the outstanding amount after a partial fill, interruption, failed craft, or item loss. Bank clutter while preserving quest items and fallback tools. Under contention, wait for a meaningful respawn or restock and switch to another verified source when available. Audit the source tried, item ID, count obtained, outstanding quantity, and last result. [Supply helpers](../../control/tasks/quests/shared.ts) · [Activity audit](../../sdk/audit-trace.ts)
- Check the downstream handoff after a fallback. Verify the required items and gear at the next step, then observe the expected consumption, movement, or journal change. Exercise partial supplies as well as a completely missing loadout. [Supply handoff examples](quest-bench-fixtures.md#temple-of-ikov)

## Choose local stage fixtures

Use the same checkout, engine, gateway, and 400 ms tick for comparable accounts. Give each account its own `bot.env`, Lite client, and audit log. Verify attachment and advancing ticks before launch. Capture the commit, game revision, client backend, start tile and plane, journal, stats, current and maximum HP, inventory, and equipment. Finish fixture setup before launching the controller.

| Profile | Fixture and expected outcome |
| --- | --- |
| Starter | Verify combat level 3 and 10 HP. Expect completion on a supported starter route or a clear prerequisite or loadout failure before a dangerous commitment. |
| Trained | Use a build eligible for the quest and record the actual stats and gear. |
| Full backpack | Fill all 28 slots after preparing the account. Verify that the script banks clutter, preserves quest items and required supplies, and completes with enough room for later handoffs. |
| Supply recovery (empty bank) | Start the targeted acquisition stage with an eligible build, an empty bank and backpack, empty equipment slots, and zero coins. Verify the baseline after login and before any acquisition. Use a partial-supply fixture when the stage needs an item carried forward from a previous handoff. |

In an empty-bank test, the preparation or quest script earns its own coins and acquires its loadout through gameplay. Do not seed, grant, transfer, or restore coins, required items, or equipment. If the fixture needs eligible stats or a completed prerequisite quest, record that setup before login and leave the bank, backpack, equipment, and coin balance empty. Use item grants and stocked saves only for stocked or checkpoint tests.

For a preparation-only run, audit each in-game source and the resulting loadout. Stop at the agreed journal stage, log out, and reload to verify the saved state.

Where higher stats or prior quests are required, include a deliberately ineligible fixture to verify the expected prerequisite block. Use eligible builds for stage completion. For partnered quests, cover both roles and missing or delayed partners. [Combat planning](../../control/tasks/quests/quest-combat.ts)

Force the applicable depleted or unaffordable shops, contested spawns or drops, and consumed or lost items after a stage transition. Use additional cases when one fixture cannot exercise all applicable fallbacks. Record each observed acquisition and the exact ID and quantity held before the next handoff. Track the time spent searching, banking, traveling, and returning to the same unproductive source. [Shared regressions](../../control/tasks/quests/shared.test.ts)

For example, [Merlin’s bread regression](../../control/bench/projects/merlins-crystal/item-fallbacks.md#bread-and-its-dependencies) starts with no carried or banked bread. Force a missing Baker row and zero stock in separate cases. Verify the next eligible route yields item `2309` and protects it from healing. Repeat for replacement after loss. Verify the beggar consumes one loaf and the player receives one Excalibur. Preserve the original failure alongside new evidence in the issue.

Choose launch offsets for the contention being tested. Use the [cohort launcher](../../control/bench/run-quest-cohort.sh) from the repository root after attaching the local Lite clients. It records each planned offset, actual launch and finish times, exit code, and audit log. [Launcher usage](quest-bench-fixtures.md#launch-a-local-cohort)

### Force setbacks and monitor progress

**No scheduled timeout.** Never use elapsed time to terminate a quest, preparation step, stage, pair, recovery or gameplay test. Apply the [script lifetime rule](script-project.md#script-lifetime-and-audit-evidence) to controller and harness alike. A planned checkpoint stop requires the observed handoff.

- Let dependable progress reach its goal. A coin count that keeps increasing, a combat NPC with a scripted respawn, and a resource with a known restock should keep the quest or preparation leg running as long as the account and world remain healthy. Wait for the observed coin total, NPC, or stock without a wall-clock deadline. Keep passive waits outside action retry budgets. Keep the current count, target, or respawn in the activity label or audit. Check liveness independently. Treat a lost client, an unsafe player state, or evidence that the source cannot work as a recovery problem. Exercise a wait that exceeds the previous budget and confirm the script advances when the result arrives. [Runner and signals](../../sdk/runner.ts) · [Supply helpers](../../control/tasks/quests/quest-world-supplies.ts)
- Stop only the quest process at a named audit phase. Leave Lite attached and restart the same script on the same account. Confirm that it reacquires the journal and inventory, then completes the next handoff without further intervention. For a disconnect, verify fresh state and moving ticks before resuming. Record seeded-checkpoint results as stage-entry checks. [Runner and signals](../../sdk/runner.ts)
- Put accounts in contention for an NPC, door, ore rock, ground item, or shop stock. Confirm that retries wait for a relevant state change and that eligible late drops and respawns are still usable. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)
- Exercise low-health crossings and missing supplies. On repeated deaths, reassess the route, health and loadout before trying again. Verify [same-run recovery](#verify-death-and-catastrophic-loss). [Quest combat](../../control/tasks/quests/quest-combat.ts)
- Watch for repeated actions without state change, extra bank trips, repeated deaths, and unclear waits. If several accounts slow together, check engine tick movement, client connectivity, and host memory. Reduce simultaneous cohorts and replay at a stable tick rate before attributing the slowdown to the script. [Activity audit](../../sdk/audit-trace.ts)

### Reproduce uncontested runs on isolated worlds

Use one world for contention tests. For uncontested replays, give each world its own engine and gateway ports, save profile, and writable Lite cache. Use headless Lite, start worlds in waves when CPU or memory is tight, and keep the engine tick rate fixed across comparable runs. Keep one quest controller per account and use read-only state queries for monitoring. [Lite runner](../../server/webclient/src/lite/runner.ts) · [Isolated replay example](quest-bench-fixtures.md#temple-of-ikov)

Save evidence to a durable location accessible from a fresh workspace at launch, at major journal handoffs, and at exit. Record the account, fixture, revision, attempt, process status, exit result when available, last observed stage and tick, and last stage confirmed in a saved profile. Keep the engine, gateway, Lite, and quest logs with the starting snapshot and a saved profile or reproducible fixture. Use periodic saves on disposable worlds and confirm they are being written. If a worker stops, resume from a copy of the latest save and record any progress lost since that save. Keep credentials out of the evidence. [Biohazard recovery notes](https://github.com/notdiogenes/rs-sdk/blob/3c9a81384c65c54b787c6ebcc0e7f5f31e185d0a/control/bench/biohazard-quest-bench.md) · [Biohazard checkpoint record](../../control/bench/biohazard-fleet-validation.json) · [Audit fields](../../sdk/audit-trace.ts)

## Identify the first missing effect

Read the audit in order from the last confirmed handoff. Compare the dispatched action, its expected effect, the next state, and any rejection or game message. Inspect the same time range in the engine, gateway, and Lite logs before assigning a cause. An interrupted run can leave a stale `running` record. Compare its last activity time with the process and state checks. [Audit fields](../../sdk/audit-trace.ts) · [Ikov status command](https://github.com/notdiogenes/rs-sdk/blob/543cf4f098cb8ce9def007791132af62f78ce0a7/sdk/test/benchmarks/temple-of-ikov.sh#L4-L17)

| Evidence | Diagnosis and next check |
| --- | --- |
| The engine ticks advance and the game reports an empty chest, missing stock, or a target that moved | Record the outcome and continue with the appropriate retry or alternate source. |
| Ticks advance and the first unconfirmed action is a walk, interaction, or equip | Compare the exact target, option, reachability, open interfaces, and resulting state. Replay from the failing position and loadout. |
| State updates stop or several bots stop logging together | Check process exits, client connectivity, ticks, and host resources. If the run has no terminal result, report it as interrupted and keep the trigger unknown unless the logs establish it. |
| An action times out after the intended effect is visible | Resume from the observed state. A paid fee, obtained item, or completed crossing can change the next valid action. |

When retrying, look for new evidence between attempts. Change the approach, wait for a respawn or restock, or switch to an observed alternate supply source when the prior action keeps making no progress. Record which fallback ran and what it achieved. [Audit fields](../../sdk/audit-trace.ts) · [SDK action results](../../sdk/API.md) · [Shared quest helpers](../../control/tasks/quests/shared.ts)

## Turn each live failure into a local replay

Start with the Fleet Desk audit and identify the failing revision and the last confirmed handoff. Capture the phase, journal stage, tick, tile and plane, HP, inventory, equipment, actual dispatch, expected change, and observed feedback. Recreate that state before changing the script. Include the original contention, timing, or interruption when it affected the result. After the fix, replay the original failure and continue beyond it. Record every verified handoff and the first subsequent failure. Count a later retry as a distinct attempt. If several failures share a helper, inspect its other calls in this quest and replay the affected transitions. [Hosted audit workflow](../../AGENTS.md#audit-hosted-activities-over-https) · [Ikov exit and finish](../../control/tasks/quests/temple-of-ikov.ts)

## Close out verification

1. Run `bun test control/tasks/quests` and `bun run check`. Run the targeted Fleet Desk plan tests when changing verification metadata. Record isolated rerun results alongside the full-suite result. [Quest regressions](../../control/tasks/quests) · [Fleet Desk plan tests](../../control/dashboard-plan.test.ts) · [Development checks](../../README.md#development-checks)
2. Mark **Ready for VPS test** in the Issue and [Quest progress](quest-progress.md) when every required stage and overlapping pair has passed its applicable suite cases on [its current dependencies](scoped-validation.md#decide-what-to-rerun) and the death and catastrophic loss tests, known failure replays and completed-account rerun pass. Record any outstanding case as a local no-go.
3. The user starts the end-to-end run on the VPS with the pinned candidate and an eligible account with an untouched quest journal. Confirm the completed journal, expected reward or quest-point change, clean process exit, attached client, and closed reward window and dialogue. Check for dialogue again after dismissing the reward window. [Completion wrapper](../../control/tasks/quests/toolkit-quest.ts)
4. When the user reports the VPS verification result, update the Issue and [Quest progress](quest-progress.md). Mark **Go for production** only after the user confirms the same candidate passed end to end. Record **No-go for production** when a required check is pending or failed. Set `verification: 'verified'` in `control/dashboard-task-catalog.ts` after the production go, keeping the quest ID and script path. [Task catalog](../../control/dashboard-task-catalog.ts) · [Fleet Desk rendering](../../control/public-status-controls.js)
5. For a Fleet Desk release, compare the deployed script and changed helpers with the tested versions. Record the commit and checksums. Confirm the task is registered under the expected catalog ID, preflight matches its prerequisites, and Fleet Desk serves the intended revision. Report local results and the user-started VPS result in the quest Issue. [Fleet Desk updates](../../control/README.md#fleet-desk-updates) · [Audit history](../../control/README.md#activity-audit-history)
