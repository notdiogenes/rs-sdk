import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { GroundItem, PlayerState } from '../../sdk/types';
import { bakeBread } from './bread-baking';
import { onKaramja } from './bread-merchants';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quests/quest-combat';
import { changeFloor, travel, walk, type QuestContext } from './quests/shared';

const bread = 2309, dough = 2307;
// A quest may already have collected other edible turn-ins, such as trout.
const availableMeals = (reserved = /^bread$/i) =>
    new RegExp(`(?!bread$|(?:${reserved.source}))${questFood.source}`, questFood.flags);
const held = ({ sdk }: QuestContext, id: number) => countItems(sdk.getInventory(), id);
const inCellar = (p: PlayerState) => p.level === 0 && p.worldX >= 2564 && p.worldX <= 2574 &&
    p.worldZ >= 9667 && p.worldZ <= 9672;

function active(ctx: QuestContext) {
    const p = ctx.sdk.getState()?.player;
    return p && !p.isDead && p.hp > 0 && !p.combat.inCombat && p.level === 0 &&
        ctx.sdk.getInventory().length < 28 ? p : undefined;
}

function checkLife({ sdk }: QuestContext) {
    const life = sdk.getState()?.player?.lifeId;
    return () => {
        throwIfExecutionAborted();
        const p = sdk.getState()?.player;
        if (!p || p.isDead || p.lifeId !== life) throw new Error('Lost the active player while collecting bread.');
        return p;
    };
}

async function take(ctx: QuestContext, item: GroundItem, source: string) {
    const before = held(ctx, item.id);
    const result = await ctx.bot.pickupItem(item);
    const after = held(ctx, item.id);
    auditEvent(after > before ? 'milestone' : 'setback', 'bread-loot-pickup', {
        source, id: item.id, x: item.x, z: item.z, before, after, reason: result.reason,
        message: result.message, state: auditFrame(ctx.sdk.getState()),
    });
    if (after <= before) throw new Error(`${source}: no gain for ${item.id} (${result.reason ?? result.message})`);
}

export function canTakeGroundBread(ctx: QuestContext): boolean {
    const p = active(ctx);
    return !!p && (inCellar(p) || p.worldZ < 4000 && !onKaramja(ctx));
}

/** The planner must not count a loaf as handed off while still in the kitchen. */
export class BreadReturnError extends Error {}

async function leaveCellar(ctx: QuestContext, player: () => PlayerState) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        let reason: string | undefined;
        try {
            await walk(ctx, 2570, 9668, 0);
            if (inCellar(player())) await changeFloor(ctx, 'up', 2570, 9667, 0);
        } catch (error) {
            reason = String(error);
        }
        const p = player();
        const returned = p.level === 0 && Math.max(Math.abs(p.worldX - 2570), Math.abs(p.worldZ - 3267)) <= 1;
        auditEvent(returned ? 'milestone' : 'setback', 'bread-ground-return', {
            attempt, returned, reason, state: auditFrame(ctx.sdk.getState()),
        });
        if (returned) return;
        if (!inCellar(p)) break;
    }
    throw new BreadReturnError('Could not verify the return from the Carnillean kitchen.');
}

// Carnillean mansion. The Hazeel cave shares the map square but has no route to the kitchen.
export async function takeGroundBread(ctx: QuestContext): Promise<void> {
    if (!canTakeGroundBread(ctx)) throw new Error('Carnillean cellar is inaccessible or inventory full.');
    const player = checkLife(ctx);
    try {
        if (!inCellar(player())) {
            await travel(ctx, 2570, 3268, 0);
            player();
            await changeFloor(ctx, 'down', 2570, 3267, 0);
            if (!inCellar(player())) throw new Error('Did not reach the Carnillean kitchen.');
        }
        // The loaf sits on a table. The pile itself is not a walkable tile.
        await walk(ctx, 2564, 9671, 0);
        const loaf = (await ctx.sdk.scanGroundItems(3)).find(i => i.id === bread && i.x === 2564 && i.z === 9670);
        player();
        if (!loaf) throw new Error('Carnillean kitchen bread is unavailable.');
        await take(ctx, loaf, 'bread-ground');
    } finally {
        if (inCellar(player())) await leaveCellar(ctx, player);
    }
}

const encounters = [
    { id: 'imp', npc: 708, x: 2633, z: 3222, name: 'Imp', hitpoints: 8, incomingHit: 0, minimumFood: 0, meleeLevel: 1 },
    { id: 'black-knight', npc: 178, x: 3101, z: 3220, name: 'Black Knight', hitpoints: 42, incomingHit: 4, minimumFood: 1, meleeLevel: 30 },
    { id: 'tribesman', npc: 191, x: 2729, z: 3164, name: 'Tribesman', hitpoints: 39, incomingHit: 4, minimumFood: 1, meleeLevel: 30 },
] as const;

export const breadDrops = encounters.map(encounter => ({
    id: encounter.id,
    eligible: (ctx: QuestContext, reserved?: RegExp) => canHunt(ctx, encounter, availableMeals(reserved)),
    work: (ctx: QuestContext, keep: RegExp, reserved?: RegExp) => hunt(ctx, encounter, keep, availableMeals(reserved)),
}));

type Encounter = typeof encounters[number];
// A super dose covers the full fight even if the actor already has a running poison timer.
const superDose = ({ sdk }: QuestContext) => sdk.getInventory().find(i => [2448, 181, 183, 185].includes(i.id));

function canHunt(ctx: QuestContext, encounter: Encounter, meals: RegExp): boolean {
    const p = active(ctx);
    if (!p || p.worldZ >= 4000 || p.hp <= encounter.incomingHit * 2 + 2) return false;
    const island = encounter.id === 'tribesman';
    if (island !== onKaramja(ctx) || island && !superDose(ctx)) return false;
    try {
        planQuestFight(ctx, encounter, { meals });
        return true;
    } catch (error) {
        if (error instanceof Error && error.message.startsWith(encounter.name + ' loadout needs')) return false;
        throw error;
    }
}

async function hunt(ctx: QuestContext, encounter: Encounter, keep: RegExp, meals: RegExp) {
    const { sdk } = ctx;
    if (!canHunt(ctx, encounter, meals)) throw new Error(`Unsafe or inaccessible ${encounter.name} encounter.`);
    const player = checkLife(ctx);
    const { x, z, id, npc } = encounter;
    await travel(ctx, x, z, 3);
    await sdk.waitForTicks(1);
    player();
    const state = sdk.getState();
    const target = state && availableQuestTarget(state, npc);
    if (!target || !target.optionsWithIndex.some(o => /^attack$/i.test(o.text))) {
        throw new Error(`No available ${encounter.name}.`);
    }
    const plan = planQuestFight(ctx, encounter, { meals });
    if (id === 'tribesman') {
        const dose = superDose(ctx);
        if (!dose) throw new Error('Missing super antipoison for Tribesman.');
        const before = held(ctx, dose.id);
        const action = await sdk.sendUseItem(dose.slot, 1);
        await sdk.waitForTicks(2);
        player();
        const consumed = held(ctx, dose.id) < before;
        auditEvent('check', 'bread-drop-antipoison', { id: dose.id, consumed, message: action.message, state: auditFrame(sdk.getState()) });
        if (!consumed) throw new Error('Could not verify super antipoison before fighting Tribesman.');
    }
    auditEvent('decision', 'bread-drop-target', { source: id, npc, index: target.index, state: auditFrame(sdk.getState()) });
    let last = target;
    await fightQuestNpc(ctx, target, encounter, plan, {
        meals, retreat: () => walk(ctx, x, z + 12),
        won: () => {
            last = sdk.getState()?.nearbyNpcs.find(n => n.id === npc && n.index === target.index) ?? last;
            return last.hp === 0;
        },
    });
    // npc_death waits for arrival and the death animation before publishing the drop.
    await sdk.waitForTicks(5);
    player();
    const loot = (await sdk.scanGroundItems(15)).filter(item => item.reachable !== false &&
        item.x === (last.tileX ?? last.x) && item.z === (last.tileZ ?? last.z));
    const item = loot.find(i => i.id === bread) ?? (id === 'imp' ? loot.find(i => i.id === dough) : undefined);
    auditEvent(item ? 'check' : 'setback', 'bread-drop-result', {
        source: id, npc, selected: item?.id, visible: loot.map(i => i.id), state: auditFrame(sdk.getState()),
    });
    if (!item) throw new Error(`No usable bread drop from ${encounter.name}.`);
    player();
    await take(ctx, item, id);
    player();
    if (item.id === dough) await bakeBread(ctx, keep);
}
