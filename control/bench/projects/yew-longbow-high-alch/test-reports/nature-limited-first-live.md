# nature-limited — first live attempt (failed)

- Candidate and engine: `d3acee936073ee20a14a632db89c62c86f3def4e`
- Campaign seed: `3215`; fixture seed: `166056827567889`; disposable account: `sp94be7f001`
- Fixture: 65 strung bows and 60 Nature runes, fire staff, 99 base melee, Magic 55, Varrock West Bank.
- Normal controller was launched by the repository's script-project local-game harness.

## Observed results

- 25 confirmed casts; last confirmation at game tick 228, 0 carried bows, 35 carried Nature runes, 19201 coins, 87159 Magic experience.
- The next bank booth interaction was dispatched at tick 228 (reachable booth 2213). The first following observation timed out and the rejected-operation counter increased by one.
- Controller exit code 1: `Start within reach of a bank: Timeout waiting for bank interface to open`. No completion or reload receipt earned.
- Runtime and fixture checksums are in the original local receipt. Raw game saves, credentials, and logs were not published.

## Correction and replay

Wait from the confirmed game effect through the native spell delay before another dispatch, and retry one bank open after an observed operation rejection. Replay the exact campaign seed on the fixed candidate.
