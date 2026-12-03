import { auditEvent } from '../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { ensureQuestCoins } from './quest-world-supplies';
import { buyQuestSupply, groundItem, itemNamed, prepareQuestStep, questPhase, talk, talkAt, travel, type QuestContext, type QuestStepSupplies } from './shared';

export const princeAliBeer = { name: 'Beer', id: 1917, count: 3 };

const supplies = {
    skirt: { name: 'Pink skirt', id: 1013, count: 1 }, beer: princeAliBeer,
    rope: { name: 'Rope', id: 954, count: 1 },
};
type Supply = keyof typeof supplies;

export async function collectPrinceSupply(ctx: QuestContext, item: Supply, bank: QuestStepSupplies) {
    const { bot, sdk } = ctx;
    const supply = supplies[item];
    const held = () => sdk.getInventory().filter(entry => entry.id === supply.id).reduce((sum, entry) => sum + entry.count, 0);
    if (held() >= supply.count) return;
    try {
        await prepareQuestStep(ctx, { ...bank, slots: supply.count - held(), withdraw: [supply] });
    } catch (error) {
        throwIfExecutionAborted();
        if (item !== 'beer' || !(error instanceof Error)) throw error;
        auditEvent('setback', 'prince-ali-beer-bank', {
            severity: 'warning', message: error.message, held: held(), next: 'bartender or ground spawn',
        });
    }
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
        case 'beer': {
            questPhase('prince-ali-get-beer', 'Getting three beers for Joe');
            const coins = sdk.countInventoryItems(/^coins$/i);
            if (coins >= 2 * (supply.count - held())) {
                for (let attempt = 0; attempt < 3 && held() < supply.count; attempt++) {
                    const before = held();
                    try {
                        await talkAt(ctx, 3045, 3257, /^bartender$/i, [/could i buy a beer please/i], 8_000);
                    } catch (error) {
                        throwIfExecutionAborted();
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
