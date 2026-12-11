import { walk, type QuestContext } from './shared';

const bread = 2309;
const count = ({ sdk }: QuestContext, id: number) =>
    sdk.getInventory().reduce((total, item) => total + (item.id === id ? item.count : 0), 0);

const bakeryStalls = [
    { at: [2667, 3310], stand: [2666, 3311] },
    { at: [2655, 3311], stand: [2657, 3312] },
    { at: [2667, 3310], stand: [2667, 3312] },
    { at: [2655, 3311], stand: [2656, 3313] },
] as const;

export async function collectBakeryBread(ctx: QuestContext, target: number) {
    const { sdk, bot } = ctx;
    const lootIds = [bread, 1891, 1901];
    let failed = 0;
    let pullsWithoutBread = 0;
    while (count(ctx, bread) < target) {
        const spot = bakeryStalls[failed % bakeryStalls.length]!;
        await walk(ctx, spot.stand[0], spot.stand[1], 0);
        if (sdk.getState()?.player?.combat.inCombat) await sdk.waitForTicks(10);
        await bot.dismissBlockingUI();
        const findStall = async () => (await sdk.scanNearbyLocs(5)).find(loc =>
            loc.id === 2561 && loc.x === spot.at[0] && loc.z === spot.at[1]);
        let stall = await findStall();
        if (!stall) {
            // An empty stall is replaced with a market table until it restocks.
            await sdk.waitForTicks(8);
            stall = await findStall();
        }
        const before = lootIds.map(id => count(ctx, id));
        const action = stall && await sdk.sendInteractLoc(stall.x, stall.z, stall.id, 2);
        const gotLoot = action && action.success && await sdk.waitForCondition(
            () => lootIds.some((id, index) => count(ctx, id) > before[index]!),
            4500, { expectedTimeout: true },
        ).catch(() => null);
        if (!gotLoot) {
            if (++failed >= 12) throw new Error('The bakery stalls did not yield loot from the available approaches.');
            continue;
        }
        failed = 0;
        if (count(ctx, bread) > before[0]!) pullsWithoutBread = 0;
        else if (++pullsWithoutBread >= 25) throw new Error('The bakery stalls yielded no bread after repeated successful pulls.');
        for (const [index, id] of lootIds.entries()) {
            if (id === bread || count(ctx, id) <= before[index]!) continue;
            const fresh = sdk.getInventory().findLast(item => item.id === id);
            if (fresh) {
                const dropped = await bot.dropItem(fresh, 1);
                if (!dropped.success) throw new Error(dropped.message);
            }
        }
    }
}
