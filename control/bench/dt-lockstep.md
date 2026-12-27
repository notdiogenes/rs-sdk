# Desert Treasure prerequisite bench

[Seven empty starts](#empty-accounts-after-reload) · [Tracking issue #227](https://github.com/notdiogenes/rs-sdk/issues/227) · [Attempt summaries and raw audit SHA-256 checksums](evidence/dt/attempts.json)

Run one case at a time from the repository root after installing the SDK and local game dependencies and building the engine. Use a new private output directory outside the checkout for each attempt.

```sh
python3 control/bench/dt-lockstep.py death-plateau ../dp-run --seed 216
```

The case definitions in [dt-lockstep.py](dt-lockstep.py) specify initial stock, skill levels, prerequisites and location. These are stocked simulation runs with 99 melee stats and Hitpoints. They earn zero fresh-world release passes. A full quest pass requires a new journal, controller exit 0, a living player, the complete journal, the expected quest point increase and closed interfaces both before and after logout and reload. Keep the run directory private. It includes account configuration.

## Seed 216

All seven routes completed individually from a fresh quest journal and retained their reward after reload. Each row reports its observed run. These are separate, stocked accounts. The seven routes now carry **Lockstep Verified** based on the documented [full empty-account completions](#empty-accounts-after-reload); these observations span revisions and earn no fresh cohort credit. See [quest progress](../../docs/agents/quest-progress.md).

The attempt log contains 29 completed diagnostics across revisions, including 20 failures and nine passes. Seven passes cover whole quests. Two cover isolated checkpoints. The stopped Waterfall attempt without a result file is documented below and excluded from these counts.

| Quest | Observation | Result |
| --- | --- | --- |
| Death Plateau | First attempt left the reward open. After cleanup the journal was complete at tick 1594 and reload tick 5 with 1 point and both interfaces closed. | [Pass](evidence/dt/death-plateau.json) |
| Troll Stronghold | With Death Plateau seeded and a banked potion, Prayer reached 36. Protection confirmed. Journal complete and 1 → 2 points at tick 1600 and reload tick 6. This run at f1722bb predates the extra life check. | [Pass](evidence/dt/troll-stronghold.json) |
| Tourist Trap | Resupplied bronze bars, retried failed Fletching rolls and rescued Ana. Full run gained 2 points at tick 3327 and reloaded at tick 7. | [Pass](evidence/dt/tourist-trap.json) |
| Temple of Ikov | Fixed the unset chest coordinate and approach. Gathered 65 arrows, defeated the Fire Warrior and Lucien, gained 1 point at tick 3735 and reloaded at tick 7. | [Pass](evidence/dt/temple-of-ikov.json) |
| Waterfall Quest | Stopped at tick 2788 at the Fishing Guild. After the bank filter change, used Ardougne North, placed 18 runes and earned 1 point at tick 1350. Reload confirmed at tick 7. | [Pass](evidence/dt/waterfall-quest.json) |
| Priest in Peril | Rechecked the gates and both essence deliveries. Journal complete and 1 point at tick 1656 and reload tick 7. | [Pass](evidence/dt/priest-in-peril.json) |
| Digsite Quest | Cleared the exams and waited through the scripted cave movement. Returned the tablet for 2 points at tick 3122 and reloaded at tick 5. | [Pass](evidence/dt/the-dig-site.json) |

## Isolated replay

```sh
python3 control/bench/dt-lockstep.py ikov-chest ../ikov-probe --seed 216
```

The [probe](ikov-chest.ts) uses the production chest search with the second chest selected by the fixture. It requires an in-progress journal, 0 starting arrows, a positive gain, no point change and the same arrow count after reload. The first probe gained three arrows before logout timed out. The [replay with the normal temple exit](evidence/dt/ikov-chest.json) retained all three arrows at reload tick 8.

## Scope and provenance

Waterfall Quest, The Dig Site and Priest in Peril are available by explicit selection in Fleet Desk. See [shared resolver replays](#shared-resolver-replays) for empty accounts and partial journals. Full real-time qualification remains open.

### Banked starts

Run `python3 control/bench/dt-lockstep.py priest-bank ../priest-bank --seed 216` for the [banked essence run](evidence/dt/priest-bank.json). It starts with surplus sharks and coins at Varrock East. The controller fetched a bucket and two batches of essence, returned to the surface at (3405, 3506) and retained Wolfbane and one point after reload.

The [first hosted Priest run](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Pirate&run=bf18adca-0ebd-41c0-9a9f-49d8ce9bf6e5&runPhase=&kind=key) stopped with Drezel and A Pirate both on (3416, 3489) on floor 2. The planned interaction tile was the cell door. The [cell replay](evidence/dt/priest-cell.json) starts with that player position, the unlocked cell, water and 23 essence. It confirmed the return to the surface and reward on reload. NPC positions can vary. The overlapping tile is covered separately in [the controller tests](../tasks/quests/priest-in-peril.test.ts).

The [Dig Site supply replay](evidence/dt/dig-supplies.json) started with no cut opal or charcoal. The first attempt hit a blocked training tile at (3354, 3398). The second stopped on a planner timeout at the examiner. The third dug from (3354, 3397), collected both missing items, returned the tablet and retained two points through reload. The shared dialogue retry for planner timeouts was tested separately.

[Partial delivery](evidence/dt/priest-delivery.json) starts at Drezel after 23 essence with 27 banked. The end state retained Wolfbane and one point on the surface after reload. On the VPS, [A Pirate resumed](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Pirate&run=77627d17-f7cb-47ae-b941-ed6b8b84023e&runPhase=&kind=key) at the coffin on 2c30d30 and returned to (3405, 3506) holding Wolfbane. The account moved from 72 to 73 QP and 29 to 30 completions.

[Partial rope stock](evidence/dt/dig-rope.json) starts with Wolfbane on the surface and one of two ropes in the bank. The resolver bought one rope from Arhein for 23 coins and verified both in inventory. The loadout receipt records the first kit before the separate leather gear and food visit. The route collected charcoal and opal and finished with two points after reload.

[The Dig Site on A Pirate](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Pirate&run=a2322077-d12f-4338-a3b9-5ead4254af1d&runPhase=&kind=key) ran on e8da8f5 from 4:31:04 to 4:53:43 PM EST on December 26, 2026. A Pirate started with two banked ropes and no banked charcoal or opal. The route dug both items and returned the tablet. Fleet Desk showed 75 QP and 31 completed quests at (3355, 3334) on floor 0. After Agent control ended, the plan remained paused and both journals showed complete.

Use the same command with a fresh output directory and the case name `priest-cell`, `priest-delivery`, `dig-supplies` or `dig-rope`. These are simulations outside the original 29 diagnostics.

### Waterfall rope shortage

[A Nomad’s run](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Nomad&run=eeeda227-92d2-4689-9369-81e898a6b2c0&runPhase=&kind=key) stopped at Hudon with one rope absent from both inventory and bank. Run `python3 control/bench/dt-lockstep.py waterfall-rope ../waterfall-rope --seed 216` to test an empty rope bank, banked coins, three carried sharks and banked runes at Ardougne South. The [replay](evidence/dt/waterfall-rope.json) bought one rope for 23 coins, kept all three sharks, finished for one point and reloaded on the riverbank with the rewards. This was a local reproduction. The shared item planner opts in only suppliers that preserve quest inventory. Rope is the first such item.

### Waterfall reward room

[The hosted run](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&bot=A+Pirate&run=2741520a-3345-4d85-b8aa-0dc3decbffc9) completed on 6671e8d in 8 minutes 50 seconds, raising A Pirate from 71 to 72 quest points. The saved plan then [could not reach its bank](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&bot=A+Pirate&run=debed5f4-fee8-476a-ad01-240f438ddbda) from the raised room. The original seven-route table above predates exit cleanup.

Run `python3 control/bench/dt-lockstep.py waterfall-exit ../waterfall-exit --seed 216` to reproduce a completed journal with the key and rewards. The first exit attempt was stopped at the locked south door. The second reached the ledge but missed the barrel. The [successful replay](evidence/dt/waterfall-exit.json) used the key on both doors and the barrel from the ledge. It retained one point, two diamonds, two gold bars and 40 seeds on the riverbank at (2527, 3413) through reload. These recovery attempts are separate from the original 29 diagnostics.

The following routes adapt the [MIT-licensed](../tasks/quests/STUN-LICENSE.md) Stun Toolkit scripts at d57e22568948e060e876147d913d0ba5f10c0074 using the SDK quest adapter and shared bank, travel and dialogue helpers.

- [Waterfall Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/q-waterfall.ts)
- [Priest in Peril](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/morytania/q-priest-in-peril.ts)
- [Digsite Quest](https://github.com/TestingPurposes/rs-stun-toolkit/blob/d57e22568948e060e876147d913d0ba5f10c0074/overlay/server/webclient/headless/speedrun/legs/qp/south/q-the-digsite.ts)

## Tourist Trap work tent

```sh
python3 control/bench/dt-lockstep.py tourist-anvil ../tent-run --seed 216
```

This case enters at stage 13 after showing the plans to Al Shabim. It uses the full Tourist Trap controller and requires completion, two points and reload. It does not cover the earlier camp route. The full replay exhausted six anvil interactions after spending four bars. The isolated replay observed one missed interaction, a failed Smithing roll, and then the completed dart and stage 16. The guard accepted the pineapple before the cave approach stalled at 3279,9415.

Use `tourist-rescue` for the stage 17 replay. It starts at 3278,9416 with the mine disguise equipped and requires the same completion and reload checks. The [stage 17 replay](evidence/dt/tourist-rescue.json) gained 2 points at tick 561 and retained both on reload tick 6.

## Waterfall supply recovery

[Waterfall tracker](https://github.com/notdiogenes/rs-sdk/issues/232) · [Shared supply audit](../../docs/agents/quest-supplies.md)

On 26 December 2026, two initial partial-stock runs, the funded fresh start and the two confirmation runs completed. All five returned to (2527, 3413), closed the reward and retained a point, two diamonds, two gold bars and 40 mithril seeds after reload. These are lockstep simulations only.

| Case for dt-lockstep.py | Initial state | Observed result |
| --- | --- | --- |
| [waterfall-guild](evidence/dt/waterfall-guild.json) | Outside the tomb with relics and rope. Four earth runes banked. | Entered and left the Fishing Guild, bought two earth runes for eight coins, finished at tick 1318. |
| [waterfall-resume](evidence/dt/waterfall-resume.json) | Full fishing backpack, banked relics, four earth runes. | Retrieved the amulet and urn, skipped Golrie and the tomb, bought two earth runes and finished at tick 1264. |
| [waterfall-empty](evidence/dt/waterfall-empty.json) | Untouched journal, 1,000 coins and three sharks. No rope or runes. | Bought a rope in Ardougne and six of each rune in Port Sarim. Finished at tick 2545. |

## Empty bank and backpack

Use the separate [zero-stock driver](dt-empty.py) to remove food, funds, tools and gear as well. It supplies 99 melee and Hitpoints, the declared entry skills, a completed Death Plateau for Troll Stronghold, and the unset ice-arrow chest coordinate for Ikov. It reuses the quest start locations and production controllers. It does not train the seeded prerequisites or earn real-time credit.

```sh
out="$(mktemp -d)"
python3 control/bench/dt-empty.py waterfall-quest "$out/waterfall" --seed 216
```

Use one quest ID per invocation. Preserve failed results separately. Keep generated credentials, raw logs and saves private.

## Depleted magic shop

Run `python3 control/bench/waterfall-stock.py "$(mktemp -d)/depleted"` from the repository root. The [depleted shelf replay](evidence/dt/waterfall-stock.json) places the player at Betty with the seven observed stacks, including four earth runes and eight coins. The synthetic bank holds 1,000 coins only. The fixture holds the shelf at 383 before purchase with automatic restocking disabled. The [server pricing rule](../../server/content/scripts/shop/scripts/shop.rs2) charges 24 per unit despite the 4 gp client quote. The buyer returned with 48 coins, obtained two and finished at tick 1014. The shore exit, one point and all rewards persisted on reload tick 8.

## Death Plateau bread and bank recovery

Run `python3 control/bench/death-bread.py "$(mktemp -d)/bread"` from the repository root. This case removes all bread, moves spare coins to the bank and starts with 17 coins and ten trout. It is separate from the empty account.

- The [first replay](evidence/dt/empty/death-bread-partial.json) required two orders for nine loaves then one. The quest completed, but the single-order assertion failed. Its audit also captures the shorter walk after the out-of-range rejection near Burthorpe. The [isolated bank trip](evidence/dt/empty/death-bank-trip.json) reached Catherby from the same tile in a freshly loaded region.
- The [corrected replay](evidence/dt/empty/death-bread.json) used the [baker’s configured delta](../../server/content/scripts/areas/area_ardougne_east/configs/ardougne_east.npc). It withdrew 109 coins, bought ten loaves for 126 and retained ten trout. The journal and one point persisted after reload.

### Interrupted Death Plateau report

Run `python3 control/bench/death-report-loss.py empty "$(mktemp -d)/report"` to exercise [loss of both documents](evidence/dt/death-report-loss.json). The journal began at the final report with the equipment room unlocked and the path scouted. A death at tick 14 during Denulth’s dialogue removed both documents. The same controller resumed at tick 22, identified both shortages from dialogue, checked Catherby bank and collected one map from Tenzing and one combination from Harold. It handed both to Denulth, finished at tick 1210 with 99 HP and one set of steel claws, and retained one point and the completed journal at reload tick 4.

The original run retried Harold’s door while dialogue was open. Asking the walker to approach an adjacent tile still caused [extra knocks](evidence/dt/death-knock-before.json). The controller now walks directly to the approach tile before interacting. Each [replay](death-report-loss.py) below lost its carried document during Denulth’s dialogue and finished with steel claws and one point. These simulations have no real-time credit.

| Case | Replacement | Entry knocks | Finish tick | Reload tick |
| --- | --- | --- | --- | --- |
| [map-delivered](evidence/dt/death-map-delivered.json) | Harold supplied the combination | 1 | 905 | 6 |
| [combination-delivered](evidence/dt/death-combination-delivered.json) | Tenzing supplied the map | 0 | 1003 | 7 |
| [bank-map](evidence/dt/death-bank-map.json) | Bank supplied the map and Harold supplied the combination | 1 | 921 | 5 |

## Troll Stronghold prerequisite state

The [first empty run](evidence/dt/empty/troll-stronghold-incomplete-prerequisite.json) seeded only the completed Death Plateau journal. Tenzing’s [door](../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2) also checks the scouting bits. The corrected setup uses 314 = 80 and 315 = 8, as observed in the completed Death Plateau save. Both bench drivers check the prerequisite before starting the world.

Run `python3 control/bench/troll-continuation.py "$(mktemp -d)/door"` to replay the [door checkpoint](evidence/dt/empty/troll-stronghold-continuation.json). The replay restores the earlier run’s observed stats, position and backpack with the prerequisite corrected. It obtained climbing boots from Tenzing and crossed the thrower pass heading west at 14 HP. Health fell to zero with food still carried. Keep this checkpoint separate from the fresh empty run.

### Troll Stronghold fallback and interrupted reward

Run each probe with a separate output directory.

```sh
python3 control/bench/troll-branches.py "$(mktemp -d)/branches"
python3 control/bench/troll-loss.py "$(mktemp -d)/dunstan"
```

The [stocked combat probe](evidence/dt/troll-branches.json) used level 1 Thieving and held the original Denulth script for ten server ticks. The SDK recognized his conversation at tick 255 after one Talk-to dispatch at 241. The controller attacked sleeping Twig (1128) at tick 1207, defeated awake Twig (1126) at 1254 on the same NPC index, collected cell key 3136 and confirmed Godric’s rescue. It finished with 99 HP and one law talisman. The journal and second quest point persisted at reload tick 8.

The [Dunstan probe](evidence/dt/troll-loss.json) started after Godric’s rescue with an empty bank. The first death at tick 13 removed the backpack and worn equipment. The second occurred during the next conversation at tick 382. The same controller observed new lives at ticks 21 and 390, read the rescue on each and returned directly to Dunstan. It received one law talisman and gained one point. The completed journal and two points persisted at reload tick 5. This checks interrupted delivery only. Both probes are simulations with zero qualification credit.

## Shared resolver replays

Run `python3 control/bench/dt-results.py` from the repository root to check the seven `-shared.json` receipts in [the evidence directory](evidence/dt/empty). The command exits nonzero if a full replay is missing or invalid. It checks the declared empty fixture, initial journal, exit, completion and point change before and after reload. Priest in Peril must also earn and retain Rune Mysteries. The checks include Wolfbane and the Waterfall exit and rewards. [Regression tests](test_dt_results.py) exercise invalid starts, lost rewards, stale journals and attempts to claim qualification.

The receipts identify their actual launch inputs. Runs span revisions. The successful end-to-end simulations support the **Lockstep Verified** display label in the [quest tracker](../../docs/agents/quest-progress.md). They do not promote an issue to formal qualification, award real-time or fresh cohort credit, or grant production approval. Keep current-input rechecks and recovery gaps separate. See [current work and individual issue status](https://github.com/notdiogenes/rs-sdk/issues/227).

### Empty accounts after reload

Seven distinct seed 216 simulations completed through logout and reload. Each row below corresponds to one receipt checked by [dt-results.py](dt-results.py). A successful run does not prove every alternate source or interrupted state.

Use a separate output directory for each [empty run](dt-empty.py), for example `python3 control/bench/dt-empty.py death-plateau ../dp-empty --seed 216`. The driver sets melee skills and Hitpoints to 99 and supplies the listed entry skills and quest state. Every account starts without equipment, inventory, bank items or coins. Priest in Peril includes Rune Mysteries in its point total.

| Quest | Full run | Finish tick | Quest points before → after reload |
| --- | --- | ---: | ---: |
| [Death Plateau](https://github.com/notdiogenes/rs-sdk/issues/228) | [Completed](evidence/dt/empty/death-plateau-shared.json) | 16624 | 0 → 1 |
| [Troll Stronghold](https://github.com/notdiogenes/rs-sdk/issues/229) | [Completed](evidence/dt/empty/troll-stronghold-shared.json) | 19804 | 1 → 2 |
| [The Tourist Trap](https://github.com/notdiogenes/rs-sdk/issues/230) | [Completed](evidence/dt/empty/tourist-trap-shared.json) | 14462 | 0 → 2 |
| [Temple of Ikov](https://github.com/notdiogenes/rs-sdk/issues/231) | [Completed](evidence/dt/empty/temple-of-ikov-shared.json) | 22419 | 0 → 1 |
| [Waterfall Quest](https://github.com/notdiogenes/rs-sdk/issues/232) | [Completed](evidence/dt/empty/waterfall-quest-shared.json) | 4611 | 0 → 1 |
| [Priest in Peril](https://github.com/notdiogenes/rs-sdk/issues/233) | [Completed](evidence/dt/empty/priest-in-peril-shared.json) | 6741 | 0 → 2 |
| [Digsite Quest](https://github.com/notdiogenes/rs-sdk/issues/234) | [Completed](evidence/dt/empty/the-dig-site-shared.json) | 6993 | 0 → 2 |

### Additional checks

- [Death Plateau after extracting Tenzing’s path](evidence/dt/empty/death-plateau-shared-recheck.json) completed at tick 17338 and retained one point.
- [The Tourist Trap after the waterskin change](evidence/dt/empty/tourist-trap-shared-recheck.json) completed at tick 8495 and retained two points. Shantay supplied the two full skins. [Provider tests](../tasks/desert-supply.test.ts) cover partial skins, bank selection and refilling. The full run did not force a shop outage.
- [Temple of Ikov details](evidence/dt/empty/temple-of-ikov-shared-details.json) record the Warrior retreat, Prayer recovery and 20 roots for Winelda.
- [Troll Stronghold’s earlier recovery](evidence/dt/empty/troll-stronghold-shared-checkpoint.json) used an earned checkpoint with Death Plateau scouting restored. The [full empty start](evidence/dt/empty/troll-stronghold-shared.json) also survived a General retreat. A [second empty run](evidence/dt/empty/troll-stronghold-shared-recheck.json) completed at tick 23379 and retained two points at reload tick 7. This account started before the late dialogue fix. Both empty runs pickpocketed Twig. [Combat tests](../tasks/quests/quest-combat-safety.test.ts) cover the guard changing form.

The [Priest delivery](evidence/dt/priest-delivery-shared.json) and [Dig Site permit](evidence/dt/dig-permit-shared.json) checks start from partial journals. Neither counts as an additional full run.

## Empty-start results · seed 216

The following table preserves the earlier diagnostic runs before the shared provider changes.

[Tracking issue](https://github.com/notdiogenes/rs-sdk/issues/227) · [Item requirements and acquisition paths](../quest-dt-supplies.json)

The [driver](dt-empty.py) gives each account 99 Attack, Strength, Defence and Hitpoints. Inventory, equipment, bank and starting funds are empty. Each case starts at its own quest location. The driver supplies the listed entry skills and prior quest state. Lockstep results do not change release labels.

| Quest | Additional entry state | Last full test and open work |
| --- | --- | --- |
| [Death Plateau](https://github.com/notdiogenes/rs-sdk/issues/228) | None | [Passed](evidence/dt/empty/death-plateau-replay.json) after the bread and travel fixes. One point persisted. |
| [Troll Stronghold](https://github.com/notdiogenes/rs-sdk/issues/229) | Agility 15 and Death Plateau complete with the map scouted | Both corrected attempts were interrupted during Prayer training. The [door checkpoint](evidence/dt/empty/troll-stronghold-continuation.json) acquired boots and later reached zero HP. |
| [The Tourist Trap](https://github.com/notdiogenes/rs-sdk/issues/230) | Smithing 20, Fletching 10 | [Passed](evidence/dt/empty/tourist-trap.json). Two points persisted. |
| [Temple of Ikov](https://github.com/notdiogenes/rs-sdk/issues/231) | Thieving 42, Ranged 1, unset ice chest | [Last full attempt](evidence/dt/empty/temple-of-ikov-final.json) stopped at 85 HP with 96 knives and 20 meals. Repeat the full route after the recovery changes. |
| [Waterfall Quest](https://github.com/notdiogenes/rs-sdk/issues/232) | None | [Passed](evidence/dt/empty/waterfall-quest.json). One point, the exit tile and all rewards persisted. |
| [Priest in Peril](https://github.com/notdiogenes/rs-sdk/issues/233) | None | [Failed](evidence/dt/empty/priest-in-peril.json) on the first 23 essence, bucket and two sharks. |
| [The Dig Site](https://github.com/notdiogenes/rs-sdk/issues/234) | Thieving 25, Agility 10, Herblore 10 | [Failed](evidence/dt/empty/the-dig-site.json) after obtaining both ropes. Tea, vial, pestle and mortar and tinderbox were still missing. |

### Temple of Ikov recovery checks

The [first attempt](evidence/dt/empty/temple-of-ikov.json) stalled after Ranged training. The [second](evidence/dt/empty/temple-of-ikov-replay.json) failed near the ladder. The [third](evidence/dt/empty/temple-of-ikov-waypoint.json) ran out of knives after a food trip. The latest full failure above preceded the following focused checks. Neither checkpoint finishes the quest.

```sh
out="$(mktemp -d)"
python3 control/bench/ikov-knives.py "$out/knives"
python3 control/bench/ikov-health.py "$out/health"
```

- [No knives](evidence/dt/empty/temple-of-ikov-knives-final.json) started with smithing materials and banked food. The account produced and equipped 200 bronze knives and retained 18 meals after reload.
- [Post-collection damage](evidence/dt/empty/temple-of-ikov-health.json) started at 85 HP in combat. After retreat and healing, the saved account retained 90 HP, 96 knives and 19 meals.

## Completed-account reruns

[dt-repeat.py](dt-repeat.py) runs the production controller in a second disposable world using the actual saved checkpoint of a passing local quest run. It verifies the completed journal at launch and the already-complete branch. Quest points, skill XP, inventory, equipment and position must match on exit and after another logout and login. The player must be alive with closed interfaces. Keep the source directory private. Only publish the [redacted results](evidence/dt/repeat). These simulations earn zero real-time credit.

```sh
out="$(mktemp -d)"
python3 control/bench/dt-east.py dig-tied "$out/first"
python3 control/bench/dt-repeat.py the-dig-site "$out/first" "$out/repeat"
cat "$out/repeat/result.json"
```

## Waterfall Quest recovery

```sh
out="$(mktemp -d)"
python3 control/bench/dt-outage.py waterfall-quest "$out/rope"
python3 control/bench/dt-repeat.py waterfall-quest "$out/rope" "$out/repeat"
python3 control/bench/waterfall-loss.py bank "$out/loss"
python3 control/bench/waterfall-loss.py empty "$out/empty"
python3 control/bench/waterfall-loss.py partial "$out/partial"
```

- [Alternate merchant](evidence/dt/outage/waterfall-quest.json) started empty. Ardougne had zero ropes. Khazard sold one for 25 coins. The last pack observation before the second rope interaction included both relics and six of each rune. The player returned to shore at tick 4952 and retained the reward on reload. The [completed repeat](evidence/dt/repeat/waterfall-quest.json) left that state unchanged.
- [Repeated loss](evidence/dt/waterfall-loss-bank.json) started after the tomb with two spare kits in the bank. Deaths at ticks 11 and 283 left the pack empty. The original controller resumed at 19 and 291. It did not repeat Golrie or the tomb. Six runes of each type were placed. The player returned to shore at tick 1494 and reloaded with one point, two gold bars, two diamonds and 40 mithril seeds.
- [Empty bank](evidence/dt/waterfall-loss-empty.json) lost the rope, both relics and all 18 runes at tick 11. The controller resumed empty at tick 19, earned coins, revisited Golrie and the tomb and placed six runes of each kind. It reached shore at tick 5363. The same rewards, one point and shore tile persisted at reload tick 7.
- [Partial loss](evidence/dt/waterfall-loss-partial.json) retained the rope and two air runes. Betty sold four air, six earth and six water runes for 64 coins total. The script placed all 18 runes and returned to shore at 3939. Reload at tick 9 retained the landing, one point and all rewards. The purchase check was applied to the recorded audits for all three recovery cases.
- [Shelf change after funding](evidence/dt/waterfall-switch.json) started with three sharks and no carried coins. Ardougne quoted 23 coins with 20 ropes, then showed zero ropes when the character returned with 23 coins. Khazard was also empty. Arhein sold exactly one for 23. All three sharks were present at loadout. The character reached shore at tick 2071 and retained all rewards and one point at reload 6. Run `python3 control/bench/waterfall-switch.py "$(mktemp -d)/switch"` to exercise these two supply faults together.

## Repeated report interruption

Run `python3 control/bench/death-report-loss.py empty "$(mktemp -d)/report" --twice`. The [first trigger](evidence/dt/death-twice-before.json) interrupted Harold before the second report attempt. After restricting both deaths to the report area, [Denulth](evidence/dt/death-twice.json) was interrupted at ticks 15 and 1071. Both lives replaced one map and one combination. Harold's door was knocked at ticks 1009 and 2070. The player finished with steel claws and 99 HP at 2165 and retained one point at reload 5. The [repeat](evidence/dt/repeat/death-plateau-current.json) earned no further reward.

## Matched completed-account reruns

Run `python3 control/bench/dt-results.py --repeat` to verify the [seven receipts](evidence/dt/repeat/candidate) on the candidate. The checker compares the recorded script, SDK, recovery and runner inputs with this checkout. It also requires the originating audit digest and both source observations. This checks the recorded files only. The empty route receipts were generated separately. Neither set qualifies a release.

| Quest | Saved source | Repeat |
| --- | --- | --- |
| Death Plateau | [Both reports interrupted](evidence/dt/death-twice.json) | [Unchanged](evidence/dt/repeat/candidate/death-plateau.json) |
| Troll Stronghold | [Partial loss before Dad](evidence/dt/troll-climb-partial.json) | [Unchanged](evidence/dt/repeat/candidate/troll-stronghold.json) |
| The Tourist Trap | [Thirty prototype rolls](evidence/dt/outage/tourist-rolls.json) | [Unchanged](evidence/dt/repeat/candidate/tourist-trap.json) |
| Temple of Ikov | [Repeated pendant loss](evidence/dt/outage/armadyl-loss.json) | [Unchanged](evidence/dt/repeat/candidate/temple-of-ikov.json) |
| Waterfall Quest | [Rope outages](evidence/dt/waterfall-switch.json) | [Unchanged](evidence/dt/repeat/candidate/waterfall-quest.json) |
| Priest in Peril | [Empty entry](evidence/dt/east/priest-pinned.json) | [Unchanged](evidence/dt/repeat/candidate/priest-in-peril.json) |
| The Dig Site | [Partial kit loss](evidence/dt/east/dig-partial.json) | [Unchanged](evidence/dt/repeat/candidate/the-dig-site.json) |

## Before Dad's challenge

Run `python3 control/bench/troll-climb-loss.py partial "$(mktemp -d)/partial"` and `python3 control/bench/troll-climb-loss.py empty "$(mktemp -d)/empty"`. Both began after accepting the rescue with 15 Agility, 43 Prayer and Death Plateau complete. The native death occurred on the walk at tick 13. The same controller resumed at 21. Each character returned from the rescue with one law talisman, and the completed journal and two total points survived reload.

- [Partial loss](evidence/dt/troll-climb-partial.json) retained a rune scimitar and two sharks. The character had banked equipment and supplies and finished at tick 1915, reload 6.
- [Full loss](evidence/dt/troll-climb-empty.json) left the character without inventory, equipment or bank stock. The baker sold three cakes and the stall supplied the remainder. The script recovered climbing boots, a mithril mace and an iron chainbody. The character finished at tick 13319 at (2920, 3574) with 96 HP, reload 8. This launch preceded the SDK cancellation guard and the report-area trigger restriction.
