# Completed Temple of Ikov login

On a fresh dedicated client with journal 7378 complete and reward screens closed, the controller must exit once without a gameplay action or change to the character. The [entry contract](../suite.json) excludes an unsettled reward and inherited task ownership. Those transitions need their own checks.

**Fresh result** — [Both cases passed](../evidence/completed/40723887013852/summary.json) on [candidate 3f7ae82e](https://github.com/notdiogenes/rs-sdk/commit/3f7ae82e75bdd174489a0be69db547fdc574a262). The runner and private engine recorded 400 ms game ticks with simulation disabled. [Applicability and observed coverage](../evidence/completed/40723887013852/coverage.json) apply only to this login checkpoint. No adjacent pair or quest finish receives credit here.

Campaign seed `40723887013852`. The [scoped validation digest](../evidence/completed/40723887013852/summary.json) is `6228779fec29c09ae6b2c29defe619627449466e7c0709d4f3a598467ea95685`. The [adapter](../adapter.py) launches the ordinary quest script. The [settled journal check](../../../dt_terminal.py) requires exactly one completed marker and no audited gameplay actions.

## Does an already completed character avoid repeating the reward with an empty backpack?

[clean · fixture 119938985661393](../evidence/completed/40723887013852/clean.json) started at the Varrock bank tile (3253, 3420, 0) with an empty backpack, journal stage 80 and 1 quest point. This was a synthetic completed save. There was no gameplay fault after login.

The controller emitted `quest-already-complete`, dispatched zero actions and exited successfully. Live tick 12 and reload tick 3 retained the original tile, points, inventory, equipment and experience. The initial and reloaded bank contents matched. [Receipt and input hashes](../evidence/completed/40723887013852/clean.json).

[See the clean test report](../test-reports/clean.md).

## Does a full backpack cause unwanted banking or another attempt to collect the reward?

[staff-side · fixture 51034259134375](../evidence/completed/40723887013852/staff-side.json) started at the Varrock bank tile (3253, 3420, 0) with 27 sharks and 376 coins, journal stage 90 and 1 quest point. This was a synthetic completed save. There was no gameplay fault after login.

The controller emitted `quest-already-complete`, dispatched zero actions and exited successfully. Live tick 21 and reload tick 3 retained the original tile, points, inventory, equipment and experience. The initial and reloaded bank contents matched. [Receipt and input hashes](../evidence/completed/40723887013852/staff-side.json).

[See the Q01 test report](../test-reports/Q01.md).
