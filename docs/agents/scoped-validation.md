# Scoped validation for scripts

A fresh result belongs to a checkpoint and its inputs. Reuse a completed result across commits when its recorded scope and environment still match. Keep all earlier receipts. A reset affects the changed row and overlapping pairs that depend on it. A failed, assisted or partial run resets its row even if its inputs are unchanged. Never select an earlier pass to hide a later failure.

## Declare a checkpoint

Install the root dependencies with `bun install --frozen-lockfile`. Keep listing controller data, scripts and helpers in `checksumFiles` and project files in `adapterFiles`. Add `dependencyScopes` when wiring the first checkpoint. See the [Heroes manifest](../../control/bench/projects/heroes-quest/suite.json) and [controller](../../control/tasks/quests/heroes-quest.ts).

```json
{
  "dependencyScopes": {
    "stopEnv": "RS_HEROES_STOP",
    "stages": {
      "preflight": ["stale.ts"],
      "accept": ["accept-faults.ts", "heroes-death.ts"]
    },
    "always": [
      "sdk/index.ts#BotSDK.sendClickComponent",
      "sdk/index.ts#BotSDK.waitForReady",
      "sdk/index.ts#BotSDK.waitForTicks"
    ]
  }
}
```

- Set the named environment variable to the final step ID on every controller invocation, including recovery. Keep the normal controller. Use an explicit early return at the verified boundary. Conditional recovery, death, supply replacement and refusal paths remain in scope. Load later modules after the boundary when their initialization can be isolated.
- List every stage using each adapter helper. Use `groups` for additional files selected by `fixture.group`. Include reused helpers and all applicable groups. Unassigned adapter files, Python module initialization, the adapter, seed, logout, runner and analysis code stay shared. Add methods invoked outside the normal entry point to `always`. Review custom probes, dynamic dispatch, runtime configuration and files read by path explicitly.
- The [analyzer](../../control/bench/script-project/dependency-graph.mjs) follows local TypeScript imports and symbol references, including callbacks, data, methods and recovery branches. Ordinary method bodies have individual hashes. Module initialization and constructors stay shared. Ambiguity can widen a result. An unresolved local import stops analysis. Keep an unresolved stage on full-file validation until the scope is defensible.
- The [recorder](../../control/bench/script-project/observe-sdk.mjs) logs the first use of each BotSDK or BotActions prototype method in the controller process. It records names only. Missing or unexpected observations fail the fixture. Repair the dependency definition and rerun the affected gate. A method absent from a trace can still be reachable in a fallback.
- During a campaign the full file hashes and checkout revisions must remain stable. Run in an isolated checkout. An end-to-end run, a legacy project or an undeclared stage retains the full-file checks. The [engine identity](../../control/bench/script-project/scopes.py) uses the tracked server tree and runtime versions. Use a clean engine built from that tree.

## Decide what to rerun

Run these commands from the repository root. Use the last qualified revision for `BASE`. The comparison describes input changes only. It cannot award passes.

```sh
bench=control/bench/script-project
suite=control/bench/projects/heroes-quest/suite.json
python3 "$bench/impact.py" "$suite" --base "$BASE" --scripts
python3 "$bench/impact.py" "$suite" --cohort preflight --verify ../preflight-run
python3 "$bench/main.py" run "$suite" preflight--accept ../pair-run \
  --qualified ../preflight-run ../accept-run --engine .
```

The report lists changed functions, fixture IDs, source declarations, test files and parent stages. `--scripts` adds whole-script comparisons for task entry points, including projects without stage declarations. Use `--head` to compare two local commits. Give `--engine` to the verifier when running a separately pinned engine. Verify a pair with both stage results and the pair result. For release, omit `--cohort` and supply one current result per declared stage and pair. Check remaining full-file gates, all I02 sources, failure replays, recovery, rerun and end-to-end evidence separately.

A fresh stage qualifies when the clean control and every applicable case and planned variant meet their declared outcomes. A pair inherits the union of both stages and its own transition fixtures. Both current individual summaries are required before launch. The parent digests can differ from each other. Use the [declared test boundary](script-project.md#choose-the-test-boundary) to seed verified prerequisites and exercise the transition that needs evidence. Preserve the scope of each receipt when reusing it. A targeted replay binds its exact seed, generated case, supply requirements and applicable helpers. It never earns fresh credit.

## Repository impact report

The [Script impact workflow](../../.github/workflows/script-impact.yml) compares the current commit with the previous push or the pull request baseline. It lists affected scripts, declared stages and pairs with their first changed input. Download the `script-impact` artifact for every change. The workflow runs dependency tests and a static comparison only. Reproduce the comparison locally with full Git history and the root dependencies installed.

```sh
python3 control/bench/script-project/impact.py --base "$BASE" --head HEAD --scripts --output impact.json
```

The report scans `control/tasks` for TypeScript entry points using `runScript`, `runToolkitQuest` or `import.meta.main`. Stage coverage comes from the manifests under `control/bench/projects`. A missing stage on either side requires review. Verify the actual evidence separately because a push may start from a different revision than the last passing run.

## Historical evidence

`--legacy` checks original inputs and saved handoffs against a specified revision using the current ownership map. Keep raw evidence intact. A historical match retains its original classification. A legacy report without the new runtime proof cannot be used as a new scoped pair prerequisite. Supply the full history for the candidate, target and engine.

```sh
project=control/bench/projects/heroes-quest
python3 control/bench/script-project/impact.py "$project/suite.json" \
  --base 99cb0ec --head 541ae11 --cohort ice-kit --cohort rockslide \
  --legacy "$project/evidence/ice-kit-egg3.json"
```

Publish the affected rows and the first changed dependency in the tracking issue. Preserve previous successful counts alongside current qualification. Link the sanitized evidence, stage report and per-test outcomes. Record incomplete work separately.
