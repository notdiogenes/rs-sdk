# Priest in Peril · clean

## Completed login at Varrock East Bank

The [fresh campaign](evidence/a32f4c43-completed/summary.json) used seed `114401463966611` and fixture `clean` with seed `120145042823458`. The [case receipt](evidence/a32f4c43-completed/proof.json) shows 1 backpack slots used, one Wolfbane and one quest point. The controller saw journal 8115 complete, logged one completed exit and dispatched zero gameplay actions. The inventory, equipment, bank, XP, tile, journal and points were unchanged through reload. This case passed at tick 13 and reloaded at tick 3.

Replay using the [completed-login command](../README.md#local-replay) with `--seed 114401463966611 --fixture-seed 120145042823458` for diagnosis. Only the [original unfiltered campaign](evidence/a32f4c43-completed/coverage.json) earns credit for this guard.

## Carried final item

The [400 ms control](evidence/a32f4c43-clean/summary.json) began with one unnoted essence. The [receipt](evidence/a32f4c43-clean/proof.json) records delivery to Drezel at tick 155. There was no balance query or additional withdrawal. The player finished with Wolfbane and one point at the surface exit at tick 278. The completed journal, points and reward persisted at reload tick 3. The [selected control](evidence/a32f4c43-clean/coverage.json) earns zero fresh credit.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/priest-in-peril/suite.json priest-essence "$(mktemp -d)/held" --engine . --realtime --case clean --seed 216
```

**Route detour.** The [audit review](evidence/a32f4c43-clean/proof.json) records an extra climb at tick 83, opening the trapdoor at 85 and descending at 87. The [resume branch](../../../../tasks/quests/priest-in-peril.ts) leaves the mausoleum even when the player is already beside Drezel with the last unnoted essence. The hand-in at tick 155 and final climb at 273 succeeded. A future route check should verify that a player already in Drezel’s room can deliver first and climb out only once.

## Fresh lockstep completed login on 7b2c4141

The [unfiltered campaign](../evidence/completed/501394935189/summary.json) used seed 501394935189. Fixture [`clean`](../evidence/completed/501394935189/002-clean.json) used seed 69630568839831 and passed in 22658 ms. At entry, exit and reload the client ticks were 4 → 5 → 5. The journal stayed complete with 1 quest point. The controller exited with zero gameplay actions. Position, inventory, equipment, experience and bank stock were unchanged through reload. [Run times](../evidence/completed/501394935189/timing.json) · [Clock decision](../stage-reports/completed.md#fresh-lockstep-guard)
