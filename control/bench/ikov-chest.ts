import { runScript } from '../../sdk/runner';
import { gatherArrows, leaveTemple } from '../tasks/quests/temple-of-ikov';

// Use the real six-chest search. The fixture assigns the reward to chest two.
const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    await gatherArrows(ctx, 1, async () => { throw new Error('Unexpected restock during chest probe'); });
    await leaveTemple(ctx);
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
