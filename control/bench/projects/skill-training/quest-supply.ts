if (!/^127\.0\.0\.1:\d+$/.test(process.env.SERVER ?? '') ||
    !/^ws:\/\/127\.0\.0\.1:\d+$/.test(process.env.GATEWAY_URL ?? '')) {
    throw new Error('Use a disposable LocalGame only');
}
const { runScript } = await import('../../../../sdk/runner');
const result = await runScript(async ctx => {
    await ctx.sdk.waitForReady();
    if (process.argv[2] === 'bread') {
        // Faults only in the disposable world. Keep the real resolver, stall
        // retry loop, bank, mixing dialogue, range and inventory observations.
        const { spyOn } = await import('bun:test');
        const bread = await import('../../../tasks/bread');
        const { breadMerchants } = await import('../../../tasks/bread-merchants');
        const ensure = bread.ensureBread;
        spyOn(bread, 'ensureBread').mockImplementation((context, target, options) => {
            const unavailable = new Map(options?.unavailable);
            for (const id of ['ground', 'watchman', ...breadMerchants.map(m => m.id)]) {
                unavailable.set(id, 'Isolated oven replay');
            }
            return ensure(context, target, { ...options, unavailable });
        });
        spyOn(ctx.bot, 'openShop').mockRejectedValue(new Error('Baker inaccessible in oven replay'));
        const scan = ctx.sdk.scanNearbyLocs.bind(ctx.sdk);
        spyOn(ctx.sdk, 'scanNearbyLocs').mockImplementation(async (...args) =>
            (await scan(...args)).filter(loc => loc.id !== 2561));
    }
    if (process.argv[2] === 'plateau' || process.argv[2] === 'bread') {
        await (await import('../../../tasks/quests/death-plateau')).prepareMapSupplies(ctx, 0);
    } else if (process.argv[2] === 'troll') {
        await (await import('../../../tasks/quests/troll-stronghold')).prepareDeparture(ctx);
    } else throw new Error('Unknown checkpoint');
}, { printState: false });
process.exitCode = result.success ? 0 : 1;
export {};
