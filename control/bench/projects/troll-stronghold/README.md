# Troll Stronghold

[Completed journal](stage-reports/completed.md) · [Reward at Dunstan](stage-reports/dunstan.md) · [Case reports](test-reports/README.md) · [Plan and pending coverage](suite.json)

The completed guard is a new invocation at a safe bank after reward settlement. It is independent of the preceding quest steps. The full quest and adjacent pairs remain unqualified. [Project gates](../../../../docs/agents/script-project.md) · [Scope rules](../../../../docs/agents/scoped-validation.md)

## Run from a prepared checkout

Use new output directories on each launch. The first command runs the completed cohort with a fresh seed. The second replays just the reward control without qualification credit. [Recorded fresh inputs](evidence/completed/275435727787403/plan.json) · [Recorded replay inputs](evidence/dunstan/216/plan.json)

```sh
suite=control/bench/projects/troll-stronghold/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" run "$suite" completed ../troll-stronghold-completed --engine . --realtime
python3 "$bench" run "$suite" dunstan ../troll-stronghold-dunstan --engine . --realtime --seed 216 --case clean
```
