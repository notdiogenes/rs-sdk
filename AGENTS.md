# RS-Agent Bot Guide

## Resolve Fleet Desk update blockers

Use the [runtime comparison and recovery steps](control/README.md#runtime-compatibility-before-publishing)
when changing Fleet Desk or shared task code. Compare against the active
runtime, including earlier pending commits. Treat the publication report as
diagnostic. Resolve task-side drift in the shared implementation and test it.
For an authorized update, inspect each skipped run, preserve a pending
checkpoint's target and retry compatible runs at a safe checkpoint. Check
the resulting placement. Report any remaining blocker and affected revision.
Keep real protocol mismatches blocked. A code push does not authorize a
fleet restart, a forced update or cancelling an unrelated checkpoint.

## Account baseline

Assume every bot has 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints.
Use these base levels for new scripts, implementations and gameplay tests.
Verify them at login. A fresh account has the same melee levels. Seed other
skills, quests, equipment and supplies only as the test requires. Skip
low-melee and low-Hitpoints builds. Keep live health checks, damage,
death and recovery tests on the maxed build.
See [script project fixtures](docs/agents/script-project.md#account-baseline).

## Shared resolver and script ownership

Follow the [universal resolver roadmap](https://github.com/notdiogenes/rs-sdk/issues/216).
**Start every script with the shared resolver.** Before route work, list each
required quantity, alternative, protected item and recovery checkpoint. Link
the actual providers and missing paths in the [quest supply audit](docs/agents/quest-supplies.md).
Assume no external supplies. Inspect equipment, inventory and bank, then
resolve each shortage through shared providers. When a reusable source is
absent, implement and wire it centrally before treating the route as ready.
A local purchase loop or a missing-item exception does not close the gap.

- Keep repeatable scripts thin. Declare the desired effect, quantity, options
  and stopping condition. Search the [activity catalog](control/dashboard-task-catalog.ts),
  [planner](control/requirements.ts), [supply resolver](control/tasks/supply-requirements.ts)
  and SDK first. Extend an existing provider before adding a new one. Keep
  reusable selection, acquisition, training, banking and recovery there.
- Register prerequisites, eligibility, alternatives, inputs consumed or
  protected, expected effects and the live check for success. Use the same
  provider from Fleet Desk, prerequisite work and quest callers. Document
  any remaining caller-specific restriction and why it is necessary.
- Resolve from observed account state. Inspect unknown stock, use existing
  supplies, plan only deficits and account for rewards. Recheck after each
  effect, interruption or death. Prevent cycles and explain exhausted options
  with the unmet goal and attempted sources.
- Treat a trainable skill deficit as prerequisite work. Check carried and
  banked supply before training for a production source. At a safe checkpoint,
  use the [shared resolver](control/tasks/resolve-activity.ts), verify the
  base level, recheck supplies and finish the parent goal in the same run.
  Require a passing [low-skill regression](docs/agents/script-project.md#trainable-prerequisites).
- Assess the live inventory and equipment at every fleet activity entry.
  Reconcile surplus by item ID and required quantity at the owner's first safe
  banking checkpoint, never by a blanket name pattern. Preserve journal items,
  recovery gear and necessary inputs; do not drop them to make space. Verify
  bank transfers and actual equipment removal. Skip already-ready loadouts,
  account for banked stock before choosing batch sizes, and reduce a batch
  when protected items limit working space. Report deferred cleanup and the
  confirmed outcome in Goal Progression. Use the shared
  [loadout executor](control/tasks/loadout.ts) for new preparation paths.
- Forecast supplies through the next skill, order or quest milestone with
  [shared supply planning](sdk/supply-planning.ts). Combine compatible claims,
  credit held and banked stock, and compare reusable tools with repeated
  gathering, travel and banking. Separate the total stock target from each
  inventory load. Recalculate at verified handoffs and on resume.
- **Quests are the exception to thin scripts.** Keep each bespoke journal
  stage, dialogue, puzzle, unique interaction and safe restart in the quest
  controller. Request reusable work at legal checkpoints with protected
  inventory. Verify the stage transition before advancing or resuming.
- Test a provider independently and through its caller. Include a fresh
  maxed-melee account, partial and satisfied goals, unavailable preferred sources and
  recovery. Record missing providers and unverified handoffs in the issue.
  Apply the gameplay qualification rules below to each affected checkpoint.

## Fleet Desk task entry points

Every new or changed Fleet Desk activity must support the shared adapter.
Follow the [shared task contract](control/README.md#shared-activity-tasks-and-paired-fleet-runs).
Export `runFleetTask` from the catalog script. Only start standalone runs
under `import.meta.main`. Reuse the supplied connection, resolve account
settings and files through `taskEnv()` and `taskDirectory()` during execution,
and keep mutable task state per run. Run `bun run test:progression` to
check every catalog entry before publishing.

## Fleet Desk Goal Progression

- Scripts report decisions with the action or receipt that produced them. Use actual inputs,
  selected branches and confirmed results. Share thresholds and recipes with execution.
- The controller owns forecasts and prerequisites. Keep them separate from observed work.
  Missing evidence leaves the explanation absent. Never invent a reason in the catalog,
  browser, or audit reader from an event name, nearby timestamp or conversation.
- Run `bun run test:progression` after changing a trainer, activity contract, or Goal
  Progression. Update the generated coverage report when the catalog changes.

## Script projects and verification

**Develop and qualify every quest in [local lockstep](docs/agents/lockstep.md#choose-the-clock).**
Reserve native 400 ms quest checks for specific timing risks. Record why each
targeted replay is needed or why lockstep suffices. Follow the [script development loop](docs/agents/lockstep.md).
Read or create the [issue handoff](docs/agents/script-project.md#mandatory-agent-handoff), verify
the revision and resume at the nearest legal checkpoint. Refresh the handoff
and status table after each assignment and merge. Preserve earlier evidence.

- Finish compilation, type checking and cache builds before starting local
  gameplay. Keep them off the same machine during play, logout and reload.
  Start timing runs with one world. [Check CPU and memory](docs/agents/lockstep.md#check-cpu-and-memory)
  before increasing parallelism or diagnosing a timeout.
- Before either quest verification label is granted, exercise insufficient
  stock through the real controller and verify the acquisition or resulting
  handoff after reload. Include a non-bank source with insufficient combined
  stock. Stocked starts and expected safe blocks do not prove sourcing.
  Keep reviewed I02 receipts in the [promotion checks](control/quest-supply-audit.test.ts).
- Cover every required item and dependency. Check shared resolvers first. Stop
  source research when the supported behaviors and recovery paths are covered.
  Use [representative I02 cases](docs/agents/script-project.md#specify-and-test-item-fallbacks).
- Use the [stage scenarios](docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios)
  to decide what to prove. Use local lockstep for iteration and targeted chaos
  for discovery. [Report correctness and coverage separately](docs/agents/lockstep.md#read-the-result).
  Use focused probes for required gaps. Keep simulation and replay receipts out of qualification counts.
- [Reuse matching results](docs/agents/scoped-validation.md#decide-what-to-rerun).
  Qualify full quest cohorts with `--lockstep --qualify-lockstep` and require
  `gate: lockstep-pass`. Cover every applicable case, variant, handoff and
  unassisted recovery. Declare scopes and verify both current parents before
  qualifying a quest pair. Activities keep 400 ms `--realtime` qualification.
  Use fresh campaigns without seed or case filters. After local checks pass,
  the user starts the final VPS quest run with an untouched journal on the
  pinned candidate. Honor the requested test scope.

**Fetch hosted bot status, logs, and audit evidence through the JSON API first.**
If the user names a bot and asks what it ran, what happened, or why it is stuck,
use an HTTP client to query that bot's live audit history. This applies when
the prompt tags GitHub or supplies a dashboard link. After loading these
instructions, the first evidence query for a named bot is
`GET https://35-174-14-23.sslip.io/bots/activity?view=audit&format=json&mode=runs&bot=NAME&days=35`
with an authorized credential or session. Use the supplied dashboard link's
origin if applicable and URL-encode the bot name. Use Fleet Desk's browser
view when interactive sign-in is needed or the user asks to inspect the UI.
On a bot card, open **Diagnostics and audit history** to see **Insights** for
that bot. Use **Runs** or **Summary** for other audit views and the last tab,
**Diagnostics**, for current status and recent events. The toolbar's **Audit
history** opens fleet-wide **Insights**. Choose a bot in the **Bot** field to
inspect its diagnostics.
Follow the [hosted audit workflow](#audit-hosted-activities-over-https).
Use GitHub after collecting the runtime evidence if you need the code at the
run's revision or a requested fix. Use run links for findings about bot behavior.

For hosted headless play on `rs-sdk.maxbittker.com`, start with the
[agent quickstart](docs/agent-quickstart.md). It covers first login, Tutorial
Island, waiting for a private message from A Pirate, and verified logout.

For quest script work, follow [Quest Development](docs/agents/quest-development.md).

You're here to play the mmo game through the progressive development of botting scripts, starting small then adapting to your desires and ideas.
It is strongly recommended to get started and make the first step towards your goals, then researching and learning as you go.

## First Time Setup

**Create a new bot using the setup script:**

Ask the user for a bot name (max 12 chars, alphanumeric). If they skip, use the command without a username to auto-generate a random 9-character name.

```bash
# With custom username
bun bots/create-bot.ts {username}

# Auto-generate random username
bun bots/create-bot.ts

# Use local server (sets SERVER=localhost in bot.env)
bun bots/create-bot.ts {username} --local

# Use a custom server
bun bots/create-bot.ts {username} --server=myserver.example.com
```

This automatically creates:

- `bots/{username}/bot.env` - Credentials with auto-generated password
- `bots/{username}/lab_log.md` - Session notes template
- `bots/{username}/script.ts` - Ready-to-run starter script

### Start a Game Client (scripts only)

Scripts (`bun bots/{username}/*.ts`) and `bun sdk/cli.ts` need a running game
client; they never start one. Before running a script, start the headless lite
client in the background and leave it running:

```bash
cd server/webclient && bun install && bun src/lite/runner.ts {username}
```

It logs `Gateway connected, registering as '{username}'` once it's ready. One
process per bot; it exits non-zero if the game session ends. Without it, a
script exits with `No game client is attached`. MCP `execute_code` doesn't need
this step; it opens a browser client itself.

### Quick Start

1. Install dependencies: `bun install` (from project root)
2. Open project in your AI coding tool — the MCP server will be available automatically
3. Control your bot with suggestions.

### Tools

| Tool                           | Description                                    |
| ------------------------------ | ---------------------------------------------- |
| `execute_code(bot_name, code)` | Run code on a bot. Auto-connects on first use. |
| `list_bots()`                  | List connected bots                            |
| `disconnect_bot(name)`         | Disconnect a bot                               |

### Example

```typescript
// Just execute - auto-connects on first use
execute_code({
  bot_name: "mybot",
  code: `
    const state = sdk.getState();
    console.log('Position:', state.player.worldX, state.player.worldZ);

    const tree = sdk.findNearbyLoc(/^tree$/i);
    if (!tree) throw new Error('No nearby tree observed.');
    const result = await bot.chopTree(tree);
    return { result, inventory: sdk.getInventory() };
  `,
});
```

See `mcp/README.md` for detailed API reference.

Code runs in an async context with `bot` (BotActions) and `sdk` (BotSDK) available as globals.

## Reporting SDK Bugs

When the SDK has a bug or rough edge, first find a workaround, then file a report. One command, no auth, no permission needed:

```bash
bun sdk/bug-report.ts "incorrect results from bot.foo(), had to use raw sdk.sendFoo() instead for xyz reason."
```

Important note: The game itself is extremely well tested and complete, it's not buggy. If you can't figure out how to do something, don't blame the game, blame your assumptions and keep investigating. File a bug report _after_ you figure out
what's going on, don't just assume the game is broken because you got confused, and give up. The SDK is a thin layer on top of the game, and the game is the source of truth.

After filing the bug, keep working on your goal!

## Live bot supply purchases

Do not buy supplies from the Grand Exchange on the hosted game server.
Use banked stock, gather items in-game, or buy from NPC shops when needed.

## Session Workflow

This is a **persistent character** - you don't restart fresh each time. The workflow is:

### 1. Check World State First

Before writing any script, check where the bot is and what it has:

```bash
bun sdk/cli.ts {username}
```

This shows: position, inventory, skills, nearby NPCs/objects, and more.

**Exception**: Skip this if you just created the character and know it's at spawn.

**Tutorial Check**: If the character is in the tutorial area, call `await bot.skipTutorial()` before running any other scripts. The tutorial blocks normal gameplay.

### 2. Write Your Script

Edit `bots/{username}/script_name.ts` with your goal. Keep scripts focused on one task. you may write multiple scripts for different tasks and switch between them.

### 3. Run the Script

```bash
bun bots/{username}/script_name.ts
```

### 4. Observe and Iterate

Watch the output. After the script finishes (or fails), check state again:

```bash
bun sdk/cli.ts {username}
```

Record observations in `lab_log.md`, then improve the script.

### Audit Hosted Activities Over HTTPS

Use this workflow when asked to review a dashboard's activity history. When
the request also asks for a fix, carry the findings through to a tested script
change. For example, “Audit and improve the scripts at this dashboard” starts
at fleet scope. Add “for BOT_NAME” or “for ACTIVITY_NAME” to narrow the same
workflow.

1. **Fetch the JSON report first.** Use the origin of the dashboard or
   audit link the user gives you. If no link is supplied for this repo's fleet,
   use [Fleet Desk](https://35-174-14-23.sslip.io/bots). Keep any bot, task,
   phase, or run filters in the link unless the user specifies a different
   scope. For a run link, query `view=audit&run=RUN_ID&format=json`.
   For a named bot, query `view=audit&mode=runs&bot=NAME&days=35&format=json`.
   Add `task=TASK_ID` when the user names a script or activity. Use the
   task IDs from the run list or the
   [activity catalog](control/dashboard-task-catalog.ts) to resolve a name.
   With only a script, start with its fleet summary.
   With neither filter, start with the fleet summary and pick a recurring
   failure or a costly phase supported by individual run traces. State the
   scope you selected.
2. **Authenticate and continue with JSON.** For GETs, reuse an existing
   dashboard session or authorized control Bearer credential. If the agent
   has the dashboard credential in an authorized secret variable, POST to
   the same audit URL with `Content-Type: application/json` and populate
   the JSON `password` field from that variable at request time. Read the
   returned report and reuse its session cookie for later GETs. If the API
   returns `401` and interactive sign-in is needed, use `format=html` or
   a Fleet Desk report link for sign-in. Ask for user action once if needed,
   then return to fetching the same report as JSON.
   If access remains unavailable, report that the live run could not be
   verified. Keep credential values out of URLs, commits, logs, and reports. These reads
   work while the bot is running. Use the audit alone
   for the initial diagnosis. If asked for an audit-only or logs-only
   review, stay within that scope. If a bot is blocked and the audit has no
   corresponding run, query `view=diagnostics&bot=NAME` and read the saved plan
   when the request permits them. For browser diagnostics, open
   **Diagnostics and audit history** on the bot's card and choose **Diagnostics**,
   or use `/bots?audit=1&mode=diagnostics&bot=NAME`. A blocked plan, an interrupted run,
   and a failed script are distinct findings. Exclude bots under **Manual control**
   or **Agent control** from fleet-wide recovery. Agent-controlled runs remain
   visible in Audit history and Diagnostics for an explicitly assigned investigation.
3. **Make the supported change when requested.** Identify the script that
   produced the trace using its task ID and recorded revision. Read that
   revision to explain the behavior, then check the current implementation
   before editing. Make the smallest change that addresses the supported
   failure or inefficiency. Check shared helpers and other callers if the
   change touches them. If the trace supports several causes, state what is
   missing and add a focused diagnostic when the request allows it. Treat
   proposed causes as hypotheses until verified.
4. **Verify and report.** Exercise the changed branch with a focused test or
   controlled reproduction. When a live run is in scope, compare equivalent
   audit samples using the baseline metric selected in the audit. Keep
   the bot's current activity intact unless changing it is part of the
   request. Report the run links or IDs and revision, observed evidence,
   what changed, tests run, and whether the change has a live result.

| Question | Request | Evidence to inspect |
| --- | --- | --- |
| What is happening now? | `GET /bots/activity?view=diagnostics&bot=NAME` | Controller and client status, state freshness, recent movement and XP, and startup or exit errors |
| Where does this activity repeatedly fail? | `GET /bots/activity?view=audit&mode=summary&task=TASK_ID&days=35` | `breakpoints` grouped by task, revision, phase, step, and source site |
| Where is this activity spending time, and how has it changed? | `GET /bots/activity?view=audit&mode=insights&task=TASK_ID&days=35` | Phase shares, outcome counts, rates, daily coverage, and representative run IDs. Add `bot` or `revision` to compare groups. |
| Which runs support the finding? | `GET /bots/activity?view=audit&mode=runs&task=TASK_ID&days=35` | Run IDs, bots, revisions, script hashes, statuses, and failure locations |
| What happened around a specific step? | `GET /bots/activity?view=audit&run=RUN_ID` | `events`, `failureEvidence`, phase totals, and retained samples in `signals` |

URL-encode bot names. Add `bot=NAME` to scope audit queries to one bot, or omit
it for fleet comparisons. Use `phase=PHASE_ID` to narrow summary and detail
requests. Use the returned `nextBefore` as the next page's `before` value
for run lists and run details. Windows of 1–35 days are based on run start
time. Run summaries and sampled evidence are retained for 35 days. Detailed
events share a rolling fleet budget and can be evicted sooner. Audit coverage
includes dashboard-managed tasks and the Lumbridge demo worker from deployment
onward. For standalone and primary `/v1` scripts, use their own runtime logs.

**Diagnose a repeat failure.** Open representative runs from the breakpoint
group. Find the last confirmed step and the first failed or unconfirmed
check in the attempt. Where available, join the intent, SDK dispatches,
and observed result by `operationId`. Use `parentOperationId` to follow
nested waits. Look for player and target tiles, candidate IDs and options,
the chosen action and expected effect, then the actual state and system
feedback. Verify the effect with an observed outcome. Check earlier events
when the final error came from a retry.

**Find inefficiencies before the terminal failure.** Review `totals` and
`signals` for each relevant phase across successful, running, and failed
runs. Inspect `in_successful_runs` and `before_later_failure` for setbacks
that are easy to miss in an exit-status review. Compare revisions or strategies
using a stated denominator and sample size, such as catches per completed
crossing, time to reacquire a target, or XP per hour. Include time spent
searching, recovering, or waiting when comparing throughput. Open setback
evidence to see why time was lost. A phase can recur within a run, so use
the chronological events when exact ordering matters.

**Instrument new activities.** Reuse `auditEvent` and `auditFrame` from
[`sdk/audit-trace.ts`](sdk/audit-trace.ts). Use stable phase and event names.
Log the intended action and observed outcome, including successful milestones
and recoverable setbacks. Record useful IDs, positions, and elapsed time so
an agent can diagnose the run from the trace. Keep credentials and player
chat out of event payloads. Verify that a successful outcome with retries
still exposes those retries in the audit.
See the [control API audit reference](control/README.md#activity-audit-history).

### Chatting Without Taking Control

To talk in-game (or read chat) without disturbing whatever script currently
owns the bot, use the chat CLI — it connects in `observe` mode, which can send
chat (and nothing else) and never pre-empts (or gets pre-empted by) a
controller:

```bash
bun sdk/chat.ts {username} "meet me at the bank"   # send public chat
bun sdk/chat.ts {username} --to {player} "on my way"  # send a private message
bun sdk/chat.ts {username}                          # recent chat
bun sdk/chat.ts {username} --watch                  # tail live
```

Public chat is capped at 400 chars per message; `sdk.say()` auto-splits longer
text into wire-safe chunks.

Private messages (`sdk.dm(name, text)` / `sdk.sendPrivateMessage(name, msg)`)
reach the target anywhere in the world - no friends-list setup needed - and
show up in `getChat()` as type 3 (received) / 6 (sent). The server accepts one
social packet (say or PM) per tick; `dm()` paces its chunks automatically.

## Script lifetime and audit evidence

**No scheduled timeout.** Never schedule a script, quest, preparation step,
stage, or gameplay test to stop after a fixed duration. This includes runner
options, wrappers, and watchdogs. An action observation window may prompt a
fresh state check and recovery. Elapsed time alone cannot end the run. Stop
only on verified completion, the user's configured finish condition, explicit
cancellation, or an independently verified unrecoverable failure.

**Test death and catastrophic loss in the same run.** Exiting on death fails
the test, including repeated deaths at the same checkpoint. Cancel stale
actions, wait for a fresh life, reconcile progress and possessions, and verify the declared recovery handoff without relaunch or assistance. Test separately verified downstream work from its own legal seed.
Follow the [required recovery tests](docs/agents/script-project.md#test-death-and-catastrophic-loss).
Start small and verify each game effect before adding more steps.

Build structured audit logs into scripts from the first runnable checkpoint.
Capture the entry state, phase transitions, verified handoffs, recovery
decisions, and terminal outcomes. Verify that Fleet Desk retains those records
under the normal launch path. Follow the
[script development guidance](docs/agents/script-project.md#script-lifetime-and-audit-evidence).

Look out for "I can't reach" messages - the solution is often to open closed gates or that the item isn't accessible.

Read and grep in the learnings/ and wiki/ folder for tips, skill guides, item and npc locations, and shop information.

## SDK API Reference

For the complete method reference, see **[sdk/API.md](sdk/API.md)** (auto-generated from source).

**Quick overview:**

- `bot.*` - High-level actions that attempt to observe method-specific evidence (chopTree, walkTo, attack, etc.). Check a result when the method returns one.
- `sdk.*` - State queries and low-level browser-client dispatches. A successful `send*` result does not prove the game server applied the effect.

### bot.\* Quick Reference

| Method                          | What it does                                                     |
| ------------------------------- | ---------------------------------------------------------------- |
| `walkTo(x, z, tolerance?)`      | Pathfind to coords, opens doors along the way                    |
| `talkTo(target)`                | Walk to NPC, start dialog                                        |
| `interactNpc(target, option?)`  | Walk to NPC, interact with any option (e.g. `'trade'`, `'fish'`) |
| `interactLoc(target, option?)`  | Walk to loc, interact with any option (e.g. `'mine'`, `'smelt'`) |
| `attack(target)`                | Walk to an NPC or player and start combat                    |
| `castSpell(target, spell)`      | Cast a combat spell on an NPC or player                         |
| `pickpocketNpc(target)`         | Pickpocket NPC, detects XP gain vs stun                          |
| `chopTree(target?)`             | Chop tree, wait for logs                                         |
| `pickupItem(target)`            | Pick up ground item                                              |
| `openDoor(target?)`             | Open a door or gate                                              |
| `openBank()`                    | Open nearest bank                                                |
| `depositItem(target, amount?)`  | Deposit item to bank                                             |
| `withdrawItem(slot, amount?)`   | Withdraw item from bank                                          |
| `closeInterface()`              | Close any open modal (shop, bank, book, quest scroll)            |
| `closeShop()` / `closeBank()`   | Close the shop / bank interface                                  |
| `openShop(target?)`             | Open shop via shopkeeper NPC                                     |
| `buyFromShop(target, amount?)`  | Buy item from open shop                                          |
| `sellToShop(target, amount?)`   | Sell item to open shop                                           |
| `equipItem(target)`             | Equip from inventory                                             |
| `unequipItem(target)`           | Unequip to inventory                                             |
| `eatFood(target)`               | Eat food, returns HP gained                                      |
| `useItemOnLoc(item, loc)`       | Use inventory item on loc (e.g. fish on range)                   |
| `useItemOnNpc(item, npc)`       | Use inventory item on NPC                                        |
| `burnLogs(target?)`             | Light logs with tinderbox                                        |
| `fletchLogs(product?)`          | Fletch logs with knife                                           |
| `craftLeather(product?)`        | Craft leather with needle                                        |
| `smithAtAnvil(product)`         | Smith bars at anvil                                              |
| `dismissBlockingUI()`           | Dismiss level-up dialogs (called automatically by all actions)   |
| `navigateDialog(choices)`       | Auto-click through dialog options                                |
| `skipTutorial()`                | Skip the tutorial island                                         |

### sdk.\* Commonly Used Directly

| Method                                              | What it does                                        |
| --------------------------------------------------- | --------------------------------------------------- |
| `getState()`                                        | Full world state snapshot                           |
| `getSkill(name)` / `getSkillXp(name)`               | Skill info                                          |
| `getInventory()` / `findInventoryItem(pattern)`     | Inventory queries                                   |
| `findNearbyNpc(pattern)` / `findNearbyLoc(pattern)` | Find nearby entities                                |
| `findNearbyPlayer(pattern)` / `getNearbyPlayers()`  | Find other players                                  |
| `findGroundItem(pattern)`                           | Find ground items                                   |
| `getDialog()`                                       | Current dialog state                                |
| `sendClickDialog(option)`                           | Click dialog option by its published `index`        |
| `clickDialogByText(pattern)`                        | Click dialog option by label — prefer this          |
| `sendClickComponent(id)`                            | Click interface button                              |
| `sendCloseModal()` / `sendCloseShop()`              | Close the open modal / shop                         |
| `sendDropItem(slot)`                                | Drop inventory item                                 |
| `sendUseItem(slot)`                                 | Use inventory item (bury, etc.)                     |
| `sendUseItemOnItem(src, dst)`                       | Combine two items                                   |
| `say(text)`                                         | Send chat, auto-chunked past the length cap         |
| `dm(name, text)`                                    | Send a private message, auto-chunked                |
| `getChat(opts?)` / `getNewChat(opts?)`              | Read chat history (500-deep) / only unseen messages |
| `waitForChat(opts?)`                                | Wait for a message (`{from, matching, timeout}`)    |
| `waitForCondition(pred)`                            | Wait for state predicate                            |
| `waitForTicks(n)`                                   | Wait n game ticks                                   |
| `scanNearbyLocs(radius?)`                           | Async extended-range loc scan; must be awaited      |

See `sdk/API.md` for exact async signatures, parameter defaults, and return
types.

### Code environments

MCP `execute_code` exposes `bot` and `sdk` directly. Standalone
`bots/{username}/*.ts` files must import `runScript` and receive
`{ bot, sdk }` in its callback. Do not paste runner-context expressions into
`execute_code`.

Only one control connection should own a bot. Use observe mode for read-only
monitoring, avoid overlapping action programs on the same bot, and inspect
`sdk.getStateAge()` before acting after a disconnect or long pause.

---

### Modals Hide the Inventory

A shop or bank modal replaces the inventory tab, so the server rejects
inventory packets sent underneath it as "component not visible" — with no game
message. Close the modal before doing anything else:

```typescript
await bot.closeInterface(); // any modal
await bot.closeShop(); // shop specifically
await sdk.sendCloseModal(); // low-level
```

Don't click the interface's own "Close Window" component id. It's a
client-side close button with no server trigger; the SDK now routes those to a
close for you, but the named methods above are what to reach for.

### Dialog Options Are Not In Product Order

Skill dialogs (fletching, crafting) publish four buttons _per product_ — Make
X, Make 10, Make 5, then one labelled with the product name. Arrow shafts are
option 4 of 12, not option 1. Never assume ordering:

```typescript
const dialog = sdk.getDialog();
console.log(dialog?.options.map((o) => `${o.index}: ${o.text}`));
await sdk.clickDialogByText(/arrow shaft/i); // or bot.fletchLogs('arrow shaft')
```

### Dismiss Level-Up Dialogs

All BotActions methods automatically dismiss blocking UI (level-up dialogs, etc.) before executing. You don't need to call this manually in loops.

```typescript
// Only needed if using low-level sdk methods directly:
await bot.dismissBlockingUI();

// Or manually check
if (sdk.getState()?.dialog.isOpen) {
  await sdk.sendClickDialog(0);
}
```

### Error Handling

```typescript
const result = await bot.chopTree();
if (!result.success) {
  console.log(`Failed: ${result.message}`);
  // Handle failure - maybe walk somewhere else
}
```

## Project Structure

```

bots/
└── {username}/
    ├── bot.env        # Credentials (BOT_USERNAME, PASSWORD, SERVER)
    ├── lab_log.md     # Session notes and observations
    └── script.ts      # Current script

sdk/
├── index.ts           # BotSDK (low-level)
├── actions.ts         # BotActions (high-level)
├── cli.ts             # CLI for checking state
└── types.ts           # Type definitions

learnings/
├── banking.md
└── ...etc

wiki/
├── npcs/
├── items/
├── skills/
└── shops/

```

## Troubleshooting

**"No game client is attached" / "No state received"** - No client is publishing state for the bot. Start the lite client (`cd server/webclient && bun src/lite/runner.ts {username}`) or open the bot's browser URL, then rerun.

**"Client out of date" / "the server now runs revision N" / lite runner exits with code 3** - The game server was upgraded to a new game revision. Update your checkout (`git pull`, then `cd server/webclient && bun install`) and restart the lite runner. Browser clients only need a page reload.

**Script stalls** - Check for open dialogs (`state.dialog.isOpen`). Level-ups block everything.

**"Can't reach"** - Path is blocked. Try walking closer first, or find a different target.

**Wrong target** - Use more specific regex patterns: `/^tree$/i` not `/tree/i` (which matches "tree stump").

**Everything succeeds and nothing happens** - The two silent failure modes. A
`send*` returning success only means the client wrote bytes; it is not an ack.

- **The client never sent anything.** The client pathfinds before every interaction, and when it can't route it returns `cant_reach` without writing a packet - so the server never replies "I can't reach that!" either. Check `reachable` on the target before using it. `find*` already prefers reachable matches; pass `{reachable: true}` to get `null` instead of an unreachable one.
- **The server discarded the op.** A refused op (mid-action, stunned, target gone or out of view, bad option) gets `UNSET_MAP_FLAG` and nothing else - no message, no error. A blocking modal is worse: the op is accepted and the trigger never runs. Check `state.opFeedback.opRejectedCount` around a send, and gate loops on an observed effect rather than on a timer.

Start small and build up!
