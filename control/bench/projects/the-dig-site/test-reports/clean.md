# The Dig Site · clean

## Completed login at Varrock East Bank

The [fresh campaign](evidence/a32f4c43-completed/summary.json) used seed `107222990627800` and fixture `clean` with seed `187355835347843`. The [case receipt](evidence/a32f4c43-completed/proof.json) shows 2 backpack slots used, two gold bars and two quest points. The controller saw journal 7354 complete, logged one completed exit and dispatched zero gameplay actions. The inventory, equipment, bank, XP, tile, journal and points were unchanged through reload. This case passed at tick 12 and reloaded at tick 3.

Replay using the [completed-login command](../README.md#local-replay) with `--seed 107222990627800 --fixture-seed 187355835347843` for diagnosis. Only the [original unfiltered campaign](evidence/a32f4c43-completed/coverage.json) earns credit for this guard.

## Carried final item

The [400 ms control](evidence/a32f4c43-clean/summary.json) began with one stone tablet. The [receipt](evidence/a32f4c43-clean/proof.json) records delivery to the archaeological expert at tick 20. There was no replacement pickup. The player finished with two bars and two points at the exam centre at tick 89. The completed journal, points and reward persisted at reload tick 3. The [selected control](evidence/a32f4c43-clean/coverage.json) earns zero fresh credit.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/the-dig-site/suite.json dig-site-tablet "$(mktemp -d)/held" --engine . --realtime --case clean --seed 216
```

## Adjacent pair

The [paired control](Q01.md#ignition-to-expert-in-one-invocation) records the original audit failure and the corrected lockstep replay.

## Fresh completed guard recheck

Adding the loss helpers and changing the adapter changed the dependency scope. A [new unfiltered 400 ms campaign](evidence/f2b9668c-completed/summary.json) on `f2b9668c` used seed `42708001418372`. The [case receipt](evidence/f2b9668c-completed/proof.json) records fixture `clean` at seed `267735192772232`. It passed at tick 14 with zero gameplay actions. The account still had two gold bars and two points at reload tick 3. The [coverage matrix](evidence/f2b9668c-completed/coverage.json) applies to this settled guard only. The earlier campaign is retained as history.

## Fresh lockstep completed login on 7b2c4141

The [unfiltered campaign](../evidence/completed/263484970095840/summary.json) used seed 263484970095840. Fixture [`clean`](../evidence/completed/263484970095840/002-clean.json) used seed 173134637068274 and passed in 28815 ms. At entry, exit and reload the client ticks were 4 → 6 → 5. The journal stayed complete with 2 quest points. The controller exited with zero gameplay actions. Position, inventory, equipment, experience and bank stock were unchanged through reload. [Run times](../evidence/completed/263484970095840/timing.json) · [Clock decision](../stage-reports/completed.md#fresh-lockstep-guard)
