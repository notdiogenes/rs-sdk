# Barrows on a standalone browser

The [browser test](../browser.test.mjs) sends a snapshot and a patch without Barrows through the browser overlay, WebSocket serializer, local gateway and SDK. A separate local check used the [collector before Barrows](https://github.com/notdiogenes/rs-sdk/blob/96a037ad3e7c01baaa38b4a02cd7f9b248ba62b2/server/webclient/src/bot/StateCollector.ts) on those two synthetic frames. Neither test signs in to a hosted account.

## What counts as proof

The [script](../../../../tasks/barrows/standalone.ts) counts only deaths witnessed during this expedition. It records each brother once. It identifies the hidden tunnel by the [two choices](../../../../../server/content/scripts/minigames/game_barrows/scripts/barrows_crypts.rs2#L52-L56). A quiet grave or a vanished NPC adds no credit.

For ordinary monsters, the [combat check](../../../../tasks/barrows/combat.ts) requires a fresh door spawn, personal damage above half the maximum including regeneration, a lethal health update and a matching death animation. It ignores disputed fights. If neither the trained melee skill nor Hitpoints can gain XP, the script cannot verify kills on this path. An interrupted process cannot recover unobserved prior kills. The native path retains the server's personal flags.

The [tunnel route](../../../../tasks/barrows/tunnels.ts) reads visible door options. Where model IDs are available it uses those. Without them it tries a visible button, checks the [fresh response](../../../../../server/content/scripts/minigames/game_barrows/scripts/barrows_puzzle.rs2#L36-L52) and rescans the route on a wrong answer. Before interacting with the chest, it requires six credited brothers, 1,000 credited levels and an unclipped [14-point drain](../../../../../server/content/scripts/minigames/game_barrows/scripts/barrows.rs2#L52-L56) on consecutive ticks with all prayers off. It searches once and requires the reward quantities to settle.

## Local replays

Use the [replay instructions](../recovery.md) and a different output directory for each run. Run the same command with `--case clean` for the native control. These were seeded, filtered local simulations on the Bun client. They earn zero fresh qualification credit. They do not establish gameplay in a live Firefox window. [Clock rules](../../../../../docs/agents/lockstep.md#choose-the-clock)

The [probe](../faults.mjs) omits Barrows, journal, quest points and puzzle model fields from the task's snapshot and patches. A separate receiver reconstructs the original frames. The [verifier](../effects.py) checks personal kill transitions, the real tunnel, the unlocked passage and every chest interaction against those frames. It also checks the reward deltas, reset and [saved bank](../adapter.py). See [recorded results](../standalone-results.json) for the input hashes and reload evidence.

| Client input | Prayer / Magic | Confirmed brothers | Potential | Banked at tick | Reward gains by item ID |
| --- | --- | ---: | ---: | ---: | --- |
| Standalone | 43 / 25 | 6 | 1,012 | 2288 | 558 × 286, 560 × 77, 995 × 1020, 4740 × 75 |
| Native | 43 / 25 | 6 | 1,012 | 2103 | 558 × 547, 565 × 39, 995 × 554, 4740 × 75 |
| Standalone | 99 / 99 | 6 | 1,012 | 2112 | 560 × 70, 565 × 82, 4740 × 148 |

## Development failures

An early build stopped at the farming door because of missing map origins. The next checked run completed and banked rewards but the files changed during execution, so the campaign failed. That run exposed a second click before the old puzzle closed and unnecessary fights after the cap. The controller now waits for closure and moves directly toward the chest once ready. A separate native control lost fresh state during concurrent compiler work. It stopped before looting. The table includes only passes with unchanged inputs.

## Additional checks

All 109 focused tests passed along with 55 progression tests. The combined dashboard and focused run had 138 passes and one startup timeout during the compiler stall. The timed-out dashboard test passed separately. The [verifier](../effects.py) rejected eight altered copies of the minimum-skill replay. At both Open and Search it rejected five flags, 999 levels with all six flags, an unsolved puzzle and an already-looted chest.

```sh
bun test control/tasks/barrows/*.test.ts control/bench/projects/barrows/browser.test.mjs control/dashboard-barrows.test.ts server/webclient/src/bot/StateCollector.test.ts
bun test control/dashboard-plan-runtime.test.ts
bun run test:progression
```
