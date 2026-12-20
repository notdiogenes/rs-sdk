# clean · Clean controls

Use a control run without a fault injection and verify the live and reloaded handoff.

[Bench contract](../../../../../docs/agents/fleet-desk-bench-suite.md#mandatory-scenarios)

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [cast](../stage-reports/cast.md) | `clean` · `155228879890403` | [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · 31.09 s | Diagnostic pass. Verify cast against the declared inventory and bank changes, then check persistence. Observed cast at tick 19. The controller used item 2353 on furnace 2781 at tick 8. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag. [Run 220659381535066](../evidence/cast-220659381535066.json) |
| [cast](../stage-reports/cast.md) | `clean` · `31658267057111` | [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · 31.21 s | Fresh pass. Verify cast against the declared inventory and bank changes, then check persistence. Observed cast at tick 25. The controller used item 2353 on furnace 2781 at tick 14. Reload verified an empty bank and 4 cannonballs, 1 ammo mould in the bag. [Run 18093390048657](../evidence/cast-18093390048657.json) |
| [deposit](../stage-reports/deposit.md) | `clean` · `82064894836767` | [c8f83e85](https://github.com/notdiogenes/rs-sdk/commit/c8f83e85668c4031e73012895068450fa2170553) · 43.4 s | Fresh pass. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 46. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag. [Run 133492804247321](../evidence/deposit-133492804247321.json) |
| [deposit](../stage-reports/deposit.md) | `clean` · `191074262150814` | [0124adda](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) · 37.82 s | Fresh pass. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 45. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag. [Run 156314836816996](../evidence/deposit-156314836816996.json) |
| [deposit](../stage-reports/deposit.md) | `clean` · `271925722524933` | [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · 46.28 s | Fresh pass. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 50. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag. [Run 152754759853577](../evidence/deposit-152754759853577.json) |
| [deposit](../stage-reports/deposit.md) | `clean` · `215248112977619` | [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · 58.29 s | Fresh pass. Verify deposit against the declared inventory and bank changes, then check persistence. Observed deposit at tick 67. The bank received 1 steel bar. Reload verified 1 steel bar in the bank and an empty bag. [Run 44477881339922](../evidence/deposit-44477881339922.json) |
| [deposit--finish](../stage-reports/deposit--finish.md) | `clean` · `106293414803207` | [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · 37.47 s | Diagnostic pass. Verify deposit → finish against the declared inventory and bank changes, then check persistence. Observed deposit at tick 43, finish at tick 46. The bank received 4 cannonballs. Reload verified 4 cannonballs, 1 ammo mould in the bank and an empty bag. [Run 99974426871958](../evidence/deposit--finish-99974426871958.json) |
| [finish](../stage-reports/finish.md) | `clean` · `279953021850416` | [e3b95144](https://github.com/notdiogenes/rs-sdk/commit/e3b95144002a088bfb90ad05059970122ac3e6da) · 35.34 s | Diagnostic pass. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 23. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 417 coins in the bank and an empty bag. Reopened at tick 17. [Run 149262963248896](../evidence/finish-149262963248896.json) |
| [finish](../stage-reports/finish.md) | `clean` · `179079609552735` | [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · 39.52 s | Fresh pass. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 23. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 736 coins in the bank and an empty bag. Reopened at tick 10. [Run 5540317451813](../evidence/finish-5540317451813.json) |
| [finish](../stage-reports/finish.md) | `clean` · `19102904537174` | [0124adda](https://github.com/notdiogenes/rs-sdk/commit/0124adda2365ca07b0153139f9272c05e4f39cb8) · 48.93 s | Fresh pass. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 32. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 175 coins in the bank and an empty bag. Reopened at tick 20. [Run 210056332721520](../evidence/finish-210056332721520.json) |
| [finish](../stage-reports/finish.md) | `clean` · `231010774814357` | [e29a0a43](https://github.com/notdiogenes/rs-sdk/commit/e29a0a43fd7a3514ede78a74fab3109cf1327c10) · 40.8 s | Fresh pass. Leave another recipe in stock. A satisfied target must prevent extra withdrawals or conversions. Observed finish at tick 26. One target credit for 9 banked. Reload verified 1 iron ore, 2 coal, 9 steel bars, 358 coins in the bank and an empty bag. Reopened at tick 11. [Run 266101103130891](../evidence/finish-266101103130891.json) |
| [steel](../stage-reports/steel.md) | `clean` · `171354425914523` | [3449b2a7](https://github.com/notdiogenes/rs-sdk/commit/3449b2a79d5eaab4a72b0b9e78dfd392539546c2) · 32.89 s | Diagnostic pass. Verify steel against the declared inventory and bank changes, then check persistence. Observed steel at tick 21. The controller used item 453 on furnace 2781 at tick 15. Reload verified an empty bank and 1 steel bar in the bag. [Run 169827105511034](../evidence/steel-169827105511034.json) |
| [steel](../stage-reports/steel.md) | `clean` · `161672285236911` | [0c1c644f](https://github.com/notdiogenes/rs-sdk/commit/0c1c644f32d6bbfebb97b390f7a5c13dc5448efb) · 36.43 s | Fresh pass. Verify steel against the declared inventory and bank changes, then check persistence. Observed steel at tick 23. The controller used item 453 on furnace 2781 at tick 17. Reload verified an empty bank and 1 steel bar in the bag. [Run 102153943332374](../evidence/steel-102153943332374.json) |

## Earlier diagnostics

## Furnace recipe diagnostics

The first question was whether a single item-on-furnace interaction produced the expected output in a disposable game and whether that output survived logout. Both runs used the [furnace helper](../probe.ts) at tile (2974, 3368, 0) on revision 289 with a 400 ms tick. The account had no seeded quest progress. Each run used a fresh game, and each reload attached a new Lite session.

| Recipe | Initial inventory | Dispatch | First observed effect | After reload |
| --- | --- | --- | --- | --- |
| Cast, Smithing 35 | One steel bar and one ammo mould | Steel on furnace 2781 at tick 17 | Four cannonballs, one mould at tick 28 | Same inventory at tick 3 |
| Steel, Smithing 30 | One iron ore and two coal | Coal on furnace 2781 at tick 11 | One steel bar at tick 16 | Same inventory at tick 3 |

[Exact seeds, audit events, before and after counts and save hashes](../evidence/furnace-probes.json) · [Candidate](https://github.com/notdiogenes/rs-sdk/commit/4d10e78c6b1835c273a09eab07c905deb0ce945a) · [Replay](../probe.py)

Both recipes passed the diagnostic. These runs bypassed the banking loop and did not exercise controller recovery. They carry no stage or pair credit.

## Normal controller checks

The controller used a separate disposable save for each stage and stopped at its own handoff. These checks exercise normal gameplay. The receipts identify the exact file hashes in the working tree at the time. They are exploratory and do not qualify a stage.

### Load

Start at Falador East Bank with one complete steel recipe banked. Verify exact withdrawals and an empty bank. [Seed 195715915112728](../evidence/clean-load.json) reached tick 24. One iron ore and two coal in the bag, with the bank empty after reload. [Results and earlier attempts](../stage-reports/load.md)

### Steel

Use coal on furnace 2781 with one iron and two coal at Smithing 30. Check for an actual bar before counting progress. [Seed 73769614012705](../evidence/clean-steel.json) reached tick 17. One steel bar in the bag and no remaining ore after reload. [Results and earlier attempts](../stage-reports/steel.md)

### Cast

Use the steel bar on furnace 2781 with an ammo mould at Smithing 35. Check consumption and mould retention. [Seed 260591976951590](../evidence/clean-cast.json) reached tick 22. Four cannonballs and the original mould in the bag after reload. [Results and earlier attempts](../stage-reports/cast.md)

### Deposit

Return from the furnace carrying one steel bar, then verify the bank and bag deltas. [Seed 89060451821285](../evidence/clean-deposit.json) reached tick 54. One steel bar in the bank and an empty bag after reload. [Results and earlier attempts](../stage-reports/deposit.md)

## Campaign 122711073587748

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [deposit--finish](../stage-reports/deposit--finish.md) | `clean` · `229690008180743` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 27.34 s | Fresh pass. Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. deposit at tick 42, finish at tick 44; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4. [Run 122711073587748](../evidence/deposit--finish-122711073587748.json) |

## Campaign 240655127797725

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel](../stage-reports/steel.md) | `clean` · `220053982514978` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 19.69 s | Fresh pass. Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. steel at tick 13; checks handoff-1. Reloaded bag 1 × item 2353, bank empty. [Run 240655127797725](../evidence/steel-240655127797725.json) |

## Campaign 269869165673087

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [cast](../stage-reports/cast.md) | `clean` · `169910679895797` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 23.16 s | Fresh pass. Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. cast at tick 20; checks handoff-1. Reloaded bag 4 × item 2, 1 × item 4, bank empty. [Run 269869165673087](../evidence/cast-269869165673087.json) |

## Campaign 48311483182139

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load](../stage-reports/load.md) | `clean` · `182781202232092` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 19.95 s | Diagnostic pass. Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. load at tick 19; checks handoff-1. Reloaded bag 1 × item 440, 2 × item 453, bank empty. [Run 48311483182139](../evidence/load-48311483182139.json) |
| [load](../stage-reports/load.md) | `transition-fresh` · `160245940540233` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 19.41 s | Diagnostic pass. Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. load at tick 23; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. [Run 48311483182139](../evidence/load-48311483182139.json) |

## Campaign 112222125825929

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel--steel](../stage-reports/steel--steel.md) | `clean` · `234774698815966` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 20.06 s | Fresh pass. Start furnace for steel, target untargeted. Bag 2 × item 440, 4 × item 453. Bank empty. steel at tick 16, steel at tick 21; checks handoff-1, handoff-2. Reloaded bag 2 × item 2353, bank empty. [Run 112222125825929](../evidence/steel--steel-112222125825929.json) |

## Campaign 38726716483553

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel--cast](../stage-reports/steel--cast.md) | `clean` · `205521617045821` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 23.58 s | Fresh pass. Start furnace for cannonballs, target untargeted. Bag 1 × item 440, 2 × item 453, 1 × item 4. Bank empty. steel at tick 12, cast at tick 23; checks handoff-1, handoff-2. Reloaded bag 4 × item 2, 1 × item 4, bank empty. [Run 38726716483553](../evidence/steel--cast-38726716483553.json) |

## Campaign 239972587389935

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel--deposit](../stage-reports/steel--deposit.md) | `clean` · `248522769753582` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 32.28 s | Diagnostic pass. Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. steel at tick 17, deposit at tick 48; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. [Run 239972587389935](../evidence/steel--deposit-239972587389935.json) |

## Campaign 190659992110668

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [cast--deposit](../stage-reports/cast--deposit.md) | `clean` · `74463927801769` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 38.35 s | Diagnostic pass. Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. cast at tick 20, deposit at tick 58; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4. [Run 190659992110668](../evidence/cast--deposit-190659992110668.json) |

## Campaign 38884057862515

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [cast--cast](../stage-reports/cast--cast.md) | `clean` · `173010171397219` | [77355f07](https://github.com/notdiogenes/rs-sdk/commit/77355f07c792a30002f84caa76e3a577d7eb2229) · 27.0 s | Fresh pass. Start furnace for cannonballs, target untargeted. Bag 2 × item 2353, 1 × item 4. Bank empty. cast at tick 21, cast at tick 34; checks handoff-1, handoff-2. Reloaded bag 8 × item 2, 1 × item 4, bank empty. [Run 38884057862515](../evidence/cast--cast-38884057862515.json) |

## Campaign 111402763344252

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [deposit](../stage-reports/deposit.md) | `clean` · `263047251738129` | [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · 30.22 s | Fresh pass. Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. deposit at tick 44; checks handoff-1. Reloaded bag empty, bank 1 × item 2353. [Run 111402763344252](../evidence/deposit-111402763344252.json) |

## Campaign 260736282017514

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel--deposit](../stage-reports/steel--deposit.md) | `clean` · `240635987156583` | [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · 33.03 s | Diagnostic pass. Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. steel at tick 15, deposit at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. [Run 260736282017514](../evidence/steel--deposit-260736282017514.json) |

## Campaign 175328785043282-e110c85-scope-superseded

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load](../stage-reports/load.md) | `transition-fresh` · `2928203086855` | [e110c85b](https://github.com/notdiogenes/rs-sdk/commit/e110c85bf00c90b373a1ec2483c08896044a2500) · 23.52 s | Diagnostic pass. Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. load at tick 24; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. [Run 175328785043282-e110c85-scope-superseded](../evidence/load-175328785043282-e110c85-scope-superseded.json) |

## Campaign 185058209789247

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [deposit](../stage-reports/deposit.md) | `clean` · `276857259691871` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 33.2 s | Fresh pass. Start furnace for steel, target 1. Bag 1 × item 2353. Bank empty. deposit at tick 43; checks handoff-1. Reloaded bag empty, bank 1 × item 2353. [Run 185058209789247](../evidence/deposit-185058209789247.json) |

## Campaign 188450739975542

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [steel--deposit](../stage-reports/steel--deposit.md) | `clean` · `271924008195743` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 30.56 s | Fresh pass. Start furnace for steel, target untargeted. Bag 1 × item 440, 2 × item 453. Bank empty. steel at tick 15, deposit at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 1 × item 2353. [Run 188450739975542](../evidence/steel--deposit-188450739975542.json) |

## Campaign 219296379133534

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [cast--deposit](../stage-reports/cast--deposit.md) | `clean` · `201244447425157` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 38.23 s | Fresh pass. Start furnace for cannonballs, target untargeted. Bag 1 × item 2353, 1 × item 4. Bank empty. cast at tick 21, deposit at tick 56; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4. [Run 219296379133534](../evidence/cast--deposit-219296379133534.json) |

## Campaign 34084599758304

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [deposit--finish](../stage-reports/deposit--finish.md) | `clean` · `191947223118433` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 35.65 s | Fresh pass. Start furnace for cannonballs, target 4. Bag 4 × item 2, 1 × item 4. Bank empty. deposit at tick 44, finish at tick 46; checks handoff-1, handoff-2. Reloaded bag empty, bank 4 × item 2, 1 × item 4. [Run 34084599758304](../evidence/deposit--finish-34084599758304.json) |

## Campaign 89651308732138

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load](../stage-reports/load.md) | `transition-fresh` · `144025476014289` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 21.34 s | Fresh pass. Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. load at tick 22; checks handoff-1, production-pack. Reloaded bag 1 × item 440, 2 × item 453, bank 1 × item 946, 26 × item 1511. [Run 89651308732138](../evidence/load-89651308732138.json) |
| [load](../stage-reports/load.md) | `clean` · `99935860527098` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 18.74 s | Fresh pass. Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. load at tick 21; checks handoff-1. Reloaded bag 1 × item 440, 2 × item 453, bank empty. [Run 89651308732138](../evidence/load-89651308732138.json) |

## Campaign 77721772580250

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load--steel](../stage-reports/load--steel.md) | `transition-fresh` · `214164303217577` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 33.56 s | Diagnostic pass. Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. load at tick 22, steel at tick 58; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. [Run 77721772580250](../evidence/load--steel-77721772580250.json) |
| [load--steel](../stage-reports/load--steel.md) | `clean` · `187429447944383` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 34.03 s | Diagnostic pass. Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. load at tick 18, steel at tick 55; checks handoff-1, handoff-2. Reloaded bag 1 × item 2353, bank empty. [Run 77721772580250](../evidence/load--steel-77721772580250.json) |

## Campaign 141220861256746

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load--cast](../stage-reports/load--cast.md) | `clean` · `65324926491908` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 36.06 s | Diagnostic pass. Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. load at tick 18, cast at tick 59; checks handoff-1, handoff-2. Reloaded bag 1 × item 4, 4 × item 2, bank empty. [Run 141220861256746](../evidence/load--cast-141220861256746.json) |
| [load--cast](../stage-reports/load--cast.md) | `transition-fresh` · `261604352376741` | [95f624d2](https://github.com/notdiogenes/rs-sdk/commit/95f624d21fe8eda0d1c6154b5972ddbed0a0e29c) · 38.49 s | Diagnostic pass. Start bank for cannonballs, target 4. Bag 1 × item 4, 1 × item 946, 26 × item 1511. Bank 1 × item 2353. load at tick 20, cast at tick 62; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 946, 26 × item 1511. [Run 141220861256746](../evidence/load--cast-141220861256746.json) |

## Campaign 3613532290027-fresh-b147e7e

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load--steel](../stage-reports/load--steel.md) | `clean` · `242102466253780` | [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · 33.58 s | Fresh pass. Start bank for steel, target 1. Bag empty. Bank 1 × item 440, 2 × item 453. load at tick 18, steel at tick 55; checks handoff-1, handoff-2. Reloaded bag 1 × item 2353, bank empty. [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) |
| [load--steel](../stage-reports/load--steel.md) | `transition-fresh` · `234661285040174` | [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · 42.42 s | Fresh pass. Start bank for steel, target 1. Bag 1 × item 440, 1 × item 946, 26 × item 1511. Bank 2 × item 453. load at tick 20, steel at tick 57; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 2353, bank 1 × item 946, 26 × item 1511. [Run 3613532290027-fresh-b147e7e](../evidence/load--steel-3613532290027-fresh-b147e7e.json) |

## Campaign 155660298641382-fresh-b147e7e

| Checkpoint | Fixture and seed | Candidate and duration | Result and evidence |
| --- | --- | --- | --- |
| [load--cast](../stage-reports/load--cast.md) | `clean` · `83339045309243` | [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · 36.62 s | Fresh pass. Start bank for cannonballs, target 4. Bag empty. Bank 1 × item 2353, 1 × item 4. load at tick 19, cast at tick 60; checks handoff-1, handoff-2. Reloaded bag 1 × item 4, 4 × item 2, bank empty. [Run 155660298641382-fresh-b147e7e](../evidence/load--cast-155660298641382-fresh-b147e7e.json) |
| [load--cast](../stage-reports/load--cast.md) | `transition-fresh` · `164516729712386` | [b147e7ea](https://github.com/notdiogenes/rs-sdk/commit/b147e7ea8460e508debe1f22a9fa1f40ea7f3fcf) · 41.55 s | Fresh pass. Start bank for cannonballs, target 4. Bag 1 × item 4, 1 × item 946, 26 × item 1511. Bank 1 × item 2353. load at tick 22, cast at tick 66; checks handoff-1, handoff-2, production-pack. Reloaded bag 1 × item 4, 4 × item 2, bank 1 × item 946, 26 × item 1511. [Run 155660298641382-fresh-b147e7e](../evidence/load--cast-155660298641382-fresh-b147e7e.json) |

- deposit--load/transition-fresh · Fresh pass · seed `66728308381952` · candidate `45273a81` · 23.17 s · [receipt](../evidence/deposit--load-144056428129278.json) · [stage report](../stage-reports/deposit--load.md). Fixture `{"start":"bank","product":"steel","inventory":{"440":1,"2353":1,"946":1,"1511":25},"bank":{"453":2},"expected":[{"bag":{"440":1},"bank":{"453":2,"2353":1,"946":1,"1511":25}},{"bag":{"440":1,"453":2},"bank":{"2353":1,"946":1,"1511":25}}],"target":2,"group":"transition","skills":{"Fletching":1},"prior":"fresh"}`; handoffs deposit at tick 20: {"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1},"deposited":1,"bank":{"453":2,"946":1,"1511":25,"2353":1}}, load at tick 25: {"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{"946":1,"1511":25,"2353":1}}; saved reload `{"saved-checkpoint":{"bag":{"440":1,"453":2},"worn":{},"bank":{"946":1,"1511":25,"2353":1},"tile":[3011,3355,0]}}`.

- deposit--load/clean · Fresh pass · seed `61199920367507` · candidate `45273a81` · 32.04 s · [receipt](../evidence/deposit--load-144056428129278.json) · [stage report](../stage-reports/deposit--load.md). Fixture `{"start":"furnace","product":"steel","inventory":{"2353":1},"bank":{"440":1,"453":2},"expected":[{"bag":{},"bank":{"440":1,"453":2,"2353":1}},{"bag":{"440":1,"453":2},"bank":{"2353":1}}],"target":2}`; handoffs deposit at tick 42: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"deposited":1,"bank":{"440":1,"453":2,"2353":1}}, load at tick 49: {"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{"2353":1}}; saved reload `{"saved-checkpoint":{"bag":{"440":1,"453":2},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0]}}`.

- load--finish/clean · Fresh pass · seed `109412807329192` · candidate `45273a81` · 18.23 s · [receipt](../evidence/load--finish-135344698008548.json) · [stage report](../stage-reports/load--finish.md). Fixture `{"start":"bank","product":"steel","inventory":{},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1}`; handoffs load at tick 10: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"2353":1}}, finish at tick 12: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"2353":1}}; saved reload `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0]}}`.

- load--finish/transition-fresh · Fresh pass · seed `215113063765461` · candidate `45273a81` · 19.01 s · [receipt](../evidence/load--finish-135344698008548.json) · [stage report](../stage-reports/load--finish.md). Fixture `{"start":"bank","product":"steel","inventory":{"440":1,"946":1,"1511":26},"bank":{"2353":1},"expected":[{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}},{"bag":{},"bank":{"2353":1,"440":1,"946":1,"1511":26}}],"target":1,"group":"transition","skills":{"Fletching":1},"prior":"fresh"}`; handoffs load at tick 18: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}, finish at tick 20: {"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"440":1,"946":1,"1511":26,"2353":1}}; saved reload `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1,"440":1,"946":1,"1511":26},"tile":[3011,3355,0]}}`.

- end-to-end/clean · Fresh pass · seed `142365417171051` · candidate `45273a81` · 52.54 s · [receipt](../evidence/end-to-end-24120881706292.json) · [stage report](../stage-reports/end-to-end.md). Fixture `{"start":"bank","product":"steel","inventory":{},"bank":{"440":1,"453":2},"expected":[{"bag":{"440":1,"453":2},"bank":{}},{"bag":{"2353":1},"bank":{}},{"bag":{},"bank":{"2353":1}},{"bag":{},"bank":{"2353":1}}],"target":1,"route":["load","steel","deposit","finish"],"group":"runtime"}`; handoffs completion at tick 89: {"route":[{"step":"load","tick":20,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{"440":1,"453":2},"bank":{}}},{"step":"steel","tick":57,"evidence":{"tile":[2974,3370,0],"lifeId":1,"bag":{"2353":1},"item":453,"furnace":2781,"dispatchTick":43}},{"step":"deposit","tick":87,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{},"deposited":1,"bank":{"2353":1}}},{"step":"finish","tick":89,"evidence":{"tile":[3011,3355,0],"lifeId":1,"bag":{},"bank":{"2353":1}}}]}; saved reload `{"saved-checkpoint":{"bag":{},"worn":{},"bank":{"2353":1},"tile":[3011,3355,0],"rerunFinishTick":12},"rerun-credit":{"banked":1,"item":2353,"target":1,"credits":1}}`.
