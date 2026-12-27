# Scoped validation for quests and activities

A completed result belongs to a checkpoint and the inputs it exercised or could reach. Keep a pass across commits when its recorded inputs and runtime still match. Apply this rule to new and resumed quests, setup, supply, repeatable work, finish stages and overlapping pairs. See [script projects](script-project.md), [quest gates](quest-development.md#count-local-stage-and-pair-results) and [Fleet Desk coverage](fleet-desk-bench-suite.md#execution-and-release-evidence).

Use [lockstep](lockstep.md#choose-the-clock) for quest development and qualification. Check the gate and current dependency digest for each qualifying row and pair prerequisite. Activities continue to qualify in real time. A changed runner or server tree affects the existing scope identity. Compare recorded inputs before retaining or replacing earlier evidence. Preserve historical counts separately.

## Declare a checkpoint

Install the root dependencies with `bun install --frozen-lockfile`. Keep listing controller files and data in `checksumFiles` and project helpers in `adapterFiles`. Add `dependencyScopes` in the project specification or generated `suite.json` as each checkpoint is wired. Start with the [one-stage activity](script-project.md#project-specification) or the [tested multi-stage example](../../control/bench/script-project/test_scopes.py).

This example separates preparation, work and completion. A shop or stall fixture uses its own helper. List a helper on every stage or group that can invoke it.

```json
{
  "adapterFiles": ["prepare.ts", "work.py", "shop.ts", "stall.ts"],
  "dependencyScopes": {
    "stopEnv": "RS_BENCH_STOP",
    "stages": {"prepare": ["prepare.ts"], "work": ["work.py"], "finish": []},
    "groups": {"shop": ["shop.ts"], "stall": ["stall.ts"]}
  }
}
```

Pass `env={"RS_BENCH_STOP": case["steps"][-1]}` to the [local runner](../../control/bench/script-project/local_game.py) on every launch. In a controller with multiple steps, use an explicit return such as `if (process.env.RS_BENCH_STOP === 'prepare') return;` after verifying the effect. Conditional recovery, death, supply replacement and refusal paths remain in scope. Load later modules after the boundary when their initialization can be isolated.

- List every stage using each adapter helper. Use `groups` for additional files selected by `fixture.group`. Include reused helpers and all applicable groups. Unassigned adapter files, Python module initialization, the adapter, seed, logout, runner and analysis code stay shared. Add methods invoked outside the normal entry point to `dependencyScopes.always` using names such as `sdk/index.ts#BotSDK.waitForReady`. Review custom probes, dynamic dispatch, runtime configuration and files read by path explicitly.
- The [analyzer](../../control/bench/script-project/dependency-graph.mjs) follows local TypeScript imports and symbol references, including callbacks, data, methods and recovery branches. Ordinary method bodies have individual hashes. Module initialization and constructors stay shared. Ambiguity can widen a result. An unresolved local import stops analysis. Keep an unresolved stage on full-file validation until the scope is defensible.
- The [recorder](../../control/bench/script-project/observe-sdk.mjs) logs the first use of each BotSDK or BotActions prototype method in the controller process. It records names only. Missing or unexpected observations fail the fixture. Repair the dependency definition and rerun the affected gate. A method absent from a trace can still be reachable in a fallback.
- During a campaign the full file hashes and checkout revisions must remain stable. Run in an isolated checkout. An end-to-end run, a legacy project or an undeclared stage retains the full-file checks. The [engine identity](../../control/bench/script-project/scopes.py) uses the tracked server tree and runtime versions. Use a clean engine built from that tree.

## Decide what to rerun

Compare the last complete passing campaign per row with the proposed checkout. Check subsequent attempts before accepting a result. A failed, assisted or partial campaign resets its row even if the inputs are unchanged. Keep its receipts and do not select an older success to hide that outcome.

| Change since qualification | Retain | Requalify |
| --- | --- | --- |
| Commit, documentation or receipts only, with identical measured inputs | All matching results | None |
| One controller step, stage fixture, supply source or adapter helper | Unaffected stages and pairs | Every consuming stage and its dependent pairs |
| A pair's transition case only | Both individual stages and other pairs | That pair |
| SDK method or helper shared by several paths | Rows outside those paths | Every caller, including indirect, fallback and recovery paths, and dependent pairs |
| Shared initialization, engine tree, runtime, runner or analysis inputs | Only rows with matching inputs | Every affected row, potentially the full suite |
| Unresolved dependency, missing trace or older evidence without a matching scope | Historical evidence and unrelated proven passes | Resolve the gap before claiming a scoped pass. Keep full-file checks where coverage is undeclared. |

Record the reason and first changed input in the issue, alongside the last verified count and receipt link. Use `dependencies.json` for the measured inputs, `summary.json` for the gate and `receipt.json` for each case and its observed SDK calls. A trace alone cannot rule out an unexercised failure path.

Run these commands from the repository root. The example qualifies a quest pair. For an activity replace `--lockstep --qualify-lockstep` with `--realtime`. Substitute your project, stages, result directories and packed engine. Set `BASE` to the commit that earned the result being reviewed. The input comparison cannot award passes.

```sh
bench=control/bench/script-project
suite=control/bench/projects/sample-script/suite.json
python3 "$bench/impact.py" "$suite" --base "$BASE" --scripts
python3 "$bench/impact.py" "$suite" --cohort prepare --verify ../prepare-run
python3 "$bench/impact.py" "$suite" --cohort work --verify ../work-run
python3 "$bench/main.py" run "$suite" prepare--work ../pair-run \
  --lockstep --qualify-lockstep --qualified ../prepare-run ../work-run --engine .
python3 "$bench/impact.py" "$suite" --cohort prepare--work \
  --verify ../prepare-run ../work-run ../pair-run
```

The report lists changed functions, fixture IDs, source declarations, test files and parent stages. `--scripts` adds whole-script comparisons for task entry points, including projects without stage declarations. Use `--head` to compare two local commits. Give `--engine` to the verifier when running a separately pinned engine. Verify a pair with both stage results and the pair result. For release, omit `--cohort` and supply one current result per declared stage and pair. Check remaining full-file gates, all I02 sources, failure replays, recovery, rerun and end-to-end evidence separately.

For a new quest stage run a fresh, complete `--lockstep --qualify-lockstep` campaign and verify `gate: lockstep-pass`. A prior complete 400 ms pass keeps its original gate and can serve as a prerequisite when the [verifier](../../control/bench/script-project/scopes.py) confirms its full current plan, dependencies and runtime. Activities require a fresh `--realtime` campaign at 400 ms and `gate: pass`. Include the clean control, every applicable case and every planned variant. Check triggered faults, actual recovery and saved handoffs. Keep diagnostic simulations and seeded replays at zero fresh credit.

A pair covers both stages' applicable cases and its own transition fixtures. Declare dependency scopes before qualifying a quest pair. Supply both current individual passes with `--qualified` and verify each against its own digest. A diagnostic lockstep quest pair may exercise both handoffs before individual qualification. Supplied parent summaries must still qualify. Keep the existing parent checks for scoped activity pairs. The parent digests can differ from each other. For a repeatable work cycle such as `work--work`, supply the same verified individual summary in both argument positions. Use the [declared test boundary](script-project.md#choose-the-test-boundary) to seed verified prerequisites and exercise the transition that needs evidence. Preserve the scope of each receipt when reusing it. A targeted replay binds its exact seed, generated case, supply requirements and applicable helpers. It never earns fresh credit. Document why native 400 ms verification is needed or unnecessary. Keep any required targeted timing receipts alongside the scope they exercise.

## Repository impact report

The [Script impact workflow](../../.github/workflows/script-impact.yml) compares the current commit with the previous push or the pull request baseline. It lists affected scripts, declared stages and pairs with their first changed input. Download the `script-impact` artifact for every change. The workflow runs dependency tests and a static comparison only. Reproduce the comparison locally with full Git history and the root dependencies installed.

```sh
python3 control/bench/script-project/impact.py --base "$BASE" --head HEAD --scripts --output impact.json
```

The report scans `control/tasks` for TypeScript entry points using `runScript`, `runToolkitQuest` or `import.meta.main`. Stage coverage comes from the manifests under `control/bench/projects`. A missing stage on either side requires review. Verify the actual evidence separately because a push may start from a different revision than the last passing run.

## Historical evidence

`--legacy` checks original inputs and saved handoffs against a specified revision using the current ownership map. Keep raw evidence intact. A historical match retains its original classification. Targeted evidence may support the exact audited case. Combining historical replays cannot create a qualifying campaign. Use a receipt index with campaign metadata and fixture records for this check. A legacy report without the new runtime proof cannot be used as a new scoped pair prerequisite. Supply the full history for the candidate, target and engine.

For older projects, declare each stage as it is wired. Preserve the original receipts and status. Check prior campaigns with `--base "$BASE" --head "$TARGET" --legacy "$INDEX"` when a compatible index exists. If the comparison lacks the necessary inputs, record the gap and obtain a qualifying result for that row. Leave unrelated verified rows alone.

The move to case-based qualification changes the shared planner and verifier checksums. Keep the old campaign and its counts as history. For a current scoped pass that references the old runner, follow the runner-change rule above and qualify the affected row against its current case plan. When resuming an issue, use the case plan as the target for new work and keep earlier counts with their receipts.
