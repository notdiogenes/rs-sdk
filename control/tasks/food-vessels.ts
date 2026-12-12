import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { dialogueOpener, remoteShopBlocker } from './food-remote';
import sites from './food-vessels.json';
import { readQuest, travel, walk, type QuestContext } from './quests/shared';
import { buyShopSupply, ShopSupplyError } from './shop-supply';
import { resolveItemSupply, type ItemSupplySource } from './supply-sources';

type Vessel = 1925 | 1931 | 1933;
type Site = {
    itemId: number; source: string; tile: number[]; level: number; approach?: number[];
    remote?: boolean; shop?: string; name?: string; npcId?: number; local?: boolean; quest?: number; hat?: boolean;
};
export class VesselExchangeError extends Error {}

/** After a shared bank visit, resolve just the outstanding number of empty containers. */
export async function ensureVessel(ctx: QuestContext, itemId: Vessel, target: number,
    { keep, unavailable }: { keep?: RegExp; unavailable?: ReadonlyMap<string, string> } = {}) {
    const { bot, sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const name = itemId === 1925 ? 'Bucket' : itemId === 1931 ? 'Pot' : 'Pot of flour';
    const prefix = 'vessel-' + itemId + '-';
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Vessel supply requires fresh state from the same living player.');
        return s;
    }
    const count = (id: number = itemId) => countItems(current().inventory, id);
    const missing = () => Math.max(0, target - count());
    function blocked(site: Site) {
        const player = current().player!;
        if (site.local && (player.level !== site.level ||
            Math.max(Math.abs(player.worldX - site.tile[0]!), Math.abs(player.worldZ - site.tile[1]!)) > 15))
            return 'Outside local area';
        if (site.quest && readQuest(ctx, site.quest) !== 'complete') return 'Access quest incomplete';
        if (site.hat && !sdk.getEquipment().some(item => item.id === 1949)) return 'Requires a worn chef’s hat';
        if (site.shop && !count(995)) return 'No coins for trade';
        return remoteShopBlocker(ctx, site);
    }

    async function collect(site: Site, source: string, wanted: number) {
        const x = site.tile[0]!, z = site.tile[1]!, level = site.level;
        if (site.approach) {
            // The farmhouse wall blocks the west side of the crate.
            await travel(ctx, site.approach[0]!, site.approach[1]!, 0, level);
            current();
            await walk(ctx, x, z, 4);
        } else await travel(ctx, x, z, 2, level);
        // Allow one full respawn per container plus a second window for contention.
        for (let attempt = 1; missing() && attempt <= (wanted + 1) * 23; attempt++) {
            if (current().player!.level !== level) return;
            const item = (await sdk.scanGroundItems(6)).find(i => i.id === itemId && i.x === x && i.z === z);
            if (current().player!.level !== level || !missing()) return;
            if (item) {
                const before = count();
                const result = await bot.pickupItem(item);
                const gained = count() - before;
                auditEvent(gained === 1 ? 'milestone' : 'setback',
                    gained === 1 ? 'quest-ground-item-picked' : 'quest-ground-item-failed',
                    { source, item: name, id: itemId, x, z, level, attempt, gained, message: result.message,
                        state: auditFrame(current()) });
                if (gained > 1) throw new VesselExchangeError('Unexpected number of containers picked up');
                if (!missing() || (!gained && result.reason !== 'taken_by_other')) return;
            }
            await sdk.waitForTicks(5);
        }
    }

    async function trade(site: Site, source: string) {
        const tile: [number, number] = [site.tile[0]!, site.tile[1]!];
        const shop = { id: source, itemId, tile, level: site.level, npcId: site.npcId, open: dialogueOpener(site),
            npc: new RegExp('^' + site.name + '$', 'i') };
        for (let attempt = 0; attempt < 2 && missing(); attempt++) {
            const before = count(), coins = count(995);
            try {
                const sale = await buyShopSupply(ctx, shop, missing, { auditFamily: 'food' });
                if (sale.acquired !== sale.quantity || sale.acquired < 1 || sale.coinsSpent <= 0 ||
                    (sale.quantity === 1 && sale.price !== sale.coinsSpent) ||
                    count() - before !== sale.acquired || coins - count(995) !== sale.coinsSpent)
                    throw new VesselExchangeError('Unconfirmed payment or container gain');
                return;
            } catch (error) {
                if (count() !== before || coins !== count(995) || current().shop.isOpen)
                    throw new VesselExchangeError('Unreconciled shop exchange', { cause: error });
                if (!(error instanceof ShopSupplyError) || error.reason !== 'zero-stock' || attempt) throw error;
                auditEvent('setback', 'vessel-shop-empty', { source, itemId, before, coins, state: auditFrame(current()) });
                await sdk.waitForTicks(5);
            }
        }
    }

    const sources: ItemSupplySource[] = sites.filter(site => site.itemId === itemId).map(site => {
        const id = prefix + site.source;
        return { id, unavailable: () => unavailable?.get(id) ?? blocked(site),
            acquire: wanted => site.shop ? trade(site, id) : collect(site, id, wanted),
            recover: error => error instanceof ShopSupplyError ||
                (error instanceof Error && /^Could not (?:walk|travel) to /.test(error.message)) };
    });
    if (itemId === 1925) {
        const id = prefix + 'empty';
        const spare = () => count(1929) && count(1935) && !keep?.test('Bucket of water') && !keep?.test('Jug');
        sources.push({ id, unavailable: () => unavailable?.get(id) ?? (spare() ? undefined : 'No spare water and jug'),
            acquire: async () => {
                if (!spare() || !missing()) return;
                const ids = [1929, 1935, 1925, 1937];
                const before = ids.map(i => count(i));
                const slot = (i: number) => current().inventory.find(row => row.id === i)!.slot;
                const sourceSlot = slot(1929), targetSlot = slot(1935);
                await sdk.sendUseItemOnItem(sourceSlot, targetSlot);
                const changed = () => ids.every((i, j) => count(i) === before[j]! + (j < 2 ? -1 : 1));
                await sdk.waitForCondition(changed, 5_000, { expectedTimeout: true }).catch(() => undefined);
                if (!changed()) throw new VesselExchangeError('Bucket water transfer was not confirmed');
                auditEvent('milestone', 'vessel-transfer', { source: id, itemId, sourceSlot, targetSlot, ids,
                    before, after: ids.map(i => count(i)), state: auditFrame(current()) });
            } });
    }
    const result = await resolveItemSupply(ctx, { name, itemId, target, count, sources });
    if (result.shortage) throw new Error('No spare ' + name + ' available');
}
