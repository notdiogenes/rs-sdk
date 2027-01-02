# Fleet Desk progression coverage

Generated with `bun control/dashboard-progression-coverage.ts > docs/fleet-progression-coverage.md`.

173 registered activities, 167 selectable and 6 outside the plan catalog. 474 selectable activity and finish combinations.

Every selectable activity uses the same [objectives](../control/progression-spec.ts), [readings](../control/dashboard-progress.js) and [history](../control/dashboard-milestones.ts). The dependency column includes transitive catalog requirements. Saved user requirements and conditional routes are resolved per plan. Current work can change without changing the objective. Confirmed finishes stay at 100% across cycles. Supplies count as goals only for explicit targets.

35 quests report phases. 32 scripts call a detail reader directly. The other 3 use status and phase reporting. 203 [journal markers](../control/quest-progress.ts) are checked against the server sources. Marker counts describe supported evidence, not a stage total. A script can skip a page, follow a different branch, or finish before the next read. Only observed markers are credited. Start and completion use quest status. Older retained reads can recover only the text in their recorded tail. The [coverage test](../control/dashboard-progression.test.ts) checks the catalog and source mappings, not a live playthrough of every route.

| Finish | Measurement | Activities |
| --- | --- | ---: |
| complete | completion | 36 |
| level | skill | 127 |
| melee-levels | skills | 3 |
| bank-stock | stock | 53 |
| minutes | time | 123 |
| essence-exhausted | depletion | 3 |
| alch-supplies-exhausted | depletion | 1 |
| shark-stock-low | depletion | 5 |
| forever | open | 123 |

## Quest routes

Stage numbers refer to the planned objectives below. The highlighted stage is the next objective after the latest confirmed progress. A gap in the journal stays unconfirmed. The active script action can change while that objective stays the same. Independent parts share one stage. Branches and optional discoveries only receive credit when observed.

| Quest | Stages | Planned objectives |
| --- | ---: | --- |
| Lost City | 5 | Start the quest → Find the leprechaun → Defeat the tree spirit → Craft a Dramen staff → Enter Zanaris with the Dramen staff |
| Heroes’ Quest | 3 | Start the quest → Complete the three guild trials → Return to Achietties at the Heroes’ Guild |
| Dragon Slayer | 7 | Start the quest → Accept Oziach’s challenge → Recover the three map pieces → Buy the ship → Repair the ship → Recruit Captain Ned → Defeat Elvarg |
| Sheep Shearer | 2 | Start the quest → Deliver 20 balls of wool to Fred |
| Romeo & Juliet | 7 | Start the quest → Find Juliet → Deliver Juliet’s message → Consult Father Lawrence → Consult the Apothecary → Deliver the potion to Juliet → Tell Romeo what happened to Juliet |
| Vampire Slayer | 4 | Start the quest → Speak to Dr Harlow → Get Dr Harlow’s advice → Defeat Count Draynor |
| Ernest the Chicken | 3 | Start the quest → Learn what happened to Ernest → Return the machine parts to Dr Oddenstein |
| Goblin Diplomacy | 4 | Start the quest → Show the generals orange armour → Show the generals blue armour → Show the generals the original brown armour |
| Druidic Ritual | 4 | Start the quest → Learn the ritual from Sanfew → Deliver the enchanted meats → Report back to Kaqemeex |
| Dwarf Cannon | 9 | Start the quest → Repair the railings → Investigate the watchtower → Report to the Commander → Locate the goblin base → Rescue the dwarf child → Fix the multicannon → Find Nulodion → Return the mould and notes to the Commander |
| Witch’s House | 4 | Start the quest → Solve the garden door → Defeat the shapeshifter → Return the ball to the boy |
| Black Knight’s Fortress | 5 | Start the quest → Infiltrate the fortress → Discover the potion’s weakness → Sabotage the potion → Report to Sir Amik Varze |
| Doric’s Quest | 2 | Start the quest → Bring the clay and ore to Doric |
| Cook’s Assistant | 2 | Start the quest → Deliver the cake ingredients to the Cook |
| The Restless Ghost | 5 | Start the quest → Find Father Urhney → Learn why the ghost cannot rest → Find the missing skull → Return the skull to the ghost’s coffin |
| Imp Catcher | 2 | Start the quest → Return the four beads to Wizard Mizgog |
| Rune Mysteries | 6 | Start the quest → Deliver the talisman to Sedridor → Accept the research package → Deliver the package to Aubury → Receive Aubury’s notes → Return the research notes to Sedridor |
| Witch’s Potion | 3 | Start the quest → Deliver the ingredients to Hetty → Drink from Hetty’s cauldron |
| Demon Slayer | 4 | Start the quest → Learn about the three keys → Recover Silverlight → Defeat Delrith with Silverlight |
| The Knight’s Sword | 7 | Start the quest → Ask Reldo about the Imcando dwarves → Gain Thurgo’s trust → Learn about the portrait → Show Thurgo the portrait → Have Thurgo forge the replica → Return the replica sword to the Squire |
| Pirate’s Treasure | 8 | Start the quest → Join the banana plantation → Conceal the rum → Arrange the shipment → Join Wydin’s store → Deliver the rum to Redbeard Frank → Open the Blue Moon Inn chest → Dig up the pirate’s treasure |
| Prince Ali Rescue | 6 | Start the quest → Learn Osman’s rescue plan → Deal with the guard → Secure the jail → Free Prince Ali → Return to Hassan |
| Shield of Arrav | 5 | Start the quest → Join the Phoenix Gang or Black Arm Gang → Search the gang headquarters → Authenticate the shield halves → Claim the reward from King Roald |
| Plague City | 12 | Start the quest → Receive Alrena’s gas mask → Plan entry with Edmond → Soften the ground → Dig into the sewers → Attach the rope → Open the way into West Ardougne → Question Jethick → Question Milli → Gain clearance from Bravek → Rescue Elena → Report back to Edmond |
| Biohazard | 11 | Start the quest → Arrange passage with Jerico → Distract the watchtower → Cross the wall → Poison the mourners → Recover the distillator → Return the distillator → Deliver the samples to Guidor → Learn Guidor’s findings → Tell Elena the results → Speak to King Lathas |
| Underground Pass | 13 | Start the quest → Meet Koftik → Find the underground river → Cross the drawbridge → Discover the journal → Destroy the four orbs → Open the second well → Find the dwarfs → Distract the witch → Imbue the doll with all four elements → Complete the doll → Defeat Iban → Report Iban’s defeat to King Lathas |
| Regicide | 15 | Start the quest → Receive King Lathas’s commission → Meet the elven scouts → Meet Lord Iorwerth → Meet the tracker → Show the pendant → Find tracks → Consult the tracker → Locate Tyras’s camp → Receive the book → Have the chemist interpret the book → Launch the barrel → Receive Lord Iorwerth’s message → Meet Arianwyn → Return to King Lathas |
| Death Plateau | 17 | Start the quest → Ask Saba about the sherpa → Find Tenzing’s house → Arrange for spiked boots → Enlist Dunstan’s son → Give Dunstan the certificate → Deliver Tenzing’s supplies → Receive the secret route map → Verify the secret route → Locate the equipment room guard → Approach Harold → Ask Eohric how to win Harold over → Win Harold’s trust → Win the IOU → Discover the combination → Unlock the equipment room → Report to Denulth |
| Priest in Peril | 9 | Start the quest → Investigate the temple door → Defeat the temple guardian → Report to King Roald → Speak to Drezel in his cell → Unlock the cell → Bless the coffin → Meet Drezel in the mausoleum → Deliver fifty rune essence to Drezel |
| The Dig Site | 10 | Start the quest → Get the examiner’s letter → Obtain the curator’s recommendation → Pass the first Earth Science exam → Pass the second Earth Science exam → Pass the third Earth Science exam → Find an artifact for the expert → Gain access to the dig shafts → Prepare the blocked passage → Return the tablet to the expert |
| Waterfall Quest | 8 | Start the quest → Find Hudon downriver → Read the book about Baxtorian → Enter Glarial’s tomb → Enter Baxtorian Falls → Find the chalice → Raise the floor → Return the ashes to the chalice |
| Tourist Trap | 17 | Start the quest → Find the suspicious guards → Defeat the Mercenary Captain → Enter the camp → Meet the escaping slave → Trade robes with the slave → Enter the underground mine → Learn what the guard wants → Accept Al Shabim’s assignment → Distract Captain Siad → Make the prototype tip → Make the prototype dart → Earn the Tenti pineapple → Bribe the mine guard → Find Ana → Get Ana out of the camp → Return Ana to Irena |
| Temple of Ikov | 8 | Start the quest → Enter the chamber of fear → Disable the lever trap → Explore the Ice Cavern → Defeat the Fire Warrior → Cross the lava → Help the Guardians or recover the staff → Deliver the staff or defeat Lucien |
| Troll Stronghold | 6 | Start the quest → Defeat the Troll Champion → Enter the stronghold → Enter the prison → Free Godric → Report Godric’s rescue to Dunstan |
| Merlin’s Crystal | 9 | Start the quest → Question Gawain → Speak to Lancelot → Enter the keep → Spare Mordred and hear Morgan’s terms → Learn the binding words → Bind Thrantax → Free Merlin → Report to King Arthur |

## Activity catalog

Each activity links to its registered script. [Controller projections](../control/controller-progression.ts) use plan requirements, observed skills and recorded bank stock. [Script receipts](../control/activity-explanation-contract.ts) carry their own details. The browser leaves missing explanations empty. [Source checks](../control/progression-sources.test.ts) cover the browser bundle and the plan API.

| Activity | Category | Finish modes | Dependencies | Additional evidence |
| --- | --- | --- | --- | --- |
| [train-prayer](../control/tasks/train-skill.ts) | Combat | level | — | — |
| [train-magic](../control/tasks/train-skill.ts) | Combat | level | — | Conditional objectives |
| [high-alch-yew-longbows](../control/tasks/high-alch-yew-longbows.ts) | Combat | alch-supplies-exhausted | — | — |
| [train-firemaking](../control/tasks/train-skill.ts) | Firemaking | level | — | — |
| [train-herblore](../control/tasks/train-skill.ts) | Herblore | level | quest:druidic-ritual | — |
| [barrows](../control/tasks/barrows.ts) | Combat | complete | quest:priest-in-peril, level:Prayer:43, level:Magic:25 | — |
| [yanille-lockpicks](../control/tasks/yanille-lockpicks.ts) | Agility | bank-stock | — | — |
| [inspect-slayer-assignment](../control/tasks/inspect-slayer-assignment.ts) | Setup | Outside plan catalog | — | — |
| [chaeldar-assignment](../control/tasks/chaeldar-assignment.ts) | Setup | Outside plan catalog | — | — |
| [lost-city](../control/tasks/quests/lost-city.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_zanaris/scripts/zanaris_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/lost-city.ts) |
| [dragon-maze-recovery](../control/tasks/quests/dragon-maze-recovery.ts) | Setup | Outside plan catalog | — | — |
| [heroes-quest](../control/tasks/quests/heroes-quest.ts) | Quests | complete | quest:shield-of-arrav, quest:lost-city, quest:merlins-crystal, quest:dragon-slayer | [Journal](../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2) · 9 markers · [phase and page](../control/tasks/quests/heroes-quest.ts) |
| [dragon-slayer](../control/tasks/quests/dragon-slayer.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_dragon/scripts/dragon_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/dragon-slayer.ts) |
| [sheep-shearer](../control/tasks/quests/sheep-shearer.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_sheep/scripts/sheep_journal.rs2) · 0 markers · [phase and page](../control/tasks/quests/sheep-shearer.ts) |
| [romeo-and-juliet](../control/tasks/quests/romeo-and-juliet.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_romeojuliet/scripts/romeojuliet_journal.rs2) · 5 markers · [phase and page](../control/tasks/quests/romeo-and-juliet.ts) |
| [vampire-slayer](../control/tasks/quests/vampire-slayer.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_vampire/scripts/vampire_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/vampire-slayer.ts) |
| [ernest-the-chicken](../control/tasks/quests/ernest-the-chicken.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_haunted/scripts/haunted_journal.rs2) · 1 markers · [phase and page](../control/tasks/quests/ernest-the-chicken.ts) |
| [goblin-diplomacy](../control/tasks/quests/goblin-diplomacy.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_gobdip/scripts/gobdip_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/goblin-diplomacy.ts) |
| [druidic-ritual](../control/tasks/quests/druidic-ritual.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_druid/scripts/druid_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/druidic-ritual.ts) |
| [dwarf-cannon](../control/tasks/quests/dwarf-cannon.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_mcannon/scripts/mcannon_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/dwarf-cannon.ts) |
| [witchs-house](../control/tasks/quests/witchs-house.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_ball/scripts/ball_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/witchs-house.ts) |
| [black-knights-fortress](../control/tasks/quests/black-knights-fortress.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_blackknight/scripts/blackknight_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/black-knights-fortress.ts) |
| [dorics-quest](../control/tasks/quests/dorics-quest.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_doric/scripts/doric_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/dorics-quest.ts) |
| [cooks-assistant](../control/tasks/quests/cooks-assistant.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_cook/scripts/cook_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/cooks-assistant.ts) |
| [restless-ghost](../control/tasks/quests/restless-ghost.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_priest/scripts/priest_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/restless-ghost.ts) |
| [imp-catcher](../control/tasks/quests/imp-catcher.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_imp/scripts/imp_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/imp-catcher.ts) |
| [rune-mysteries](../control/tasks/quests/rune-mysteries.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_runemysteries/scripts/runemysteries_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/rune-mysteries.ts) |
| [witchs-potion](../control/tasks/quests/witchs-potion.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_hetty/scripts/hetty_journal.rs2) · 1 markers · [phase and page](../control/tasks/quests/witchs-potion.ts) |
| [demon-slayer](../control/tasks/quests/demon-slayer.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_demon/scripts/demon_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/demon-slayer.ts) |
| [knights-sword](../control/tasks/quests/knights-sword.ts) | Quests | complete | level:Mining:10 | [Journal](../server/content/scripts/quests/quest_squire/scripts/squire_journal.rs2) · 5 markers · [phase and page](../control/tasks/quests/knights-sword.ts) |
| [pirates-treasure](../control/tasks/quests/pirates-treasure.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_hunt/scripts/hunt_journal.rs2) · 6 markers · [phase and page](../control/tasks/quests/pirates-treasure.ts) |
| [prince-ali-rescue](../control/tasks/quests/prince-ali-rescue.ts) | Quests | complete | level:Hitpoints:20 | [Journal](../server/content/scripts/quests/quest_prince/scripts/prince_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/prince-ali-rescue.ts) |
| [shield-of-arrav](../control/tasks/quests/shield-of-arrav.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_blackarmgang/scripts/blackarmgang_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/shield-of-arrav.ts) |
| [plague-city](../control/tasks/quests/plague-city.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_elena/scripts/elena_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/plague-city.ts) |
| [biohazard](../control/tasks/quests/biohazard.ts) | Quests | complete | quest:plague-city | [Journal](../server/content/scripts/quests/quest_biohazard/scripts/biohazard_journal.rs2) · 9 markers · [phase and page](../control/tasks/quests/biohazard.ts) |
| [underground-pass](../control/tasks/quests/underground-pass.ts) | Quests | complete | quest:plague-city, quest:biohazard, level:Ranged:25, level:Thieving:50, level:Attack:40, level:Strength:40, level:Defence:40, level:Hitpoints:40 | [Journal](../server/content/scripts/quests/quest_upass/scripts/upass_journal.rs2) · 14 markers · [phase and page](../control/tasks/quests/underground-pass.ts) |
| [regicide](../control/tasks/quests/regicide.ts) | Quests | complete | quest:plague-city, quest:biohazard, level:Ranged:25, level:Thieving:50, level:Attack:40, level:Strength:40, level:Defence:40, level:Hitpoints:40, quest:underground-pass, level:Agility:56, level:Crafting:10 | [Journal](../server/content/scripts/quests/quest_regicide/scripts/regicide_journal.rs2) · 14 markers · [phase and page](../control/tasks/quests/regicide.ts) |
| [death-plateau](../control/tasks/quests/death-plateau.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_death/scripts/death_journal.rs2) · 16 markers · [phase and page](../control/tasks/quests/death-plateau.ts) |
| [priest-in-peril](../control/tasks/quests/priest-in-peril.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_priestperil/scripts/priestperil_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/priest-in-peril.ts) |
| [the-dig-site](../control/tasks/quests/the-dig-site.ts) | Quests | complete | level:Agility:10, level:Herblore:10, level:Thieving:25 | [Journal](../server/content/scripts/quests/quest_itexam/scripts/itexam_journal.rs2) · 8 markers · [phase and page](../control/tasks/quests/the-dig-site.ts) |
| [waterfall-quest](../control/tasks/quests/waterfall-quest.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_waterfall/scripts/waterfall_journal.rs2) · 6 markers · [phase and page](../control/tasks/quests/waterfall-quest.ts) |
| [tourist-trap](../control/tasks/quests/tourist-trap.ts) | Quests | complete | level:Fletching:10, level:Smithing:20 | [Journal](../server/content/scripts/quests/quest_desertrescue/scripts/desertrescue_journal.rs2) · 16 markers · [phase and page](../control/tasks/quests/tourist-trap.ts) |
| [temple-of-ikov](../control/tasks/quests/temple-of-ikov.ts) | Quests | complete | level:Thieving:42, level:Ranged:1, level:Hitpoints:20 | [Journal](../server/content/scripts/quests/quest_ikov/scripts/ikov_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/temple-of-ikov.ts) |
| [troll-stronghold](../control/tasks/quests/troll-stronghold.ts) | Quests | complete | quest:death-plateau, level:Agility:15 | [Journal](../server/content/scripts/quests/quest_troll/scripts/troll_journal.rs2) · 6 markers · [phase and page](../control/tasks/quests/troll-stronghold.ts) |
| [merlins-crystal](../control/tasks/quests/merlins-crystal.ts) | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/merlins-crystal.ts) |
| [train-woodcutting](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | — | — |
| [train-woodcutting-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | — | — |
| [chop-normal-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | — | — |
| [chop-normal-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | — | — |
| [chop-oak-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:15 | — |
| [chop-oak-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | level:Woodcutting:15 | — |
| [chop-willow-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:30 | — |
| [chop-willow-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | level:Woodcutting:30 | — |
| [chop-maple-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:45 | — |
| [chop-maple-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | level:Woodcutting:45 | — |
| [chop-yew-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:60 | — |
| [chop-yew-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | level:Woodcutting:60 | — |
| [chop-magic-bank](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:75 | — |
| [chop-magic-drop](../control/tasks/train-artisan.ts) | Woodcutting | level, minutes, forever | level:Woodcutting:75 | — |
| [train-fletching](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | — | — |
| [fletch-auto-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | — | — |
| [fletch-normal-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | — | — |
| [fletch-normal-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | — | — |
| [fletch-normal-shafts-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | — | — |
| [fletch-normal-shafts-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | — | — |
| [fletch-normal-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:5 | — |
| [fletch-normal-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:5 | — |
| [fletch-normal-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:10 | — |
| [fletch-normal-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:10 | — |
| [fletch-normal-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:5 | — |
| [fletch-normal-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:5 | — |
| [fletch-normal-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:10 | — |
| [fletch-normal-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:10 | — |
| [fletch-oak-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:20 | — |
| [fletch-oak-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:20 | — |
| [fletch-oak-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:20 | — |
| [fletch-oak-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:20 | — |
| [fletch-oak-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:25 | — |
| [fletch-oak-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:25 | — |
| [fletch-oak-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:20 | — |
| [fletch-oak-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:20 | — |
| [fletch-oak-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:25 | — |
| [fletch-oak-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:25 | — |
| [fletch-willow-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:35 | — |
| [fletch-willow-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:35 | — |
| [fletch-willow-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:35 | — |
| [fletch-willow-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:35 | — |
| [fletch-willow-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:40 | — |
| [fletch-willow-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:40 | — |
| [fletch-willow-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:35 | — |
| [fletch-willow-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:35 | — |
| [fletch-willow-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:40 | — |
| [fletch-willow-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:40 | — |
| [fletch-maple-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:50 | — |
| [fletch-maple-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:50 | — |
| [fletch-maple-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:50 | — |
| [fletch-maple-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:50 | — |
| [fletch-maple-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:55 | — |
| [fletch-maple-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:55 | — |
| [fletch-maple-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:50 | — |
| [fletch-maple-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:50 | — |
| [fletch-maple-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:55 | — |
| [fletch-maple-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:55 | — |
| [fletch-yew-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:65 | — |
| [fletch-yew-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:65 | — |
| [fletch-yew-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:65 | — |
| [fletch-yew-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:65 | — |
| [fletch-yew-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:70 | — |
| [fletch-yew-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:70 | — |
| [fletch-yew-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:65 | — |
| [fletch-yew-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:65 | — |
| [fletch-yew-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:70 | — |
| [fletch-yew-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:70 | — |
| [fletch-magic-auto-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:80 | — |
| [fletch-magic-auto-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:80 | — |
| [fletch-magic-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:80 | — |
| [fletch-magic-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:80 | — |
| [fletch-magic-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:85 | — |
| [fletch-magic-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:85 | — |
| [fletch-magic-strung-shortbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:80 | — |
| [fletch-magic-strung-shortbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:80 | — |
| [fletch-magic-strung-longbow-bank](../control/tasks/train-artisan.ts) | Fletching | level, minutes, bank-stock, forever | level:Fletching:85 | — |
| [fletch-magic-strung-longbow-drop](../control/tasks/train-artisan.ts) | Fletching | level, minutes, forever | level:Fletching:85 | — |
| [train-crafting](../control/tasks/train-artisan.ts) | Crafting | level, minutes, forever | — | — |
| [spin-wool-bank](../control/tasks/train-artisan.ts) | Crafting | level, minutes, bank-stock, forever | — | — |
| [spin-flax-bank](../control/tasks/train-artisan.ts) | Crafting | level, minutes, bank-stock, forever | level:Crafting:10 | — |
| [train-agility-gnome](../control/tasks/train-agility-gnome.ts) | Agility | level, minutes, forever | — | — |
| [train-hitpoints](../control/tasks/train-hitpoints.ts) | Combat | minutes, level, forever | — | — |
| [train-cows](../control/tasks/train-cows.ts) | Combat | minutes, level, melee-levels, forever | level:Hitpoints:15 | — |
| [train-hill-giants](../control/tasks/train-hill-giants.ts) | Combat | minutes, level, melee-levels, forever | level:Hitpoints:15 | — |
| [kill-chaos-druids](../control/tasks/kill-chaos-druids.ts) | Combat | minutes, level, melee-levels, forever | level:Thieving:46 | — |
| [pickpocket-men](../control/tasks/pickpocket.ts) | Thieving | minutes, level, shark-stock-low, forever | — | — |
| [pickpocket-guards](../control/tasks/pickpocket.ts) | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:40 | — |
| [pickpocket-knights](../control/tasks/pickpocket.ts) | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:55 | — |
| [pickpocket-paladins](../control/tasks/pickpocket.ts) | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:70 | — |
| [pickpocket-heroes](../control/tasks/pickpocket.ts) | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:80, level:Hitpoints:80 | — |
| [craft-body-runes](../control/tasks/craft-body-runes.ts) | Runecraft | minutes, level, essence-exhausted, forever | — | — |
| [craft-air-runes](../control/tasks/craft-air-runes.ts) | Runecraft | minutes, level, essence-exhausted, forever | — | — |
| [craft-law-runes](../control/tasks/craft-law-runes.ts) | Runecraft | essence-exhausted, minutes, level, forever | level:Runecraft:54 | — |
| [mine-clay-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | — | — |
| [mine-clay-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | — | — |
| [mine-copper-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | — | — |
| [mine-copper-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | — | — |
| [mine-tin-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | — | — |
| [mine-tin-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | — | — |
| [mine-iron-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:15 | — |
| [mine-iron-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:15 | — |
| [mine-silver-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:20 | — |
| [mine-silver-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:20 | — |
| [mine-coal-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:30 | — |
| [mine-coal-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:30 | — |
| [mine-gold-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:40 | — |
| [mine-gold-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:40 | — |
| [mine-mithril-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:55 | — |
| [mine-mithril-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:55 | — |
| [mine-adamantite-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:70 | — |
| [mine-adamantite-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:70 | — |
| [mine-limestone-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:10 | — |
| [mine-limestone-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:10 | — |
| [mine-gems-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | level:Mining:40 | — |
| [mine-gems-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | level:Mining:40 | — |
| [mine-essence-bank](../control/tasks/mine-resources.ts) | Mining | minutes, level, bank-stock, forever | — | — |
| [mine-essence-power](../control/tasks/mine-resources.ts) | Mining | minutes, level, forever | — | — |
| [train-smithing](../control/tasks/train-artisan.ts) | Setup | Outside plan catalog | — | — |
| [smelt-steel-falador](../control/tasks/smelt-steel-falador.ts) | Smithing | bank-stock | level:Smithing:30 | — |
| [make-cannonballs-falador](../control/tasks/make-cannonballs-falador.ts) | Smithing | bank-stock | level:Smithing:35 | — |
| [smelt-mithril-falador](../control/tasks/smelt-mithril-falador.ts) | Smithing | bank-stock, minutes, level, forever | — | — |
| [fish-sharks](../control/tasks/fish-sharks.ts) | Fishing | minutes, level, bank-stock, forever | — | — |
| [fish-sharks-cook](../control/tasks/fish-sharks.ts) | Fishing | minutes, level, bank-stock, forever | — | — |
| [fish-sharks-guild](../control/tasks/fish-sharks.ts) | Fishing | minutes, level, bank-stock, forever | level:Fishing:68 | — |
| [fish-sharks-guild-cook](../control/tasks/fish-sharks.ts) | Fishing | minutes, level, bank-stock, forever | level:Fishing:68, level:Cooking:10 | — |
| [skip-tutorial](../control/tasks/skip-tutorial.ts) | Setup | Outside plan catalog | — | — |
| [train-hp-pickpocket](../control/tasks/train-hp-pickpocket.ts) | Legacy | Outside plan catalog | — | — |
