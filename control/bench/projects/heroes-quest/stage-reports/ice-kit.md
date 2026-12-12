# Ice kit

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
