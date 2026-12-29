# Barrows

[Tracking issue #238](https://github.com/notdiogenes/rs-sdk/issues/238) holds the current assignment and dated status. [Main](https://github.com/notdiogenes/rs-sdk/tree/main/control/bench/projects/barrows) carries the project. [fcabfee6](https://github.com/notdiogenes/rs-sdk/commit/fcabfee67d5ef7d14ac7a636b2c5111e0f891a67) introduced the activity. See the [controller](../../../tasks/barrows.ts), [suite](suite.json), [fixtures](adapter.py), [event checks](effects.py), [diagnostic results](diagnostics.md) and [earlier diagnostics](../../barrows.md).

For the expanded local checks, see [recovery and browser behavior](recovery.md), [scenario reports](test-reports/README.md), [individual runs](recovery-results.json) and [open coverage](applicability.md).

## Local replay

From the repository root, use a [prepared engine](../../../../docs/agents/lockstep.md) and a fresh output directory for each invocation.

```sh
python3 -B control/bench/script-project/main.py list control/bench/projects/barrows/suite.json
python3 -B control/bench/script-project/main.py run control/bench/projects/barrows/suite.json prepare ../barrows-tool --engine . --lockstep --case bank-spade --seed 1752395689
python3 -B control/bench/script-project/main.py run control/bench/projects/barrows/suite.json bank--prepare ../barrows-repeat --engine . --lockstep --case clean --seed 1752395689
python3 -B control/bench/barrows.py ../barrows-two --runs 2 --minimum-skills --missing-spade --partial-potions --seed 1752395689
```

The script-project seed selects a fixture seed. The two-cycle [runner](../../barrows.py) passes its seed to the world directly. Both use the normal entry point. Run one world at a time. A seeded or filtered pass earns no activity qualification. Use a fresh full `--realtime` campaign after all scenario decisions and recovery cases have been reviewed. [Qualification rules](../../../../docs/agents/script-project.md)

## Checkpoint boundaries

| Checkpoint | Initial state and required evidence |
| --- | --- |
| `prepare` | Start at Varrock East Bank. Confirm the expedition kit before travel and after reload. The separate shortage cases require the source action and the resulting item count. |
| `crypts` | Start with the kit at the mounds. Verify each personal credit and enter the correct ladder room with only the tunnel brother left. |
| `tunnels` | Start in the northeast room with five saved credits. Observe Guthan, full potential, the puzzle, the final crossing and a single chest gain. The [chest script](../../../../server/content/scripts/minigames/game_barrows/scripts/barrows_chest.rs2) immediately clears levels and count. On reload, check the six bits, collapse flag and inventory. |
| `bank` | Start on the last passage with the puzzle solved and all credits. Search the chest in this invocation to establish provenance, teleport out, verify the reset and deposit the exact gains. Reopen the bank after reload. |

Adjacent pairs run in one controller invocation from the first checkpoint's fixture. The loopback-only `bank--prepare` case also prepares the next kit after banking. The [managed runner](../../../dashboard-plan-runner.ts) launches one chest per cycle. The `end-to-end` case starts with preparation and requires all four handoffs. Late-entry fixtures use the observed seed 1752395689 [run](https://github.com/notdiogenes/rs-sdk/issues/238) and the [server bit layout](../../../../server/content/scripts/minigames/game_barrows/scripts/barrows.rs2). They earn credit only for effects exercised after entry.

## Preparation and resupply

Check [Priest in Peril](../priest-in-peril/suite.json), 43 Prayer, 25 Magic and the standard spellbook before departure. The [quest and skill providers](../../../tasks/barrows/preparation.ts) can run before the loadout is assembled. The [local fixtures](../../barrows.py) start with the quest complete and 99 Attack, Strength, Defence and Hitpoints.

| Per departure | Inventory and fallback |
| --- | --- |
| 1 spade (952) | Keep a carried spade or withdraw one. If both stocks are empty, try [Draynor Manor then Falador](../../../tasks/barrows-supplies.ts) at (3120,3359,0) and (2981,3369,0). Check the exact tile, item ID and inventory gain. |
| 9 Prayer potions (4) (2434) | [Count 36 doses](../../../tasks/barrows-supplies.ts) including three-, two- and one-dose bottles (139, 141, 143). Brew any shortfall, then combine partial bottles without losing doses. |
| 7 meals total | The [fixture](../../barrows.py) uses sharks (385). The [meal policy](../../../combat-food-policy.ts) also counts 391, 397, 373, 379, 329, 361, 333, 1891, 1893, 1895, 2142, 2140, 315 and 2309. The [food provider](../../../tasks/food.ts) has its own narrower acquisition list. |
| 1 Varrock Teleport | Reserve [3 air (556), 1 fire (554) and 1 law (563)](../../../../sdk/navgrid/teleports.ts). [Aubury and Betty](../../../tasks/rune-supply.ts) sell elemental runes. The [law fallback](../../../tasks/barrows-supplies.ts) targets a Wizard near (3111,3166). |
| Worn gear | The [preferred kit](../../../tasks/barrows-supplies.ts) has one each of whip 4151, rune full helm 1163, platebody 1127, kiteshield 1201 and platelegs 1079. The [shared kit](../../../tasks/melee-kit.ts) can buy a mace (1428, 1424 or 1420) and iron chainbody (1101). The [fixture](../../barrows.py) also wears amulet 1725 and starts with knife 946. |

Leave eight slots free for a possible [Wolfbane replacement](../../../../server/content/scripts/areas/area_mausoleum/scripts/drezel.rs2) (2952) and [seven chest rolls](../../../../server/content/scripts/minigames/game_barrows/scripts/barrows_chest.rs2). On a [restock or new cycle](../../../tasks/barrows.ts), recount remaining stock, replenish the escape runes and retain the spade. [Banking](../../../tasks/barrows/preparation.ts) checks the inventory loss and bank gain for each chest reward.

### Conditional inputs and evidence

[Brewing](../../../tasks/barrows-supplies.ts) needs 38 Herblore and one unfinished ranarr potion (99) plus one snape grass (231) per three doses. A missing 99 costs one ranarr weed (257) and one vial of water (227). Identify herb 207 from a Man, buy water vials from Aemad or Kortan and collect grass near (2907,3295) as needed. [Purchases](../../../tasks/item-providers.ts) use coins (995) at the quoted price. The [source index](suite.json) lists conditional ingredients for [cooking](../../../tasks/food-cooking.ts) and [cake baking](../../../tasks/food-cake.ts) separately.

The [supply cases](test-reports/I02.md) exercise a stored spade, an empty bank, a forced switch to Falador, mixed potions, a three-dose deficit using banked ingredients, a stored whip and two elemental rune purchases. The [recovery cases](test-reports/C01.md) also test a lost spade, retained items, full kit loss and repeated death. The [fixture](adapter.py) includes Dragon Slayer to permit re-equipping the rune platebody. Raw ingredients, training, weaker gear, missing food and the law rune route remain open. [Simulation history](../../barrows.md) is separate from [activity qualification](../../../../docs/agents/lockstep.md#choose-the-clock).
