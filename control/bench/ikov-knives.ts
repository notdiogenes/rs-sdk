import { runScript } from '../../sdk/runner';
import { equip, ikovItems, stockWarriorKit, throwingKnivesHeld } from '../tasks/quests/temple-of-ikov-supplies';

// The previous attempt used its remaining knives during food resupply.
// Stop only after the production restock and equip actions have been observed.
const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    if (throwingKnivesHeld(ctx)) throw new Error('Expected depleted throwing knives.');
    await stockWarriorKit(ctx, true, 'knives');
    await equip(ctx, ikovItems.throwingKnives);
    await equip(ctx, [ikovItems.iceArrows]);
    if (throwingKnivesHeld(ctx) !== 200) throw new Error('Did not recover the planned knife stock.');
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
