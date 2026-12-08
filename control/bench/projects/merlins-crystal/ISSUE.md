## Script goal

Complete Merlin's Crystal from an untouched journal and verify the saved completed journal and six quest points.

Planned entry point is `control/tasks/quests/merlins-crystal.ts`.

## Context and sources

- [Quest journal](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/quests/quest_arthur/scripts/arthur_journal.rs2)
- [Stage, bit and scene constants](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/quests/quest_arthur/configs/quest_arthur.constant)
- [Crates, jeweller, altar, ritual, crystal and reward](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2)
- [Mordred and Morgan handoff](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/quests/quest_arthur/scripts/sir_mordred.rs2)
- [Beggar's bread exchange](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2)
- [King Arthur and Holy Grail follow-on](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_camelot/scripts/king_arthur.rs2)
- [Gawain's dialogue](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_camelot/scripts/sir_gawain.rs2)
- [Lancelot's dialogue](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_camelot/scripts/sir_lancelot.rs2)
- [Candle maker](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_catherby/scripts/candle_maker.rs2)
- [Beehive and wax collection](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_seers/scripts/bees.rs2)
- [Lady of the Lake and sword recovery](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/areas/area_taverly/scripts/lady_of_the_lake.rs2)
- [Quest completion value](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/scripts/general/configs/quest.constant)
- [Game journal component 7368](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/pack/interface.pack#L7369)
- [Quest save-variable IDs](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/pack/varp.pack#L15-L17)
- [Item IDs](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/pack/obj.pack)
- [Quest NPC and object placements](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/maps/m43_53.jm2)
- [Camelot placement](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/maps/m43_54.jm2)
- [Port Sarim jeweller placement](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/maps/m47_50.jm2)
- [Chaos altar placement](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/server/content/maps/m50_56.jm2)
- [Fleet Desk task catalog](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/control/dashboard-task-catalog.ts)
- [Plan finish rules](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/control/dashboard-plan.ts)
- [SDK actions](https://github.com/notdiogenes/rs-sdk/blob/f028ed1ce1f9ff3b8ee82e94a85d9d9d296c61a7/sdk/API.md)

[Development branch](https://github.com/notdiogenes/rs-sdk/tree/quest/merlins-crystal) · [Handoff and local setup](https://github.com/notdiogenes/rs-sdk/blob/quest/merlins-crystal/control/bench/projects/merlins-crystal/README.md) · [Suite and fixture inputs](https://github.com/notdiogenes/rs-sdk/blob/quest/merlins-crystal/control/bench/projects/merlins-crystal/suite.json) · [Quest progress](https://github.com/notdiogenes/rs-sdk/blob/quest/merlins-crystal/docs/agents/quest-progress.md)

## Checkpoints and pairs

| Cohort | Kind | Seeded entry | Required observations in order | Fresh passes | Expected blocks | Failures | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `prepare` | prep | Journal 0, Catherby; stocked bank or trained, empty-bank profile. | Bring food, a usable loadout, bread, tinderbox, insect repellent and an empty bucket while preserving journal 0. | 0/10 | 0 | 0 | Pending |
| `start` | journal | Journal 0; Camelot ground floor or a reachable approach. | Accept King Arthur's quest and observe journal 1. | 0/10 | 0 | 0 | Pending |
| `gawain` | journal | Journal 1; Sir Gawain on Camelot's ground floor. | Ask who trapped Merlin and observe journal 2. | 0/10 | 0 | 0 | Pending |
| `lancelot` | journal | Journal 2; Sir Lancelot on plane 1 or ground floor below him. | Ask about entry to the stronghold and observe journal 3. | 0/10 | 0 | 0 | Pending |
| `board-outbound` | scene | Journal 3; Catherby next to the outbound crate with combat supplies. | Choose Hide-in on crate 63 and verify arrival inside the crate at (2778, 9839, 0). | 0/10 | 0 | 0 | Pending |
| `land-keep` | scene | Journal 3; inside the crate with Keep destination or interrupted before the destination changed. | Finish the outbound scene and verify Keep landing at (2778, 3401, 0). | 0/10 | 0 | 0 | Pending |
| `reach-mordred` | scene | Journal 3; Keep landing or a lower floor with combat supplies. | Reach Sir Mordred's room on plane 2 through the Keep stairs. | 0/10 | 0 | 0 | Pending |
| `spare-mordred` | journal | Journal 3; the Keep, with an eligible combat fixture and supplies. | Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. | 0/10 | 0 | 0 | Pending |
| `leave-keep-door` | scene | Journal 4; inside the Keep with the stairs and door reachable. | Use the Keep door from the inside and observe the outside landing on plane 0. | 0/10 | 0 | 0 | Pending |
| `board-return` | scene | Journal 4; inside the Keep, with access to the plane-1 return crate. | Enter return crate 64 and verify the crate interior (2778, 9839, 0). | 0/10 | 0 | 0 | Pending |
| `land-catherby` | scene | Journal 4; inside the crate, with Catherby or interrupted Keep destination. | Finish the return scene and verify Catherby landing at (2802, 3441, 0). | 0/10 | 0 | 0 | Pending |
| `collect-bat-bones` | prep | Journal 4; reachable Keep-area bats, a usable loadout and a backpack slot. | Observe bat bones 530 in inventory, sourced from a local Giant bat if absent. | 0/10 | 0 | 0 | Pending |
| `request-candle` | scene | Journal 4; Catherby candle maker; candle request bit clear. | Ask for a black candle and confirm the wax request on a fresh conversation or saved component bit 1. | 0/10 | 0 | 0 | Pending |
| `collect-wax` | prep | Journal 4; beehives, bucket 1925, repellent 28, active wax request. | Repel the bees and confirm one empty bucket becomes one bucket of wax 30. | 0/10 | 0 | 0 | Pending |
| `trade-wax` | prep | Journal 4; candle maker, wax bucket 30, active wax request. | Observe wax bucket -1, unlit black candle 38 +1 and the request bit cleared. | 0/10 | 0 | 0 | Pending |
| `light-candle` | prep | Journal 4; tinderbox 590 and unlit black candle 38. | Observe unlit black candle -1 and lit black candle 32 +1. | 0/10 | 0 | 0 | Pending |
| `request-excalibur` | scene | Journal 4; Lady of the Lake, no Excalibur across owned inventories. | Activate the Lady's test (component bit 2) for the Port Sarim jeweller. | 0/10 | 0 | 0 | Pending |
| `climb-jeweller` | scene | Journal 4; Lady's test active; Port Sarim jeweller ground floor. | Climb ladder 60 and observe the jeweller upstairs, with the test still active. | 0/10 | 0 | 0 | Pending |
| `give-bread` | prep | Journal 4; Lady's test active and bread 2309 at the jeweller's door or in the beggar retry. | Give one bread and observe Excalibur 35 +1 and the reward bit set. | 0/10 | 0 | 0 | Pending |
| `read-altar` | prep | Journal 4; Chaos altar 61 at (3239, 3608, 0), binding words unlearned. | Read the altar and verify the binding-words journal entry or saved component bit 0. | 0/10 | 0 | 0 | Pending |
| `bind-thrantax` | journal | Journal 4; Camelot symbol, lit candle 32, bat bones 530 and learned words. | Drop the bones at the symbol and answer the shuffled dialogue by text. Observe journal 5. | 0/10 | 0 | 0 | Pending |
| `free-merlin` | journal | Journal 5; Camelot with Excalibur owned or recoverable. | Use Excalibur on crystal 62 on plane 2; observe the shattered crystal and journal 6. | 0/10 | 0 | 0 | Pending |
| `claim-reward` | journal | Journal 6; King Arthur at Camelot, Holy Grail journal untouched. | Claim six quest points, observe journal 7 and close reward UI and dialogue. | 0/10 | 0 | 0 | Pending |
| `rerun-complete` | finish | Journal 7; six quest points already credited, without Holy Grail started. | Exit cleanly with the same quest points, inventory and Holy Grail state. | 0/10 | 0 | 0 | Pending |
| `prepare--start` | pair | Journal 0, Catherby; stocked bank or trained, empty-bank profile. | Bring food, a usable loadout, bread, tinderbox, insect repellent and an empty bucket while preserving journal 0. → Accept King Arthur's quest and observe journal 1. | 0/10 | 0 | 0 | Pending |
| `start--gawain` | pair | Journal 0; Camelot ground floor or a reachable approach. | Accept King Arthur's quest and observe journal 1. → Ask who trapped Merlin and observe journal 2. | 0/10 | 0 | 0 | Pending |
| `gawain--lancelot` | pair | Journal 1; Sir Gawain on Camelot's ground floor. | Ask who trapped Merlin and observe journal 2. → Ask about entry to the stronghold and observe journal 3. | 0/10 | 0 | 0 | Pending |
| `lancelot--board-outbound` | pair | Journal 2; Sir Lancelot on plane 1 or ground floor below him. | Ask about entry to the stronghold and observe journal 3. → Choose Hide-in on crate 63 and verify arrival inside the crate at (2778, 9839, 0). | 0/10 | 0 | 0 | Pending |
| `board-outbound--land-keep` | pair | Journal 3; Catherby next to the outbound crate with combat supplies. | Choose Hide-in on crate 63 and verify arrival inside the crate at (2778, 9839, 0). → Finish the outbound scene and verify Keep landing at (2778, 3401, 0). | 0/10 | 0 | 0 | Pending |
| `land-keep--reach-mordred` | pair | Journal 3; inside the crate with Keep destination or interrupted before the destination changed. | Finish the outbound scene and verify Keep landing at (2778, 3401, 0). → Reach Sir Mordred's room on plane 2 through the Keep stairs. | 0/10 | 0 | 0 | Pending |
| `reach-mordred--spare-mordred` | pair | Journal 3; Keep landing or a lower floor with combat supplies. | Reach Sir Mordred's room on plane 2 through the Keep stairs. → Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. | 0/10 | 0 | 0 | Pending |
| `spare-mordred--leave-keep-door` | pair | Journal 3; the Keep, with an eligible combat fixture and supplies. | Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. → Use the Keep door from the inside and observe the outside landing on plane 0. | 0/10 | 0 | 0 | Pending |
| `spare-mordred--board-return` | pair | Journal 3; the Keep, with an eligible combat fixture and supplies. | Defeat level-39 Sir Mordred and select Morgan's rescue-information choice, advancing to journal 4. → Enter return crate 64 and verify the crate interior (2778, 9839, 0). | 0/10 | 0 | 0 | Pending |
| `leave-keep-door--collect-bat-bones` | pair | Journal 4; inside the Keep with the stairs and door reachable. | Use the Keep door from the inside and observe the outside landing on plane 0. → Observe bat bones 530 in inventory, sourced from a local Giant bat if absent. | 0/10 | 0 | 0 | Pending |
| `board-return--land-catherby` | pair | Journal 4; inside the Keep, with access to the plane-1 return crate. | Enter return crate 64 and verify the crate interior (2778, 9839, 0). → Finish the return scene and verify Catherby landing at (2802, 3441, 0). | 0/10 | 0 | 0 | Pending |
| `land-catherby--collect-bat-bones` | pair | Journal 4; inside the crate, with Catherby or interrupted Keep destination. | Finish the return scene and verify Catherby landing at (2802, 3441, 0). → Observe bat bones 530 in inventory, sourced from a local Giant bat if absent. | 0/10 | 0 | 0 | Pending |
| `collect-bat-bones--request-candle` | pair | Journal 4; reachable Keep-area bats, a usable loadout and a backpack slot. | Observe bat bones 530 in inventory, sourced from a local Giant bat if absent. → Ask for a black candle and confirm the wax request on a fresh conversation or saved component bit 1. | 0/10 | 0 | 0 | Pending |
| `request-candle--collect-wax` | pair | Journal 4; Catherby candle maker; candle request bit clear. | Ask for a black candle and confirm the wax request on a fresh conversation or saved component bit 1. → Repel the bees and confirm one empty bucket becomes one bucket of wax 30. | 0/10 | 0 | 0 | Pending |
| `collect-wax--trade-wax` | pair | Journal 4; beehives, bucket 1925, repellent 28, active wax request. | Repel the bees and confirm one empty bucket becomes one bucket of wax 30. → Observe wax bucket -1, unlit black candle 38 +1 and the request bit cleared. | 0/10 | 0 | 0 | Pending |
| `trade-wax--light-candle` | pair | Journal 4; candle maker, wax bucket 30, active wax request. | Observe wax bucket -1, unlit black candle 38 +1 and the request bit cleared. → Observe unlit black candle -1 and lit black candle 32 +1. | 0/10 | 0 | 0 | Pending |
| `light-candle--request-excalibur` | pair | Journal 4; tinderbox 590 and unlit black candle 38. | Observe unlit black candle -1 and lit black candle 32 +1. → Activate the Lady's test (component bit 2) for the Port Sarim jeweller. | 0/10 | 0 | 0 | Pending |
| `request-excalibur--climb-jeweller` | pair | Journal 4; Lady of the Lake, no Excalibur across owned inventories. | Activate the Lady's test (component bit 2) for the Port Sarim jeweller. → Climb ladder 60 and observe the jeweller upstairs, with the test still active. | 0/10 | 0 | 0 | Pending |
| `request-excalibur--give-bread` | pair | Journal 4; Lady of the Lake, no Excalibur across owned inventories. | Activate the Lady's test (component bit 2) for the Port Sarim jeweller. → Give one bread and observe Excalibur 35 +1 and the reward bit set. | 0/10 | 0 | 0 | Pending |
| `climb-jeweller--give-bread` | pair | Journal 4; Lady's test active; Port Sarim jeweller ground floor. | Climb ladder 60 and observe the jeweller upstairs, with the test still active. → Give one bread and observe Excalibur 35 +1 and the reward bit set. | 0/10 | 0 | 0 | Pending |
| `give-bread--read-altar` | pair | Journal 4; Lady's test active and bread 2309 at the jeweller's door or in the beggar retry. | Give one bread and observe Excalibur 35 +1 and the reward bit set. → Read the altar and verify the binding-words journal entry or saved component bit 0. | 0/10 | 0 | 0 | Pending |
| `read-altar--bind-thrantax` | pair | Journal 4; Chaos altar 61 at (3239, 3608, 0), binding words unlearned. | Read the altar and verify the binding-words journal entry or saved component bit 0. → Drop the bones at the symbol and answer the shuffled dialogue by text. Observe journal 5. | 0/10 | 0 | 0 | Pending |
| `bind-thrantax--free-merlin` | pair | Journal 4; Camelot symbol, lit candle 32, bat bones 530 and learned words. | Drop the bones at the symbol and answer the shuffled dialogue by text. Observe journal 5. → Use Excalibur on crystal 62 on plane 2; observe the shattered crystal and journal 6. | 0/10 | 0 | 0 | Pending |
| `free-merlin--claim-reward` | pair | Journal 5; Camelot with Excalibur owned or recoverable. | Use Excalibur on crystal 62 on plane 2; observe the shattered crystal and journal 6. → Claim six quest points, observe journal 7 and close reward UI and dialogue. | 0/10 | 0 | 0 | Pending |
| `end-to-end` | lifecycle | Journal 0, Catherby; stocked bank or trained, empty-bank profile. | Complete Merlin's Crystal from an untouched journal and verify the saved completed journal and six quest points. | Pending | 0 | 0 | Pending |

Run paired checkpoints after their individual cohorts pass on the same candidate. Record both handoffs under one controller invocation.

## Coverage and replay

Use the applicability matrix in `suite.json` to track each shared scenario. Link known failures to durable fixture seeds and record the first missing effect. Start with one selected cohort and keep failures, expected blocks, and interruptions visible.

```sh
python3 control/bench/script-project/main.py list control/bench/projects/merlins-crystal/suite.json
python3 control/bench/script-project/main.py plan control/bench/projects/merlins-crystal/suite.json <cohort> --seed <seed>
python3 control/bench/script-project/main.py run control/bench/projects/merlins-crystal/suite.json <cohort> /tmp/merlins-crystal-bench --engine /path/to/packed-engine
```

## Evidence and readiness

- [ ] Record the candidate commit, script and helper checksums, engine revision, and receipt links.
- [ ] Verify all required individual cohorts and adjacent pairs with ten fresh accounts on one candidate. Record expected blocks separately.
- [ ] Run the local `end-to-end` cohort and verify completion, clean stop or next work cycle, and safe rerun.
- [ ] Record local readiness and the user-directed Fleet Desk or production verification separately.

## Kickoff status

| Gate | Status | Evidence |
| --- | --- | --- |
| Local planning | Passed | 24 checkpoints, 24 adjacent pairs and one end-to-end cohort. Campaign seed 7368 generated 578 save inputs. |
| Local gameplay | Pending | 0 verified runs. The normal controller and runtime fault stimuli are pending. |
| Candidate runtime receipts and checksums | Pending | [information not in sources] |
| VPS and production | No-go | Local verification and the user-started VPS result are pending. |

Start with the Catherby preparation cohort and exercise the eligible empty-bank fixture. Use the 10/10 gate for each checkpoint and pair on a single checksum. Record the first stage and its evidence before running pairs. The completed-account rerun has its own row for duplicate-reward prevention.

The game sources establish the two crate destinations, interrupted departure recovery, the bread-for-Excalibur exchange and the candle loss on an incorrect binding choice. The synthetic starts, combat thresholds and in-game supply route need local gameplay observations. There is no attached live incident to replay for this quest.
