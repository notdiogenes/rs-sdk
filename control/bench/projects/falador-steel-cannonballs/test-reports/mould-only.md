# [#216](https://github.com/notdiogenes/rs-sdk/issues/216) · Four cannonballs with only an ammo mould

**Passed on [cf52572c](https://github.com/notdiogenes/rs-sdk/commit/cf52572c987a127134889f4afd05a6168c3205a2).** The [normal script](../../../../tasks/make-cannonballs-falador.ts) banked four balls in one life. Repeating the same request after logout left skills and stock unchanged. [Recorded events and checksums](../evidence/mould-only-cf52572c.json) · [Replay](README.md) · [Assertions](../mould_checks.py).

The [fixture](../mould_only.py) starts at Falador East with Mining and Smithing 1, zero XP in both, item 4 in the backpack, no equipment and an empty bank. It passes only `RS_ACTIVITY_BANK_TARGET=4` to the task. The disposable members world used 100 ms ticks. Timings include logout and reload. No hosted rollout or stage or pair credit.

## First request

The controller banked the mould and chose Smithing training. It took the bronze pickaxe from the castle spawn at tick 423. Mining the first nine copper and nine tin already reached Mining 30. A separate Mining training task was unnecessary. The [ore table](../../../../../server/content/scripts/skill_mining/configs/mine.dbrow) and the saved Mining XP provide an independent count check.

| Material | Acquired | Verified use |
| --- | ---: | --- |
| Copper and tin | 12 each | Nine pairs then three at (3285, 3365). Twelve bronze bars reached Smithing 15 at 1,860 XP. |
| Iron | 56 | Loads of 27, 15, 7, 4, 1 and 2. Training produced 29 bars and 26 impurities. The spare ore went into steel. |
| Coal | 2 | Both mined west of Falador at tick 5706. Both carried to the bank, then used with the saved iron. |
| Steel | 1 | Smelted at tick 5866. Cast at 5877. The deposit confirmed four balls at tick 5915. |

The [gatherer](../../../../tasks/gather-ore.ts) moved on after combat at three iron sites. It completed the first 27-ore load near (2970, 3239). At 10,610 XP the last single ore was impure. The [trainer](../../../../tasks/supply-requirements.ts) requested two ore for one remaining bar. The first succeeded at tick 5501, reaching 10,922 XP and level 35. The spare returned to the bank at 5553. The [parent](../../../../tasks/falador-steel-cannonballs.ts) withdrew it for steel.

## Both saves

The first request took 621.33 seconds and the repeat 8.61 seconds. The repeat opened and closed the bank. The [checks](../mould_checks.py) re-read both binary saves with CRC checks and compared them with the audit and skills from the replacement clients.

| State | First reload | Second reload |
| --- | --- | --- |
| Mining | 59 (62,000 XP) | 59 (62,000 XP) |
| Smithing | 36 (12,297 XP) | 36 (12,297 XP) |
| Bank | 4 balls, 1 mould, 1 bronze pickaxe, 12 bronze bars, 29 iron bars | Identical |
| Bag and equipment | Empty | Empty |

## Comparisons and test limitations

- [b7775785](https://github.com/notdiogenes/rs-sdk/commit/b7775785b538686941f793c9fec5c867e3510ad9) left productive copper, tin and iron sites after 120 ticks. The account died on three journeys, resuming on lives 2, 3 and 4. The [baseline excerpt](../evidence/mould-only-cf52572c.json) records the first recovery after the third death through Smithing 19. No pass claimed.
- [cc351b66](https://github.com/notdiogenes/rs-sdk/commit/cc351b667406cca61103232587c26d470766eca7) measured time since the last ore gain. Both nine-pair bronze batches stayed at the first site. A five-ore batch was entirely impure at 9,977 XP. The controller mined six more and reached Smithing 35. It mined two coal and banked four balls. The repeat correctly skipped production, but the bench reused an exclusive log name and failed before the second save. An independent replay on cf52572c used an exact copy of the first save and verified unchanged XP and stock after another logout.
- [cf52572c](https://github.com/notdiogenes/rs-sdk/commit/cf52572c987a127134889f4afd05a6168c3205a2) used observed XP to reduce the second pair request to three. The observer archived the first logout and reload logs separately. The replay now does that itself. The two runs used the same account on the same world.

[Tests and dependency comparison](../evidence/mould-only-cf52572c.json) recorded 89 focused passes, two planner passes and 185 of 186 broader passes. The existing Runecraft exhaustion failure and seven TypeScript diagnostics remain. The scoped comparison used the tracked object pack in the baseline snapshot and flagged five stages and ten pairs for recheck.
