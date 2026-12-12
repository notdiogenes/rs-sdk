# Ice kit

<!-- campaign ice-kit-ice-t3 -->
## Ice kit · ice-t3

**Diagnostic replay, no fresh credit.** 5 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `62133981428184` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t3.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

5 reached the western rockslide tile with a usable pickaxe and at least eight meals. 5 source receipts include a source tick, an item count and a subsequent handoff.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t3 -->

<!-- campaign ice-kit-ice-t2 -->
## Ice kit · ice-t2

**Diagnostic replay, no fresh credit.** 8 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `160673853399110` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t2.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [A01 · Action without effect](../test-reports/A01.md)

Recheck the actual effect after a rejected or ineffective action.

2 reached the Entrana route with ice gloves.

### [D01 · Dialogue](../test-reports/D01.md)

Verify the intended interaction on a fresh dialogue page.

1 reached the Entrana route with ice gloves.

### [I02 · Supply fallback](../test-reports/I02.md)

Isolate the declared source with earlier alternatives unavailable. Verify the exact item count, source tick and next handoff in one invocation.

3 reached the Entrana route with ice gloves. 3 source receipts include a source tick, an item count and a subsequent handoff.

### [R01 · Delayed effect](../test-reports/R01.md)

Reconcile a committed effect before retrying. Check the saved inventory for duplicate spending.

1 reached the Entrana route with ice gloves.

### [clean · Clean controls](../test-reports/clean.md)

Check the selected route on an active quest with the planned supplies.

1 reached eel preparation with a fire feather.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t2 -->

<!-- campaign ice-kit-ice-t1 -->
## Ice kit · ice-t1

**Diagnostic replay, no fresh credit.** 4 verified, 2 expected blocks, 0 failures, 0 missing receipts.

Candidate `9e55bba0d884e5bc2473c22cd82ce0c1994f7981` · campaign seed `225445259120671` · [Evidence index and SHA-256 checksums](../evidence/ice-kit-ice-t1.json)

The [controller](../../../../tasks/quests/heroes-quest.ts) must preserve the active journal and points. Confirm the fire feather for eel preparation or ice gloves for Entrana. Without either, verify the pickaxe, food, health, Prayer and space at (2837, 3517) on plane 0. See the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2), [supply cases](../item-fallbacks.md) and [adapter](../adapter.py).

### [Q01 · Quest progress](../test-reports/Q01.md)

Read the journal and preserve the current stage through preparation and reload.

1 reached the western rockslide tile with a usable pickaxe and at least eight meals. The expected `Mining below 50` block occurred 1 time with a verified reload. The expected `Prayer below 43` block occurred 1 time with a verified reload.

### [clean · Clean controls](../test-reports/clean.md)

Check the selected route on an active quest with the planned supplies.

2 reached the Entrana route with ice gloves. 1 reached eel preparation with a fire feather.

These results cover preparation only. The rockslide crossing, encounters and later objectives need separate checks.
<!-- end ice-kit-ice-t1 -->
