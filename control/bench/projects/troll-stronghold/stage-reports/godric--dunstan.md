# Free Godric and report to Dunstan

The [quest controller](../../../../tasks/quests/troll-stronghold.ts) must secure a cell key, use it once and confirm the rescue before travelling back to Dunstan. The [candidate](../evidence/godric--dunstan/216/revision.json) passed a [targeted lockstep replay](../evidence/godric--dunstan/216/summary.json) with zero fresh credit. This fixture begins in the prison after the General and the prison door.

## Twig combat with no key

The [fixture](../adapter.py) starts on (2852,10105,0) with Thieving 1, no cell key, no bank stock, ten sharks and a worn weapon, body armour and climbing boots. The [combat sequence](../evidence/godric--dunstan/216/key-sequence.json) shows two forms of the same target before defeat. The controller picked up one key and the [cell script](../../../../../server/content/scripts/quests/quest_troll/scripts/quest_troll.rs2) consumed it on rescue.

The [receipt](../evidence/godric--dunstan/216/001-fight-twig.json) records the rescue handoff at tick 84, one law talisman and two quest points at tick 358, and retained completion after reload at tick 4. The [I02 report](../test-reports/I02.md) describes the key acquisition. The held-key control, eligible pickpocket path, contention, losses and other [pending scenarios](../suite.json) remain separate obligations.
