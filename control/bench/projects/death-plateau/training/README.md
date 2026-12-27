# Death Plateau trout prerequisites

The [production controller](../../../../tasks/quests/death-plateau.ts) checks cooked and raw stock before requesting [banked skill training](../../../../tasks/resolve-activity.ts). These isolated [I02 cases](suite.json) start at Catherby (2809, 3441) after Saba, equipment progress 10 and path progress 1. Each [fixture](adapter.py) has one iron bar, ten bread and 3,600 coins. The bank holds both nets, a fly rod and twenty feathers.

| Case | Cooking | Fishing | Cooked trout | Additional bank stock | What must happen |
| --- | --- | --- | --- | --- | --- |
| `clean` | 14 | 19 | 10 | None | Leave both skills unchanged. Use no trainer, lure or trout cooking action. |
| `cook` | 14 | 20 | 9 | One raw trout, twenty raw mackerel | Confirm Cooking 15 before using the raw trout. Fish only if a burn creates a shortage. |
| `fish` | 15 | 19 | 9 | None | Confirm Fishing 20 before casting with the fly rod. Obtain raw trout and cook it. |

[Denulth](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2) initializes Harold’s purse to 100. [Varp 316](../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant) now preserves that value in bits 9–23. The [first fixtures](https://github.com/notdiogenes/rs-sdk/blob/5ce3774237e9038c6ee061e6d8a093ae02d3ad46/control/bench/projects/death-plateau/training/adapter.py) omitted the purse. Treat their checks as targeted kit observations before Harold.

The [observer](boundary.mjs) records actual base levels, life ID, tackle and fish counts immediately before each trout interaction. The [adapter](adapter.py) matches these samples to the SDK action audit by tick and checks the provider's request, observed level and confirmation in order. The [shared boundary](../boundary.mjs) stops the same controller before its first secret-way action. Require ten cooked trout, ten bread, one iron bar and at least two free slots. Check the inventory, equipment, XP, tile, zero points and in-progress journal after reload.

The [primary suite](../suite.json) registers the banked item and [six alternate sources](../supply/suite.json). The [primary adapter](../adapter.py) runs `raw-cook` and `catch` with both `ready` and `train` inputs. The first must skip the trainer. The second must confirm the provider before the first dependent action. The [plan checks](../test_supply_plan.py) cover both variants and the stocked control. The main gate remains pending.

## Reproduce one diagnostic

From a prepared pinned checkout use a fresh output directory. Substitute `clean` or `fish` for `cook` to select another case.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/training/suite.json supplies "$(mktemp -d)/run" --candidate . --engine . --lockstep --seed 228 --case cook
```

## Evidence and clock

These [seeded diagnostics](../../../../../docs/agents/lockstep.md#choose-the-clock) earn zero fresh cohort credit. Native timing is unnecessary for these three checks because they compare stock, base levels, dispatch order and durable game effects. The [separate stale Net timing test](stale/README.md) observed a real [SDK deadline](../../../../../sdk/navgrid/planner-client.ts). Keep the [unstarted entry, adjacent pairs, recovery and final owner test](../test-reports/remaining.md) separate.

### clean

[PASS · fixture 212652075522765](evidence/clean/228/001-clean.json) on [candidate 5ce37742](https://github.com/notdiogenes/rs-sdk/commit/5ce3774237e9038c6ee061e6d8a093ae02d3ad46) with campaign seed 228. The [runner](evidence/clean/228/summary.json) recorded 28,592 ms. Both skills were unchanged and no trout work dispatched. The kit at tick 10 matched reload tick 8.

### cook

[PASS · fixture 212652075522765](evidence/cook/228/001-cook.json) on [candidate 5ce37742](https://github.com/notdiogenes/rs-sdk/commit/5ce3774237e9038c6ee061e6d8a093ae02d3ad46) with campaign seed 228. The [runner](evidence/cook/228/summary.json) recorded 177,279 ms. Cooking went from 14 to 46 before the first dependent action. The first trout cooking action at tick 429 had Cooking 46. The kit at tick 434 matched reload tick 6.

### fish

[FAIL · fixture 212652075522765](evidence/fish/228-before/001-fish.json) on [candidate 5ce37742](https://github.com/notdiogenes/rs-sdk/commit/5ce3774237e9038c6ee061e6d8a093ae02d3ad46) with campaign seed 228. The [runner](evidence/fish/228-before/summary.json) recorded 50,008 ms. The [original trace](evidence/fish/228-before/failure-events.json) records a 12,001 ms planner timeout, a failed Net route at 99 HP and the stale-state error. The [fishing provider](../../../../tasks/fish-sharks.ts) and [skill trainer](../../../../tasks/skill-training.ts) now separate an old observation from a dead, unavailable or changed player. The [journal owner](../../../../tasks/quests/recover-life.ts) waits for two distinct fresh living ticks before preflight. See the [regression tests](../../../../tasks/training-freshness.test.ts).

[FAIL · fixture 212652075522765](evidence/fish/228-observer/001-fish.json) on [candidate 9a9fb2a7](https://github.com/notdiogenes/rs-sdk/commit/9a9fb2a73e09f793dff524760615526021b085c7) with campaign seed 228. The [runner](evidence/fish/228-observer/summary.json) recorded 418,615 ms. [Observed gameplay](evidence/fish/228-observer/audit-events.json) reached Fishing 36, Lure at 721 and the kit at 2,501. The observer treated a numeric spot in a recast notice as a catch record. This attempt failed before reload. [Corrected checks](test_training.py) require a dispatched Net and a structured catch with XP gain.

[PASS · fixture 212652075522765](evidence/fish/228/001-fish.json) on [candidate 6649a743](https://github.com/notdiogenes/rs-sdk/commit/6649a743c57c58d88b3508bf17f0efdfa54c4e26) with campaign seed 228. The [runner](evidence/fish/228/summary.json) recorded 218,538 ms. Fishing went from 19 to 36 before the first dependent action. The first lure at tick 721 had Fishing 36. The first trout cooking action at tick 1031 had Cooking 15. The kit at tick 1037 matched reload tick 6.

[Observed actions](evidence/fish/228/audit-events.json) include a Net dispatch at tick 68, +500 Fishing XP on the first productive cast and one verified cook with no burn. The final kit handoff was tick 1036. The [river worker](../../../../tasks/river-fishing.ts) requires positive raw consumption balanced by cooked and burned output. The [unit tests](../../../../tasks/river-fishing.test.ts) exercise six consecutive burns, success on the seventh attempt, a stalled interaction, unbalanced output, a stale observation and empty reloads.
