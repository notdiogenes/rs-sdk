# Underground Pass local bench

Base checkout `b26b2909b72a5f945753c3e1bc0335ea79e66fec`, game revision 289, Bun 1.3.14, Bun Lite backend, and the default 400 ms game tick. The [quest entry point](../tasks/quests/underground-pass.ts) uses the normal controller and completion wrapper.

```bash
RS_ACTIVITY_AUDIT=1 bun --env-file=bots/<account>/bot.env control/tasks/quests/underground-pass.ts
```

The server checks Biohazard and 25 Ranged. This route also checks 50 Thieving for the two rat-pit gates and uses a melee loadout with 40 Attack, Strength, Defence, and Hitpoints before cave entry. The combat levels are script requirements. [Start dialogue](../../server/content/scripts/areas/area_ardougne_east/scripts/king_lathas.rs2) · [Gate RuneScript](../../server/content/scripts/quests/quest_upass/scripts/quest_upass.rs2) · [Loadout](../tasks/quests/underground-pass-supplies.ts)

## Observations during development

[Fixture and handoff evidence](underground-pass-validation.json) records starting snapshots, observed item and movement effects, and outcomes from the controller audit.

| Fixture | Starting evidence | Observed result |
| --- | --- | --- |
| Stocked, untouched journal | East Ardougne (2584, 3294, plane 0), 85 HP, 80 Attack, Strength, Defence, and Agility, 70 Ranged, 65 Thieving, 60 Prayer. Equipped rune scimitar, full helm, platebody, and platelegs. Carried shortbow, 30 bronze arrows, 3 ropes, spade, tinderbox, bucket, and 12 sharks. | King and Koftik dialogue, city gate, cave entry, rockslides, lit arrow and drawbridge landing, plank pickup, rope swing, grid fall and climb retries, and portcullis crossing observed across resumed attempts. The run died during repeated orb-to-furnace trips. The route now carries the orbs together and checks health before the longer corridor legs. |
| Orb chamber checkpoint | Portcullis landing (2464, 9676, plane 0), drawbridge complete, 90 HP, 16 sharks, plank and tools. | Verified collection of all four orbs and the plank crossing near the northern orb. Resumed at the furnace after adding the pause between burns, consumed the remaining three orbs, and reached the first-well landing (2423, 9660, plane 0) at tick 446. |
| First well checkpoint | (2423, 9660, plane 0), first well descended, 90 HP, 85 Attack, Strength, Defence, and Agility, 70 Ranged and Thieving, 65 Prayer, rune melee gear and sharks. | Verified cell lock, spade tunnel, rat-pit ledge, both gates, pipe landing, railing, boulder, horn, paladin-corridor entry, all three crest pickups, each offering, and the cavern-door landing across resumed attempts. |
| Lower-cavern checkpoint | (2173, 4725, plane 1), cavern entered, 90 HP and the same trained melee profile as the first-well checkpoint. | Verified Nilhoof, cat pickup and return, doll from the chest, the witch’s door on exit, dwarf brew, the tomb’s ashes, and Kalrag’s defeat. A resumed run read the blood entry outside the spider fight area and recovered the dove skeleton from the Soulless cage. A separate resume applied the skeleton to the doll. The three demons were defeated. A full backpack blocked Holthion’s drop pickup, so subsequent handoffs reserve inventory slots before dispatch. |
| Full-backpack shadow checkpoint | (2133, 4553, plane 1), three doll contributions, two demon amulets and 28 occupied slots. | The resumed script moved away from Holthion to read the journal, ate a shark to free a slot, collected the amulet, opened the shadow chest and applied the liquid to the doll. It acquired the robes, earned the staff and runes, and completed the journal at Lathas with five quest points awarded (4 to 9), a closed reward interface, no dialogue, and exit code 0. The resumed checkpoint run took 227 seconds. |
| Final encounter checkpoint | (2145, 4647, plane 1), complete doll with the four contributions seeded, two Zamorak robe pieces worn, 90 HP, and eight sharks. | Iban’s staff and runes observed at the escape landing (2482, 9607, plane 0). Koftik brought the player back to the entrance. The journal completed at Lathas with five quest points awarded (4 to 9) and exit code 0. Rerunning the completed account also returned exit code 0 with nine quest points, no modal, and no open dialogue. |
| Empty bank and backpack | East Ardougne (2616, 3334, plane 0), untouched journal, trained melee profile, empty bank, backpack and equipment, zero coins. | The script checked bank supplies, earned the coins, and bought a shortbow, 15 bronze arrows, and two ropes. It stopped after the first tinderbox shop timed out. The updated route retries different shopkeepers and includes the Catherby and Lumbridge stores. The saved-account replay bought three ropes and the tinderbox. |

The full-backpack and final-encounter replays were checkpoint completions (1/1 each for the successful resumed attempts). The completed-account repeat exited cleanly (1/1). The first stocked start has no uninterrupted completion (0/1). A second stocked run started from an untouched journal and reached the trap grid in the same invocation. A completed empty-bank run is pending. Fleet Desk registration is pending under the [quest guidance](../../docs/agents/quest-development.md#close-out-verification).

## Checks

- `bun test control/tasks/quests` returned 102 passes.
- `bun run check` passed both type checks and reported 767 passes and one failure. The sandbox denied the Unix socket listener in the [Fleet Desk web restart test](../dashboard-audit.test.ts#L55-L68) with `EPERM`.
