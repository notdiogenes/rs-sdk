# Heroes’ Quest kickoff checks

## Current setup and source checks

Run [the setup commands](README.md#inspect-the-current-setup) on the checkout under review. The [fixture inventory](fixture-coverage.md) derives stage, adjacent pair and end-to-end totals from the current graph. The [source index](item-fallbacks.md#source-index) counts each item once per cohort and ranks its sources. Keep source cases, expanded fixture variants and live outcomes separate.

The [ce7a0d5 manifest](https://github.com/notdiogenes/rs-sdk/blob/ce7a0d5e83983645024ee6c59ada583e4bb54287/control/bench/projects/heroes-quest/suite.json) listed 46 stages, 53 pairs and one end-to-end group. Its [item index](https://github.com/notdiogenes/rs-sdk/blob/ce7a0d5e83983645024ee6c59ada583e4bb54287/control/bench/projects/heroes-quest/item-fallbacks.md#source-index) covered 197 item rows, 99 distinct IDs and 1,637 ranked sources. The [earlier 54-pair graph](#earlier-kickoff-checks) included `accept--eel-kit`. [J0 cannot supply a Fire feather](eel-sources.md#which-handoffs-are-adjacent). Exercise `accept--ice-kit` at J0 and the two [owned feather cases](item-fallbacks.md#ice-kit-1583) on J1 resumes.

At that revision, the planner expanded 481 individual ice-kit fixtures, including 462 source checks, and 35 admission-to-ice fixtures, including 21 source checks. To inspect the chosen revision without launching a world, run the following from the repository root.

```sh
project=control/bench/projects/heroes-quest
for cohort in ice-kit accept--ice-kit
do
    python3 -B control/bench/script-project/main.py plan "$project/suite.json" "$cohort" --seed 193 |
        python3 -B -c 'import json, sys
rows = json.load(sys.stdin)
print(sys.argv[1], len(rows), "variants,", sum("supplyTarget" in r for r in rows), "sources")' "$cohort"
done
python3 -B -m unittest discover -s "$project" -p test_ice_manifest.py
python3 -B -m unittest discover -s "$project" -p test_fixture_coverage.py
python3 -B -m unittest discover -s "$project" -p test_item_fallbacks.py
```

## Ice supply and glove regressions

[Comparison against 387b72a](ice-scope-impact.json) retained both opening stages and their pair. All three receipt indexes verified together after the changes. Four ice stages and four pairs require new checks. [Coin fixtures](test_ice_manifest.py) record the bronze pickaxe exclusions at generation time. The controller launch uses those exact options. All 481 case IDs and seeds stayed in order. Only the 16 funding cases changed.

[Glove recovery](../../../tasks/quests/heroes-quest-gloves.ts) keeps a pending pickup local to one encounter. [Controller tests](../../../tasks/quests/heroes-quest-gloves.test.ts) exercise delayed inventory with and without a dialogue, reject two gloves and check reserve diagnostics. [Bench tests](test_ice_gloves.py) require the dispatch on both the individual and paired paths even after a delayed gain. The five Bun files passed 77 tests with 417 assertions, the project passed 75 Python tests and the glove controller, tests and guard preload passed strict type checking.

### Interrupted Rellekka stall

The [first diagnostic](evidence/diagnostics/ice-kit-interruption-01.json) failed. Its local staging copy on top of `77a34e3` required exactly two attempts. The controller made three attempts with two retreats and gained one lobster. The original probe stopped recording guard checks too early. This run has no reload credit.

The [updated probe](viking_guard.py) uses a separate case and a temporary copy of the adapter. The [local engine preload](viking-guard.ts) places a short-lived guard at the first native check and records each subsequent hunt and challenge. The verifier checks the player’s outbound walk, ten-tick wait and return for each retry, followed by the normal meal and saved-kit checks. This diagnostic uses controlled reward rolls and grants no fresh or regular replay credit.

```bash
python3 -B control/bench/projects/heroes-quest/viking_guard.py ../heroes-guard --engine .
```

The [revised guard diagnostic](evidence/diagnostics/ice-kit-interruption-02.json) passed. [Five offline regressions](test_viking_guard.py) exercised missing and repeated interceptions, short waits, bad dispatches and premature rewards. [The replay test](test_ice_replays.py) keeps isolated diagnostics outside the regular ledger.

[Four targeted coin cases](stage-reports/ice-kit.md#scoped-coin-replays) passed with fresh credit zero. The [replay checker](ice_replays.py) removed only the four matching IDs and seed pairs from the eleven pending on `ce4ecbe`. Seven still require regular checks. The normal Viking stall replay is among them. All 80 project tests passed with the new evidence present.

The [audit item label report and proposed patch](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7651948105) cover backpack, bank, shop and equipment slots. The temporary SDK edit changed all 11 Heroes rows in the impact comparison. The shared SDK remains unchanged.

## Scoped validation

For [a scoped comparison](../../../../docs/agents/scoped-validation.md#decide-what-to-rerun), use the candidate SHA from the last qualified receipt for the stage under review. This example compares the checkout with the candidate in [P17](evidence/preflight-p17.json). A removed edge appears in a cross-revision comparison even when it is absent from the current plan.

```sh
project=control/bench/projects/heroes-quest
base=$(python3 -B -c 'import json, sys
print(json.load(open(sys.argv[1]))["candidate"])' "$project/evidence/preflight-p17.json") &&
python3 -B control/bench/script-project/impact.py "$project/suite.json" --base "$base"
```

Qualify each affected stage before its pair. Use the `runs` directory created by [the opening example](README.md#requalify-the-opening-stages-only-when-affected) to verify all three results against the checkout. Targeted diagnostic replays earn zero fresh credit.

```sh
python3 -B control/bench/script-project/impact.py control/bench/projects/heroes-quest/suite.json \
    --cohort preflight --cohort accept --cohort preflight--accept \
    --verify "$runs/preflight" "$runs/accept" "$runs/preflight--accept"
```

The [Entrana impact report](entrana-impact.json) lists the older P14, A9 and PA9 inputs for recheck. Their results describe the commits below.

### Earlier comparisons

[PA9](stage-reports/preflight--accept.md) used [P14](evidence/preflight-p14.json) and [A9](evidence/accept-a9.json) as qualified inputs on [c211d1f](https://github.com/notdiogenes/rs-sdk/commit/c211d1f0979ad9785db799b2525c1710f37c790e). All [13 accounts](evidence/preflight--accept-pa9.json) passed the transition from J0 through eligibility to J1 in one invocation. The paired result and its two parent checksums verified together. Seed `48894799489845` includes two deaths in one run, both gang paths and a full inventory.

[Acceptance A9](stage-reports/accept.md) passed all 14 fresh cases on [77a34e3](https://github.com/notdiogenes/rs-sdk/commit/77a34e3a910be37539cbfcd95befc6c3e54e927e). The [scope comparison](accept-scope-impact.json) found a missing [stale-frame fixture dependency](test_admission_scope.py) in acceptance. Both adjacent pairs changed through their acceptance input. Eight rows retained their checksums. The [14 receipts](evidence/accept-a9.json) include 14 distinct saved checkpoints with valid CRCs and 27 to 37 observed SDK methods per account. Both individual results passed verification together. The controller tests passed 73 cases with 386 assertions. All 72 project tests and 27 offline runner tests passed. The offline run skipped two live smoke tests.

[Preflight P14](stage-reports/preflight.md) ran on [3600346](https://github.com/notdiogenes/rs-sdk/commit/36003467391ed620b543221658b4d7743c09f91c) with a packed local engine, Bun 1.3.14, Python 3.12.16, two jobs and 400 ms ticks. The [15 receipts](evidence/preflight-p14.json) contain 10 fresh successes, five expected refusals, zero failures and zero incomplete cases. Each save was verified on reload. All 15 controllers observed the same 14 SDK methods. The checkout verifier accepted the exported index.

[Comparison results](scope-regression.json) · [Rules and commands](../../../../docs/agents/scoped-validation.md) · [Runner tests](../../script-project/test_scopes.py)

| Input change | Results |
| --- | --- |
| [99cb0ec to 541ae11](https://github.com/notdiogenes/rs-sdk/compare/99cb0ec...541ae11) | Of the six rows compared, only rockslide and ice-kit through rockslide changed. The first differences were `rockslide-faults.ts` and `rockslide.py`. Preflight 10/10 plus five refusals, acceptance 14/14 and their pair 13/13 retained their historical classifications. Ten ice-kit replays remained diagnostic with zero fresh credit. |
| Edit only `BotSDK.sendTogglePrayer` in an isolated copy of [69be17a](https://github.com/notdiogenes/rs-sdk/commit/69be17a33d7366156bc5f6646ed2a4a506bc41dd) | 16 of 49 task entry points changed. Preflight, acceptance and their pair stayed unchanged. The four later stages and four remaining pairs changed. |
| Edit only `BotSDK.waitForStateUpdate` in a separate copy of the same revision | All six Heroes stages and all five pairs changed. Four of 49 task entry points changed. |
| [3600346 to 69be17a](https://github.com/notdiogenes/rs-sdk/compare/3600346...69be17a) · receipts and reports only | All 49 scripts and 11 Heroes rows stayed unchanged. |

The two SDK experiments replaced the prayer action reason with `test` and the state wait with 5001 ms, respectively, in temporary source snapshots. Neither edit was applied to the live controller. Historical results describe their named revisions only. New scoped pairs require two current individual passes. A historical comparison alone does not qualify a pair.

The five Bun controller test files passed 73 tests with 386 assertions. The project passed 71 Python tests. The shared runner passed 27 offline tests and both [live smoke tests](../../script-project/test_live.py) in separate runs. The Tutorial Island exit passed all ten fresh accounts and Doric’s Quest passed one end-to-end run.

Run from the repository root after [installing the dependencies](../../../../docs/agents/scoped-validation.md#declare-a-checkpoint). The historical check requires both named commits locally. The P14, A9 and PA9 verification below illustrates stale inputs and can fail on a later revision.

```bash
bench=control/bench/script-project
h=control/bench/projects/heroes-quest
python3 "$bench/impact.py" "$h/suite.json" --cohort preflight --cohort accept --cohort preflight--accept --verify "$h/evidence/preflight-p14.json" "$h/evidence/accept-a9.json" "$h/evidence/preflight--accept-pa9.json"
python3 "$bench/impact.py" "$h/suite.json" --base 99cb0ec --head 541ae11 \
  --cohort preflight --cohort accept --cohort preflight--accept --cohort ice-kit \
  --cohort rockslide --cohort ice-kit--rockslide \
  --legacy "$h"/evidence/{preflight-p12,accept-a8,preflight--accept-pa8,ice-kit-purse3,ice-kit-bank3,ice-kit-citizen3,ice-kit-rogue3,ice-kit-iron4,ice-kit-egg3,ice-kit-pot3,ice-kit-guild3,ice-kit-loss3,ice-kit-castle3}.json
python3 -m unittest discover -s "$bench"
python3 -m unittest discover -s "$h"
bun test control/tasks/quests/heroes-quest{,-gloves}.test.ts control/tasks/quests/heroes-quest/*.test.ts
```

## Earlier kickoff checks

These counts belong to the original read-only preflight campaign. Use [current setup and source checks](#current-setup-and-source-checks) to select a new case.

The [candidate and SHA-256 values](evidence/preflight.json) identify the tested controller, suite and runner. These results apply to the read-only entry checkpoint. [Next assignment](ISSUE.md) · [Test reports](test-reports/README.md)

| Check | Outcome |
| --- | --- |
| [Local preflight](stage-reports/preflight.md) | 10 fresh passes, 5 expected refusals, 0 failures, 0 incomplete. Two isolated worlds at a time. No hosted account. |
| [Controller tests](../../../tasks/quests/heroes-quest.test.ts) | 3 passed. The unit test for respawn checks the observation guard. Same-run death during gameplay is still pending. |
| Quest regression suite | 207 passed, 0 failed across 23 files. |
| [Python bench tests](../../script-project) | 16 passed. Two optional live examples skipped. |
| Manifest and evidence | The kickoff manifest had 46 individual checkpoints, 54 pairs and one end-to-end group. All 15 preflight cases reproduced from the saved campaign seed. All recorded candidate and suite file digests matched. |
| [Supply plan](item-fallbacks.md) | The kickoff plan had 121 item rows covering 99 distinct [object IDs](../../../../server/content/pack/obj.pack). All 1,149 source cases pointed to their declared item, source and required checks. No in-game I02 credit. |
| [Runner checks](../../script-project/main.py) | The handoff validator passed. The list and preflight plan commands ran successfully. |
| TypeScript | Root and web client type checks passed. |

## Reproduce

When updating [Issue #193](https://github.com/notdiogenes/rs-sdk/issues/193), save its complete proposed Markdown body to `../heroes-issue.md` relative to the repository root. [ISSUE.md](ISSUE.md) links to the public tracker. The [handoff validator](../../../../docs/agents/script-project.md#mandatory-agent-handoff) needs the full body.

```sh
python3 -B control/bench/script-project/main.py check-handoff ../heroes-issue.md
```

From the repository root after [setup](README.md#local-replay), run the project and shared checks.

```sh
python3 -m unittest discover -s control/bench/script-project
python3 -B -m unittest discover -s control/bench/projects/heroes-quest
bun test control/tasks/quests/
LITE_TEST_ORIGIN=http://127.0.0.1:8888 bun run check
```

Use a writable temporary directory and a running local engine at the specified port for the final command.

## Repository-wide result

The full check remains open. Automatic approval review stopped the original run when the [Lite setup](../../../../server/webclient/src/lite/action-encoding.test.ts#L35-L49) used its hosted default. Two setup hooks timed out. With the origin set to the local revision 289 engine, all 20 focused tests passed. The four web-client directories then returned 186 passes and 5 failures, including missing temporary directories. Retrying all four directories against the disposable local world with a writable TMPDIR produced **191 passed, 0 failed** across 30 files.

The [Fleet Desk restart test](../../../dashboard-audit.test.ts#L167-L175) failed to bind its Unix socket with EPERM both in the full run and on a focused rerun using a workspace temporary directory. No change to Fleet Desk or its tests was made.

## Application candidate

The [restart and interruption probes](accept-faults.ts) cover a pending journal receipt, rejected and ineffectual talk, a stale option, a delayed application click and reported movement without a position change. The [adapter](adapter.py) checks the role, the saved stage, 55 points, pack, equipment, choices and fresh life. [Two-death diagnostics](test-reports/C01.md) count separately from fresh worlds.

The root type check passed. The [bench](../../script-project) ran 18 tests with 2 optional examples skipped. The following command passed 391 tests across 27 files, including the [pickaxe](../../../tasks/mining-pickaxes.test.ts) and [meal](../../../tasks/quest-meals.test.ts) source simulations. These simulations carry no live I02 credit.

```sh
bun test control/tasks/quests/ control/tasks/quest-meals.test.ts control/tasks/mining-pickaxes.test.ts sdk/test/toolkit-travel.test.ts sdk/test/travel-route.test.ts
```

## Interrupted observations

Two accounts on [the original pair](stage-reports/preflight--accept.md) exited during a two-tick dialogue wait. [Shared dialogue handling](../../../tasks/quests/shared.ts) now waits for a fresh advancing frame in the same life after this observation expires. It checks the current page before any additional click. [Cancellation and same-life tests](../../../tasks/quests/dialogue-observation.test.ts) passed along with the other quest tests, 213 in all. The root type check passed. [Fresh preflight](evidence/preflight-p4.json) and [14 acceptance receipts](evidence/accept-a2.json) include separate [interruptions before and after the final dialogue closes](test-reports/D01.md).

### Replay the original two failures

Both [talk without effect](evidence/preflight--accept-retry-zero.json) and [clean](evidence/preflight--accept-retry-clean.json) passed with the earlier fixture definitions on the new candidate. Each verified a single application and journal stage 1 after reload. The additional gap cases change the shuffled seed assignment. The historical run used the [original case list](https://github.com/notdiogenes/rs-sdk/blob/702b22a567b6456a6473fbbc7aaf62d73596121a/control/bench/projects/heroes-quest/suite.json) with the candidate adapter. Each diagnostic creates a new output directory and earns zero fresh credit.

Recover those IDs from the archived manifest without changing the working copy. Its campaign associates `talk-zero` with `52887566430338` and `clean` with `277472082445944`. A [new paired campaign](README.md#requalify-the-opening-stages-only-when-affected) requires both qualified parents and the current manifest.

```sh
suite=control/bench/projects/heroes-quest/suite.json
git show "702b22a567b6456a6473fbbc7aaf62d73596121a:$suite" | python3 -B -c 'import json, sys
sys.path.insert(0, "control/bench/script-project")
from suite import plan
rows = plan(json.load(sys.stdin), "preflight--accept", 155616524585165)
print([(r["id"], r["seed"]) for r in rows if r["seed"] in (52887566430338, 277472082445944)])'
```

## Ice-kit candidate

At this earlier milestone, validation of [the plan](suite.json) produced 481 single-stage cases. Of those, 257 source cases and 21 other checks had seed configurations. The 203 remaining supply rows were pending. The adjacent pair then had 19 planned cases. These counts give no fresh credit. [Meal and funding status](meal-cases.md) · [Pickaxes and gloves](pickaxe-cases.md)

The first type check found a new argument passed to the old cake provider. The [provider](../../../tasks/food-cake.ts) and [caller](../../../tasks/food.ts) now agree. TypeScript passed. Python bench tests ran 18 with 2 optional examples skipped. The following regression command passed 570 tests in 37 files.

```sh
bun test control/tasks/quests/ control/tasks/{food-merchants,food,food-cake,food-cooking,quest-meals,mining-pickaxes,bread-thieving,shop-supply,supply-requirements}.test.ts control/requirements.test.ts sdk/test/{toolkit-travel,travel-route}.test.ts
```

## Integrated supply fixtures

The [adapter test](test_loader.py) uses the Bench loader in an isolated Python interpreter. A late import failed after the loader removed its temporary search path on [49e6318](https://github.com/notdiogenes/rs-sdk/commit/49e6318901ab398e70d7396e98a2a06817bf1b58). The project now imports those modules during startup. [Coin reconciliation](coin_proof.py) tracks paid crossings after Bob's sale separately from the price and the end balance. The [six original failed attempts](stage-reports/ice-kit.md) remain in the report.

The first map check omitted the mining event. The [regression](test_pickaxe_race.py) now checks the six tool and head pairs before launch. One [food return fixture](../../../tasks/food-direct.test.ts) lacked an equipment list. The tests now cover an empty slot, the wrong slot, the correct staff and a missing law rune. After correction the following commands passed 686 Bun tests across 42 files, nine project tests and 16 Bench tests. Two optional Bench tests were skipped. The root TypeScript check passed with `tsc --noEmit`.

```bash
python3 -B -m unittest discover -s control/bench/projects/heroes-quest -v
python3 -B -m unittest discover -s control/bench/script-project
bun test control/tasks/quests/ control/tasks/{food-*,food,quest-meals,mining-pickaxes,bread-thieving,shop-supply,supply-requirements,supply-sources}.test.ts control/requirements.test.ts sdk/test/{toolkit-travel,travel-route,al-kharid-toll}.test.ts
```

Replay the balance and import failures on a prepared local checkout. Each run needs a new destination. These are diagnostics with zero fresh credit.

```bash
for fixture in 226595249551973 212896606458741 256969555223934; do
    python3 control/bench/script-project/main.py run control/bench/projects/heroes-quest/suite.json ice-kit "../bob-$fixture" --engine . --jobs 1 --seed 151090084698025 --fixture-seed "$fixture"
done
```

## Additional ingredient and tool coverage

The [fixture register](suite.json) at `b224c49` prepared 457 of the 460 ice-kit supply cases. These include [egg and milk routes](ingredient-sources.md), [remote stores](meal_remote.py), [chef’s hats](meal_chef.py), [NPC drops](meal_cake_drops.py), and [tool rewards and contention](pickaxe_rolls.py). The remaining three reported their reasons before launch.

The commands in the integrated supply checks passed 723 Bun tests in 43 files, 15 project tests and 16 runner tests. Two optional runner checks were skipped. The root TypeScript check passed. These are offline checks. See [the live report](stage-reports/ice-kit.md) for revision-specific results.

## Guild stairs, merchant debit and remaining fixtures

The [guild](../../../tasks/food-chef.ts) takes the mapped stairs and checks both landings. Each [hat scenario](test_chef_isolation.py) excludes unrelated meals. The [merchant verifier](meal_remote.py) checks the purchase separately from later [return tolls](coin_proof.py). The [failed attempts](stage-reports/ice-kit.md) remain in the record.

At this milestone the [suite](suite.json) generated all 481 ice-kit fixtures, then including 460 supply routes. The first combined run failed the map test because it omitted the Castle Wars table. [The revised test](test_pickaxe_race.py) checks both gang starts and the initial absence of the tool. The rerun passed 18 project tests, 16 runner tests with two skips, and 743 Bun tests in 43 files. No fresh credit is awarded for these checks.

The [Haunted Mine crossing changes](../../../tasks/mining-pickaxes.ts) added six [focused tests](../../../tasks/mining-pickaxes.test.ts). The combined suite passed 749 Bun tests across 43 files, 18 project checks and 16 runner checks with two skips.
The root TypeScript check also passed.

## Return from the mine, guild entry and delayed rewards

The [mine replay](evidence/ice-kit-interrupted-iron.json) recorded six checks for two defeats. [The controller](../../../tasks/mining-pickaxes.ts) now separates lost targets from observed defeats. The [travel tests](../../../../sdk/test/toolkit-travel.test.ts) exercise both gate directions, an unstarted quest and the return carrying the pickaxe. The [suite](suite.json) pins the transport rows and door cuts alongside the executor.

The [guild tests](test_chef_isolation.py) check a worn hat in slot zero, both stairs and the handoff. The [Rogue tests](test_coin_proof.py) retain a rejected result and require a matching acknowledgement, one dispatch and independent gains in Thieving XP and coins in the same life.

Local checks passed 762 Bun tests in 43 files, 29 project tests and 16 runner tests with two skipped. The root TypeScript check passed. These checks give zero live gate credit.

```bash
bun test control/tasks/quests/ control/tasks/{food-*,food,quest-meals,mining-pickaxes,bread-thieving,shop-supply,supply-requirements,supply-sources}.test.ts control/requirements.test.ts sdk/test/{toolkit-travel,travel-route,transport-catalog,al-kharid-toll}.test.ts
python3 -B -m unittest discover -s control/bench/projects/heroes-quest
python3 -B -m unittest discover -s control/bench/script-project
./node_modules/.bin/tsc --noEmit
```

## Opening checks on e111c59

[Preflight](evidence/preflight-p8.json) matched all 50 controller and helper checksums and all 45 suite and runner checksums in [p7](evidence/preflight-p7.json). The [failed startup replay](evidence/preflight-r7.json) reloaded with 54 points and no application. The fresh run then verified all ten positive cases and five separate refusals.

The commands above passed 762 Bun tests in 43 files, 29 project checks, 16 runner checks with two optional skips, and TypeScript. Adding the [two fixture regressions](test_ice_manifest.py) brought the project total to 31 passing checks. The supply and journal checks do not award gameplay credit.

## Reproduce the ice-kit setbacks

[Build the replay list](ice_replays.py) from the [evidence](evidence). The list checks the SHA-256 of each indexed receipt part and verifies the case ID at the original fixture seed before printing it. Repeated failures with identical case and seed values share one row. The interrupted iron return is included separately. The list at e111c59 contains nine distinct failed fixtures from 13 failures, plus the iron case.

Run these commands from the repository root after [local setup](README.md#local-replay). The first command lists the fixture ID, campaign seed, fixture seed and evidence names. The loop runs the selected fixture in a new directory. Change the selection to replay another row. Replays earn zero fresh credit.

```bash
project=control/bench/projects/heroes-quest
python3 -B "$project/ice_replays.py"
selection=i1267-possessed
out=$(mktemp -d ../heroes-replay-XXXXXXXX)
python3 -B "$project/ice_replays.py" > "$out/cases"
while read -r name campaign fixture files; do
    if [ "$name" = "$selection" ]; then
        python3 control/bench/script-project/main.py run "$project/suite.json" ice-kit \
            "$out/$name-$fixture" --engine . --jobs 1 --seed "$campaign" --fixture-seed "$fixture"
    fi
done < "$out/cases"
```

## Dormant target and first pickup on d564a86

[First run](evidence/ice-kit-iron.json) · the mine timer changed the active NPC to its stationary form. The player was still beside the spawn. The combat flag had cleared by client tick 170, before the first recorded defeat at 206. The resolver missed that pickup and the rival failed. [Mine script](../../../../server/content/scripts/quests/quest_hauntedmine/scripts/hauntedmine_misc.rs2) · [resolver](../../../tasks/mining-pickaxes.ts) · [regression](../../../tasks/mining-pickaxes.test.ts)

The regression first failed on the old resolver. A first change passed a short interruption but failed when the combat flag expired before the return. The revised resolver watches the same index at the known spawn while the player remains adjacent. All 171 pickaxe tests passed. The [replay on d564a86](evidence/iron-contested-pickup.json) recorded two drop checks for two defeats. The rival obtained the first item at engine tick 275 and the player obtained the second at 332. The [source verifier](pickaxe_rolls.py) passed against both clients and the engine events. This partial record covers pickup only. [Ice-kit handoff status](stage-reports/ice-kit.md)

## Wait for the logout write

[Preflight p9](evidence/preflight-p9.json) recorded nine successes, four expected refusals and two failed checkpoints. Clean seed 74177953260155 and missing Dragon Slayer seed 263538120439463 each retained a version 6 file with exactly the SHA-256 of the initial save. The [login worker](../../../../server/engine/src/server/login/LoginThread.ts) writes the local file on its own thread. Client exit alone did not establish that the write had finished.

[Reload](../../script-project/local_game.py) now waits for a changed file generation and checks the length, magic number and CRC before storing the inspected bytes. [Regression tests](../../script-project/test_local_game.py) reproduced the early copy before the change. They cover an unchanged autosave, missing file, delayed write, truncation and incorrect CRC. The runner passed 18 tests with two optional skips. All 31 project tests passed. Gameplay replays remain separate.

## Recheck failed ice routes on the current checkout

Run `python3 -B control/bench/projects/heroes-quest/ice_replays.py --pending` at the repository root. The [list](ice_replays.py) omits a case only when a successful targeted replay matches its ID, both seeds, and the controller, fixture and runner checksums. The record must include a handoff and a reloaded checkpoint distinct from the initial save. Omit the flag for the full historical list. A diagnostic adds zero fresh passes.

[Tests](test_ice_replays.py) cover the [Entrana egg replay](evidence/ice-kit-egg2.json), mismatched checksums, incomplete outcomes, absent reloads and unchanged saves. All 35 project tests passed with `python3 -B -m unittest discover -s control/bench/projects/heroes-quest`.

## Opening pair replays on a192f57

These replays used the [original fixture ordering](#replay-the-original-two-failures) with the runner, adapter and controller on a192f57. The [missed conversation](evidence/preflight--accept-r752887566430338.json) observed the two handoffs at 7 and 38. [Clean entry](evidence/preflight--accept-r7277472082445944.json) observed them at 9 and 35. Both reloaded from new saves and earned zero fresh passes.

Check the [original seed lookup](#replay-the-original-two-failures) before comparing either result. For a current scoped pair, use [the opening commands](README.md#requalify-the-opening-stages-only-when-affected) and supply both individual results to `--qualified`.

## Opening checks on a192f57

[Preflight](evidence/preflight-p11.json) and [acceptance](evidence/accept-a7.json) used the same 50 controller and helper checksums and 45 fixture and runner checksums. Both used Bun 1.3.14 and the [e111c59 engine](https://github.com/notdiogenes/rs-sdk/commit/e111c59fd8cadbc1b22fa6af98da70dfe7bb415d). All 29 seeds were distinct. All 29 checkpoint files differed from their initial saves. The version 10 header, trailing CRC and both SHA-256 digests matched on every account.

[Repeat death](test-reports/C01.md) returned to the guild twice in the same invocation. The two client death intervals contained no dispatched actions. The final journal remained at J1 with 55 quest points on reload.

The commands below passed 763 Bun tests across 43 files, 35 project tests and 18 runner tests. Two optional runner tests were skipped.

```bash
bun test control/tasks/quests/ control/tasks/{food-*,food,quest-meals,mining-pickaxes,bread-thieving,shop-supply,supply-requirements,supply-sources}.test.ts control/requirements.test.ts sdk/test/{toolkit-travel,travel-route,transport-catalog,al-kharid-toll}.test.ts
python3 -B -m unittest discover -s control/bench/projects/heroes-quest
python3 -B -m unittest discover -s control/bench/script-project
```

## Rockslide helper in isolation

[Crossing](../../../tasks/quests/heroes-quest/rockslide.ts) · [fresh player state](../../../tasks/quests/heroes-quest/state.ts) · [focused tests](../../../tasks/quests/heroes-quest/rockslide.test.ts) · [server movement](../../../../server/content/scripts/areas/area_white_wolf_mountain/scripts/white_wolf_mountain.rs2)

From (2837,3517) on plane 0, scan for loc 2634 and dispatch Mine on option 2. The intermediate tiles do not count as a landing. Accept only (2840,3516) with the same life, quest, pickaxe and supplies. A delayed effect can arrive even after a rejection. Wait for it before rescanning the restored rock. An east-side resume must avoid mining back west. Missing supplies on the east side currently block the handoff.

```sh
dir=control/tasks/quests/heroes-quest
RS_ACTIVITY_AUDIT=1 bun test control/tasks/quests/heroes-quest.test.ts "$dir/ice-kit.test.ts" "$dir/rockslide.test.ts"
```

All 18 focused tests passed, 35 including the quest and kit tests. The entry point still stops at ice-kit. No rockslide gameplay or paired credit. Controller and bench integration require new checksums and fresh opening runs.

## Source after healing

The [iron replay](evidence/ice-kit-iron3.json) failed at the [source assertion](pickaxe_cases.py). The pickaxe came from the possessed encounter. After the player ate, the next check reported its current location, the pack. At client tick 2346 the controller reported a complete kit at the west tile with the wrong source. The runner rejected it before saving. No reload or pass.

[Ice-kit preparation](../../../tasks/quests/heroes-quest/ice-kit.ts) retains the original receipt while the same usable pickaxe is held in this life. After a loss or a change of tool it resolves the source again. The [healing regression](../../../tasks/quests/heroes-quest/ice-kit.test.ts) first failed with pack instead of bank. Both healing and replacing a lost tool of the same tier now pass. Replay the original contested drop through the entire handoff before counting this route.

The [entry point](../../../tasks/quests/heroes-quest.ts) now includes the [rockslide checkpoint](rockslide.py). The bench can still stop at the west tile. The [plan](rockslide_cases.py) keeps the original five case sets and adds rockslide and ice-kit--rockslide. The same regression commands as above passed 783 Bun tests across 44 files and 40 project tests. Run fresh checks after the checksum changes.

A separate checkout of [99cb0ec](https://github.com/notdiogenes/rs-sdk/commit/99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90) matched the published Git tree. The full `./node_modules/.bin/tsc --noEmit` check exited successfully with no diagnostics.

The [Rogue replay](evidence/ice-kit-rogue2.json) ran on a192f57. The first target was hidden. After a rejected acknowledgement, the observed balance rose from zero to 38. One bronze pickaxe and a toll cost 11 coins total. The saved balance was 27. Treat this as historical after the source fix.

## Ice lair route in isolation

The [route](../../../tasks/quests/heroes-quest/ice-lair.ts) follows the [ladder script](../../../../server/content/scripts/ladders+stairs/scripts/ladders.rs2). It selects the next ladder by walking connectivity and observes the player’s tile before and after each interaction. The expected landings when using the east side are (2849,9913), (2825,3507), (2828,9910), (2858,3517) and (2860,9919), all on plane 0.

The [tests](../../../tasks/quests/heroes-quest/ice-lair.test.ts) cover the five transitions, interrupted observations, re-entry along the route, returns from three side tunnels, lost supplies, a change of life and protection before the chamber. All 13 passed with 101 assertions. TypeScript reported zero diagnostics for the two files. Run `RS_ACTIVITY_AUDIT=1 bun test control/tasks/quests/heroes-quest/ice-lair.test.ts`.

The controller still stops after the rockslide. Integrating the lair requires resupply handling and a new round of gameplay checks. No live traversal or gate credit.

## Original pair seeds on 99cb0ec

Using the [original fixture order](#opening-pair-replays-on-a192f57), the [missed conversation](evidence/preflight--accept-rp852887566430338.json) recorded preflight at 9 and acceptance at 39. [Clean entry](evidence/preflight--accept-rp8277472082445944.json) recorded them at 8 and 34. Both reloaded at J1 with 55 points. Neither replay contributes to the fresh count.

## Draw and complete loss on a192f57

[Castle Wars](evidence/ice-kit-castle2.json) recorded a draw from engine ticks 540 to 2540. Both players received one ticket. Only the player retained 1265. The return to the mountain finished at client tick 2929. Reload retained the bronze pickaxe, ticket 4067, eight meals, J1 and 55 points.

[Complete loss](evidence/ice-kit-loss2.json) recorded one controller invocation, a death at client tick 113 and an empty bank and pack on revival. The player recovered a bronze pickaxe, earned 441 coins, spent 153 on three cakes and used the bakery stall for five more. Reload retained 288 coins, eight meals, the pickaxe, J1 and 55 points. Both results predate the tool source fix.

## Contested iron on 99cb0ec

[Replay](evidence/ice-kit-iron4.json) · [failed handoff on a192f57](evidence/ice-kit-iron3.json) · [healing regression](../../../tasks/quests/heroes-quest/ice-kit.test.ts)

The rival took the first iron pickaxe at engine tick 261. The player recovered a new 1267 at engine tick 436. The resolver recorded possessed at client tick 427. After earning 165 coins, the player spent 153 on three replacement cakes. At client tick 2565 the handoff still recorded possessed. The new save retained 1267, 12 coins, eight meals, 43 Prayer, J1 and the original 58 points at (2837,3517) on plane 0. Both script exits were zero.

This gameplay run included combat eating and replacement meals. The separate healing regression reproduces the exact post-combat recount that replaced the earlier source with pack.

## Opening checks on 99cb0ec

[Preflight](evidence/preflight-p12.json) passed for 10 eligible accounts with five expected prerequisite refusals. [Acceptance](evidence/accept-a8.json) passed for 14 accounts. [Preflight through acceptance](evidence/preflight--accept-pa8.json) passed for 13. Each pair recorded the preflight tick before the acceptance tick in one controller invocation. The repeated-death pair returned at engine ticks 307 and 584 and accepted at 596. Neither dead interval contained a dispatched action.

All three campaigns matched the same 52 controller and helper hashes and 48 suite and runner hashes. None of the 42 seeds repeated. Every checkpoint was a version 10 save with a valid CRC, different from the initial seed file. All 84 save digests matched. The unchanged runner passed 18 tests, with two optional skips.

## First local rockslide diagnostics on 99cb0ec

The [first crossing](evidence/rockslide-slideclean.json) mined 2634 at client tick 14 and reached (2840,3516) at 22. Reload retained the kit. [East resume](evidence/rockslide-slideeast.json) required no click. The [no-effect case](evidence/rockslide-slidezero.json) waited ten ticks before retrying. [Rejection](evidence/rockslide-slidereject.json) and [late acknowledgement](evidence/rockslide-slidelate.json) both recovered. The [Mining 49](evidence/rockslide-slidelow.json) and [protected pack](evidence/rockslide-slideprotected.json) runs each refused before crossing.

[Restart on landing](evidence/rockslide-sliderestart.json) recorded the intended stop at exit 143. The resumed script confirmed the east tile at tick 31 and exited zero. In the combined audit the two journal reads at offsets 8 and 32 had identical contents. The verifier used list.index on each dictionary, attributed both to offset 8 and rejected the resume before reload. This attempt remains a failure.

These are diagnostic runs with campaign seed 193. Use the fixture seeds in the [stage report](stage-reports/rockslide.md). No fresh or paired credit.

[Hidden rock](evidence/rockslide-slidehidden.json) hid the first scan at tick 14. A new SDK snapshot arrived during tick 14. The next scan returned the rock and the controller mined at 14. The player reached the correct landing at 22. The expected absence through the first tick was never exercised, so this attempt failed before reload. [Stale scan](evidence/rockslide-slidestale.json), [carried pickaxe](evidence/rockslide-slidepack.json) and [worn pickaxe](evidence/rockslide-slideworn.json) passed their respective checks on this revision.

## Rockslide restart and visibility

Both original failure seeds passed in local worlds after two bench corrections. All 52 controller checksums match [99cb0ec](https://github.com/notdiogenes/rs-sdk/commit/99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90). The verifier and fault preload have new hashes in the replay receipts. The game controller did not change. The project suite passed 41 tests, including duplicate journal reads and a deliberately disordered stream. The TypeScript check found no diagnostics for the changed preload.

- [Restart](evidence/rockslide-slideagain.json) used campaign 193 and fixture 121044047488133. One Mine at tick 13, landing at 21, planned exit 143 and an east-side handoff at 30. The [verifier](rockslide.py) now checks the full ordered sequence of admission, journal and acceptance events. Equal journal payloads no longer alias the first read. The resumed controller sent no second Mine.
- [Hidden rock](evidence/rockslide-slidevisible.json) used campaign 193 and fixture 163746007710984. The [preload](rockslide-faults.ts) filtered every scan at tick 14. It reported actual visibility at 15 before Mine. Landing followed at 23.

Both reloaded at (2840,3516) P0 with J1, 55 points, their retained pickaxe, eight meals and 43 Prayer. Both are diagnostic replays with zero fresh credit. See the [stage report](stage-reports/rockslide.md) for the original failures, the banked pickaxe and zero, one and two free slots.

## All ten ice-kit replays on 99cb0ec

The historical list now has a successful targeted replay and confirmed reload for each of its ten original campaign and fixture seed pairs. All ten match the [99cb0ec](https://github.com/notdiogenes/rs-sdk/commit/99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90) controller and suite. These checks and the three [opening campaigns](#opening-checks-on-99cb0ec) used 52 distinct fixture seeds. All 52 checkpoint hashes, version 10 headers and CRCs matched. Targeted replays give zero fresh credit.

| Source | Evidence |
| --- | --- |
| Pickaxe purchase | [Carried coins](evidence/ice-kit-purse3.json), [bank](evidence/ice-kit-bank3.json), [citizens](evidence/ice-kit-citizen3.json), [Rogue](evidence/ice-kit-rogue3.json) |
| Contested iron | [Replacement 1267 and retained encounter source](evidence/ice-kit-iron4.json) |
| Baking | [Ground egg](evidence/ice-kit-egg3.json), [Karamja pot](evidence/ice-kit-pot3.json), [held chef’s hat](evidence/ice-kit-guild3.json) |
| Complete loss | [Empty pack and bank](evidence/ice-kit-loss3.json). Recovered 1265, replaced food after healing and handed off at tick 3477 with eight meals and 288 coins. |
| Castle Wars | [Two-player draw](evidence/ice-kit-castle3.json). Pickaxe at engine tick 569. One ticket each at 2540. Reload retained 1265 and 4067 at the mountain following handoff at client tick 2931. |

Fresh individual campaigns started separately. The ice kit uses 481 cases on 99cb0ec with seed 281430916079261. The rockslide uses 20 on [541ae11](https://github.com/notdiogenes/rs-sdk/commit/541ae11d389762d11cb4ff9f60a2c080ffb72217) with seed 75911718789007. The two rockslide bench checksums differ. Keep adjacent pairs pending until both individual stages pass on matching inputs.

## Compare a pinned checkout with current receipts

Use the report branch for its evidence directory. To test the exact [ice campaign revision](https://github.com/notdiogenes/rs-sdk/commit/99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90), select that checkout explicitly. The [checker](ice_replays.py) uses the selected suite to reconstruct the fixtures and the runner's path and hash functions to compare all controller and bench files. The report branch is the default.

```sh
git worktree add --detach ../heroes-99cb0ec 99cb0ec1989ed956c64b5a5dc2812aa5dbd8ea90
python3 -B control/bench/projects/heroes-quest/ice_replays.py --pending --checkout ../heroes-99cb0ec
```

With [these ten replays](#all-ten-ice-kit-replays-on-99cb0ec) the pinned query returned zero rows. The default query returned all ten because the two rockslide bench files changed. Full history still shows all ten. The project suite passed 43 tests, including a modified check file and a missing checkout file.

## Combat at checkpoint logout

The [Viking stall receipt](evidence/ice-kit-ice8/001.json) from 99cb0ec reached (2837,3517) on client tick 331 with eight meals and 64 HP. The last damage tick was 322 and the final client still showed combat. The controller had exited successfully. The logout click was acknowledged, but the client stayed connected until the bench reported its 30-second disconnect timeout. No checkpoint or reload. The ice-kit counter reset to 0/10.

The [game](../../../../server/content/scripts/login_logout/logout.rs2#L27-L31) sets a 16-tick lock. [World](../../../../server/engine/src/engine/World.ts#L859-L869) clears a denied logout request. The [checkpoint helper](../../script-project/logout.ts) now waits for combat to clear and for 16 ticks since the most recent damage before sending one logout click. The existing disconnect, persisted save and reload requirements remain in force.

Four [focused tests](../../script-project/logout.test.ts) with 15 assertions passed for the observed offset, renewed damage, peaceful login and rejected click. Neither edited TypeScript file had diagnostics. Runner tests passed 18 with two optional skips. A targeted local replay uses campaign 281430916079261 and fixture 151054111998579. Keep all previous failures and do not grant fresh credit for the replay.

## Guarded stall replay

The [same Viking fixture](evidence/ice-kit-viking5.json) on [1a59ef2](https://github.com/notdiogenes/rs-sdk/commit/1a59ef2ae1b4bbfa319668471a34b470422e600e) missed the fish after op2 on 4277 at client tick 14. Combat was active at 18. The resolver marked the isolated source inaccessible, leaving seven meals. The controller failed before the handoff. This attempt did not exercise the new logout helper. Preserve both failures for replay.

## Ice-lair controller and fixture plans

The [controller](../../../tasks/quests/heroes-quest.ts) can now continue from a saved landing, recover the route after a wrong branch and take the [five ladders](../../../tasks/quests/heroes-quest/ice-lair.ts) from the east side of the slide. A short kit can trigger a reverse traversal and return to the existing supply resolver. Loss of the pickaxe inside requires a reachable dropped replacement or an available teleport and a successful return. A carried objective redirects to the kit decision. The stop at (2866,9954) P0 precedes the Queen encounter.

[Case generator](ice_lair_cases.py) · [Verifier](ice_lair.py) · [Verifier tests](test_ice_lair.py) · [Manifest tests](test_ice_lair_cases.py)

Seed 193 produced 33 standalone cases (29 positive and four expected refusals) and 17 paired cases starting west. The combined project suite passed 53 Python tests. The entry, ice-kit, slide, lair and logout Bun suites passed 61 tests with 321 assertions. These are offline checks only. New controller and project checksums restart current counters. Earlier receipts remain tied to their recorded candidates. Do not run the pair until both individual gates pass on the same candidate.

```sh
project=control/bench/projects/heroes-quest
python3 -B "$project/ice_lair_cases.py"
python3 -B -m unittest discover -s "$project"
python3 -B control/bench/script-project/main.py plan "$project/suite.json" ice-lair --seed 193
python3 -B control/bench/script-project/main.py plan "$project/suite.json" rockslide--ice-lair --seed 193
```
