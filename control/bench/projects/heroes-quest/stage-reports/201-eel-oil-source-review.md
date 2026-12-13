# Heroes’ Quest source review for #201

[Issue #201](https://github.com/notdiogenes/rs-sdk/issues/201) uses the [source selection](../suite.sources.json) with the existing [manifest](../suite.json). [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) and the [source inventory](../item-fallbacks.md) retain the original engineering and locations.

The [Eel Oil stage report](eel-oil.md) records the later campaign and repair replays. The position-seeded Telekinetic Grab probe confirmed both exact Entrana pickups. The normal-controller cases separately verified first-pile retry with the Port Sarim ferry return and switching to the second pile. The Canifis oil, druid herb and man herb fixtures ran in the 37-case campaign.

| Cohort | Inherited cases | Selected cases | What the plan retains |
| --- | ---: | ---: | --- |
| Port Sarim return | 22 | 22 | Carry the feather, withdraw it after loss, or return to the Fire Bird. Keep the separate partial and total-loss, refusal, travel and restart cases. |
| Eel Oil | 361 | 37 | Keep the clean control, all existing non-source cases, 23 selected item-source cases, and the four additional death-and-supply cases. |

The Eel Oil controller [tries two neighboring empty-vial piles on Entrana](../../../../tasks/quests/heroes-quest/eel-oil.ts) before buying from Jatix. The first pile represents ground pickup with a transient pickup miss. The second represents the forced first-pile miss. Buying from Jatix after both misses requires a separate case. The controller can use a vial of water already held or banked, fill an empty vial, or buy a filled one. The 62 seaweed entries describe an optional glassmaking dependency and remain candidates.

## Offline evidence

The [queries](../evidence/201-eel-oil-source-queries.json) and [toolkit results](../evidence/201-eel-oil-source-screen.json) use the Port Sarim fixture entry at `(3048, 3234, 0)`. The candidate checkout was `8b2b611093e855b50b8b61a58502503a84f03302`. Its navigation, game content and pathfinder trees match the active checkpoint checkout at the time of the screen.

| Source | What the offline screen exercised | Pickup or route credit |
| --- | --- | --- |
| Empty vial 229, two Entrana piles | Routes to the nearby standing tile `(2808, 3342, 0)` use the Port Sarim ferry and Entrana gangplank. Both exact spawn tiles are flagged as blocked by the toolkit. The [local client](../../../../../server/webclient/src/bot/reach.ts) requires an exact tile for a ground pickup. | See the two failed normal-controller replays below. |
| Seaweed 401, 56 spawn entries | The exact tiles yielded 38 offline routes, 9 graph misses and 9 blocked tiles. | Candidate inventory only. |

## Initial normal-controller replays

Both single-fixture replays ran at 400 ms from the Port Sarim stage seed with an empty bank and no vial. The controller reached `(2808, 3344, 0)` and reported arrival for both target tiles within a two-tile travel tolerance. Neither replay dispatched a ground pickup. Both returned and purchased one vial from Jatix for two coins. No teleport or position-seeded pickup diagnostic was run.

| Fixture and seed | Observed result | Qualification |
| --- | --- | --- |
| [First pile, transient pickup miss](../evidence/eel-oil-201-vial-pickup.json) · `176907948963653` | Bought a vial at tick 946, filled it, mixed the unfinished potion, and observed one blamish oil and the `eel-rod` handoff at tick 1253. The verifier failed before checkpoint reload with a missing expected event. The audit contains no ground pickup or injection event for the selected pile. | 🔴 Failed · Zero fresh passes |
| [Switch after first pile is unavailable](../evidence/eel-oil-201-vial-switch.json) · `75590121127293` | Bought a vial at tick 944. At tick 1129 the controller stopped on an unconfirmed White Wolf Mountain glider landing while traveling to the fountain. No oil handoff or reload was verified. | 🔴 Failed · Zero fresh passes |

The initial replays tracked the glider-to-fountain transition as a separate travel failure. See the [verified glider replay](eel-oil.md#verified-glider-replay) for the follow-up result.

Run the toolkit and inspect the selected case plan from the repository root.

```sh
project=control/bench/projects/heroes-quest
python3 -B control/bench/script-project/main.py screen-sources "$project/evidence/201-eel-oil-source-queries.json"
python3 -B control/bench/script-project/main.py plan "$project/suite.json" eel-oil --seed 201
python3 -B control/bench/script-project/main.py plan "$project/suite.json" sarim-return --seed 201
```
