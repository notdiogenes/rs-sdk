# How much time does lockstep save on Doric’s Quest?

24 December 2026 · [Measured revision](https://github.com/notdiogenes/rs-sdk/tree/e9a22672bd76c84d783cd2e6668289c6698d0e30) · [Development guide](../../../../docs/agents/lockstep.md) · [Comparison runner](../doric.py)

**Use local lockstep for the first working case and for rapid fault investigation. Keep the 400 ms campaign for qualification.** The median complete test saved 19.48 seconds with all ore carried and 56.60 seconds with one bank withdrawal. The same chaos seed shifted two input delays between runs. The forced disconnects exposed a recovery gap. [Stocked trials](doric-paired.json) · [Bank trials](doric-bank.json) · [Failure probes](doric-probes.json)

**Follow-up.** The [modernized controller and local bench](../../projects/dorics-quest/README.md) exercised supervised Lite replacement and recovery after death. The [development record](../../projects/dorics-quest/development.md) preserves the earlier failures and retests. The results below describe the original revision.

## Measurements

Times below are medians in seconds. The ratio divides the real-time median by the lockstep median for each route. Each row uses three matched pairs. The additional three stocked chaos runs are excluded from these ratios. [Stocked data](doric-paired.json) · [Bank data](doric-bank.json)

| Route | 400 ms complete test | Lockstep complete test | Speedup | 400 ms script | Lockstep script | Speedup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All ore carried | 33.888 | 14.406 | 2.35× | 22.211 | 6.372 | 3.49× |
| One iron ore in the bank | 77.019 | 20.423 | 3.77× | 64.964 | 11.255 | 5.77× |

All **15 timed runs** completed the journal, consumed six clay, four copper ore and two iron ore, gained one quest point and preserved the result through logout and reload. All six bank runs observed two iron ore carried after banking. The normal script exited successfully. Seeded comparisons earned zero fresh passes. [Assertions](../doric.py) · [Delivery receipts](doric-paired.json) · [Bank receipts](doric-bank.json)

The script column measures the controller's `script-finish` audit. The complete test includes seed generation, local services, login, controller, live verification, logout, reattachment, reload verification and teardown. It excludes the one-time engine build and outer campaign planning. The difference matters most on short cases. [Runner timing](../main.py) · [Comparison code](../doric.py)

### Reproduction

Run in a [prepared checkout](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account) of the measured revision. The comparison used Bun 1.3.14, Python 3.12.16 and game revision 289. The [stocked cohort](doric-paired.json) used one batch. The [bank cohort](doric-bank.json) combined two batches with identical inputs and recomputed the median across individual trials. The first clock alternates within each batch.

```sh
out=$(mktemp -d)
bench=control/bench/script-project
python3 "$bench/doric.py" "$out/stocked" --seeds 101 100 101 --chaos
python3 "$bench/doric.py" "$out/bank" --seeds 100 --bank-iron
python3 "$bench/doric.py" "$out/bank-repeat" --seeds 101 100 --bank-iron
```

Each test used a disposable account beside Doric with an untouched journal and 99 base Attack, Strength, Defence and Hitpoints. The second profile moved one of the two iron ore from inventory to bank. The two clocks ran the same [controller](../../../tasks/quests/dorics-quest.ts) and [adapter](../doric.py). The measurements are local observations with two campaign seeds and some concurrent regression tests. They do not establish performance on a different host, mining from scratch, multi-client contention or a production deployment. [Trial inputs](doric-bank.json)

## What the seeds proved

| Observation | Consequence for an agent |
| --- | --- |
| Seed 101 finished clean at client tick 49 twice and with chaos at tick 58 twice. Both chaos runs had six input delays. The final two were at engine ticks 40 and 48 versus 38 and 46. [Events](doric-paired.json) | Save the exact events, action ticks and assertion alongside the seed. Replay the smallest failing state. Use explicit injection when a particular boundary matters. |
| Seed 100 changed doors and nearby trees. No jitter, drop or restart fired. No ordinary chaos trial disconnected a client. [Events](doric-paired.json) | Treat a missing event as uncovered. Corroborate any relevant door, object or resource change at the actual target. |
| One bank simulation recorded a dispatch release at client tick 7. The other two recorded none. All three finished at client tick 162. [Bank trials](doric-bank.json) | Review `lateTicks` for a pending action. Use the real-time run to check timing and ordered effects. |
| Both forced probes closed one socket at engine tick 16, 14 ticks after login. The controller exited with `waitForTicks(2)` reporting no state updates. Neither case earned a pass. [Probes](doric-probes.json) | Keep disconnect recovery open. Test a supervised client at the same dialogue boundary and assert reattachment, a fresh journal read and no duplicate reward. |

The [clock](../../../../server/engine/tools/lockstep/engine.ts) seeds game-cycle randomness and waits for new client input. [Lite](../lockstep/lite.mjs) waits for [controller processing](../lockstep/controller.mjs), including the local route planner. Controller timers, external work and asynchronous packet delivery can still vary. The [restart disturbance](../../../../server/engine/tools/lockstep/faults.ts) closes clients and temporarily refuses login. It does not restart the engine process. The two failed probes establish the behavior of this disposable harness. Production reconnect behavior remains untested.

Replay the two diagnostic failures after generating the stocked suite. Each command is expected to report a failed case on this candidate. Keep its output separate. [Probe evidence](doric-probes.json)

```sh
suite="$out/stocked/doric-smoke/suite.json"
python3 "$bench/main.py" run "$suite" end-to-end "$out/drop" --engine . --seed 100 --lockstep --chaos drop --drop-at 14
python3 "$bench/main.py" run "$suite" end-to-end "$out/restart" --engine . --seed 100 --lockstep --chaos restart --drop-at 14
```

## Recommendations for future scripts

1. **Make one observable effect the unit of work.** Verify the nearest legal entry, drive the normal controller to the next effect and reload. Use `--lockstep --case clean` during implementation. Preserve evidence for unchanged steps and exercise both sides of an affected transition in one invocation. [Development order](../../../../docs/agents/lockstep.md#development-order)
2. **Stop researching equivalent coordinates.** Inventory all required items, objects, quantities and dependencies. Check the shared providers first. For Snape grass, if several pickups use the same approach and interaction, select one representative. Add a case when a different gate, interaction or fallback decision changes the script. Prove a source switch by making the preferred source unavailable. Keep broader location discovery separate. [Source policy](../../../../docs/agents/lockstep.md#when-to-stop-looking-for-sources)
3. **Use one case plan across both clocks.** The stage scenario determines the required evidence. Reuse chaos when it creates the intended fault and the adapter verifies the local effect. Explicitly exercise missing triggers, incidents, death, repeated death and catastrophic item loss. Require recovery in the same invocation for death and loss. [Scenario priority](../../../../docs/agents/lockstep.md#which-test-takes-priority)
4. **Keep qualification independent.** Use all applicable cases in a fresh 400 ms campaign on stable inputs. Preserve separate proof for completed-account reruns and user-confirmed VPS sign-off. This experiment gives no release credit. [Scoped validation](../../../../docs/agents/scoped-validation.md) · [Quest closeout](../../../../docs/agents/quest-development.md#close-out-verification)

Prioritize a supervised disconnect fixture and a partial-supply case that must mine from the world. Compare those against the two profiles here before extending default chaos coverage. The measured [Doric controller](../../../tasks/quests/dorics-quest.ts) retains a 900,000 ms overall timeout. Review that legacy setting against the [script lifetime rule](../../../../docs/agents/script-project.md#script-lifetime-and-audit-evidence) independently of the clock experiment.

## Mining and save persistence follow-up

On 24 December 2026, one [seed 101 lockstep run](doric-mining.json) started with a rune pickaxe and an empty bank. The shared resolver acquired 6 clay, 4 copper ore and 2 iron ore before delivery. The script took 15.780 s and the full case took 25.272 s. [Run the regression](../../../../docs/agents/lockstep.md#doric-mining-regression)

After logout and reattachment, the journal still showed completion. The character retained one quest point, 180 coins, the pickaxe and 53,749 Mining XP. All 12 materials were consumed. Interface 297 was open at logout and absent on reload. The case verified I02 once with zero qualification credit. [Save and reload evidence](doric-mining.json)

## Validation and limits

- The local live-enabled script bench passed 46 tests, the Falador bench passed 22 and the quest tests passed 286. The scoped Falador `load` clean case ran in lockstep with zero credit. [Checks](validation.json) · [Smoke and scoped results](doric-probes.json)
- The broad Bun run had 1,928 passes, one skip and three failures. All three failures reproduced in a targeted run on [the base commit](https://github.com/notdiogenes/rs-sdk/tree/15bbc980c74bed8d6ba334a063078ad3746f2cb9). The missing Fleet Desk history module was [added to the test checkout](https://github.com/notdiogenes/rs-sdk/commit/06036e07a098368a0e49490910b7c26ad1b2bcbe) and the isolated test passed. Two Unix socket listeners were denied locally. The broad suite was not rerun after the isolated repair. [Check results](validation.json)
- Root and webclient type checks, progression tests and the generated API check passed. The standalone engine type check reported the same two errors as the base checkout in [websocket-compression.ts](../../../../server/engine/tools/bench/websocket-compression.ts). [Check results](validation.json)

The implementation uses [RS Stun Toolkit](https://github.com/TestingPurposes/rs-stun-toolkit/tree/4e40de3dde02ea625455f36d954293bded63ea36) as a reference. Adapted random stream, door and resource code retains the [MIT notice](../../../../server/engine/tools/lockstep/LICENSE). The [disposable launch path](../local_game.py) selects this engine explicitly. The ordinary [server entry point](../../../../server/engine/src/app.ts) does not enable the simulator.
