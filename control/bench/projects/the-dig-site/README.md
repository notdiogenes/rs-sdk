# The Dig Site

[Issue #234](https://github.com/notdiogenes/rs-sdk/issues/234) tracks the [checkpoint and adjacent-pair plan](suite.json). The [adapter](adapter.py) checks the saved inventory, equipment, bank, journal, points and base levels against the fixture before launching the ordinary controller. [Reports](test-reports/README.md) distinguish the settled return from active hand-ins.

The [stage and pair table](stage-reports/README.md) lists open handoffs. The [item index](items.md) links requirements to the source code and local probes.

The [full-route supply probes](supply/README.md) cover the stocked control and individual shortages through reward and reload. They remain separate from the settled guard.

## Local replay

Use a [prepared, pinned checkout](../../../../docs/agents/script-project.md#run-and-replay-a-campaign) and fresh output directories. Run every stage, adjacent pair, shortage and recovery variant in lockstep. Reserve 400 ms runs for timing-sensitive behavior. The owner’s Fleet Desk test starts with an untouched quest journal after local checks.

Begin at (3379, 9826) with the compound already poured. Verify the ignition landing and tablet hand-in in one invocation. Next start in the cleared chamber without the tablet, then interrupt the expert twice while carrying the tablet. The permit case checks one carried rope against the tied private winch. The public winch still needs its own rope.

```sh
bench=control/bench/script-project/main.py
project=control/bench/projects/the-dig-site
python3 "$bench" run "$project/suite.json" blockage--dig-site-tablet "$(mktemp -d)/clean" --engine . --lockstep --case clean --seed 216
python3 "$bench" run "$project/suite.json" dig-site-tablet "$(mktemp -d)/cleared-cave" --engine . --lockstep --case cleared-cave --seed 216
python3 "$bench" run "$project/suite.json" dig-site-tablet "$(mktemp -d)/expert-loss-twice" --engine . --lockstep --case expert-loss-twice --seed 216
python3 "$bench" run "$project/supply/suite.json" supply-finish "$(mktemp -d)/dig-tied" --engine . --lockstep --case dig-tied --seed 216
```

Run the [settled guard](stage-reports/completed.md) with `python3 "$bench" run "$project/suite.json" completed "$(mktemp -d)/guard" --engine . --lockstep --qualify-lockstep`. The [earlier native runs](test-reports/clean.md) remain separate timing evidence.

The completed guard begins on a new client at a safe bank with the journal and reward already settled. No prior worker, pending task, dialogue or travel is present. The two cases cover the ordinary reward pack and a full pack. The inactive guard has no successor within this invocation. Inherited menus, late work from a different task and client interruption during gameplay remain separate launch and active-route obligations. A null fixture or scenario in the manifest means pending work. No full quest or adjacent pair is qualified by these results.
