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
| Engine setup | When `pickaxe_world(case)` returns a dictionary, preload `pickaxe-stock.ts` in the local engine with `HEROES_PICKAXE_ACTOR=self.account` and `HEROES_PICKAXE_WORLD=json.dumps(pickaxe_world(case))` |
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

## Other world-dependent rows

The remaining 38 rows carry `fixture.unproven` and a proposed `fixture.stimulus`. Do not run them unattended on the strength of the seed alone. A local world must provide the missing precondition and record its effect. The [save format](../../../../sdk/test/utils/save-generator.ts) describes player state. The [stock preload](pickaxe-stock.ts) does not supply these other conditions.

| Rows | Missing proof or condition |
|---|---|
| 20 fixed spawns | Another actor must contest the exact tile and plane before release and acquisition. A single pickup cannot demonstrate contention. [Source coordinates](../../../tasks/mining-pickaxes.ts) |
| 6 lost heads | Prove a genuine mining event and the matching loose head on the ground. [Mining event](../../../../server/content/scripts/macro%20events/scripts/mining/macro_event_lost_pickaxe.rs2) |
| 1 Dwarf, 2 Rock Crab, 5 Possessed Pickaxe | Record the requested miss, contested drop or wrong tier before a fresh credited drop. A credited possessed pickaxe includes the default iron drop. The iron row's wrong-tier-only condition needs review. [Drops](../../../../server/content/scripts/drop%20tables/scripts/possessed_pickaxe.rs2), [default drop](../../../../server/content/scripts/quests/quest_hauntedmine/configs/hauntedmine.npc), [matrix](suite.json) |
| 1 Castle Wars table | A real active match, table interaction and retained tool outside the match remain unverified. [Table handler](../../../tasks/mining-pickaxes.ts) |
| 3 trail rewards | Seeding the eligible casket and progress cannot select the reward. Require actual consumption, the exact tool gained and the interface closed. [Clue helper](../../../../server/content/scripts/minigames/game_trail/scripts/trail_clue_helper.rs2), [resolver](../../../tasks/mining-pickaxes.ts) |

Of these remaining rows, only the casket branch has conditional evidence checks in the [verifier](pickaxe_cases.py). Additional world stimuli require corresponding observed evidence and verification before those rows can pass. Local Haunted Mine and Karamja starts are synthetic variants. They establish no route from the guild. The [runner](../../script-project/main.py) requires one script invocation and live and saved observations for each I02 success.
