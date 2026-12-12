import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../../../sdk/execution-context';
import { buyShopSupply, ShopSupplyError, type ShopSupply } from '../../shop-supply';
import { ensureQuestCoins } from '../quest-coins';
import { continueDialog, travel, type QuestContext } from '../shared';
import { resolveEelBank } from './eel-kit';
import { freshHeroesState } from './state';

type State = Awaited<ReturnType<typeof freshHeroesState>>;
const armour = [{ id: 1165, slot: 0 }, { id: 1125, slot: 4 }, { id: 1077, slot: 7 }] as const;
const shops: Record<string, Omit<ShopSupply, 'itemId'>> = {
    valaine: { id: 'valaine', npc: /^Valaine$/i, npcId: 536, tile: [3193, 3361], level: 1 },
    horvik: { id: 'horvik', npc: /^Horvik$/i, npcId: 549, tile: [3229, 3438], level: 0 },
    zenesha: { id: 'zenesha', npc: /^Zenesha$/i, npcId: 589, tile: [2653, 3295], level: 0 },
    louie: { id: 'louie', npc: /^Louie legs$/i, npcId: 542, tile: [3316, 3175], level: 0 },
    resale: { id: 'resale', npc: /^Shop keeper$/i, npcId: 522, tile: [3218, 3415], level: 0 },
};
const suppliers = { 1165: ['valaine'], 1125: ['horvik', 'zenesha'], 1077: ['louie', 'valaine'] };
const caskets = [2714, 2717, 2720, 3511, 3517, 3519];
const keep = /^(?:coins|black full helm|black platebody|black platelegs|.*armband|fire feather|.*lava eel|.*gloves|.*key.*|.*papers|.*candlestick|casket.*)$/i;
const equipped = (s: State, id: number, slot: number) => s.equipment.some(i => i.id === id && i.slot === slot);
export const wearingBlackArmour = (s: State) => armour.every(i => equipped(s, i.id, i.slot));
// The first-floor walls on m49_52 enclose Valaine and stairs 1723.
export const inChampionsShop = ({ player: p }: State) => p.level === 1 &&
    p.worldX >= 3188 && p.worldX <= 3194 && p.worldZ >= 3350 && p.worldZ <= 3362;

class FareReserve extends Error {
    constructor(readonly needed: number) { super('Preserve both ferry fares.'); }
}

// An island recovery must not silently spend the return fare on a bank trip.
export async function blackArmIslandBank(ctx: QuestContext, ids: readonly number[], slots = 0) {
    const { openHeroesGangBank } = await import('./gang-travel');
    const entry = await freshHeroesState(ctx);
    try {
        await openHeroesGangBank(ctx);
        return await resolveEelBank(ctx, ids, slots);
    } finally {
        if (ctx.sdk.isBankOpen() && ctx.sdk.getState()?.player?.lifeId === entry.player.lifeId)
            await ctx.bot.closeBank();
    }
}

export async function prepareHeroesDisguise(ctx: QuestContext, options: { trailCasketId?: number; fares?: 30 | 60 } = {}) {
    const { sdk, bot } = ctx;
    const fares = options.fares ?? 60;
    const island = fares === 30;
    const bank = island ? blackArmIslandBank : resolveEelBank;
    const entry = await freshHeroesState(ctx);
    const current = () => {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || sdk.getStateAge() >= 2000 ||
            s.player.lifeId !== entry.player.lifeId || s.questPoints !== entry.questPoints ||
            s.questJournal?.[7363] !== 'in-progress') throw new Error('Player or quest changed during the Black Arm disguise.');
        for (const id of [1583, 2149, 1577, 1584, 1586, 1588]) {
            if (countItems(s.inventory, id) < countItems(entry.inventory, id))
                throw new Error('Lost protected Heroes’ Quest item ' + id);
        }
        return s as State;
    };
    if ((current().skills.find(skill => skill.name === 'Defence')?.baseLevel ?? 0) < 10)
        throw new Error('Need Defence 10 to wear the plain black disguise.');
    const count = (id: number) => countItems(current().inventory, id);
    async function fund(amount: number) {
        if (!island && count(995) < amount) await ensureQuestCoins(ctx, amount, { bank: 'nearest', keep });
        if (count(995) < amount) throw new Error('Could not reserve the Brimhaven fares.');
    }
    const restock = new Set<string>();
    async function shop(itemId: number, name: string) {
        const config = shops[name]!;
        if (name === 'valaine' && (current().questPoints ?? 0) < 32) return false;
        for (;;) {
            try {
                const receipt = await buyShopSupply(ctx, { ...config, itemId }, () => {
                    if (count(itemId)) return 0;
                    const s = current();
                    const row = s.shop?.isOpen && s.shop.shopItems.find(i => i.id === itemId);
                    if (row && row.count > 0 && Number.isSafeInteger(row.buyPrice) && row.buyPrice > 0 && count(995) < row.buyPrice + fares) {
                        auditEvent('check', 'heroes-disguise-shortfall', { shop: name, itemId, stock: row.count,
                            price: row.buyPrice, coins: count(995), fares, tick: s.tick, lifeId: s.player.lifeId, state: auditState(s) });
                        throw new FareReserve(row.buyPrice + fares);
                    }
                    return 1;
                });
                if (receipt.acquired !== 1 || count(itemId) !== 1 || count(995) < fares)
                    throw new Error('Could not verify plain armour purchase and reserved fares.');
                return true;
            } catch (error) {
                current();
                if (error instanceof FareReserve) {
                    await fund(error.needed);
                    continue;
                }
                if (!(error instanceof ShopSupplyError)) throw error;
                if (error.reason === 'zero-stock' && name !== 'resale') restock.add(name);
                else restock.delete(name);
                auditEvent('setback', 'heroes-disguise-shop', { itemId, shop: name, reason: error.reason,
                    tick: current().tick, state: auditState(current()) });
                return false;
            }
        }
    }
    async function acquire(id: typeof armour[number]['id']) {
        if (count(id)) return 'held';
        if (await bank(ctx, [id])) return 'bank';
        if (island) throw new Error('Recover the missing disguise on the mainland before sailing again.');
        await resolveEelBank(ctx, [], count(995) ? 1 : 2);
        restock.clear();
        for (const name of [...suppliers[id], 'resale']) if (await shop(id, name)) return name;
        // Follow the mining supply resolver's opt-in rule for existing caskets.
        const chosen = options.trailCasketId;
        if (chosen && caskets.includes(chosen) && current().inventory.length <= 22) {
            const casket = current().inventory.find(i => i.id === chosen);
            const open = casket?.optionsWithIndex.find(o => /^open$/i.test(o.text));
            if (casket && open) {
                const before = count(chosen);
                await sdk.sendUseItem(casket.slot, open.opIndex);
                await sdk.waitForTicks(3);
                if (current().modalInterface === 6960) await bot.closeInterface();
                if (current().dialog.isOpen) await continueDialog(ctx);
                if (count(id) && count(chosen) === before - 1) return 'easy-clue';
            }
        }
        while (restock.size) {
            current();
            await sdk.waitForTicks(10);
            for (const name of [...restock]) if (await shop(id, name)) return 'restock';
        }
        throw new Error('No accessible supplier for plain black armour item ' + id);
    }
    const sources = [];
    for (const { id, slot } of armour) {
        const source = equipped(current(), id, slot) ? 'worn' : await acquire(id);
        if (!equipped(current(), id, slot)) {
            const item = current().inventory.find(i => i.id === id);
            if (!item) throw new Error('Missing plain black armour item ' + id);
            const before = count(id);
            await bot.equipItem(item);
            if (!equipped(current(), id, slot)) await sdk.waitForTicks(2);
            if (!equipped(current(), id, slot) || count(id) !== before - 1)
                throw new Error('Could not confirm plain black armour item ' + id);
        }
        sources.push({ id, slot, source });
        auditEvent('check', 'heroes-disguise-piece', { id, slot, source, tick: current().tick,
            lifeId: entry.player.lifeId, state: auditState(current()) });
    }
    await fund(fares);
    if (current().inventory.length > 25) await bank(ctx, [], 3);
    if (inChampionsShop(current())) {
        // The next handoff only accepts a shore or an actual ship deck.
        const before = current();
        await travel(ctx, 3191, 3364, 0);
        const after = current();
        if (after.player.level !== 0 || after.player.worldX !== 3191 || after.player.worldZ !== 3364 ||
            countItems(before.inventory, 995) !== count(995))
            throw new Error('Could not verify the Champions’ Guild exit and retained fares.');
        auditEvent('check', 'heroes-disguise-exit', { tick: after.tick, lifeId: after.player.lifeId,
            before: auditState(before), state: auditState(after) });
    }
    if (!wearingBlackArmour(current()) || count(995) < fares || current().inventory.length > 25)
        throw new Error('Incomplete disguise, fares or room for the Black Arm quest items.');
    return sources;
}
