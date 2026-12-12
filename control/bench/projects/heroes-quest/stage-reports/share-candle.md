# Give Phoenix one candlestick

Black Arm must leave the treasure room and mansion with two candlesticks, give the named Phoenix partner exactly one, and reload both saves with one each. [The clean replay passed](../evidence/share-candle-gift1.json#L1-L17) on [dcf0a65](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935). **Fresh gate 0/10.** [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## Clean exchange

[Campaign 193](../evidence/share-candle-gift1.json#L1-L9) · `clean` · seed `280468518914361` · 68.662 seconds · Bun 1.3.14 · Bun Lite · revision 289 · 400 ms ticks · [Clean report](../test-reports/clean.md#black-arm-candlestick-transfer)

The [fixture](../gang_cases.py) started Black Arm at the chest (2766, 3198, 0) with J12, both candles and Grip’s keyring. Phoenix started at the side-room window (2780, 3198, 0) with J5 and no candle. The two controllers had to meet outside and confirm the gift on both trade screens. [Starting saves and expected balances](../evidence/share-candle-gift1.json#L6-L20) · [Trade checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes_partner.py#L122-L177)

### Door crossings

The [treasure door](../../../../../server/content/scripts/quests/quest_hero/scripts/locs/brimhaven_scarface_mansion.rs2#L53-L72) requires the player on the door tile to exit. The [Black Arm trace](../evidence/share-candle-gift1.json#L43-L76) records these two confirmed crossings on life 1.

| Door | Open from tile · tick | Landing · tick |
| --- | --- | --- |
| [Treasure room 2621](../evidence/share-candle-gift1.json#L43-L48) | (2764, 3197, 0) · 35 | (2763, 3197, 0) · 37 |
| [Mansion 2627](../evidence/share-candle-gift1.json#L73-L76) | (2774, 3188, 0) · 58 | (2774, 3187, 0) · 60 |

The [approach to 2627](../evidence/share-candle-gift1.json#L63-L76) also dispatched Open at ticks 48 and 55. The player was already outside at tick 55 and back inside at tick 58. The final exit succeeded. The [later exit check](https://github.com/notdiogenes/rs-sdk/blob/632597a6c746a2a4c2a034a698da01f242d30057/control/bench/projects/heroes-quest/heroes_partner.py#L178-L222) rechecked both departure tiles, both landings, two candles and one keyring against this local trace. This offline check adds zero fresh passes.

### Transfer and reload

Client ticks are local to each account. Black Arm offered one candle at tick 114. Both clients confirmed the offer and the final trade. [Offer and accepts](../evidence/share-candle-gift1.json#L88-L99) · [Both balances](../evidence/share-candle-gift1.json#L10-L17)

| Account | Request | Confirmation | Candle count · tick | Next step · tick | Saved position |
| --- | --- | --- | --- | --- | --- |
| Black Arm · J12 | 112 | 118 | 2 → 1 · 122 | `black-arm-return` · 127 | (2784, 3185, 0) |
| Phoenix · J5 | 97 | 104 | 0 → 1 · 108 | `phoenix-return` · 113 | (2785, 3185, 0) |

[Both saves](../evidence/share-candle-gift1.json#L16-L21) reloaded with one candlestick and 30 coins each. The [inventory and equipment checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes_partner.py#L91-L114) preserved each fire feather and cooked eel. Black Arm retained the keyring and black armour. Phoenix retained the miscellaneous key, eight meals and 55 of each rune (556 and 558). [Starting supplies](../gang_cases.py) · [Reload checks](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/control/bench/projects/heroes-quest/heroes_partner.py#L288-L300)

The [bank recovery replay](chest.md) used a different save. The [outside restart and remaining variants](../suite.json) still require qualification.
