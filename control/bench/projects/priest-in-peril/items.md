# Priest in Peril supply checks

The [controller](../../../tasks/quests/priest-in-peril.ts) owns the quest sequence. The [manifest](suite.json) names each representative and its current wiring. IDs come from the [object pack](../../../../server/content/pack/obj.pack). Earlier [lockstep checks](../../evidence/dt/east/README.md) record individual shortages and losses.

| Step | Item and minimum | Source and decision |
| --- | --- | --- |
| Briefing | 50 unnoted rune essence 1436 available, first 23 carried | Reconcile both stores through the [item providers](../../../tasks/item-providers.ts). Only a deficit calls for Rune Mysteries and mining. Do not count notes 1437 toward a hand-in. |
| Briefing and well | One bucket 1925 | Keep it during meal procurement. [Tool routes](../../../tasks/merlin-tools.ts) include the Catherby pickup at (2766, 3441), stores and alternate spawns. Reacquire a missing bucket before the well. |
| Briefing | Two edible meals | [Meal selection](../../../tasks/quest-meals.ts) protects the bucket. The isolated probes cover two banked sharks 385 or two cakes 1891. Funding uses coins 995 against the observed price. Verify the [purchase](../../evidence/dt/east/priest-food.json) and 23 unnoted essence before Roald. |
| Prison | One golden key 2944, then one iron key 2945 | Defeat monk 1046 and pick up the golden key. Exchange it at monument 3495. Recheck the unlock before seeking either key. |
| Coffin | One murky water 2953, then one blessed water 2954 | Use the bucket at well 3485, bring the water to Drezel 1048 and apply the blessed water at coffin 3480. Reconcile the cell door, water and coffin before repeating any step. |
| Mausoleum | Only the remaining unnoted essence, at most 27 per load | If no essence is carried, ask Drezel 1049 for the saved balance. Verify the [partial delivery](../../evidence/dt/east/priest-delivery.json) and [two replacements](../../evidence/dt/east/priest-loss.json). |
| Reward | One Wolfbane 2952 | The [reward procedure](../../../../server/content/scripts/quests/quest_priestperil/scripts/priestperil.rs2) grants Wolfbane and Prayer XP. Reload on the surface. A settled login must leave rewards unchanged. |

Remaining source cases include a single missing final essence with both stores empty, interrupted acquisition and contention. A banked replacement does not exercise mining.
