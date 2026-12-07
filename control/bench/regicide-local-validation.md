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
