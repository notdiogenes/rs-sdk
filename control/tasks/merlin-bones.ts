import { countItems } from '../../sdk/action-quantity';
import { auditEvent, auditFrame } from '../../sdk/audit-trace';
import { throwIfExecutionAborted } from '../../sdk/execution-context';
import type { BotWorldState, GroundItem } from '../../sdk/types';
import { nextRequirement, type RequirementSource } from '../requirements';
import { availableQuestTarget, fightQuestNpc, planQuestFight, questFood } from './quests/quest-combat';
import { prepareQuestStep, questPhase, travel, type QuestBankVisit, type QuestContext, type QuestStepSupplies } from './quests/shared';
import { TaskUpdateAccepted, type TaskCheckpoint } from './update-checkpoint';

export type BatBonesOptions = Pick<QuestStepSupplies, 'keep' | 'bank' | 'observeBank' | 'beforeBank'> & {
    unavailable?: ReadonlyMap<string, string>;
    beforeTravel?: () => Promise<void>;
    checkpoint?: TaskCheckpoint;
    prepareFight?: () => Promise<void>;
    withdrawBones?: (slots: number, visit: QuestBankVisit) => Promise<void>;
};

const bones = { id: 530, name: 'Bat bones', count: 1 };
const meals = new RegExp(`(?!bread$)${questFood.source}`, questFood.flags);
const giant = { name: 'Giant bat', hitpoints: 32, incomingHit: 4, minimumFood: 1, meleeLevel: 1 };
const small = { ...giant, name: 'Bat', hitpoints: 8, incomingHit: 1 };
// Surface spawns in m43_53, m40_54 and m52_54. Each group has a second approach for a blocked tile.
const grounds = [
    { id: 'keep-bats', npc: 78, fight: giant, tiles: [[2752, 3410], [2753, 3411]], retreat: [2752, 3413] },
    { id: 'alternate-bats', npc: 78, fight: giant, tiles: [[2578, 3476], [2586, 3473]], retreat: [2594, 3470] },
    { id: 'small-bats', npc: 412, fight: small, tiles: [[3343, 3484], [3341, 3478]], retreat: [3336, 3475] },
] as const;
type Ground = typeof grounds[number];
export const batBoneSources = ['bank', 'loose-drop', ...grounds.map(ground => ground.id)] as const;

function atGroundTile(state: BotWorldState | null | undefined, [x, z]: readonly [number, number], tolerance = 0) {
    const player = state?.player;
    return !!player && !player.isDead && player.level === 0 &&
        Math.max(Math.abs(x - player.worldX), Math.abs(z - player.worldZ)) <= tolerance;
}

export function nearMerlinsBatGround(state: BotWorldState | null | undefined) {
    return grounds.some(ground => atGroundTile(state, ground.tiles[0], 18));
}

function nearbyBones(state: BotWorldState): GroundItem | undefined {
    return state.groundItems.filter(item => item.id === bones.id && item.reachable !== false)
        .sort((a, b) => a.distance - b.distance)[0];
}

function engagedBat(state: BotWorldState, batId: number) {
    if (!state.player?.combat.inCombat) return;
    for (const hit of state.combatEvents.toReversed()) {
        if (state.tick - hit.tick > 10) break;
        const index = hit.type === 'damage_taken' && hit.sourceType === 'npc' && hit.targetType === 'player' ? hit.sourceIndex
            : hit.type === 'damage_dealt' && hit.sourceType === 'player' && hit.targetType === 'npc' ? hit.targetIndex : undefined;
        if (index === undefined) continue;
        const npc = state.nearbyNpcs.find(target => target.index === index && target.id === batId &&
            target.hp !== 0 && target.reachable !== false);
        if (npc) return { npc, hit };
    }
}

type Current = () => BotWorldState;
async function reachBatGround(ctx: QuestContext, ground: Ground, current: Current) {
    const { sdk } = ctx;
    for (const approach of ground.tiles) {
        const before = current();
        if (ground.tiles.some(tile => atGroundTile(before, tile))) return;
        try {
            if (atGroundTile(before, approach, 14)) {
                const ordered = await sdk.sendWalk(approach[0], approach[1]);
                if (!ordered.success) throw new Error(ordered.message);
            } else {
                await travel(ctx, approach[0], approach[1], 0);
            }
            await sdk.waitForCondition(state => atGroundTile(state, approach), 8_000, { expectedTimeout: true });
        } catch (error) {
            if (error instanceof TaskUpdateAccepted) throw error;
            const fresh = current();
            if (!atGroundTile(fresh, approach)) {
                auditEvent('setback', 'merlins-crystal-bat-approach-retry', {
                    approach, reason: String(error), before: auditFrame(before), after: auditFrame(fresh),
                });
                continue;
            }
        }
        auditEvent('check', 'merlins-crystal-bat-approach', {
            approach, before: auditFrame(before), landed: auditFrame(current()),
        });
        return;
    }
    throw new Error('Could not reach either approach for ' + ground.id);
}

async function collectDrop(ctx: QuestContext, current: Current) {
    const drop = nearbyBones(current());
    if (!drop) throw new Error('No reachable bat bones on the ground.');
    const picked = await ctx.bot.pickupItem(drop);
    await ctx.sdk.waitForTicks(1);
    const fresh = current();
    const acquired = countItems(fresh.inventory, bones.id) > 0;
    auditEvent(acquired ? 'milestone' : 'setback', 'merlins-crystal-bat-pickup', {
        itemId: drop.id, x: drop.x, z: drop.z, success: picked.success,
        message: picked.message, acquired, state: auditFrame(fresh),
    });
    if (!acquired) throw new Error(picked.message || 'Pickup did not put bat bones in the backpack.');
}

async function obtainFromBats(ctx: QuestContext, ground: Ground, current: Current) {
    const { sdk } = ctx;
    const carried = () => countItems(current().inventory, bones.id) > 0;
    await reachBatGround(ctx, ground, current);
    const find = (s: BotWorldState) => engagedBat(s, ground.npc)?.npc ?? availableQuestTarget(s, ground.npc);
    while (!carried()) {
        // A pile already on the ground before any encounter belongs to the loose-drop provider.
        if (nearbyBones(current())) return;
        if (!find(current())) {
            auditEvent('check', 'merlins-crystal-bat-wait', { source: ground.id, state: auditFrame(current()) });
            await sdk.waitForTicks(3);
            if (carried() || nearbyBones(current())) return;
        }
        const target = find(current());
        if (!target) throw new Error('No available target at ' + ground.id);
        const plan = planQuestFight(ctx, ground.fight, { meals });
        auditEvent('check', 'merlins-crystal-bat-target', {
            id: target.id, index: target.index, x: target.tileX ?? target.x, z: target.tileZ ?? target.z, state: auditFrame(current()),
        });
        let redirected = false;
        await fightQuestNpc(ctx, target, ground.fight, plan, {
            meals,
            won: () => {
                if (carried() || nearbyBones(current())) return true;
                const engaged = engagedBat(current(), ground.npc);
                if (!engaged || engaged.npc.index === target.index) return false;
                redirected = true;
                auditEvent('check', 'merlins-crystal-bat-redirect', {
                    from: target.index, to: engaged.npc.index, hit: engaged.hit, state: auditFrame(current()),
                });
                return true;
            },
            retreat: () => travel(ctx, ground.retreat[0], ground.retreat[1], 0),
        });
        if (redirected) continue;
        await sdk.waitForCondition(state => countItems(state.inventory, bones.id) > 0 || !!nearbyBones(state),
            6_000, { expectedTimeout: true });
        break;
    }
    if (!carried()) await collectDrop(ctx, current);
}

/** Reuse an owned copy or obtain one, including after loss before binding. */
export async function ensureBatBones(ctx: QuestContext, options: BatBonesOptions = {}) {
    const { sdk, bot } = ctx;
    const life = sdk.getState()?.player?.lifeId;
    function current() {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead || state.player.lifeId !== life || sdk.getStateAge() > 10_000) {
            throw new Error('Bat bones require fresh state from the same living player.');
        }
        return state;
    }
    const held = () => countItems(current().inventory, bones.id);
    const root = { goal: 'bat-bones', target: 1, itemId: bones.id };
    questPhase('merlins-crystal-collect-bat-bones', 'Collecting bat bones');
    const initial = current();
    let loose = nearbyBones(initial);
    const keep = options.keep ?? /.*/;
    const observeBank: NonNullable<QuestBankVisit['observeBank']> = stock => {
        options.observeBank?.(stock);
        if (initial.inventory.length < 28) return;
        const changed = new Set(initial.inventory.filter(item => !keep.test(item.name)).map(item => item.id));
        auditEvent('check', 'merlins-crystal-bat-bank-space', {
            before: initial.inventory.length, after: current().inventory.length,
            banked: stock.filter(item => changed.has(item.id)).map(({ id, count }) => ({ id, count })),
        });
    };
    const bank = {
        bank: options.bank ?? 'nearest', keep, beforeBank: options.beforeBank, observeBank,
    };
    type Source = RequirementSource<string, () => Promise<void>> & { ground?: Ground };
    const sources: Source[] = [
        { id: 'bank', work: () => options.withdrawBones
            ? options.withdrawBones(1, { observeBank })
            : prepareQuestStep(ctx, { ...bank, slots: 1, withdraw: [bones] }) },
        { id: 'loose-drop', work: async () => {
            // A bank visit may have moved us out of range of a previously observed pile.
            if (loose && !nearbyBones(current())) await travel(ctx, loose.x, loose.z, 2);
            loose = undefined;
            if (!held()) await collectDrop(ctx, current);
        } },
        ...grounds.map(ground => ({ id: ground.id, ground, work: () => obtainFromBats(ctx, ground, current) })),
    ];
    const failed = new Map<string, string>();
    const skipped = new Set<string>();
    let source = 'inventory';
    while (true) {
        if (held()) {
            await sdk.waitForTicks(1);
            const before = current();
            if (!held()) continue;
            const clear = (s: BotWorldState) => !s.dialog.isOpen && !s.dialog.isWaiting && s.modalInterface === -1;
            if (!clear(before)) {
                await bot.dismissBlockingUI();
                await sdk.waitForCondition(clear, 5_000);
                auditEvent('milestone', 'merlins-crystal-bat-ui-cleared', {
                    before: auditFrame(before), after: auditFrame(current()),
                });
                if (!held()) continue;
            }
            auditEvent('milestone', 'requirement-satisfied', { ...root, source, carried: held(), state: auditFrame(current()) });
            return { source, state: current() };
        }
        const before = held(), requested = 1 - before;
        const step = nextRequirement<string, Source>(root.goal, {
            key: String, met: () => held() > 0, sources: () => sources,
            unavailable: (goal, candidate) => {
                const fight = candidate.ground?.fight;
                const reason = options.unavailable?.get(candidate.id) ?? failed.get(candidate.id) ??
                    (fight && current().player!.maxHp <= 2 * fight.incomingHit + 2 ? 'Insufficient maximum Hitpoints' : undefined);
                if (reason === undefined) return false;
                if (!skipped.has(candidate.id)) {
                    skipped.add(candidate.id);
                    auditEvent('decision', 'requirement-source-skipped', {
                        ...root, source: candidate.id, reason, path: [{ goal, source: candidate.id }],
                        before, requested, state: auditFrame(current()),
                    });
                }
                return true;
            },
        });
        if (!step) {
            if (!failed.size) throw new Error('No eligible bat bones source.');
            questPhase('merlins-crystal-bat-wait', { ...root, requested, failures: Object.fromEntries(failed) },
                'Waiting for bat bones');
            await sdk.waitForTicks(10);
            loose = nearbyBones(current());
            failed.clear();
            skipped.clear();
            continue;
        }
        source = step.source.id;
        const parameters = { ...root, source, before, requested, path: step.path, state: auditFrame(current()) };
        auditEvent('decision', 'requirement-source', parameters);
        if (source !== 'bank') {
            await options.beforeTravel?.();
            if (step.source.ground && !held()) await options.prepareFight?.();
            if (held()) continue;
            if (current().inventory.length >= 28) await prepareQuestStep(ctx, { ...bank, slots: 1 });
        }
        if (held()) continue;
        let reason: string | undefined;
        try {
            await step.source.work();
        } catch (error) {
            current();
            if (error instanceof TaskUpdateAccepted) throw error;
            reason = String(error);
        }
        await sdk.waitForTicks(1);
        const after = held(), acquired = after - before, remaining = Math.max(0, 1 - after);
        if (remaining) {
            if (step.source.ground && nearbyBones(current())) {
                failed.delete('loose-drop');
                skipped.delete('loose-drop');
                reason ??= 'Loose bat bones appeared before the encounter';
            }
            reason ??= source === 'bank' ? 'No banked bat bones withdrawn' : 'Bat bones still missing';
            failed.set(source, reason);
        }
        auditEvent(remaining ? 'setback' : 'milestone', 'requirement-source-outcome', {
            ...parameters, after, acquired, remaining, reason,
            outcome: remaining ? 'failed' : 'complete', resultState: auditFrame(current()),
        });
        if (remaining) await options.checkpoint?.();
    }
}
