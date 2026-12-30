import type { Race } from './breakaway.js';
import type { Pair } from './gear.js';
import { hasLead } from './tactics.js';
import type { Intervention, Mobile, MobileAction, MobileView } from './tactics.js';
import { fighter, type View, type MealPolicy } from './duel.js';

export type Match = {
    rival?: string;
    zero?: import("./zero.js").ZeroSpec;
    compareReversal?: boolean;
    mixed?: import("./mixed-fixture.js").Mixed;
    assistant?: import("./assistant-fixture.js").Scenario;
    seed: number;
    side: 0 | 1;
    safety: number;
    opponent: number;
    agents?: [string | null, string | null];
    epsilon?: number;
    breakaway?: Race;
    encounter?: import('./encounter.js').Encounter;
    recordOpponent?: boolean;
    measureCombat?: boolean;
    recordDamage?: boolean;
    recordTimeout?: boolean;
    legacyMeal?: MealPolicy | null;
    alternatives?: Intervention[][];
    mobile?: Mobile;
    gear?: Pair;
    model?: MealPolicy;
};

export function controller(match: Match) {
    if (
        match.model &&
        (match.model.length !== 3 || match.model.some(hp => !Number.isInteger(hp) || hp < 1 || hp > 99))
    ) {
        throw Error('Invalid meal policy');
    }
    return fighter(match.safety, match.model);
}

// Record only the information needed to score and check a scheduled duel.
export function recorder(walkable?: (level: number, x: number, z: number, toX: number, toZ: number) => boolean) {
    const obstructions: number[][] = [];
    const meals: number[][] = [];
    let exposed = 0;
    let branch: string | undefined;
    let prior: { view: MobileView; action: MobileAction } | undefined;
    let blockedWalk = -1;
    let previousHp = 99;
    let pendingShield = false;
    let lethalAt = -10,
        pendingPrayer = false;
    const events: number[][] = [];
    let previous = [0, 1];
    return {
        meals,
        get blockedSteps() {
            return obstructions.length ? obstructions : undefined;
        },
        get branch() {
            return branch;
        },
        get events() {
            return prior ? events : undefined;
        },
        get exposed() {
            return exposed;
        },
        check(tick: number, view: View, action: MobileAction, done: boolean, frozen = false, dyingAtKO = false) {
            if ('z' in view) {
                const now = view as MobileView;
                if (blockedWalk >= 0 && !now.dead && (done || tick >= blockedWalk || now.hp !== 1))
                    throw Error('No movement');
                if (pendingPrayer && !now.dead) throw Error('Unconfirmed prayer');
                if (
                    now.hp === 1 &&
                    prior &&
                    now.hits.reduce((n, h) => n + (h.type === 'damage_taken' ? h.damage : 0), 0) >= prior.view.hp
                )
                    lethalAt = tick;
                if (pendingShield && !now.dead) throw Error('Unconfirmed equipment change');
                if (!done && !view.food.length && !branch) branch = hasLead(view) ? 'ahead' : 'other';
                const last = prior?.action;
                if (prior && last && !now.dead) {
                    if (
                        'equip' in last &&
                        (now.pack
                            ? !now.worn?.includes(last.equip)
                            : last.equip === prior.view.shield
                              ? now.shieldSlot !== -1 || now.worn?.[5] !== last.equip
                              : now.weapon !== last.equip || now.spare !== prior.view.weapon)
                    ) {
                        // A lethal hit and regeneration can leave 1 HP until the death
                        // animation. Accept a blocked shield restore only if the next
                        // observation confirms this fighter's death (seed 1070019).
                        if (done || last.equip !== prior.view.shield || prior.view.hp !== 1 || now.hp !== 1)
                            throw Error('Unconfirmed equipment change');
                        pendingShield = true;
                    }
                    if (
                        'special' in last &&
                        ((prior.view.weapon !== 1231 && prior.view.weapon !== 1249) ||
                            prior.view.armed ||
                            (prior.view.energy ?? 0) < 25 ||
                            !(now.armed || (now.energy ?? 100) < prior.view.energy!))
                    )
                        throw Error('Unconfirmed weapon special');
                    if (
                        'pray' in last &&
                        now.points &&
                        now.active.includes(last.pray) === prior.view.active.includes(last.pray)
                    ) {
                        // Seed 84100006. Two hits exhaust the last 3 HP as
                        // regeneration shows 1. Require death on the next frame.
                        if (done || tick !== lethalAt + 2 || prior.view.hp !== 1 || now.hp !== 1)
                            throw Error('Unconfirmed prayer');
                        pendingPrayer = true;
                    }
                    // Referee only. A frozen player can issue a valid walk that the game cancels.
                    if ('walk' in last && !frozen && !now.caught && now.x === prior.view.x && now.z === prior.view.z) {
                        // A single-waypoint packet can run into terrain after an auto-retaliation
                        // step off the verified lane. Require a blocked adjacent cardinal step.
                        const dx = Math.sign(last.walk[0] - now.x), dz = Math.sign(last.walk[1] - now.z);
                        if (now.breakContact && Math.abs(dx) + Math.abs(dz) === 1 &&
                            walkable?.(0, now.x, now.z, now.x + dx, now.z + dz) === false) {
                            obstructions.push([tick - 1, now.x, now.z, ...last.walk]);
                        } else {
                            // Seed 2350038. Fatal second hit, regeneration, then the death animation.
                            const lethal = prior.view.hits.some(h => h.type === 'damage_taken' && h.damage >= previousHp);
                            // Seed 86801945. Lethal damage two frames ago can also
                            // block a walk. Require death on the very next observation.
                            const delayed = tick === lethalAt + 2;
                            // Seed 3903004712. If the opponent has already died, no
                            // next frame exists. Require the server's death delay.
                            if ((done && !dyingAtKO) || (!lethal && !delayed) || prior.view.hp !== 1 || now.hp !== 1)
                                throw Error('No movement');
                            if (!done) blockedWalk = tick + (delayed ? 1 : 2);
                        }
                    }
                }
                if (done || action || prior?.view.z !== now.z)
                    events.push([
                        tick,
                        now.x,
                        now.z,
                        now.hp,
                        now.weapon ?? -1,
                        now.points,
                        now.active.reduce((m, p) => m | (1 << p), 0)
                    ]);
                previousHp = prior?.view.hp ?? 99;
                prior = { view: now, action };
            }
            if (previous.length !== view.food.length || previous.some((slot, i) => slot !== view.food[i]))
                throw Error('Unconfirmed meal or inventory drift');
            if (!done && view.food.length && view.hp <= 30) exposed++;
            if (action && 'eat' in action) {
                if (action.eat !== previous[0] || tick - (meals.at(-1)?.[0] ?? -3) < 3) throw Error('Illegal meal');
                meals.push([tick, view.hp, view.foe.hp ?? -1]);
                previous = previous.slice(1);
            }
        }
    };
}
