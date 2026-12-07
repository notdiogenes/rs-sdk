# Regicide local validation

The [Regicide controller](../tasks/quests/regicide.ts) was exercised with the TypeScript Lite runner, Bun 1.3.14, and a local members world on game revision 289 at the default 400 ms tick. The engine and maps came from [e71c652](https://github.com/notdiogenes/rs-sdk/commit/e71c65218c430c857cc6cfdd85bda5d87243187f). The two journal-start fixtures had Plague City, Biohazard, and Underground Pass complete. [Quest development guide](../../docs/agents/quest-development.md)

| Local fixture | Start | Observed result |
| --- | --- | --- |
| `regifull` | Untouched Regicide journal, stocked bank and backpack, Ardougne | The first controller stopped when client state stopped arriving. The resumed controller confirmed the courier at tick 1108 and the commission at tick 1192. It crossed the pass, landed in Isafdar at tick 2372, and confirmed the scouts at tick 2430. |
| `regiempty` | Untouched Regicide journal, empty bank, backpack, and equipment, zero coins, Ardougne | Confirmed the courier and commission, earned coins, and bought four balls of wool. The first supply run reached a path search failure on the way to Jiminua. The replay picked up three doses of antipoison item `179` at `(2467, 3177)`, including two respawns. |
| `regipipe` | Commissioned, at the Underground Pass temple doors | The first attempt opened the temple doors. The replay approached the repaired well from `(2010, 4711, 1)`, landed at `(2343, 9622, 0)`, exited at `(2312, 3216, 0)`, then confirmed the scouts, Lord Iorwerth, and the tracker in the journal. |
| `regipits` | Met scouts, at a pit landing at `(2354, 9656, 0)` | The climb arrived at `(2267, 3201, 0)` after the controller's state observation timed out. |
| `regicheck` | Commissioned, at the Isafdar entrance | Confirmed the scout, pendant, and footprints handoffs. A resumed controller engaged Tyras's guard and observed hits and XP. The controller stopped on a state update timeout during combat, and the account was later observed at the respawn tile. |
| `registill` | Received the book, at the Rimmington still with tar, coal, and later quest items | Consumed nine coal, closed the still, observed item `3221`, and assembled item `3219` from the stocked components. |
| `regicat` | Received the book, outside the catapult with a prepared barrel and cooked rabbit | The first launch observed a temporary staging tile before the journal advanced. The replay observed the guard accept the rabbit, the scene move to `(2314, 4550, 0)`, and journal stage 12 at tick 88 after returning to Isafdar. Lord Iorwerth's letter advanced the journal to stage 13 at tick 317. The Arandar gate crossed from `(2385, 3333, 0)` to `(2385, 3335, 0)` at tick 802. |
| `regireturn` | Received Lord Iorwerth's letter, outside Ardougne Castle | Completed Arianwyn's dialogue and the handoff to King Lathas. The journal was complete, quest points increased from 9 to 12, and the controller exited 0. A second invocation exited 0 with the same quest points. |

The initial quest suite passed 158 tests. The root and webclient typechecks passed. The broader `bun run check` reported Fleet Desk runtime test failures and was interrupted during host contention. Later stocked and full-backpack accounts completed after resuming. The eligible empty-bank account has no recorded completion. Fleet Desk verification remains pending. [Follow-up cohort](regicide-follow-up-cohort.json)

## State recovery and gate checkpoint

The focused replays used the normal quest entry point, Bun 1.3.14, TypeScript Lite, and local game revision 289 at a 400 ms tick. The Regicide controller SHA-256 was `b4b6f0f15b4468bd82daeccc4e51e8b38ed9f8acaf617305c41c845b9e277666`.

| Account | Start | Observed result |
| --- | --- | --- |
| `rgrevempty` | Untouched Regicide journal, completed Underground Pass, empty inventory and bank, Ardougne | Pausing Lite during the courier wait produced the recorded state timeout at tick 16. After Lite resumed, the same quest process observed ticks 17 and 18, checked the journal again, and returned to the courier wait. The local run was intentionally stopped after recovery. |
| `rgrevgate` | Recreated Tyras gate fixture at `(2187, 3171, 0)`, Regicide varp 328 set to 9 | Loaded an in-progress Regicide journal, crossed into camp, and verified stage 10 at tick 72. The controller was intentionally stopped after the handoff and exited 143. |

The quest suite and save-generator regression passed 160 tests. The root typecheck passed. [Regicide tests](../tasks/quests/regicide.test.ts) · [Save regression](../../sdk/test/save-generator.test.ts)

## Empty-bank travel preparation

Use the [preparation bench](regicide-preparation.ts) with a disposable local members world, the TypeScript Lite client, and the normal Regicide controller. Match the seed profile to the engine's `NODE_PROFILE`. The seed sets eligible skills and the completed prerequisites, and starts with an untouched Regicide journal, an empty bank and backpack, empty equipment slots, and zero coins.

From the repository root, seed a fresh account and attach its Lite client with a local `bot.env`. Run `start` beside the Ardougne bank, then reattach Lite and run `verify` after logout.

```sh
bun control/bench/regicide-preparation.ts seed rgprep01 regicide-prep
bun --env-file=bots/rgprep01/bot.env control/bench/regicide-preparation.ts start rgprep01 regicide-prep
bun --env-file=bots/rgprep01/bot.env control/bench/regicide-preparation.ts verify rgprep01 regicide-prep
```

1. Check the live empty bank and backpack, then wait for the natural courier and King Lathas's commission.
2. Acquire four balls of wool, three antipoison doses, the shortbow, bronze arrows, rope, a tinderbox, a spade, a usable melee weapon, and eight meals through gameplay.
3. If the complete 25-slot pack blocks the controller's four-slot check, bank the coin stack and resume the controller once. Confirm the Underground Pass cave landing and journal stage 2, then log out and verify the saved travel kit.

Use `resume` for a saved stage-2 account on the surface. The bench records preparation through the cave entrance and saved-loadout verification at journal stage 2. [Issue #180](https://github.com/notdiogenes/rs-sdk/issues/180)

On candidate `abc2b810`, `rgprep01` started from the verified empty bank. The normal controller confirmed the summons at tick 417 and the commission at tick 501. It earned its coins in-game and obtained the complete kit, including 15 arrows, three ropes, eight meals, and a mithril two-handed sword. It reached the final bank check with 25 occupied slots and exited 1 because only three were free.

The preparation script resumed that account's saved profile, banked the 405 remaining coins, and confirmed the cave landing at `(2494, 9716, 0)`. After logout, `verify` read journal stage 2 at `(2492, 9716, 0)` with the same kit, eight meals, three antipoison doses, and four free slots. Two separate stocked Stage 2 fixtures also reached the cave with four free slots. The fixture that started with three free slots banked its coin stack during the initial bank check.

## Independent preparation stages

Use a fresh local account for each attempt. Pass the same stage to `seed` and `run-stage`. The journal table in [Issue #180](https://github.com/notdiogenes/rs-sdk/issues/180) covers the natural courier and royal commission.

| Stage | Seeded entry | Required completion |
| --- | --- | --- |
| `empty-bank` | Untouched Regicide journal at Ardougne bank, completed Underground Pass, eligible Agility and Crafting, empty bank, backpack, and equipment, and zero coins. | Read the live journal and skills and open the bank to confirm the empty start. |
| `funding` | Journal stage 2 at Ardougne bank with only the King's message, empty bank and equipment, and zero coins. | Use the quest's coin source and earn at least nine coins, the wool funding target observed on the original empty-bank run. |
| `supplies` | Journal stage 2 at Ardougne bank with nine coins, empty bank and equipment, and the stocked kit missing wool and the spade. | Run the quest's supply routine to acquire four balls of wool and the spade. Confirm the complete travel kit and journal stage 2. |
| `packing` | Journal stage 2 at Ardougne bank with the stocked 24-slot kit plus a 405-coin stack. | Bank the coin stack, confirm the bank balance increased, keep the complete kit, and free the fourth slot. |
| `cave-entry` | Journal stage 2 at Ardougne bank with the stocked kit and four free slots. | Observe the normal controller enter the Underground Pass cave at `(2494, 9716, 0)`, then verify the journal and packed kit after logout and reload. |

For example, seed the packing fixture from the repository root, attach that account in Lite, then run the packing stage with its local `bot.env`.

```sh
bun control/bench/regicide-preparation.ts seed rgpack01 regicide-prep packing
RS_ACTIVITY_AUDIT=1 bun --env-file=bots/rgpack01/bot.env control/bench/regicide-preparation.ts run-stage rgpack01 regicide-prep packing
```

For `cave-entry`, wait for Lite to report logout, reattach the same account, and run `verify` with the same save profile. Each stage's audit records the account and observed checkpoint. Track independent passes in Issue #180. Use `start` for the full empty-bank preparation path and `resume` for a saved stage-2 surface account.

One independent local run per stage passed with game revision 289, TypeScript Lite, Bun 1.3.14, and the 400 ms tick. The funding fixture earned nine coins. The recovery fixture bought four balls of wool and picked up a spade, then confirmed the kit with a coin stack and three free slots. Packing banked the seeded 405 coins and left four free slots. Cave entry landed at `(2494, 9716, 0)`, and the reloaded account had the same kit and four free slots at journal stage 2. TypeScript and the 160 quest and save-generator tests passed.
