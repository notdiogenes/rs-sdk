import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditState } from '../../sdk/audit-trace';
import { mealItems } from './food';
import { monasteryAccess } from './monastery-robes';
import { ensureQuestCoins } from './quests/quest-coins';
import { questPhase, talk, walk, type QuestContext } from './quests/shared';
import { buyShopSupply, ShopSupplyError, type ShopSupply } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';

const holy = 1718, unblessed = 1716, silver = 1714, wool = 1759, coins = 995, neck = 2;
const merchants: ShopSupply[] = [
    { id: 'silver-merchant', npc: /^Silver merchant$/i, npcId: 569, tile: [2658, 3316], level: 0, itemId: silver },
    { id: 'aemad-wool', npc: /^Aemad$/i, npcId: 590, tile: [2613, 3295], level: 0, itemId: wool },
    { id: 'kortan-wool', npc: /^Kortan$/i, npcId: 591, tile: [2613, 3295], level: 0, itemId: wool },
];
const jered = /^Brother Jered$/i;

// Optional mainland support. Never displace a necklace or deposit any kit.
// Coin acquisition can use ordinary food for survival. The caller must
// replenish it and recheck health before the next dangerous crossing.
export async function equipHolySymbol(ctx: QuestContext, journal?: number) {
    const { sdk, bot } = ctx;
    const { current, lifeId, withBank, withdraw, upstairs } = monasteryAccess(ctx, journal,
        [holy, unblessed, silver, wool, coins, ...mealItems.map(m => m.id)]);
    const count = (id: number) => countItems(current().inventory, id);
    const necklace = () => current().equipment.find(i => i.slot === neck)?.id;
    const missing = () => [silver, wool].filter(id => !count(id));
    const room = () => 28 - current().inventory.length;
    const supply = (itemId: number, sources: ItemSupplySource[]) =>
        resolveItemSupply(ctx, { name: 'holy-symbol', itemId, count: () => count(itemId), sources });
    const skip = (reason: string) => {
        auditEvent('setback', 'holy-symbol-unavailable', { reason, lifeId, tick: current().tick });
        return undefined;
    };
    if (necklace() === holy) return { itemId: holy, slot: neck, source: 'worn' };
    if (necklace() !== undefined) return skip('Occupied necklace slot.');
    const trained = current().prayers.prayerLevel >= 31;

    async function bank() {
        if (!room()) return;
        await withBank(async () => {
            await withdraw(holy);
            if (count(holy) || count(unblessed) || !trained) return;
            const take = (id: number) => supply(id, [{ id: 'bank', acquire: () => withdraw(id) }]);
            await take(unblessed);
            if (count(unblessed)) return;
            const parts = missing();
            const trade = parts.some(id => !sdk.getBankItems().some(i => i.id === id && i.count > 0));
            if (room() < parts.length + Number(trade && !count(coins))) return;
            for (const id of parts) await take(id);
        });
    }

    async function buy(itemId: number) {
        const shops = merchants.filter(s => s.itemId === itemId);
        let retried = false;
        for (;;) {
            let restock = false, transient = false;
            const result = await supply(itemId, shops.map(shop => ({
                id: shop.id,
                async acquire() {
                    let balance = count(coins);
                    try {
                        const sale = await buyShopSupply(ctx, shop, () => {
                            balance = count(coins);
                            return Number(!count(itemId));
                        }, {
                            // Silver costs 200 at stock 2 and 204 at stock 1.
                            maxUnitPrice: itemId === silver ? 204 : 4,
                            fund: async target => {
                                const slots = missing().length + Number(!count(coins));
                                if (room() < slots) return;
                                await ensureQuestCoins(ctx, target, { bank: 'nearest', slots, keep: /.*/ },
                                    [[2614, 3318], [2567, 3384]], { reserveBread: true, revisitSources: true });
                                current();
                            },
                        });
                        if (sale.acquired !== 1 || sale.quantity !== 1 || count(itemId) !== 1 ||
                            sale.price !== sale.coinsSpent || balance - count(coins) !== sale.price)
                            throw new Error('Unconfirmed symbol purchase ' + itemId);
                    } catch (error) {
                        current();
                        if (error instanceof ShopSupplyError) {
                            if (error.reason === 'no-effect' && balance !== count(coins))
                                throw new Error('Unconfirmed symbol payment ' + itemId);
                            restock ||= error.reason === 'zero-stock';
                            transient ||= ['missing-row', 'shop-unavailable', 'no-effect'].includes(error.reason);
                        }
                        throw error;
                    }
                },
                recover: error => error instanceof ShopSupplyError ||
                    error instanceof Error && /^Still need \d+ quest coins\./.test(error.message),
            })));
            if (!result.shortage || (!restock && (!transient || retried))) return;
            if (!restock) retried = true;
            questPhase('holy-symbol-stock', { itemId, lifeId, tick: current().tick }, 'Checking the Ardougne stall stock');
            await sdk.waitForTicks(restock ? 20 : 5);
        }
    }

    async function string() {
        if (room() < missing().length + Number(missing().length > 0 && !count(coins))) return;
        for (const id of missing()) {
            await buy(id);
            if (!count(id)) return;
        }
        for (let attempt = 1; attempt <= 2 && !count(unblessed); attempt++) {
            const slot = (id: number) => current().inventory.find(i => i.id === id)?.slot;
            const ball = slot(wool), star = slot(silver);
            if (ball === undefined || star === undefined) throw new Error('Lost symbol ingredients.');
            const a = count(silver), b = count(wool);
            await sdk.sendUseItemOnItem(ball, star);
            await sdk.waitForTicks(3);
            const done = count(silver) === a - 1 && count(wool) === b - 1 && count(unblessed) === 1;
            auditEvent(done ? 'check' : 'setback', 'holy-symbol-string', { lifeId, attempt, done, tick: current().tick,
                silver: count(silver), wool: count(wool), unblessed: count(unblessed) });
            if (done) return;
            if (count(silver) !== a || count(wool) !== b || count(unblessed))
                throw new Error('Unconfirmed unblessed symbol conversion.');
        }
    }

    async function bless() {
        const result = await supply(unblessed, [{ id: 'string', acquire: string }]);
        if (result.shortage) return;
        await upstairs('Taking the symbol to Brother Jered', async () => {
            await walk(ctx, 3046, 3488, 1);
            for (let attempt = 1; attempt <= 2 && !count(holy); attempt++) {
                const before = count(unblessed);
                if (!before || current().player!.level !== 1) throw new Error('Lost the symbol or monastery floor.');
                const npc = sdk.findNearbyNpc(jered);
                if (npc?.id === 802 && npc.reachable !== false)
                    await talk(ctx, jered, [/^What can you do to help a bold adventurer like myself\?$/i, /^Yes please\.$/i]);
                if (!count(holy)) await sdk.waitForTicks(5);
                const done = count(holy) === 1 && count(unblessed) === before - 1;
                auditEvent(done ? 'check' : 'setback', 'holy-symbol-bless', { lifeId, attempt, npcId: npc?.id, done,
                    before, unblessed: count(unblessed), holy: count(holy), tick: current().tick });
                if (done) return;
                if (count(unblessed) !== before || count(holy)) throw new Error('Unconfirmed Brother Jered exchange.');
            }
        });
    }

    const result = await supply(holy, [
        { id: 'bank', acquire: bank },
        { id: 'brother-jered', unavailable: () => trained ? undefined : 'Requires Prayer 31.', acquire: bless },
    ]);
    if (result.shortage) return skip('No verified Holy symbol source.');
    const item = current().inventory.find(i => i.id === holy);
    if (!item || necklace() !== undefined || current().player!.level !== 0) throw new Error('Symbol or necklace slot changed.');
    const before = count(holy);
    await bot.equipItem(item);
    if (necklace() !== holy || count(holy) !== before - 1) await sdk.waitForTicks(2);
    if (necklace() !== holy || count(holy) !== before - 1) throw new Error('Unconfirmed worn Holy symbol.');
    const receipt = { itemId: holy, slot: neck, source: result.source ?? 'pack' };
    auditEvent('milestone', 'holy-symbol-equipped', { ...receipt, lifeId, tick: current().tick, state: auditState(current()) });
    return receipt;
}
