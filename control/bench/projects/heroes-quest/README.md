# Heroes’ Quest

## Agent handoff — start here

Use [Issue #201](https://github.com/notdiogenes/rs-sdk/issues/201) for the current assignment and status. The [source review](stage-reports/201-eel-oil-source-review.md) explains the representative case plan and links the separate offline screen. [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) and its [working branch](https://github.com/notdiogenes/rs-sdk/tree/codex/heroes-quest) preserve the earlier engineering and receipts.

## Delivery order for 193

**Local MVP passed. Release verification is incomplete.** Verified progression, pairs, and the completed-account rerun are linked below. [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) tracks the current results. [Case coverage](case-coverage.md) shows historical outcomes and missing setups.

| Scope | Currently qualified | Evidence and next action |
| --- | ---: | --- |
| Quest progression | **1/45** | [Fire feather](stage-reports/fire-feather.md) · [43 replayed stages](test-reports/clean.md#normal-route-checks) and two [earlier opening passes](#prior-opening-campaigns). |
| After completion | **1/1** | [10/10 fresh at 400 ms](stage-reports/rerun.md). |
| Adjacent pairs | **0/53** | Qualify both stages before pairing them. |

The [joint MVP](stage-reports/end-to-end.md) ran at 140 ms. The [six supply checks](test-reports/I02.md#common-item-checks) and [two reward checks](test-reports/Q01.md#reward-replays) are targeted examples. Repeat the MVP after relevant route changes.

1. **MVP passed.** When retesting a route change, run the [two-account control](full_cases.py) from J0. Follow both named players through the key and candlestick exchanges, both armbands and both three-item hand-ins. Confirm J15, 55 → 56 QP each, closed interfaces, clean exits, independent reloads and unchanged reruns. At a failure record each player's last effect and the first missing effect. Reproduce that transition, fix it, then retry the joint route. Keep the available game worker on this path. Skip unrelated admission campaigns, supply expansion and report refactoring.
2. **Check stages and transitions.** Walk the normal route in order, including both gang branches. Use seeded individual checks with the expected effect, next handoff and reload. Record transitions seen during continuous play. Repair actual blockers first. Run formal pairs when both parents qualify. A pending rare source can wait while testing the next independent stage.
3. **Regress likely item failures.** Start with failures seen in the MVP or earlier runs. Exercise missing or short supplies, unavailable primary stock, the first viable substitute, and loss of required trade or reward items. Check skipped routes, quantities, the next effect and the saved state. Prioritize blockers over source rank.
4. **Finish rare cases and release checks.** Queue unlikely chains such as a tenth-choice source, nested ingredients, unusual builds and compound faults here. Keep all [source cases](item-fallbacks.md), death, total loss and other required checks for sign-off. Promote a case immediately if it blocks a normal run.

### Reporting progress for Heroes’ Quest

In [#193](https://github.com/notdiogenes/rs-sdk/issues/193), lead with qualified stages and pairs. List the completed-account check separately from progression. Include the next stage, its required successes and expected refusals, and the first unresolved failure. Link the individual result.

- **Qualified** requires a current [verified campaign](../../script-project/scopes.py) covering the full plan. Only this changes the qualification totals.
- **Historical cases matched** counts each case once across revisions. A passing normal-route replay is one case. Name any remaining failure or missing setup.
- Use “clean” only for the fixture named `clean`. Distinguish missing setup, no recorded run, failed verification and an older campaign needing revalidation.

After evidence changes, refresh [case coverage](case-coverage.md#method) with `python3 -B control/bench/projects/heroes-quest/case_coverage.py --write`. Check the saved issue with [the table checker](issue_tables.py) and [handoff checker](../../script-project/main.py). Preserve [prior evidence](issue-history.md).

### Route reference

The [entry point](../../../tasks/quests/heroes-quest.ts) checks admission, applies to Achietties, reads the three objectives and [prepares the ice kit](../../../tasks/quests/heroes-quest/ice-kit.ts). The mountain route continues to the [rockslide](../../../tasks/quests/heroes-quest/rockslide.ts) and continues through the [ice lair](../../../tasks/quests/heroes-quest/ice-lair.ts) to the cavern approach. From the [glove controller](../../../tasks/quests/heroes-quest-gloves.ts) or the guild shortcut, continue to [Entrana](stage-reports/entrana.md), the [Fire Bird](stage-reports/fire-feather.md) and [Port Sarim](stage-reports/sarim-return.md). The [eel route](../../../tasks/quests/heroes-quest/eel-route.ts) continues to the [gang assignment](../../../tasks/quests/heroes-quest/gang-route.ts) and [reward](../../../tasks/quests/heroes-quest/reward.ts). [Five more replays](test-reports/clean.md#eel-fishing-black-arm-and-reward-replays) cover fishing, Katrine, the hand-in and both completion checks. The [adapter](adapter.py) verifies individual checkpoints. See [current results](#delivery-order-for-193) for the local MVP and outstanding checks. Keep Fleet Desk unregistered until a runnable quest is available. Follow the [handoff rules](../../../../docs/agents/script-project.md) and [quest gates](../../../../docs/agents/quest-development.md).

### Run the MVP first

After [setup and packing](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account), run this from the repository root. Use a clean, pinned checkout for the duration of play.

```sh
suite=control/bench/projects/heroes-quest/suite.json
out=$(mktemp -d ../heroes-mvp.XXXXXXXX)
python3 -B control/bench/script-project/main.py run "$suite" end-to-end "$out/full" \
    --engine . --jobs 1 --seed 193 --fixture-seed 262190084633637
```

Keep **observed progress** separate from **formal qualification**. A targeted replay earns zero fresh passes. Report both players’ last handoffs, exchanges, saved rewards and reruns before the gate counts. Link the revision and evidence, including failed attempts. Keep credentials and raw logs private.

Use [scoped validation](checks.md#scoped-validation) against the last qualified inputs. Retain matching passes. Identify the first changed dependency before resetting an affected row. Batch rechecks on stable inputs. Keep historical counts visible. For release, require the [normal gates](../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results), including the clean control, all applicable cases and variants, and both current parents for each pair. Leave live verification to the user.

### Fast diagnostics for 193

Use the 140 ms development replay for a quick route check or a targeted item regression. Keep release qualification at 400 ms. Select a single recorded fixture, keep the campaign seed and verify `tickMs`, `gate` and `freshGatePasses` in the summary. The setting below lasts for this one process. A passing result must read `replay` with zero fresh passes. Recheck timing-sensitive failures at 400 ms.

```sh
suite=control/bench/projects/heroes-quest/suite.json
out=$(mktemp -d ../heroes-diagnostic.XXXXXXXX)
python3 -B -c '
import runpy, sys
sys.path.insert(0, "control/bench/script-project")
import local_game
local_game.TICK_MS = 140
runpy.run_path("control/bench/script-project/main.py", run_name="__main__")
' run "$suite" end-to-end "$out/full" --engine . --jobs 1 --seed 193 --fixture-seed 262190084633637
```

For an individual item probe use the relevant cohort and its two seeds from the [source report](test-reports/I02.md). Start with observed shortages and the first feasible substitute. Keep the order in the manifest intact.

### Reproduce the Brimhaven handoff

When a later failure needs isolation, use the [joint island replay](brimhaven_replay.py). It starts Phoenix at J2 and Black Arm at J7 on the same shore. Neither has the key, candlesticks or armband. Both must play through the exchanges, return fares, rewards and saved reruns. The result in `diagnostic.json` reports zero fresh passes even on success. Keep the [full J0 control](#run-the-mvp-first) as the MVP check.

```sh
out=$(mktemp -d ../heroes-island.XXXXXXXX)
python3 -B control/bench/projects/heroes-quest/brimhaven_replay.py "$out/shore" --engine .
```

## Local results

At the [P17 report revision](https://github.com/notdiogenes/rs-sdk/commit/ce7a0d5e83983645024ee6c59ada583e4bb54287), [preflight](stage-reports/preflight.md#preflight--p17) had ten fresh successes and five expected refusals on [cea7495d](https://github.com/notdiogenes/rs-sdk/commit/cea7495d8c9d946b9b40d667688979291b66f3cf). [All 15 accounts](evidence/preflight-p17.json) reloaded. Acceptance A11 and the next [joint J0 trial](stage-reports/end-to-end.md) were pending. See [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193) for subsequent runs and [scoped validation](checks.md#scoped-validation) before reusing results.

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

The [source index](item-fallbacks.md#source-index) links each item and quantity to its ordered routes. See [tools and gloves](pickaxe-cases.md), [meals and funding](meal-cases.md) and [the two J1 feather sources](item-fallbacks.md#ice-kit-1583). Each source needs its own gameplay evidence. Earlier probes describe their recorded revisions.

## Local replay

### Inspect the current setup

Run these commands from the repository root with Python 3.12, the version used for [P17](evidence/preflight-p17.json). They read the [manifest](suite.json) and [adapter](adapter.py) without starting the engine. The [fixture inventory](fixture-coverage.md) counts the actual planned variants and distinguishes missing item setups, pending scenario tests and unexpected errors. The [source table check](item_fallbacks.py) verifies the published rows against the same manifest.

```sh
project=control/bench/projects/heroes-quest
suite="$project/suite.json"
bench=control/bench/script-project/main.py
python3 -B "$bench" list "$suite"
python3 -B "$bench" plan "$suite" preflight --seed 193
python3 -B "$project/fixture_coverage.py" --seed 193
python3 -B "$project/item_fallbacks.py"
python3 -B "$bench" run --help
```

### Requalify the opening stages only when affected

Use [Bun 1.3.14](../../../../.github/workflows/ci.yml) and complete the [four frozen installs and engine build](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account). The [bench](../../script-project/local_game.py) starts a 400 ms members world, gateway and Bun Lite client per fixture. Keep profiles, credentials and logs private.

The [runner](../../script-project/main.py) requires two passing individual results with matching inputs before a scoped pair, including a targeted paired replay. Pass them to `--qualified` in handoff order. These commands create a fresh parent directory and run the two stages and their pair serially. Retain `$runs` for the [verification command](checks.md#scoped-validation).

```sh
suite=control/bench/projects/heroes-quest/suite.json
bench=control/bench/script-project/main.py
runs=$(mktemp -d ../heroes-opening.XXXXXXXX) &&
bun test control/tasks/quests/heroes-quest.test.ts &&
python3 -B "$bench" run "$suite" preflight "$runs/preflight" --engine . --jobs 1 &&
python3 -B "$bench" run "$suite" accept "$runs/accept" --engine . --jobs 1 &&
python3 -B "$bench" run "$suite" preflight--accept "$runs/preflight--accept" \
    --qualified "$runs/preflight" "$runs/accept" --engine . --jobs 1
```

The [seed builder](heroes_seeds.py) supplies completed quest variables. [Login](../../../../server/content/scripts/login_logout/login.rs2) [recounts points](../../../../server/content/scripts/general/scripts/quests.rs2). Expect ten eligibility reads across both gang profiles and five isolated prerequisite refusals. Assert no gameplay actions, unchanged journal, points, kit and tile on reload. Use the receipt’s campaign and fixture seeds for diagnostic replays.

## Ice-kit checks

The [equipment bench](ice_bench.py) verifies the saved stage, same point total, protected kit, and one of three outcomes. A feather goes to eel preparation. Gloves go to Entrana preparation. The mountain route requires Mining 50, a usable pick, eight meals, a free slot and (2837,3517) on plane 0. Full Prayer at level 43 or higher and health above 70% are controller choices for this route. The [rockslide](../../../../server/content/scripts/areas/area_white_wolf_mountain/scripts/white_wolf_mountain.rs2) is a later checkpoint.

[Tool and glove cases](pickaxe-cases.md) · [Meals and funding](meal-cases.md) · [Loss cases](ice_death.py) · [Interrupted withdrawal](ice_restart.py) · [Unexpected dialogue](ice_dialog.py)

The [manifest tests](test_ice_manifest.py) check the ordered source declarations and starting configurations. The [admission pair](item-fallbacks.md#accept--ice-kit-1580) starts at J0. It covers pre-owned ice gloves and six pickaxe tiers in the pack, worn or in the bank. The [Fire feather pickup](../../../../server/content/scripts/quests/quest_hero/scripts/objs/fire_feather.rs2) rejects J0. Exercise a carried or banked feather on a single-stage J1 resume. The [adjacency rules](eel-sources.md#which-handoffs-are-adjacent) explain why `accept--eel-kit` is absent and when `eel-rod--eel-fish` applies.

For a single diagnostic, select the fixture from the exact cohort and campaign seed. The example runs the clean J1 case from campaign 123. For a recorded incident, match its ID and both seeds before running. Each targeted replay earns zero fresh credit.

```sh
suite=control/bench/projects/heroes-quest/suite.json
bench=control/bench/script-project/main.py
fixture=$(python3 -B "$bench" plan "$suite" ice-kit --seed 123 | python3 -B -c 'import json, sys
seed, = [row["seed"] for row in json.load(sys.stdin) if row["id"] == "clean"]
print(seed)') &&
out=$(mktemp -d ../heroes-ice.XXXXXXXX) &&
python3 -B "$bench" run "$suite" ice-kit "$out/clean" --engine . --jobs 1 --seed 123 --fixture-seed "$fixture"
```

## Route and recovery

Use the [quest journal](../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), exact item counts, plane and both partners’ state. J denotes [heroquest](../../../../server/content/pack/varp.pack) value 188’s [stage](../../../../server/content/scripts/quests/quest_hero/configs/quest_hero.constant) in a save. The [client](../../../../server/webclient/src/bot/quest-journal.ts) exposes progress colours and text. Read the journal text to distinguish intermediate stages. [Achietties](../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) requires all three items carried for credit.

1. Apply at the guild. When already underway reconcile the [feather and gloves](combat-sources.md), [eel](eel-sources.md) and armband independently. Follow feather, eel, then gang for clean starts. Skip held objectives and return to the missing item on loss. See [rockslide](../../../../server/content/scripts/areas/area_white_wolf_mountain/scripts/white_wolf_mountain.rs2), [pickaxes](../../../../server/content/scripts/skill_mining/scripts/pickaxe_checker.rs2), [repair](../../../../server/content/scripts/areas/area_falador/scripts/nurmof.rs2), [ladders](../../../../server/content/scripts/ladders+stairs/scripts/ladders.rs2) and [ships](../../../../sdk/navgrid/transports.json).
2. Establish the role from [Shield of Arrav](../../../tasks/quests/shield-of-arrav.ts) and journal text. Run two separate clients in the same disposable world. Verify partner identity and both offer and inventory deltas for each [trade](../../../../sdk/API.md). Exercise absent, late, wrong and disconnected partners, rejected trades and already-complete helpers separately. Preserve progress and reserve fare.
3. [Straven](../../../../server/content/scripts/areas/area_varrock/scripts/straven.rs2) starts the Phoenix route. Follow [Alfonse](../../../../server/content/scripts/areas/area_brimhaven/scripts/alfonse_the_waiter.rs2) and [Charlie](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/charlie_the_cook.rs2). [Katrine](../../../../server/content/scripts/areas/area_varrock/scripts/katrine.rs2) starts Black Arm. Check [armour](../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2), [papers](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/trobert.rs2) and [Garv](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/garv.rs2).
4. Black Arm gives Phoenix [Grip’s miscellaneous key](../../../../server/content/scripts/quests/quest_hero/scripts/npcs/grip.rs2), then lures Grip after Phoenix confirms position. Phoenix needs kill credit. Black Arm collects the [public drop](../../../../server/content/scripts/drop%20tables/scripts/grip.rs2), checks [two candlesticks from the chest](../../../../server/content/scripts/quests/quest_hero/scripts/locs/brimhaven_scarface_mansion.rs2) and gives Phoenix one. Each verifies their own leader’s exchange and armband reissue. Test each lost item from [ranked source cases](item-fallbacks.md), including another player taking the keyring.
5. Check J15, [one point](../../../../server/content/scripts/general/configs/quest.constant), XP, scroll closure and reload. Rerun in a new invocation. Test death twice in one invocation at the same checkpoint, loss with banked replacements and without, and either side of credit. See [test requirements](../../../../docs/agents/quest-development.md#verify-death-and-catastrophic-loss). Keep every unresolved scenario in [the suite](suite.json) pending.
