# Quest supply audit

Review the [seven Desert Treasure prerequisites](../../control/quest-dt-supplies.json) and the [other 28 quest scripts](../../control/quest-non-dt-supplies.json) before changing a route. Each entry lists supplies, alternatives or quest objects, the implemented acquisition paths, gaps and source files. This is a code audit. Only linked gameplay receipts demonstrate tested behavior.

## Development order

1. Read the journal and inspect carried items, equipment and bank. Reconcile the loadout at a safe bank and protect items needed for the next step. Never assume that a previous activity left them in the backpack.
2. Declare counts, alternatives and the point of consumption. Use [shared requirements](../../sdk/item-requirements.ts) and [providers](../../control/tasks/item-providers.ts). For a quest kit, give [toolkitSupplies](../../control/tasks/quests/toolkit-quest.ts) the item ID and count. Name-only withdrawal cannot choose a provider.
3. Extend a shared provider for missing reusable work. Fund it, train required skills, preserve quest items and verify actual gains before committing to the next step. Keep story-specific interactions with the quest. Register a provider as preserving the kit only after testing that handoff.
4. Prove partial stock, zero usable stock, a satisfied kit, unavailable sources and recovery through the real quest controller. Retain the inventory delta, handoff, completion state and reload evidence. Report incomplete and blocked routes in the quest issue.

For purchases use [the shared shop buyer](../../control/tasks/shop-supply.ts). When stock changes prices, supply the merchant’s baseStock from its inventory definition. Pass the NPC’s shopDelta if it differs from 10. The [shop_haggle variable](../../server/content/scripts/shop/configs/shop.varp) has no transmit flag. Both the [browser](../../server/webclient/src/bot/StateCollector.ts) and [Rust client](../../server/lite-rust/src/sdk_state.rs) quote the normal price. The [server](../../server/content/scripts/shop/scripts/shop.rs2) charges each unit according to the remaining shelf. Test a depleted shelf, the funding round trip and the final debit alongside the item gain.

## Verification

The [catalog checks](../../control/quest-supply-audit.test.ts) run with `bun run test:progression`. Every quest needs an audit and valid source links. To promote a quest, register the project evidence folder and include its suite with representative item fallbacks. For each affected cohort, preserve the [fresh lockstep result](lockstep.md#choose-the-clock) in `lock-COHORT.json` with `gate: lockstep-pass`. Include a `timingReviews` mapping keyed by shortage case ID. Each entry needs a boolean `required` and a nonempty `reason` explaining whether native timing can affect that case. For every required check, include the same source's actual passing shortage case and reload in `live-COHORT.json` using targeted 400 ms timing evidence. Keep previously accepted paired lockstep and live reports unchanged.

Require a verified save and reload for each shortage case. At least one non-bank case must start with insufficient combined stock. Show higher-priority sources unavailable when required, acquire the exact deficit through normal gameplay and demonstrate the next handoff without intervention. The test checks the starting inventory, item, target and saved result against an acquisition event from the declared provider. Include a requirement-satisfied event with source, itemId, carried and remaining, or an observed bank loadout with before and after counts. Review the bank fixture and actual provider effect alongside the receipt. The test cannot discover a missing requirement that was never declared.

A stocked completion, an ordinary diagnostic simulation or an expected block cannot establish the required acquisition. The owner confirms hosted success before **Verified**. See the [quest tracker](quest-progress.md) and [Desert Treasure replays](../../control/bench/dt-lockstep.md).

## Barrows activity

[Preparation](../../control/tasks/barrows/preparation.ts) checks the
[Priest in Peril journal](../../control/tasks/quests/priest-in-peril.ts),
43 Prayer, 25 Magic and the standard spellbook. The
[expedition plan](../../control/tasks/barrows-supplies.ts) reserves a spade,
nine four-dose Prayer potions, seven meals and one Varrock Teleport
(three air, one fire, one law). Reserve a slot for the
[Wolfbane replacement](../../server/content/scripts/areas/area_mausoleum/scripts/drezel.rs2)
and seven more for the [seven rolls](../../server/content/scripts/minigames/game_barrows/scripts/barrows_chest.rs2).
The [bank loadout](../../control/tasks/loadout.ts) preserves the worn kit.
[Gear](../../control/tasks/melee-kit.ts), [food](../../control/tasks/food.ts),
[skill prerequisites](../../control/tasks/resolve-activity.ts) and
[item providers](../../control/tasks/item-providers.ts) run before departure.
The expedition supplier also handles spade spawns, law rune drops, potion
decanting and brewing. On a resupply trip, read the surviving brother flags
again. Only credit a cycle after confirming each [reward deposit](../../control/tasks/barrows/preparation.ts).
The [local results](../../control/bench/barrows.md) distinguish actual
gameplay from simulated provider tests.
