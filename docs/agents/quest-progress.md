# Quest progress

This tracker covers the quests in the [game journal](../../server/content/scripts/player/interfaces/questlist.if). Fleet Desk status comes from the [task catalog](../../control/dashboard-task-catalog.ts). **Listed** tracks an entry in the catalog. **Verified** and **Unverified** reflect explicit catalog tags.

For new quest work, follow [Quest Development](quest-development.md) and link the Issue with the fixtures, checksums, and pass and fail counts. Record **Ready for VPS test** after the local gates pass. Record **Go for production** after the user reports a successful end-to-end run on the same candidate.

| Quest | Development stage | Local progress | VPS verification | Fleet Desk | Development Issue |
| --- | --- | --- | --- | --- | --- |
| Big Chompy Bird Hunting | Untracked | — | — | — | — |
| Biohazard | Existing script | — | — | Unverified | — |
| Black Knight's Fortress | Existing script | — | — | Listed | — |
| Clock Tower | Untracked | — | — | — | — |
| Cook's Assistant | Existing script | — | — | Verified | — |
| Death Plateau | Existing script | — | — | Unverified | — |
| Demon Slayer | Existing script | — | — | Unverified | — |
| Digsite Quest | Untracked | — | — | — | — |
| Doric's Quest | Existing script | — | — | Verified | — |
| Dragon Slayer | Existing script | — | — | Listed | — |
| Druidic Ritual | Existing script | — | — | Verified | — |
| Dwarf Cannon | Existing script | — | — | Unverified | — |
| Eadgar's Ruse | Untracked | — | — | — | — |
| Elemental Workshop | Untracked | — | — | — | — |
| Ernest the Chicken | Existing script | — | — | Verified | — |
| Family Crest | Untracked | — | — | — | — |
| Fight Arena | Untracked | — | — | — | — |
| Fishing Contest | Untracked | — | — | — | — |
| Gertrude's Cat | Untracked | — | — | — | — |
| Goblin Diplomacy | Existing script | — | — | Listed | — |
| Haunted Mine | Untracked | — | — | — | — |
| Hazeel Cult | Untracked | — | — | — | — |
| Heroes' Quest | [Reward wired, paired gameplay in progress](../../control/bench/projects/heroes-quest/README.md) | [P17 recorded on ce7a0d5](https://github.com/notdiogenes/rs-sdk/blob/ce7a0d5e83983645024ee6c59ada583e4bb54287/control/bench/projects/heroes-quest/evidence/preflight-p17.json) · 10/10 and 5 expected refusals on [cea7495d](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf) · A11 and the next [joint J0 trial](../../control/bench/projects/heroes-quest/stage-reports/end-to-end.md) were pending at that revision · [Current fixture inventory](../../control/bench/projects/heroes-quest/fixture-coverage.md) · [Fishing, Black Arm and reward replays](../../control/bench/projects/heroes-quest/test-reports/clean.md#eel-fishing-black-arm-and-reward-replays) · [Entrana replays](../../control/bench/projects/heroes-quest/stage-reports/entrana.md) · [Recheck affected stages](../../control/bench/projects/heroes-quest/entrana-impact.json) · Prior [P14 on 3600346 · 10/10 plus 5 expected blocks](../../control/bench/projects/heroes-quest/evidence/preflight-p14.json) · [A9 on 77a34e3 · 14/14](../../control/bench/projects/heroes-quest/evidence/accept-a9.json) · [PA9 on c211d1f · 13/13](../../control/bench/projects/heroes-quest/evidence/preflight--accept-pa9.json) · [Ice gloves, clean replay](../../control/bench/projects/heroes-quest/stage-reports/ice-gloves.md) · [Four coin replays](../../control/bench/projects/heroes-quest/stage-reports/ice-kit.md#scoped-coin-replays) · [SDK impact checks](../../control/bench/projects/heroes-quest/checks.md#scoped-validation) · Earlier on `99cb0ec` · [Preflight 10/10, 5 expected blocks](../../control/bench/projects/heroes-quest/stage-reports/preflight.md) · [Acceptance 14/14](../../control/bench/projects/heroes-quest/stage-reports/accept.md) · [Pair 13/13](../../control/bench/projects/heroes-quest/stage-reports/preflight--accept.md) · [Ice kit, ten replays passed](../../control/bench/projects/heroes-quest/stage-reports/ice-kit.md) · [Rockslide on 541ae11](../../control/bench/projects/heroes-quest/stage-reports/rockslide.md) | Pending | — | [#193](https://github.com/notdiogenes/rs-sdk/issues/193) |
| Holy Grail | Untracked | — | — | — | — |
| Horror from the Deep | Untracked | — | — | — | — |
| Imp Catcher | Existing script | — | — | Verified | — |
| In Search of the Myreque | Untracked | — | — | — | — |
| Jungle Potion | Untracked | — | — | — | — |
| Legends Quest | Untracked | — | — | — | — |
| Lost City | Existing script | — | — | Listed | — |
| Merlin's Crystal | [Supply checks in progress](../../control/bench/projects/merlins-crystal/test-reports/I02.md#remaining-supplies) | [29 meal sources and 25 other cases](../../control/bench/projects/merlins-crystal/test-reports/I02.md#meal-recovery) · [Four local gates](../../control/bench/projects/merlins-crystal/test-reports/README.md#food-verification) · [17 bread sources](../../control/bench/projects/merlins-crystal/test-reports/I02.md#bread-results) · [10 seeded recovery probes](../../control/bench/projects/merlins-crystal/stage-reports/death-recovery.md) | [Earlier Baker failure](../../control/bench/projects/merlins-crystal/test-reports/I02.md#incident-on-15ea529) · Retest pending | Unverified | [#184](https://github.com/notdiogenes/rs-sdk/issues/184) |
| Monk's Friend | Untracked | — | — | — | — |
| Monkey Madness | Untracked | — | — | — | — |
| Murder Mystery | Untracked | — | — | — | — |
| Nature Spirit | Untracked | — | — | — | — |
| Observatory Quest | Untracked | — | — | — | — |
| Pirate's Treasure | Existing script | — | — | Unverified | — |
| Plague City | Existing script | — | — | Unverified | — |
| Priest in Peril | Untracked | — | — | — | — |
| Prince Ali Rescue | Existing script | — | — | Unverified | — |
| Regicide | Fleet Desk trial | 15/15 stages, 14/14 pairs, 5/5 prep stages | Skipped at user request | Unverified | [#180](https://github.com/notdiogenes/rs-sdk/issues/180) |
| Romeo & Juliet | Existing script | — | — | Verified | — |
| Rune Mysteries Quest | Existing script | — | — | Verified | — |
| Scorpion Catcher | Untracked | — | — | — | — |
| Sea Slug Quest | Untracked | — | — | — | — |
| Shades of Mortton | Untracked | — | — | — | — |
| Sheep Herder | Untracked | — | — | — | — |
| Sheep Shearer | Existing script | — | — | Verified | — |
| Shield of Arrav | Existing script | — | — | Unverified | — |
| Shilo Village | Untracked | — | — | — | — |
| Tai Bwo Wannai Trio | Untracked | — | — | — | — |
| Temple of Ikov | Existing script | — | — | Unverified | — |
| The Fremennik Trials | Untracked | — | — | — | — |
| The Grand Tree | Untracked | — | — | — | — |
| The Knight's Sword | Existing script | — | — | Unverified | — |
| The Restless Ghost | Existing script | — | — | Verified | — |
| The Tourist Trap | Existing script | — | — | Unverified | — |
| Throne of Miscellania | Untracked | — | — | — | — |
| Tree Gnome Village | Untracked | — | — | — | — |
| Tribal Totem | Untracked | — | — | — | — |
| Troll Romance | Untracked | — | — | — | — |
| Troll Stronghold | Existing script | — | — | Unverified | — |
| Underground Pass | Existing script | — | — | Unverified | — |
| Vampire Slayer | Existing script | — | — | Listed | — |
| Watch Tower | Untracked | — | — | — | — |
| Waterfall Quest | Untracked | — | — | — | — |
| Witch's House | Existing script | — | — | Listed | — |
| Witch's Potion | Existing script | — | — | Verified | — |
