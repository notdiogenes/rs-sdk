# Grubor’s password and entry

The [clean replay](../evidence/grubor-grubor1.json#L1-L10) passed on [39057ca](https://github.com/notdiogenes/rs-sdk/commit/39057ca3da7dbd44565272a9da137ad5eff7e3fa). Black Arm advanced from J7 to J8 and [reloaded inside the hideout](../evidence/grubor-grubor1.json#L218-L221) at (2811, 3170, 0).

[Campaign 193](../evidence/grubor-grubor1.json#L1-L10) · `clean` · seed `280468518914361` · Bun 1.3.14 · Bun Lite · revision 289 · 400 ms ticks · [29.138 seconds](../evidence/grubor-grubor1.json#L219)

## Two interactions with door 2626

From the [outside tile](black-arm-outbound.md) at (2810, 3170), Black Arm clicked door 2626 at tick 17 and picked option 2 at tick 21. [The action trace](../evidence/grubor-grubor1.json#L236-L253) records the option number. [Grubor’s dialogue](../../../../../server/content/scripts/quests/quest_hero/scripts/npcs/grubor.rs2#L22-L29) gives its text as “Four leaved clover.” and unlocks the door.

At tick 35 the player was still outside. The second click crossed the threshold to (2811, 3170) at tick 37. The controller verified the journal and handed off to `papers` at tick 41. [Crossing and handoff](../evidence/grubor-grubor1.json#L265-L275) · [Entry checks](../black_arm_solo.py#L99-L120)

The [saved checkpoint](../evidence/grubor-grubor1.json#L218-L221) retained J8, 55 quest points, 120 coins, the fire feather, cooked lava eel and three pieces of plain black armour. The [arrival replay](../evidence/black-arm-outbound-arrive1.json#L297-L300) used a separate save with 90 coins.

**Fresh gate 0/10.** The [replay result](../evidence/grubor-grubor1.json#L3-L9) covers a clean start outside the locked door. [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)
