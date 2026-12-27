# Supplies before the secret path

At Catherby the controller must reserve four free slots or stop with all protected items intact. Six seeded lockstep diagnostics on candidate `ed96c95f` verified five handoffs and one expected refusal. Each used campaign seed 228 and fixture seed 212652075522765. Fresh qualification credit is zero. [Inputs and checksums](../evidence/revision.json) · [Results](../evidence/summary.json) · [I01 requirements](../../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios)

The [fixture](../adapter.py) starts at (2809, 3441, 0) after Saba with ten trout, ten bread, an iron bar and 3,600 coins. It equips an iron chainbody and banks three sharks and seven air runes. [Item IDs](../../../../../../server/content/pack/obj.pack) · [Journal](../../../../../../server/content/scripts/quests/quest_death/configs/quest_death.constant)

The [quest](../../../../../tasks/quests/death-plateau.ts) requests four slots here with no missing supplies. The [bank routine](../../../../../tasks/quests/shared.ts) releases the last removable slot first. On a successful handoff the [bench](../../boundary.mjs) stops before the first secret-path action. The [adapter](../adapter.py) checks actual slot releases and bank dispatches, validates the exact inventory, gear and bank in the save and checks the reloaded player. All six results below retain the in-progress journal and zero points.

| Fixture and proof | Free slots before → after | Handoff or refusal tick → reload tick | Elapsed ms | Observed effect |
| --- | --- | --- | ---: | --- |
| [Clean](../evidence/clean.json) | 6 → 6 | 9 → 8 | 39,297 | No bank action |
| [Full with clutter](../evidence/full.json) | 0 → 4 | 22 → 5 | 24,910 | Deposited one each of 440, 1519 and 1511, then 50 × 556 |
| [One short](../evidence/one-short.json) | 3 → 4 | 16 → 5 | 36,668 | Deposited only 50 × 556 |
| [Exact](../evidence/exact.json) | 4 → 4 | 9 → 6 | 31,819 | Retained copper and tin ore, skipped the bank |
| [One extra](../evidence/one-extra.json) | 5 → 5 | 9 → 4 | 26,135 | Retained copper ore, skipped the bank |
| [All protected](../evidence/protected.json) | 0 → 0 | 14 → 6 | 34,486 | Expected refusal with unchanged backpack, gear and bank |

## Stack release

The full and one-short fixtures both required clearing one stack of 50 air runes. Each saved 57 air runes at the bank and retained the two ores in the backpack. Their simulator dispatch releases were at ticks 17 and 11 respectively. Each audit records one rune deposit. These runs check capacity arithmetic and conservation. Timing-sensitive retries require their own trigger and 400 ms review. [Full](../evidence/full.json) · [One short](../evidence/one-short.json) · [Clock interpretation](../../../../../../docs/agents/lockstep.md)

## All protected

The extra items are a fly fishing rod, 40 feathers, three Asgarnian ales and a premade Blurberry special. The controller opened and closed the bank without any transfer, exited with code 1 and recorded “Need 4 free inventory slots for this quest step; the carried quest items fill the backpack”. Reload retained the full kit, gear and original bank. [Structured failure and reload](../evidence/protected.json) · [Guard](../../../../../tasks/quests/shared.ts)
