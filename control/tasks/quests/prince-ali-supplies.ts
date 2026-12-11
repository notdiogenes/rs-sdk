import { auditEvent } from '../../../sdk/audit-trace';
import { resolveItemSupply, type ItemSupplySource } from '../supply-sources';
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
    const sources: ItemSupplySource[] = [{
        id: 'bank',
        acquire: missing => prepareQuestStep(ctx, { ...bank, slots: missing, withdraw: [supply] }),
        recover(error) {
            if (item !== 'beer' || !(error instanceof Error)) return false;
            auditEvent('setback', 'prince-ali-beer-bank', {
                severity: 'warning', message: error.message, held: held(), next: 'bartender or ground spawn',
            });
            return true;
        },
    }];
    if (item === 'skirt') {
        const shops = [[3204, 3417, /^thessalia$/i], [3281, 3398, /^fancy dress shop owner$/i]] as const;
        const visit = ([x, z, seller]: typeof shops[number]): ItemSupplySource => ({
            id: 'skirt-shop-' + x,
            async acquire() {
                questPhase('prince-ali-find-skirt', 'Getting the pink skirt from a Varrock clothes shop');
                await ensureQuestCoins(ctx, 10, bank);
                await travel(ctx, x, z, 3);
                try {
                    await buyQuestSupply(ctx, seller, supply.name, 10);
                } catch (error) {
                    if (!(error instanceof Error)) throw error;
                    auditEvent('setback', 'prince-ali-skirt-shop', { x, z, message: error.message });
                }
            },
        });
        sources.push(...shops.map(visit), {
            id: 'varrock-skirt-restock',
            async acquire() {
                await sdk.waitForTicks(100);
                await resolveItemSupply(ctx, {
                    name: 'Pink skirt after restock', count: held, sources: shops.map(visit),
                });
            },
        });
    } else if (item === 'beer') {
        sources.push({
            id: 'portsarim-bartender',
            unavailable: () => sdk.countInventoryItems(/^coins$/i) < 2 * (supply.count - held())
                ? 'Insufficient carried coins for the remaining beers' : undefined,
            async acquire(missing) {
                questPhase('prince-ali-get-beer', 'Getting three beers for Joe');
                for (let attempt = 0; attempt < missing && held() < supply.count; attempt++) {
                    const before = held();
                    await talkAt(ctx, 3045, 3257, /^bartender$/i, [/could i buy a beer please/i], 8_000);
                    if (held() <= before) break;
                }
            },
            recover(error) {
                if (!(error instanceof Error)) return false;
                auditEvent('setback', 'prince-ali-beer-bartender', { message: error.message });
                return true;
            },
        }, {
            id: 'monastery-beer-spawn',
            acquire: () => groundItem(ctx, itemNamed(supply.name), 3077, 3441, supply.count),
        });
    } else {
        const tradeWool = () => sdk.countInventoryItems(/^ball of wool$/i) >= 4;
        async function visitNed(useWool: boolean) {
            questPhase('prince-ali-get-rope', 'Getting rope from Ned');
            if (!useWool) await ensureQuestCoins(ctx, 15, bank);
            await travel(ctx, 3101, 3258, 0);
            await talk(ctx, /^ned$/i, [/yes, i would like some rope/i,
                useWool ? /could you make me some rope/i : /please sell me some rope/i ]);
        }
        sources.push({
            id: 'ned-wool',
            unavailable: () => tradeWool() ? undefined : 'Requires four balls of wool',
            acquire: () => visitNed(true),
        }, {
            id: 'ned-coins',
            acquire: () => visitNed(false),
        });
    }
    const result = await resolveItemSupply(ctx, { name: supply.name, itemId: supply.id, target: supply.count, count: held, sources });
    if (result.shortage) throw new Error(`Still need ${result.shortage} × ${supply.name} after trying its world sources.`);
    if (result.source) auditEvent('milestone', 'prince-ali-supply-acquired', { item: supply.name, id: supply.id, carried: held() });
}
