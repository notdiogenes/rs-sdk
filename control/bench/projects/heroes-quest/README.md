# Heroes’ Quest

## Agent handoff — start here

Use [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) for the next assignment. Resume [codex/heroes-quest](https://github.com/notdiogenes/rs-sdk/tree/codex/heroes-quest) from the [main baseline](https://github.com/notdiogenes/rs-sdk/commit/3e71c9c502148211f63162df9d198a967b346b02). The [entry point](../../../tasks/quests/heroes-quest.ts) checks admission, applies to Achietties, reads the three objectives and [prepares the ice kit](../../../tasks/quests/heroes-quest/ice-kit.ts). The mountain route continues to the [rockslide](../../../tasks/quests/heroes-quest/rockslide.ts) and continues through the [ice lair](../../../tasks/quests/heroes-quest/ice-lair.ts) to the cavern approach. From the [glove controller](../../../tasks/quests/heroes-quest-gloves.ts) or the guild shortcut, continue to [Entrana](stage-reports/entrana.md), the [Fire Bird](stage-reports/fire-feather.md) and [Port Sarim](stage-reports/sarim-return.md). The [eel route](../../../tasks/quests/heroes-quest/eel-route.ts) continues to the [gang assignment](../../../tasks/quests/heroes-quest/gang-route.ts) and [reward](../../../tasks/quests/heroes-quest/reward.ts). [Five more replays](test-reports/clean.md#eel-fishing-black-arm-and-reward-replays) cover fishing, Katrine, the hand-in and both completion checks. The [adapter](adapter.py) verifies individual checkpoints. Continuous play and fresh qualification remain pending. Keep Fleet Desk unregistered until a runnable quest is available. Follow the [handoff rules](../../../../docs/agents/script-project.md) and [quest gates](../../../../docs/agents/quest-development.md).

## Local results

[Deck and shore restarts](stage-reports/entrana.md#deck-and-shore-replays) passed on 87e43ac. Restricted gear on deck and a full pack ashore produced the expected blocks. Both mainland probes failed on that revision. The [surface approach](stage-reports/entrana.md#surface-route-replays), [Fire Bird](stage-reports/fire-feather.md#surface-route-replays) and [return and recovery](stage-reports/sarim-return.md#surface-route-replays) passed seven replays on e14d70e. Direct tests of the [route](../../../tasks/quests/heroes-quest.ts) and the [fixture verifier](heroes_feather.py) are separate from local gameplay.

## Prior opening campaigns

[Preflight P14](stage-reports/preflight.md) passed on [3600346](https://github.com/notdiogenes/rs-sdk/commit/36003467391ed620b543221658b4d7743c09f91c) with 10 fresh successes, five expected refusals and 15 verified reloads. [Acceptance A9](stage-reports/accept.md) passed all 14 fresh cases on [77a34e3](https://github.com/notdiogenes/rs-sdk/commit/77a34e3a910be37539cbfcd95befc6c3e54e927e). [Preflight through acceptance PA9](stage-reports/preflight--accept.md) passed 13/13 on [c211d1f](https://github.com/notdiogenes/rs-sdk/commit/c211d1f0979ad9785db799b2525c1710f37c790e). The [Entrana change](entrana-impact.json) marked these stages for rechecking. See the [current procedure](checks.md#scoped-validation).

[Ice gloves](stage-reports/ice-gloves.md) passed one clean replay on `ce4ecbe`. The player started with 99 Prayer and reloaded west of the slide with one pair of gloves and zero Prayer. The [interrupted stall](stage-reports/ice-kit.md#interrupted-stall-diagnostic) also passed its separate diagnostic. Neither result qualifies a fresh stage.

[Four funding cases](stage-reports/ice-kit.md#scoped-coin-replays) passed on their original seeds. [Check the outstanding cases](checks.md#recheck-failed-ice-routes-on-the-current-checkout) before starting a fresh campaign. The complete ice-kit gate remains pending.

### Historical openings on 99cb0ec

The [tool source fix](checks.md#source-after-healing) and [rockslide integration](rockslide.py) change the controller and bench checksums. On [99cb0ec](https://github.com/notdiogenes/rs-sdk/commit/99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90), [preflight p12](evidence/preflight-p12.json) passed 10/10 with five expected refusals. All 15 new saves passed the version, CRC and SHA-256 checks. [Acceptance a8](evidence/accept-a8.json) passed 14/14, including two deaths and two returns without relaunch. [Preflight through acceptance](evidence/preflight--accept-pa8.json) passed 13/13. Every pair recorded both handoffs in one invocation. All 42 accounts across these three campaigns used different seeds and reloaded from new saves. Keep the ice-kit pair pending until its individual gates pass. The [slide cases](rockslide_cases.py) include 18 positive cases, two refusals and 18 paired cases. [Regression tests](test_rockslide.py) cover the plans and verifier only. See the [live diagnostics](stage-reports/rockslide.md) and [restart and visibility replays](checks.md#rockslide-restart-and-visibility). Fresh stage and pair results are tracked separately.

### Previous opening gates

On [a192f57](https://github.com/notdiogenes/rs-sdk/commit/a192f5748509e0238e08b857d65416f7636b80a5), [preflight p11](evidence/preflight-p11.json) passed 10/10 with five expected refusals. All 15 checkpoints were new version 10 saves with valid CRCs. [Interrupted p10](evidence/preflight-p10.json) earned no credit. [Acceptance](evidence/accept-a7.json) passed 14/14, including two deaths and returns in the same invocation. [Preflight through acceptance](evidence/preflight--accept-pa7.json) passed 13/13. Every pair recorded both handoffs in one invocation. All 42 accounts across these three campaigns used different seeds and reloaded from new saves. [Setup and checks](checks.md#opening-checks-on-a192f57) · [Supply replays](checks.md#recheck-failed-ice-routes-on-the-current-checkout) · [Rockslide helper in isolation](checks.md#rockslide-helper-in-isolation).

### Earlier results

On [e111c59](https://github.com/notdiogenes/rs-sdk/commit/e111c59fd8cadbc1b22fa6af98da70dfe7bb415d), [preflight](stage-reports/preflight.md) passed 10/10 plus five expected blocks after the separate [54-point replay](evidence/preflight-r7.json). [Acceptance](stage-reports/accept.md) passed 14/14, including two deaths and returns to Achietties in one invocation. The original [missed talk](evidence/preflight--accept-rp52887566430338.json) and [clean entry](evidence/preflight--accept-rp277472082445944.json) both passed without fresh credit. The [fresh pair](evidence/preflight--accept-pa4.json) passed 13/13 with the same checksums, including two returns to the guild in one invocation. See the [replay list](checks.md#reproduce-the-ice-kit-setbacks) for the ice-kit diagnostics.

### Earlier campaigns

The pinned [1151cee build](https://github.com/notdiogenes/rs-sdk/commit/1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449) uses the same code and suite checksums for the three fresh campaigns.

| Checkpoint | Fresh cases | Receipt set |
| --- | --- | --- |
| [Preflight](stage-reports/preflight.md) | 10/10 plus five expected prerequisite blocks | [p6](evidence/preflight-p6.json) |
| [Acceptance](stage-reports/accept.md) | 14/14 including two deaths in one run | [a3](evidence/accept-a3.json) |
| [Preflight through acceptance](stage-reports/preflight--accept.md) | 13/13 with both handoffs in one invocation | [pa3](evidence/preflight--accept-pa3.json) |

[Missed conversation](evidence/preflight--accept-r3talk.json) and [clean entry](evidence/preflight--accept-r3clean.json) both passed their original seeds. Neither contributes to the fresh count. The [interrupted preflight](evidence/preflight-p5.json) also has zero fresh credit.

[Ice-kit probes](stage-reports/ice-kit.md) · [Individual tests](test-reports/README.md) · [Checks](checks.md)

The [source matrix](item-fallbacks.md) covers 460 ice-kit routes. The [manifest](suite.json) supplies 121 [tool setups](pickaxe-cases.md), 323 meal and 16 [funding setups](meal-cases.md). Each still requires its own gameplay evidence. Earlier probes refer to their recorded revisions.

## Local replay

From the repository root use Python 3.9+ and [Bun 1.3.14](../../../../.github/workflows/ci.yml). Complete the [four frozen installs and engine build](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account). The [bench](../../script-project/local_game.py) starts a 400 ms members world, gateway and Bun Lite client per fixture. Use a new output directory. Keep raw profiles, credentials and logs private.

```sh
suite=control/bench/projects/heroes-quest/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" list "$suite"
python3 "$bench" plan "$suite" preflight --seed 123
bun test control/tasks/quests/heroes-quest.test.ts
python3 "$bench" run "$suite" preflight ../heroes-preflight --engine . --jobs 2
```

The [seed builder](heroes_seeds.py) supplies completed quest variables. [Login](../../../../server/content/scripts/login_logout/login.rs2) [recounts points](../../../../server/content/scripts/general/scripts/quests.rs2). Expect ten eligibility reads across both gang profiles and five isolated prerequisite refusals. Assert no gameplay actions, unchanged journal, points, kit and tile on reload. Use the receipt’s campaign and fixture seeds for diagnostic replays.

## Ice-kit checks

The [equipment bench](ice_bench.py) verifies the saved stage, same point total, protected kit, and one of three outcomes. A feather goes to eel preparation. Gloves go to Entrana preparation. The mountain route requires Mining 50, a usable pick, eight meals, a free slot and (2837,3517) on plane 0. Full Prayer at level 43 or higher and health above 70% are controller choices for this route. The [rockslide](../../../../server/content/scripts/areas/area_white_wolf_mountain/scripts/white_wolf_mountain.rs2) is a later checkpoint.

[Tool and glove cases](pickaxe-cases.md) · [Meals and funding](meal-cases.md) · [Loss cases](ice_death.py) · [Interrupted withdrawal](ice_restart.py) · [Unexpected dialogue](ice_dialog.py)

The [manifest tests](test_ice_manifest.py) check 460 source fixtures against the ordered declarations and generate the starting saves for all 481 individual and 19 paired cases. These checks establish setup only. Select individual diagnostics from the [plan](suite.json) while unresolved cases remain. Each targeted replay earns zero fresh credit. Use a new directory for every run.

```sh
suite=control/bench/projects/heroes-quest/suite.json
bench=control/bench/script-project/main.py
python3 "$bench" plan "$suite" ice-kit --seed 123
fixture=$(python3 -c 'import json,sys
sys.path.insert(0,"control/bench/script-project")
from suite import plan
print(next(row["seed"] for row in plan(json.load(open(sys.argv[1])), "ice-kit", 123) if row["id"]=="clean"))' "$suite")
python3 "$bench" run "$suite" ice-kit ../heroes-ice-clean --engine . --jobs 1 --seed 123 --fixture-seed "$fixture"
```

## Route and recovery

Use the [quest journal](../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), exact item counts, plane and both partners’ state. J denotes [heroquest](../../../../server/content/pack/varp.pack) value 188’s [stage](../../../../server/content/scripts/quests/quest_hero/configs/quest_hero.constant) in a save. The [client](../../../../server/webclient/src/bot/quest-journal.ts) exposes progress colours and text. Read the journal text to distinguish intermediate stages. [Achietties](../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) requires all three items carried for credit.

1. Apply at the guild. When already underway reconcile the [feather and gloves](combat-sources.md), [eel](eel-sources.md) and armband independently. Follow feather, eel, then gang for clean starts. Skip held objectives and return to the missing item on loss. See [rockslide](../../../../server/content/scripts/areas/area_white_wolf_mountain/scripts/white_wolf_mountain.rs2), [pickaxes](../../../../server/content/scripts/skill_mining/scripts/pickaxe_checker.rs2), [repair](../../../../server/content/scripts/areas/area_falador/scripts/nurmof.rs2), [ladders](../../../../server/content/scripts/ladders+stairs/scripts/ladders.rs2) and [ships](../../../../sdk/navgrid/transports.json).
2. Establish the role from [Shield of Arrav](../../../tasks/quests/shield-of-arrav.ts) and journal text. Run two separate clients in the same disposable world. Verify partner identity and both offer and inventory deltas for each [trade](../../../../sdk/API.md). Exercise absent, late, wrong and disconnected partners, rejected trades and already-complete helpers separately. Preserve progress and reserve fare.
3. [Straven](../../../../server/content/scripts/areas/area_varrock/scripts/straven.rs2) starts the Phoenix route. Follow [Alfonse](../../../../server/content/scripts/areas/area_brimhaven/scripts/alfonse_the_waiter.rs2) and [Charlie](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/charlie_the_cook.rs2). [Katrine](../../../../server/content/scripts/areas/area_varrock/scripts/katrine.rs2) starts Black Arm. Check [armour](../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2), [papers](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/trobert.rs2) and [Garv](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/garv.rs2).
4. Black Arm gives Phoenix [Grip’s miscellaneous key](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/grip.rs2), then lures Grip after Phoenix confirms position. Phoenix needs kill credit. Black Arm collects the [public drop](../../../../server/content/scripts/drop%20tables/scripts/grip.rs2), checks [two candlesticks from the chest](../../../../server/content/scripts/quests/quest_hero/scripts/locs/brimhaven_scarface_mansion.rs2) and gives Phoenix one. Each verifies their own leader’s exchange and armband reissue. Test each lost item from [ranked source cases](item-fallbacks.md), including another player taking the keyring.
5. Check J15, [one point](../../../../server/content/scripts/general/configs/quest.constant), XP, scroll closure and reload. Rerun in a new invocation. Test death twice in one invocation at the same checkpoint, loss with banked replacements and without, and either side of credit. See [test requirements](../../../../docs/agents/quest-development.md#verify-death-and-catastrophic-loss). Keep every unresolved scenario in [the suite](suite.json) pending.
