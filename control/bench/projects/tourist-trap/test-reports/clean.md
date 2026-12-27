# clean · The Tourist Trap

Does an already completed character avoid repeating the reward with an empty backpack? The [journal guard](../../../../tasks/quests/toolkit-quest.ts) must return before quest work begins on a settled completed save.

## Completed login

The [fresh campaign](../evidence/completed/180264256385385/summary.json) used candidate `3f7ae82e`, campaign seed `180264256385385` and 400 ms game ticks. [Checkpoint report](../stage-reports/completed.md).

[clean · fixture 265682571006769](../evidence/completed/180264256385385/clean.json) started at the Varrock bank tile (3253, 3420, 0) with an empty backpack, journal stage 30 and 2 quest points. This was a synthetic completed save. There was no gameplay fault after login.

The controller emitted `quest-already-complete`, dispatched zero actions and exited successfully. Live tick 14 and reload tick 3 retained the original tile, points, inventory, equipment and experience. The initial and reloaded bank contents matched. [Receipt and input hashes](../evidence/completed/180264256385385/clean.json).
