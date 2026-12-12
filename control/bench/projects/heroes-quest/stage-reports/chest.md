# Recover Pete’s candlesticks

At J12, Black Arm must recover both candlesticks (1577), retain the keyring and reach `share-candle` with the bank closed. [The bank replay passed](../evidence/chest-shilo1.json#L1-L11) on [dcf0a65](https://github.com/notdiogenes/rs-sdk/commit/dcf0a65d6321bfe019f678d99469b027dd5c7935). **Fresh gate 0/10.** [Counting rules](../../../../../docs/agents/quest-development.md#count-local-stage-and-pair-results)

## I02 · Both candles in Shilo bank

[Campaign 193](../evidence/chest-shilo1.json#L1-L11) · `chest-1577-bank` · seed `65208592195798` · 23.071 seconds · Bun 1.3.14 · Bun Lite · revision 289 · 400 ms ticks · [Test report](../test-reports/I02.md#banked-candlesticks-at-shilo)

[The chest checks the total already owned](../../../../../server/content/scripts/quests/quest_hero/scripts/locs/brimhaven_scarface_mansion.rs2#L79-L91). A banked candle makes another search return an empty chest. The [fixture](../black_arm_cases.py#L51-L97) put both candles in a single bank slot, none in the backpack and the player at (2852, 2953, 0) with access to Shilo. The [controller](../../../../tasks/quests/heroes-quest/black-arm.ts#L181-L200) checks bank stock before requesting a replacement.

At tick 18 the client requested two items from bank slot 0. The dispatch labels that slot **Fire feather (1583)** because the [SDK reads the backpack slot](https://github.com/notdiogenes/rs-sdk/blob/dcf0a65d6321bfe019f678d99469b027dd5c7935/sdk/audit-trace.ts#L55-L73). The [original dispatch and stock change](../evidence/chest-shilo1.json#L42-L78) show the mismatch described in the [audit issue](https://github.com/notdiogenes/rs-sdk/issues/193#issuecomment-7651948105). The [verifier](../black_arm_solo.py#L155-L194) checked the slot, quantity and both balances. At tick 21 the bank held zero candles and the pack held two. The feather stayed in the pack.

Black Arm reached `share-candle` at tick 27 with the bank closed. After reload at (2851, 2953, 0), the account had J12, 55 quest points, both candles, one keyring, one fire feather, one cooked lava eel, 120 coins and the same three armour pieces. [Handoff](../evidence/chest-shilo1.json#L11-L41) · [Saved checkpoint](../evidence/chest-shilo1.json#L146-L151)

The [partner transfer](share-candle.md) used a separate starting save. The [suite](../suite.json) still requires fresh checks, including held candles, the first chest search, a repeat search after loss and the two-slot limit.
