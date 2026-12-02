# Quest Development

Use this guide when implementing, fixing, or verifying an RS SDK quest script. The candidate revision must complete the quest locally from an untouched journal before it is enabled in Fleet Desk. Also demonstrate recovery from the applicable failure branches on that revision, including failures seen live. Use controller runs and journal evidence to decide readiness. [Fleet Desk task catalog](../../control/dashboard-task-catalog.ts) · [Quest completion wrapper](../../control/tasks/quests/toolkit-quest.ts)

## Bring up a playable local account

1. Use a full checkout of [notdiogenes/rs-sdk](https://github.com/notdiogenes/rs-sdk) and record the commit. With Bun 1.3.14, run `bun install --frozen-lockfile` at the root and in `server/engine`, `server/webclient`, and `server/gateway`. In `server/engine`, run `BUILD_VERIFY=false bun run build` to pack the game content, then `bun run start`. Keep the default 400 ms tick for verification runs. Wait for `http://127.0.0.1:8888/api/version` to answer and record the game revision. [CI setup](../../.github/workflows/ci.yml) · [Engine setup](../../README.md#running-the-server-locally) · [Tick configuration](../../server/engine/src/util/Environment.ts)
2. Start a separate gateway with `(cd server/gateway && LOGIN_SERVER=false GATEWAY_HOSTNAME=127.0.0.1 bun run gateway)`. From the root, run `bun bots/create-bot.ts questtest --local` and then `bun server/webclient/src/lite/runner.ts questtest` in its own terminal. Verify that the generated `bot.env` points to `SERVER=localhost:8888` and `GATEWAY_URL=ws://localhost:7780`. Keep the client attached. Record the Lite backend and use the same backend as the live run being reproduced when available. Record differences in game revision, client backend, or starting state that affect what the replay covers. [Gateway canary](../../server/lite-rust/integration/pool-canary.ts) · [Account generator](../../bots/create-bot.ts) · [Lite runner](../../server/webclient/src/lite/runner.ts) · [Fleet Desk runtime pools](../../control/dashboard-runtime-pools.ts)
3. Run `bun sdk/cli.ts questtest state --json` twice. Check that the player is in game and ticks advance. If there is no state, check the gateway address, credentials, Lite login, and registration. For a revision or CRC error, confirm that Lite and the engine match the intended checkout and retry with a fresh, writable `RS_LITE_CACHE_DIR`. For a new account, run `bun --env-file=bots/questtest/bot.env control/tasks/skip-tutorial.ts` and recheck the position. [CLI diagnostics](../../sdk/cli.ts) · [Lite login and cache](../../server/webclient/src/lite/session.ts) · [Tutorial task](../../control/tasks/skip-tutorial.ts)

## Derive each stage from observed state

Read the quest's RuneScript, its journal, and an existing quest helper. List entry states for the untouched journal, every intermediate stage, and completion. Give each stage an entry check, action, result to observe, and a resume path. Use the journal with exact item IDs and counts, worn gear, and the player's tile and plane. Confirm each item transfer, kill, door crossing, teleport landing, and journal advance before proceeding. On timeout, read fresh state before repeating an action that can consume supplies or advance the quest. [Quest RuneScript](../../server/content/scripts/quests) · [SDK dispatch semantics](../../AGENTS.md#sdk-api-reference)

Run the normal quest entry point with `RS_ACTIVITY_AUDIT=1 bun --env-file=bots/questtest/bot.env control/tasks/quests/<quest>.ts`. Publish a readable activity label at startup, at major stages, and while waiting for supplies, respawns, or a partner. Keep stage IDs stable in audits. Record the action actually dispatched, its expected effect, and the resulting state or failure feedback. [Audit fields](../../sdk/audit-trace.ts)

## Exercise failure and recovery branches

For each stage, list the failure branches in RuneScript and in the SDK actions it uses. Choose a local fixture that reaches each applicable branch and record the result that proves recovery. Exercise expected failures and combinations at irreversible handoffs. For a chance-based action, keep a replay in which the failure actually occurs. The audit should show the failure, what the script changed or waited for, and the next observed handoff. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

| Exercise | Verify |
| --- | --- |
| Stale or delayed state, reconnect, stop midway through a handoff, death | Wait for fresh state. Re-read the journal, life, tile, inventory, and equipment. Resume on the saved account and observe the next handoff. [Runner](../../sdk/runner.ts) · [Quest combat](../../control/tasks/quests/quest-combat.ts) |
| Wandering or absent NPC, occupied target, open or closed door, wrong side or plane, late landing | Rescan the options and reachable approaches. Inspect the actual action and verify arrival. [Shared movement helpers](../../control/tasks/quests/shared.ts) |
| Delayed, stale, unexpected, or interrupted dialogue | Match the current text. Re-read stale pages, cap repeats without progress, and reopen a handoff when its outcome is still missing. Exercise a retry prompt that arrives after the initial action. [Shared dialogue helpers](../../control/tasks/quests/shared.ts) |
| Full backpack, empty bank, zero coins, duplicate item names, depleted shops, contested drops | Match exact IDs and counts. Preserve quest items and exercise the applicable acquisition and replacement paths. [Supply helpers](../../control/tasks/quests/shared.ts) |
| Low stats or HP, depleted food or prayer, missing or delayed partner | Verify prerequisites and loadout before a dangerous commitment. Exercise supported fallback loadouts, retreat or resupply, and both roles for a partnered quest. [Combat planning](../../control/tasks/quests/quest-combat.ts) |

### Verify movement and partial effects

Exercise quest doors, gates, ladders, lifts, and other interactions that change location, inventory, or journal. Start on each side used by the quest. Include a transition that triggers during approach and one that arrives after a timeout. Check the object ID and option that actually dispatched. Wait for the tile, plane, or region to change before issuing another action. If a walker can click the wrong object or repeat a crossing, approach from a safe tile and issue the exact interaction. Exercise lost or unequipped quest gear before transitions that depend on it. [SDK actions](../../sdk/actions.ts)

Treat partial effects as stage inputs. Exercise a failed action that opens a retry prompt, a movement setback that costs HP, a failed craft that consumes materials, and an interrupted handoff that depends on equipped gear, wherever the quest supports those outcomes. Confirm that recovery handles the changed state and reaches the next handoff. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)

### Use disposable checkpoint accounts

On an isolated non-production engine, the default debug prefix is `~` and `::~maxme` and `::~quests` are available at staff level 4. Standalone logins start at staff level 0. Explicitly provision staff on the isolated engine for fixtures that need it. Prefer narrow commands such as `::setstat <skill> <level>`, `::give <item-debugname> <amount>`, and `::tele <plane>,<map-x>,<map-z>,<tile-x>,<tile-z>`. Record setup commands, starting journal and tile, items and equipment, and the outcome the fixture verifies. Do setup before launching the quest. Keep checkpoint outcomes separate from uninterrupted completions. [Command handler](../../server/engine/src/network/game/client/handler/ClientCheatHandler.ts) · [Default prefix](../../server/engine/src/util/WorldConfig.ts) · [Standalone login](../../server/engine/src/server/login/LoginThread.ts) · [Quest commands](../../server/content/scripts/_test/scripts/cheats/cheat_quest.rs2)

## Source every required item in game

List each required item's exact ID, minimum count, first stage that needs it, and whether the quest can consume or lose it. Include payments, tools, food, weapons, runes, transport supplies, and replacements for quest items. Verify reachable sources on the supported build using local RuneScript, maps, skill configs, drops, and shop stock. [Quest scripts](../../server/content/scripts/quests) · [Maps](../../server/content/maps) · [Drop tables](../../server/content/scripts/drop%20tables) · [Supply helpers](../../control/tasks/quests/shared.ts)

- Check carried, equipped, and banked supplies. Buy from reachable, stocked NPC shops when affordable. If buying fails, use verified alternate stock, ground spawns, NPC handouts, gathering, drops, crafting, or refills. For a single source, document it and handle a missing NPC, spawn, or restock.
- Cover dependencies of each fallback. Earn coins for an unavoidable purchase and verify the balance. Pickpocket compatible NPCs, switch when unavailable, and account for food and health. When gathering or crafting is the fallback, verify the required tools, skill levels, and intermediate materials before starting it. [Pickpocket loot](../../server/content/scripts/skill_thieving/configs/pickpocking/pickpocket.dbrow)
- Verify each withdrawal, purchase, pickup, craft, and coin gain from fresh inventory. Recalculate the outstanding amount after a partial fill, interruption, failed craft, or item loss. Bank clutter while preserving quest items and fallback tools. Under contention, wait for a meaningful respawn or restock and switch to another verified source when available. Audit the source tried, item ID, count obtained, outstanding quantity, and last result. [Supply helpers](../../control/tasks/quests/shared.ts) · [Activity audit](../../sdk/audit-trace.ts)

## Benchmark a mixed cohort on one local world

Use the same checkout, engine, gateway, and 400 ms tick for each account. Give each account its own `bot.env`, Lite client, and audit log. Verify attachment and advancing ticks before launch. Capture the commit, game revision, client backend, start tile and plane, journal, stats, current and maximum HP, inventory, and equipment. Start uninterrupted runs from `not-started` with all fixture setup finished before launch.

| Profile | Offset | Fixture and expected outcome |
| --- | --- | --- |
| Starter | +0 s | Verify combat level 3 and 10 HP. Expect completion on a supported starter route or a clear prerequisite or loadout failure before a dangerous commitment. |
| Trained | +0 s | Use a build eligible for the quest and record the actual stats and gear. |
| Full backpack | +20 s | Fill all 28 slots after preparing the account. Verify that the script banks clutter and preserves quest items. Interrupt the quest process at a named phase where recovery matters. |
| Supply recovery | Record separately | Start with an eligible build, untouched journal, empty bank, zero coins, and required supplies absent from backpack and equipment. Let the script earn coins and assemble its loadout through normal actions. |

For a larger stress cohort, five prepared accounts can launch at offsets of 0, 0, 30, 60, and 90 seconds. Where higher stats or prior quests are required, include a deliberately ineligible case and use eligible builds for completion. For partnered quests, cover both roles and missing or delayed partners. Record expected prerequisite blocks and their evidence. [Combat planning](../../control/tasks/quests/quest-combat.ts)

Force the applicable depleted or unaffordable shops, contested spawns or drops, and consumed or lost items after a stage transition. Use additional cases when one fixture cannot exercise all applicable fallbacks. Record each observed acquisition and the exact ID and quantity held before the next handoff. Track the time spent searching, banking, traveling, and returning to the same unproductive source. [Shared regressions](../../control/tasks/quests/shared.test.ts)

Launch prepared accounts from the repository root after attaching their Lite clients. Pass the quest script basename without the `.ts` extension as the first argument when running the example. It records the planned offsets, actual UTC launch and finish times, exit codes, and per-account audits.

```bash
quest="${1:?Pass the quest script basename}"
accounts=(questlow questtrained questfull)
offsets=(0 0 20)
logs="$(mktemp -d "./${quest}-bench.XXXXXX")"
start_epoch=$(( $(date +%s) + 3 ))
pids=()

for i in "${!accounts[@]}"; do
    account=${accounts[$i]}
    offset=${offsets[$i]}
    (
        delay=$(( start_epoch + offset - $(date +%s) ))
        if (( delay > 0 )); then sleep "$delay"; fi
        printf 'account=%s offset=%ss start=%s\n' \
            "$account" "$offset" "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
        if RS_ACTIVITY_AUDIT=1 bun --env-file="bots/$account/bot.env" \
            "control/tasks/quests/$quest.ts"; then
            status=0
        else
            status=$?
        fi
        printf 'account=%s exit=%s finish=%s\n' \
            "$account" "$status" "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)"
        exit "$status"
    ) > "$logs/$account.log" 2>&1 &
    pids+=("$!")
done

failed=0
for pid in "${pids[@]}"; do
    if ! wait "$pid"; then failed=$((failed + 1)); fi
done
printf 'logs=%s nonzero_exits=%s\n' "$logs" "$failed"
```

### Force setbacks and monitor progress

- Stop only the quest process at a named audit phase. Leave Lite attached and restart the same script on the same account. Confirm that it reacquires the journal and inventory, then completes the next handoff without further intervention. For a disconnect, verify fresh state and moving ticks before resuming. [Runner and signals](../../sdk/runner.ts)
- Put accounts in contention for an NPC, door, ore rock, ground item, or shop stock. Confirm that retries wait for a relevant state change and that eligible late drops and respawns are still usable. [Shared quest regressions](../../control/tasks/quests/shared.test.ts)
- Exercise low-health crossings, missing supplies, and deaths where applicable. Record respawn, lost items, journal stage, and the recovery outcome. Repeated deaths at one stage should stop with an actionable reason. [Quest combat](../../control/tasks/quests/quest-combat.ts)
- Watch for repeated actions without state change, extra bank trips, repeated deaths, and unclear waits. If several accounts slow together, check engine tick movement, client connectivity, and host memory. Reduce simultaneous cohorts and replay at a stable tick rate before attributing the slowdown to the script. [Activity audit](../../sdk/audit-trace.ts)

## Turn each live failure into a local replay

Start with the Fleet Desk audit and identify the failing revision and the last confirmed handoff. Capture the phase, journal stage, tick, tile and plane, HP, inventory, equipment, actual dispatch, expected change, and observed feedback. Recreate that state before changing the script. Include the original contention, timing, or interruption when it affected the result. After the fix, continue on the same fixture through the next observed handoff. If several failures share a helper, inspect its other calls in this quest and replay the affected transitions. [Hosted audit workflow](../../AGENTS.md#audit-hosted-activities-over-https)

## Close out verification

1. Run the candidate commit from the normal entry point on an eligible local account with an untouched journal. Let it run uninterrupted to journal-confirmed completion, including any separate reward handoff. Record the starting build, commit, audit, exit code, and completed journal. Keep the quest disabled in Fleet Desk while that completion is pending. [Completion wrapper](../../control/tasks/quests/toolkit-quest.ts)
2. Record each cohort profile, planned and actual start offset, interruption, elapsed time, exit code, and final journal. Record which forced failures were observed and which recovered through the next handoff. Report checkpoint passes, expected prerequisite blocks, and unfinished cases with their own evidence. Rerun a completed account and verify a clean exit, including late reward or cleanup where it applies. [Completion wrapper](../../control/tasks/quests/toolkit-quest.ts)
3. Run `bun test control/tasks/quests` and `bun run check`. Run the targeted Fleet Desk plan tests when changing verification metadata. Record isolated rerun results alongside the full-suite result. [Quest regressions](../../control/tasks/quests) · [Fleet Desk plan tests](../../control/dashboard-plan.test.ts) · [Development checks](../../README.md#development-checks)
4. Set `verification: 'verified'` in `control/dashboard-task-catalog.ts` after the supported cohort and eligible supply-recovery run have journal-confirmed completion, applicable fallback cases have observed evidence, known live failures replay successfully, and the completed-account rerun exits cleanly. Fleet Desk adds `· Verified` to the display name. Keep the quest ID and script path. Leave the suffix off while a supported case remains unresolved. [Task catalog](../../control/dashboard-task-catalog.ts) · [Fleet Desk rendering](../../control/public-status-controls.js)
