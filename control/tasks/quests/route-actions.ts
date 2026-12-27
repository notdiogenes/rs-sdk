import { auditEvent } from '../../../sdk/audit-trace';
import { countItems } from '../../../sdk/action-quantity';
import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import { continueDialog, openNearestQuestBank, travel, type QuestContext } from './shared';
import { reconcileBankLoadout } from '../loadout';
import { toolkitLoc, toolkitSupplies } from './toolkit-quest';

type Effect = () => boolean;
type Tile = readonly [number, number];

export function routeActions(ctx: QuestContext) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function player() {
        throwIfExecutionAborted();
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Quest route interrupted by a changed life');
        return p;
    }
    const count = (id: number) => countItems(sdk.getInventory(), id);
    const slot = (id: number) => {
        const item = sdk.getInventory().find(i => i.id === id);
        if (!item) throw new Error('Missing quest item ' + id);
        return item.slot;
    };
    async function arrive(x: number, z: number, tolerance = 1) {
        const p = player();
        if (Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z)) > tolerance)
            await travel(ctx, x, z, tolerance, p.level);
    }
    async function confirm(label: string, done: Effect, ticks = 24, choices: RegExp[] = [], pendingTicks?: number) {
        for (let i = 0; i < ticks; i++) {
            player();
            if (sdk.getDialog()?.isOpen) await continueDialog(ctx, choices, 60, undefined, pendingTicks);
            if (done()) return;
            await sdk.waitForTicks(1);
        }
        throw new Error('No confirmed effect for ' + label);
    }
    async function loc(id: number | number[], x: number, z: number, done: Effect,
        options: { item?: number; op?: number; stand?: Tile; choices?: RegExp[]; pendingTicks?: number } = {}) {
        if (done()) return;
        try {
            if (options.stand) await arrive(...options.stand, 0);
            else await arrive(x, z, 2);
        } catch (error) {
            // The walker may open a gate and land across it before reporting
            // that its original approach tile is unreachable.
            player();
            if (done()) return;
            throw error;
        }
        player();
        if (done()) return;
        const target = await toolkitLoc(ctx, x, z, typeof id === 'number' ? [id] : id);
        const result = options.item === undefined ? await sdk.sendInteractLoc(x, z, target.id, options.op ?? 1)
            : await sdk.sendUseItemOnLoc(slot(options.item), x, z, target.id);
        if (!result.success) throw new Error(result.message);
        await confirm('object ' + id + ' at ' + x + ',' + z, done, 30, options.choices, options.pendingTicks);
    }
    async function speakThrough(id: number, x: number, z: number, choices: RegExp[], stand: Tile) {
        await arrive(...stand, 0);
        await toolkitLoc(ctx, x, z, [id]);
        const result = await sdk.sendInteractLoc(x, z, id, 2);
        if (!result.success) throw new Error(result.message);
        await sdk.waitForCondition(s => s.dialog.isOpen, 10_000);
        await continueDialog(ctx, choices, 60);
        player();
    }
    async function nearestNpc(npc: number) {
        const state = await sdk.waitForCondition(s => s.nearbyNpcs.some(n => n.id === npc && n.reachable !== false), 10_000);
        player();
        const target = state.nearbyNpcs.filter(n => n.id === npc && n.reachable !== false).sort((a, b) => a.distance - b.distance)[0];
        if (!target) throw new Error('Missing quest NPC ' + npc);
        return target;
    }
    async function give(id: number, npc: number, tile: Tile, done: Effect, choices: RegExp[] = []) {
        if (done()) return;
        await arrive(...tile, 3);
        for (let retry = 0; ; retry++) {
            const target = await nearestNpc(npc);
            if (done()) return;
            const result = await sdk.sendUseItemOnNpc(slot(id), target.index);
            if (result.success) return confirm('item ' + id + ' on NPC ' + npc, done, 30, choices);
            // NPC routing failed before any item packet. Never repeat an
            // ambiguous dispatch or retain a slot or NPC index across ticks.
            if (retry || result.phase !== 'routing' || result.reason !== 'route_search_unavailable')
                throw new Error(result.message);
            auditEvent('setback', 'quest-handoff-replan', { itemId: id, npc, tick: sdk.getState()?.tick });
            await sdk.waitForTicks(1);
            player();
            if (done()) return;
            if (sdk.getDialog()?.isOpen) return confirm('item ' + id + ' on NPC ' + npc, done, 30, choices);
            slot(id);
        }
    }
    async function kit(supplies: {id: number; name: string; count: number; stackable?: boolean}[],
        protectedIds: number[], freeSlots: number, clearEquipment = false) {
        await reconcileBankLoadout(ctx, {
            retain: id => protectedIds.includes(id) ? Infinity : supplies.find(i => i.id === id)?.count ?? 0,
            keepEquipment: () => !clearEquipment, freeSlots,
        }, () => openNearestQuestBank(ctx));
        if (sdk.isBankOpen()) await bot.closeBank();
        await toolkitSupplies(ctx, supplies, { bank: 'nearest', spareSlots: freeSlots });
    }
    return { player, count, slot, arrive, confirm, loc, speakThrough, nearestNpc, give, kit };
}
