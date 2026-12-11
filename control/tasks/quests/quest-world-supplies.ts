import { auditEvent } from '../../../sdk/audit-trace';
import { questFood } from './quest-combat';
import { buyQuestSupply, groundItem, prepareQuestStep, questPhase, travel, walk, type QuestContext, type QuestStepSupplies } from './shared';
import { toolkitLoc } from './toolkit-quest';

export async function ensureQuestCoins(ctx: QuestContext, target: number, bank: QuestStepSupplies = {},
    nearbySpots: readonly (readonly [number, number])[] = [], { revisitSources = false, reserveBread = false } = {}) {
    const { bot, sdk } = ctx;
    const meals = reserveBread ? new RegExp(`(?!bread$)${questFood.source}`, questFood.flags) : questFood;
    const held = () => sdk.countInventoryItems(/^coins$/i);
    if (held() >= target) return;
    await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Coins', count: target }] });
    if (held() >= target) return;
    questPhase('quest-earn-coins', { target, carried: held() }, `Earning ${target} coins for quest supplies`);
    const life = sdk.getState()!.player!.lifeId;
    const origin = sdk.getState()!.player!;
    const spots = [...nearbySpots, [3217, 3226], [3278, 3187], [3017, 3238], [3237, 3398]] as const;
    const distance = ([x, z]: readonly [number, number]) => Math.max(Math.abs(origin.worldX - x), Math.abs(origin.worldZ - z));
    let last = 'No pickpocket target nearby';
    const orderedSpots = [...spots].sort((a, b) => distance(a) - distance(b));
    do {
        let reachedSource = false;
        for (const [x, z] of orderedSpots) {
            try {
                await travel(ctx, x, z, 3);
                reachedSource = true;
            } catch (error) {
                if (!revisitSources || !(error instanceof Error) || !error.message.startsWith('Could not travel')) throw error;
                last = error.message;
                continue;
            }
            let misses = 0;
            let previousTarget = -1;
            while (held() < target && misses < 12) {
                const player = sdk.getState()?.player;
                if (!player || player.isDead || player.lifeId !== life) throw new Error('Lost the active player while earning quest coins.');
                if (player.hp <= 4) {
                    const food = sdk.findInventoryItem(meals);
                    if (food) await bot.eatFood(food);
                    else {
                        questPhase('quest-coin-recover-health', 'Recovering health before pickpocketing again');
                        const recovered = Math.min(7, player.maxHp);
                        let current = player;
                        do {
                            const state = await sdk.waitForTicks(10);
                            if (!state.player || state.player.isDead || state.player.lifeId !== life) {
                                throw new Error('Lost the active player while waiting for health to recover.');
                            }
                            current = state.player;
                        } while (current.hp < recovered);
                        questPhase('quest-earn-coins', { target, carried: held() }, `Earning ${target} coins for quest supplies`);
                    }
                }
                const npc = sdk.getNearbyNpcs().filter(npc => /^(?:man|woman)$/i.test(npc.name) && npc.reachable !== false &&
                    npc.optionsWithIndex.some(option => /^pickpocket$/i.test(option.text)))
                    .sort((a, b) => Number(a.index === previousTarget) - Number(b.index === previousTarget) || a.distance - b.distance)[0];
                if (!npc) {
                    misses++;
                    await sdk.waitForTicks(3);
                    continue;
                }
                previousTarget = npc.index;
                const before = held();
                const picked = await bot.pickpocketNpc(npc);
                last = picked.message;
                if (held() > before) misses = 0;
                else {
                    misses++;
                    await sdk.waitForTicks(8);
                }
            }
            if (held() >= target) {
                auditEvent('milestone', 'quest-coins-earned', { target, carried: held() });
                return;
            }
        }
        if (!reachedSource) break;
        if (revisitSources) questPhase('quest-earn-coins', { target, carried: held(), last },
            `Earning ${target} coins for quest supplies`);
    } while (revisitSources);
    throw new Error(`Still need ${target - held()} quest coins. Last pickpocket outcome: ${last}`);
}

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
