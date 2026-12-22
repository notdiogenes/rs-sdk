import { executionContext, throwIfExecutionAborted } from './execution-context';
import type { BotSDK } from './index';
import type { Coord } from './navgrid/levels';
import { requestToolkitRoute } from './navgrid/planner-client';
import type { ActionResult, BotAction, BotWorldState, NearbyNpc } from './types';

type NpcAction = Extract<BotAction, { npcIndex: number }>;
const fail = (message: string, reason = 'cant_reach'): ActionResult => ({ success: false, message, reason, phase: 'routing' });
const same = (a: Coord, b: Coord) => a.level === b.level && a.x === b.x && a.z === b.z;
const position = (n: NearbyNpc, level: number) => ({ x: n.tileX ?? n.x, z: n.tileZ ?? n.z, level });
const playerTile = (p: NonNullable<BotWorldState['player']>) => ({ x: p.worldX, z: p.worldZ, level: p.level });

export function rangedStyle(state: BotWorldState | null) {
    const combat = state?.combatStyle;
    return combat?.styles.find(s => s.index === combat.currentStyle)?.damageType === 'Ranged';
}

function rangeFor(action: NpcAction, npc: NearbyNpc, state: BotWorldState) {
    if (action.type === 'spellOnNpc') return 10;
    const option = action.type === 'interactNpc' ? npc.optionsWithIndex.find(o => o.opIndex === action.optionIndex)?.text : undefined;
    if (option && /^attack$/i.test(option) && rangedStyle(state)) return 10;
    if ((action.type === 'talkToNpc' || option && /^(bank|talk-to)$/i.test(option)) &&
        npc.optionsWithIndex.some(o => /^bank$/i.test(o.text))) return 2;
    return undefined;
}

/** Bind a packet to the original life, NPC slot/configuration and item, even across a reconnect or walk. */
export async function dispatchNpc(sdk: BotSDK, action: NpcAction, initial: BotWorldState | null, send: () => Promise<ActionResult>) {
    const start = initial?.player;
    if (!initial || !start || !initial.inGame || start.isDead) return fail('No active player for NPC interaction.');
    const { lifeId, level } = start;
    const active = (s: BotWorldState | null): s is BotWorldState & { player: NonNullable<BotWorldState['player']> } =>
        !!s?.inGame && !!s.player && !s.player.isDead && s.player.lifeId === lifeId && s.player.level === level;
    const plan = (at: Coord, to: Coord, npcSize: number, npcRange?: number) =>
        requestToolkitRoute(at, to, { npcSize, npcRange,
            repositionRanged: action.type === 'interactNpc' && npcRange === 10 }, executionContext.getStore()?.signal);

    if (action.type === 'attackNpcOnAppearance') {
        // A watch is armed before the NPC exists. The client rechecks the live slot on arrival.
        const at = playerTile(start);
        if (at.level !== action.spawn.level || Math.abs(at.x - action.spawn.x) + Math.abs(at.z - action.spawn.z) !== 1)
            return fail('Spawn is not adjacent.');
        const { npcStand, error } = await plan(at, action.spawn, 1);
        throwIfExecutionAborted();
        const now = sdk.getState();
        if (error) return fail(error, 'route_search_unavailable');
        if (!npcStand || !same(at, npcStand) || !active(now) || !same(at, playerTile(now.player))) return fail('Spawn is unreachable.');
        const visible = now.nearbyNpcs.find(n => n.index === action.npcIndex);
        if (visible && (visible.id !== action.npcId || visible.reachable === false ||
            !same(position(visible, at.level), action.spawn))) return fail('Spawn target changed.');
        return send();
    }
    const target = initial.nearbyNpcs.find(n => n.index === action.npcIndex);
    if (!target) return fail('NPC is no longer visible.', 'target_not_found');
    const option = (n: NearbyNpc) => action.type === 'interactNpc'
        ? n.optionsWithIndex.find(o => o.opIndex === action.optionIndex)?.text : undefined;
    const targetId = target.id;
    const originalOption = option(target);
    if (action.type === 'interactNpc' && !originalOption) return fail('NPC option unavailable.', 'invalid_target');
    const item = (s: BotWorldState) => action.type === 'useItemOnNpc'
        ? s.inventory.find(i => i.slot === action.itemSlot)?.id : undefined;
    const originalItem = item(initial);
    const live = (s: BotWorldState) => s.nearbyNpcs.find(n => n.index === action.npcIndex && n.id === targetId &&
        option(n) === originalOption);
    for (let attempt = 0; attempt < 8; attempt++) {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!active(state)) return fail('Player changed during NPC approach.');
        const npc = live(state);
        if (!npc) return fail('NPC or option changed.', 'target_not_found');
        const at = playerTile(state.player), to = position(npc, at.level);
        const size = npc.size ?? 1, range = rangeFor(action, npc, state);
        const { npcStand, error, shortApproach } = await plan(at, to, size, range);
        throwIfExecutionAborted();
        if (error) return fail(error, 'route_search_unavailable');
        const current = sdk.getState();
        if (!active(current)) return fail('Player changed during NPC planning.');
        const observed = live(current);
        if (!observed) return fail('NPC or option changed.', 'target_not_found');
        // Travel may return within tolerance while the last step is still in flight.
        // Replan from the new origin before walking or sending any NPC action.
        if (!same(at, playerTile(current.player)) || !same(to, position(observed, at.level)) || size !== (observed.size ?? 1)) continue;
        if (!npcStand) return fail('No valid interaction tile for ' + npc.name + '.');
        if (!same(at, npcStand)) {
            // Avoid re-opening a scripted doorway when already standing just inside it.
            if (shortApproach && !current.dialog?.isOpen) {
                const step = await sdk.sendWalk(npcStand.x, npcStand.z);
                if (step.success) await sdk.waitForCondition(s => !active(s) || s.dialog?.isOpen ||
                    same(playerTile(s.player), npcStand) || !live(s), 3200).catch(() => null);
                throwIfExecutionAborted();
                const after = sdk.getState();
                if (!active(after) || !live(after)) return fail('NPC approach interrupted.');
                if (after.dialog?.isOpen) return fail('Dialogue interrupted NPC approach.');
                if (!same(at, playerTile(after.player)) && !same(npcStand, playerTile(after.player))) continue;
            }
            const beforeWalk = sdk.getState();
            if (!active(beforeWalk)) return fail('NPC approach interrupted.');
            if (!same(playerTile(beforeWalk.player), npcStand)) {
                const { BotActions }: typeof import('./actions') = require('./actions');
                const walked = await new BotActions(sdk).walkTo(npcStand.x, npcStand.z, 0);
                if (!walked.success) return walked;
            }
        }
        throwIfExecutionAborted();
        const latest = sdk.getState();
        if (!active(latest) || !same(npcStand, playerTile(latest.player))) return fail('NPC approach interrupted.');
        const here = live(latest);
        if (!here) return fail('NPC or option changed.', 'target_not_found');
        if (!same(position(here, at.level), to) || size !== (here.size ?? 1)) continue;
        if (range !== rangeFor(action, here, latest)) return fail('NPC interaction range changed.');
        if (here.reachable === false && !range) return fail(here.name + ' is unreachable.');
        if (action.type === 'useItemOnNpc' && (originalItem === undefined || item(latest) !== originalItem))
            return fail('Item changed during NPC approach.', 'item_not_found');
        if (action.type === 'talkToNpc' && latest.dialog?.isOpen) return fail('Dialogue interrupted NPC approach.');
        return send();
    }
    return fail('NPC approach did not stabilize.');
}
