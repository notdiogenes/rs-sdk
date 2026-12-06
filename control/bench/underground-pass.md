# Underground Pass local bench

Base checkout `b26b2909b72a5f945753c3e1bc0335ea79e66fec`, game revision 289, Bun 1.3.14, Bun Lite backend, and the default 400 ms game tick. The [quest entry point](../tasks/quests/underground-pass.ts) uses the normal controller and completion wrapper.

```bash
RS_ACTIVITY_AUDIT=1 bun --env-file=bots/<account>/bot.env control/tasks/quests/underground-pass.ts
```

The server checks Biohazard and 25 Ranged. This route also checks 50 Thieving for the two rat-pit gates and uses a melee loadout with 40 Attack, Strength, Defence, and Hitpoints before cave entry. The combat levels are script requirements. [Start dialogue](../../server/content/scripts/areas/area_ardougne_east/scripts/king_lathas.rs2) · [Gate RuneScript](../../server/content/scripts/quests/quest_upass/scripts/quest_upass.rs2) · [Loadout](../tasks/quests/underground-pass-supplies.ts)

## Observations during development

[Fixture and handoff evidence](underground-pass-validation.json) records starting snapshots, observed item and movement effects, and outcomes from the controller audit.

| Fixture | Starting evidence | Observed result |
| --- | --- | --- |
| Stocked, untouched journal | East Ardougne (2584, 3294, plane 0), 85 HP, 80 Attack, Strength, Defence, and Agility, 70 Ranged, 65 Thieving, 60 Prayer. Equipped rune scimitar, full helm, platebody, and platelegs. Carried shortbow, 30 bronze arrows, 3 ropes, spade, tinderbox, bucket, and 12 sharks. | King and Koftik dialogue, city gate, cave entry, rockslides, lit arrow and drawbridge landing, plank pickup, rope swing, grid fall and climb retries, and portcullis crossing observed across resumed attempts. The run died during repeated orb-to-furnace trips. The route now carries the orbs together and checks health before the longer corridor legs. |
| Second stocked run, untouched journal | East Ardougne (2584, 3294, plane 0), 90 HP, 85 Attack, Strength, Defence, and Agility, 70 Ranged and Thieving, 65 Prayer, rune melee gear, the bridge and cave tools, and 14 sharks. | Completed in one invocation on revision `9743a563` in 1,579 seconds. The completed journal, Iban’s staff, 15 death runes, 30 fire runes, and five additional quest points (4 to 9) were observed at Lathas at tick 3820. The controller exited 0 with the reward window and dialogue closed. A repeat on `bcc414d3` exited 0 with nine points and the same reward counts. |
| Orb chamber checkpoint | Portcullis landing (2464, 9676, plane 0), drawbridge complete, 90 HP, 16 sharks, plank and tools. | Verified collection of all four orbs and the plank crossing near the northern orb. Resumed at the furnace after adding the pause between burns, consumed the remaining three orbs, and reached the first-well landing (2423, 9660, plane 0) at tick 446. |
| First well checkpoint | (2423, 9660, plane 0), first well descended, 90 HP, 85 Attack, Strength, Defence, and Agility, 70 Ranged and Thieving, 65 Prayer, rune melee gear and sharks. | Verified cell lock, spade tunnel, rat-pit ledge, both gates, pipe landing, railing, boulder, horn, paladin-corridor entry, all three crest pickups, each offering, and the cavern-door landing across resumed attempts. The final resumed attempt completed at Lathas with five additional quest points, a closed interface, no dialogue, and exit code 0. |
| Return after opening the cavern | (2417, 9673, plane 0), all four orbs destroyed and all cavern offerings recorded in a generated save. | Descended the open first well, passed both gates, landed west of the unicorn cage (2387, 9605, plane 0), and reopened the cavern door after using the tunnel through the paladin corridor. |
| Low-food checkpoint | (2423, 9660, plane 0), first well descended, four sharks. | The food crate at (2417, 9658) added food. The script then entered the mud tunnel. The fixture was stopped after those handoffs. |
| Lower-cavern checkpoint | (2173, 4725, plane 1), cavern entered, 90 HP and the same trained melee profile as the first-well checkpoint. | Verified Nilhoof, cat pickup and return, doll from the chest, the witch’s door on exit, dwarf brew, the tomb’s ashes, and Kalrag’s defeat. A resumed run read the blood entry outside the spider fight area and recovered the dove skeleton from the Soulless cage. A separate resume applied the skeleton to the doll. The three demons were defeated. A full backpack blocked Holthion’s drop pickup, so subsequent handoffs reserve inventory slots before dispatch. |
| Full-backpack shadow checkpoint | (2133, 4553, plane 1), three doll contributions, two demon amulets and 28 occupied slots. | The resumed script moved away from Holthion to read the journal, ate a shark to free a slot, collected the amulet, opened the shadow chest and applied the liquid to the doll. It acquired the robes, earned the staff and runes, and completed the journal at Lathas with five quest points awarded (4 to 9), a closed reward interface, no dialogue, and exit code 0. The resumed checkpoint run took 227 seconds. |
| Final encounter checkpoint | (2145, 4647, plane 1), complete doll with the four contributions seeded, two Zamorak robe pieces worn, 90 HP, and eight sharks. | Iban’s staff and runes observed at the escape landing (2482, 9607, plane 0). Koftik brought the player back to the entrance. The journal completed at Lathas with five quest points awarded (4 to 9) and exit code 0. Rerunning the completed account also returned exit code 0 with nine quest points, no modal, and no open dialogue. |
| Empty bank and backpack | East Ardougne (2616, 3334, plane 0), untouched journal, trained melee profile, empty bank, backpack and equipment, zero coins. | The script bought a shortbow, 15 bronze arrows, and two ropes before the first tinderbox shop timed out. Across saved-account replays it acquired three ropes, a tinderbox, a spade, and a bucket. One bakery replay lost the state stream, and another stopped one meal short. The latest replay gathered 14 meals, earned 4,307 carried coins by the final market pickpocket, bought the mithril 2h sword, and moved on to meet Lathas. |

The first-well, full-backpack, and final-encounter replays each reached quest completion after entering at a checkpoint. The initial stocked run stopped before completion (0/1), and the second stocked run completed in one invocation (1/1). The completed-stocked-account repeat exited cleanly (1/1). The empty-bank attempts verified supply recovery across replays. A full untouched-journal run from an empty bank is pending for Fleet Desk verification. [Quest guidance](../../docs/agents/quest-development.md#close-out-verification)

## Four fresh stocked runs

The four-account cohort ran candidate `39c1f512849a2749ca4b5d6d1df301a7175f2c88` at the normal 400 ms tick on isolated local worlds with headless Bun Lite. Each account started with the successful stocked profile, four quest points, and an untouched Underground Pass journal. [Cohort record](underground-pass-stocked-cohort.json)

| Account | Launch offset | Elapsed | Exit | Result |
| --- | ---: | ---: | ---: | --- |
| `upassfour1` | 0 s (0 s planned) | 1446 s | 0 | Completed in one invocation. Nine quest points, Iban’s staff, 15 death runes, 30 fire runes, and closed reward and dialogue interfaces verified. |
| `upassfour2` | 5 s (5 s planned) | 1395 s | 1 | Reached zero HP at (2141, 4647, 1) after temple entry. Underground Pass lost the active player. |
| `upassfour3` | 10 s (10 s planned) | 826 s | 1 | Could not reach 2155, 4582. Stuck at (2157, 4566): the same route made no lasting progress. |
| `upassfour4` | 15 s (15 s planned) | 1519 s | 0 | Completed in one invocation. Nine quest points, Iban’s staff, 15 death runes, 30 fire runes, and closed reward and dialogue interfaces verified. |

Uninterrupted completions on this candidate were **2/4**. Each successful controller exit was followed by a read-only state check while its Lite client was still attached. The empty-bank end-to-end result is still pending for Fleet Desk verification. [Quest guidance](../../docs/agents/quest-development.md#close-out-verification)

The saved profile for `upassfour1` captured the completed quest. The last available `upassfour4` save predates completion, which is recorded in the controller audit and the post-exit client snapshot.

## Doorway and temple recovery cohort

The patched candidate `7444f54005ccbd173dde10fe75fa05131c6122f5` uses short steps to clear the witch’s doorway. At Iban’s temple it heals before entering, runs across the bolt area between safe edges, and heals at the west side before using the doll. [Candidate and audit](underground-pass-recovery-cohort.json)

A replay from the earlier failed doorway save reached the exterior staging tile and crossed the next bridge. Both focused temple replays on the patched candidate cleared the ritual. One crossed after retreating to the east edge at 70 HP and healing to 90. The other crossed at 90 HP on its first attempt. The focused controllers were stopped after the required handoffs to reserve capacity for the stocked runs.

The first pair in the table and both replacements started fresh with the same stocked fixture used above. Two additional original starts lost state updates after the Koftik dialogue selection and stopped at 90 HP. They are retained as interruptions in the audit. The replacements used separate worlds, saves, and fresh journals.

| Account | Start wave | Elapsed | Exit | Result |
| --- | --- | ---: | ---: | --- |
| `upassfix1` | original | 1538 s | 0 | Completed in one invocation. Escaped at 90 HP and verified nine quest points, the staff, and runes. Final save also confirmed. |
| `upassfix2` | original | 1528 s | 0 | Completed in one invocation. Escaped at 90 HP and verified nine quest points, the staff, and runes. Final save also confirmed. |
| `upassfix5` | replacement | 1541 s | 0 | Completed in one invocation. Escaped at 90 HP and verified nine quest points, the staff, and runes. Final save also confirmed. |
| `upassfix6` | replacement | 663 s | 1 | Stopped in Nilhoof’s dialogue. Failed to click dialog option. |

Uninterrupted stocked completions were **3/4**. The witch’s doorway cleared on **3/3** runs that reached it, and **3/3** temple entrants escaped. Each successful exit was checked again with the client still connected. [Cohort evidence](underground-pass-recovery-cohort.json)

## Dialogue and crossing cohort

Candidate `789901745495abe3f0bddbc64e71b5616cc63b96` re-reads the current dialogue after a guarded Continue click is rejected and waits through the pending page transition. During movement handoffs, the route waits for the observed result within the action deadline. Both earlier drawbridge interruptions recorded a successful hit on the guide rope, followed by a tick timeout during the forced movement. The isolated startup wave also encountered a simultaneous stall, so the pinned cohort used four fresh accounts in one local world with 60 seconds between starts. The [cohort record](underground-pass-dialogue-cohort.json) includes those snapshots and the four fresh stocked accounts on the updated candidate.

| Account | Stocked result | Lowest observed HP | Iban escape HP |
| --- | --- | ---: | ---: |
| `upassdlg11` | Completed in one invocation | 16 | 90 |
| `upassdlg12` | Stopped at Sir Jerro’s crest at 71 HP | 2 | — |
| `upassdlg13` | Completed in one invocation | 17 | 90 |
| `upassdlg14` | Completed in one invocation | 17 | 90 |

All four accounts landed across the drawbridge at 90 HP. All three accounts that reached Nilhoof recorded meeting the dwarfs in the journal, cleared the witch’s doorway, and escaped Iban. All three successful exits verified a completed journal, nine quest points, Iban’s staff, 15 death runes, 30 fire runes, and closed interfaces. [Cohort results](underground-pass-dialogue-cohort.json)

The paladin fix gives missing opponents a separate respawn budget. A saved-account replay on `1868fb3` obtained all three crests, offered them at the well, and opened the cavern at 72 HP. The grid fix heals before a step or pit exit and checks Hitpoints again after the delayed fall impact. The focused replay on `d5210a0` loaded the pit at 12 HP, climbed seven times at 32 HP or higher, and reached the far side at 45 HP. [Focused replay evidence](underground-pass-dialogue-cohort.json)

## Empty-bank preparation

The [preparation leg](underground-pass-preparation.ts) seeds an untouched Underground Pass profile in East Ardougne with Plague City and Biohazard complete. The baseline is 85 Attack, Strength, Defence, and Agility, 90 Hitpoints, 70 Ranged and Thieving, and 65 Prayer. The script opens the live bank to confirm it is empty, then acquires the kit and ends at the normal quest start tile with the journal still untouched.

```bash
bun control/bench/underground-pass-preparation.ts seed <account> <save-profile>
# Start a local world with that save profile and connect the account.
RS_ACTIVITY_AUDIT=1 bun --env-file=bots/<account>/bot.env control/bench/underground-pass-preparation.ts start <account>
# Reconnect after logout to verify the saved loadout.
RS_ACTIVITY_AUDIT=1 bun --env-file=bots/<account>/bot.env control/bench/underground-pass-preparation.ts verify <account>
```

The initial empty-bank run gathered the tools and 14 meals. The 30-minute script timeout fired while it was earning weapon coins. The last successful pickpocket added 50 coins, bringing the account to 1,607 of the 4,290 needed. The resumed run started from its saved profile, reclaimed the food, and bought a mithril two-handed sword. It reached (2584, 3294, plane 0) with 32 Hitpoints, 14 meals, 407 coins, and the untouched journal. A separate login verified the same loadout from the saved profile.

Use `resume` with the same account after an interrupted preparation run. The resumed leg checks the journal and skills before filling the missing supplies. If the stalls leave a shortfall, the route can buy food from Chadwell in West Ardougne.

The handoff requires a shortbow, at least 15 bronze arrows and 3 ropes, a tinderbox, a spade, a bucket, an approved melee weapon, 14 meals, and at least 30 Hitpoints. The [cohort record](underground-pass-dialogue-cohort.json) includes the empty-bank check and preparation results.

## Empty-bank-to-completion cohort

Four newly generated profiles used the baseline skills above, empty inventories, empty equipment slots, empty banks, zero coins, and the required completed prerequisite quests. Each started in its own local engine world on `b2890b9`. The preparation controller verified the open bank before acquiring supplies. The same player save was reloaded and verified at the quest start tile before each quest launch.

Preparation and the quest entry point run without an overall deadline. Coin-source polling keeps working while the account earns coins and can revisit a source after a dry pass. The paladin wait continues while the account is healthy and the engine ticks advance. The [cohort audit](underground-pass-empty-bank-cohort.json) records the candidate, each account’s saved handoff, completion checks, and any recovery attempts.

| Account | Empty-bank preparation and save verification | Saved HP | Saved meals |
| --- | ---: | ---: | ---: |
| `upasswait1` | 25m 58s | 32 | 14 |
| `upasswait2` | 62m 27s | 33 | 14 |
| `upasswait3` | 25m 09s | 33 | 14 |
| `upasswait4` | 72m 35s | 33 | 14 |

## Checks

- On recovery candidate `889b8c9`, all 116 focused quest tests and both type checks passed.
- The full check on `935357a` reported 754 passes and three failures. The Lite action-encoding rerun against a local engine passed. The Miscellania fixture still failed in isolation, and the Fleet Desk test received `EPERM` when opening its Unix socket.
- On candidate `7899017`, all 105 quest tests passed, including the guarded Continue and forced crossing regressions.
- After the paladin and grid regressions were added, all 107 quest tests, the repository type check, and the web-client type check passed.

- On recovery candidate `7444f54`, both type checks and all 102 quest tests passed. The full check against the local engine reported 767 passes and one failure in the Fleet Desk Unix socket test with `EPERM`.
- `bun test control/tasks/quests` returned 102 passes.
- `bun run check` passed both type checks. The latest full run reported 752 passes and three failures. Both Lite cache setup timeouts cleared in an isolated run against the local engine (15 passes). The previous full run against the local engine reported 767 passes and one failure.
- The sandbox denied the Unix socket listener in the [Fleet Desk web restart test](../dashboard-audit.test.ts#L55-L68) with `EPERM` in both full runs and in an isolated rerun using a workspace temporary directory.
