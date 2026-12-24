# nature-limited — verified disposable local-game replay

- Candidate and engine: `22db8847ce587e521c583851d8ce7e5171baa749`
- Campaign seed: `3215`; fixture seed: `166056827567889`; disposable account: `spba2635001`
- Setup: 65 strung bows, 60 Nature runes, equipped fire staff, maxed melee and Magic 55, Varrock West Bank.
- Verdict: **PASS** from the repository's script-project harness, a targeted seeded replay rather than a fresh full checkpoint qualification campaign.

| Observation | Result |
| --- | --- |
| Confirmed casts | 60 |
| Bow withdrawals | 25, 25, 10 |
| Bows left, bank + backpack | 5 |
| Nature runes left, bank + backpack | 0 |
| Exact depleted item | 561 |
| Coins gained | 46080 |
| Magic experience gained | 97500 |
| Saved reload | Verified |
| Completed-account rerun | 0 casts |

The controller confirmed each bow and rune consumption with coin and XP gain, preserved the protected unstrung bow, reloaded the same save, and verified the original depletion again. See the [sanitized receipt](end-to-end-receipts.json) for the measured input checksums, handoff and reload evidence.

Individual checkpoint and failure-scenario qualification remain pending. The user-directed scope is the full stocked alchemy loop and Fleet Desk availability.
