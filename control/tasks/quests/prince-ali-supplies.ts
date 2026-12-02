import { auditEvent } from '../../../sdk/audit-trace';
import { ensureQuestCoins, ensureQuestPickaxe, fillQuestWater, mineQuestOre } from './quest-world-supplies';
import { buyQuestSupply, groundItem, itemNamed, prepareQuestStep, questPhase, talk, talkAt, travel, useTogether, type QuestContext, type QuestStepSupplies } from './shared';
import { toolkitLoc } from './toolkit-quest';

const supplies = {
    skirt: { name: 'Pink skirt', id: 1013, count: 1 }, clay: { name: 'Soft clay', id: 1761, count: 1 },
    bar: { name: 'Bronze bar', id: 2349, count: 1 }, beer: { name: 'Beer', id: 1917, count: 3 },
    rope: { name: 'Rope', id: 954, count: 1 },
};
type Supply = keyof typeof supplies;

export async function collectPrinceSupply(ctx: QuestContext, item: Supply, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const supply = supplies[item];
    const held = () => sdk.getInventory().filter(entry => entry.id === supply.id).reduce((sum, entry) => sum + entry.count, 0);
    if (held() >= supply.count) return;
    await prepareQuestStep(ctx, { ...bank, slots: supply.count - held(), withdraw: [supply] });
    if (held() >= supply.count) return;

    switch (item) {
        case 'skirt': {
            questPhase('prince-ali-find-skirt', 'Getting the pink skirt from a Varrock clothes shop');
            await ensureQuestCoins(ctx, 10, bank);
            const shops = [[3204, 3417, /^thessalia$/i], [3281, 3398, /^fancy dress shop owner$/i]] as const;
            for (let cycle = 0; cycle < 2 && !held(); cycle++) {
                for (const [x, z, seller] of shops) {
                    await travel(ctx, x, z, 3);
                    try {
                        await buyQuestSupply(ctx, seller, supply.name, 10);
                    } catch (error) {
                        if (!(error instanceof Error)) throw error;
                        auditEvent('setback', 'prince-ali-skirt-shop', { x, z, message: error.message });
                    }
                    if (held()) break;
                }
                if (!held() && cycle === 0) await sdk.waitForTicks(100);
            }
            break;
        }
        case 'clay': {
            questPhase('prince-ali-soften-clay', 'Mining and wetting clay for the key impression');
            await prepareQuestStep(ctx, { ...bank, slots: 3, withdraw: [{ name: 'Clay', count: 1 }] });
            if (!sdk.findInventoryItem(/^clay$/i)) {
                await ensureQuestPickaxe(ctx, bank);
                await mineQuestOre(ctx, 'Clay', 1, 2986, 3240, [2108, 2109]);
            }
            const water = /^(?:bucket|jug) of water$/i;
            await prepareQuestStep(ctx, { ...bank, withdraw: [{ name: 'Bucket of water', count: 1 }] });
            if (!sdk.findInventoryItem(water)) await fillQuestWater(ctx);
            await useTogether(ctx, /^clay$/i, water);
            await sdk.waitForCondition(() => held() >= 1, 8_000);
            break;
        }
        case 'bar': {
            questPhase('prince-ali-smelt-bronze', 'Mining copper and tin and smelting a bronze bar');
            await prepareQuestStep(ctx, { ...bank, slots: 3, withdraw: [{ name: 'Copper ore', count: 1 }, { name: 'Tin ore', count: 1 }] });
            if (!sdk.findInventoryItem(/^copper ore$/i) || !sdk.findInventoryItem(/^tin ore$/i)) await ensureQuestPickaxe(ctx, bank);
            await mineQuestOre(ctx, 'Copper ore', 1, 2978, 3247, [2090, 2091]);
            await mineQuestOre(ctx, 'Tin ore', 1, 2985, 3236, [2094, 2095]);
            await travel(ctx, 2975, 3368, 2);
            await bot.useItemOnLoc(/^copper ore$/i, await toolkitLoc(ctx, 2975, 3368, [2781]));
            await sdk.waitForCondition(() => held() >= 1, 9_000);
            break;
        }
        case 'beer': {
            questPhase('prince-ali-get-beer', 'Getting three beers for Joe');
            const coins = sdk.countInventoryItems(/^coins$/i);
            if (coins >= 2 * (supply.count - held())) {
                for (let attempt = 0; attempt < 3 && held() < supply.count; attempt++) {
                    const before = held();
                    try {
                        await talkAt(ctx, 3045, 3257, /^bartender$/i, [/could i buy a beer please/i], 8_000);
                    } catch (error) {
                        if (!(error instanceof Error)) throw error;
                        auditEvent('setback', 'prince-ali-beer-bartender', { message: error.message });
                        break;
                    }
                    if (before === held()) break;
                }
            }
            if (held() < supply.count) await groundItem(ctx, itemNamed(supply.name), 3077, 3441, supply.count);
            break;
        }
        case 'rope': {
            questPhase('prince-ali-get-rope', 'Getting rope from Ned');
            const tradeWool = sdk.countInventoryItems(/^ball of wool$/i) >= 4;
            if (!tradeWool) await ensureQuestCoins(ctx, 15, bank);
            await travel(ctx, 3101, 3258, 0);
            await talk(ctx, /^ned$/i, [/yes, i would like some rope/i,
                tradeWool ? /could you make me some rope/i : /please sell me some rope/i]);
            break;
        }
    }
    if (held() < supply.count) throw new Error(`Still need ${supply.count - held()} × ${supply.name} after trying its world sources.`);
    auditEvent('milestone', 'prince-ali-supply-acquired', { item: supply.name, id: supply.id, carried: held() });
}
