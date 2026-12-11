import { auditEvent } from '../../../sdk/audit-trace';
import { buyQuestSupply, groundItem, travel, walk, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

export { ensureQuestCoins, questCoinSourceIds, type QuestCoinOptions } from './quest-coins';

async function getWaterContainer(ctx: QuestContext, container: RegExp) {
    const { sdk } = ctx;
    if (sdk.findInventoryItem(container)) return;
    const maxPrice = 10;
    if (sdk.countInventoryItems(/^coins$/i) >= maxPrice) {
        await walk(ctx, 3211, 3246);
        try {
            await buyQuestSupply(ctx, /^shop (?:keeper|assistant)$/i, 'Bucket', maxPrice);
        } catch (error) {
            if (!(error instanceof Error)) throw error;
            auditEvent('setback', 'quest-bucket-shop', { message: error.message });
        }
    }
    if (sdk.findInventoryItem(container)) return;
    try {
        await travel(ctx, 3225, 3293, 0);
        await groundItem(ctx, /^bucket$/i, 3225, 3294);
    } catch (error) {
        if (!(error instanceof Error) || (!error.message.startsWith('Could not travel to 3225, 3293') &&
            error.message !== 'Could not find /^bucket$/i near 3225, 3294')) throw error;
        auditEvent('setback', 'quest-bucket-spawn-unavailable', { x: 3225, z: 3294, message: error.message });
        await groundItem(ctx, /^bucket$/i, 3307, 3195);
    }
}

export async function fillQuestWater(ctx: QuestContext, { bucketOnly = false, fountain = [3221, 3226] }: { bucketOnly?: boolean; fountain?: readonly [number, number] } = {}) {
    const { bot, sdk } = ctx;
    const container = bucketOnly ? /^bucket$/i : /^(?:bucket|jug)$/i;
    const water = bucketOnly ? /^bucket of water$/i : /^(?:bucket|jug) of water$/i;
    if (sdk.findInventoryItem(water)) return;
    await getWaterContainer(ctx, container);
    await travel(ctx, ...fountain, 4);
    await bot.useItemOnLoc(container, await toolkitLoc(ctx, ...fountain, [879]));
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(water), 8_000);
}
