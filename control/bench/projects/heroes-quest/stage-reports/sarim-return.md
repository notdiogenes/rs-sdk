# Port Sarim return

The [controller](../../../../tasks/quests/heroes-quest/sarim-return.ts) checks feather 1583, observes the return via Monk 658 and plank 2413, and verifies the journal on the mainland. The [quest entry point](../../../../tasks/quests/heroes-quest.ts) routes an observed island loss back to the bird and a mainland bank recovery through the existing ice kit.

## Local plan

[Campaign 193](../feather_cases.py) defines 21 positive cases and one expected block. Seed 153908022364517 starts on Entrana. Seed 93548492715892 restarts aboard. The incoming Fire Bird pair has 17 cases. [Verification](../heroes_feather.py) includes the saved checkpoint and the [scenario evidence](../feather_probes.py). No fresh passes are credited by a plan or a fixed seed.

## Published diagnostics

The [ordinary start](../evidence/sarim-return-return2.json) and [interrupted start](../evidence/sarim-return-returnrestart2.json) on [7557432](https://github.com/notdiogenes/rs-sdk/commit/7557432d3e88e6e5340cfd723d7dc756474d2da3) both passed the checkpoint and reload. The second case restarted on the return deck before disembarking. Both are seed replays before this stage was added to the dependency manifest. The [comparison with 87e43ac](../feather-impact.json) requires a new qualification.

## Surface route replays

[Build e14d70e](https://github.com/notdiogenes/rs-sdk/commit/e14d70e1c20ba586507fcfd7fffe115fad9c8786) · Campaign seed 193 · Verified replays · Zero fresh passes

[Return](../evidence/sarim-return-return3.json) · [Restart](../evidence/sarim-return-returnrestart3.json) · [Lost feather and recovery](../evidence/sarim-return-loss3.json)
