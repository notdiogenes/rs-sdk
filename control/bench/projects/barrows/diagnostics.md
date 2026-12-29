# Barrows diagnostic results

The [suite](suite.json) exercises one checkpoint, an adjacent pair or a complete launch in a disposable world. [Receipts](diagnostics.json) record seeds, observed ticks, reload results and exact candidate and harness checksums. The local working tree was based on [5e3e2e6d](https://github.com/notdiogenes/rs-sdk/commit/5e3e2e6d930d7f61fa32d22e001f0b7d5b13959b). A trailing blank line was removed from the adapter after these runs. All six checks were filtered. **Fresh qualification passes remain zero.** [Issue #238](https://github.com/notdiogenes/rs-sdk/issues/238) tracks remaining cases.

## Preparation

The [three supply cases](adapter.py) start with a knife, worn gear, 43 Prayer and 25 Magic. Each tests a different way to assemble the [expedition kit](README.md#preparation-and-resupply). The saved inventory retained one spade, nine four-dose bottles, seven sharks and return runes. The bank retained the knife. All used lockstep with campaign seed 1752395689.

| Case | Source observed | Kit ready | Reload |
| --- | --- | --- | --- |
| `bank-spade` | With no spade carried, withdraw the banked spade at tick 11 | 28 | Pass |
| `missing-spade` | With no stock, pick up item 952 at (3120,3359) on tick 231 | 418 | Pass |
| `partial-potions` | With only three-dose bottles in stock, combine nine times through tick 32 | 52 | Pass |

## Tunnels

The lockstep `tunnels` control began with five crypt credits at the northeast ladder. The [controller](../../../tasks/barrows/tunnels.ts) defeated Guthan, reached 1,012 potential and solved the puzzle at tick 367. The chest paid 70 death runes, 1,038 coins and 114 bolt racks at tick 417. The [server](../../../../server/content/scripts/minigames/game_barrows/scripts/barrows_chest.rs2) clears level and count credits when it awards loot. The [reload check](adapter.py) found the six flags, collapse state and matching inventory.

## Banking and repeat preparation

A seeded 400 ms `bank` replay started in the final passage with the puzzle solved and full credit. The [controller](../../../tasks/barrows/preparation.ts) banked 157 death runes, 40 blood runes, 656 coins and 74 bolt racks by tick 89. The [reopened bank](../../barrows-check.ts) held 3,156 coins including the initial 2,500.

The lockstep `bank--prepare` control tested whether assembling a new kit disturbs rewards. The same invocation recorded the deposit at tick 267 and the next kit at tick 280. Reload retained the kit and bank balances of 535 mind runes, 112 chaos runes, 43 blood runes and 3,602 coins. Both bank cases exercise a new chest search from the final passage. Their seeded credits do not establish earlier combat or puzzle handling.

## Full-cycle timing regression

The separate [two-launch diagnostic](../../barrows.py) used world seed 1752395689, 43 Prayer, 25 Magic, no spade and only three-dose prayer potions. The [earlier control and candidate receipts](https://github.com/notdiogenes/rs-sdk/issues/238) record both runs. In five earlier cycles all 19 protection activations dispatched on the same tick as a dose timed out. The [change](../../../tasks/barrows/combat.ts) waits one tick when protection is pending. Both subsequent chests reached six brothers and 1,012 potential. All 14 activations succeeded, including six one tick after a dose. Neither cycle restocked. Rolls and timing vary, so these results describe the recorded runs only. [Regression test](../../../tasks/barrows/combat.test.ts)
