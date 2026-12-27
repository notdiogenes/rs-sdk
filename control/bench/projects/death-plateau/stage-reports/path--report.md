# Secret path to Denulth with the room already unlocked

The player has unlocked the equipment room but still needs to trade for boots, scout the path and deliver the map. The [server journal](../../../../../server/content/scripts/quests/quest_death/scripts/death_journal.rs2) tracks these independently. The [candidate](../evidence/path--report/216/revision.json) passed one [targeted lockstep probe](../evidence/path--report/216/summary.json). No fresh stage or pair credit applies.

## Missing certificate and boots

The [fixture](../adapter.py) starts at the Catherby bank with the combination, ten trout, ten loaves, one bar and no bank stock. Both boot forms and the issued certificate are absent. The previous [controller](https://github.com/notdiogenes/rs-sdk/blob/de8e12a06b30058669866382f09c4afd5248ea45/control/tasks/quests/death-plateau.ts) tried the smith without first restoring the certificate. The [updated controller](../../../../tasks/quests/death-plateau.ts) confirms Dunstan has taken the certificate before returning to Tenzing for boots. [Regression tests](../../../../tasks/quests/burthorpe-supplies.test.ts)

The [receipt](../evidence/path--report/216/001-both-lost.json) shows one certificate at tick 251, one replacement pair of climbing boots at tick 431, one pair of spiked boots at tick 548 and one map after scouting at tick 758. The handoff at tick 947 retained one steel claws and one quest point, with no outstanding documents or exchange supplies. Reload at tick 5 preserved the reward and closed interfaces. [I02 report](../test-reports/I02.md)

A clean pair, the certificate-only fixture, banked replacements and the other scenario decisions still need live coverage. [Pending cases](../suite.json)
