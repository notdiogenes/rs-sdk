# Barrows recovery checks

The [activity](../../../tasks/barrows.ts) must reach the next checkpoint from actual game state, keep earlier kill credits and deposit each chest reward once. The [receipts](recovery-results.json) include seed, build, fixture, input set, controller exits, checks and saved-state hashes. The [file index](recovery-checksums.json) expands each checksum set. These are [seeded diagnostics](../../../../docs/agents/lockstep.md#choose-the-clock). Fresh qualification credit is zero. See [coverage remaining](applicability.md) and the [scenario index](test-reports/README.md).

## Reproduce locally

Use a [prepared checkout](../../../../docs/agents/lockstep.md) and an unused output folder. The campaign seed below selects the fixture seed in the report when the cohort and case are filtered. The [adapter](adapter.py) checks the starting journal, 99 base Attack, Strength, Defence and Hitpoints, equipment, skills and inventory. Current fixtures include Dragon Slayer so a lost rune platebody can be re-equipped. Older controls had only Priest in Peril recorded.

```sh
python3 -B control/bench/script-project/main.py run control/bench/projects/barrows/suite.json prepare ../barrows-journal --engine . --lockstep --case missing-journal --seed 1752395689
python3 -B control/bench/script-project/main.py run control/bench/projects/barrows/suite.json tunnels ../barrows-return --engine . --lockstep --case death-tunnels --seed 1752395689
python3 -B control/bench/script-project/main.py run control/bench/projects/barrows/suite.json end-to-end ../barrows-standalone --engine . --lockstep --case standalone --seed 1752395689
bun test control/bench/projects/barrows/browser.test.mjs control/dashboard-barrows.test.ts control/tasks/barrows/*.test.ts
```

## Browser and managed prerequisites

A managed plan can use the same account's recorded Priest in Peril completion if component 8115 is missing. A live entry takes precedence. The [plan tests](../../../dashboard-plan-runtime.test.ts) cover the decision and the [task tests](../../../tasks/barrows/preparation.test.ts) cover preparation, a changing journal and the end of the travel scope. The [missing-entry replay](test-reports/clean.md) suppresses a known completion only in local SDK observations.

The [browser test](browser.test.mjs) sends frames with and without Barrows through the browser overlay, loopback gateway and SDK. The [diagnostic](../../../dashboard-barrows.ts) reports which input is available. A native session uses [both values](../../../tasks/barrows/context.ts), including a valid zero. Partial values or a change of source during a run stop the controller.

The [standalone replay](suite.json) uses a fresh expedition. The [probe](faults.mjs) removes Barrows, journal, quest points and puzzle models from full and incremental updates before delivery to the SDK. It separately preserves the original stream. The [verifier](effects.py) checks each personal credit, the real tunnel, puzzle unlock and final door. It checks all six flags and 1,000 accumulated levels at every chest interaction. It then compares inventory gains, collapse, reset, deposits and [saved bank](adapter.py).

## Failed attempts and replays

| Case | Observation and response |
| --- | --- |
| [Partial loss](test-reports/C01.md) | The frame during bank close already had an empty item list. [Loss checks](loss_checks.py) now reconcile the last populated frame and the saved balance. |
| [Kit loss](test-reports/C01.md) | The first account could not re-equip its rune platebody. Add [Dragon Slayer access](../../../../server/content/scripts/levelrequire/scripts/levelrequire.rs2) to the fixture. The next attempt treated loss of an optional amulet as loss of the required kit. [Recovery](../../../tasks/barrows/recovery.ts) now checks the five required slots and spade. |
| [Transfer retry](test-reports/A01.md) | The accepted spade withdrawal timed out with no effect. [Bounded retries](../../../tasks/barrows-supplies.ts) recheck both balances on a fresh tick and reject a partial change. The deposit and withdrawal replays verify the final effect and reload. |
| [Hollows crossing](test-reports/N02.md) | The first check rejected a final approach step from z 3382 to 3381. The second rejected a shark changing to [rotten food](../../../../server/content/scripts/quests/quest_druidspirit/scripts/ghast.rs2). [Crossing checks](faults.py) now require three attempts on the departure side, the first onward walk at the landing, unchanged progress and gear, and conservation of the seven food items including spoilage. |
| [Falador pickup](test-reports/I02.md) | After the first spade was hidden, the route ended west of the Falador pile and no pickup occurred. The [alternative approach](../../../tasks/quests/pirates-treasure.ts) stops at (2982,3369) to pick up the spade at (2981,3369). The replay acquired the item and restored the kit. |
