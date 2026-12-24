import { auditEvent } from './audit-trace';
import type { BotWorldState, NearbyNpc } from './types';

type Target = Pick<NearbyNpc, 'id' | 'index'>;
type Trial = Target & { tick: number; revision?: number; xp: number; hp: number | null };
type State = BotWorldState | null | undefined;
export interface CombatTargetOptions {
    /** Short, unproductive engagements with the same NPC before deferring it. */
    emptyRounds?: number;
    /** Number of game ticks to exclude that NPC from selection. */
    cooldownTicks?: number;
    /** Ignore longer fights even if the player earned no XP. */
    briefTicks?: number;
}

const combatSkills = new Set(['Attack', 'Strength', 'Defence', 'Ranged', 'Magic', 'Hitpoints']);
function experience(state: BotWorldState) {
    let xp = 0;
    for (const skill of state.skills ?? []) if (combatSkills.has(skill.name)) xp += skill.experience;
    return xp;
}

/** One instance per training task. Only filters future target choices.
 * Never delays a dispatch or changes BotActions.attack, casting or auto-combat. */
export class CombatTargetGuard {
    private readonly emptyRounds: number;
    private readonly cooldownTicks: number;
    private readonly briefTicks: number;
    private readonly blocked = new Map<number, { id: number; until: number }>();
    private streak?: Target & { count: number; tick: number };
    private pending?: Trial;
    private life?: number;
    private plane?: number;
    private tick = -1;

    constructor({ emptyRounds = 2, cooldownTicks = 8, briefTicks = 6 }: CombatTargetOptions = {}) {
        for (const [name, value] of Object.entries({ emptyRounds, cooldownTicks, briefTicks })) {
            if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(name + ' must be a positive integer');
        }
        this.emptyRounds = emptyRounds;
        this.cooldownTicks = cooldownTicks;
        this.briefTicks = briefTicks;
    }

    /** Call on a confirmed respawn, even when the server reuses the same slot and type. */
    forget(index: number) {
        this.blocked.delete(index);
        if (this.streak?.index === index) this.streak = undefined;
        if (this.pending?.index === index) this.pending = undefined;
    }

    get size() { return this.blocked.size; }

    blockedUntil(npc: Target, tick: number) {
        const block = this.blocked.get(npc.index);
        return block && block.id === npc.id && tick < block.until ? block.until : undefined;
    }

    /** Take a snapshot immediately before attacking. Do not retain mutable SDK frames. */
    begin(state: BotWorldState, npc: NearbyNpc) {
        this.sync(state);
        if (this.streak && (this.streak.id !== npc.id || this.streak.index !== npc.index)) this.streak = undefined;
        this.pending = { id: npc.id, index: npc.index, hp: npc.hp, tick: state.tick,
            revision: state.revision, xp: experience(state) };
    }

    /** Immediate backoff for an explicit failure. Callers choose which failures qualify. */
    defer(state: State, npc: Target, reason = 'engagement-failed') {
        this.sync(state);
        this.forget(npc.index);
        if (!state?.inGame || !state.player || state.player.isDead || !this.live(state, npc)) return;
        const until = state.tick + this.cooldownTicks;
        this.blocked.set(npc.index, { id: npc.id, until });
        auditEvent('setback', 'combat-target-deferred', { id: npc.id, index: npc.index, reason,
            tick: state.tick, retryAfterTick: until });
        return until;
    }

    /** Observe after the attack and before selecting again. Repeated observations are idempotent. */
    observe(state: State) {
        this.sync(state);
        const attempt = this.pending;
        if (!state?.player || !attempt) return;
        const npc = this.live(state, attempt);
        const combat = state.player.combat;
        const progress = !npc || state.tick - attempt.tick > this.briefTicks ||
            (npc.hp != null && attempt.hp != null && npc.hp < attempt.hp) ||
            experience(state) > attempt.xp ||
            state.combatEvents?.some(event =>
                (event.observationId !== undefined && attempt.revision !== undefined
                    ? event.observationId > attempt.revision : event.tick > attempt.tick) &&
                event.targetType === 'npc' && event.targetIndex === attempt.index &&
                (event.type === 'kill' || (event.type === 'damage_dealt' && event.damage > 0)));
        if (progress || (combat.inCombat && (combat.targetType !== 'npc' || combat.targetIndex !== attempt.index))) {
            this.forget(attempt.index);
            return;
        }
        if (combat.inCombat) return;
        this.pending = undefined;
        const count = (this.streak?.count ?? 0) + 1;
        if (count >= this.emptyRounds) return this.defer(state, attempt, 'empty-rounds');
        this.streak = { id: attempt.id, index: attempt.index, count, tick: state.tick };
    }

    private live(state: BotWorldState, target: Target) {
        return state.nearbyNpcs.find(n => n.index === target.index && n.id === target.id && n.hp !== 0);
    }

    private sync(state: State) {
        const player = state?.player;
        if (!state?.inGame || !player || player.isDead || player.lifeId !== this.life ||
            player.level !== this.plane || state.tick < this.tick) {
            this.blocked.clear();
            this.pending = this.streak = undefined;
        }
        if (this.blocked.size || this.streak || this.pending) {
            for (const spawn of state?.adjacentNpcAppearances ?? []) {
                if (spawn.tick > this.tick && spawn.level === player?.level) this.forget(spawn.index);
            }
        }
        this.life = player?.lifeId;
        this.plane = player?.level;
        this.tick = state?.tick ?? -1;
        if (!state) return;
        if (this.streak && (state.tick - this.streak.tick > this.cooldownTicks || !this.live(state, this.streak))) {
            this.streak = undefined;
        }
        for (const [index, entry] of this.blocked) {
            if (state.tick >= entry.until || !this.live(state, { index, id: entry.id })) this.blocked.delete(index);
        }
    }
}
