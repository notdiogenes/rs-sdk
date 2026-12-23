import { observedSkill } from './state-lookups';
import { auditEvent } from './audit-trace';
import type { BotWorldState, CombatEvent, GameMessage, NearbyNpc, NearbyPlayer } from './types';

const serverPrefix = '[rs-sdk-combat-v1]';
const recentCombatTicks = 12;

type Target = {
    targetType: 'npc' | 'player';
    targetIndex: number;
    targetId?: number;
    targetName?: string;
    x?: number;
    z?: number;
    level?: number;
};

type AuditTarget = Target & { hp?: number | null };

function serverOutcome(message: GameMessage) {
    if (message.type !== 0 || message.sender || typeof message.text !== 'string' || !message.text.startsWith(serverPrefix)) return;
    try {
        const fields: unknown = JSON.parse(message.text.slice(serverPrefix.length));
        if (!Array.isArray(fields) || fields.length !== 11) return;
        const [sequence, serverTick, outcome, targetType, targetIndex, id, targetName, x, z, level, damage] = fields;
        if ((outcome !== 'hit' && outcome !== 'kill') || (targetType !== 'npc' && targetType !== 'player') ||
            ![sequence, serverTick, targetIndex, x, z, level, damage].every(value => Number.isSafeInteger(value) && value >= 0) ||
            (outcome === 'hit' && damage === 0) || (id !== null && (!Number.isSafeInteger(id) || id < 0)) ||
            typeof targetName !== 'string') return;
        const target: Target = { targetType, targetIndex, targetId: id ?? undefined, targetName, x, z, level };
        return { sequence, serverTick, outcome, damage, target };
    } catch {
        return;
    }
}

function newEntries<T>(entries: readonly T[], previous: Map<string, number>, key: (entry: T) => string, visit?: (entry: T) => void) {
    const next = new Map<string, number>();
    for (const entry of entries) {
        const id = key(entry);
        const occurrence = (next.get(id) ?? 0) + 1;
        next.set(id, occurrence);
        if (occurrence > (previous.get(id) ?? 0)) visit?.(entry);
    }
    return next;
}

function targetKey(type: Target['targetType'], index: number) {
    return `${type}:${index}`;
}

function targetFor(state: BotWorldState, type: Target['targetType'], index: number): AuditTarget {
    const npc = type === 'npc' ? state.nearbyNpcs?.find(value => value.index === index) : undefined;
    const actor: NearbyNpc | NearbyPlayer | undefined = type === 'npc' ? npc : state.nearbyPlayers?.find(value => value.index === index);
    return { targetType: type, targetIndex: index, targetId: npc?.id, targetName: actor?.name,
        x: actor?.x, z: actor?.z, level: state.player?.level, hp: actor?.hp };
}

function hitKey(event: CombatEvent) {
    return `${event.observationId ?? ''}:${event.tick}:${event.type}:${event.targetType}:${event.targetIndex}:${event.damage}`;
}

/** Subscribe before starting the task. The first state only establishes a baseline. */
export function createCombatAudit(emit: (name: string, data: object) => void = (name, data) => auditEvent('milestone', name, data)) {
    // Only retain the evidence needed for the next publication.
    let previous: Pick<BotWorldState, 'tick' | 'inGame' | 'revision' | 'gameMessages' | 'combatEvents' | 'skills'> | undefined;
    let seenHits = new Map<string, number>();
    let seenMessages = new Set<string>();
    const recentTargets = new Map<string, { target: AuditTarget; tick: number }>();
    let defeated = new Set<string>();

    return (state: BotWorldState) => {
        const continuous = previous?.inGame && state.inGame && state.tick >= previous.tick &&
            (state.revision === undefined || previous.revision === undefined || state.revision >= previous.revision);
        if (!continuous) {
            recentTargets.clear();
            defeated.clear();
        }

        if (!continuous || previous?.gameMessages !== state.gameMessages) {
            const nextMessages = new Set<string>();
            for (const message of state.gameMessages ?? []) {
                const event = serverOutcome(message);
                if (!event) continue;
                const { outcome, target, damage, serverTick, sequence } = event;
                const key = `${sequence}:${serverTick}`;
                if (continuous && !seenMessages.has(key) && !nextMessages.has(key)) {
                    emit(`combat-${outcome}`, { ...target, tick: message.tick, serverTick, damage, evidence: 'server_credit' });
                }
                nextMessages.add(key);
            }
            seenMessages = nextMessages;
        }

        if (!continuous || previous?.combatEvents !== state.combatEvents) {
            const hits = (state.combatEvents ?? []).filter(e => e.sourceType === 'player' && e.targetIndex >= 0 &&
                e.targetType !== 'player' && ((e.type === 'damage_dealt' && e.damage > 0) || e.type === 'kill'));
            seenHits = newEntries(hits, seenHits, hitKey, continuous ? e => {
                const target = targetFor(state, e.targetType === 'npc' ? 'npc' : 'player', e.targetIndex);
                const key = targetKey(target.targetType, target.targetIndex);
                recentTargets.set(key, { target, tick: e.tick });
                if (e.type === 'kill' && defeated.has(key)) return;
                if (e.type === 'kill') defeated.add(key);
                emit(e.type === 'kill' ? 'combat-defeat-observed' : 'combat-hit-observed', {
                    ...target, tick: e.tick, damage: e.damage, observationId: e.observationId, evidence: 'client_combat_event',
                });
            } : undefined);
        }

        const target = state.player?.combat;
        if (continuous && target?.inCombat && target.targetType && target.targetType !== 'none' && target.targetIndex >= 0) {
            const type = target.targetType === 'npc' ? 'npc' : 'player';
            const key = targetKey(type, target.targetIndex);
            recentTargets.set(key, { target: targetFor(state, type, target.targetIndex), tick: state.tick });
        }
        if (recentTargets.size || defeated.size) {
            const nextDefeated = new Set<string>();
            for (const [key, { target: observed, tick }] of recentTargets) {
                const target = targetFor(state, observed.targetType, observed.targetIndex);
                if (state.tick - tick > recentCombatTicks || target.targetName === undefined ||
                    target.targetName !== observed.targetName || target.targetId !== observed.targetId) {
                    recentTargets.delete(key);
                } else if (target.hp === 0) {
                    if (!defeated.has(key)) emit('combat-defeat-observed', { ...target, tick: state.tick, evidence: 'zero_hitpoints' });
                    nextDefeated.add(key);
                }
            }
            defeated = nextDefeated;
        }

        if (continuous && previous?.skills !== state.skills) {
            const beforeXp = observedSkill(previous?.skills, 'Hitpoints')?.experience;
            const afterXp = observedSkill(state.skills, 'Hitpoints')?.experience;
            if (beforeXp !== undefined && afterXp !== undefined && afterXp > beforeXp) {
                emit('combat-xp-gained', { tick: state.tick, skill: 'Hitpoints', xpGained: afterXp - beforeXp, evidence: 'skill_update' });
            }
        }

        const { inGame, tick, revision, gameMessages, combatEvents, skills } = state;
        previous = { inGame, tick, revision, gameMessages, combatEvents, skills };
    };
}
