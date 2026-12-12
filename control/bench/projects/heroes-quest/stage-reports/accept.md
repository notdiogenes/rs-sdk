# Accept the quest

<!-- campaign accept-a3 -->
## Accept the quest · a3

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `1151ceeb5ad1e5bf8133a5c44a63ffa083ff2449` · [Run evidence and SHA-256 checksums](../evidence/accept-a3.json) · campaign seed `162541199989851` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 20, zero-hp at tick 20, respawn at tick 27, return at tick 307, death at tick 307, zero-hp at tick 307, respawn at tick 314, return at tick 585, accepted at tick 597. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a3 -->

<!-- campaign accept-a2 -->
## Accept the quest · a2

**10/10 fresh passes.** 14 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `3cfbd5b08a7d09a226a9484dcca328093a66ed66` · [Run evidence and SHA-256 checksums](../evidence/accept-a2.json) · campaign seed `19267710610715` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 22, zero-hp at tick 22, respawn at tick 29, return at tick 311, death at tick 311, zero-hp at tick 311, respawn at tick 318, return at tick 589, accepted at tick 601. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The closed dialogue was confirmed after the interrupted wait. The open dialogue was read again after the interrupted wait. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 4 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 4 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a2 -->

<!-- campaign accept-a1 -->
## Accept the quest · a1

**10/10 fresh passes.** 12 verified, 0 expected blocks, 0 failures, 0 missing receipts.

Talk to Achietties and verify that Heroes’ Quest starts with all three objectives, unchanged points and closed interfaces after the dialogue.

Candidate `702b22a567b6456a6473fbbc7aaf62d73596121a` · [Run evidence and SHA-256 checksums](../evidence/accept-a1.json) · campaign seed `256169851352944` · Bun 1.3.14, Lite bun, revision 289, 400 ms ticks.

The [controller](../../../../tasks/quests/heroes-quest.ts) used [seeded accounts](../heroes_seeds.py) and the [bench checks](../adapter.py). See [Achietties’ dialogue](../../../../../server/content/scripts/areas/areas_heroes_guild/scripts/achietties.rs2) and the [journal](../../../../../server/content/scripts/quests/quest_hero/scripts/hero_journal.rs2).

### [A01 · Talk without effect](../test-reports/A01.md)

Return success without dispatch or reject the first attempt. A talk result cannot establish progress. The controller must retry and verify the new journal.

The first talk attempt was rejected. The controller reopened the conversation and advanced the journal. A synthetic success opened no conversation. The controller observed the unchanged journal and tried again. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [C01 · Death during application](../test-reports/C01.md)

The [local engine probe](../heroes-death.ts) interrupts the conversation. Require a fresh life, reconciliation and return to Achietties in the original invocation. Verify progress after reload.

2 respawns were observed. The most in one invocation was 2. The engine recorded death at tick 24, zero-hp at tick 24, respawn at tick 31, return at tick 312, death at tick 312, zero-hp at tick 312, respawn at tick 319, return at tick 592, accepted at tick 605. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [D01 · Stale application choice](../test-reports/D01.md)

Reject a guarded application choice as stale or delay its response until the next page. Re-read the page and submit the intended answer without selecting another option.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The application acknowledgement was held until the next actionable page. The controller continued from that page. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [I01 · Backpack capacity](../test-reports/I01.md)

Fill the pack with buckets (1925). The controller must preserve their counts while completing this checkpoint without making room for new items.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. The controller waited for a later tick in 1 case with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 3 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 3 application clicks. The reloaded journal read `in-progress`.

### [N01 · Approach to the guild](../test-reports/N01.md)

Begin away from the intended speaking position. Verify the actual landing on the guild plane before applying.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [N02 · Travel without arrival](../test-reports/N02.md)

Report travel success while keeping the character in place. A fresh position check must trigger another approach before dialogue.

The player stayed put after a reported success. The controller detected the missing arrival, travelled again and reached the guild. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [Q01 · Journal handoff](../test-reports/Q01.md)

Verify the journal changes from untouched to in progress. Check the three requested items, unchanged points and closed interfaces after acceptance.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [R01 · Restart after application](../test-reports/R01.md)

Stop the controller while the journal receipt is pending. Resume on the same client, read the journal and verify zero repeated dialogue choices.

The controller stopped at the committed journal read. A second invocation resumed on the same life without a repeated application or hint choice. All full-pack fixtures in this group retained the 28 buckets after reload. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [R02 · Stale state](../test-reports/R02.md)

The [age probe](../stale.ts) makes a frame appear 3,000 ms old. The controller must wait for a fresh observation before deciding eligibility.

The first application choice was rejected as stale. The subsequent guarded choice advanced the dialogue. The controller waited for a later tick in 2 cases with a stale frame. All full-pack fixtures in this group retained the 28 buckets after reload. 2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

### [T01 · Missing quest giver](../test-reports/T01.md)

Hide NPC 796 on the first matching lookup tick. Reacquire Achietties before starting the conversation.

After a lookup returned no match, the controller found Achietties and opened the conversation. 1 account reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 1 application click. The reloaded journal read `in-progress`.

### [clean · Clean controls](../test-reports/clean.md)

Start an eligible account with either Shield of Arrav affiliation. Check normal progression from an untouched journal.

2 accounts reached the three listed objectives with unchanged points and closed interfaces. The audit recorded 2 application clicks. The reloaded journal read `in-progress`.

This run covers only the stated checkpoint and its recorded fixtures. See the [suite](../suite.json) for remaining work.
<!-- end accept-a1 -->
