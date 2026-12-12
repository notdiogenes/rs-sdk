# Fire feather

The [controller](../../../../tasks/quests/heroes-quest/fire-feather.ts) checks for ice gloves in slot 9, tracks Fire Bird 139, observes the feather drop and checks the gain of 1583 against the journal. After an interruption with the feather held, the [quest entry point](../../../../tasks/quests/heroes-quest.ts) verifies that item again.

## Local plan

[Campaign 193](../feather_cases.py) defines 15 positive cases and three expected blocks. Seed 214902736819431 starts at the bird. Seed 156948856320874 starts on shore. Seed 24876176528144 restarts after pickup. The incoming pair from Entrana has 13 cases. [Verification](../heroes_feather.py) includes the saved checkpoint and the [scenario evidence](../feather_probes.py). No fresh passes are credited by a plan or a fixed seed.

## Published diagnostics

The [ordinary start](../evidence/fire-feather-bird2.json) and [interrupted start](../evidence/fire-feather-birdrestart2.json) on [7557432](https://github.com/notdiogenes/rs-sdk/commit/7557432d3e88e6e5340cfd723d7dc756474d2da3) both passed the checkpoint and reload. The second case restarted after the actual feather pickup. Both are seed replays before this stage was added to the dependency manifest. The [comparison with 87e43ac](../feather-impact.json) requires a new qualification.

## Surface route replays

[Build e14d70e](https://github.com/notdiogenes/rs-sdk/commit/e14d70e1c20ba586507fcfd7fffe115fad9c8786) · Campaign seed 193 · Verified replays · Zero fresh passes

[Fire Bird](../evidence/fire-feather-bird3.json) · [Restart](../evidence/fire-feather-birdrestart3.json) · [Shore](../evidence/fire-feather-shorebird3.json)
