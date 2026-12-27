# Harold’s drink and coin checkpoints

**Targeted lockstep diagnostics only.** The [isolated plan](suite.json) uses the ordinary [Death Plateau entry](../../../../tasks/quests/death-plateau.ts). The [offline tests](test_harold.py) exercise the planner and the observer’s acceptance and rejection rules. Only the cases in the results table below have game receipts. The primary [equipment cohort](../suite.json), its adjacent pairs and the untouched-journal owner run remain separate.

## Entry and handoff

Both [fixtures](adapter.py) start at the Catherby bank (2809, 3441, 0) with the secret way scouted, map 3104 carried and no document handed to Denulth. The [server flags](../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant) use varp 314 for equipment, 315 for path and 316 for Harold’s purse and flags. [Denulth](../../../../../server/content/scripts/quests/quest_death/scripts/death_ig_commander.rs2) initializes Harold with 100 coins. All entries preserve that amount at bits 9–23. The [checkpoint reader](../chain.py) verifies these fields in the actual start and saved player.

| Cohort | Start | Must observe after one [Harold conversation](../../../../../server/content/scripts/quests/quest_death/scripts/death_guard_equiproom.rs2) |
| --- | --- | --- |
| `ale` | 40/8 after the second Eohric conversation. Carry premade special 2028 for later. | Consume one Asgarnian ale 1905. Reach journal stage 5 and saved 50/8 with purse unchanged and bit 25 clear. Retain the special and map. |
| `special` | 50/8 after ale. Harold has yet to receive the special. | Consume one 2028. Observe the service milestone and stop at the dice phase before placing a stake. Require saved 50/8, bit 25 set, same purse, map and at least 1,000 player coins. |

The [observer](boundary.mjs) records the inventory immediately before talking to Harold and again at the next phase. The [adapter](adapter.py) rejects a repeated contact or wager, wrong tile or life, a changed map or extra debit. It checks the bank, inventory, gear, tile, in-progress journal, closed interfaces and zero quest points on reload. An expected exit of 86 means the observer stopped the controller at the named boundary.

## Run one deficit at a time

Use a clean prepared pin. The [runner](../../../script-project/main.py) needs a fresh output directory for each invocation. Start with the two controls, then the bank and merchant cases. Finish with the coin variants. Both cohorts accept each case below.

```sh
python3 control/bench/script-project/main.py run control/bench/projects/death-plateau/harold/suite.json ale "$(mktemp -d)/run" --candidate . --engine . --lockstep --seed 228 --case clean
```

| Case | [Initial stock](adapter.py) and proof |
| --- | --- |
| `clean` | Carry the drink and 1,050 coins. No withdrawal, purchase or earning. |
| `drink-bank` | Remove the drink. Bank exactly one, require a single slot-0 withdrawal and no purchase. |
| `buy` | No carried or banked drink. Require a [bank check and matching merchant](../../../../tasks/burthorpe-supplies.ts), one positive [shelf quote and exact debit](../../../../tasks/shop-supply.ts), one drink gained and later consumed. Tostig’s limit is 10. The Grand Tree bar’s is 50 with 1,000 coins reserved. |
| `coin-bank` | Carry the drink and 100 coins for ale or 999 for special. Withdraw the only banked coin. Require exactly 101 or 1,000 before service. |
| `earn` | Same one-short purse with empty bank. Verify the [citizen pickpocket](../../../../tasks/coin-supply.ts), first positive delta, exact credited balance and no repeated gain. Preserve any surplus. |

Each [I02 binding](suite.json) checks item, count and actual source before the delivered unit disappears. The [controller](../../../../tasks/quests/death-plateau.ts) checks 101 before stage 5 and 1,000 when preparing the wager. Its larger opening purse is a separate loadout request. These cases test item accounting in lockstep. A time-sensitive restock, late transaction or client interruption needs its own [timing decision](../../../../../docs/agents/lockstep.md). Keep `ale--special` pending until both deliveries are observed in one invocation.

## Historical scope

The [empty recheck](../../../evidence/dt/empty/death-plateau-shared-recheck.json) started unstarted with no backpack, gear or bank stock. It records citizens at 101, Tostig supplying one ale, citizens at target 1,030 with 1,032 carried, one premade special from the Blurberry bar, and a completed journal with one point after reload. The [earlier shared run](../../../evidence/dt/empty/death-plateau-shared.json) also records those source milestones. Their controller hashes differ from the [tested training candidate](../training/evidence/fish/228/summary.json). They establish historical route use with zero fresh gate credit.

Retain the [missing 96 coins](../../../evidence/dt/empty/death-plateau.json), [older replay](../../../evidence/dt/empty/death-plateau-replay.json) and [stale funding interruption](../../../evidence/dt/empty/death-plateau-shared-state.json) as regression references. The isolated one-short fixtures leave the drink in the pack. A separate shortfall at the [bar](../../../../tasks/burthorpe-supplies.ts) still needs an initial quote exceeding spendable coins, a confirmed exit and funding gain, a return quote, one purchase and the preserved wager reserve.

## Selected diagnostics

These [runner](../../../script-project/main.py) replays are filtered by case and seed. Each earns zero fresh gate passes. A source result applies only to the recorded stock and stage. The later wager, IOU, stones and quest reward are outside these observations.

| Case and fixture | Candidate and elapsed time | Contact → handoff → reload ticks | Result |
| --- | --- | --- | --- |
| [ale / clean · 212652075522765](evidence/ale/clean/228/001-clean.json) | [`c9ecee7f`](evidence/ale/clean/228/summary.json) · 95,452 ms | 253 → 282 → 5 | [Passed](evidence/ale/clean/228/events.json) · Stocked control. Map and 1,050 coins retained, with the premade special intact. |
| [special / clean · 212652075522765](evidence/special/clean/228/001-clean.json) | [`c9ecee7f`](evidence/special/clean/228/summary.json) · 80,889 ms | 253 → 288 → 4 | [Passed](evidence/special/clean/228/events.json) · Stocked control. Map and 1,050 coins retained, very-drunk flag set before any stake. |
| [ale / buy · 212652075522765](evidence/ale/buy/228/001-buy.json) | [`c9ecee7f`](evidence/ale/buy/228/summary.json) · 81,091 ms | 269 → 298 → 7 | [Passed](evidence/ale/buy/228/events.json) · Tostig · 1 × 1905 for 2 coins at tick 246. Map and 1,048 coins retained, with the premade special intact. |
| [special / buy · 212652075522765](evidence/special/buy/228/001-buy.json) | [`c9ecee7f`](evidence/special/buy/228/summary.json) · 173,697 ms | 935 → 969 → 4 | [Passed](evidence/special/buy/228/events.json) · Grand Tree bar · 1 × 2028 for 30 coins at tick 384. Map and 1,020 coins retained, very-drunk flag set before any stake. |

Both purchases followed a bank check. [Tostig](evidence/ale/buy/228/events.json) quoted 2 coins at 244, charged 2 at 246 and supplied one ale. The [Grand Tree route](evidence/special/buy/228/events.json) exhausted its first search budget and successfully replanned in 639 ms. The bar quoted 30 coins at 382, charged 30 at 384 and supplied one premade special. The controller returned to Harold with it. The [saved player](evidence/special/buy/228/001-buy.json) retained the map and 1,020 coins with no stake placed.

The two `drink-bank`, two `coin-bank` and two `earn` cases in the [plan](suite.json) remain unrun. So does the combined bar-funding case described above.
