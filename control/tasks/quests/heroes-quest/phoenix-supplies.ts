import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { onKaramja } from '../../bread-merchants';
import { mealCount } from '../../food';
import { ensureQuestMeals } from '../../quest-meals';
import { buyShopSupply, ShopSupplyError, type ShopSupply } from '../../shop-supply';
import { ensureCoins, resolveItemSupply, type ItemSupplySource } from '../../supply-requirements';
import { itemNamed, makeQuestBankSpace, openNearestQuestBank, travel, type QuestContext } from '../shared';
import { inHeroesHideout, leaveHeroesSideRoom, leaveHeroesStraven, phoenixCount, phoenixReader, phoenixRoom,
    phoenixTick } from './phoenix-routes';

export const casts = 55;
const reserved = [1577, 1579, 1580, 1583, 1584, 1585, 1586, 1588, 2149, 556, 558];
const keep = [...reserved, 995];
type Read = Awaited<ReturnType<typeof phoenixReader>>;
export const phoenixRunes = (s: Awaited<ReturnType<Read>>) =>
    ({ air: phoenixCount(s, 556), mind: phoenixCount(s, 558), meals: mealCount(s.inventory) });
export function phoenixStockReady(s: Awaited<ReturnType<Read>>) {
    const { air, mind, meals } = phoenixRunes(s);
    return air >= casts && mind >= casts && meals >= 8;
}

async function bankRunes(ctx: QuestContext, current: Read) {
    const { sdk, bot } = ctx;
    await openNearestQuestBank(ctx);
    try {
        const s = await current();
        const needed = [556, 558].filter(id => !phoenixCount(s, id)).length;
        await makeQuestBankSpace(ctx, needed, undefined, i => keep.includes(i.id) || !!mealCount([i]));
        for (const id of [556, 558]) {
            const stock = () => sdk.getBankItems().find(i => i.id === id);
            // A short withdrawal can leave usable stock in the bank. Only
            // retry a smaller deficit after both sides of the transfer agree.
            for (;;) {
                const before = await current();
                const row = stock();
                const held = phoenixCount(before, id);
                if (!row || !row.count || held >= casts) break;
                const bankBefore = row.count;
                const amount = Math.min(casts - held, bankBefore);
                const sent = await bot.withdrawItem(row, amount, { asNote: false });
                let after = await current();
                if (phoenixCount(after, id) === held || stock()?.count === bankBefore) {
                    await phoenixTick(ctx, after.tick);
                    after = await current();
                }
                const acquired = phoenixCount(after, id) - held;
                const bankAfter = stock()?.count ?? 0;
                if (!sdk.isBankOpen() || acquired <= 0 || acquired > amount || acquired !== bankBefore - bankAfter)
                    throw new Error('Unconfirmed Phoenix rune withdrawal.');
                auditEvent('check', 'heroes-phoenix-runes', { itemId: id, source: 'bank', requested: amount,
                    before: held, acquired, remaining: casts - held - acquired, bankBefore, bankAfter,
                    lifeId: after.player.lifeId, slot: row.slot, tick: after.tick, success: sent.success,
                    partial: sent.partial, state: auditState(after) });
            }
        }
    } finally {
        if (sdk.isBankOpen() && sdk.getState()?.player?.lifeId === (await current()).player.lifeId) await bot.closeBank();
    }
}

function runeShop(ctx: QuestContext, current: Read, shop: ShopSupply): ItemSupplySource {
    const needed = () => Math.max(0, casts - countItems(ctx.sdk.getInventory(), shop.itemId));
    return { id: shop.id, recover: error => error instanceof ShopSupplyError, async acquire() {
        while (needed()) {
            await buyShopSupply(ctx, { ...shop, stackable: true }, needed, { fund: async amount => {
                const s = await current();
                const protectedNames = s.inventory.filter(i => keep.includes(i.id) || mealCount([i]));
                await ensureCoins(ctx, amount, { slots: 1 + Number(!phoenixCount(s, 995)),
                    keep: new RegExp(protectedNames.map(i => itemNamed(i.name).source).join('|'), 'i') });
                await current();
            } });
            await current();
        }
    } };
}

function runeSpawn(ctx: QuestContext, current: Read, id: number, x: number, z: number): ItemSupplySource {
    return { id: 'spawn-' + x + '-' + z, async acquire() {
        await travel(ctx, x, z, 2);
        const drop = (await ctx.sdk.scanGroundItems(6)).find(i => i.id === id && i.x === x && i.z === z && i.reachable === true);
        const s = await current();
        if (drop && phoenixCount(s, id) < casts) await ctx.bot.pickupItem(drop);
    } };
}

export async function preparePhoenixRunes(ctx: QuestContext) {
    const current = await phoenixReader(ctx);
    const entry = await current();
    if (phoenixStockReady(entry)) return phoenixRunes(entry);
    const island = !!phoenixRoom(entry) || onKaramja(ctx);
    if (island) {
        await leaveHeroesSideRoom(ctx);
        const { crossHeroesFerry } = await import('./gang-travel');
        await crossHeroesFerry(ctx, 'return', 'phoenix');
    }
    if (inHeroesHideout(await current())) await leaveHeroesStraven(ctx);
    for (;;) {
        const before = await current();
        if (mealCount(before.inventory) < 8) {
            // Meal acquisition can spend coins. The sailing controller
            // reserves the fare from the post-purchase balance.
            const freeSlots = [556,558].filter(id => !phoenixCount(before, id)).length;
            await ensureQuestMeals(ctx, 8, { protectIds: reserved, freeSlots });
            await current();
        }
        await bankRunes(ctx, current);
        for (const itemId of [556, 558]) {
            if (phoenixCount(await current(), itemId) >= casts) continue;
            await resolveItemSupply(ctx, { name: 'Wind Strike runes', itemId, target: casts,
                count: () => countItems(ctx.sdk.getInventory(), itemId), sources: [
                    runeShop(ctx, current, { id: 'aubury', itemId, npcId: 553, npc: /^Aubury$/i, tile: [3253, 3402] }),
                    runeShop(ctx, current, { id: 'betty', itemId, npcId: 583, npc: /^Betty$/i, tile: [3012, 3259] }),
                    ...(itemId === 556 ? [runeSpawn(ctx, current, 556, 3150, 3247),
                        runeSpawn(ctx, current, 556, 2938, 3158)] : [runeSpawn(ctx, current, 558, 3206, 3208)]),
                ] });
        }
        const stocked = await current();
        if (phoenixStockReady(stocked)) break;
        auditEvent('setback', 'heroes-phoenix-resupply', { ...phoenixRunes(stocked), state: auditState(stocked) });
        await phoenixTick(ctx, stocked.tick);
    }
    if (island) {
        const { crossHeroesFerry } = await import('./gang-travel');
        await crossHeroesFerry(ctx, 'outbound', 'phoenix');
        await travel(ctx, 2793, 3188, 1);
    }
    const done = await current();
    if (!phoenixStockReady(done)) throw new Error('Wind Strike supplies missing after travel.');
    return phoenixRunes(done);
}
