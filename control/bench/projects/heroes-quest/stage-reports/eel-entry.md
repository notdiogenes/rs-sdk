# Eel Entry

## Issue 201 · Seeded handoffs

The normal controller crosses ladder 1759 and prison door 2143. The restart fixture seeds below the ladder, with the Dragonfire shield worn and the oily rod, bait, fire feather and eight lobsters held. The two single-death empty-bank fixtures seed at the surface ladder and exercise native loss, respawn and the handoff into the established food recovery. [Stage and pair status](https://github.com/notdiogenes/rs-sdk/issues/201#stage-and-pair-status) · [Fixture definitions](../dungeon_cases.py) · [Eel Oil recovery receipts](eel-oil.md#seeded-empty-bank-recovery-handoff)

### Below-ladder restart

The controller began at `(2885, 9797, 0)`, reached the legal approach tile `(2888, 9831, 0)` and stopped before dispatching door 2143 at tick 42. The next invocation resumed at tick 47 and reloaded at `(2889, 9831, 0)`. Neither invocation dispatched the ladder. The save retained J1, 55 quest points, all eight meals, the worn shield and the entry supplies. The focused replay took 40.436 seconds and earned zero fresh qualification credit. [Receipt, campaign 193 and fixture seed `73079799645732`](../evidence/eel-entry-201-below-ladder-restart.json) · [Published source tree](https://github.com/notdiogenes/rs-sdk/commit/bddb2ac5f08d91069f031c17111713a9b8d16527)

### Native empty-bank loss into food funding

Both seeds start on the standing tile for ladder 1759 at `(2885, 3397, 0)`. The fixture binds the fault to the ordinary ladder action, observes the engine death and respawn, and follows the same controller invocation into food recovery. The shared verifier checks the real bronze-pickaxe pickup, the first three coins toward the Baker, an empty bank, and the J1 save through reload. The Eel Oil and Rockslide receipts establish the reusable funding handoff. [Recovery verifier](../rockslide.py) · [Prior recovery checks](201-seeded-rockslide-eel-gate.md)

| Fixture | Seed | Death → respawn | Saved position | Saved supplies |
| --- | ---: | --- | --- | --- |
| `entry-death-partial-empty` | `65208592195798` | 307 → 314 | `(3016, 3237, 0)` | Three lobsters, bronze pickaxe 1265, 3 of 275 coins at tick 1006. [Receipt](../evidence/eel-entry-201-partial-loss-funding.json) |
| `entry-death-total-empty` | `182939178565827` | 305 → 312 | `(3017, 3238, 0)` | Bronze pickaxe 1265, 3 of 440 coins at tick 1016. [Receipt](../evidence/eel-entry-201-total-loss-funding.json) |

The total-loss fixture respawned with empty inventory and equipment. Both replays reloaded without equipped items at 55 quest points. Both receipts record the tested checkout `0293eb0` and the tested tree was published as [`bddb2ac`](https://github.com/notdiogenes/rs-sdk/commit/bddb2ac5f08d91069f031c17111713a9b8d16527). They each earned zero fresh cohort qualification credit. [Campaign rules](../../../../../docs/agents/script-project.md#run-and-replay-a-campaign)

## Issue 201 · Prison approach walking replay

Campaign `53164108671335`, fixture `entry-walk`, seed `225152794514698`. The [original run](../evidence/eel-entry-201-walk-225152794514698-failure.json) reached the handoff at tick 348 with no injected setback. The fixture intercepted the higher-level walker while the prison approach sent the move directly through the SDK.

Local candidate `792d16e` seeded below ladder 1759 at `(2885,9797,0)` and suppressed the first move from `(2885,9829,0)` at tick 51. The next native dispatch left from the same tile at tick 52. Door 2143 confirmed arrival at the approach on tick 56. The controller reached Eel Jail at tick 70 and reloaded at `(2889,9831,0)` with J1, 55 quest points, eight meals and shield 1540 worn. The 55.491-second replay passed N01 and N02 and earned zero fresh campaign credit. [Receipt](../evidence/eel-entry-201-walk-225152794514698-replay.json)

## Issue 201 · Surface approach reconnect and a recovered shield

In the exact banked total-loss replay, the engine recorded deaths at 327 and 1084 and respawns at 334 and 1091. Life three recovered its banked supplies. The last frame at `(2887,3393,0)` was tick 1811 when SDK travel returned `stale_state`. The controller exited before verifying a crossing or reload. [Failure receipt](../evidence/eel-entry-201-two-death-48900942955441-failure.json)

The [candidate fix](https://github.com/notdiogenes/rs-sdk/commit/9ccad7bf210e454a85b5ebb2e0c7f9bd85acfccd) waits for a fresh frame and rechecks the quest, life, rod and bait before retrying the ladder approach. The focused test injects `stale_state` from the observed tile and confirms both crossings on the same life. All 15 Eel Entry tests and the repository typecheck passed. The first fixed exact replay observed both native deaths and both respawns before the [executor interruption](../evidence/201-20261217-executor-interruption.json). The replacement is a new invocation.

Seed `160916233645386` proved the worn shield source. It reloaded beyond the prison at `(2889,9831,0)` with the shield still worn. [Receipt](../evidence/eel-entry-201-shield-worn-160916233645386.json)

### Saved banked death recoveries

Partial-loss seed `206780780317224` observed death 326 and respawn 333. Life two returned to the surface ladder and reloaded at `(2889,9831,0)` with the replacement kit. [Receipt](../evidence/eel-entry-201-partial-bank-206780780317224.json)

Exact total-loss seed `48900942955441` on local candidate `57b1315` observed deaths at 335 and 1091 and respawns at 342 and 1098. One invocation rebuilt supplies twice and crossed beyond the prison doors on life three. The save reloaded at `(2889,9831,0)` with J1, 55 quest points, eight lobsters, Dragonfire shield 1540 worn, feather, rod and bait. This replay earned zero fresh campaign credit. [Verified receipt](../evidence/eel-entry-201-two-death-48900942955441-replay.json)

## Issue 201 · Fresh qualification on 7c2809a

Campaign `256100032402068` verified all 21 planned outcomes at 400 ms, with 20 passes, one expected refusal, zero failures and zero incomplete cases. The scope verifier accepted `08412952eb94574a909414972a3438f2b954d8c5b2803cf90721c889664563f6` using Bun 1.3.14 and Python 3.12.16. [Fresh campaign receipt](../evidence/eel-entry-201-256100032402068.json)

- **Banked total loss.** Seed `213848488998042` recorded deaths at ticks 323 and 1075 and respawns at 330 and 1082. The same invocation rebuilt supplies twice and reloaded at `(2889,9831,0)` on life three with J1 and 55 quest points.
- **Partial banked loss.** Seed `3294950233560` observed death at 318 and respawn at 325, then reloaded beyond the prison on life two.
- **Empty-bank loss.** Both funding saves contained bronze pickaxe 1265 and three coins. Partial loss retained its three lobsters.
- **Duke dialogue.** The fixture injected `stale_dialog` at tick 584. The retry obtained the shield, confirmed it worn at tick 613 and saved beyond the prison door.
- **Protected full pack.** The expected refusal preserved the profile through reload.

The scoped verifier accepted both this fresh Entry receipt and the published fresh Gate receipt before pair campaign `61229274365928` started.
