import { freeRunes } from '../../sdk/navgrid/teleports';
import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import { Spells } from '../../sdk/spells';
import { PRAYER_INDICES, type BotWorldState } from '../../sdk/types';
import type { FoodSource } from './food';
import { foodDropBlocker, gatherFoodDrop } from './food-drops';
import { withQuestProtection } from './quests/quest-combat';
import type { QuestContext } from './quests/shared';

// These are local opportunities only. In particular, never travel into a dungeon
// to resolve a meal deficit. Use the actual map floor as well as both coordinates.
const spawns = [
    [2140, 2975, 3381, 1],
    [1895, 2691, 3203, 0],
    [1895, 2691, 3218, 0],
] as const;
const drops = [
    ['drop-viking-guard', [1317, 1318], 1891, 50],
    ['drop-barbarian', [12, 17], 2142, 25],
    ['drop-imp', [708], 2142, 20],
    ['drop-greater-demon', [83], 361, 75],
    ['drop-black-demon', [84], 379, 75],
    ['drop-fire-giant', [110], 379, 75],
] as const;
const falador = [[555, 1], [556, 3], [563, 1]] as const;
function canReturn(s: BotWorldState) {
    const free = freeRunes(s.equipment.filter(i => i.slot === 3).map(i => i.id));
    return (s.skills.find(i => i.name === 'Magic')?.level ?? 0) >= 37 &&
        falador.every(([id, n]) => free.has(id) || countItems(s.inventory, id) >= n);
}

export function directMealSources(ctx: QuestContext): FoodSource[] {
    const { sdk } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const s = sdk.getState();
        if (!s?.inGame || !s.player || s.player.isDead || s.player.hp <= 0 ||
            s.player.lifeId !== life || sdk.getStateAge() > 10_000)
            throw new Error('Fresh living player required for a local meal.');
        return s;
    }
    async function exit(source: string) {
        const state = current(), p = state.player!;
        if (p.level === 0 && p.worldZ < 6400) return;
        if (!canReturn(state)) throw new Error('Missing Falador return.');
        const before = auditFrame(state);
        const landed = () => {
            const a = current().player!;
            return a.level === 0 && Math.max(Math.abs(a.worldX - 2965), Math.abs(a.worldZ - 3378)) <= 2;
        };
        const result = await sdk.sendClickComponent(Spells.FALADOR_TELEPORT);
        if (!landed()) await sdk.waitForCondition(landed, 10000, { expectedTimeout: true }).catch(() => null);
        const after = auditFrame(current()), arrived = landed();
        auditEvent('check', 'food-direct-return', { source, before, after, arrived, accepted: result.success });
        if (!arrived) throw new Error('Falador landing not confirmed.');
    }
    const ground = spawns.map(([itemId, x, z, level]): FoodSource => {
        const id = 'spawn-' + x + '-' + z;
        const blocked = () => {
            const s = current(), p = s.player!;
            if (p.level !== level || Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z)) > 5)
                return 'Not near this food spawn';
            if (s.inventory.length >= 28 || p.combat?.inCombat) return 'Not ready for a pickup';
            if (level && !canReturn(s)) return 'No Falador return';
        };
        return { id, blocked, work: async () => {
            if (blocked()) throw new Error('Food spawn unavailable.');
            const item = (await sdk.scanGroundItems(5)).find(i => i.id === itemId && i.x === x && i.z === z);
            if (!item || blocked()) throw new Error('Food spawn not present.');
            const before = countItems(current().inventory, itemId);
            const result = await ctx.bot.pickupItem(item);
            const s = current(), after = countItems(s.inventory, itemId);
            auditEvent('check', 'food-direct-pickup', { source: id, x, z, level, itemId, before, after,
                accepted: result.success, state: auditFrame(s) });
            if (after !== before + 1 || s.player!.level !== level) throw new Error('Missing local meal gain.');
            if (level) await exit(id);
        }};
    });
    const local = drops.map(([id, ids, itemId, hp]): FoodSource => {
        const dangerous = hp >= 75;
        const blocked = () => {
            const s = current(), p = s.player!;
            if (p.level !== 0) return 'Wrong floor for this encounter';
            if (dangerous && (p.worldX < 2575 || p.worldX > 2725 || p.worldZ < 9400 || p.worldZ > 9520 || !canReturn(s) ||
                s.prayers.prayerLevel < 43 || s.prayers.prayerPoints < 35)) return 'Missing safe dungeon return or protection';
            return foodDropBlocker(ctx, ids, itemId, hp);
        };
        return { id, blocked, work: async () => {
            if (blocked()) throw new Error('Local food drop unavailable.');
            if (!dangerous) return gatherFoodDrop(ctx, id, ids, itemId, hp);
            await withQuestProtection(ctx, ['protect_from_melee'], async () => {
                if (!current().prayers.activePrayers[PRAYER_INDICES.protect_from_melee])
                    throw new Error('Melee protection unavailable.');
                let returning: Promise<void> | undefined;
                const retreat = () => returning ??= exit(id);
                // Keep protection through a single local retry, pickup and departure.
                try {
                    try {
                        await gatherFoodDrop(ctx, id, ids, itemId, hp, retreat);
                    } catch (error) {
                        if (!(error instanceof Error) || error.message !== 'No matching food drop' ||
                            blocked() || !current().prayers.activePrayers[PRAYER_INDICES.protect_from_melee]) throw error;
                        await gatherFoodDrop(ctx, id, ids, itemId, hp, retreat);
                    }
                } finally {
                    await retreat();
                }
            });
        }};
    });
    return [...ground, ...local];
}
