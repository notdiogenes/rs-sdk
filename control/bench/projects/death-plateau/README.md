# Death Plateau

[Completed journal](stage-reports/completed.md) · [Reward at Denulth](stage-reports/report.md) · [Case reports](test-reports/README.md) · [Plan and pending coverage](suite.json)

The completed guard is a new invocation at a safe bank after reward settlement. It is independent of the preceding quest steps. The full quest and adjacent pairs remain unqualified. [Project gates](../../../../docs/agents/script-project.md) · [Scope rules](../../../../docs/agents/scoped-validation.md)

## Run from a prepared checkout

Use new output directories on each launch. The first command runs the completed cohort with a fresh seed. The second replays just the reward control without qualification credit. [Recorded fresh inputs](evidence/completed/53265918895289/plan.json) · [Recorded replay inputs](evidence/report/216/plan.json)

```sh
suite=control/bench/projects/death-plateau/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" run "$suite" completed ../death-plateau-completed --engine . --realtime
python3 "$bench" run "$suite" report ../death-plateau-report --engine . --realtime --seed 216 --case clean
```
