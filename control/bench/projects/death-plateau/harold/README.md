# Harold’s drink and coin checkpoints

**Pending game runs.** The [isolated plan](suite.json) uses the ordinary [Death Plateau entry](../../../../tasks/quests/death-plateau.ts). The [offline tests](test_harold.py) exercise the planner and the observer’s acceptance and rejection rules. No stage, pair or source result is claimed. The primary [equipment cohort](../suite.json), its adjacent pairs and the untouched-journal owner run remain separate.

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
