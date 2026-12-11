# Preflight — eligibility before speaking to Achietties

**10/10 fresh passes, 5 expected blocks, 0 failures.** The [entry point](../../../../tasks/quests/heroes-quest.ts) must return the correct admission decision without changing the account. Every save loaded on plane 0 at (2904,3510). All 15 checks left Heroes’ Quest untouched, dispatched no gameplay action and preserved the checked state after reload. This checkpoint stops before speaking to Achietties.

Candidate `8a9561bae710c6bb936b149bef8c78ab20db45e1` · [receipts and SHA-256 checksums](../evidence/preflight.json) · campaign seed `270751007775666` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

## [clean · Clean controls](../test-reports/clean.md)

Could a fresh, eligible account enter? Each [synthetic save](../heroes_seeds.py) completed one Shield branch and the three other prerequisites. At exactly 55 points the entry check returned eligible for both without dispatch. The untouched journal, points and empty pack survived reload.

## [I01 · Full backpack](../test-reports/I01.md)

Does admission depend on room? The [adapter](../adapter.py) filled all 28 slots with buckets (1925). Both profiles were eligible with and without a stale reading. All 28 buckets were present after reload. This test does not check banking for later scenes.

## [R02 · Stale reading](../test-reports/R02.md)

Would an old frame authorize progression? The [preload](../stale.ts) reported 3,000 ms of age on one advancing frame. For each gang, with an empty and full pack, the decision came on a later tick. Saved items and points did not change. A client restart remains a separate probe.

## [Q01 · Quest prerequisites](../test-reports/Q01.md)

Do the [server conditions](../../../../../server/content/scripts/quests/quest_hero/scripts/quest_hero.rs2) hold independently? Each gang passed the exact 55-point threshold. Removing a single point blocked entry with all quest flags present. Removing each quest separately while replacing its points blocked only that quest. Each refusal exited 1 before interaction, left Heroes untouched and preserved the expected points on reload.

## Limits and next check

[I02 supply recovery](../item-fallbacks.md), action interruption, repeated death, partner coordination, reward and the [acceptance stage](../suite.json) remain pending. Every change to a participating file requires a new preflight run before pairing.
