# Troll Stronghold

[Completed journal](stage-reports/completed.md) · [Reward at Dunstan](stage-reports/dunstan.md) · [Case reports](test-reports/README.md) · [Plan and pending coverage](suite.json) · [Supply index and route screen](items.md) · [Pending checkpoints and pairs](stage-reports/README.md)

The completed guard is a new invocation at a safe bank after reward settlement. It is independent of the preceding quest steps. The full quest and adjacent pairs remain unqualified. [Project gates](../../../../docs/agents/script-project.md) · [Scope rules](../../../../docs/agents/scoped-validation.md)

## Run from a prepared checkout

Use new output directories on each launch. The first command runs the completed cohort with a fresh seed. The second replays just the reward control without qualification credit. [Recorded fresh inputs](evidence/completed/256477010463722/plan.json) · [Recorded replay inputs](evidence/dunstan/216/plan.json)

```sh
suite=control/bench/projects/troll-stronghold/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" run "$suite" completed ../troll-stronghold-completed --engine . --lockstep --qualify-lockstep
python3 "$bench" run "$suite" dunstan ../troll-stronghold-dunstan --engine . --realtime --seed 216 --case clean
```

## Interrupted reward

The [recovery fixture](recovery/suite.json) exercises a separate [C01 diagnostic](test-reports/C01.md) with the primary handoff and reload checks. It adds engine-only dependencies for native losses. This diagnostic does not qualify the active Dunstan checkpoint or change the settled journal scope. [Recovery adapter](recovery/adapter.py)

```sh
python3 control/bench/script-project/main.py run control/bench/projects/troll-stronghold/recovery/suite.json dunstan ../troll-dunstan-twice --engine . --realtime --seed 216 --case twice
```

## Prison combat and rescue

The [combat pair](stage-reports/godric--dunstan.md) begins inside the prison with no key and Thieving 1.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/troll-stronghold/suite.json godric--dunstan ../troll-twig --engine . --lockstep --seed 216 --case fight-twig
```
