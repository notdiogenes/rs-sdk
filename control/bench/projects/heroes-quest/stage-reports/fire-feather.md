# Fire feather

The [controller](../../../../tasks/quests/heroes-quest/fire-feather.ts) checks for ice gloves in slot 9, tracks Fire Bird 139, observes the feather drop and checks the gain of 1583 against the journal. After an interruption with the feather held, the [quest entry point](../../../../tasks/quests/heroes-quest.ts) verifies that item again.

## Local plan

[Campaign 193](../feather_cases.py) defines 15 positive cases and three expected blocks. Seed 214902736819431 starts at the bird. Seed 156948856320874 starts on shore. Seed 24876176528144 restarts after pickup. The incoming pair from Entrana has 13 cases. [Verification](../heroes_feather.py) includes the saved checkpoint and the [scenario evidence](../feather_probes.py). No fresh passes are credited by a plan or a fixed seed.
