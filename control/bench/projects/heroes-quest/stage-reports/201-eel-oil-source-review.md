# Heroes’ Quest source review for #201

[Issue #201](https://github.com/notdiogenes/rs-sdk/issues/201) uses the [source selection](../suite.sources.json) with the existing [manifest](../suite.json). [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) and the [source inventory](../item-fallbacks.md) retain the original engineering and locations.

| Cohort | Inherited cases | Selected cases | What the plan retains |
| --- | ---: | ---: | --- |
| Port Sarim return | 22 | 22 | Carry the feather, withdraw it after loss, or return to the Fire Bird. Keep the separate partial and total-loss, refusal, travel and restart cases. |
| Eel Oil | 361 | 37 | Keep the clean control, all existing non-source cases, 23 selected item-source cases, and the four additional death-and-supply cases. The Canifis route and two herb-drop cases still need isolated fixture setup. |

The Eel Oil controller [tries two neighboring empty-vial piles on Entrana](../../../../tasks/quests/heroes-quest/eel-oil.ts) before buying from Jatix. The first pile represents normal ground pickup. The second represents the forced first-pile miss. Buying from Jatix after both misses requires a separate case. The controller can use a vial of water already held or banked, fill an empty vial, or buy a filled one. The 62 seaweed entries describe an optional glassmaking dependency and remain candidates.

## Offline evidence

The [queries](../evidence/201-eel-oil-source-queries.json) and [toolkit results](../evidence/201-eel-oil-source-screen.json) use the Port Sarim fixture entry at `(3048, 3234, 0)`. The candidate checkout was `8b2b611093e855b50b8b61a58502503a84f03302`. Its navigation, game content and pathfinder trees match the active checkpoint checkout at the time of the screen.

| Source | What the offline screen exercised | Pickup or route credit |
| --- | --- | --- |
| Empty vial 229, two Entrana piles | Routes to the nearby standing tile `(2808, 3342, 0)` use the Port Sarim ferry and Entrana gangplank. Both exact spawn tiles are flagged as blocked by the toolkit. | Pending normal pickup and route verification. |
| Seaweed 401, 56 spawn entries | Test the exact spawn tiles under the same Port Sarim transport capabilities. This checks the graph for those tiles. | Candidate inventory only. |

Run the toolkit and inspect the selected case plan from the repository root.

```sh
project=control/bench/projects/heroes-quest
python3 -B control/bench/script-project/main.py screen-sources "$project/evidence/201-eel-oil-source-queries.json"
python3 -B control/bench/script-project/main.py plan "$project/suite.json" eel-oil --seed 201
python3 -B control/bench/script-project/main.py plan "$project/suite.json" sarim-return --seed 201
```
