# Priest in Peril

[Issue #233](https://github.com/notdiogenes/rs-sdk/issues/233) tracks the [checkpoint and adjacent-pair plan](suite.json). The [adapter](adapter.py) checks the saved inventory, equipment, bank, journal, points and base levels against the fixture before launching the ordinary controller. [Reports](test-reports/README.md) distinguish the settled return from active hand-ins.

The [stage and pair table](stage-reports/README.md) lists open handoffs. The [item index](items.md) links requirements to the source code and local probes.

The [full-route supply probes](supply/README.md) cover the stocked control and individual shortages through reward and reload. They remain separate from the settled guard.

## Local replay

Use a [prepared, pinned checkout](../../../../docs/agents/script-project.md#run-and-replay-a-campaign) and fresh output directories. The first command runs the entire completed-login cohort at 400 ms. The second selects one exploratory shortage case. Add `--realtime` to the second command for a seeded timing check with zero qualification credit.

```sh
bench=control/bench/script-project/main.py
suite=control/bench/projects/priest-in-peril/suite.json
python3 "$bench" run "$suite" completed "$(mktemp -d)/fresh" --engine . --realtime
python3 "$bench" run "$suite" priest-essence "$(mktemp -d)/probe" --engine . --case last-bank --seed 216
```

The completed guard begins on a new client at a safe bank with the journal and reward already settled. No prior worker, pending task, dialogue or travel is present. The two cases cover the ordinary reward pack and a full pack. The inactive guard has no successor within this invocation. Inherited menus, late work from a different task and client interruption during gameplay remain separate launch and active-route obligations. A null fixture or scenario in the manifest means pending work. No full quest or adjacent pair is qualified by these results.
