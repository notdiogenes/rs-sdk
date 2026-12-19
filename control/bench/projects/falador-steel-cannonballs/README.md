# Falador steel bars and cannonballs

Bank the requested steel bars or cannonballs at Falador East Bank. For cannonballs, use available steel or smelt it first.

## Agent handoff — start here

[Issue #209](https://github.com/notdiogenes/rs-sdk/issues/209) · [Working branch](https://github.com/notdiogenes/rs-sdk/tree/bench/falador-steel-cannonballs) · [Bench revision](https://github.com/notdiogenes/rs-sdk/commit/8a251fcd46a82c4ae63a58d4c3fdb21cbafeafd5). Resume from the live issue’s first section. Update it in place after every assignment and merge. Keep the original evidence below it.

The [two recipe probes](test-reports/clean.md) passed on disposable members worlds. Resume from the stage table in the issue. A helper probe cannot qualify a controller stage.

On Linux, use Python 3 and Bun 1.3.14. Install frozen dependencies in the repository root, server/webclient, server/gateway and server/engine. Run `BUILD_VERIFY=false bun run build` in server/engine. From the repository root, run `bun test control/tasks/falador-steel*.test.ts`. To repeat a recipe diagnostic, run `python3 control/bench/projects/falador-steel-cannonballs/probe.py cast` or use `steel` for the ore recipe.

To reuse versioned Lite map and archive data across disposable worlds, set `RS_BENCH_LITE_CACHE_DIR` to an absolute cache directory. Omit it for per-run caches. Keep world profiles, saves, logs and account credentials separate.

From the repository root, list the project checkpoints with `python3 control/bench/script-project/main.py list 'control/bench/projects/falador-steel-cannonballs/suite.json'`.

- [Contract, fixture inputs, and coverage](suite.json)
- [Scenario decisions and case IDs](applicability.md) · [Gameplay reports](test-reports/README.md) · [Item sources](source-evidence.md)
- [Initial issue draft](ISSUE.md) · [Mandatory handoff](../../../../docs/agents/script-project.md#mandatory-agent-handoff)
- [Declare checkpoint inputs and verify retained results](../../../../docs/agents/scoped-validation.md)
- [Adapter, fault cases, and receipt contract](../../../../docs/agents/script-project.md)
- Link each stage postmortem under `stage-reports/` from its row in the tracking issue.
- Publish one Markdown report per executed test under `test-reports/` and link it in the tracking issue.

## Recovery diagnostics

The [steel](evidence/steel-waypoint-stall.md) and [cast](evidence/cast-waypoint-stall.md) runs both stalled near the southern gate. The [gate replay](evidence/gate-recovery.json) reproduced the rejected walk, approached the northern gate and verified the bank handoff and the saved kit. It covers this route only.

Run the [gate diagnostic](gate_recovery.py) from a packed checkout with `python3 control/bench/projects/falador-steel-cannonballs/gate_recovery.py --run`. The script prints a fresh output directory. The [late-effect diagnostics](evidence/late-effects.md) cover delayed furnace updates and lost deposit replies.
