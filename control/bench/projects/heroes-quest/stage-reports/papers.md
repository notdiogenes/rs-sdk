# Trobert’s ID papers

The [clean replay](../evidence/papers-papers1.json#L1-L10) passed on [39057ca](https://github.com/notdiogenes/rs-sdk/commit/39057ca3da7dbd44565272a9da137ad5eff7e3fa). Black Arm advanced from J8 to J9 and [reloaded with one set of ID papers](../evidence/papers-papers1.json#L118-L121), item 1584.

[Campaign 193](../evidence/papers-papers1.json#L1-L10) · `clean` · seed `248063626327690` · Bun 1.3.14 · Bun Lite · revision 289 · 400 ms ticks · [32.309 seconds](../evidence/papers-papers1.json#L119)

## The passage inside the hideout

The [starting tile](../evidence/papers-papers1.json#L136-L145) was (2811, 3170), just inside [Grubor’s door](grubor.md). At tick 15 the controller sent a direct walk to (2812, 3173). At tick 18 it continued north and then west through the passage. The player spoke to Trobert at tick 22 from (2807, 3174). [Route and conversation](../evidence/papers-papers1.json#L142-L153)

The [controller](../../../../tasks/quests/heroes-quest/black-arm.ts#L30-L41) asks about the candlesticks and volunteers for the mission. [Trobert’s script](../../../../../server/content/scripts/quests/quest_hero/scripts/npcs/trobert.rs2#L13-L24) grants the papers. The [J9 handoff](../evidence/papers-papers1.json#L185-L187) named `trobert` as the source and `garv` as the next step at tick 48.

The [saved checkpoint](../evidence/papers-papers1.json#L118-L121) retained the papers, fire feather, cooked lava eel, 120 coins and all three pieces of black armour at (2805, 3175, 0), with 55 quest points and no open dialogue.

**Fresh gate 0/10.** This [single replay](../evidence/papers-papers1.json#L3-L10) covers the first issue of the papers. The [held, bank and spare cases](../black_arm_cases.py#L46-L61) use separate starting conditions. [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
