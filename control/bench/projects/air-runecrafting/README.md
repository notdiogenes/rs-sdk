# Falador East Bank Air runecrafting

The dedicated `craft-air-runes` activity shares temple interactions, supply
resolution, proof of crafting and checkpoint behavior with Body runecrafting.
Unlike the Body bootstrap it keeps crafting Air runes above level 20.
Every restock and final product deposit is at Falador East Bank (3012,3355).
It retains one Air talisman (1438), uses unnoted rune essence (1436), deposits
Air runes (556), and ends on observed exhaustion of carried and banked essence.
The existing Body and Magic supply routes remain separate.

## Local two-trip regression

From the repository root, after installing dependencies and packing the game
engine as described in [the local setup](../../../../docs/agents/quest-development.md#bring-up-a-playable-local-account):

```sh
python3 control/bench/projects/air-runecrafting/check.py /path/to/new/lockstep-output --clock lockstep
python3 control/bench/projects/air-runecrafting/check.py /path/to/new/realtime-output --clock realtime
```

Each invocation runs the normal task on a fresh disposable profile with 99
melee/Hitpoints, level 25 Runecraft, no inventory, and 32 essence plus one Air
talisman in the bank. The 25x local engine XP rate yields 4,000 XP across
the 27- and 5-essence trips. Verify each batch, zero stock, final bank tile,
and the CRC-checked saved bank and retained talisman after logout/reload.

This is a targeted stocked-route regression, not a full activity qualification
cohort. It does not exercise empty talisman stock, equipment changes, death,
or a Fleet Desk-managed timer or level finish. No production accounts are used.

## Recorded result

Both clocks passed on engine revision 289, Bun 1.3.14. See the
[Lockstep receipt](lockstep-result.json) and [400 ms real-time receipt](realtime-result.json).
The initial Lockstep fixture was rejected before play due to an invalid
account name; the next completed both batches but the fixture's XP check
assumed 1x rather than the configured 25x rate. Both corrected fixtures
passed with no change to the gameplay controller.

The progression suite passed 55/55 and the plan, law-rune and activity
compatibility suites passed 104/104. The wider runtime suite passed 35/36;
the failed assertion expected the old gateway diagnostic text without a
route field. Full TypeScript checking exhausted Node's default heap;
the Air task bundled successfully. The staged runtime comparison against
the checkout's main revision reported no adapter, resident runtime or solver
changes; deployed VPS pins were not inspected for this local test.
