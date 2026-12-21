# Fleet Desk progression coverage

Generated with `bun control/dashboard-progression-coverage.ts > docs/fleet-progression-coverage.md`.

169 registered activities, 163 selectable and 6 outside the plan catalog. 467 selectable activity and finish combinations.

Every selectable activity uses the same [objectives](../control/progression-spec.ts), [readings](../control/dashboard-progress.js) and [history](../control/dashboard-milestones.ts). The dependency column includes transitive catalog requirements. Saved user requirements and conditional routes are resolved per plan. Current work can change without changing the objective. Confirmed finishes stay at 100% across cycles. Supplies count as goals only for explicit targets.

32 quests report phases. 29 scripts call a detail reader directly. The other 3 use status and phase reporting. 185 [journal markers](../control/quest-progress.ts) are checked against the server sources. Marker counts describe supported evidence, not a stage total. A script can skip a page, follow a different branch, or finish before the next read. Only observed markers are credited. Start and completion use quest status. Older retained reads can recover only the text in their recorded tail. The [coverage test](../control/dashboard-progression.test.ts) checks the catalog and source mappings, not a live playthrough of every route.

| Finish | Measurement | Activities |
| --- | --- | ---: |
| complete | completion | 34 |
| level | skill | 127 |
| melee-levels | skills | 3 |
| bank-stock | stock | 52 |
| minutes | time | 122 |
| essence-exhausted | depletion | 2 |
| shark-stock-low | depletion | 5 |
| forever | open | 122 |

| Activity | Category | Finish modes | Dependencies | Additional evidence |
| --- | --- | --- | --- | --- |
| train-prayer | Combat | level | — | — |
| train-magic | Combat | level | — | Conditional objectives |
| train-firemaking | Firemaking | level | — | — |
| train-herblore | Herblore | level | quest:druidic-ritual | — |
| train-slayer | Combat | level | — | — |
| inspect-slayer-assignment | Setup | Outside plan catalog | — | — |
| chaeldar-assignment | Setup | Outside plan catalog | — | — |
| slay-bronze-dragons | Combat | complete | — | — |
| slay-otherworldly-beings | Combat | complete | — | — |
| lost-city | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_zanaris/scripts/zanaris_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/lost-city.ts) |
| dragon-maze-recovery | Setup | Outside plan catalog | — | — |
| heroes-quest | Quests | complete | quest:shield-of-arrav, quest:lost-city, quest:merlins-crystal, quest:dragon-slayer | [Journal](../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2) · 11 markers · [phase and page](../control/tasks/quests/heroes-quest.ts) |
| dragon-slayer | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_dragon/scripts/dragon_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/dragon-slayer.ts) |
| sheep-shearer | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_sheep/scripts/sheep_journal.rs2) · 0 markers · [phase and page](../control/tasks/quests/sheep-shearer.ts) |
| romeo-and-juliet | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_romeojuliet/scripts/romeojuliet_journal.rs2) · 5 markers · [phase and page](../control/tasks/quests/romeo-and-juliet.ts) |
| vampire-slayer | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_vampire/scripts/vampire_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/vampire-slayer.ts) |
| ernest-the-chicken | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_haunted/scripts/haunted_journal.rs2) · 1 markers · [phase and page](../control/tasks/quests/ernest-the-chicken.ts) |
| goblin-diplomacy | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_gobdip/scripts/gobdip_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/goblin-diplomacy.ts) |
| druidic-ritual | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_druid/scripts/druid_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/druidic-ritual.ts) |
| dwarf-cannon | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_mcannon/scripts/mcannon_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/dwarf-cannon.ts) |
| witchs-house | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_ball/scripts/ball_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/witchs-house.ts) |
| black-knights-fortress | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_blackknight/scripts/blackknight_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/black-knights-fortress.ts) |
| dorics-quest | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_doric/scripts/doric_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/dorics-quest.ts) |
| cooks-assistant | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_cook/scripts/cook_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/cooks-assistant.ts) |
| restless-ghost | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_priest/scripts/priest_journal.rs2) · 3 markers · [phase and page](../control/tasks/quests/restless-ghost.ts) |
| imp-catcher | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_imp/scripts/imp_journal.rs2) · 0 markers · [phase and status only](../control/tasks/quests/imp-catcher.ts) |
| rune-mysteries | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_runemysteries/scripts/runemysteries_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/rune-mysteries.ts) |
| witchs-potion | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_hetty/scripts/hetty_journal.rs2) · 1 markers · [phase and page](../control/tasks/quests/witchs-potion.ts) |
| demon-slayer | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_demon/scripts/demon_journal.rs2) · 2 markers · [phase and page](../control/tasks/quests/demon-slayer.ts) |
| knights-sword | Quests | complete | level:Mining:10 | [Journal](../server/content/scripts/quests/quest_squire/scripts/squire_journal.rs2) · 5 markers · [phase and page](../control/tasks/quests/knights-sword.ts) |
| pirates-treasure | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_hunt/scripts/hunt_journal.rs2) · 6 markers · [phase and page](../control/tasks/quests/pirates-treasure.ts) |
| prince-ali-rescue | Quests | complete | level:Hitpoints:20 | [Journal](../server/content/scripts/quests/quest_prince/scripts/prince_journal.rs2) · 4 markers · [phase and page](../control/tasks/quests/prince-ali-rescue.ts) |
| shield-of-arrav | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_blackarmgang/scripts/blackarmgang_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/shield-of-arrav.ts) |
| plague-city | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_elena/scripts/elena_journal.rs2) · 10 markers · [phase and page](../control/tasks/quests/plague-city.ts) |
| biohazard | Quests | complete | quest:plague-city | [Journal](../server/content/scripts/quests/quest_biohazard/scripts/biohazard_journal.rs2) · 9 markers · [phase and page](../control/tasks/quests/biohazard.ts) |
| underground-pass | Quests | complete | quest:plague-city, quest:biohazard, level:Ranged:25, level:Thieving:50, level:Attack:40, level:Strength:40, level:Defence:40, level:Hitpoints:40 | [Journal](../server/content/scripts/quests/quest_upass/scripts/upass_journal.rs2) · 14 markers · [phase and page](../control/tasks/quests/underground-pass.ts) |
| regicide | Quests | complete | quest:plague-city, quest:biohazard, level:Ranged:25, level:Thieving:50, level:Attack:40, level:Strength:40, level:Defence:40, level:Hitpoints:40, quest:underground-pass, level:Agility:56, level:Crafting:10 | [Journal](../server/content/scripts/quests/quest_regicide/scripts/regicide_journal.rs2) · 14 markers · [phase and page](../control/tasks/quests/regicide.ts) |
| death-plateau | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_death/scripts/death_journal.rs2) · 16 markers · [phase and page](../control/tasks/quests/death-plateau.ts) |
| tourist-trap | Quests | complete | level:Fletching:10, level:Smithing:20 | [Journal](../server/content/scripts/quests/quest_desertrescue/scripts/desertrescue_journal.rs2) · 16 markers · [phase and page](../control/tasks/quests/tourist-trap.ts) |
| temple-of-ikov | Quests | complete | level:Thieving:42, level:Ranged:1, level:Hitpoints:20 | [Journal](../server/content/scripts/quests/quest_ikov/scripts/ikov_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/temple-of-ikov.ts) |
| troll-stronghold | Quests | complete | quest:death-plateau, level:Agility:15 | [Journal](../server/content/scripts/quests/quest_troll/scripts/troll_journal.rs2) · 6 markers · [phase and page](../control/tasks/quests/troll-stronghold.ts) |
| merlins-crystal | Quests | complete | — | [Journal](../server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2) · 7 markers · [phase and page](../control/tasks/quests/merlins-crystal.ts) |
| train-woodcutting | Woodcutting | level, minutes, forever | — | — |
| train-woodcutting-drop | Woodcutting | level, minutes, forever | — | — |
| chop-normal-bank | Woodcutting | level, minutes, bank-stock, forever | — | — |
| chop-normal-drop | Woodcutting | level, minutes, forever | — | — |
| chop-oak-bank | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:15 | — |
| chop-oak-drop | Woodcutting | level, minutes, forever | level:Woodcutting:15 | — |
| chop-willow-bank | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:30 | — |
| chop-willow-drop | Woodcutting | level, minutes, forever | level:Woodcutting:30 | — |
| chop-maple-bank | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:45 | — |
| chop-maple-drop | Woodcutting | level, minutes, forever | level:Woodcutting:45 | — |
| chop-yew-bank | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:60 | — |
| chop-yew-drop | Woodcutting | level, minutes, forever | level:Woodcutting:60 | — |
| chop-magic-bank | Woodcutting | level, minutes, bank-stock, forever | level:Woodcutting:75 | — |
| chop-magic-drop | Woodcutting | level, minutes, forever | level:Woodcutting:75 | — |
| train-fletching | Fletching | level, minutes, forever | — | — |
| fletch-auto-auto-drop | Fletching | level, minutes, forever | — | — |
| fletch-normal-auto-bank | Fletching | level, minutes, forever | — | — |
| fletch-normal-auto-drop | Fletching | level, minutes, forever | — | — |
| fletch-normal-shafts-bank | Fletching | level, minutes, bank-stock, forever | — | — |
| fletch-normal-shafts-drop | Fletching | level, minutes, forever | — | — |
| fletch-normal-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:5 | — |
| fletch-normal-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:5 | — |
| fletch-normal-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:10 | — |
| fletch-normal-longbow-drop | Fletching | level, minutes, forever | level:Fletching:10 | — |
| fletch-normal-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:5 | — |
| fletch-normal-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:5 | — |
| fletch-normal-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:10 | — |
| fletch-normal-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:10 | — |
| fletch-oak-auto-bank | Fletching | level, minutes, forever | level:Fletching:20 | — |
| fletch-oak-auto-drop | Fletching | level, minutes, forever | level:Fletching:20 | — |
| fletch-oak-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:20 | — |
| fletch-oak-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:20 | — |
| fletch-oak-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:25 | — |
| fletch-oak-longbow-drop | Fletching | level, minutes, forever | level:Fletching:25 | — |
| fletch-oak-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:20 | — |
| fletch-oak-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:20 | — |
| fletch-oak-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:25 | — |
| fletch-oak-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:25 | — |
| fletch-willow-auto-bank | Fletching | level, minutes, forever | level:Fletching:35 | — |
| fletch-willow-auto-drop | Fletching | level, minutes, forever | level:Fletching:35 | — |
| fletch-willow-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:35 | — |
| fletch-willow-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:35 | — |
| fletch-willow-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:40 | — |
| fletch-willow-longbow-drop | Fletching | level, minutes, forever | level:Fletching:40 | — |
| fletch-willow-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:35 | — |
| fletch-willow-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:35 | — |
| fletch-willow-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:40 | — |
| fletch-willow-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:40 | — |
| fletch-maple-auto-bank | Fletching | level, minutes, forever | level:Fletching:50 | — |
| fletch-maple-auto-drop | Fletching | level, minutes, forever | level:Fletching:50 | — |
| fletch-maple-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:50 | — |
| fletch-maple-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:50 | — |
| fletch-maple-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:55 | — |
| fletch-maple-longbow-drop | Fletching | level, minutes, forever | level:Fletching:55 | — |
| fletch-maple-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:50 | — |
| fletch-maple-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:50 | — |
| fletch-maple-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:55 | — |
| fletch-maple-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:55 | — |
| fletch-yew-auto-bank | Fletching | level, minutes, forever | level:Fletching:65 | — |
| fletch-yew-auto-drop | Fletching | level, minutes, forever | level:Fletching:65 | — |
| fletch-yew-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:65 | — |
| fletch-yew-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:65 | — |
| fletch-yew-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:70 | — |
| fletch-yew-longbow-drop | Fletching | level, minutes, forever | level:Fletching:70 | — |
| fletch-yew-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:65 | — |
| fletch-yew-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:65 | — |
| fletch-yew-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:70 | — |
| fletch-yew-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:70 | — |
| fletch-magic-auto-bank | Fletching | level, minutes, forever | level:Fletching:80 | — |
| fletch-magic-auto-drop | Fletching | level, minutes, forever | level:Fletching:80 | — |
| fletch-magic-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:80 | — |
| fletch-magic-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:80 | — |
| fletch-magic-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:85 | — |
| fletch-magic-longbow-drop | Fletching | level, minutes, forever | level:Fletching:85 | — |
| fletch-magic-strung-shortbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:80 | — |
| fletch-magic-strung-shortbow-drop | Fletching | level, minutes, forever | level:Fletching:80 | — |
| fletch-magic-strung-longbow-bank | Fletching | level, minutes, bank-stock, forever | level:Fletching:85 | — |
| fletch-magic-strung-longbow-drop | Fletching | level, minutes, forever | level:Fletching:85 | — |
| train-crafting | Crafting | level, minutes, forever | — | — |
| spin-wool-bank | Crafting | level, minutes, bank-stock, forever | — | — |
| spin-flax-bank | Crafting | level, minutes, bank-stock, forever | level:Crafting:10 | — |
| train-agility-gnome | Agility | level, minutes, forever | — | — |
| train-hitpoints | Combat | minutes, level, forever | — | — |
| train-cows | Combat | minutes, level, melee-levels, forever | level:Hitpoints:15 | — |
| train-hill-giants | Combat | minutes, level, melee-levels, forever | level:Hitpoints:15 | — |
| kill-chaos-druids | Combat | minutes, level, melee-levels, forever | level:Thieving:46 | — |
| pickpocket-men | Thieving | minutes, level, shark-stock-low, forever | — | — |
| pickpocket-guards | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:40 | — |
| pickpocket-knights | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:55 | — |
| pickpocket-paladins | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:70 | — |
| pickpocket-heroes | Thieving | minutes, level, shark-stock-low, forever | level:Thieving:80, level:Hitpoints:80 | — |
| craft-body-runes | Runecraft | minutes, level, essence-exhausted, forever | — | — |
| craft-law-runes | Runecraft | essence-exhausted, minutes, level, forever | level:Runecraft:54 | — |
| mine-clay-bank | Mining | minutes, level, bank-stock, forever | — | — |
| mine-clay-power | Mining | minutes, level, forever | — | — |
| mine-copper-bank | Mining | minutes, level, bank-stock, forever | — | — |
| mine-copper-power | Mining | minutes, level, forever | — | — |
| mine-tin-bank | Mining | minutes, level, bank-stock, forever | — | — |
| mine-tin-power | Mining | minutes, level, forever | — | — |
| mine-iron-bank | Mining | minutes, level, bank-stock, forever | level:Mining:15 | — |
| mine-iron-power | Mining | minutes, level, forever | level:Mining:15 | — |
| mine-silver-bank | Mining | minutes, level, bank-stock, forever | level:Mining:20 | — |
| mine-silver-power | Mining | minutes, level, forever | level:Mining:20 | — |
| mine-coal-bank | Mining | minutes, level, bank-stock, forever | level:Mining:30 | — |
| mine-coal-power | Mining | minutes, level, forever | level:Mining:30 | — |
| mine-gold-bank | Mining | minutes, level, bank-stock, forever | level:Mining:40 | — |
| mine-gold-power | Mining | minutes, level, forever | level:Mining:40 | — |
| mine-mithril-bank | Mining | minutes, level, bank-stock, forever | level:Mining:55 | — |
| mine-mithril-power | Mining | minutes, level, forever | level:Mining:55 | — |
| mine-adamantite-bank | Mining | minutes, level, bank-stock, forever | level:Mining:70 | — |
| mine-adamantite-power | Mining | minutes, level, forever | level:Mining:70 | — |
| mine-limestone-bank | Mining | minutes, level, bank-stock, forever | level:Mining:10 | — |
| mine-limestone-power | Mining | minutes, level, forever | level:Mining:10 | — |
| mine-gems-bank | Mining | minutes, level, bank-stock, forever | level:Mining:40 | — |
| mine-gems-power | Mining | minutes, level, forever | level:Mining:40 | — |
| mine-essence-bank | Mining | minutes, level, bank-stock, forever | — | — |
| mine-essence-power | Mining | minutes, level, forever | — | — |
| train-smithing | Setup | Outside plan catalog | — | — |
| smelt-steel-falador | Smithing | bank-stock | level:Smithing:30 | — |
| make-cannonballs-falador | Smithing | bank-stock | level:Smithing:35 | — |
| smelt-mithril-falador | Smithing | bank-stock, minutes, level, forever | — | — |
| fish-sharks | Fishing | minutes, level, bank-stock, forever | — | — |
| fish-sharks-cook | Fishing | minutes, level, bank-stock, forever | — | — |
| fish-sharks-guild | Fishing | minutes, level, bank-stock, forever | level:Fishing:68 | — |
| fish-sharks-guild-cook | Fishing | minutes, level, bank-stock, forever | level:Fishing:68, level:Cooking:10 | — |
| skip-tutorial | Setup | Outside plan catalog | — | — |
| train-hp-pickpocket | Legacy | Outside plan catalog | — | — |
