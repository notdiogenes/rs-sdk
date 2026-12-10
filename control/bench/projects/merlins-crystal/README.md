# Merlin's Crystal

[Tracking issue #184](https://github.com/notdiogenes/rs-sdk/issues/184) · [Development branch](https://github.com/notdiogenes/rs-sdk/tree/quest/merlins-crystal) · [Quest progress](../../../../docs/agents/quest-progress.md)

[Quest controller](../../../tasks/quests/merlins-crystal.ts) · [Suite and starting saves](suite.json) · [Initial issue matrix](ISSUE.md) · [Fixture adapter](adapter.py) · [Local boundary preload](boundary.ts)

[Reports by test](test-reports/README.md) link the observed outcomes and saved-state checks to the individual run records.

Open the **Stage report** link in a checkpoint’s issue row for its test results, failure analysis, and retest evidence. [Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#readiness)

The controller implements preparation, the three Camelot conversations, boarding the outbound crate, landing at the Keep, reaching Sir Mordred's room, hearing Morgan's rescue instructions after the fight and leaving through the Keep's west door or returning by crate to Catherby and confirming the candle maker’s wax request. It also activates the Lady of the Lake’s Excalibur test and verifies her scene upstairs in Port Sarim, binds Thrantax in Camelot, frees Merlin from the crystal, and claims King Arthur’s reward. The fixture planner covers 24 checkpoints, 24 adjacent pairs and one end-to-end cohort. [Project workflow](../../../../docs/agents/script-project.md)

Bind Thrantax → Free Merlin passed 28/28 fresh cases. Each account reloaded in the tower at journal stage 6 with Excalibur and closed dialogue. [Pair report](stage-reports/bind-thrantax--free-merlin.md) · [Standalone qualifications](stage-reports/final-pairs-qualification.md)

Free Merlin → Claim reward passed 29/29 fresh cases. Each account reloaded at journal stage 7 after a clean exit with six additional quest points and Holy Grail untouched. [Pair report](stage-reports/free-merlin--claim-reward.md) · [Standalone qualifications](stage-reports/final-pairs-qualification.md)

Altar inscription → Bind Thrantax passed 29/29 fresh cases. Every account reloaded at journal stage 5 on the forced-step tile. [Pair report](stage-reports/read-altar--bind-thrantax.md) · [Standalone qualifications](stage-reports/read-altar--bind-thrantax-qualification.md)

Bread exchange → Altar inscription passed 23/23 fresh cases. Every account reloaded at journal stage 4 with Excalibur and the memorised words. [Pair report](stage-reports/give-bread--read-altar.md) · [Standalone qualifications](stage-reports/give-bread--read-altar-qualification.md)

Jeweller ladder → Bread exchange passed 24/24 fresh cases. Every account reloaded at journal stage 4 with one Excalibur, no bread and closed dialogue. [Pair report](stage-reports/climb-jeweller--give-bread.md) · [Standalone qualifications](stage-reports/climb-jeweller--give-bread-qualification.md)

Excalibur test request → Bread exchange passed 23/23 fresh cases. Every account reloaded at journal stage 4 with one Excalibur, zero bread and the test and reward flags set. [Pair report](stage-reports/request-excalibur--give-bread.md) · [Standalone qualifications](stage-reports/request-excalibur--give-bread-qualification.md)

Excalibur test request → Jeweller ladder passed 21/21 fresh cases. Every save reloaded upstairs with the test active and the bread preserved. [Pair report](stage-reports/request-excalibur--climb-jeweller.md) · [Standalone qualifications](stage-reports/request-excalibur--climb-jeweller-qualification.md)

Candle lighting → Excalibur test request passed 21/21 fresh cases. Every save reloaded at the lake with the test active and the lit candle and tinderbox preserved. [Pair report](stage-reports/light-candle--request-excalibur.md) · [Standalone qualifications](stage-reports/light-candle--request-excalibur-qualification.md)

Wax exchange → Candle lighting passed 19/19 fresh local cases. Every save reloaded with one lit candle and one tinderbox, with the wax request cleared. [Pair report](stage-reports/trade-wax--light-candle.md) · [Standalone qualifications](stage-reports/trade-wax--light-candle-qualification.md)

Wax collection → Wax exchange passed 24/24 fresh local cases. Every account reloaded at journal stage 4 with one unlit black candle and the wax request cleared. [Pair report](stage-reports/collect-wax--trade-wax.md) · [Standalone qualifications](stage-reports/collect-wax--trade-wax-qualification.md)

Black candle request → Wax collection passed 23/23 fresh local cases. Each account reloaded at journal stage 4 with an active wax request and one wax bucket. [Pair report](stage-reports/request-candle--collect-wax.md) · [Standalone qualifications](stage-reports/request-candle--collect-wax-qualification.md)

Bat bones → Black candle request passed 23/23 fresh local cases. Each account reloaded with journal stage 4, one set of bones and an active wax request. [Pair report](stage-reports/collect-bat-bones--request-candle.md) · [Standalone qualifications](stage-reports/collect-bat-bones--request-candle-qualification.md)

The completed-account rerun gate passed all 10 fresh fixtures. Each controller exited cleanly with zero SDK actions, and each save reloaded with six quest points, journal stage 7, and Holy Grail untouched. [Stage report](stage-reports/rerun-complete.md) · [Run JSON](rerun-complete-runs.json)

The standalone altar reading gate passed all 10 fresh fixtures. Each account reloaded at journal stage 4 with the words memorised. The saved-words control needed no altar interaction. [Stage report](stage-reports/read-altar.md) · [Run JSON](read-altar-runs.json)

The standalone bread exchange gate passed all 16 fresh fixtures. Each account reloaded at journal stage 4 with Excalibur and the saved reward flag. The saved-reward control kept its spare loaf. [Stage report](stage-reports/give-bread.md) · [Run JSON](give-bread-runs.json)

The standalone candle lighting gate passed all 11 fresh fixtures. Each account reloaded at journal stage 4 with one lit black candle and one tinderbox. The saved-candle control kept its spare unlit candle. [Stage report](stage-reports/light-candle.md) · [Run JSON](light-candle-runs.json)

The standalone wax exchange gate passed all 12 fresh fixtures. Each account reloaded at journal stage 4 with one unlit black candle and the wax request cleared. The saved-candle control kept its spare wax. [Stage report](stage-reports/trade-wax.md) · [Run JSON](trade-wax-runs.json)

The standalone wax collection gate passed all 17 fresh fixtures. Each account reloaded with a wax bucket, journal stage 4, and the active wax request. [Stage report](stage-reports/collect-wax.md) · [Run JSON](collect-wax-runs.json)

The standalone bat-bones collection gate passed all 14 fresh fixtures. Every account reloaded with journal stage 4 and one set of bat bones. [Stage report](stage-reports/collect-bat-bones.md) · [Run JSON](collect-bat-bones-runs.json)

The standalone outbound crate boarding gate passed all 11 fresh fixtures. Every account reloaded inside the crate with journal stage 3 and the Catherby destination. [Stage report](stage-reports/board-outbound.md) · [Run JSON](board-outbound-runs.json)

The standalone Sir Lancelot briefing passed all 10 fresh fixtures. Each account reloaded with journal stage 3 after finishing Sir Lancelot’s dialogue. [Stage report](stage-reports/lancelot.md) · [Run JSON](lancelot-runs.json)

The standalone Sir Gawain briefing passed all 10 fresh fixtures. Each account reloaded with journal stage 2 after finishing Sir Gawain’s dialogue. [Stage report](stage-reports/gawain.md) · [Run JSON](gawain-runs.json)

The standalone quest acceptance passed all 10 fresh fixtures. Each account reloaded with journal stage 1 after finishing King Arthur’s dialogue. [Stage report](stage-reports/start.md) · [Run JSON](start-runs.json)

The standalone reward passed all 11 fresh fixtures. Each character reloaded with journal stage 7, six additional quest points, and Holy Grail untouched. [Stage report](stage-reports/claim-reward.md) · [Run JSON](claim-reward-runs.json)

The standalone crystal release passed all 19 fresh fixtures. Each character reloaded in the crystal room with journal stage 6. [Stage report](stage-reports/free-merlin.md) · [Run JSON](free-merlin-runs.json)

The standalone Thrantax binding passed all 19 fresh fixtures. Each account reloaded on the forced-step tile with journal stage 5. [Stage report](stage-reports/bind-thrantax.md) · [Run JSON](bind-thrantax-runs.json)

The standalone jeweller ladder passed all 11 fresh fixtures. Each account reloaded on the mapped upstairs tile with the Lady’s test still active. [Stage report](stage-reports/climb-jeweller.md) · [Run JSON](climb-jeweller-runs.json)

The standalone Excalibur test request passed 11 fresh fixtures. The 3 sword ownership cases stopped on the opening menu and reloaded with their previous test progress. [Stage report](stage-reports/request-excalibur.md) · [Run JSON](request-excalibur-runs.json)

The standalone black candle request passed all 11 fresh fixtures. Each save retained the wax request flag. The resumed request with carried wax preserved the bucket. [Stage report](stage-reports/request-candle.md) · [Run JSON](request-candle-runs.json)

The standalone Catherby landing passed all 11 independently seeded local fixtures. The interrupted voyage returned to the Keep, reboarded, and reached Catherby. [Stage report](stage-reports/land-catherby.md) · [Run JSON](land-catherby-runs.json)

The standalone return crate boarding stage passed 13 fresh local fixtures. Every account reloaded inside the crate with journal stage 4 and the Keep destination. [Stage report](stage-reports/board-return.md) · [Run JSON](board-return-runs.json)

The standalone Keep door exit passed eleven independently seeded gameplay fixtures. Each verified the outside tile and journal stage 4 after the engine saved the account during graceful shutdown and the client reloaded. [Keep door exit runs](leave-keep-door-runs.json)

The standalone Sir Mordred fight passed all thirteen independently seeded gameplay fixtures on one candidate. Each account reloaded with journal stage 4 after Morgan's rescue instructions. The starter loadout fixture blocked before attacking and reloaded with journal stage 3. [Sir Mordred fight runs](spare-mordred-runs.json)

The standalone route to Sir Mordred passed all twelve independently seeded local runs. Every account reloaded in the room on plane 2 with journal stage 3. [Sir Mordred approach runs](reach-mordred-runs.json)

The standalone Keep landing campaign passed on ten independent local accounts. Each saved account reloaded at the Keep with journal stage 3. [Keep landing runs](land-keep-runs.json)

The initial preparation gate passed all 14 fresh fixtures. Each account reloaded with journal stage 0, food, a worn mace, bread, a tinderbox, repellent, and a bucket. The empty-bank account earned its coins and sourced the entire kit in game. [Stage report](stage-reports/prepare.md) · [Run JSON](prepare-runs.json)

The preparation replay record contains the stocked and empty-bank results, the saved journal and loadout, code checksums, and the observed failures that led to the route and reload changes. Fresh stage and pair counts appear in the tracking issue. [Preparation replays](preparation-replays.json) · [Tracking issue #184](https://github.com/notdiogenes/rs-sdk/issues/184)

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
| Combat gear, food, and funding | The stocked fixture seeds equipment and food. For the empty-bank route, earn coins in Catherby, buy an iron mace from Flynn in Falador and buy cakes from the East Ardougne baker. Verify the loadout before boarding. [Maces](../../../../server/content/scripts/areas/area_falador/configs/falador.inv) · [Food](../../../../server/content/scripts/areas/area_ardougne_east/configs/ardougne_east.inv) · [Funding helper](../../../tasks/quests/quest-world-supplies.ts) · [Mordred stats](../../../../server/content/scripts/quests/quest_arthur/configs/keep_le_faye.npc) |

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
python3 control/bench/script-project/main.py run "$suite" prepare /tmp/merlins-prepare-empty \
  --engine /path/to/packed-engine --candidate /path/to/controller-checkout \
  --seed 7368 --fixture-seed 218842368782695
```

The commands replay the stocked and empty-bank preparation fixtures. The adapter checks the prepared loadout and its persistence across logout and reload. The empty-bank replay also checks in-game earnings, pickups and purchases. Use `fixture.fault` and `faultRecipes` to wire the remaining stimuli, then run the fresh preparation gate with the seed flags omitted. [Campaign and replay contract](../../../../docs/agents/script-project.md#run-and-replay-a-campaign)

After observing a checkpoint, emit a `check` audit event named `merlins-crystal-handoff` with `step`, `journalStage`, `tick`, and the observed action and game state in `evidence`. The bench-local preload stops the process after the requested nonterminal mark. The reward and completed rerun require a clean exit. The paired fixtures for Keep and jeweller branch choices supply the requested route in `RS_MERLINS_BENCH_ROUTE`. Confirm both handoffs in one invocation. [Quest wrapper](../../../tasks/quests/toolkit-quest.ts) · [Audit traces](../../../../sdk/audit-trace.ts) · [Boundary preload](boundary.ts)

The adapter checks the live seeded entry and the saved journal stage, component flags and Grail state. Add independent live assertions for each later handoff and runtime timing cut. The issue records each checkpoint's 10/10 count. [Fixture coverage](../../../../docs/agents/fleet-desk-bench-suite.md) · [Quest verification](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
