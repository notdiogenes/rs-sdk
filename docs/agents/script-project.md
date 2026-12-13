# Start a script project

Use this workflow for every new or resumed script project, including quests, preparation, skill loops, combat, setup and standalone activities.

## Mandatory agent handoff

Start every tracking issue with `## Agent handoff — start here`. A new agent must be able to continue from the issue and repository alone. Fill in the generated or [manual template](../../.github/ISSUE_TEMPLATE/script-project.md) before publishing. Read this section first when resuming a project. Add it to older issues and reconcile stale instructions with the repository and latest evidence.

Keep these fields in order, using the labels shown in the template. Retain the required checks and update rule when adding project-specific details.

- **Baseline** Link the canonical branch and its verified full 40-character commit SHA. Distinguish merged code, historical fixtures and deployed versions.
- **Working branch** Name the branch to resume or create, its base and any open PR.
- **Last verified** State what changed, where execution stopped, the tested revision, outcomes and blockers. Link receipts and reports. Separate local and live verification. At kickoff, identify checks still pending.
- **Next assignment** Specify one actionable task, affected files and checkpoints. For a blocker, record the first unverified effect and what would unblock it.
- **Acceptance criteria** Give the starting state, observable effects, required test gate and any user-requested stopping point.
- **Remaining work** Rank unresolved fallbacks and other tasks. Link each item to its source cases, dependencies and outstanding tests.
- **Local replay** Give the working directory, prerequisites, fixture inputs, expected result and a fenced shell block of runnable commands. If fixtures live elsewhere, pin their revision and give setup steps. For an unwired gameplay case, give a working inspection or planning command and state what needs wiring.
- **Required checks** Include [structured audit logs and no scheduled timeout](#script-lifetime-and-audit-evidence), [same-run death and catastrophic loss recovery](#test-death-and-catastrophic-loss) and [isolated I02 cases for every source](#specify-and-test-item-fallbacks). Link applicable stage, pair and release gates.
- **Update rule** Refresh the section in place after every assignment and merge, including partial, failed or interrupted work. Verify the target commit after merging. Preserve prior revisions, failed attempts and receipts below the handoff.

Before publication and after every edit, save the complete proposed issue body as Markdown and run the validator from the repo root with that file's path.

```sh
python3 control/bench/script-project/main.py check-handoff path/to/issue.md
```

The validator checks structure only. Verify the commands and paths separately on the named checkout. Read the published issue back and confirm the next action, links and commands are current. Treat `main.py issue` output as a draft. Never overwrite the live issue's history with that draft.

## Bootstrap from the description

1. Find the normal entry point or choose the path for a new controller. Read the [task catalog](../../control/dashboard-task-catalog.ts), [plan finish rules](../../control/dashboard-plan.ts), [SDK actions](../../sdk/API.md), and relevant game scripts. Inspect related audit runs with the [hosted audit workflow](../../AGENTS.md#audit-hosted-activities-over-https) when available. For quests, follow [Quest Development](quest-development.md) and link the issue from [Quest progress](quest-progress.md).
2. Write the project specification from those sources. Include each reachable prep, journal, scene, setup, work-cycle, and finish checkpoint that applies. Record its legal entry state, exact game effect, restart rule, and successor IDs. Include branches and script options with distinct effects and a self-edge for a repeatable checkpoint when the next cycle can begin from its own result. Record uncertainties in the issue so they stay visible.
3. [Specify every item fallback](#specify-and-test-item-fallbacks) in `itemFallbacks` before running the initializer. It writes the issue, handoff README, manifest, and adapter under `control/bench/projects/<slug>/`. It includes each source case, individual checkpoints, every declared adjacent pair, and an end-to-end row. Running the initializer again with the same destination preserves the existing project.
4. [Write checkpoint test tasks from gameplay](#write-checkpoint-test-tasks-from-gameplay) and wire them into the generated cases using [Fleet Desk bench coverage](fleet-desk-bench-suite.md). Resolve scenario applicability per cohort, add a clean control and the relevant faults, and turn each known incident into a recorded replay. Use the [Regicide bench](https://github.com/notdiogenes/rs-sdk/blob/cae3de92ada49432cb7af4c61be1888370ac796a/control/bench/regicide-182/README.md) for examples of a real fixture, fault trigger, and saved checkpoint.
5. Publish the project files on a branch, [complete and validate the handoff](#mandatory-agent-handoff) and file the issue in this repo. Link the suite files at the published revision, the branch, and the issue from the handoff README. Include the exact local command for a checkpoint and what an agent needs to wire or rerun. The [GitHub issue template](../../.github/ISSUE_TEMPLATE/script-project.md) supports manual kickoff.
6. Follow the requested test scope. When starting a stage, run its cohort and update the issue row, its stage report, and the reports for the tests that ran. Apply [scoped validation](scoped-validation.md) before resetting completed work. Keep adjacent pairs pending until each individual checkpoint matches its own current checksums. Keep Fleet Desk and production verification subject to the user's requested scope.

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

Play each stage or work cycle on a disposable local account as you reach it in development. Observe the normal path and the handoff, then compare them with the game scripts, maps, and SDK behavior. Capture the entry state, actions, observed game effects and any setbacks. Use a saved checkpoint or a reproducible fixture to explore a branch. Mark unobserved assumptions pending in the issue until gameplay or game sources establish the expected behavior.

Turn those observations into named tasks in the issue and runnable cases in `suite.json` and the adapter. A task should tell the next agent:

1. **Where to start.** Give the checkpoint, supported entry state and source or run showing why the case matters. Name the journal, tile, inventory, UI or other state that affects the result.
2. **What to exercise.** Give the action and when to apply any fault. Specify an observable trigger and how to prove the fault fired. Write an explicit combined case when two conditions can interact, especially around consumption, death, rewards or a stage transition.
3. **What counts as success.** State the next game effect, expected recovery or safe block, protected state, any duplicate effect to rule out, and what must still be true after reload. For a pair, assert both handoffs and the state the first carries into the second.
4. **How to run and record it.** Link the fixture ID, applicable suite scenarios, replay command and receipt. Record unexpected failures as new regression tasks and retain the original evidence. If a case needs several seeds because outcomes depend on timing, combat, drops or contention, state what those runs are intended to exercise. Put required timing cuts and starting-state variants in the plan so they contribute to qualification.

For example, Merlin's return crate needs a case that withholds the first boarding effect and has a Renegade Knight interrupt the retry dialogue. Verify that both conditions occurred, the normal controller recovers and boards, and the reloaded account has the expected crate destination and journal. [Merlin boarding evidence](https://github.com/notdiogenes/rs-sdk/blob/fc5733f840e051a7d6721508144d805f170cb01b/control/bench/projects/merlins-crystal/stage-reports/board-return.md#L82)

## Specify and test item fallbacks

Before publishing a quest or activity issue, inventory **every required item** for each relevant checkpoint, option, repeat cycle and recovery path. Include exact IDs and minimum quantities for payments, equipment, food, tools, travel, consumed items, replacements and the ingredients needed to obtain them. Give dependencies their own rows. Check inventory, worn items and bank contents first. Protect items reserved for later handoffs. If a script needs no items, explain why in the issue and the cohort's I02 applicability entry.

1. **Find every feasible source.** Check the supported game revision's scripts, maps, shops, spawns, drops, recipes, quest replacements and existing controllers. Rank the routes for each supported build. Record skill, quest, coin, tool, space, location and safety requirements. Link the evidence for each route and for any exclusion. A missing implementation is work to schedule. For a single source, document why and how to detect availability and recover when it returns.
2. **Use the global requirements first.** Search [shared supply resolvers](../../control/tasks/supply-requirements.ts), [quest world supplies](../../control/tasks/quests/quest-world-supplies.ts) and [shared quest actions](../../control/tasks/quests/shared.ts). Mark each issue row **reuse**, **extend** or **new** and link the helper and regression. Add missing reusable goals and sources to the shared layer, promoting existing task-local code when available. Use [`RequirementSource` and `nextRequirement`](../../control/requirements.ts) for ranked choices with stable source IDs, recursive `requires`, observed `met` and `unavailable` conditions and cycle protection. Keep quest-specific eligibility and handoffs in the controller. Call the same resolver at initial acquisition and replacement. Include changed helpers in `checksumFiles`.
3. **Replan from observations.** Recount the deficit after every withdrawal, transaction, interruption or loss. Audit the goal, dependency path, attempted or skipped source, reason, stock, cost, item deltas and remaining need. Distinguish an absent shop row, zero stock, a short fill and stale state. Switch to the next eligible source. When all eligible sources are temporarily unavailable, wait for a meaningful change and re-evaluate without a scheduled timeout. A verified permanent prerequisite block needs separate evidence that all routes are unavailable and protected state is intact.
4. **Prove every branch.** Extend [planner tests](../../control/requirements.test.ts) for planner changes and the [shared supply regressions](../../control/tasks/supply-requirements.test.ts) or the corresponding shared helper tests for each new route. Force unavailable and cyclic dependencies, partial progress and eligibility changes. In the local controller, force **each** source in turn with all higher-ranked sources unavailable. Include primary depletion even after a successful empty-bank run. Exercise lost or consumed items again at the point of replacement. Link each I02 receipt, global regression and next handoff in the issue. Keep missing or failing routes visible and withhold readiness until every feasible path passes.

### Declare the source cases

Add `itemFallbacks` to the project specification. Use one entry per cohort and item ID. Order `sources` by priority. Give each a unique lowercase case slug within that cohort. This fragment shows two routes for a bakery regression. Complete the source search, add all other applicable paths and dependencies and link the shared implementation before sign-off. Reuse the [shared bread resolver](../../control/tasks/bread.ts) and [stall collector](../../control/tasks/bread-thieving.ts). See the [Merlin source cases](../../control/bench/projects/merlins-crystal/bread-cases.json).

```json
{
  "itemFallbacks": [{
    "cohort": "prepare", "item": "Bread", "itemId": 2309, "count": 1,
    "resolver": "control/tasks/bread.ts#ensureBread",
    "limits": "Reserve the loaf for the beggar. Stall access requires Thieving 5.",
    "handoff": "Verify the prepared kit and advance to King Arthur",
    "sources": [
      {"id": "baker", "requires": "Affordable stock in Ardougne", "fault": "No carried or banked loaf", "case": "bread-shop"},
      {"id": "bakery-stall", "requires": "Thieving 5 and free space", "fault": "Empty bank and Baker stock 0", "case": "bread-stall"}
    ]
  }]
}
```

`init` generates a pending issue row and an unwired I02 pass case per source. Fill in the fixture, force the declared condition, and prove it in `faults.I02`. In `checks`, return `source-<id>` with its observed `tick` and acquisition evidence, and `required-items` with numeric `id` and `count` observed before consumption. The runner checks the ID, minimum count, source tick by the final handoff and one invocation. The adapter must assert the actual route, deltas, following effect and reload state. Add separate fixtures for distinct faults, including no stock row, zero stock, unaffordable or partial stock, contested drops and release after restock. An expected block cannot satisfy a source case.

Version 2 manifests require the list. An empty list leaves the issue review pending and cannot satisfy an applicable I02 cohort. Historical v1 suites remain replayable. When adopting an existing suite, add the list and matching cases to the existing manifest, set version 2 and refresh the issue section with `main.py issue`. Preserve earlier receipts and results.

## Script lifetime and audit evidence

**No scheduled timeout.** Never give a run, checkpoint, preparation step, or gameplay test a fixed runtime limit. Omit the overall `runScript` timeout and do not recreate it with a timer, shell wrapper, test harness, or watchdog. End work only on a verified outcome, the user's configured finish condition, explicit cancellation, or an independently verified unrecoverable failure. [Repository rule](../../AGENTS.md#script-lifetime-and-audit-evidence)

Use a per-action observation window to recheck state when an effect is late. Reconcile any effect already committed before retrying. Keep recording progress during travel, restocks, gathering and respawns. Test a delayed effect beyond the former limit and verify the next handoff. Elapsed time alone never proves failure.

Add [structured audit events](../../sdk/audit-trace.ts) as each checkpoint is implemented. Record the selected resume stage and current game tick, tile and plane, journal status, relevant inventory and equipment, and the state that confirmed each handoff. Record dispatched actions and evidence of their effects, rejected observations, and recovery decisions. For a failure or interruption, record the reason and the last available state. Use the supported `failure` event kind and keep credentials and player chat out of the trace.

During development, inspect the persisted run through the [Fleet Desk audit API](../../AGENTS.md#audit-hosted-activities-over-https) when exercising the local Fleet Desk launch path. Verify that the worker retains entry, handoff, and terminal evidence for both success and failure. When adding a catalog task, exercise its launch from an updated catalog on an already-running worker. Preserve sanitized event and checkpoint evidence with the test receipt.

## Test death and catastrophic loss

Require seeded recovery tests for each script before sign-off. Use the normal entry point on a disposable local world. Run these cases at the applicable checkpoints in the [bench suite](fleet-desk-bench-suite.md#mandatory-scenarios).

1. Trigger a game death while an action is outstanding. Repeat at the same checkpoint in the same invocation. Verify that the old action is cancelled, no stale gameplay is dispatched while dead, and a fresh, living player with advancing ticks is observed before continuing.
2. Force loss of required inventory and worn gear. Cover partial loss, loss of the whole kit with banked replacements, and an empty bank with an in-game acquisition path. Reconcile retained items and committed progress. Rebuild only what is still required and verify the next game effect.
3. Record the invocation, ticks, life IDs, positions, progress, before and after item counts, replacement sources, and next handoff. Check for duplicate charges, consumption, output or rewards. Exercise the [quest-specific cases](quest-development.md#verify-death-and-catastrophic-loss) for quests.

Exiting on death, counting deaths as a terminal condition, relaunching, or restoring supplies by hand fails recovery. A restart from a post-death save is a separate replay. Reassess repeated failures using fresh game evidence. A genuine prerequisite block needs its own evidence and cannot earn recovery credit.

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

Use Python 3.9 or newer, the [Bun version pinned in CI](../../.github/workflows/ci.yml), and a prepared local engine checkout with dependencies and packed content. The [local fixture setup](quest-development.md#bring-up-a-playable-local-account) covers the engine build, game revision, and Lite client. Each case creates its own local world, account, profile, cache, and market database. For contention or mixed task switches, the adapter arranges the additional clients or plan execution in the disposable world. Keep raw saves, local credentials, and logs outside the repo. Publish sanitized evidence and durable fixture definitions.

```sh
suite=control/bench/projects/tutorial-exit/suite.json
python3 control/bench/script-project/main.py run "$suite" leave-island /tmp/tutorial-exit-run \
  --engine /path/to/packed-engine --candidate /path/to/controller-checkout
python3 control/bench/script-project/main.py plan "$suite" leave-island --seed 123
python3 control/bench/script-project/main.py run "$suite" leave-island /tmp/tutorial-exit-replay \
  --engine /path/to/packed-engine --seed 123 --fixture-seed 456
```

Replay seeds in the example are placeholders. Use `campaignSeed` and the fixture's `seed` from the receipt. Use a new output directory for every run. The runner selects local ports for each fixture. Use `--jobs` to run up to four isolated cases concurrently or `--world` for a fixed port set on a serial run.

`plan.json` records the full selection. Each case writes `receipt.json` with source checksums, initial and checkpoint save hashes, live and reloaded snapshots, fault observations, and script exits. `summary.json` reports the gate, fresh verified passes, expected blocks, failures, and incomplete cases. Qualify a checkpoint or pair with a fresh campaign covering the clean control and every applicable case and planned variant on stable inputs. The test plan determines the number of runs. After it passes, compare each [completed checkpoint and pair](scoped-validation.md#decide-what-to-rerun) against its own inputs before scheduling more gameplay. A seeded replay records its result separately. Use the task's existing unit tests and the [shared logic, Fleet Desk, and end-to-end checks](fleet-desk-bench-suite.md#execution-and-release-evidence) alongside the local campaign.

To reconstruct an archived ten-pass plan, use its original manifest, checkout and receipt. The current runner accepts `--legacy-plan` with the recorded `--seed` for plan inspection or diagnostic replay. Use `--fixture-seed` to select the recorded failing case. Any seeded replay earns zero fresh credit.

Run the bootstrap regressions with `python3 -m unittest discover -s control/bench/script-project`. To include the live smoke tests for a quest reward and a setup checkpoint, set `SCRIPT_BENCH_ENGINE` to the prepared engine checkout. Set `SCRIPT_BENCH_BUN` to select the Bun executable, `SCRIPT_BENCH_JOBS` for local concurrency, and `SCRIPT_BENCH_SMOKE_OUTPUT` to retain the smoke receipts.

## Publish test reports and update the issue

Write one Markdown postmortem per cohort under `control/bench/projects/<slug>/stage-reports/<cohort-id>.md`. Use the same report for later runs of that preparation checkpoint, stage, pair, or completion cohort. Link it in the row’s **Stage report** column and keep the underlying run JSON in **Evidence**. Use a dash while either record is pending.

For each retained or requalified result, link the original receipt, record the relevant digest, and identify any changed dependency and affected pairs. Keep the last passing count visible alongside the current status. Record the reason for any full-file fallback. Use the same rule on resumed projects and handoffs.

Open the stage report with the checkpoint’s required observation, candidate, and fresh gate result. Give each executed test a short prose section. Explain the failure or recovery question the test answers, why it matters in the normal controller, and what source establishes that behavior. Identify the target, action, starting state, and how the fixture injects its condition. State the expected recovery, the exact outcome and saved state, and the conditions under which the run demonstrates that recovery. Use the table for counts or fixture lookup when useful.

For a failed attempt, identify the first check that failed and the cause established by the evidence. Record the fix and the retest result, with links to the original receipts and test implementation. Distinguish documented runtime behavior, an observed incident, and a synthetic fixture. Mark unestablished causes and incident details as `[information not in sources]`. Keep applicable tests awaiting results visible.

Write one Markdown report per executed test for each script. Store it in `control/bench/projects/<slug>/test-reports/<test-id>.md` using the declared scenario ID, such as `N01.md`. Use `clean.md` for the clean controls. Append results from other checkpoints, pairs, replays, and revised candidates to that same report. Link each report in the issue's **Test reports** section and from `test-reports/README.md`. Keep pending or inapplicable coverage in the applicability matrix.

State what the test exercises, then list the recorded runs by checkpoint. Include the fixture and seed, candidate or checksum, elapsed time when recorded, the stimulus and observed effect or failure, and the saved state when verified. Link each result to its published run JSON or receipt, which retains the exact checksums and replay inputs. Label fresh passes, expected blocks, failed or interrupted attempts, and diagnostic replays. Preserve the earlier outcomes when a fix passes on a new checksum.

Use separate issue tables for preparation and supplies, journal and scene stages or activity checkpoints, overlapping pairs, and completion and rerun. Give each row a text label alongside its status color. Use 🟢 for a passed gate, 🟡 for pending, ready, running, or waiting work, and 🔴 for a failed, reset, or blocked gate. Keep the fresh pass, expected block, and failure counts visible. Record local and release readiness separately. [Issue template](../../.github/ISSUE_TEMPLATE/script-project.md) · [Regicide tracker](https://github.com/notdiogen
