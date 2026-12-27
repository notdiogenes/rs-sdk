# Start a script project

Use this workflow for every new or resumed script project, including quests, preparation, skill loops, combat, setup and standalone activities.

Develop and qualify quests in [local lockstep](lockstep.md#choose-the-clock). Activities retain real-time qualification. Use the [development loop](lockstep.md) for test order, when to stop researching sources and how to interpret simulator results. This page defines the project and evidence format.

## Account baseline

Assume every bot has 99 Attack, 99 Strength, 99 Defence and 99 Hitpoints.
Use these base levels for new scripts, implementations and gameplay tests.
Verify them at login. A fresh account has the same melee levels. Seed other
skills, quests, equipment and supplies only as the test requires. Skip
low-melee and low-Hitpoints builds. Keep live health checks, damage,
death and recovery tests on the maxed build.

Record the four base levels in the fixture and the live entry evidence.
An empty bank or an unstarted quest still uses this build. Exercise missing
prerequisites through other skills, access, items or journal progress.
Preserve historical results under their original inputs. A changed build
needs its own evidence under [scoped validation](scoped-validation.md).

## Mandatory agent handoff

Start every tracking issue with `## Agent handoff — start here`. A new agent must be able to continue from the issue and repository alone. Fill in the generated or [manual template](../../.github/ISSUE_TEMPLATE/script-project.md) before publishing. Read this section first when resuming a project. Add it to older issues and reconcile stale instructions with the repository and latest evidence.

Use the same order in every new issue. The generator reads the manual template so both entry points start with the same structure.

- **Next assignment** Give one actionable stage, pair, or fallback case. State the observed blocker if the work is blocked.
- **Goal** State the supported route and observable finish.
- **Baseline** Link the canonical branch and full 40-character commit SHA.
- **Working branch** Name the branch, tested revision, and any open PR.
- **Acceptance criteria** State the legal entry, next observable effect, reload proof, and any user-requested stopping point.
- **Local replay** Give the checkout, prerequisites, seed or fixture, expected result, and one runnable shell block. Use a working inspection command for unwired cases. Verify from the repository root with new output paths.
- **Required checks** Link the applicable stage, pair and release gates.
- **Update rule** Refresh the handoff and the single dated stage and pair table after every assignment and merge. Preserve history and evidence separately.

Before publication and after every edit, save the complete proposed issue body as Markdown and run the validator from the repo root with that file's path.

```sh
python3 control/bench/script-project/main.py check-handoff path/to/issue.md --suite path/to/suite.json
```

The validator checks the layout, color-coded status labels and obvious machine-specific replay paths. Pass the project suite to verify that the issue lists every declared checkpoint and adjacent pair. Verify the command and linked paths separately on the named checkout. Read the published issue back and confirm the next action, links and commands are current. Treat `main.py issue` output as a draft. Never overwrite the live issue's history with that draft.

## Bootstrap from the description

1. Find the normal entry point or choose the path for a new controller. Read the [task catalog](../../control/dashboard-task-catalog.ts), [plan finish rules](../../control/dashboard-plan.ts), [SDK actions](../../sdk/API.md), and relevant game scripts. Inspect related audit runs with the [hosted audit workflow](../../AGENTS.md#audit-hosted-activities-over-https) when available. For quests, follow [Quest Development](quest-development.md) and link the issue from [Quest progress](quest-progress.md).
2. Write the project specification from those sources. Include each reachable prep, journal, scene, setup, work-cycle, and finish checkpoint that applies. Record its legal entry state, exact game effect, restart rule, and successor IDs. Include branches and script options with distinct effects and a self-edge for a repeatable checkpoint when the next cycle can begin from its own result. Record uncertainties in the issue so they stay visible.
3. [Specify item requirements and supported fallbacks](#specify-and-test-item-fallbacks) in `itemFallbacks` before running the initializer. It writes the issue, handoff README, manifest, and adapter under `control/bench/projects/<slug>/`. The manifest includes representative source cases, individual checkpoints, declared adjacent pairs and an end-to-end cohort. The issue draft lists every checkpoint and adjacent pair, with end-to-end tracked under release status. Running the initializer again with the same destination preserves the existing project.
4. [Write checkpoint test tasks from gameplay](#write-checkpoint-test-tasks-from-gameplay) and wire them into the generated cases using [Fleet Desk bench coverage](fleet-desk-bench-suite.md). Resolve scenario applicability per cohort, add a clean control and the relevant faults, and turn each known incident into a recorded replay. Use the [Regicide bench](https://github.com/notdiogenes/rs-sdk/blob/cae3de92ada49432cb7af4c61be1888370ac796a/control/bench/regicide-182/README.md) for examples of a real fixture, fault trigger, and saved checkpoint.
5. Publish the project files on a branch, [complete and validate the handoff](#mandatory-agent-handoff) and file the issue in this repo. Link the suite files at the published revision, the branch, and the issue from the handoff README. Include the exact local command for a checkpoint and what an agent needs to wire or rerun. The [GitHub issue template](../../.github/ISSUE_TEMPLATE/script-project.md) supports manual kickoff.
6. Follow the requested test scope. Iterate on the selected case first. Qualify the whole stage with the [clock for its task kind](lockstep.md#choose-the-clock). Update the issue row, stage report and individual test reports. Apply [scoped validation](scoped-validation.md) before resetting completed work. Develop quest pairs in lockstep while their qualification is pending. Verify both current parents before qualifying each pair. Keep Fleet Desk and production verification subject to the user's requested scope.

### Project specification

This example covers the known setup activity and its observed result. A quest specification uses `"kind": "quest"` and includes its prep, journal, and scene checkpoints as applicable.

```json
{
  "slug": "tutorial-exit",
  "title": "Tutorial Island exit",
  "goal": "Leave Tutorial Island and verify arrival on the Lumbridge surface.",
  "kind": "activity",
  "itemFallbacks": [],
  "script": "control/tasks/skip-tutorial.ts",
  "sources": [
    "[Exit workflow](https://github.com/notdiogenes/rs-sdk/blob/main/control/tasks/tutorial.ts)",
    "[Task catalog](https://github.com/notdiogenes/rs-sdk/blob/main/control/dashboard-task-catalog.ts)"
  ],
  "dependencyScopes": {
    "stopEnv": "RS_BENCH_STOP",
    "stages": {"leave-island": []}
  },
  "checksumFiles": ["control/tasks/tutorial.ts", "control/dashboard-task-catalog.ts", "sdk/runner.ts"],
  "checkpoints": [
    {
      "id": "leave-island",
      "kind": "setup",
      "entry": "Player on Tutorial Island with an attached client",
      "effect": "Player arrives on the Lumbridge surface",
      "resume": "Rerun from Lumbridge and preserve the position",
      "next": []
    }
  ]
}
```

```sh
python3 control/bench/script-project/main.py init /tmp/tutorial-exit.json
python3 control/bench/script-project/main.py list control/bench/projects/tutorial-exit/suite.json
python3 control/bench/script-project/main.py issue control/bench/projects/tutorial-exit/suite.json
```

## Write checkpoint test tasks from gameplay

Develop stages independently. Seed a disposable local account at any legal checkpoint entry, including an intermediate journal stage. Set only the entry state needed for that stage and verify it after login. Explore to the next observed handoff, then write or revise the controller logic and cases for that stage. Compare what you observe with the game scripts, maps and SDK behavior. Track full-route integration separately when the repository owner requests it or the release scope calls for it. Capture the entry state, actions, observed game effects and any setbacks. Use a saved checkpoint or a reproducible fixture to explore a branch. Mark unobserved assumptions pending in the issue until gameplay or game sources establish the expected behavior.

### Choose the test boundary

This is the default for every quest and activity script unless the repository owner explicitly asks for a different scope. Choose the closest legal starting state upstream of the behavior being tested. Seed prerequisites that have valid evidence on matching inputs from unit tests, isolated gameplay or a verified pair. Record the seed, the evidence that covers the omitted work, the effect this case must exercise live, and the precise handoff where it can stop. Evidence supports only the behavior it exercised. A passing unit test of item selection covers the selection logic. A claim about actual pickup or travel needs the corresponding live proof.

Test a step by itself when its entry and exit are already established. If the transfer of journal state, location, life, inventory, equipment or open interfaces could change the next decision, seed the preceding step and run both sides of that handoff in one invocation. Stop after the observed state meets the verified successor’s entry contract. Include a save and reload when persistence is part of the contract. Keep unresolved edges and any owner-requested longer runs visible in the issue.

For chance-based acquisition, confirm the exact item and eligibility in the native loot table. Exercise a miss or delayed drop and a successful credited kill and pickup using a controlled native roll or reproducible fixture where available. Verify that the controller waits, retries or switches as declared. An ordinary run can take longer to gather the item. The focused test proves the behavior without waiting for a favorable random sequence.

Turn those observations into named tasks in the issue and runnable cases in `suite.json` and the adapter. A task should tell the next agent:

1. **Where to start.** Give the checkpoint, supported entry state and source or run showing why the case matters. Name the journal, tile, inventory, UI or other state that affects the result.
2. **What to exercise.** Give the action and when to apply any fault. Specify an observable trigger and how to prove the fault fired. Write an explicit combined case when two conditions can interact, especially around consumption, death, rewards or a stage transition.
3. **What counts as success.** State the next game effect, expected recovery or safe block, protected state, any duplicate effect to rule out, and what must still be true after reload. For a pair, assert both handoffs and the state the first carries into the second.
4. **How to run and record it.** Link the fixture ID, applicable suite scenarios, replay command and receipt. Record unexpected failures as new regression tasks and retain the original evidence. If a case needs several seeds because outcomes depend on timing, combat, drops or contention, state what those runs are intended to exercise. Put required timing cuts and starting-state variants in the plan so they contribute to qualification.

For example, Merlin's return crate needs a case that withholds the first boarding effect and has a Renegade Knight interrupt the retry dialogue. Verify that both conditions occurred, the normal controller recovers and boards, and the reloaded account has the expected crate destination and journal. [Merlin boarding evidence](https://github.com/notdiogenes/rs-sdk/blob/fc5733f840e051a7d6721508144d805f170cb01b/control/bench/projects/merlins-crystal/stage-reports/board-return.md#L82)

## Specify and test item fallbacks

Inventory **every required item** for each relevant checkpoint, option, repeat cycle and recovery path. Include exact IDs and minimum quantities for payments, equipment, food, tools, travel, consumed items, replacements and the ingredients needed to obtain them. Give dependencies their own source entries. Keep one source index per project with stable IDs and reference it from the consuming checkpoints. Use the issue for active fallback gaps and keep per-checkpoint ranks, seeds and proofs in the suite and linked reports. Check inventory, worn items and bank contents first. Protect items reserved for later handoffs. If a script needs no items, explain why in the issue and the cohort's I02 applicability entry.

1. **Check shared resolvers first.** Search [shared supplies](../../control/tasks/supply-requirements.ts), [quest world supplies](../../control/tasks/quests/quest-world-supplies.ts) and [quest actions](../../control/tasks/quests/shared.ts). Mark helpers **reuse**, **extend** or **new** and link their tests. Use [ranked requirements](../../control/requirements.ts) with stable IDs, recursive prerequisites and cycle protection. Put new reusable behavior and regression tests in shared code.
2. **Bound the search.** Screen a representative source offline for each supported travel, acquisition, recovery or switch behavior. Check the item ID, quantity, coordinates, plane, interaction and eligibility against the game data. Use the [navigation toolkit](../../sdk/navgrid/README.md) from the legal entry with the actual skills, journal, items and transports. Record the revision and any unresolved approach. Follow the [stopping rule](lockstep.md#when-to-stop-looking-for-sources). Use `sourceCoverage: "behavior"` on new source rows.
3. **Verify the controller.** Force earlier routes unavailable, observe the selected behavior and recount the deficit after withdrawals, transactions or loss. Audit skipped sources, stock, costs, item deltas and what remains. Wait for meaningful stock or respawn changes. A permanent prerequisite refusal requires evidence that every supported route is unavailable and protected state is intact.

### Trainable prerequisites

When a source needs a skill, check the exact stock deficit before selecting that source. At a checkpoint where the bag may be banked, call [advanceStockRequirement](../../control/tasks/resolve-activity.ts) for a stock activity, or use the shared level resolver for a direct skill requirement. If the trainer would disturb protected items, arrange safe storage or a compatible provider first. Register missing reusable training paths and keep the case open until they work.

Use I02 for the missing supply. Require a pass from the lowest supported base level with no tool, funds or stock. Verify training before any reward, reuse its products and recheck inventory, equipment and the journal. Follow the original controller through the dependent action and reload. Include a partial deficit and a low-level control where stock removes the need to train. A trainable deficit cannot earn an expected block. [Doric’s Quest](../../control/bench/projects/dorics-quest/README.md)

### Record the three kinds of evidence

| Evidence | What earns it |
| --- | --- |
| Offline screen | A source and approach supported by the game data, with toolkit results for the legal entry, plane and capabilities. Record graph results and any unresolved gate or interaction. |
| Pickup verified | Optionally seed a disposable local account near the spawn or use the local staff teleport to place it. Use the normal pickup action and record the exact item ID, inventory increase, location, plane, and revision. Store this receipt separately as `pickupEvidence`. |
| Route qualified | In a fresh qualifying campaign on the [appropriate clock](lockstep.md#choose-the-clock), start the ordinary controller at the seeded checkpoint entry, force the relevant shortage or loss, and let it travel, acquire the required quantity, reach the next handoff and save. Verify the saved state through reload. Use gameplay travel throughout the qualifying case. |

Run the offline screen from the repository root with `python3 control/bench/script-project/main.py screen-sources queries.json`. The input is a JSON array of queries with `cohort`, `itemId`, `source`, `from` and `to`. Both tile objects use `x`, `z` and `level`. Set `to` to a legal standing tile for the interaction. For ground pickups in the local client, screen the exact item tile because the [client pickup route](../../server/webclient/src/bot/reach.ts) requires standing on it. A route to a nearby tile only establishes access to the area. Supply the recorded character’s optional `transports` and `teleports` toolkit capabilities when applicable. Save the JSON report with the candidate revision. Its output counts only as offline evidence.

### Declare the source cases

Use one `itemFallbacks` row per cohort and item ID, in source priority order. Set `sourceCoverage` to `"behavior"` for new or reviewed entries. A representative declares a stable `behavior`, its `fault`, and a unique `case` within the cohort. A candidate declares `candidateReason` and omits `case`. Use [shared source tests](../../control/tasks/supply-requirements.test.ts) for behavior reused across scripts.

```json
{
  "itemFallbacks": [{
    "cohort": "prepare", "item": "Bread", "itemId": 2309, "count": 1,
    "resolver": "control/tasks/bread.ts#ensureBread",
    "limits": "Reserve the loaf for the beggar. Stall access requires Thieving 5.",
    "handoff": "Verify the prepared kit and advance to King Arthur",
    "sourceCoverage": "behavior",
    "sources": [
      {"id": "baker", "requires": "Affordable stock", "behavior": "shop-purchase", "fault": "No carried or banked loaf", "case": "bread-shop"},
      {"id": "bakery-stall", "requires": "Thieving 5 and free space", "behavior": "stall-theft-on-stockout", "fault": "Empty bank and Baker stock 0", "case": "bread-stall"}
    ]
  }]
}
```

`init` creates one pending I02 pass case per representative. Wire the fixture and return the trigger in `faults.I02`. In `checks`, return `source-<id>` with the observed tick and acquisition evidence, and `required-items` with the item ID and count before consumption. Keep distinct known faults such as a short fill, a lost tool, or a second death as separate cases when they change the expected recovery. Record expected refusals separately.

Archived manifests without `sourceCoverage` retain their original plans. For an existing large inventory, a sibling `suite.sources.json` can select representative source IDs without editing the archived fixtures in `suite.json`. Key the file by cohort and string item ID, with a `representatives` object mapping source IDs to behavior IDs and a `candidateReason` for the remaining sources in that row. An empty `representatives` object defers the entire row. Use it for optional paths outside current support and document the reason. The planner rejects exclusions that also cover another required scenario. Cohorts with applicable I02 still need at least one representative and all other required scenarios. Preserve earlier receipts and replay them from their recorded revision.

## Script lifetime and audit evidence

**No scheduled timeout.** Never give a run, checkpoint, preparation step, or gameplay test a fixed runtime limit. Omit the overall `runScript` timeout and do not recreate it with a timer, shell wrapper, test harness, or watchdog. End work only on a verified outcome, the user's configured finish condition, explicit cancellation, or an independently verified unrecoverable failure. [Repository rule](../../AGENTS.md#script-lifetime-and-audit-evidence)

Use a per-action observation window to recheck state when an effect is late. Reconcile any effect already committed before retrying. Keep recording progress during travel, restocks, gathering and respawns. Test a delayed effect beyond the former limit and verify the next handoff. Elapsed time alone never proves failure.

Add [structured audit events](../../sdk/audit-trace.ts) as each checkpoint is implemented. Record the selected resume stage and current game tick, tile and plane, journal status, relevant inventory and equipment, and the state that confirmed each handoff. Record dispatched actions and evidence of their effects, rejected observations, and recovery decisions. For a failure or interruption, record the reason and the last available state. Use the supported `failure` event kind and keep credentials and player chat out of the trace.

During development, inspect the persisted run through the [Fleet Desk audit API](../../AGENTS.md#audit-hosted-activities-over-https) when exercising the local Fleet Desk launch path. Verify that the worker retains entry, handoff, and terminal evidence for both success and failure. When adding a catalog task, exercise its launch from an updated catalog on an already-running worker. Preserve sanitized event and checkpoint evidence with the test receipt.

## Test death and catastrophic loss

Require seeded recovery tests for each script before sign-off. Use the normal entry point on a disposable local world. Run these cases at the applicable checkpoints in the [bench suite](fleet-desk-bench-suite.md#mandatory-scenarios).

1. Trigger a game death while an action is outstanding. Repeat at the same checkpoint in the same invocation. Verify that the old action is cancelled, no stale gameplay is dispatched while dead, and a fresh, living player with advancing ticks is observed before continuing.
2. Force loss of required inventory and worn gear. Cover partial loss, loss of the whole kit with banked replacements, and an empty bank with an in-game acquisition path. Reconcile retained items and committed progress. Verify the real recovery action this case targets. Stop at the observed handoff whose state meets the next verified step’s entry contract. Seed and verify downstream recovery actions separately, or pair them when their transition is still open.
3. Record the invocation, ticks, life IDs, positions, progress, before and after item counts, replacement sources, and next handoff. Check for duplicate charges, consumption, output or rewards. Exercise the [quest-specific cases](quest-development.md#verify-death-and-catastrophic-loss) for quests.

Exiting on death, counting deaths as a terminal condition, relaunching, or restoring supplies by hand fails recovery. A seeded post-death checkpoint can prove a downstream step and a restart from that save is a separate replay. Keep the native death and its asserted recovery boundary in the original invocation. Reassess repeated failures using fresh game evidence. A genuine prerequisite block needs its own evidence and cannot earn recovery credit.

## Make a cohort runnable

Each cohort has ordered `steps`, `coverage`, and `cases`. Set a scenario to `"apply"` and attach its ID to at least one case, or give it an `{"inapplicable": "reason"}` with the task-specific reason. A `null` entry signals unfinished coverage. Replace the clean fixture's `null` input as well.

Each case has a stable ID, `outcome` of `pass` or `block`, task-specific `fixture` data, `scenarios`, named live `checks`, and named `reloadChecks`. For a block, declare the specific `reason` and verify protected state. Use a separate case for each known incident, timing cut, and coupled scenario that needs a distinct expected result.

Optional `dimensions` map aspects of the fixture to named values, such as `{"pack": ["empty", "full"], "ui": ["closed", "inherited"]}`. Optional `exclude` maps illegal combinations, such as `[{"pack": "empty", "ui": "inherited"}]` when establishing the menu requires held ingredients. The planner selects cases that cover every legal pair of values within each definition. Map the selected `values` and recorded `seed` to real fixture changes in the adapter. Check coverage across the cohort and retain explicit multi-condition failures.

Declare [checkpoint dependencies](scoped-validation.md#declare-a-checkpoint) in `dependencyScopes` when wiring each stage. List candidate helpers in `checksumFiles` and adapter helpers or fault preloads in `adapterFiles`. Adapter paths are relative to the project directory. The adapter implements three functions.

- `seed_config(case)` returns a [SaveConfig](../../sdk/test/utils/save-generator.ts) for the recorded case. Use the seed for legal variation and verify the actual starting state after attachment.
- `exercise(game, case, initial)` uses `game.start_script(path, args, preload=..., env=..., log=...)` to launch the normal entry point on the disposable attached client. Use `game.state()` and `game.wait_for_state(predicate, timeout=...)` for state evidence. Stage boundaries and faults can use local preloads or prior-task helpers. Record the actual fault trigger, dispatch and observed effect, and the state preserved on restart or block. Stop the controller at the boundary. Each adjacent pair must observe both handoffs in one invocation.
- `verify_reload(game, case, live, reloaded)` returns the named reload evidence after the runner logs out, saves, and reconnects. Compare the fields relevant to the checkpoint, including bank and quest journal proof where applicable.

Return `outcome`, a dictionary of `checks` keyed by their declared names, and a `faults` dictionary keyed by each case's scenario IDs. For passes, return `handoffs` in order, with `step`, `tick`, and `evidence` for each observed game effect. For a deliberate interruption or boundary stop that exits nonzero, return `plannedStops` with the stop evidence keyed by its 1-based controller invocation number as a string. Return the declared `reason` for a block. Use assertions backed by live observations and include the observed values in the evidence.

For the tutorial example, pass `env={"RS_BENCH_STOP": case["steps"][-1]}` to `game.start_script`. It has one natural endpoint. A multi-stage controller must also stop after the requested effect, including on recovery. See the [runnable activity test](../../control/bench/script-project/test_live.py) and [multi-stage example](scoped-validation.md#declare-a-checkpoint).

## Run and replay a campaign

Finish compilation and type checking before running gameplay on the same host. Keep builds separate through logout and reload. [Read the resource trace](lockstep.md#check-cpu-and-memory) when investigating stalls or choosing how many worlds to run.

Use [one wired case in lockstep](lockstep.md#run-one-case) for development. Full cohorts require every scenario decision. For a quest, run each complete cohort with `--lockstep --qualify-lockstep` after wiring the clean control, every applicable case and each planned variant. Include failed actions, recovery after repeated loss and transitions between stages. Let the runner select fresh seeds. Omit case, fixture, legacy, seed and chaos flags. A qualifying quest pair needs declared dependency scopes and both current parent passes via [`--qualified`](scoped-validation.md). Use `--realtime` for activity qualification. [Read correctness and coverage separately](lockstep.md#read-the-result). Use `coverage.json` to reconcile observed triggers and verified outcomes with the case plan.

Use Python 3.9 or newer, the [Bun version pinned in CI](../../.github/workflows/ci.yml), and a prepared local engine checkout with dependencies and packed content. The [local fixture setup](quest-development.md#bring-up-a-playable-local-account) covers the engine build, game revision, and Lite client. Each case creates its own local world, account, profile, cache, and market database. For contention or mixed task switches, the adapter arranges the additional clients or plan execution in the disposable world. Keep raw saves, local credentials, and logs outside the repo. Publish sanitized evidence and durable fixture definitions.

The activity example below requests lockstep explicitly. Quest manifests use it automatically.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/falador-steel-cannonballs/suite.json
out=$(mktemp -d)
python3 "$bench" run "$suite" load "$out/clean" --engine . --lockstep --case clean
```

To qualify this **activity**, inspect the planned cases and run the complete cohort fresh on stable inputs. Use the variables above.

```sh
python3 "$bench" plan "$suite" load --seed 123
python3 "$bench" run "$suite" load "$out/fresh" --engine . --realtime
```

To qualify a **quest**, use [the quest example](lockstep.md#run-one-case). Expect `gate: lockstep-pass`. Verify the saved result, handoff and fault receipts for every applicable case. For each timing decision, record the behavior at risk and why the lockstep observations suffice or why native timing is needed. For a native check, use `--realtime --seed N --case ID` and reproduce the relevant condition at 400 ms. A passing targeted run supplies timing evidence only.

For a targeted replay, keep the original clock and case selection. Omit `--qualify-lockstep`. Add `--seed` with the recorded `campaignSeed` and `--fixture-seed` with the fixture's `seed` from its receipt. Use a new output directory for every run. The runner selects local ports for each fixture. Use `--jobs` to run up to four isolated cases concurrently or `--world` for a fixed port set on a serial run.

`plan.json` records the full selection. Each case writes `receipt.json` with source checksums, initial and checkpoint save hashes, live and reloaded snapshots, fault observations, and script exits. `summary.json` reports the gate, fresh verified passes, expected blocks, failures, and incomplete cases. Qualify a checkpoint or pair with a fresh campaign on the required clock covering the clean control and every applicable case and planned variant on stable inputs. The test plan determines the number of runs. After it passes, compare each [completed checkpoint and pair](scoped-validation.md#decide-what-to-rerun) against its own inputs before scheduling more gameplay. A seeded replay records its result separately. Use the task's existing unit tests and the [shared logic, Fleet Desk, and end-to-end checks](fleet-desk-bench-suite.md#execution-and-release-evidence) alongside the local campaign.

To reconstruct an archived ten-pass plan, use its original manifest, checkout and receipt. The current runner accepts `--legacy-plan` with the recorded `--seed` for plan inspection or diagnostic replay. Use `--fixture-seed` to select the recorded failing case. Any seeded replay earns zero fresh credit. Preserve historical evidence for its exact audited inputs and cases. Never combine targeted passes to claim a fresh cohort.

Run the bootstrap regressions with `python3 -m unittest discover -s control/bench/script-project`. To include the live smoke tests for a quest reward and a setup checkpoint, set `SCRIPT_BENCH_ENGINE` to the prepared engine checkout. Set `SCRIPT_BENCH_BUN` to select the Bun executable, `SCRIPT_BENCH_JOBS` for local concurrency, and `SCRIPT_BENCH_SMOKE_OUTPUT` to retain the smoke receipts.

## Publish test reports and update the issue

Write one Markdown postmortem per cohort under `control/bench/projects/<slug>/stage-reports/<cohort-id>.md`. Use the same report for later runs of that preparation checkpoint, stage, pair, or completion cohort. Link it in the current row’s **Report** column and link the underlying run JSON from the report. Use a dash until the report exists.

For each retained or requalified result, link the original receipt, record the relevant digest, and identify any changed dependency and affected pairs. Keep prior counts with their receipts in **Evidence and history**. Record the reason for any full-file fallback. Use the same rule on resumed projects and handoffs.

Open the stage report with the checkpoint’s required observation, candidate, and fresh gate result. Give each executed test a short prose section. Explain the failure or recovery question the test answers, why it matters in the normal controller, and what source establishes that behavior. Identify the target, action, starting state, and how the fixture injects its condition. State the expected recovery, the exact outcome and saved state, and the conditions under which the run demonstrates that recovery. Use the table for counts or fixture lookup when useful.

For a failed attempt, identify the first check that failed and the cause established by the evidence. Record the fix and the retest result, with links to the original receipts and test implementation. Distinguish documented runtime behavior, an observed incident, and a synthetic fixture. Mark unestablished causes and incident details as `[information not in sources]`. Keep applicable tests awaiting results visible.

For qualification, write one Markdown report per executed test for each script. Group exploratory seeds in the stage notes and retain the smallest failing replay. Store it in `control/bench/projects/<slug>/test-reports/<test-id>.md` using the declared scenario ID, such as `N01.md`. Use `clean.md` for the clean controls. Append results from other checkpoints, pairs, replays, and revised candidates to that same report. Link each report from `test-reports/README.md` and the relevant stage report. Keep pending or inapplicable coverage in the applicability matrix.

State what the test exercises, then list the recorded runs by checkpoint. Include the fixture and seed, candidate or checksum, elapsed time when recorded, the stimulus and observed effect or failure, and the saved state when verified. Link each result to its published run JSON or receipt, which retains the exact checksums and replay inputs. Label fresh passes, expected blocks, failed or interrupted attempts, diagnostic replays and native timing checks separately. Link the reason for requiring or omitting each 400 ms check. Preserve the earlier outcomes when a fix passes on a new checksum.

Preload every checkpoint and adjacent pair in one dated **Stage and pair status** table. Use green for qualified results, yellow for pending, active or recheck work, and red for failed or blocked work. Show current verified outcomes against planned cases and link the report. Count observed expected blocks as verified outcomes and label them in the report. Use the **Release status** table for exploratory gameplay, local qualification, integration and deployment. Keep raw fixtures, prior handoffs and earlier outcomes in the linked evidence. [Issue template](../../.github/ISSUE_TEMPLATE/script-project.md)
