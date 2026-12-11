import { auditEvent } from '../../../sdk/audit-trace';
import { resolveItemSupply } from '../supply-sources';
import { buyQuestSupply, groundItem, travel, walk, type QuestContext } from './shared';
import { toolkitLoc } from './toolkit-quest';

export { ensureQuestCoins, questCoinSourceIds, type QuestCoinOptions } from './quest-coins';

export async function ensureWaterContainer(ctx: QuestContext, bucketOnly = false) {
    const { sdk } = ctx;
    const container = bucketOnly ? /^bucket$/i : /^(?:bucket|jug)$/i;
    const maxPrice = 10;
    const result = await resolveItemSupply(ctx, {
        name: 'Water container',
        count: () => Number(!!sdk.findInventoryItem(container)),
        sources: [
            {
                id: 'lumbridge-bucket-shop',
                unavailable: () => sdk.countInventoryItems(/^coins$/i) < maxPrice ? 'Not enough carried coins' : undefined,
                async acquire() {
                    await walk(ctx, 3211, 3246);
                    try {
                        await buyQuestSupply(ctx, /^shop (?:keeper|assistant)$/i, 'Bucket', maxPrice);
                    } catch (error) {
                        if (!(error instanceof Error)) throw error;
                        auditEvent('setback', 'quest-bucket-shop', { message: error.message });
                    }
                },
            },
            {
                id: 'lumbridge-bucket-spawn',
                async acquire() {
                    await travel(ctx, 3225, 3293, 0);
                    await groundItem(ctx, /^bucket$/i, 3225, 3294);
                },
                recover(error) {
                    if (!(error instanceof Error) || (!error.message.startsWith('Could not travel to 3225, 3293') &&
                        error.message !== 'Could not find /^bucket$/i near 3225, 3294')) return false;
                    auditEvent('setback', 'quest-bucket-spawn-unavailable', { x: 3225, z: 3294, message: error.message });
                    return true;
                },
            },
            { id: 'al-kharid-bucket-spawn', acquire: () => groundItem(ctx, /^bucket$/i, 3307, 3195) },
        ],
    });
    if (result.shortage) throw new Error('Could not acquire a container for water.');
}

export async function fillQuestWater(ctx: QuestContext, { bucketOnly = false, fountain = [3221, 3226] }: { bucketOnly?: boolean; fountain?: readonly [number, number] } = {}) {
    const { bot, sdk } = ctx;
    const container = bucketOnly ? /^bucket$/i : /^(?:bucket|jug)$/i;
    const water = bucketOnly ? /^bucket of water$/i : /^(?:bucket|jug) of water$/i;
    if (sdk.findInventoryItem(water)) return;
    await ensureWaterContainer(ctx, bucketOnly);
    await travel(ctx, ...fountain, 4);
    await bot.useItemOnLoc(container, await toolkitLoc(ctx, ...fountain, [879]));
    await sdk.waitForCondition(() => !!sdk.findInventoryItem(water), 8_000);
}
