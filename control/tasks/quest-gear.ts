import { auditEvent } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { walk, type QuestContext } from './quests/shared';
import { resolveItemSupply } from './supply-sources';

/** Ground quest objects must be picked up from their observed tile. An
 * interaction is not completion until the required object is actually held. */
export async function ensureGroundGear(ctx: QuestContext, itemId: number, tile: readonly [number, number]) {
    const { sdk, bot } = ctx;
    const count = () => Number([...sdk.getInventory(), ...sdk.getEquipment()].some(i => i.id === itemId && i.count > 0));
    const result = await resolveItemSupply(ctx, {
        name: 'Quest gear', itemId, count, target: 1, sources: [{
            id: 'ground-' + tile.join('-'),
            async acquire() {
                const life = sdk.getState()?.player?.lifeId;
                await walk(ctx, ...tile, 2);
                for (let poll = 0; poll < 28 && !count(); poll++) {
                    throwIfExecutionAborted();
                    const player = sdk.getState()?.player;
                    if (!player || player.isDead || player.lifeId !== life || sdk.getStateAge() > 10_000)
                        throw new Error('Lost player state during quest item pickup.');
                    const drop = (await sdk.scanGroundItems(8)).find(i => i.id === itemId && i.x === tile[0] && i.z === tile[1]);
                    if (drop) await bot.pickupItem(drop);
                    if (!count()) await sdk.waitForTicks(5);
                }
            },
        }],
    });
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
