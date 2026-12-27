# Death Plateau report checks

**Planned diagnostics.** No new world receipt is claimed here. The [primary suite](../suite.json) and [issue #228](https://github.com/notdiogenes/rs-sdk/issues/228) track qualification. [Stage requirements](../stage-reports/applicability.md#report) · [Clock policy](../../../../../docs/agents/lockstep.md#choose-the-clock)

All entries require 70/8 with the [settled wager](../chain.py). The [observer](observe.mjs) records actual item debits and pre-dispatch bank slots. The [checker](adapter.py) requires the final [journal](../../../../../server/content/scripts/quests/quest_death/scripts/death_journal.rs2) milestones before crediting a request, then one point, one set of steel claws, 75,000 Attack XP on the bench, unchanged unrelated XP, exact saved inventory and bank, and 80/8 with cleared flags. [Reward queue](../../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2) · [Bench XP control](../capacity/report/adapter.py)

| Scenario | Required observation |
| --- | --- |
| I01, Q01 | The [existing full-pack case](../capacity/report/adapter.py) carries both documents, spends two slots, receives one reward and reruns on the same reloaded account. Require cleared submission bits on both saves. The one-document recovery requests cover 0, 1 and 2 free slots. Two-document requests cover 0, 1, 2 and 3. The [bank checker](adapter.py) verifies the exact items removed or the specific all-protected block. |
| I02, Q01 | A [map receipt](../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant) sets bit 26. A combination receipt sets bit 27. Cover each outstanding document carried, stored and lost. Cover both absent with empty storage, both stored and each mixed direction. Require [Denulth’s requests](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2), matching storage or actual Tenzing or Harold dispatches, one observed recovery per outstanding item, and exact debits in the same invocation. |
| R01, Q01 | The [visible reward restart](../test-reports/R01.md) differs from the new pre-delivery cuts. Stop before publishing the first map debit, second document debit or award to the controller. A document cut must produce the actual 70/8 save and submission bit or bits. Resume only the outstanding delivery. Never seed a hypothetical both-submitted save. An award cut requires fresh committed credit and the completed guard before final reload. [Observer](observe.mjs) · [Restart checks](adapter.py) |
| D01 | The [delayed continuation](../test-reports/D01.md) exercises a native outstanding chat. Replacing a request page after reading it still needs its own observed trigger. |

The [remaining stage decisions](../stage-reports/applicability.md#report) include movement, target change, accepted or refused dispatches, stale observations and death. A hidden receipt cut does not establish a stale-client or death result.

## Offline checks

Run these after primary integration. [Contract tests](test_report.py) use controlled examples. [Observer tests](test_observer.py) use synthetic frames with the [SDK state decoder](../../../../../sdk/state-stream.ts).

```sh
python3 -B control/bench/projects/death-plateau/report/test_report.py
python3 -B control/bench/projects/death-plateau/report/test_observer.py
```

## First primary replay

Use a prepared private checkout and fresh output for each [filtered replay](../../../script-project/main.py). Start with the existing full-pack exchange. Check both real saves before attributing any rerun result.

```sh
python3 -B control/bench/script-project/main.py run \
  control/bench/projects/death-plateau/suite.json report \
  "$(mktemp -d)/report" --engine . --lockstep --case capacity-full-report --seed 228
```
