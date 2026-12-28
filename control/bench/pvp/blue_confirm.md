# Blue 2 confirmation decision

**Keep Blue 2 frozen at safety 50.** The [first evaluation](LEAGUE.md) recorded 186 escape wins in 640 starts against five opponents, compared with 173 for Frontier. The two policies each won 582 deathmatches. The question for a fresh sample is whether the escape gain repeats. [Original report](referee-results.json)

The [training scores](blue-model.json) selected Sustain for escape at Wilderness levels 1 and 30 and for deathmatch at level 1. Frontier scored highest for deathmatch at level 30. Press and Bank won none of the four comparisons. The [selector](blue.py) changes meal thresholds and, in escape, retreat thresholds after food runs out. The kit, network and remaining decisions stay fixed. Level 30 deathmatch is an identical-policy check. [Frozen configurations](blue_confirm.py)

[Red 1](red-initial.json) selected Frontier in both modes. Without Red's extra weight, the [same training sample](blue-model.json) selects Press for escape at level 1 and Frontier at level 30. This alternative won 172 of 640 escape starts in the [original evaluation](referee-results.json). Confirmation preserves the original selections and thresholds. [Selection rule](blue.py)

**Retain Frontier after confirmation.** The [fresh sample](confirmation-results.json) gave Blue 2 nine fewer escape wins (404 vs 413 in 1,280 starts each) and one additional deathmatch win (1,185 vs 1,184). Both paired win-rate intervals included zero. The earlier escape gain did not repeat. The [independent check](blue_confirm.py) reproduced the counts and paired intervals from all 5,632 starts, including direct duels.
