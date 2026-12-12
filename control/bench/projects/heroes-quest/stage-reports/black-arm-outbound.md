# Black Arm arrival at Brimhaven

The [J7 shore replay](../evidence/black-arm-outbound-arrive1.json#L1-L10) passed on [39057ca](https://github.com/notdiogenes/rs-sdk/commit/39057ca3da7dbd44565272a9da137ad5eff7e3fa). Black Arm reached Grubor’s courtyard with all 90 coins and left door 2626 for the [Grubor stage](grubor.md). [Walk and handoff](../evidence/black-arm-outbound-arrive1.json#L361-L374) · [Saved checkpoint](../evidence/black-arm-outbound-arrive1.json#L297-L300)

## Q01 · Resume after disembarking

[Campaign 193](../evidence/black-arm-outbound-arrive1.json#L1-L10) · `brimhaven-ashore` · seed `228487030045813` · Bun 1.3.14 · Bun Lite · revision 289 · 400 ms ticks · [38.94 seconds](../evidence/black-arm-outbound-arrive1.json#L298)

The [earlier two-player run](../evidence/end-to-end-full2.json#L6627-L6652) tried to walk to (2811, 3170). The walker clicked door 2626 at tick 3753, retried from (2810, 3170) and stopped at tick 3874. The [door script](../../../../../server/content/scripts/quests/quest_hero/scripts/locs/brimhaven_blackarm_hq.rs2) starts Grubor’s dialogue before J8. The [revised route](../../../../tasks/quests/heroes-quest/black-arm-rooms.ts#L52-L74) stops at (2807, 3167) and sends the final walk directly to the outside tile.

The [replay started ashore](../evidence/black-arm-outbound-arrive1.json#L107-L108) at (2772, 3234, 0). At tick 59 the player walked from (2807, 3167) toward (2810, 3170). The journal opened from that tile at tick 62. At tick 66 the controller handed off to `grubor` with J7 unchanged. [Movement and journal](../evidence/black-arm-outbound-arrive1.json#L361-L374) · [J7 evidence](../evidence/black-arm-outbound-arrive1.json#L55-L56)

The [verifier](../gang_solo.py#L208-L244) checked that the shore restart spent no fare and issued no interaction with door 2626. The [reload](../evidence/black-arm-outbound-arrive1.json#L297-L300) retained J7, 55 quest points, 90 coins, the fire feather, cooked lava eel, plain black armour, shield and ice gloves. The dialogue and modal were closed.

**Fresh gate 0/10.** This [single Q01 replay](../evidence/black-arm-outbound-arrive1.json#L3-L10) starts after the sea crossing. The mainland departure and the alternate Port Sarim crossing remain separate checks. [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results) · [Sailing routes](../../../../tasks/quests/heroes-quest/gang-travel.ts#L24-L33)
