import { runScript } from '../../sdk/runner';
import { leaveTutorial } from '../../control/tasks/tutorial';

await runScript(async (ctx) => {
    const { bot, sdk } = ctx;

    // Skip tutorial if active
    await leaveTutorial(ctx);

    // === YOUR SCRIPT LOGIC BELOW ===

    // Example: chop a tree
    const tree = sdk.findNearbyLoc(/^tree$/i);
    if (!tree) throw new Error('No tree is visible nearby.');
    console.log(`Found tree at (${tree.x}, ${tree.z})`);
    const result = await bot.chopTree(tree);
    if (!result.success) throw new Error(`Could not chop the tree: ${result.message}`);
    console.log(result.message);

    // === END SCRIPT LOGIC ===

}, {
    timeout: 60_000,  // 1 minute timeout
});
