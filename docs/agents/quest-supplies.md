# Quest supply audit

Review the [seven Desert Treasure prerequisites](../../control/quest-dt-supplies.json) and the [other 28 quest scripts](../../control/quest-non-dt-supplies.json) before changing a route. Each entry lists supplies, alternatives or quest objects, the implemented acquisition paths, gaps and source files. This is a code audit. Only linked gameplay receipts demonstrate tested behavior.

## Development order

1. Read the journal and inspect carried items, equipment and bank. Reconcile the loadout at a safe bank and protect items needed for the next step. Never assume that a previous activity left them in the backpack.
2. Declare counts, alternatives and the point of consumption. Use [shared requirements](../../sdk/item-requirements.ts) and [providers](../../control/tasks/item-providers.ts). For a quest kit, give [toolkitSupplies](../../control/tasks/quests/toolkit-quest.ts) the item ID and count. Name-only withdrawal cannot choose a provider.
3. Extend a shared provider for missing reusable work. Fund it, train required skills, preserve quest items and verify actual gains before committing to the next step. Keep story-specific interactions with the quest. Register a provider as preserving the kit only after testing that handoff.
4. Prove partial stock, zero usable stock, a satisfied kit, unavailable sources and recovery through the real quest controller. Retain the inventory delta, handoff, completion state and reload evidence. Report incomplete and blocked routes in the quest issue.

## Verification

The [catalog checks](../../control/quest-supply-audit.test.ts) run with `bun run test:progression`. Every quest needs an audit and valid source links. To promote a quest, register the project evidence folder and include its suite with representative item fallbacks. Keep matching lockstep and fresh 400 ms reports for each affected cohort, named lock-COHORT.json and live-COHORT.json. Both must pass, with a saved reload for each declared shortage case. The test checks the starting inventory, source, item, target and saved result. Review the bank fixture and actual provider effect alongside the receipt. The test cannot discover a missing requirement that was never declared.

A stocked completion, a simulated route alone or an expected block does not qualify a quest. The owner confirms hosted success before **Verified**. See the [quest tracker](quest-progress.md) and [Desert Treasure replays](../../control/bench/dt-lockstep.md).
