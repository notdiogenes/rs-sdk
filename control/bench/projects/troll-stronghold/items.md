# Troll Stronghold supply index

The [controller](../../../tasks/quests/troll-stronghold.ts) reads the journal and region before preparing a kit. The [registered prison pair](suite.json) and the [prior simulations](../../dt-lockstep.md) cover separate branches. Individual supply and combat cohorts remain pending.

| Checkpoint | Item and quantity | Source order and dependencies |
| --- | --- | --- |
| departure | Climbing boots (3105) ×1 | Worn slot 10, carried stock, bank, then Tenzing. If purchasing, obtain 12 coins (995) after other expenses. Check the safe surface before banking or buying. [Boots](../../../tasks/burthorpe-supplies.ts) · [Funds](../../../tasks/coin-supply.ts) |
| departure, dad, general | 20 meals before climbing, nine after Dad when the prison is locked and the key missing | Count stock and recheck after healing. The [food resolver](../../../tasks/food.ts) accepts lobster (379), cake (1891, 1893, 1895), trout (333), salmon (329), tuna (361), swordfish (373), shark (385), cooked meat (2142) and cooked chicken (2140). [Departure](../../../tasks/quests/troll-stronghold.ts) also credits bread (2309). Check the bank before merchants, bakery, ground or cooking. |
| departure, dad, general | Melee weapon ×1, body armour ×1 | Equip usable upgrades before buying. The [kit provider](../../../tasks/melee-kit.ts) checks Flynn for maces 1428, 1424 or 1420 and Wayne then Horvik for 1101. Protect the boot slot. The [controlled prison fixture](adapter.py) starts with 1333, 1101 and 3105. |
| departure, general | Prayer and optional potion | Restore and train Prayer before exposure. Crossing threshold 16, General entry 24 with reserve 5. The [pass](../../../tasks/quests/troll-stronghold-pass.ts) accepts one to four doses. [Prayer provider](../../../tasks/prayer-supply.ts) · [Controller](../../../tasks/quests/troll-stronghold.ts) |
| general | Prison key (3135) ×1 | Check prior entry and stock before fighting the General. Pick up the drop and verify the prison door consumes it. [Stronghold controller](../../../tasks/quests/troll-stronghold.ts) · [Door script](../../../../server/content/scripts/quests/quest_troll/scripts/quest_troll.rs2) |
| godric | Cell key (3136) ×1 | Check held key and accessible drops. At Thieving 30 or higher try sleeping Twig. Otherwise use combat, track Twig through the form change and verify the key before cell unlock. [Controller](../../../tasks/quests/troll-stronghold.ts) · [Earlier combat receipt](../../evidence/dt/troll-branches.json) |
| dunstan | No further kit after rescue | Recheck the journal after a death. Require one law talisman (1458), a one-point reward and saved completion. [Loss replay](test-reports/C01.md) · [Reward script](../../../../server/content/scripts/quests/quest_troll/scripts/quest_troll.rs2) |

## Route screen

The [recorded approaches](evidence/routes.json) cover the prison entrance to Twig’s hall and one historical key drop tile. Live combat, credited loot and the rescue require separate evidence. [Screen runner](../../script-project/screen-sources.ts)

```sh
python3 control/bench/script-project/main.py screen-sources control/bench/projects/troll-stronghold/queries.json
```
