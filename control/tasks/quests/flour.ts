import { resolveItemSupply } from '../supply-sources';
import { changeFloor, groundItem, walk, type QuestContext } from './shared';

const flour = /^pot of flour$/i;
const pot = /^pot$/i;
const grain = /^grain$/i;
export const lumbridgeMill = { x: 3166, z: 3306 };

export async function collectFlour(ctx: QuestContext, reserveSlots: (slots: number) => Promise<void>) {
    const { bot, sdk } = ctx;
    const got = (item: RegExp) => !!sdk.findInventoryItem(item);
    if (got(flour)) return;
    const mill = lumbridgeMill;
    await reserveSlots(Number(!got(pot)));
    if (!got(pot)) await groundItem(ctx, pot, 3208, 3213);
    // Try the flour bin first, including on resume after earlier milling.
    await walk(ctx, mill.x, mill.z, 4);
    const millMessages = () => (sdk.getState()?.gameMessages ?? [])
        .filter(m => /hopper|flour bin|pot of flour|can.t reach/i.test(m.text)).slice(-5).map(m => m.text).join(' | ');
    const takeFlour = async () => {
        const bin = (await sdk.scanNearbyLocs(8)).find(loc => /^flour bin$/i.test(loc.name));
        if (!bin) throw new Error('No flour bin at the Lumbridge mill');
        const action = await bot.interactLoc(bin, /^empty$/i);
        if (await sdk.waitForCondition(() => got(flour), 3500).catch(() => null)) return action.message;
        const direct = await bot.useItemOnLoc(pot, bin, { timeout: 4000 });
        return `${action.message}; ${direct.message}`;
    };
    async function millGrain() {
        if (!got(grain)) {
            await reserveSlots(1);
            await walk(ctx, 3158, 3300, 4);
            const wheat = sdk.findNearbyLoc(/^wheat$/i);
            if (!wheat) throw new Error('Could not find wheat next to the mill');
            await bot.interactLoc(wheat, /pick/i);
            await sdk.waitForCondition(() => got(grain), 8000);
        }
        await walk(ctx, mill.x, mill.z, 4);
        while ((sdk.getState()?.player?.level ?? 0) < 2) await changeFloor(ctx, 'up', mill.x, mill.z);
        let loaded = false;
        for (let attempt = 0; attempt < 3 && !loaded; attempt++) {
            const hopper = sdk.findNearbyLoc(/^hopper$/i);
            if (!hopper) throw new Error('The upstairs hopper was not found');
            const before = sdk.countInventoryItems(grain);
            const startTick = sdk.getState()?.tick ?? 0;
            if (!before) break;
            await bot.useItemOnLoc(grain, hopper, { timeout: 4000 });
            loaded = !!(await sdk.waitForCondition(s => sdk.countInventoryItems(grain) < before ||
                s.gameMessages.some(m => m.tick >= startTick && /already grain in the hopper/i.test(m.text)), 3500).catch(() => null));
            if (!loaded) await sdk.waitForTicks(2);
        }
        if (!loaded) throw new Error('The mill did not confirm receiving the grain.');
        await sdk.waitForTicks(2);
        let milled = false;
        let operated = 'Hopper controls unavailable';
        for (let attempt = 0; attempt < 4 && !milled; attempt++) {
            const controls = (await sdk.scanNearbyLocs(8)).find(loc => /^hopper controls?$/i.test(loc.name) &&
                loc.optionsWithIndex.some(option => /^operate$/i.test(option.text)));
            if (controls) {
                const startTick = sdk.getState()?.tick ?? 0;
                operated = (await bot.interactLoc(controls, /^operate$/i)).message;
                milled = !!(await sdk.waitForCondition(s => s.gameMessages.some(m => m.tick >= startTick &&
                    /grain slides down the chute|flour bin downstairs is full/i.test(m.text)), 4500).catch(() => null));
            }
            if (!milled) await sdk.waitForTicks(3);
        }
        while ((sdk.getState()?.player?.level ?? 0) > 0) await changeFloor(ctx, 'down', mill.x, mill.z);
        const collected = await takeFlour();
        if (!got(flour)) throw new Error(`No flour collected. Hopper ${milled ? 'confirmed' : operated}. ` +
            `Bin ${collected}. Game messages ${millMessages()}`);
    }
    await resolveItemSupply(ctx, {
        name: 'Pot of flour',
        itemId: 1933,
        count: () => Number(got(flour)),
        sources: [
            { id: 'lumbridge-flour-bin', acquire: takeFlour },
            { id: 'lumbridge-grain-and-hopper', acquire: millGrain },
        ],
    });
}
