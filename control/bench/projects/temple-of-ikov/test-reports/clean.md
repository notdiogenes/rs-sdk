# clean · Temple of Ikov

Does an already completed character avoid repeating the reward with an empty backpack? The [journal guard](../../../../tasks/quests/toolkit-quest.ts) must return before quest work begins on a settled completed save.

## Completed login

The [fresh campaign](../evidence/completed/40723887013852/summary.json) used candidate `3f7ae82e`, campaign seed `40723887013852` and 400 ms game ticks. [Checkpoint report](../stage-reports/completed.md).

[clean · fixture 119938985661393](../evidence/completed/40723887013852/clean.json) started at the Varrock bank tile (3253, 3420, 0) with an empty backpack, journal stage 80 and 1 quest point. This was a synthetic completed save. There was no gameplay fault after login.

The controller emitted `quest-already-complete`, dispatched zero actions and exited successfully. Live tick 12 and reload tick 3 retained the original tile, points, inventory, equipment and experience. The initial and reloaded bank contents matched. [Receipt and input hashes](../evidence/completed/40723887013852/clean.json).
