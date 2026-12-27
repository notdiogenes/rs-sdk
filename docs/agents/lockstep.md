# Local development for quests and activities

**Start at the nearest legal checkpoint.** Use this page to choose the next run. The [script project contract](script-project.md) defines manifests and handoffs. The [bench scenarios](fleet-desk-bench-suite.md#mandatory-scenarios) define what the controller must prove. The [quest release checklist](quest-development.md#close-out-verification) still governs VPS sign-off.

## Choose the clock

**Develop and qualify every new or resumed quest in local lockstep.** This includes preparation, journal stages, puzzles, supply routes, combat, recovery, adjacent handoffs and full-route debugging. Use the same controller, fixtures, effects and reload assertions through final qualification.

| Purpose | [Shared runner](../../control/bench/script-project/main.py) flags for a quest | Evidence on success |
| --- | --- | --- |
| Develop or replay a case | No clock flag, or explicit `--lockstep`. Add `--case` or `--seed` as needed. | `gate: simulation`, zero fresh credit |
| Answer a timing question | `--realtime --seed N --case ID` at 400 ms | `gate: replay`, timing evidence only |
| Qualify a quest checkpoint or pair | `--lockstep --qualify-lockstep` on the full reviewed cohort, with no case, seed, fixture, legacy or chaos selection | `gate: lockstep-pass` on current inputs |

The manifest's `kind` sets the default. Activities retain their real-time default and qualify with a complete fresh `--realtime` campaign at 400 ms and `gate: pass`. Pass `--lockstep` to develop an activity in simulation. Record why each quest requires native timing evidence or why the lockstep checks cover its risks. For a client race, shared-world contention or simulator discrepancy that depends on elapsed time, use the closest legal fixture at 400 ms. Record the timing hypothesis, observed trigger, action, effect and saved result. Resolve any required timing gap before handing the pinned candidate to the user. Keep the [VPS sign-off](quest-development.md#close-out-verification) separate.

## Development order

1. Read the [issue handoff](script-project.md#mandatory-agent-handoff). Confirm the revision, scope and last observed effect. [Compare existing evidence](scoped-validation.md#decide-what-to-rerun) before scheduling gameplay. Reuse matching results.
2. Seed a disposable account at the closest legal entry. Verify the journal or task state, tile, inventory and [base levels](script-project.md#account-baseline) after login. Wire one clean case through the ordinary controller to its next observable effect and reload. Run it locally in lockstep. Use the [clock rules](#choose-the-clock) for timing or client-specific diagnostics.
3. Identify the branches that matter and the smallest fixtures that can expose them. Record applicability once. Start with a baseline. [Check correctness and coverage separately](#read-the-result). Replay a defect from the original conditions. Use extra seeds or targeted chaos for a named uncertainty. Cover every applicable case and variant, including repeated loss, interruption and recovery. Extra exploratory seeds cannot substitute for a complete qualifying campaign.
4. For qualification run the complete affected cohort fresh with `--lockstep --qualify-lockstep` for a quest or `--realtime` for an activity. Verify both current parents before qualifying an adjacent pair. Start at the first entry and observe both handoffs in one invocation. Stop at the handoff into verified work unless a longer run was requested. Follow the [recovery](script-project.md#test-death-and-catastrophic-loss), [full-cycle and release checks](fleet-desk-bench-suite.md#execution-and-release-evidence).
5. Refresh the issue with the next assignment, revision, reproduction command, unresolved cases and evidence. Group exploratory runs in the stage notes. Keep the original failing seed and the minimized reproducer. Count only current qualifying evidence in the status table.

Keep compilation, type checking, cache builds and other heavy test suites separate from gameplay on the same machine. Finish them first or wait until the last world has closed. Use one world for timing comparisons. [Check resource use](#check-cpu-and-memory) before scaling up.

## Read the result

Judge each run by its declared checks. Judge exploratory coverage across successful runs in the same test set. Seeds repeat starting conditions. Timing, rolls and recovery choices can vary.

| `status` | `correctness` | Exit | Next action |
| --- | --- | --- | --- |
| PASS | PASS | 0 | Keep the evidence. Move on when the required paths are covered. |
| COVERAGE GAP | PASS | 0 | Check `coverageGaps`. For a required behavior use a focused probe or bounded search. Record optional gaps and stop. |
| FAIL | FAIL | 1 | Keep the failing receipt. Investigate the first broken assertion, incomplete run or changed input. Replay the incident after the fix. |

Read the JSON even on exit 0. Errors that prevent a report still exit nonzero. A missing declared scenario trigger, incorrect reward or failed reload fails the case. A missing exploratory event leaves a gap. If both occur, FAIL takes priority. Failed cases earn no coverage. Keep `gate` and `freshGatePasses` separate for release decisions.

For a known defect, reproduce the specific trigger and verify the recovery and next handoff. If the trigger never occurs, keep the incident open and force it in a fixture. Investigate exact timing when it explains a defect. Routine quest work needs no repeat count for identical traces.

## When to stop looking for sources

Account for every required item, quantity, object interaction, access condition, consumable, replacement and prerequisite on the supported path. Check inventory, equipment, bank, the [shared resolver](../../control/tasks/supply-requirements.ts) and [quest supplies](../../control/tasks/quests/quest-world-supplies.ts) first. Extend reusable logic and its regression tests there. Keep journal-specific exchanges in the script.

Choose **one reachable representative per distinct behavior**. A different gate, plane, transport, tool, transaction, risk or recovery decision can justify another case. A different coordinate reached by the same logic can share evidence. If the controller switches sources, make the preferred source unavailable and prove that switch. For a single temporary source, show the wait and recovery.

For example, for Snape grass pickups using the same route and interaction, prove one pickup through the next handoff. Add a blocked-first-source case if switching is supported. Stop once the required quantity, supported alternatives and recovery decisions are accounted for. Group known equivalent locations under a reason for deferral. Open-ended map cataloguing is separate work. Expand when a supported path remains uncovered, a replay exposes a gap or the owner requests a broader survey.

Use [behavior coverage](script-project.md#declare-the-source-cases) for new I02 rows. Preserve archived plans. Record offline reachability, pickup-only probes and controller routes separately. A qualifying route must show the shortage, normal travel, exact source and inventory evidence, downstream handoff and reload. A permanent block requires proof that every supported route is unavailable.

## Which test takes priority?

**The stage case takes priority.** For each applicable scenario, define the fault, observable trigger, expected recovery or protected block and saved result. Reuse a simulator event when it exercises that exact condition. One fixture can cover multiple IDs when its adapter proves each trigger. Keep a specific injection for any missing transition, timing boundary or known incident. A successful chaos run alone earns no scenario credit.

| Question | First test | Evidence still required |
| --- | --- | --- |
| Can this stage advance? | Clean, nearest legal entry | Effect, exact handoff and reload |
| What if a resource disappears? | `compete` for nearby rocks or trees | The intended target changed, then the controller recovered. Force it explicitly if missed. |
| What if a door starts closed? | `doors` | Observe the relevant door and crossing. A world-wide change count is insufficient. |
| What if input arrives late? | `jitter` | Show which decision or action was affected. Delay observations separately for a stale-state case. |
| What if connectivity is lost? | Force `drop` or `restart` at a known boundary | Observe disconnection, restoration, state reread and safe continuation or the specified stop. |
| What if items are lost, a reward repeats or the player dies? | Explicit I02, Q01 or C01 fixture | Verify exact state before and after, including same-invocation recovery after death, repeated death and catastrophic loss. |

Keep [audit and lifetime rules](script-project.md#script-lifetime-and-audit-evidence) in force. Avoid scheduled gameplay timeouts. Preserve evidence of a stalled client or an incomplete campaign. Reproduce the failing condition in lockstep. If timing could explain a simulator discrepancy, compare the same case at 400 ms and document the observed difference.

## Run one case

Use the [local setup](quest-development.md#bring-up-a-playable-local-account) with Bun pinned by [CI](../../.github/workflows/ci.yml), Python 3.9+ and a packed engine that contains [the simulator](../../server/engine/tools/lockstep). Use a clean engine revision for dependency-scoped cases. Run from the repository root. Give every run a new private output directory outside the checkout.

For a runnable quest example, this [Doric smoke test](../../control/bench/script-project/test_live.py) creates a temporary quest manifest and runs without a clock flag. It verifies completion, reload and zero fresh credit.

```sh
out=$(mktemp -d)
SCRIPT_BENCH_ENGINE="$PWD" SCRIPT_BENCH_SMOKE_OUTPUT="$out" PYTHONPATH=control/bench/script-project \
  python3 -m unittest -v test_live.LiveScriptSuiteTest.test_default_doric_reload_uses_lockstep_without_credit
```

For your own wired quest, run the selected checkpoint from the issue handoff. Set `suite` to its manifest path and `stage` to the checkpoint ID.

```sh
bench=control/bench/script-project/main.py
out=$(mktemp -d)
python3 "$bench" run "$suite" "$stage" "$out/clean" --engine . --case clean
```

Once the quest checkpoint is ready, run the entire reviewed cohort in a new output directory. Omit `--case`, `--seed`, `--fixture-seed`, `--legacy-plan`, `--chaos` and `--drop-at`. Keep every required fault inside the declared fixtures so the receipt proves it fired.

```sh
python3 "$bench" run "$suite" "$stage" "$out/fresh" --engine . --lockstep --qualify-lockstep
```

For an **activity** such as cannonball production, request lockstep explicitly.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/falador-steel-cannonballs/suite.json
out=$(mktemp -d)
python3 "$bench" list "$suite"
python3 "$bench" run "$suite" load "$out/clean" --engine . --lockstep --case clean --seed 101
```

`--case` runs the named wired case and its generated variants. The rest of that cohort may still be under construction. Its own declared triggers, live checks, required handoffs and reload checks remain mandatory. To replay, keep the manifest, code, mode, case selection, campaign `--seed` and fault options fixed. Add `--fixture-seed` from the receipt to select one variant of **that** plan. Switching from an entire cohort to `--case` can change the generated seeds.

For a targeted comparison switch to `--realtime`, keep the original `--case` selection and supply the same explicit `--seed`. Remove the simulator’s chaos options. Reproduce the fault through a declared fixture on both clocks and verify that it fired.

Declare scopes for both stages before qualifying a quest pair. For a qualifying scoped pair, supply `--qualified LEFT RIGHT` with both current qualifying parent runs. A diagnostic lockstep quest pair can run before either parent qualifies. Supplied evidence is always checked. Verify the expected gate in `summary.json`, stable inputs, matching coverage and fresh credit.

For a fresh quest pass check `mode: lockstep`, `gate: lockstep-pass`, `qualificationPolicy: quest-lockstep-v1`, `simulationTickMs: 400` and a null `tickMs`. The simulated tick duration represents game time. A native check records `mode: realtime` and `tickMs: 400`. See [the scope verifier](../../control/bench/script-project/scopes.py).

An ordinary lockstep run without the qualification flag keeps `gate: simulation` even when the runner generated its seed. A seeded real-time replay has `gate: replay`. Both earn zero fresh passes. Preserve older receipts for the exact cases and conditions they demonstrate. Never add those results together to manufacture a fresh cohort pass. See the [clock selection and reload results](../../control/bench/script-project/reports/quest-default.json).

## Check CPU and memory

Start at `--jobs 1`. The [shared monitor](../../control/bench/script-project/bench_resources.py) runs automatically on both clocks. It samples Linux counters every second of wall time, including startup and save verification. See [Doric’s measured planner windows](../../control/bench/script-project/reports/doric-resources.json) for an example. Check the following files in the private output directory.

- `summary.json` → `resources` counts fixtures with `ok`, `partial` or `unavailable` readings. It reports the highest sampled host load, lowest available host memory and largest single-fixture worker peaks across the campaign. Parallel cases share a host. Avoid adding their peaks together.
- Each `receipt.json` → `resources` contains sampled peaks by role, the number of readings and the longest gap in milliseconds. These diagnostics survive failed cases and never change the verdict.
- Each `resources.jsonl` records setup, exercise and reload. Match `atMs` to the planner audit’s `observedAt` in Unix milliseconds. CPU covers the preceding `gapMs`. Memory is an instantaneous reading. A large gap leaves activity inside it unresolved.

Host `busyPct`, `ioWaitPct` and `stealPct` use whole-machine capacity. Worker `cpuPct` uses 100% per core. Worker RSS sums resident pages across the fixture’s direct child processes. Shared pages may count more than once. Short-lived processes can fall between samples. The first reading for a process has no CPU delta. Unavailable counters are omitted or null, including optional Linux CPU and memory pressure averages. Check container limits separately on constrained runners.

For a timeout, preserve the failed run. Check the request window for high host CPU, falling available memory, pressure or a sampling gap. Compare it with the same fixture in isolation on the same revision before changing any deadline. A successful retry alone cannot identify the cause. Increase parallelism only after observing adequate headroom.

## Choose a disturbance

Add `--chaos jitter,doors` to select a subset or `--chaos` to enable all five. These are [bench-local controls](../../server/engine/tools/lockstep/faults.ts).

| Switch | Effect |
| --- | --- |
| `jitter` | Delay selected buffered input for one or two ticks. |
| `doors` | Vary eligible doors and gates at boot and periodically change a subset. |
| `compete` | Periodically deplete nearby eligible rocks and trees using the engine's location lifecycle. |
| `drop` | Close the seeded account's socket. |
| `restart` | Close connected clients and refuse login for 30 game ticks. The process stays up. |

For short cases use `--chaos drop --drop-at 14` or `--chaos restart --drop-at 14`. The offset is measured in engine ticks from first login. A positive offset requires exactly one disconnect type. The simulator leaves recovery to the tested client and controller. Never relaunch a failed script to turn the original case green.

Read `summary.json` and `coverage.json` alongside the receipt. Here `coverageTargets` lists requested disturbances. A switch missing across all verified cases appears in `coverageGaps`. Each case lists its own `notObserved` switches. Door counts describe world changes and resource events describe nearby depletion. Neither identifies the target a particular script needed. Inspect `game.simulation_events()`, corroborate the effect with game state and return the relevant `faults` evidence. Declare required triggers in the qualifying fixtures and verify each actual effect. Keep targeted 400 ms reproductions for timing-sensitive triggers.

## Compare the clocks

The [original Doric experiment](../../control/bench/script-project/reports/doric.md) records time savings, replay variation and two disconnect failures. The [current suite](../../control/bench/projects/dorics-quest/README.md) exercises one supervised Lite replacement while the same quest process reconciles the journal. Run the [fixed drop and restart regressions](../../control/bench/script-project/test_doric_recovery.py) with `SCRIPT_BENCH_ENGINE="$PWD" PYTHONPATH=control/bench/script-project python3 -m unittest -v test_doric_recovery`. Hosted reconnection still needs separate evidence.

```sh
out=$(mktemp -d)
python3 control/bench/script-project/doric.py "$out/stocked" --seeds 101 100 101 --chaos
python3 control/bench/script-project/doric.py "$out/bank" --seeds 100 --bank-iron
```

[The comparison](../../control/bench/script-project/doric.py) alternates the first clock, uses fresh disposable accounts and verifies the reward and reload. Each output has a `comparison.json` with the input hashes, trial measurements and median ratios. `scriptMs` comes from the controller audit, `exerciseMs` includes the adapter's live observation, and `fixtureMs` includes setup, logout, reload and teardown. Exclude failed or interrupted comparisons from speed claims and preserve the failures. Keep credentials, saves and raw logs private.

The [engine clock](../../server/engine/tools/lockstep/engine.ts) waits for fresh input from connected clients. [Bun Lite](../../control/bench/script-project/lockstep/lite.mjs) drains a tick and sends a reply after [controller processing](../../control/bench/script-project/lockstep/controller.mjs). A pending action may need a later game tick to settle. Inspect `lateTicks` for dispatch releases.

Use the [SDK gameplay clock](../../sdk/execution-context.ts) for action budgets and remaining time inside their loops. In lockstep an 8,500 ms deadline allows 22 observed client ticks at 400 ms per tick, rounded up. Check `timeoutTicks` and the before/after ticks in the observation audit. A 15-second wall-clock guard handles stalled ticks. Live SDK clients keep their wall-clock deadlines.

Simulation seeds the world cycle and disturbances. Network scheduling, workers, independent controller timers and the 20 ms Lite action loop still use wall time. Check actual event traces and verify timing-sensitive findings at 400 ms. Use targeted real-time quest runs when native Lite timing or multi-client coordination affects the result. The user runs the final untouched-journal test on the VPS.

## Doric mining regression

Run one shared resolver test on the prepared local engine from the repository root. Keep the output path to inspect the receipt.

```sh
out=$(mktemp -d)
SCRIPT_BENCH_ENGINE="$PWD" SCRIPT_BENCH_SMOKE_OUTPUT="$out" \
  PYTHONPATH=control/bench/script-project python3 -m unittest -v test_doric_mining.DoricMiningTest.test_live_mining_reload
```

The [adapter](../../control/bench/script-project/doric_mining.py) starts with a rune pickaxe, 41 Mining and an empty bank. The [test](../../control/bench/script-project/test_doric_mining.py) uses seed 101 and checks clay, copper and iron against their I02 targets in one invocation. It verifies the journal, one quest point, 180 coins, Mining XP, retained pickaxe and consumed materials after logout and reattachment. This records one diagnostic case with zero qualification credit. The offline adapter tests and [shared resolver short-fill test](../../control/tasks/supply-sources.test.ts) run without a game server.

For changes to SDK deadlines or interrupted mining, run the [iron depletion regression](../../control/bench/script-project/reports/doric-clock.md) on both clocks. This uses seed 102 and forces the first targeted iron rock to deplete once. Require a matching rock and tile, a retry within the quest's existing limit before the first ore, the full delivery and a verified reload. Compare tick budgets and outcomes. Identical event traces are unnecessary.

```sh
out=$(mktemp -d)
SCRIPT_BENCH_ENGINE="$PWD" SCRIPT_BENCH_SMOKE_OUTPUT="$out" \
  PYTHONPATH=control/bench/script-project python3 -m unittest -v \
  test_doric_mining.DoricMiningTest.test_iron_loss_lockstep \
  test_doric_mining.DoricMiningTest.test_iron_loss_realtime
```

## Select regression seeds

Use [the Doric mining search](../../control/bench/script-project/doric_seeds.py) for a specific coverage gap. For a routine change, use the baseline above or a focused probe. The search uses the normal bench in disposable worlds. Both calibration sessions count against the live budget. Private outputs include accounts and saves. [Measured results and replay limitations](../../control/bench/script-project/reports/doric-seeds.md)

```sh
out=$(mktemp -d)
bench=control/bench/script-project/doric_seeds.py
python3 "$bench" "$out/search" --engine . --screen 32768 --budget 14
python3 "$bench" "$out/replay" --engine . --replay "$out/search/seed-coverage.json"
```

The [shared selector](../../control/bench/script-project/seed_coverage.py) screens singleton cases using the campaign planner. Give each provider a behavior registry, calibrated ranking function and evidence checks. Explore uncovered goals within the budget, skipping duplicate world seeds. A forecast earns no coverage. Keep a separate fixture for any required behavior that remains missing.

Read `seed-coverage.json` using the [result table](#read-the-result). A search targets the full registry. A replay targets the union of behaviors originally demonstrated by the retained cases. The original expectations survive repeated replays.

- `missedOnReplay` lists changes by seed. If a different passing case supplies the same behavior, the set still covers it.
- `coverageGaps` lists targets missing from the entire passing set. `uncovered` lists all missing registry entries, including any outside this replay's scope.
- `selected` covers the observed behaviors in this run. Selection is exact for up to 16 behaviors or 16 distinct coverage sets and greedy beyond that. `keep` also retains the baseline, failures and original replay cases.

For a focused test, choose one command below. Check `probeTriggered` and the result in `probe.json`. Each fixture uses seed 101 and records its intervention separately. The [game](../../server/content/scripts/skill_mining/scripts/mining.rs2) handles mining, loot, XP and respawns. The [adapter](../../control/bench/script-project/doric_mining.py) verifies the same gems before delivery and after reload. See [all three outcomes on Doric’s Quest](../../control/bench/script-project/reports/doric-verdicts.md).

```sh
python3 "$bench" "$out/sapphire" --engine . --probe sapphire
python3 "$bench" "$out/retry" --engine . --probe retry
python3 "$bench" "$out/competition" --engine . --probe competition
```
