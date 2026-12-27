import { EAT_INTERVAL, type View } from './duel.js';

export const EDGE = 3520;
export const TWO_HAND = 1319;
export const SCIMITAR = 1333;
export const PRAYERS = [14, 10, 11, 9]; // melee protection, strength, reflexes, steel skin
type Plan = {
    eat: number;
    finish: number;
    prayers: number[];
    advance: boolean;
    attackFirst?: boolean;
    flee: number;
    // Optional lower threshold when our opponent is also near death.
    close?: number;
    ahead?: [number, number];
};
export type Tactic = Plan & { openingAgainst?: { weapon: number; plan: Plan } };
export type Mobile = [Tactic, Tactic];
export type Position = {
    x: number;
    z: number;
    spare: number;
    slot: number;
    shield?: number;
    worn?: number[];
    shieldSlot?: number;
    points: number;
    active: number[];
};
export type MobileAction =
    | { attack: number }
    | { eat: number }
    | { walk: [number, number] }
    | { pray: number }
    | { equip: number; slot: number }
    | null;
export type MobileView = View & Position;
export function result(views: (View | MobileView)[]) {
    if (views.some(v => v.dead)) return 'ko';
    if (views.some(v => 'z' in v && Number(v.z) < EDGE)) return 'exit';
    return null;
}
export function hasLead(v: View) {
    return v.foe.hp !== null && v.hp >= v.foe.hp;
}
export function tactics(plan: Tactic, side: number) {
    const normal = controller(plan, side);
    const response = plan.openingAgainst;
    if (!response) return normal;
    if (!Number.isSafeInteger(response.weapon) || response.weapon <= 0) throw Error('Invalid opening weapon');
    const alternate = controller(response.plan, side);
    // Commit on the first visible frame. A later switch must not reset combat state.
    let decide: typeof normal | undefined;
    return (tick: number, input: View): MobileAction => {
        decide ??= input.foe.weapon === response.weapon ? alternate : normal;
        return decide(tick, input);
    };
}
function controller(plan: Plan, side: number) {
    if (
        !plan ||
        ![plan.eat, plan.finish, plan.flee, plan.close ?? 0, ...(plan.ahead ?? [])].every(
            n => Number.isInteger(n) && n >= 0 && n < 99
        ) ||
        plan.prayers.some(n => !PRAYERS.includes(n)) ||
        new Set(plan.prayers).size !== plan.prayers.length
    )
        throw Error('Invalid mobile tactic');
    let nextEat = 0;
    let resume = true;
    let escaping = false;
    let ahead: boolean | undefined;
    let switched = -1;
    let started = false;
    let retry = 0;
    let primary: number | null = null;
    return (tick: number, input: View): MobileAction => {
        const v = input as MobileView;
        primary ??= v.weapon;
        if (v.dead || v.z < EDGE) return null;
        const near = v.foe.hp !== null && v.foe.hp <= 25;
        if (!v.food.length && ahead === undefined) ahead = hasLead(v);
        const flee = ahead && plan.ahead ? plan.ahead[near ? 1 : 0] : near ? (plan.close ?? plan.flee) : plan.flee;
        if (!v.food.length && v.hp <= flee) escaping = true;
        if (escaping) {
            if (tick < retry) return null;
            retry = tick + 5;
            return { walk: [v.x, EDGE - 1] };
        }
        if (tick >= nextEat && v.food.length && v.hp <= plan.eat) {
            nextEat = tick + EAT_INTERVAL;
            resume = true;
            return { eat: v.food[0] };
        }
        if (!tick && plan.attackFirst) {
            started = true;
            resume = false;
            return { attack: v.foe.index };
        }
        if (!tick && plan.advance) return { walk: [side === 0 ? 3091 : 3092, v.z] };
        const prayer = plan.prayers.find(p => !v.active.includes(p));
        if (prayer !== undefined && v.points > 0) {
            resume = true;
            return { pray: prayer };
        }
        if (started && switched < 0 && v.foe.hp !== null && v.foe.hp <= plan.finish && v.spare > 0 && v.weapon === primary) {
            switched = tick;
            resume = true;
            return { equip: v.spare, slot: v.slot };
        }
        if (switched >= 0 && tick >= switched + 7 && v.weapon !== primary && v.spare === primary) {
            resume = true;
            return { equip: v.spare, slot: v.slot };
        }
        if (v.weapon === primary && v.shield && v.shieldSlot !== undefined && v.shieldSlot >= 0) {
            resume = true;
            return { equip: v.shield, slot: v.shieldSlot };
        }
        if (resume || v.foe.distance > 1) {
            started = true;
            resume = false;
            return { attack: v.foe.index };
        }
        return null;
    };
}
