# Merlin's Crystal

[Tracking issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) · [Development branch](https://github.com/notdiogenes/rs-sdk/tree/quest/merlins-crystal) · [Quest progress](../../../../docs/agents/quest-progress.md)

[Suite and starting saves](suite.json) · [Initial issue matrix](ISSUE.md) · [Fixture adapter](adapter.py) · [Local boundary preload](boundary.ts)

The project is at kickoff. The planned controller is `control/tasks/quests/merlins-crystal.ts`. All 49 cohorts passed fixture planning with seed `7368`. The controller, runtime fault stimuli, and gameplay receipts are pending. [Project workflow](../../../../docs/agents/script-project.md)

## Quest contract

| Journal on entry | Handoff |
| --- | --- |
| 0 | Prepare the loadout and accept the quest from King Arthur. |
| 1 | Ask Sir Gawain who trapped Merlin. |
| 2 | Ask Sir Lancelot how to enter the Keep. |
| 3 | Board the Catherby crate, verify the Keep landing, reach the top floor, fight Sir Mordred, and obtain Morgan Le Faye's instructions. |
| 4 | Exit the Keep, supply the ritual, acquire Excalibur, and learn the binding words. Choose the learned words by text during the ritual. |
| 5 | Use carried Excalibur on crystal 62 in Camelot on plane 2. |
| 6 | Claim six quest points from King Arthur and close the reward and dialogue. |
| 7 | Exit with the same journal, quest points, and inventory. Preserve the Holy Grail journal. |

[Quest journal](../../../../server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2) · [Quest interactions](../../../../server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2) · [Mordred and Morgan](../../../../server/content/scripts/quests/quest_arthur/scripts/sir_mordred.rs2) · [Arthur's dialogue](../../../../server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2) · [Point reward](../../../../server/content/scripts/general/configs/quest.constant)

## Supplies and recovery

| Item | In-game source and proof |
| --- | --- |
| Bread 2309 ×1 | The East Ardougne baker stocks bread. The bakery stall also has a bread drop at Thieving 5. Verify one loaf consumed and one Excalibur 35 gained at the Port Sarim jeweller. [Shop stock](../../../../server/content/scripts/areas/area_ardougne_east/configs/ardougne_east.inv) · [Stall](../../../../server/content/scripts/skill_thieving/configs/stalls/stealing.dbrow) · [Exchange](../../../../server/content/scripts/quests/quest_arthur/scripts/beggar.rs2) |
| Bucket 1925 ×1, repellent 28 ×1, tinderbox 590 ×1 | The Catherby map has bucket and repellent spawns. Arhein stocks buckets and tinderboxes. Use repellent at the hive and exchange the bucket for wax 30. Trade the wax for black candle 38 and light it to obtain 32. [Map](../../../../server/content/maps/m43_53.jm2) · [Arhein stock](../../../../server/content/scripts/areas/area_catherby/configs/catherby.inv) · [Hive](../../../../server/content/scripts/areas/area_seers/scripts/bees.rs2) · [Candle maker](../../../../server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2) · [Lighting](../../../../server/content/scripts/skill_firemaking/scripts/firemaking.rs2) |
| Bat bones 530 ×1 | The Keep area contains Giant bat spawns. Observe the drop and pickup. Keep the bones for the Camelot symbol. [Map](../../../../server/content/maps/m43_53.jm2) · [Giant bat drop](../../../../server/content/scripts/_unpack/225/all.npc#L1934-L1964) · [Ritual](../../../../server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2) |
| Combat gear, food, and funding | The stocked fixture seeds equipment and food. The eligible empty-bank fixture must acquire its loadout in game. Falador stocks maces and Brimhaven stocks lobsters. Verify actual supplies before boarding, then record the eligible combat thresholds and the 10 HP fixture's blocked result. [Maces](../../../../server/content/scripts/areas/area_falador/configs/falador.inv) · [Food](../../../../server/content/scripts/areas/area_brimhaven/configs/brimhaven.inv) · [Funding helper](../../../tasks/quests/quest-world-supplies.ts) · [Mordred stats](../../../../server/content/scripts/quests/quest_arthur/configs/keep_le_faye.npc) |

An interrupted crate scene can return the player to the origin. Check the landing before reboarding. An incorrect ritual choice consumes the lit candle and leaves Thrantax hostile. At journal 5, restart the Lady's bread test if Excalibur has been lost. The 500-coin replacement path applies after Merlin has been freed. [Crate and ritual](../../../../server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2) · [Sword replacement](../../../../server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2)

## Local handoff

Use the pinned Bun version and prepared local engine from the [quest fixture setup](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account).

```sh
suite=control/bench/projects/merlins-crystal/suite.json
python3 control/bench/script-project/main.py list "$suite"
python3 control/bench/script-project/main.py plan "$suite" prepare --seed 7368
python3 control/bench/script-project/main.py run "$suite" prepare /tmp/merlins-prepare-clean \
  --engine /path/to/packed-engine --candidate /path/to/controller-checkout \
  --seed 7368 --fixture-seed 277383163542664
```

The run command requires the planned controller and selects one clean preparation replay. Omit the seed flags for a fresh gate once the applicable runtime stimuli are wired. The adapter explicitly rejects unwired faults. Use `fixture.fault` and `faultRecipes` to implement and prove each stimulus. [Campaign and replay contract](../../../../docs/agents/script-project.md#run-and-replay-a-campaign)

After observing a checkpoint, emit a `check` audit event named `merlins-crystal-handoff` with `step`, `journalStage`, `tick`, and the observed action and game state in `evidence`. The bench-local preload stops the process after the requested nonterminal mark. The reward and completed rerun require a clean exit. The paired fixtures for Keep and jeweller branch choices supply the requested route in `RS_MERLINS_BENCH_ROUTE`. Confirm both handoffs in one invocation. [Quest wrapper](../../../tasks/quests/toolkit-quest.ts) · [Audit traces](../../../../sdk/audit-trace.ts) · [Boundary preload](boundary.ts)

The adapter checks the live seeded entry and the saved journal stage, component flags, and Grail state. Add independent live assertions for the declared effect and the runtime timing cuts before running the fresh gates. The issue retains gameplay evidence and each checkpoint's 10/10 count. Begin with the preparation cohort, including its empty-bank case. [Fixture coverage](../../../../docs/agents/fleet-desk-bench-suite.md) · [Quest verification](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
