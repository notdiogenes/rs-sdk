# The Dig Site · clean

## Completed login at Varrock East Bank

The [fresh campaign](evidence/a32f4c43-completed/summary.json) used seed `107222990627800` and fixture `clean` with seed `187355835347843`. The [case receipt](evidence/a32f4c43-completed/proof.json) shows 2 backpack slots used, two gold bars and two quest points. The controller saw journal 7354 complete, logged one completed exit and dispatched zero gameplay actions. The inventory, equipment, bank, XP, tile, journal and points were unchanged through reload. This case passed at tick 12 and reloaded at tick 3.

Replay using the [project command](../README.md#local-replay) with `--seed 107222990627800 --fixture-seed 187355835347843` for diagnosis. Only the [original unfiltered campaign](evidence/a32f4c43-completed/coverage.json) earns credit for this guard.

## Carried final item

The [400 ms control](evidence/a32f4c43-clean/summary.json) began with one stone tablet. The [receipt](evidence/a32f4c43-clean/proof.json) records delivery to the archaeological expert at tick 20. There was no replacement pickup. The player finished with two bars and two points at the exam centre at tick 89. The completed journal, points and reward persisted at reload tick 3. The [selected control](evidence/a32f4c43-clean/coverage.json) earns zero fresh credit.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/the-dig-site/suite.json dig-site-tablet "$(mktemp -d)/held" --engine . --realtime --case clean --seed 216
```

## Adjacent pair

The [paired control](Q01.md#ignition-to-expert-in-one-invocation) records the original audit failure and the corrected lockstep replay.
