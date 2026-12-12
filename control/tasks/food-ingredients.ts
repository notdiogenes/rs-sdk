import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { buyLocalFood, localFoodBlocker, type LocalFoodShop } from './food-merchants';
import { readQuest, travel, type QuestContext } from './quests/shared';

type Tile = readonly [number, number];
const eggs: Tile[] = [[3226,3301], [3229,3299], [2851,3372], [2852,3369], [2853,3370],
    [3016,3295], [3017,3295], [3221,9596]];
const sigmund: LocalFoodShop = { id: 'cake-egg-rellekka', key: 'rellekka', npc: /^Sigmund The Merchant$/i,
    npcId: 1282, tile: [2641,3680], level: 0, itemId: 1944, quest: 10115 };

export function onEntrana(ctx: QuestContext) {
    const p = ctx.sdk.getState()?.player;
    return !!p && p.level === 0 && p.worldX >= 2800 && p.worldX < 2865 && p.worldZ >= 3320 && p.worldZ <= 3385;
}

function spawn(ctx: QuestContext, itemId: 1944 | 1927, [x,z]: Tile) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    const id = x === 3226 ? 'cake-egg' : 'cake-' + (itemId === 1944 ? 'egg' : 'milk') + '-spawn-' + x + '-' + z;
    const entrana = x >= 2851 && x <= 2853, zanaris = z === 9596;
    const exit: Tile | undefined = entrana ? [3048,3234] : zanaris ? [3260,3171] : undefined;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 || s.player.lifeId !== life ||
            sdk.getStateAge() > 10_000) throw new Error('Ingredient requires a fresh state from the same living player.');
        return s;
    }
    const count = () => countItems(current().inventory, itemId);
    function blocked() {
        if (onEntrana(ctx) !== entrana) return 'Use local island supplies before departure';
        if (zanaris && (readQuest(ctx, 7367) !== 'complete' || current().player!.worldZ < 9500 ||
            current().player!.worldZ >= 9600)) return 'Requires local access to Zanaris';
    }
    async function work() {
        if (count()) return;
        // The Zanaris egg sits on a table. Approach from the adjacent walkable tile.
        await travel(ctx, x, zanaris ? z - 1 : z, 2);
        for (let attempt = 1; attempt <= 23; attempt++) {
            if (current().player!.level !== 0 || count()) break;
            const next = (await sdk.scanGroundItems(6)).find(i => i.id === itemId && i.x === x && i.z === z);
            if (current().player!.level !== 0 || count()) break;
            if (next) {
                const result = await bot.pickupItem(next);
                const gained = count();
                if (gained === 1 && current().player!.level === 0) {
                    auditEvent('milestone', 'quest-ground-item-picked', { source: id, id: itemId, item: next.name,
                        x, z, level: 0, attempt, gained, state: auditFrame(current()) });
                    if (exit) {
                        await travel(ctx, ...exit, 0);
                        const p = current().player!;
                        if (p.level !== 0 || p.worldX !== exit[0] || p.worldZ !== exit[1] || count() !== 1)
                            throw new Error('Unconfirmed return with egg');
                        auditEvent('check', 'cake-egg-return', { source: id, carried: count(), state: auditFrame(current()) });
                    }
                    return;
                }
                if (gained || result.reason !== 'taken_by_other') break;
            }
            if (attempt < 23) await sdk.waitForTicks(5);
        }
        throw new Error('No confirmed ingredient pickup at ' + x + ',' + z);
    }
    return { id, blocked, work };
}

export function eggSources(ctx: QuestContext) {
    const missing = () => Number(!countItems(ctx.sdk.getInventory(), 1944));
    return [...eggs.map(tile => spawn(ctx, 1944, tile)),
        { id: sigmund.id, blocked: () => localFoodBlocker(ctx, sigmund),
            work: () => buyLocalFood(ctx, sigmund, missing) }];
}

export const milkSpawn = (ctx: QuestContext) => spawn(ctx, 1927, [2685,3683]);
