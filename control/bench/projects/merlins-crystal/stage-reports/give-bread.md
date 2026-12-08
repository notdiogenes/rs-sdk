# Merlin’s Crystal · Giving bread for Excalibur

[Issue #184](https://github.com/notdiogenes/rs-sdk/issues/184#bread-exchange-evidence) · [Run JSON](../give-bread-runs.json) · [Reports by test](../test-reports/README.md)

Enter at journal stage 4 with the Lady of the Lake’s test active. The jeweller’s door at `(3016, 3246, 0)` starts the first conversation. After a saved refusal, opening the door summons beggar 252 and the player talks to him. The game takes one loaf (2309) during the scene and awards Excalibur (35) and sets component mask 16 after the Lady’s final page. [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236) · [Bread offer, payment, and award](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L1-L51) · [Bread exchange controller](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/tasks/quests/merlins-crystal.ts#L1274)

## Gate result

**16/16 fresh passes, zero failures, zero expected blocks.** Every independently seeded account reloaded at journal stage 4 with one Excalibur and the saved reward flag. The saved-reward fixture kept its spare loaf. Candidate `8c32729` and campaign seed `209330131386693`. Elapsed times include startup and reload (14.639–402.172 seconds). [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L2995) · [Run JSON](../give-bread-runs.json)

## Tests and results

### Clean · First visit, upstairs restart, and saved sword

Seed a first visit outside the jeweller and a second start upstairs beside the ladder. Both must pay from one loaf and finish downstairs. A third start already holds a rewarded Excalibur and one spare loaf. The controller should accept that saved sword without spending the loaf or entering the scene again. [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236) · [Bread offer, payment, and award](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L1-L51) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L868)

**Passed.** One Open and one “Yes certainly.” advanced the first visit. The loaf was consumed before the Lady’s final page and the sword was confirmed at tick 46. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [32.946 s · seed 109339803595707](../give-bread-runs.json#L78)

**Passed.** One Climb-down reached `(3013, 3245, 0)` at tick 16. The controller made one real bread offer and handed off the sword at tick 47. Reloaded at `(3015, 3246, 0)` with one Excalibur and component value 20. [29.072 s · seed 7802178531086](../give-bread-runs.json#L17634)

**Passed.** The already-rewarded save made no walk, door, NPC or dialogue action at the checkpoint. The loaf and the sword each remained at one. Reloaded at `(3016, 3247, 0)` with one Excalibur and component value 20. [14.639 s · seed 235819596373838](../give-bread-runs.json#L13656)

### N01 · Denied first descent from upstairs

Start on plane 1 and intercept the first Climb-down on ladder 1746 at `(3013, 3244)`. Return `client_rejected` without sending it. The controller should rescan the ladder and confirm the real ground landing before opening the door. [Descent rejection](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L94) · [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236)

**Passed.** The first descent was rejected on plane 1 at tick 14. The real retry dispatched at tick 16 and reached the ground landing before the one door interaction. Reloaded at `(3015, 3246, 0)` with one Excalibur and component value 20. [30.417 s · seed 4414790359832](../give-bread-runs.json#L16418)

### N02 · Walk acknowledgment with unchanged position

Acknowledge the initial walk to `(3017, 3246, 0)` without forwarding it. The SDK documents successful action dispatches whose effects never appear. The controller must check its tile and use the alternate approach before interacting with the door. [Withheld walk](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L99) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/AGENTS.md#L493)

**Passed.** The first walk left the player at the seeded tile. One timeout led to an alternate approach at `(3017, 3247, 0)`, where the controller dispatched the real Open. Reloaded at `(3016, 3247, 0)` with one Excalibur and component value 20. [33.513 s · seed 232215676334698](../give-bread-runs.json#L21305)

### T01 · Missing jeweller door in the first location scan

Filter door 59 at `(3016, 3246, 0)` out of the first nearby-location scan, then return the ordinary scan result. This models a target missing from the client’s current view. The controller should reacquire the mapped door before opening it. [Location scan filtering](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L35) · [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236)

**Passed.** The target was withheld at tick 16 and restored at tick 17. One retry found the same mapped door and sent one real Open. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [31.322 s · seed 97220003442867](../give-bread-runs.json#L11352)

### I01 · Backpack with two, one, and zero free slots

Fill the backpack around one loaf and seed the altar-words flag alongside the active test. The bread is removed before the sword is added, so the payment slot should be enough. The award must leave other items and the altar-words flag intact. [Bread offer, payment, and award](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L1-L51) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L868) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L2995)

**Passed.** Free slots stayed 2→2. Bread went 1→0 and Excalibur 0→1. The saved component value changed 5→21. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 21. [31.665 s · seed 192577443933040](../give-bread-runs.json#L4619)

**Passed.** Free slots stayed 1→1. Bread went 1→0 and Excalibur 0→1. The saved component value changed 5→21. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 21. [28.189 s · seed 200438388945205](../give-bread-runs.json#L18775)

**Passed.** Free slots stayed 0→0. Bread went 1→0 and Excalibur 0→1. The saved component value changed 5→21. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 21. [30.090 s · seed 91024360813230](../give-bread-runs.json#L13826)

### I02 · Return after a refusal with no bread or coins

Seed the saved refusal flag, an empty bank, and neither coins nor bread in the backpack. The beggar’s retry requires a real loaf. The controller should obtain the loaf in game, return to the jeweller, and use the beggar’s retry offer. [Baker supply route](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/tasks/quests/merlins-crystal.ts#L1216) · [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236) · [Bread offer, payment, and award](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L1-L51)

**Passed.** Earned 15 coins and spent 12 on one loaf at the Baker. Opened the door 2 times on the verified route, talked to beggar 252, and paid the one loaf. The saved component value changed 12→28. The trace recorded 5 recovery Continues and 8 beggar-scene clicks. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 28. [402.172 s · seed 71597408202492](../give-bread-runs.json#L9408)

### D01 · Stale guard on the first offer and after a saved refusal

Substitute an expired page ID for the first affirmative click while leaving the real offer visible. The SDK should reject the guard before dispatch. The first visit must recover “Yes certainly.” The saved-refusal account should reopen the door, talk to the summoned beggar, and recover “Yes, here you go.” [Expired offer guard](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L107) · [Jeweller’s door and ladder](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/quest_arthur.rs2#L210-L236)

**Passed.** The “Yes certainly.” click returned `stale_dialog` at tick 28. A real guarded offer at tick 29 paid one loaf. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [31.207 s · seed 226502386014164](../give-bread-runs.json#L12495)

**Passed.** The first door interaction landed inside at `(3015, 3246, 0)`. The controller verified the beggar was unreachable, crossed back once, and talked to the same beggar from `(3016, 3246, 0)`. The “Yes, here you go.” click returned `stale_dialog` at tick 34. A real guarded offer at tick 35 paid one loaf. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 28. [37.194 s · seed 73837333311782](../give-bread-runs.json#L2203)

### A01 · Accepted offer without progress followed by rejection

Intercept the first two affirmative clicks. Acknowledge the first without sending it to the game and return `client_rejected` for the second. This exercises a successful dispatch result without a game effect. The controller should confirm the same offer and untouched loaf before retrying. [Intercepted offers](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L114) · [SDK dispatch notes](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/AGENTS.md#L493)

**Passed.** Both interceptions left one loaf and zero swords, at ticks 25 and 35. The third attempt was the only real affirmative click. One loaf was paid and the sword handoff occurred at tick 56. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [35.444 s · seed 38631074472050](../give-bread-runs.json#L8129)

### R01 · Sword awarded before the final result reaches the controller

Forward the real Continue on “Here is Excalibur, guard it well.” Wait until the game awards the sword and closes the dialogue, then return `timeout` in place of the result. The controller should read the inventory and finish from the committed award without repeating the click. [Timeout after award](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L125) · [Bread offer, payment, and award](https://github.com/notdiogenes/rs-sdk/blob/7dcca677966ac7c327c525c47205bdf45a183673/server/content/scripts/quests/quest_arthur/scripts/beggar.rs2#L1-L51)

**Passed.** At tick 46, bread was zero and Excalibur was one. The controller received `timeout` and handed off at tick 46 with no retry. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [33.200 s · seed 120512915010465](../give-bread-runs.json#L1120)

### R02 · Delayed offer and reward state

Hold state for 1.4 seconds when the affirmative choice first appears and again when the sword first appears. Suppress new snapshots during both holds. The controller should wait for the live choice and the observed sword. [State holds and releases](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/give-bread-faults.ts#L69) · [Checkpoint assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L868)

**Passed.** The offer release advanced tick 24→29 and held 4 frames. The reward release advanced tick 49→54 and held 4 frames. The controller made one offer after the first release and handed off at tick 54 after the second. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [36.844 s · seed 78365007110079](../give-bread-runs.json#L3519)

### Q01 · Stop at the awarded sword and reload

Start at the uncompleted test, stop on the first verified sword award, and restart the world from that save. Verify the sword, saved reward flag, unchanged journal stage, and unchanged quest points. [Checkpoint stop](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/boundary.ts#L14) · [Save assertions](https://github.com/notdiogenes/rs-sdk/blob/8c32729a8577ab3c066e4f35d5c6cf93137b16f0/control/bench/projects/merlins-crystal/adapter.py#L2995)

**Passed.** The controller emitted only `give-bread` at tick 47 and exited with code 75. The restarted world loaded one Excalibur, zero bread, and the reward flag at journal stage 4. Reloaded at `(3016, 3246, 0)` with one Excalibur and component value 20. [32.447 s · seed 198656117941523](../give-bread-runs.json#L7087)

## Earlier runs and verification

| Earlier fixture | Outcome | Observation | Elapsed | Evidence |
| --- | --- | --- | --- | --- |
| `clean-mapped` | Failed | The prior controller exited at journal stage 4 without triggering the beggar scene. | 10.558 s | [Run record](../give-bread-runs.json#L22525) |
| `clean-mapped` | Replay pass | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 29.550 s | [Run record](../give-bread-runs.json#L22683) |
| `clean-alternate` | Replay pass | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 28.783 s | [Run record](../give-bread-runs.json#L22874) |
| `d01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.982 s | [Run record](../give-bread-runs.json#L23064) |
| `beggar-retry-with-bread` | Failed | The sword handoff occurred. The Open took the player inside and the beggar stayed outside. The run lacked verified recovery evidence for the second crossing, which the final controller now records before returning outside. | 30.342 s | [Run record](../give-bread-runs.json#L23190) |
| `clean-mapped` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.373 s | [Run record](../give-bread-runs.json#L24519) |
| `a01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 38.644 s | [Run record](../give-bread-runs.json#L24645) |
| `i01-give-bread-two-free` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 32.701 s | [Run record](../give-bread-runs.json#L24773) |
| `q01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 32.726 s | [Run record](../give-bread-runs.json#L25175) |
| `n01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 32.758 s | [Run record](../give-bread-runs.json#L25301) |
| `i01-give-bread-full` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 30.005 s | [Run record](../give-bread-runs.json#L25429) |
| `t01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 32.673 s | [Run record](../give-bread-runs.json#L25855) |
| `n02-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 35.612 s | [Run record](../give-bread-runs.json#L25981) |
| `resume-with-excalibur` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 16.567 s | [Run record](../give-bread-runs.json#L26107) |
| `clean-alternate` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 31.010 s | [Run record](../give-bread-runs.json#L26247) |
| `i02-give-bread` | Failed | The character bought a loaf, gave it to the beggar and received Excalibur. The earlier rule counted the real Draynor bank booth’s Use-quickly interaction among the doors. The corrected rule verifies the bank, travel doors, Baker, and jeweller by their own observed interactions. | 384.487 s | [Run record](../give-bread-runs.json#L26373) |
| `r01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 31.933 s | [Run record](../give-bread-runs.json#L28842) |
| `i01-give-bread-one-free` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 30.972 s | [Run record](../give-bread-runs.json#L28970) |
| `r02-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 34.909 s | [Run record](../give-bread-runs.json#L29384) |
| `beggar-retry-with-bread` | Failed | The diagnostic checkout lacked the RSMod pathfinder dependency. The controller did not start. | 7.196 s | [Run record](../give-bread-runs.json#L29572) |
| `beggar-retry-with-bread` | Failed | The sword handoff occurred. The Open took the player inside and the beggar stayed outside. The run lacked verified recovery evidence for the second crossing, which the final controller now records before returning outside. | 30.258 s | [Run record](../give-bread-runs.json#L29681) |
| `beggar-retry-with-bread` | Replay pass | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.455 s | [Run record](../give-bread-runs.json#L31035) |
| `n02-give-bread` | Failed | Lite attachment did not produce advancing game ticks: process 304 exited 1 | 10.132 s | [Run record](../give-bread-runs.json#L31221) |
| `beggar-retry-with-bread` | Failed | Lite attachment did not produce advancing game ticks: process 271 exited 1 | 10.575 s | [Run record](../give-bread-runs.json#L31234) |
| `d01-give-bread` | Failed | Lite attachment did not produce advancing game ticks: process 320 exited 1 | 10.182 s | [Run record](../give-bread-runs.json#L31247) |
| `t01-give-bread` | Failed | Lite attachment did not produce advancing game ticks: process 255 exited 1 | 10.424 s | [Run record](../give-bread-runs.json#L31260) |
| `clean-mapped` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 34.187 s | [Run record](../give-bread-runs.json#L31342) |
| `r02-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 37.547 s | [Run record](../give-bread-runs.json#L31468) |
| `clean-alternate` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.869 s | [Run record](../give-bread-runs.json#L31596) |
| `n02-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 38.464 s | [Run record](../give-bread-runs.json#L31722) |
| `n01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 34.104 s | [Run record](../give-bread-runs.json#L31848) |
| `q01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.231 s | [Run record](../give-bread-runs.json#L31974) |
| `t01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 34.680 s | [Run record](../give-bread-runs.json#L32100) |
| `i01-give-bread-full` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 35.299 s | [Run record](../give-bread-runs.json#L32228) |
| `i01-give-bread-one-free` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 31.154 s | [Run record](../give-bread-runs.json#L32656) |
| `resume-with-excalibur` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 18.430 s | [Run record](../give-bread-runs.json#L33070) |
| `i02-give-bread` | Failed | The account reached the sword handoff after eight beggar clicks. The assertion also counted five Continues from pickpocketing on the supply route. The next checker scopes dialogue by the jeweller Open. | 383.823 s | [Run record](../give-bread-runs.json#L33208) |
| `i01-give-bread-two-free` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 29.421 s | [Run record](../give-bread-runs.json#L35509) |
| `a01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 32.326 s | [Run record](../give-bread-runs.json#L35911) |
| `r01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 30.632 s | [Run record](../give-bread-runs.json#L36037) |
| `d01-give-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 29.570 s | [Run record](../give-bread-runs.json#L36163) |
| `beggar-retry-with-bread` | Pass in failed campaign | The account stopped at the exchange and reloaded with one sword and the saved reward flag. | 33.333 s | [Run record](../give-bread-runs.json#L36289) |

The disk-limited campaign recorded four client-start failures and twelve incomplete fixtures. Its run directory filled before the first four clients could attach. [Raw campaign history](../give-bread-runs.json)

Earlier attempts contributed zero fresh gate credit. All 168 quest unit tests and seven bench unit tests passed. Two opt-in bench tests were skipped. The root typecheck reported the same 21 diagnostics as the prior checkpoint. [Checks and earlier receipts](../give-bread-runs.json)
