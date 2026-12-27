# Quest progress

This tracker covers the quests in the [game journal](../../server/content/scripts/player/interfaces/questlist.if). Fleet Desk status comes from the [task catalog](../../control/dashboard-task-catalog.ts). **Unverified** is the starting status. **Lockstep Verified** records a documented successful unassisted full-route lockstep simulation and reward/journal reload, including retained historical evidence; it does not grant formal stage/pair qualification or imply that every input matches the current revision. **Verified** requires owner confirmation of the hosted run. Changing a label does not invalidate historical results.

For new quest work, follow [Quest Development](quest-development.md) and link the Issue with the fixtures, checksums, and pass and fail counts. Record **Exploratory bot-test candidate** separately after the [exploratory checks](quest-development.md#identify-an-exploratory-bot-test-candidate) pass and notify the owner; keep full qualification open. Record **Ready for VPS test** after the local gates pass. Record **Go for production** after the user reports a successful end-to-end run on the same candidate.

| Quest | Development stage | Local progress | VPS verification | Fleet Desk | Development Issue |
| --- | --- | --- | --- | --- | --- |
| Big Chompy Bird Hunting | Untracked | — | — | — | — |
| Biohazard | Existing script | — | — | Unverified | — |
| Black Knight's Fortress | Existing script | — | — | Unverified | — |
| Clock Tower | Untracked | — | — | — | — |
| Cook's Assistant | Existing script | — | — | Unverified | — |
| Death Plateau | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/death-plateau-shared.json) · [Stocked simulation](../../control/bench/dt-lockstep.md) · [Initial failure](../../control/bench/evidence/dt/empty/death-plateau.json) · [Earlier empty start pass](../../control/bench/evidence/dt/empty/death-plateau-replay.json) | — | Lockstep Verified | [#228](https://github.com/notdiogenes/rs-sdk/issues/228) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Demon Slayer | Existing script | — | — | Unverified | — |
| Digsite Quest | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/the-dig-site-shared.json) · [Bank and partial rope replays](../../control/bench/dt-lockstep.md#banked-starts) · [Earlier empty start failure](../../control/bench/evidence/dt/empty/the-dig-site.json) | [A Pirate, 73 → 75 QP on e8da8f5](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Pirate&run=a2322077-d12f-4338-a3b9-5ead4254af1d&runPhase=&kind=key) | Lockstep Verified | [#234](https://github.com/notdiogenes/rs-sdk/issues/234) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Doric's Quest | Ready for VPS test | [3 stages, 2 pairs and 3 full runs · 28/28 outcomes](../../control/bench/projects/dorics-quest/README.md) | [Two completions on 9c0c31c3](../../control/bench/projects/dorics-quest/development.md#hosted-outcomes). Untouched journal pending on the fix | Lockstep Verified | [#224](https://github.com/notdiogenes/rs-sdk/issues/224) |
| Dragon Slayer | Existing script | — | — | Unverified | — |
| Druidic Ritual | Existing script | — | — | Unverified | — |
| Dwarf Cannon | Existing script | — | — | Unverified | — |
| Eadgar's Ruse | Untracked | — | — | — | — |
| Elemental Workshop | Untracked | — | — | — | — |
| Ernest the Chicken | Existing script | — | — | Unverified | — |
| Family Crest | Untracked | — | — | — | — |
| Fight Arena | Untracked | — | — | — | — |
| Fishing Contest | Untracked | — | — | — | — |
| Gertrude's Cat | Untracked | — | — | — | — |
| Goblin Diplomacy | Existing script | — | — | Unverified | — |
| Haunted Mine | Untracked | — | — | — | — |
| Hazeel Cult | Untracked | — | — | — | — |
| Hero's Quest | [Resolver integration](../../control/bench/projects/heroes-quest/resolver/README.md) | 5 handoff probes | Pending | Unverified | [#201](https://github.com/notdiogenes/rs-sdk/issues/201) · [#216](https://github.com/notdiogenes/rs-sdk/issues/216) |
| Holy Grail | Untracked | — | — | — | — |
| Horror from the Deep | Untracked | — | — | — | — |
| Imp Catcher | Existing script | — | — | Unverified | — |
| In Search of the Myreque | Untracked | — | — | — | — |
| Jungle Potion | Untracked | — | — | — | — |
| Legends Quest | Untracked | — | — | — | — |
| Lost City | Existing script | — | — | Unverified | — |
| Merlin's Crystal | [Supply checks in progress](../../control/bench/projects/merlins-crystal/test-reports/I02.md#remaining-supplies) | [29 meal sources and 25 other cases](../../control/bench/projects/merlins-crystal/test-reports/I02.md#meal-recovery) · [Four local gates](../../control/bench/projects/merlins-crystal/test-reports/README.md#food-verification) · [17 bread sources](../../control/bench/projects/merlins-crystal/test-reports/I02.md#bread-results) · [10 seeded recovery probes](../../control/bench/projects/merlins-crystal/stage-reports/death-recovery.md) | [Earlier Baker failure](../../control/bench/projects/merlins-crystal/test-reports/I02.md#incident-on-15ea529) · Retest pending | Unverified | [#184](https://github.com/notdiogenes/rs-sdk/issues/184) |
| Monk's Friend | Untracked | — | — | — | — |
| Monkey Madness | Untracked | — | — | — | — |
| Murder Mystery | Untracked | — | — | — | — |
| Nature Spirit | Untracked | — | — | — | — |
| Observatory Quest | Untracked | — | — | — | — |
| Pirate's Treasure | Existing script | — | — | Unverified | — |
| Plague City | Existing script | — | — | Unverified | — |
| Priest in Peril | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/priest-in-peril-shared.json) · [Bank and checkpoint replays](../../control/bench/dt-lockstep.md#banked-starts) · [Earlier empty start failure](../../control/bench/evidence/dt/empty/priest-in-peril.json) | [A Pirate, 72 → 73 QP on 2c30d30](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Pirate&run=77627d17-f7cb-47ae-b941-ed6b8b84023e&runPhase=&kind=key) | Lockstep Verified | [#233](https://github.com/notdiogenes/rs-sdk/issues/233) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Prince Ali Rescue | Existing script | — | — | Unverified | — |
| Regicide | Fleet Desk trial | 15/15 stages, 14/14 pairs, 5/5 prep stages | Skipped at user request | Unverified | [#180](https://github.com/notdiogenes/rs-sdk/issues/180) |
| Romeo & Juliet | Existing script | — | — | Unverified | — |
| Rune Mysteries Quest | Existing script | — | — | Unverified | — |
| Scorpion Catcher | Untracked | — | — | — | — |
| Sea Slug Quest | Untracked | — | — | — | — |
| Shades of Mortton | Untracked | — | — | — | — |
| Sheep Herder | Untracked | — | — | — | — |
| Sheep Shearer | Existing script | — | — | Unverified | — |
| Shield of Arrav | Existing script | — | — | Unverified | — |
| Shilo Village | Untracked | — | — | — | — |
| Tai Bwo Wannai Trio | Untracked | — | — | — | — |
| Temple of Ikov | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/temple-of-ikov-shared.json) · [Stocked simulation](../../control/bench/dt-lockstep.md) · [Earlier full failure](../../control/bench/evidence/dt/empty/temple-of-ikov-final.json) · [Recovery checks](../../control/bench/dt-lockstep.md#temple-of-ikov-recovery-checks) | — | Lockstep Verified | [#231](https://github.com/notdiogenes/rs-sdk/issues/231) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| The Fremennik Trials | Untracked | — | — | — | — |
| The Grand Tree | Untracked | — | — | — | — |
| The Knight's Sword | Existing script | — | — | Unverified | — |
| The Restless Ghost | Existing script | — | — | Unverified | — |
| The Tourist Trap | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/tourist-trap-shared.json) · [Stocked simulation](../../control/bench/dt-lockstep.md) · [Earlier empty start pass](../../control/bench/evidence/dt/empty/tourist-trap.json) | — | Lockstep Verified | [#230](https://github.com/notdiogenes/rs-sdk/issues/230) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Throne of Miscellania | Untracked | — | — | — | — |
| Tree Gnome Village | Untracked | — | — | — | — |
| Tribal Totem | Untracked | — | — | — | — |
| Troll Romance | Untracked | — | — | — | — |
| Troll Stronghold | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/troll-stronghold-shared.json) · [Stocked simulation](../../control/bench/dt-lockstep.md) · [Earlier empty start interrupted](../../control/bench/dt-lockstep.md#troll-stronghold-prerequisite-state) | — | Lockstep Verified | [#229](https://github.com/notdiogenes/rs-sdk/issues/229) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Underground Pass | Existing script | — | — | Unverified | — |
| Vampire Slayer | Existing script | — | — | Unverified | — |
| Watch Tower | Untracked | — | — | — | — |
| Waterfall Quest | Local route completed; qualification open | [Shared empty replay](../../control/bench/evidence/dt/empty/waterfall-quest-shared.json) · [Rope, runes and bank recovery](../../control/bench/dt-lockstep.md#waterfall-supply-recovery) · [Earlier empty start pass](../../control/bench/evidence/dt/empty/waterfall-quest.json) | [A Pirate, 71 → 72 QP on 6671e8d](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&bot=A+Pirate&run=2741520a-3345-4d85-b8aa-0dc3decbffc9) · [A Nomad, 5 → 6 QP on 40dd77e](https://35-174-14-23.sslip.io/bots?audit=1&mode=runs&days=35&bot=A+Nomad&run=b1faa00f-6647-4422-a21f-e30ffc175f27&runPhase=&kind=key) | Lockstep Verified | [#232](https://github.com/notdiogenes/rs-sdk/issues/232) · [#227](https://github.com/notdiogenes/rs-sdk/issues/227) |
| Witch's House | Existing script | — | — | Unverified | — |
| Witch's Potion | Existing script | — | — | Unverified | — |
