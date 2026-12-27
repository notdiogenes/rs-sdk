# Death Plateau supply index

The [controller](../../../tasks/quests/death-plateau.ts) checks stock before acquiring a shortage. The [manifest](suite.json) identifies the report and exchange cases. Additional supply, skill, fault and pair campaigns are pending. [Shared supply contract](../../../quest-dt-supplies.json)

| Checkpoint | Item and quantity | Source order and dependencies |
| --- | --- | --- |
| supplies | 10 trout (333) | Count cooked then raw (335), check the bank and only then fish and cook. Train Cooking to 15 for a cooked deficit and Fishing to 20 if raw stock is also short. [Map kit](../../../tasks/quests/death-plateau.ts) · [River fishing](../../../tasks/river-fishing.ts) |
| supplies | Fly fishing rod (309) ×1 and feathers (314) | A fishing deficit needs one rod and a forecast of three feathers per missing fish. Check inventory and bank first. Only acquire missing tackle. [Planner](../../../../sdk/supply-planning.ts) · [Tackle](../../../tasks/fishing-tackle.ts) · [Resolver](../../../tasks/supply-requirements.ts) |
| supplies | Bread (2309) ×10 | Preserve trout during the bread order. The [bread resolver](../../../tasks/bread.ts) checks stock, then Baker, bakery stall, Watchman, other merchants, ground, oven, drops and Kamen according to eligibility. |
| supplies | Iron bar (2351) ×1 | Skip if spiked boots are available. Reconcile banked bars and iron ore (440), Smithing 15, mining tools and impure smelts before rechecking. [Supply resolver](../../../tasks/supply-requirements.ts) · [Smelting](../../../tasks/smithing-iron.ts) |
| supplies, equipment | Coins (995) | The opening withdrawal reserves 3450 for wagering and allows 20 for a rod, 10 for ale and 50 for the premade drink as needed. Recount before Harold and obtain 1000 if short. [Purse and wager](../../../tasks/quests/death-plateau.ts) · [Funding](../../../tasks/coin-supply.ts) |
| path | Certificate (3114) ×1 | After issuance check inventory and bank. Denulth can restore the certificate only before Dunstan takes it. [Denulth](../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2) |
| path | Climbing boots (3105) ×1, then spiked boots (3107) ×1 | Check carried, stored and worn boots. Tenzing replaces missing climbing boots after Dunstan takes the certificate. Dunstan consumes one iron bar and the climbing boots. Tenzing takes spiked boots with ten bread and ten trout. [Sherpa](../../../../server/content/scripts/quests/quest_death/scripts/death_sherpa.rs2) · [Smith](../../../../server/content/scripts/quests/quest_death/scripts/death_smithy.rs2) |
| equipment | Asgarnian ale (1905) and Premade Blurberry Special (2028) | One of each for their respective stages. Check bank before Tostig or the Grand Tree bar. Verify the special leaves the pack. [Drink providers](../../../tasks/burthorpe-supplies.ts) · [Dialogue](../../../tasks/quests/death-plateau.ts) |
| equipment | IOU (3103) ×1 and combination (3102) ×1 | Obtain Harold’s IOU through wagers, read it to get the combination. If lost, check bank before reclaiming the outstanding item. [Harold](../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2) · [Read IOU](../../../../server/content/scripts/quests/quest_death/scripts/quest_death.rs2) |
| equipment | Stone balls 3110, 3111, 3109, 3112, 3113 ×1 each | Keep correctly placed pieces. Use carried pieces before pickup at the designated spawn. Misplaced or missing pieces and contention need separate live checks. [Puzzle](../../../tasks/quests/death-plateau.ts) |
| report | Secret way map (3104) and combination (3102) | One each unless already submitted. Replace only the requested document from the bank before returning to Tenzing or Harold. Verify both gone, one steel claws (3097), Attack experience, one point and reload. [Report adapter](adapter.py) · [Previous loss simulations](../../dt-lockstep.md) |

## Route screen

The [recorded approaches](evidence/routes.json) cover the bank, certificate, boots, map and combination. The screen tests navigation to the listed tile. It does not exercise dialogue, handover, inventory or persistence. [Screen runner](../../script-project/screen-sources.ts)

```sh
python3 control/bench/script-project/main.py screen-sources control/bench/projects/death-plateau/queries.json
```
