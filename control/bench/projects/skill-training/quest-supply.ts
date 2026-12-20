if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('Use a disposable LocalGame only');
}
const { runScript } = await import('../../../../sdk/runner');
const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    if (process.argv[2] === 'plateau') {
        await (await import('../../../tasks/quests/death-plateau')).prepareMapSupplies(ctx, 0);
    } else if (process.argv[2] === 'troll') {
        await (await import('../../../tasks/quests/troll-stronghold')).prepareDeparture(ctx);
    } else throw new Error('Unknown checkpoint');
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
export {};
