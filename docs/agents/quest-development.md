# Quest Development

**Develop and qualify quests in [local lockstep](lockstep.md#choose-the-clock).** Cover each required checkpoint, reachable adjacent pair and recovery branch. Reserve native 400 ms runs for specific timing questions. Follow the [script lifetime and audit guidance](script-project.md#script-lifetime-and-audit-evidence) from the first checkpoint. Verify individual journal stages and overlapping pairs in an isolated world in the local workspace. The user starts the final end-to-end test on the VPS and reports the result. [Quest progress](quest-progress.md) · [Fleet Desk task catalog](../../control/dashboard-task-catalog.ts)

## Resolve supplies first

Start with the [quest supply audit](quest-supplies.md) and register each
reusable source with the shared resolver. A successful stocked playthrough
only proves the stocked route. Before promoting a quest, run the controller
with partial stock and with no usable supply in either inventory or bank.
Exercise each representative I02 provider, verify the actual change, proceed
through the consuming step and reload. Record blocked cases separately.
Keep the audit and [evidence checks](../../control/quest-supply-audit.test.ts)
current and run `bun run test:progression`. Keep unique story steps in the quest.

## Open a quest development Issue

Begin the issue body with the [mandatory agent handoff](script-project.md#mandatory-agent-handoff). When resuming an existing quest, read or restore **Agent handoff — start here** first. Include the next journal stage, pair or fallback case, its seed or entry state, exact game effects and required test gate. Refresh the handoff after each assignment and merge, preserving the stage tables and prior evidence.

Link the [item source index](script-project.md#specify-and-test-item-fallbacks) and name open fallback gaps. Each consuming stage or pair references the applicable source IDs and its required effects. Keep the case plan and separate offline, pickup and route evidence in the project.

Open a tracking issue and link it from [Quest progress](quest-progress.md). Use the [shared issue template](../../.github/ISSUE_TEMPLATE/script-project.md). Preload every declared quest checkpoint and adjacent pair in the dated **Stage and pair status** table. Use green for qualified, yellow for planned, ready, running or needing recheck, and red for failed or blocked. Keep the status word beside the indicator. Use the **Release status** table for exploratory gameplay, local suite qualification, end-to-end verification and deployment. Keep historical results and earlier handoffs under **Evidence and history**. [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

## Count local stage and pair results

On every new or resumed quest, compare the last passing result for each checkpoint with the proposed checkout. A new commit alone leaves that result intact. Apply the [retain or requalify table](scoped-validation.md#decide-what-to-rerun) to prep, journal, scene and finish checkpoints and their adjacent pairs. Identify the affected rows and the changed input in the issue before rerunning gameplay.

1. Start lockstep development at any legal quest stage by seeding a disposable account at that entry. Observe, implement and test that stage on its own. For verification, run the normal controller in the local workspace. Verify the starting state after login and record the observed journal handoff and other completion criteria. Use the [closest legal seed and current evidence](script-project.md#choose-the-test-boundary). The repository owner can explicitly require a longer run. Set the bench to stop after the target handoff into verified work.
2. [Write the stage's test tasks from gameplay](script-project.md#write-checkpoint-test-tasks-from-gameplay). Qualify the stage when its clean control and every applicable case and planned variant produce their declared outcomes without in-run assistance in one fresh, unfiltered campaign with `--lockstep --qualify-lockstep` on stable inputs. Require `gate: lockstep-pass`. Ordinary lockstep development runs, filtered cases and seeded replays earn zero fresh credit. For a fault case, require evidence that the trigger fired and the recovery or safe block was observed. Record the SHA-256 of the quest script and participating helpers. A failed, partial or assisted campaign leaves the row unqualified. Preserve its receipts and use [scoped validation](scoped-validation.md) to determine which rows require another campaign.
3. Develop adjacent handoffs in lockstep by seeding the first stage and running both in one invocation. For final pair qualification, verify both individual stages on current inputs and run the full pair with `--lockstep --qualify-lockstep`. Declare scopes for both stages and supply their current qualifying results with `--qualified LEFT RIGHT`. Write cases for how the first hands journal, items, location and interface state to the second. Verify both handoffs and complete the pair's applicable suite cases and planned variants. Apply this to each reachable overlap, such as stages 1 and 2, then 2 and 3.
4. Require one passing [representative I02 route per distinct travel, acquisition or recovery behavior](script-project.md#specify-and-test-item-fallbacks) and replay known failures on the candidate. Record the setback, the controller's recovery and the next confirmed handoff. Record a completed-account rerun separately and verify it exits cleanly with the same quest points and no duplicate reward.
5. Run the [seeded death and catastrophic loss tests](#verify-death-and-catastrophic-loss). Record each outcome separately from the fresh stage and pair counts. A restart-only recovery leaves this requirement unmet.
6. Record whether a native timing check is needed and why. For a risk such as a Lite observation arriving after a dispatch or two clients contesting a spawn, replay the smallest relevant case with `--realtime --seed N --case ID` at 400 ms. Verify the actual timing condition, recovery and saved result. These receipts answer the timing question only. A missing or failed required timing check keeps VPS readiness open.

For each attempt, record its fixture, checksums, start and finish times, exit code or planned stop, and final observed state. Record verified passes, partial results, failures, expected prerequisite blocks, and interruptions. Update the issue row, its stage report, and the report for each test that ran. [Quest Bench Fixtures](quest-bench-fixtures.md) · [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

## Bring up a playable local account

### Prepare the shared bench

Use a full checkout of [notdiogenes/rs-sdk](https://github.com/notdiogenes/rs-sdk) and record the commit. Use the Bun version pinned in CI and record the version used. Run `bun install --frozen-lockfile` at the root and in `server/engine`, `server/webclient`, and `server/gateway`. In `server/engine`, run `BUILD_VERIFY=false bun run build` to pack the game content. Finish builds and type checks before gameplay. From the root [run one wired quest case](lockstep.md#run-one-case). The bench starts the engine, gateway and Lite client, seeds the account and checks the save on reload.

### Manual real-time diagnostics

Use this setup only when the test needs a manually attached client or shared world. Record why it is needed. Direct runs earn no bench qualification credit.

1. In `server/engine`, run `bun run start` at the default 400 ms tick. Wait for `http://127.0.0.1:8888/api/version` to answer and record the game revision. [CI setup](../../.github/workflows/ci.yml) · [Engine setup](../../README.md#running-the-server-locally) · [Tick configuration](../../server/engine/src/util/Environment.ts)
2. Start a separate gateway with `(cd server/gateway && LOGIN_SERVER=false GATEWAY_HOSTNAME=127.0.0.1 bun run gateway)`. From the root, run `bun bots/create-bot.ts questtest --local` and then `bun server/webclient/src/lite/runner.ts questtest` in its own terminal. Verify that the generated `bot.env` points to `SERVER=localhost:8888` and `GATEWAY_URL=ws://localhost:7780`. Keep the client attached. Record the Lite backend and use the same backend as the live run being reproduced when available. Record differences in game revision, client backend, or starting state that affect what the replay covers. [Gateway canary](../../server/lite-rust/integration/pool-canary.ts) · [Account generator](../../bots/create-bot.ts) · [Lite runner](../../server/webclient/src/lite/runner.ts) · [Fleet Desk runtime pools](../../control/dashboard-runtime-pools.ts)
3. Run `bun sdk/cli.ts questtest state --json` twice. Check that the player is in game and ticks advance. If there is no state, check the gateway address, credentials, Lite login, and registration. For a revision or CRC error, confirm that Lite and the engine match the intended checkout and retry with a fresh, writable `RS_LITE_CACHE_DIR`. For a new account, run `bun --env-file=bots/questtest/bot.env control/tasks/skip-tutorial.ts` and recheck the position. [CLI diagnostics](../../sdk/cli.ts) · [Lite login and cache](../../server/webclient/src/lite/session.ts) · [Tutorial task](../../control/tasks/skip-tutorial.ts)

## Derive each stage from observed state

Read the quest's RuneScript, its journal, and an existing quest helper. List entry states for the untouched journal, every intermediate stage, and completion. Give each stage an entry check, action, result to observe, and a resume path. Use the journal with exact item IDs and counts, worn gear, and the player's tile and plane. Confirm each item transfer, kill, door crossing, teleport landing, and journal advance before proceeding. When an action observation window ends, read fresh state before repeating an action that can consume supplies or advance the quest. [Quest RuneScript](../../server/content/scripts/quests) · [SDK dispatch semantics](../../AGENTS.md#sdk-api-reference)

Build out the test tasks for each stage as you explore it from its own seeded entry. Record what actually advances it, where a player can resume and what combat, dialogue, missing items or partial effects can interrupt it. Bring those findings into the issue and the suite before qualifying the stage or pair. [Checkpoint test task workflow](script-project.md#write-checkpoint-test-tasks-from-gameplay)

Launch the normal entry point with `game.start_script` in the [bench adapter](script-project.md#run-and-replay-a-campaign). For a manually attached diagnostic client only, use `RS_ACTIVITY_AUDIT=1 bun --env-file=bots/questtest/bot.env control/tasks/quests/<quest>.ts`. Publish a readable activity label at startup, at major stages, and while waiting for supplies, respawns, or a partner. Keep stage IDs stable in audits. Record the action actually dispatched, its expected effect, and the resulting state or failure feedback. [Audit fields](../../sdk/audit-trace.ts)

Use the quest's own evidence to confirm an interaction. Capture the message baseline before dispatch so an older result cannot satisfy the wait. When a generic SDK action cannot recognize a quest-specific effect, use the exact SDK dispatch and wait for that effect. If RuneScript uses an item-on-NPC trigger, exercise that interaction directly. The wool helper uses shears on the sheep and confirms the wool gain. [Bench examples](quest-bench-fixtures.md) · [Wool helper](../../control/tasks/quests/wool.ts) · [SDK action results](../../sdk/API.md)

## Exercise failure and recovery branches

Use one [scenario plan](lockstep.md#which-test-takes-priority) for the stage across both clocks. Identify applicable failure branches in RuneScript and the SDK actions it uses. Exercise expected failures and combinations at irreversible handoffs. For chance-based actions, [separate quest correctness from coverage](lockstep.md#read-the-result). Keep evidence of each required setback, the controller's response and the next observed handoff. If a necessary setback never occurs, use a focused fixture. A different sequence of rolls alone requires no rerun. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

| Exercise | Verify |
| --- | --- |
| Stale or delayed state, reconnect, stop midway through a handoff | Wait for fresh state. Re-read the journal, life, tile, inventory, and equipment. Resume on the saved account and observe the next handoff. [Runner](../../sdk/runner.ts) |
| Death and catastrophic loss | Require a new life, the declared recovery action and its handoff in the same invocation. [Required fixtures](#verify-death-and-catastrophic-loss) |
| Wandering or absent NPC, occupied target, open or closed door, wrong side or plane, late landing | Rescan the options and reachable approaches. Inspect the actual action and verify arrival. [Shared movement helpers](../../control/tasks/quests/shared.ts) |
| Delayed, stale, unexpected, or interrupted dialogue | Match the current text. Re-read stale pages, cap repeats without progress, and reopen a handoff when its outcome is still missing. Exercise a retry prompt that arrives after the initial action. [Shared dialogue helpers](../../control/tasks/quests/shared.ts) |
| Full backpack, empty bank, zero coins, duplicate item names, depleted shops, contested drops | Match exact IDs and counts. Preserve quest items and exercise the applicable acquisition and replacement paths. [Supply helpers](../../control/tasks/quests/shared.ts) |
| Missing non-melee prerequisites, damage during play, depleted food or prayer, missing or delayed partner | Verify prerequisites and loadout before a dangerous commitment. Exercise supported fallback loadouts, retreat or resupply, and both roles for a partnered quest. [Combat planning](../../control/tasks/quests/quest-combat.ts) |

### Verify death and catastrophic loss

Run the [script recovery tests](script-project.md#test-death-and-catastrophic-loss) across seeded preparation, intermediate journal and scene stages, and the reward boundary. Include the highest-risk crossing or encounter. Trigger death during play and again at the same stage. An exit on any death fails the test. Keep the original controller and client attached. [Player state](../../sdk/types.ts) · [Local fixtures](quest-bench-fixtures.md#fixture-setup)

Compare the pre-death and respawn ticks, life IDs, HP, tile, plane, inventory and equipment. Re-read the journal and check bank stock before choosing the next step. Exercise loss of quest items, tools, food and travel supplies with and without banked replacements. Verify each replacement exercised by this case by ID and count. Prove a new return route or transition as a pair when needed. Stop after the observed handoff into the verified chain. Seed already verified prerequisites for later checkpoints and preserve completed steps and retained items.

Trigger death immediately before reward credit and after credit while the receipt is outstanding. Verify the completed journal, exact quest-point delta, closed interfaces and zero duplicate rewards. Publish the audit evidence and identify any probe stopped at a named handoff. [Reporting workflow](script-project.md#publish-test-reports-and-update-the-issue)

### Verify movement and partial effects

Exercise quest doors, gates, ladders, lifts, and other interactions that change location, inventory, or journal. Start on each side used by the quest. Include a transition that triggers during approach and one that arrives after the first observation window. Check the object ID and option that actually dispatched. Wait for the tile, plane, or region to change before issuing another action. If a walker can click the wrong object or repeat a crossing, approach from a safe tile and issue the exact interaction. Exercise lost or unequipped quest gear before transitions that depend on it. [SDK actions](../../sdk/actions.ts)

Treat partial effects as stage inputs. Exercise a failed action that opens a retry prompt, a movement setback that costs HP, a failed craft that consumes materials, and an interrupted handoff that depends on equipped gear, wherever the quest supports those outcomes. Confirm that recovery handles the changed state and reaches the next handoff. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

Reproduce awkward start tiles as well as clean approaches. Preserve the observed crossing in the audit even if a later step fails. [Movement examples](quest-bench-fixtures.md#temple-of-ikov)

### Use disposable checkpoint accounts

When a failure leaves a usable save, copy the save to an isolated profile and use the same starting tile, journal stage, and gear for the replay. Record where the copy actually loads. For a synthetic fixture, use the save generator to set only the state the checkpoint needs and confirm it after login. Label each run by its start condition. A new character seeded beside the final boss is a final-encounter checkpoint even when it earns the quest reward. [Save generator](../../sdk/test/utils/save-generator.ts) · [Ikov checkpoint fixtures](https://github.com/notdiogenes/rs-sdk/blob/543cf4f098cb8ce9def007791132af62f78ce0a7/sdk/test/benchmarks/temple-of-ikov-fixture.ts)

Set up synthetic fixtures before launching the quest. When a fixture needs staff commands, use a disposable non-production world and grant only the state the fixture needs. Record the commands, starting journal and tile, items and equipment, and the outcome being tested. [Fixture setup](quest-bench-fixtures.md#fixture-setup)

## Source every required item in game

Apply the [shared requirements workflow](script-project.md#specify-and-test-item-fallbacks) and [source stopping rule](lockstep.md#when-to-stop-looking-for-sources). Keep journal-specific choices and exchanges in the quest. Move reusable fallback logic into a shared helper with a quantity parameter and regression tests.

List each required item's exact ID, minimum count, first stage that needs it, and whether the quest can consume or lose it. Include payments, tools, food, weapons, runes, transport supplies, and replacements for quest items. Verify reachable sources on the supported build using local RuneScript, maps, skill configs, drops, and shop stock. [Quest scripts](../../server/content/scripts/quests) · [Maps](../../server/content/maps) · [Drop tables](../../server/content/scripts/drop%20tables) · [Supply helpers](../../control/tasks/quests/shared.ts)

- Check carried, equipped and banked supplies. Rank the routes needed for supported builds and recovery paths. For a single source, exercise a missing NPC, spawn or restock followed by successful recovery.
- Cover dependencies of each fallback. Earn coins for an unavoidable purchase and verify the balance. Pickpocket compatible NPCs, switch when unavailable, and account for food and health. When gathering or crafting is the fallback, verify the required tools, skill levels, and intermediate materials before starting it. [Pickpocket loot](../../server/content/scripts/skill_thieving/configs/pickpocking/pickpocket.dbrow)
- Verify each withdrawal, purchase, pickup, craft, and coin gain from fresh inventory. Recalculate the outstanding amount after a partial fill, interruption, failed craft, or item loss. Bank clutter while preserving quest items and fallback tools. Under contention, wait for a meaningful respawn or restock and switch to another verified source when available. Audit the source tried, item ID, count obtained, outstanding quantity, and last result. [Supply helpers](../../control/tasks/quests/shared.ts) · [Activity audit](../../sdk/audit-trace.ts)
- Check the downstream handoff after a fallback. Verify the required items and gear at the next step, then observe the expected consumption, movement, or journal change. Exercise partial supplies as well as a completely missing loadout. [Supply handoff examples](quest-bench-fixtures.md#temple-of-ikov)

## Choose local stage fixtures

Hold the checkout, engine and gateway fixed for comparable accounts. Develop and qualify the cases below in lockstep. Keep [targeted timing evidence](lockstep.md#choose-the-clock) separate. Give each account its own `bot.env`, Lite client, and audit log. Verify attachment and advancing ticks before launch. Capture the commit, game revision, client backend, start tile and plane, journal, stats, current and maximum HP, inventory, and equipment. Finish fixture setup before launching the controller.

| Profile | Fixture and expected outcome |
| --- | --- |
| All profiles | Verify 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints as [base levels](script-project.md#account-baseline). Record current HP separately. |
| Eligible entry | Seed only the other stats, journal progress and gear needed for the legal stage entry. |
| Full backpack | Fill all 28 slots after preparing the account. Verify that the script banks clutter, preserves quest items and required supplies, and completes with enough room for later handoffs. |
| Supply recovery (empty bank) | Start the targeted acquisition stage with an eligible build, an empty bank and backpack, empty equipment slots, and zero coins. Verify the baseline after login and before any acquisition. Use a partial-supply fixture when the stage needs an item carried forward from a previous handoff. |

In an empty-bank test, the preparation or quest script earns its own coins and acquires its loadout through gameplay. Do not seed, grant, transfer, or restore coins, required items, or equipment. If the fixture needs eligible stats or a completed prerequisite quest, record that setup before login and leave the bank, backpack, equipment, and coin balance empty. Use item grants and stocked saves only for stocked or checkpoint tests.

For a preparation-only run, audit each in-game source and the resulting loadout. Stop at the agreed journal stage, log out, and reload to verify the saved state.

Retain maxed melee. Omit a trainable skill prerequisite and require [same-run recovery](script-project.md#trainable-prerequisites) through the saved handoff. Test the prior journal state as well as a fresh start. Reserve expected blocks for documented unavailable paths after checking eligible alternatives. For partnered quests, cover both roles and missing or delayed partners. [Combat planning](../../control/tasks/quests/quest-combat.ts)

Force the applicable depleted or unaffordable shops, contested spawns or drops, and consumed or lost items after a stage transition. Use a separate case when the controller takes a different travel, acquisition, or recovery path. Screen representative locations offline from the seeded stage entry. A local teleport or position seed can verify a pickup separately. Qualify the representative with normal gameplay travel, the exact acquisition and the saved handoff. Record each observed acquisition and the exact ID and quantity held before the next handoff. Track the time spent searching, banking, traveling, and returning to the same unproductive source. [Shared regressions](../../control/tasks/quests/shared.test.ts)

For example, [Merlin’s bread regression](../../control/bench/projects/merlins-crystal/item-fallbacks.md#bread-and-its-dependencies) starts with no carried or banked bread. Force a missing Baker row and zero stock in separate cases. Verify the next eligible route yields item `2309` and protects it from healing. Repeat for replacement after loss. Verify the beggar consumes one loaf and the player receives one Excalibur. Preserve the original failure alongside new evidence in the issue.

Choose launch offsets for the contention being tested. Use the [cohort launcher](../../control/bench/run-quest-cohort.sh) from the repository root after attaching the local Lite clients. It records each planned offset, actual launch and finish times, exit code, and audit log. [Launcher usage](quest-bench-fixtures.md#launch-a-local-cohort)

### Force setbacks and monitor progress

**No scheduled timeout.** Never use elapsed time to terminate a quest, preparation step, stage, pair, recovery or gameplay test. Apply the [script lifetime rule](script-project.md#script-lifetime-and-audit-evidence) to controller and harness alike. A planned checkpoint stop requires the observed handoff. Use the closest legal seed and the [declared test boundary](script-project.md#choose-the-test-boundary) so a focused run need not wait through already verified gathering.

- Let dependable progress reach its goal. A coin count that keeps increasing, a combat NPC with a scripted respawn, and a resource with a known restock should keep the quest or preparation leg running as long as the account and world remain healthy. Wait for the observed coin total, NPC, or stock without a wall-clock deadline. Keep passive waits outside action retry budgets. Keep the current count, target, or respawn in the activity label or audit. Check liveness independently. Treat a lost client, an unsafe player state, or evidence that the source cannot work as a recovery problem. Exercise a wait that exceeds the previous budget and confirm the script advances when the result arrives. [Runner and signals](../../sdk/runner.ts) · [Supply helpers](../../control/tasks/quests/quest-world-supplies.ts)
- Stop only the quest process at a named audit phase. Leave Lite attached and restart the same script on the same account. Confirm that it reacquires the journal and inventory, then completes the next handoff without further intervention. For a disconnect, verify fresh state and moving ticks before resuming. Record seeded-checkpoint results as stage-entry checks. [Runner and signals](../../sdk/runner.ts)
- Put accounts in contention for an NPC, door, ore rock, ground item, or shop stock. Confirm that retries wait for a relevant state change and that eligible late drops and respawns are still usable. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)
- Exercise low-health crossings and missing supplies. On repeated deaths, reassess the route, health and loadout before trying again. Verify [same-run recovery](#verify-death-and-catastrophic-loss). [Quest combat](../../control/tasks/quests/quest-combat.ts)
- Watch for repeated actions without state change, extra bank trips, repeated deaths, and unclear waits. If several accounts slow together, check engine tick movement, client connectivity, and host memory. Reduce simultaneous cohorts and replay at a stable tick rate before attributing the slowdown to the script. [Activity audit](../../sdk/audit-trace.ts)

### Reproduce uncontested runs on isolated worlds

Use one shared real-time world for contention tests that require multiple clients. For uncontested replays, give each world its own engine and gateway ports, save profile, and writable Lite cache. Use headless Lite, start worlds in waves when CPU or memory is tight, and keep the engine tick rate fixed across comparable runs. Keep one quest controller per account and use read-only state queries for monitoring. [Lite runner](../../server/webclient/src/lite/runner.ts) · [Isolated replay example](quest-bench-fixtures.md#temple-of-ikov)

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

Start with the Fleet Desk audit and identify the failing revision and the last confirmed handoff. Capture the phase, journal stage, tick, tile and plane, HP, inventory, equipment, actual dispatch, expected change, and observed feedback. Recreate that state in lockstep before changing the script. When a timing race or client coordination affects the result, confirm the same case at 400 ms. Include the original contention, timing, or interruption when it affected the result. After the fix, replay the original failure and continue beyond it. Record every verified handoff and the first subsequent failure. Count a later retry as a distinct attempt. If several failures share a helper, inspect its other calls in this quest and replay the affected transitions. [Hosted audit workflow](../../AGENTS.md#audit-hosted-activities-over-https) · [Ikov exit and finish](../../control/tasks/quests/temple-of-ikov.ts)

## Identify an exploratory bot-test candidate

Use the **Lockstep Verified** catalog label once a full local route has completed without in-run assistance and the saved journal and reward persist on reload. Link the actual receipt and account profile; retain its original revision and record any current-input gaps. The display label records local evidence, including an earlier passing revision, not fresh cohort qualification or a guarantee of the current release. Keep the reviewed source-campaign and production gates separate. **Verified** still requires the owner-confirmed hosted result. See the [quest tracker](quest-progress.md).

Do not wait for the full stage-and-pair qualification matrix before telling the owner that an additional quest is suitable for an **exploratory bot test**. This is a separate, explicitly labeled milestone, not `Ready for VPS test` or production approval. Require an observed unassisted local full-route completion and reload on matching current production inputs, a same-save completed-account rerun, representative source and recovery evidence for the tested account profile, and no unresolved known blocker on its normal route. Record the exact account prerequisites, tested revision, uncovered branches and any required timing checks still open. An older receipt with unexamined changed inputs is not enough. Use [scoped validation](scoped-validation.md) to retain matching evidence. Keep the local gate and release rows open until all their own requirements pass.

Notify the owner as soon as the first candidate meets that milestone. The owner chooses whether to run it early on Fleet Desk with an eligible untouched journal. Do not count that exploratory test as full qualification or silently deploy a different candidate. Continue the outstanding local scenarios and pairs, and record any hosted failure as a new regression. If the candidate has a known blocking failure, keep the exploratory row `Needs recheck` until reproduced and resolved.

## Close out verification

1. Run `bun test control/tasks/quests` and `bun run check`. Run the targeted Fleet Desk plan tests when changing verification metadata. Record isolated rerun results alongside the full-suite result. [Quest regressions](../../control/tasks/quests) · [Fleet Desk plan tests](../../control/dashboard-plan.test.ts) · [Development checks](../../README.md#development-checks)
2. Mark **Ready for VPS test** in the Issue and [Quest progress](quest-progress.md) when every required stage and overlapping pair has qualified in fresh lockstep campaigns on [its current dependencies](scoped-validation.md#decide-what-to-rerun) and all required source, death, catastrophic loss, known failure, completion and completed-account checks pass. Link the timing decisions and any required 400 ms receipts. Confirm each recovery ran unassisted through the declared handoff and reload. Record any outstanding case as a local no-go.
3. The user starts the end-to-end run on the VPS with the pinned candidate and an eligible account with an untouched quest journal. Confirm the completed journal, expected reward or quest-point change, clean process exit, attached client, and closed reward window and dialogue. Check for dialogue again after dismissing the reward window. [Completion wrapper](../../control/tasks/quests/toolkit-quest.ts)
4. When the user reports the VPS verification result, update the Issue and [Quest progress](quest-progress.md). Mark **Go for production** only after the user confirms the same candidate passed end to end. Record **No-go for production** when a required check is pending or failed. Set `verification: 'verified'` in `control/dashboard-task-catalog.ts` after the production go, keeping the quest ID and script path. [Task catalog](../../control/dashboard-task-catalog.ts) · [Fleet Desk rendering](../../control/public-status-controls.js)
5. For a Fleet Desk release, compare the deployed script and changed helpers with the tested versions. Record the commit and checksums. Confirm the task is registered under the expected catalog ID, preflight matches its prerequisites, and Fleet Desk serves the intended revision. Report local results and the user-started VPS result in the quest Issue. [Fleet Desk updates](../../control/README.md#fleet-desk-updates) · [Audit history](../../control/README.md#activity-audit-history)
