import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { createCombatAudit } from '../../sdk/combat-audit';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState, NearbyNpc } from '../../sdk/types';
import { withQuestProtection } from './quests/quest-combat';
import type { QuestContext } from './quests/shared';

function ours(s: BotWorldState, npc: NearbyNpc) {
    const combat = s.player?.combat;
    return combat?.targetType === 'npc' && combat.targetIndex === npc.index ||
        s.combatEvents?.some(e => e.sourceType === 'npc' && e.sourceIndex === npc.index &&
            e.targetType === 'player' && e.type === 'damage_taken' && s.tick - e.tick <= 8);
}

function target(s: BotWorldState, ids: readonly number[]) {
    return s.nearbyNpcs?.filter(n => ids.includes(n.id) && n.reachable !== false && n.hp !== 0 && n.distance <= 10 &&
        n.optionsWithIndex?.some(o => /^attack$/i.test(o.text)) &&
        (!(n.inCombat || s.player?.combat?.inCombat) || ours(s, n)))
        .sort((a, b) => a.distance - b.distance)[0];
}

export function foodDropBlocker({ sdk }: QuestContext, ids: readonly number[], itemId: number, minimumHp: number) {
    const s = sdk.getState(), p = s?.player;
    if (!s?.inGame || !p || p.isDead || p.hp < minimumHp || sdk.getStateAge() >= 2000) return 'Unsafe food encounter';
    if (s.inventory.length >= 28) return 'No room for a food drop';
    if (!target(s, ids)) return 'No eligible local target for item ' + itemId;
}

export class FoodDropMiss extends Error {}

type Credit = { tick: number; targetIndex: number; targetId: number; level: number; x: number; z: number };
/** One local encounter per planner attempt. Existing piles and uncredited kills cannot supply this source. */
export async function gatherFoodDrop(ctx: QuestContext, source: string, ids: readonly number[], itemId: number,
    minimumHp: number, retreat?: () => Promise<void>) {
    const { bot, sdk } = ctx;
    const reason = foodDropBlocker(ctx, ids, itemId, minimumHp);
    if (reason) throw new Error(reason);
    const start = sdk.getState()!, life = start.player!.lifeId, level = start.player!.level;
    const npc = target(start, ids)!;
    const before = countItems(start.inventory, itemId);
    function state() {
        throwIfExecutionAborted();
        const s = sdk.getState(), p = s?.player;
        if (!s?.inGame || !p || p.isDead || p.hp <= 0 || p.lifeId !== life ||
            p.level !== level || sdk.getStateAge() >= 2000) throw new Error('Food encounter lost the active player');
        return s;
    }
    const baseline = (await sdk.scanGroundItems(12)).filter(i => i.id === itemId);
    const index = npc.index;
    // A Canifis citizen can turn into a wolf on the same NPC index after the first hit.
    const wolf = npc.id >= 1024 && npc.id <= 1029 && ids.includes(npc.id + 6);
    const expected = wolf ? npc.id + 6 : npc.id;
    const seen: Credit[] = [];
    const observe = createCombatAudit((name, data) => {
        const row = data as Credit & { targetType: string };
        if (name === 'combat-kill' && row.targetType === 'npc' && row.targetId === expected &&
            row.targetIndex === index && row.level === level) seen.push(row);
    });
    observe(state());
    const stop = sdk.onStateUpdate(observe);
    let attackTick = -1, lastHit = -1, lastAttack = -1, visible: Credit | undefined;
    async function fight() {
        for (let t = 0; t < 125; t++) {
            const s = state(), p = s.player!;
            if (seen.length) return;
            const current = s.nearbyNpcs.find(n => n.index === index && (n.id === npc.id || n.id === expected));
            if (!current) return;
            const hit = s.combatEvents?.findLast(e => e.sourceType === 'player' && e.targetType === 'npc' &&
                e.targetIndex === index && e.tick >= attackTick && e.damage > 0);
            if (hit && attackTick !== -1) lastHit = hit.tick;
            if (current.hp === 0) {
                if (current.id === expected && lastHit >= 0 && s.tick - lastHit <= 8) visible = {
                    tick: s.tick, targetIndex: index, targetId: expected, level,
                    x: current.tileX ?? current.x, z: current.tileZ ?? current.z,
                };
                return;
            }
            if (p.hp < Math.ceil(minimumHp * 0.75) || countItems(s.inventory, itemId) !== before ||
                s.inventory.length === 28 || current.reachable === false || current.distance > 10 ||
                ((current.inCombat || p.combat.inCombat) && !ours(s, current) && s.tick - lastAttack > 3)) break;
            if (attackTick < 0 || (!p.combat.inCombat && s.tick - lastAttack >= 5) ||
                (wolf && current.id === expected && lastAttack === attackTick && s.tick > lastAttack)) {
                if (attackTick < 0) attackTick = s.tick;
                lastAttack = s.tick;
                await bot.attack(current, 2500);
                state();
            }
            if (s.tick - Math.max(attackTick, lastHit) > 25) break;
            await sdk.waitForTicks(1);
        }
        if (retreat) await retreat();
        throw new Error('No safe progress in the food encounter');
    }
    try {
        if (minimumHp >= 30) await withQuestProtection(ctx, ['protect_from_melee'], fight);
        else await fight();
        state();
        // npc_death can wait for arrival and the animation before NPC_DEL publishes credit.
        if (!seen.length) await sdk.waitForTicks(5);
        else await sdk.waitForTicks(1);
    } finally {
        stop();
    }
    const kill = seen[0] ?? visible;
    if (!kill || attackTick < 0 || kill.tick < attackTick || baseline.some(i => i.x === kill.x && i.z === kill.z))
        throw new Error('No fresh eligible kill tile for food');
    const { x, z } = kill;
    state();
    const drop = (await sdk.scanGroundItems(12)).find(i => i.id === itemId && i.x === x && i.z === z && i.reachable !== false);
    const s = state();
    const details = { source, itemId, npcId: kill.targetId, npcIndex: index, initialNpcId: npc.id,
        x, z, level, attackTick, killTick: kill.tick, evidence: seen.length ? 'server_credit' : 'observed-defeat' };
    if (countItems(s.inventory, itemId) !== before) throw new Error('Food inventory changed before pickup');
    if (!drop) {
        auditEvent('setback', 'food-drop-missing', { ...details, state: auditFrame(s) });
        throw new FoodDropMiss('No matching food drop');
    }
    await bot.pickupItem(drop);
    const after = countItems(state().inventory, itemId);
    if (after !== before + 1) throw new Error('Could not verify one food pickup');
    auditEvent('check', 'food-drop-received', { ...details, before, after, state: auditFrame(state()) });
}
