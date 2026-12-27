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
// Rows for hidden/high HP, 56–75, 41–55, 26–40 and 1–25.
// Each cell selects a current-tick action preference, never a timed combo.
type TickRow = [burst: number, eat: number, retreat: number, strength: number];
export type Tactic = Plan & { tickRows?: TickRow[]; openingAgainst?: { weapon: number; plan: Plan } };
export type Mobile = [Tactic, Tactic];
export type Position = {
    x: number;
    z: number;
    spare: number;
    slot: number;
    shield?: number;
    worn?: number[];
    shieldSlot?: number;
    energy?: number;
    armed?: boolean;
    points: number;
    active: number[];
};
export type MobileAction =
    | { attack: number }
    | { eat: number }
    | { walk: [number, number] }
    | { special: true }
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
    if (plan.tickRows) return tickController(plan.tickRows);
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
function tickController(rows: TickRow[]) {
    if (
        rows.length !== 5 ||
        rows.some(
            r =>
                r.length !== 4 ||
                r.some(x => !Number.isInteger(x)) ||
                r[0] < 0 ||
                r[0] > 2 ||
                r[1] < 1 ||
                r[1] > 98 ||
                r[2] < 0 ||
                r[2] > 98 ||
                ![0, 1].includes(r[3])
        )
    )
        throw Error('Invalid tick policy');
    let previousEnergy = 0;
    let nextEat = 0;
    let retry = 0;
    let escaping = false;
    let resume = true;
    return (tick: number, input: View): MobileAction => {
        const v = input as MobileView;
        if (v.dead || v.z < EDGE) return null;
        if (v.energy === undefined || v.armed === undefined) throw Error('Missing dagger state');
        // The second dagger hit resolves after p_delay(0). Wait out that
        // busy frame before trying to eat, move or change equipment.
        const secondHit = v.energy < previousEnergy;
        previousEnergy = v.energy;
        if (secondHit) return null;
        const hp = v.foe.hp ?? 100;
        const [burst, eat, retreat, strength] = rows[hp > 75 ? 0 : hp > 55 ? 1 : hp > 40 ? 2 : hp > 25 ? 3 : 4];
        if (!v.food.length && v.hp <= retreat) escaping = true;
        if (escaping) {
            if (tick < retry) return null;
            retry = tick + 5;
            return { walk: [v.x, EDGE - 1] };
        }
        if (tick >= nextEat && v.food.length && v.hp <= eat) {
            nextEat = tick + EAT_INTERVAL;
            resume = true;
            return { eat: v.food[0] };
        }
        const attack = () => {
            resume = false;
            return { attack: v.foe.index };
        };
        const pray = (id: number) => {
            resume = true;
            return { pray: id };
        };
        if (!tick || v.foe.distance > 1) return attack();
        const dagger = 1231;
        const wantsSpec = v.energy >= 25 && (burst === 2 || (burst === 1 && v.hp >= hp));
        if (v.points && !v.active.includes(14)) return pray(14);
        if (wantsSpec && v.weapon === dagger && !v.armed) {
            resume = true;
            return { special: true };
        }
        if (!v.armed && (wantsSpec ? v.spare === dagger : v.spare === 4151)) {
            resume = true;
            return { equip: v.spare, slot: v.slot };
        }
        if (resume || v.foe.distance === 0) return attack();
        if (v.points) {
            if (Boolean(strength) !== v.active.includes(10)) return pray(10);
            if (!v.active.includes(11)) return pray(11);
            if (v.foe.weapon === dagger && !v.active.includes(9)) return pray(9);
        }
        return null;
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
