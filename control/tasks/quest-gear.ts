import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { travel, walk, type QuestContext } from './quests/shared';
import { resolveItemSupply } from './supply-sources';

type Tile = readonly [number, number];

/** Verify pickup at the exact spawn tile, including partial stack collection.
 * Underground jail and temple drops use local walking only. */
export async function collectSpawn(ctx: QuestContext, supply: { id: number; name: string }, tiles: readonly Tile[],
    polls = 26, quantity = 1, gear = false) {
    const { sdk, bot } = ctx;
    const count = () => gear && sdk.getEquipment().some(i => i.id === supply.id && i.count > 0)
        ? 1 : sdk.getInventory().reduce((n, entry) => n + (entry.id === supply.id ? entry.count : 0), 0);
    return resolveItemSupply(ctx, {
        name: supply.name, itemId: supply.id, count, target: quantity, sources: tiles.map(tile => ({
            id: 'ground-' + tile.join('-'),
            recover: error => !gear && error instanceof Error,
            async acquire() {
                const start = sdk.getState()?.player;
                const life = start?.lifeId;
                if (gear || (start?.worldZ ?? 0) >= 9408 || (start?.level ?? 0) > 0) await walk(ctx, ...tile, 2);
                else await travel(ctx, ...tile, 2);
                for (let poll = 0; poll < polls && count() < quantity; poll++) {
                    throwIfExecutionAborted();
                    const player = sdk.getState()?.player;
                    if (!player || player.isDead || player.lifeId !== life || sdk.getStateAge() > 10_000)
                        throw new Error('Lost player state during quest item pickup.');
                    const drop = (await sdk.scanGroundItems(9)).find(i => i.id === supply.id && i.x === tile[0]
                        && i.z === tile[1] && i.reachable !== false);
                    if (drop) await bot.pickupItem(drop);
                    if (count() < quantity) await sdk.waitForTicks(5);
                }
            },
        })),
    });
}

export async function ensureGroundGear(ctx: QuestContext, itemId: number, tile: Tile) {
    const result = await collectSpawn(ctx, { id: itemId, name: 'Quest gear' }, [tile], 28, 1, true);
    if (result.shortage) throw new Error('Missing quest item ' + itemId + ' at ' + tile.join(', '));
    auditEvent('check', 'quest-gear-held', { itemId, tile, source: result.source ?? 'held' });
}

/** Accept equipped aliases for items whose ID changes when worn. */
export async function equipQuestGear(ctx: QuestContext, ids: readonly number[], equippedIds = ids) {
    const ready = () => ctx.sdk.getEquipment().some(i => equippedIds.includes(i.id) && i.count > 0);
    if (ready()) return;
    const inventory = ctx.sdk.getInventory();
    const item = ids.flatMap(id => inventory.filter(i => i.id === id && i.count > 0))[0];
    if (!item) throw new Error('Missing quest equipment ' + ids.join('/'));
    const result = await ctx.bot.equipItem(item);
    if (!ready()) throw new Error('Could not equip ' + item.name + ': ' + result.message);
}
