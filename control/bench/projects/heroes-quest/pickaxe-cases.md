# Ice-kit tool fixtures

The [I02 inventory](suite.json) includes six intact pickaxes, the handle, six heads, six broken pickaxes and ice gloves. The generator keeps the case ID, checks and reload checks of every selected row. Its 121 generated rows are test inputs. None counts as gameplay evidence. See [fixture generation](pickaxe_cases.py), [bench planning](../../script-project/suite.py) and [outcome validation](../../script-project/main.py).

## Wiring

Place the Python helper under this project's directory as `pickaxe_cases.py`. Generate `pickaxe-probe.ts` with `python3 -B pickaxe_cases.py --preload`. The helper reads the adjacent suite by default. Use `--case i1275-repair` to inspect a row or `--emit` for the full list. Replace existing cases by ID, keeping all other case definitions. See [helper](pickaxe_cases.py).

| Integration point | Call |
|---|---|
| Manifest | `pickaxe_cases(suite)` returns full replacement cases with `fixture.group == 'tool'` |
| Character creation | `pickaxe_seed(case, make_seed)` with [Heroes base seed](heroes_seeds.py) |
| Before the normal quest entry point | `verify_pickaxe_initial(case, initial)` |
| Optional Bun preload | `RS_HEROES_PICKAXE_OPTIONS=json.dumps(pickaxe_options(case) or {})` |
| Coin test buying bronze from Bob | `json.dumps(pickaxe_for_bob(suite))`, with the coin probe before the pickaxe probe |
| Engine setup | For `restock` preload `pickaxe-stock.ts`. For `trail-award`, `dwarf`, `rock-crab` or any `possessed` row use `pickaxe-rolls.ts`. For `spawn-release` use the [rival setup](pickaxe_race.py) and [observer](pickaxe-spawn.ts). Both run with `HEROES_PICKAXE_ACTOR=self.account` and `HEROES_PICKAXE_WORLD=json.dumps(pickaxe_world(case))` |
| Shop evidence | Add `pickaxe_engine_events(game.directory / 'engine.log')` to the parsed script events before verification |
| Live evidence | Merge `verify_pickaxe(case, initial, events, live)` into checks and faults. Supply the measured ice-kit handoff in the adapter |
| Saved evidence | `verify_pickaxe_reload(case, live, reloaded, stage)` checks the stage, tile, quest points and items |

The [local launcher](../../script-project/local_game.py) sets the disposable server, gateway and account used by the [probe](pickaxe-probe.ts). Empty options leave the resolver unchanged. Other options wrap [ensureUsablePickaxe](../../../tasks/mining-pickaxes.ts) using Bun's `mock.module`, restrict the eligible tier, deny other providers using the resolver's own `unavailable` map and optionally supply a held casket ID. The wrapper records the options in `heroes-pickaxe-isolation` and calls the real resolver. It supplies no game state, inventory, action result, stock, reward or receipt. The coin test uses its own coin resolver wrapper.

## Character state and earlier sources

The generator starts from one of the [two gang seeds](heroes_seeds.py), sets Heroes progress 188 to 1 and keeps the prerequisite quests. Login determines quest points. No direct varp 101 assignment is used. Eight mixed meals accompany the tool cases. The worn-tool rows move those meals to the bank to satisfy the empty-backpack condition. The glove shortcut starts without meals. See [generator](pickaxe_cases.py), [quest inventory](suite.json), [combat profile](combat-sources.md) and [save format](../../../../sdk/test/utils/save-generator.ts).

| Cases | Seed and evidence |
|---|---|
| 18 intact picks and 3 gloves from pack, worn or bank | Seed exactly one in the named location. All alternate tools and the feather are absent. Verify the initial pack and equipped slots. Bank cases require a dispatched single withdrawal, the observed source and the final item. |
| 12 intact picks via reassembly or repair | Start without an intact pick. Carry 466 and the matching head, or the broken pick and the exact repair fee. Require the observed inputs before exchange, the action and disappearance of those inputs. |
| 33 parts from pack, worn or bank | Seed the selected part in that location and supply the complementary part or fee. A banked part keeps the initial intact-tool bank lookup enabled so the resolver can observe the part. Verify the original part ID and quantity before consumption and the correct resulting tier. |

Sources for this table are the [case builder](pickaxe_cases.py), [pickaxe resolver and component receipts](../../../tasks/mining-pickaxes.ts), [Nurmof repair script](../../../../server/content/scripts/areas/area_falador/scripts/nurmof.rs2), [tool eligibility](../../../../server/content/scripts/skill_mining/scripts/pickaxe_checker.rs2) and [SDK dispatch audit](../../../../sdk/audit-trace.ts).

The fixture's `earlier` list records manifest order. The resolver checks already-held usable tools before route selection, so held and worn predecessors must actually be absent. The bank is defined in the initial save, not visible in the generic attached-state summary. A planner exclusion proves that route was unavailable to this invocation. It cannot prove a shop was depleted or a ground item contested. See [planner](../../../tasks/mining-pickaxes.ts), [snapshot fields](../../script-project/main.py) and [save generator](../../../../sdk/test/utils/save-generator.ts).

## Shop depletion and recovery

The 17 shop cases now have a [local stock stimulus](pickaxe-stock.ts) and [verification](pickaxe_cases.py). The controller only considers the selected provider and tier. Initial equipment, backpack and bank must contain no pickaxe. The first shop visit sees a zero-count row. After the shop closes, the stimulus restores the row to its original quantity. It freezes the [native stock timer](../../../../server/engine/src/engine/World.ts) for that one row until the first paid sale, then restores the original rate. All other shop rows retain their normal behavior. The [client](../../../../server/webclient/src/bot/StateCollector.ts) calculates the quote at a stock difference of zero, hence the full release. The [native shop script](../../../../server/content/scripts/shop/scripts/shop.rs2) determines the transaction and the actual payment.

The [probe](pickaxe-probe.ts) observes the client quote at each change of stock or price, including Bolkoy's upstairs shop. The [verifier](pickaxe_cases.py) requires the two trade actions against the selected [NPC ID](../../../../server/content/pack/npc.pack), an exhausted attempt, the restored quote and one purchase at that slot and price. It checks server event order independently of the client clock, including unchanged coins on the first visit and the single item gained on the second. Aemad and Kortan share an [inventory](../../../../server/content/scripts/areas/area_ardougne_east/configs/ardougne_east.npc), so the trade target distinguishes them. The coin-only Bob case has no depletion stimulus. The [local launch guard](../../script-project/local_game.py) and [engine probe](pickaxe-stock.ts) require a disposable account and world.

Karamja and Bandit Camp cases are local starts. The latter begins adjacent to [Noterazzo](../../../../server/content/maps/m47_57.jm2) and retains the [resolver's nearby NPC requirement](../../../tasks/mining-pickaxes.ts). These starts prove no route from the guild. Every purchase still needs a real return to the slide and a reloaded checkpoint. See [fixture checks](pickaxe_cases.py) and [bench requirements](../../script-project/main.py).

## Contested map items

The 20 fixed spawns use [a second disposable Lite account](pickaxe_race.py) in the same world. The [quest probe](pickaxe-race.ts) waits before its first on-site scan. The [rival](pickaxe-rival.ts) starts empty and must dispatch an actual pickup and gain exactly one item at the requested coordinates and plane. The coordinator stops the rival's processes before releasing the quest scan. The files `claim`, `taken` and `miss` only coordinate the two clients. No marker establishes success. The [engine observer](pickaxe-spawn.ts) reads the original public [map object](../../../../server/engine/src/engine/GameMap.ts), rival and quest inventories, and [native respawn lifecycle](../../../../server/engine/src/engine/entity/Obj.ts). It does not alter world state.

The [verifier](pickaxe_race.py) requires an actual empty scan, a failed attempt at the chosen provider while the server object is absent, the reappearance of that same object, and exactly one successful pickup by the quest player. An unreachable visible item, a nearby spawn, a different floor or a new life cannot stand in for the requested item. The [kit verifier](pickaxe_cases.py) checks the tier, live slide arrival and the saved checkpoint. The [runner](../../script-project/main.py) requires one invocation of the quest controller.

These are runnable fixtures with no gameplay credit until tested. Surface tables and a crate require an adjacent rival start. The [target maps](../../../../server/content/maps) and [location IDs](../../../../server/content/pack/loc.pack) establish the static placements. Live reachability, first-scan timing, survival, mine and upper-floor navigation, and a return to the slide still need observation. The Haunted Mine cases retain their local start. They establish no entry route from the guild. Run the [offline regressions](test_pickaxe_race.py) with `python3 -B control/bench/projects/heroes-quest/test_pickaxe_race.py -v` from the repository root. Their in-memory verifier inputs are unit data only.

## Controlled reward and drop rolls

Ten [I02 cases](suite.json) load [pickaxe-rolls.ts](pickaxe-rolls.ts) in a disposable world. Only the Rock Crab trial adds a rival. The probe runs the original random opcode, records its value and selects an in-range result only for the named player and relevant script. The [verifier](pickaxe_rolls.py) requires native effects in addition to the controlled roll. It compares engine and client order independently. The [kit verifier](pickaxe_cases.py) still requires the selected tier, the west slide handoff on the same life and a saved checkpoint.

- The [easy](../../../../server/content/scripts/minigames/game_trail/scripts/easy/trail_clue_easy_reward.rs2), [medium](../../../../server/content/scripts/minigames/game_trail/scripts/medium/trail_clue_medium_reward.rs2) and [hard](../../../../server/content/scripts/minigames/game_trail/scripts/hard/trail_clue_hard_reward.rs2) cases start with one eligible casket and one step left. They select the minimum roll count, a normal reward each time, one exact pickaxe and coins for other rows. The [native scripts](../../../../server/content/scripts/minigames/game_trail/scripts/trail_clue_helper.rs2) must consume the casket, reset progress, show the reward window and move the tool from the reward inventory to the backpack. The case proves no clue acquisition route.
- The [Dwarf](../../../../server/content/scripts/drop%20tables/scripts/dwarf.rs2) case selects a bronze medium helmet, then a bronze pickaxe. The four non-iron [Possessed Pickaxe](../../../../server/content/scripts/drop%20tables/scripts/possessed_pickaxe.rs2) cases select iron first, then the requested tier. Each needs two engine-attributed kills, actual ground objects, a failed first attempt, and pickup of the same second object. No kill credit or pickup is injected. Haunted Mine starts are local and still require a real exit.

Run `python3 -B control/bench/projects/heroes-quest/test_pickaxe_rolls.py -v` for [offline rejection tests](test_pickaxe_rolls.py). None establishes live route success. Encounter timing, route access and return to the slide require independent observation.

## Rock Crab contention

The two [Rock Crab cases](suite.json) select the requested bronze or iron row twice in the [native drop script](../../../../server/content/scripts/quests/quest_viking/scripts/horror_rockcrab.rs2). After each successful [NPC_FINDHERO](../../../../server/engine/src/engine/script/handlers/NpcOps.ts), the [engine observer](pickaxe-rolls.ts) records the exact NPC type and index, death tile and the original and selected roll. It retains the identity of the resulting private object from [OBJ_ADD](../../../../server/engine/src/engine/script/handlers/ObjOps.ts). A roll alone cannot prove either pickup.

The [controller probe](pickaxe-crab.ts) pauses the first pickup at the observed drop, with the same living player. The [engine observer](pickaxe-rolls.ts) lets [World.revealObj](../../../../server/engine/src/engine/World.ts) and [Zone.revealObj](../../../../server/engine/src/engine/zone/Zone.ts) run normally. It signals only after the original object is public. The default [reveal delay](../../../../server/engine/src/util/WorldConfig.ts) is 100 ticks and [loot duration](../../../../server/content/scripts/drop%20tables/configs/lootdrop.constant) is 200 ticks. Neither is overridden.

The [coordinator](pickaxe_race.py) compares the controller tile and the public object, then launches the [rival](pickaxe-rival.ts) with no items. The rival must take that same object through the engine pickup handler before expiry. After the rival exits the quest player makes a real delayed pickup attempt. It must fail with no item gained. The [verifier](pickaxe_rolls.py) requires a subsequent credited kill and native pickup of the new object by the quest player, excluding the [static pickaxe at 2672,3728](../../../../server/content/maps/m41_58.jm2). The normal kit, same-life handoff and saved state checks still apply. Live rival startup timing, survival and access to a second eligible crab remain unverified.

## Recover a detached head

Each tier starts beside the Catherby bank with the intact tool, eight meals and an empty bank. The [engine probe](loose-head.ts) invokes the [mining event](../../../../server/content/scripts/macro%20events/scripts/mining/macro_event_lost_pickaxe.rs2) before the controller starts. The server selects the landing tile. The [verifier](loose_head.py) requires the matching component, inventory changes, an empty bank, exact pickup, reassembly and return to the slide. This proves recovery only when the case passes in a live world.

## Iron from a Possessed Pickaxe

The [iron scenario](suite.json) contests the [guaranteed iron](../../../../server/content/scripts/quests/quest_hauntedmine/configs/hauntedmine.npc) created before the [random drop](../../../../server/content/scripts/drop%20tables/scripts/possessed_pickaxe.rs2). First roll 475 adds steel. The only eligible iron is the default object. The [coordinator](pickaxe_race.py) waits for [native public reveal](../../../../server/engine/src/engine/World.ts), starts the empty rival, and resumes the first pickup only after the rival takes that exact iron. A second credited kill uses roll 0. The [observer](pickaxe-rolls.ts) requires two distinct new iron objects and records which one the original account takes. The [verifier](pickaxe_rolls.py) rejects a fixed spawn at 2770,4515, a different NPC, or a successful first pickup.

The [mine fixtures](pickaxe_cases.py) start inside the mine with Priest in Peril and Haunted Mine complete and [Nature Spirit at entered swamp](../../../../server/content/scripts/quests/quest_druidspirit/configs/quest_druidspirit.constant). The [Mort Myre gate](../../../../server/content/scripts/quests/quest_druidspirit/scripts/quest_druidspirit.rs2) checks quest progress. The [entrance encounter](../../../../server/content/maps/m43_71.jm2) at 2792,4597 can be approached from 2792,4596. The previous route to 2770,4591 stopped at the [locked reward door](../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_crystals.rs2) on 2789,4594. The [resolver](../../../tasks/mining-pickaxes.ts) limits this encounter to the mine.

The [timer](../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_misc.rs2) can change active NPC 1536 back to 1537. The controller records an interruption if the target disappears without reaching zero HP or producing a new defeat signal for the same NPC index. The [credited-drop verifier](pickaxe_rolls.py) still requires two credited encounters, the contested loss and the later pickup. [Regression tests](../../../tasks/mining-pickaxes.test.ts) include a dormant target, expired or unrelated credit and a matching fresh defeat.

## Castle Wars table

The [coordinator](castle_match.py) starts a second local account on the opposing team. [Setup](castle-match.ts) enters both portals, waits for the judge, passes the barrier and descends to the untouched table. The [quest controller](../../../tasks/mining-pickaxes.ts) must take the bronze pickaxe itself. The [observer](castle-watch.ts) reads team membership, the game clock, possession and the two draw tickets. Both players must leave through normal match completion. The controller must retain the tool at the lobby and reach the approach. A verified save and reload are required.

[Local starts](suite.json) inside the mine or beside a portal establish only the specified route. Travel from the guild remains unverified.

## Returning from a mine spawn

[Six mapped supplies](../../../tasks/mining-pickaxes.ts) use the [native ladder and cart landings](../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_locs.rs2). After a contested pickup the controller rescans in the current room. After acquisition it verifies the return crossings and the retained tool. [Regression tests](../../../tasks/mining-pickaxes.test.ts) cover the return and failed crossing. A live trial is still required for each source.
