# Death Plateau

[Completed journal](stage-reports/completed.md) · [Reward at Denulth](stage-reports/report.md) · [Case reports](test-reports/README.md) · [Plan and pending coverage](suite.json) · [Supply index and route screen](items.md) · [Checkpoints and pairs](stage-reports/README.md)

The completed guard is a new invocation at a safe bank after reward settlement. It is independent of the preceding quest steps. The full quest and adjacent pairs remain unqualified. [Project gates](../../../../docs/agents/script-project.md) · [Scope rules](../../../../docs/agents/scoped-validation.md)

## Run from a prepared checkout

Use new output directories on each launch. The first command runs the completed cohort with a fresh seed. The second replays just the reward control without qualification credit. [Recorded fresh inputs](evidence/completed/236253420880634/plan.json) · [Recorded replay inputs](evidence/report/216/plan.json)

```sh
suite=control/bench/projects/death-plateau/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" run "$suite" completed ../death-plateau-completed --engine . --lockstep --qualify-lockstep
python3 "$bench" run "$suite" report ../death-plateau-report --engine . --realtime --seed 216 --case clean
```

## Certificate and boot loss

The server tracks the secret path independently of the equipment room. A player with the equipment room unlocked can resume at certificate issuance, complete the secret path and report directly. [Pair evidence](stage-reports/path--report.md) · [Server journal](../../../../server/content/scripts/quests/quest_death/scripts/death_journal.rs2)

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/suite.json path--report ../death-plateau-lost --engine . --lockstep --seed 216 --case both-lost
```

## Banked map

The [map replay](test-reports/I02.md#bank-before-tenzing) starts at Denulth with the combination. Only the map is banked.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/suite.json report ../death-plateau-map --engine . --lockstep --seed 216 --case bank-map
```
