import { hunter, type Chase } from './breakaway.js';
import { population, type PopulationPlan } from './population.js';
import { rushRead, type RushRead } from './rush-read.js';
import { timing } from './timing.js';
import { castPressure, readRival, secondPhase, type Hybrid } from './hybrid.js';
import { offense, type Offense } from './style-offense.js';
import { interception, type InterceptPlan } from './intercept.js';
import { opponentForecast } from './opponent.js';
import { reaction, walkUnder, type StepLog, type WalkPlan } from './walk-under.js';
import { EDGE_Z, southStep } from './arena-map.js';
import { pursuitController, type Pursuit } from './pursuit.js';
import { freezeDecision, type Freeze, type FreezeLog } from './freeze.js';
import { fieldController, type Field } from './field.js';
import { predictor, type Network, type Trial } from './forecast.js';
import { EAT_INTERVAL, type View } from './duel.js';

export const EDGE = EDGE_Z;
export const TWO_HAND = 1319;
export const SCIMITAR = 1333;
export const PRAYERS = [14, 10, 11, 9]; // melee protection, strength, reflexes, steel skin
export const TRI_PRAYERS = [...PRAYERS, 12, 13];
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
export type Intervention = 'style' | 'eat' | 'protect' | 'freeze' | 'dagger';
export type Tactic = Plan & {
    hybrid?: Hybrid;
    population?: PopulationPlan;
    rushRead?: RushRead;
    chase?: Chase;
    offense?: Offense;
    intercept?: InterceptPlan;
    interventions?: Intervention[];
    network?: Network;
    trial?: Trial;
    field?: Field;
    freeze?: Freeze;
    walkUnder?: WalkPlan;
    reacquire?: number;
    // Retreat stress fixture only. React to the same visible spot animation as Lite.
    retreatOnBind?: boolean;
    confirmProtection?: boolean;
    pursuit?: Pursuit & { safety: number };
    tri?: TriPlan;
    tickRows?: TickRow[];
    openingAgainst?: { weapon: number; plan: Plan };
};
export type Mobile = [Tactic, Tactic];
export type Position = {
    // Optional model observations. Legacy matches use their original defaults.
    duelFloor?: number;
    supplies?: { healing: number; target: number };
    weaponDelay?: number;
    // A translated kit exposes the legal hold and the Arena clock, never a hidden server timer.
    freezeLeft?: number;
    binding?: { component?: number };
    signals?: { impact?: number; animation?: number; foeAnimation?: number; castEffect?: number };
    breakContact?: boolean;
    foeX?: number;
    foeZ?: number;
    // Sum of new splats on the target. Zero is a splash, undefined means no update.
    targetDamage?: number;
    impact?: boolean;
    iceImpact?: number;
    iceCaught?: number;
    caught?: boolean;
    shoved?: boolean;
    staffSwing?: boolean;
    swing?: 4151 | 811;
    incoming?: boolean;
    elementalCast?: boolean;
    pack?: number[][];
    overhead?: number;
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
    | { rapid: 1771 | 1756 | 4453 }
    | { charge: true }
    | { cast: number; component: number }
    | { attack: number }
    | { eat: number; id?: number }
    | { walk: [number, number]; via?: [number, number] }
    | { special: true; cleave?: true }
    | { pray: number }
    | { remove: number; slot: number }
    | { equip: number; slot: number }
    | null;
export type MobileView = View & Position & { lastSelectedMeal?: number };
export function result(views: (View | MobileView)[]) {
    if (views.some(v => v.dead)) return 'ko';
    if (views.some(v => 'z' in v && Number(v.z) < EDGE)) return 'exit';
    if (views.some(v => 'breakContact' in v && v.breakContact && v.foe.distance >= 12)) return 'draw';
    return null;
}
// Match Lite's walk packets even on the long route around the lava.
function exitStep(v: MobileView): MobileAction {
    if (v.duelFloor !== undefined) return null;
    if (v.breakContact) return { walk: southStep(v.x, v.z) };
    return { walk: [v.x, EDGE - 1] };
}
export function hasLead(v: View) {
    return v.foe.hp !== null && v.hp >= v.foe.hp;
}
export function tactics(plan: Tactic, side: number, log?: FreezeLog, step?: StepLog) {
    if (plan.hybrid && (plan.field || !plan.freeze || !plan.walkUnder || plan.offense !== 'feint' || !plan.network))
        throw Error('Hybrid requires a feint policy and one Tactical opening');
    if (plan.population && (!plan.tri || !plan.tickRows || !plan.hybrid || plan.hybrid.pivot || plan.rushRead?.recheck))
        throw Error('Population requires an unmodified tribrid opening');
    const pivot = plan.hybrid?.pivot;
    if (pivot && (!plan.tri || !plan.tickRows || plan.freeze?.deathmatch || plan.hybrid?.pressure !== 'rush' ||
        !Number.isInteger(pivot.tick) || pivot.tick < 4))
        throw Error('Pivot requires a completed Rush opening in escape');
    if (pivot?.second && (!Number.isInteger(pivot.second.tick) || pivot.second.tick <= Math.max(5, pivot.tick)))
        throw Error('Second change must follow the visible cue');
    if (plan.rushRead && (!plan.tri || !plan.tickRows || plan.hybrid?.pressure !== 'guard' ||
        !plan.freeze || 'probe' in plan.freeze || plan.freeze.deathmatch || plan.rushRead.freeze.deathmatch ||
        plan.freeze.queue !== plan.rushRead.freeze.queue))
        throw Error('Rush read requires compatible escape policies');
    if (plan.pursuit && (!plan.freeze || !plan.network)) throw Error('Pursuit requires freeze and Q policies');
    if (plan.freeze && plan.field) throw Error('Conflicting freeze policies');
    if (plan.chase && (!plan.tri || !plan.tickRows || !plan.hybrid || !plan.freeze || plan.freeze.deathmatch))
        throw Error('Chase requires a tribrid Escape opening');
    if (plan.tri && plan.tickRows) {
        const decide = tribrid(
            plan.tri,
            plan.tickRows,
            plan.network,
            plan.trial,
            plan.field,
            plan.freeze && freezeDecision(plan.freeze, log),
            plan.pursuit && pursuitController(plan.pursuit, log),
            plan.walkUnder && walkUnder(plan.walkUnder, step),
            plan.reacquire === undefined ? undefined : reaction(plan.reacquire, step),
            step,
            plan.interventions,
            plan.intercept,
            plan.retreatOnBind,
            plan.offense,
            plan.confirmProtection,
            plan.hybrid,
            plan.rushRead && rushRead(plan.rushRead, step),
            plan.population && population(plan.population, step)
        );
        return plan.chase ? hunter(plan.chase, decide) : decide;
    }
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
        if (v.dead || v.z < (v.duelFloor ?? EDGE)) return null;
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
            return exitStep(v);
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
        if (v.dead || v.z < (v.duelFloor ?? EDGE)) return null;
        const near = v.foe.hp !== null && v.foe.hp <= 25;
        if (!v.food.length && ahead === undefined) ahead = hasLead(v);
        const flee = ahead && plan.ahead ? plan.ahead[near ? 1 : 0] : near ? (plan.close ?? plan.flee) : plan.flee;
        if (!v.food.length && v.hp <= flee) escaping = true;
        if (escaping) {
            if (tick < retry) return null;
            retry = tick + 5;
            return exitStep(v);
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
        if (!tick && plan.advance) return { walk: [v.x + (side === 0 ? 1 : -1), v.z] };
        const prayer = plan.prayers.find(p => !v.active.includes(p));
        if (prayer !== undefined && v.points > 0) {
            resume = true;
            return { pray: prayer };
        }
        if (
            started &&
            switched < 0 &&
            v.foe.hp !== null &&
            v.foe.hp <= plan.finish &&
            v.spare > 0 &&
            v.weapon === primary
        ) {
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

// 0 melee, 1 darts, 2 Flames of Zamorak. Style commitments last through
// the switch so two reacting players cannot cancel each other's attacks.
type TriPlan = { order: number[]; dwell: number; robes: number; finish: number; chase: number };
function tribrid(
    plan: TriPlan,
    rows: TickRow[],
    network?: Network,
    trial?: Trial,
    field?: Field,
    interrupt?: ReturnType<typeof freezeDecision>,
    pursuit?: ReturnType<typeof pursuitController>,
    footwork?: ReturnType<typeof walkUnder>,
    delayed?: ReturnType<typeof reaction>,
    step?: StepLog,
    interventions?: Intervention[],
    intercept?: InterceptPlan,
    retreatOnBind = false,
    attackPlan?: Offense,
    confirmProtection = false,
    hybrid?: Hybrid,
    read?: ReturnType<typeof rushRead>,
    league?: ReturnType<typeof population>
) {
    const openingAttack = attackPlan && offense(attackPlan);
    const pivot = hybrid?.pivot;
    const follow = pivot && pivot.attack !== 'network' ? offense(pivot.attack) : undefined;
    const second = pivot?.second && offense(pivot.second.attack);
    const inSecond = pivot?.second && secondPhase(pivot.second, step);
    let previousProtection = -1, protectionAt = -2;
    const switchStyle = hybrid && readRival(hybrid, step);
    const advance = hybrid?.pressure && castPressure();
    const tempo = hybrid?.timing && timing(hybrid.timing);
    const opening = field ?? hybrid?.opening;
    const movement = opening && fieldController(opening);
    const predict = network && predictor(network, trial);
    const profile = network?.opponent && opponentForecast(network.opponent);
    if (intercept && (!profile || !interrupt)) throw Error('Interception requires forecasts and Entangle');
    const early = intercept && interception(intercept, step);
    const use = (name: Intervention) => interventions === undefined || interventions.includes(name);
    let option = -1;
    tickController(rows); // validate the inherited food, burst and escape policy
    if (
        plan.order.slice().sort().join() !== '0,1,2' ||
        !Number.isInteger(plan.dwell) ||
        plan.dwell < 3 ||
        plan.dwell > 30 ||
        ![0, 1, 2].includes(plan.robes) ||
        ![0, 1].includes(plan.chase) ||
        !Number.isInteger(plan.finish) ||
        plan.finish < 0 ||
        plan.finish > 99
    )
        throw Error('Invalid tribrid policy');
    let style = -1,
        rotate = 0,
        until = -1,
        eat = 0,
        priorEnergy = 0,
        escape = false,
        retry = 0;
    let resume = true,
        nextCast = 0,
        lastPrayer = -3;
    let pendingAir = 0,
        hold = 0,
        charged = false;
    let lastHp = 99,
        waitForDeath = -1;
    return (tick: number, input: View): MobileAction => {
        const v = input as MobileView;
        if (v.dead || v.z < (v.duelFloor ?? EDGE)) return null;
        if (!v.pack || !v.worn || v.overhead === undefined || v.energy === undefined || v.armed === undefined)
            throw Error('Missing tribrid observation');
        // Both policies share food, prayer, escape, casts and the Q predictor.
        // Keep observers current even while their actions are disabled.
        league?.observe(tick, v);
        const rush = read?.(tick, v);
        const reply = read?.reply(tick);
        const changed = pivot && tick >= pivot.tick;
        const again = inSecond?.(tick, v);
        if (changed && step) step.pivotTick ??= tick;
        const attacks = again ? second : changed ? follow : openingAttack;
        const pressure = changed ? 'guard' : rush ? 'rush' : hybrid?.pressure;
        const response = tempo?.observe(tick, v);
        const tactical = switchStyle && !switchStyle(tick, v, interrupt?.reserved(tick, v), tempo?.pressure(tick, v));
        const close = advance && advance(tick, v, !tactical);
        if (!changed) openingAttack?.observe(tick, v);
        follow?.observe(tick, v);
        second?.observe(tick, v);
        interrupt?.observe?.(tick, v);
        early?.observe(tick, v);
        const risk = profile?.(tick, v);
        footwork?.observe(tick, v, risk?.retreat);
        const waiting = delayed?.(tick, v);
        const rooted = (!hybrid || tactical) && movement?.observe(tick, v);
        const forecast = predict?.(tick, v, use('style') ? risk?.prayer : undefined);
        if (pursuit?.observe(tick, v)) {
            style = -1;
            resume = true;
            pendingAir = 0;
        }
        // A lethal hit coinciding with a regen tick can show 1 HP until
        // the delayed death animation. Avoid issuing inputs while it resolves.
        if (v.hp === 1 && v.hits.some(h => h.type === 'damage_taken' && h.damage >= lastHp)) waitForDeath = tick + 3;
        lastHp = v.hp;
        if (v.hp === 1 && tick < waitForDeath) return null;
        const item = (id: number) => v.pack!.find(x => x[1] === id);
        const enough = (id: number, n: number) => (item(id)?.[2] ?? 0) >= n;
        const hp = v.foe.hp ?? 100;
        const [burst, meal, retreat, strength] = rows[hp > 75 ? 0 : hp > 55 ? 1 : hp > 40 ? 2 : hp > 25 ? 3 : 4];
        const busy = v.energy < priorEnergy;
        priorEnergy = v.energy;
        if (busy) return null;
        if ((retreatOnBind && v.caught) || (!v.food.length && v.hp <= retreat)) escape = true;
        if (escape && !rooted) {
            if (step) step.retreatTick ??= tick;
            if (tick < retry) return null;
            retry = tick + 5;
            return exitStep(v);
        }
        // The experimental forecast network is opt-in. Keep the normal
        // action order and only advance an existing meal under burst risk.
        const extra = risk && use('eat') && risk.special >= 0.4 && risk.hit >= 0.3 ? 8 : 0;
        const nextMeal = v.lastSelectedMeal === undefined ? eat : v.lastSelectedMeal + EAT_INTERVAL;
        if (v.hp <= meal + extra && v.food.length && tick >= nextMeal) {
            if (step && v.hp > meal) step.earlyMeals = (step.earlyMeals ?? 0) + 1;
            eat = tick + EAT_INTERVAL;
            resume = true;
            return { eat: v.food[0] };
        }
        if (pendingAir && !enough(556, pendingAir)) {
            pendingAir = 0;
            nextCast = tick + 4;
            hold = forecast ? tick + 2 : tick;
        }
        const foe = v.foe.weapon;
        const guard = !tactical && pressure === 'guard' && v.foe.distance <= 1
            && (foe === 4151 || foe === 811 || foe === 1231);
        const protect = reply?.protect ?? response ?? (guard ? 14 :
            risk && use('protect') && risk.special >= 0.6
                ? 14
                : (forecast?.protect ?? (foe === 2417 ? 12 : foe === 811 || foe === 861 ? 13 : 14)));
        // Rival stress test. Require the same recommendation on consecutive
        // visible frames before replacing an existing protection prayer.
        const confirmed = !!rush || (!changed && !confirmProtection) || !v.active.some(p => p >= 12 && p <= 14)
            || (previousProtection === protect && protectionAt === tick - 1);
        previousProtection = protect;
        protectionAt = tick;
        if (confirmed && v.points && !v.active.includes(protect) && tick >= lastPrayer + 3) {
            if (step && risk && protect !== forecast?.protect) step.specialPrayers = (step.specialPrayers ?? 0) + 1;
            lastPrayer = tick;
            resume = true;
            return { pray: protect };
        }
        const action = !tactical && footwork ? footwork.act(tick, v) : movement?.act(tick, v, changed ? 'kite' : rush ? 'catch' : undefined);
        if (action !== undefined) {
            style = -1;
            resume = true;
            pendingAir = 0;
            if (waiting && action && 'cast' in action) return null;
            return action;
        }
        if (!charged && enough(554, 3) && enough(565, 3) && enough(556, 3)) {
            charged = true;
            return { charge: true };
        }
        const approach = !tactical && !waiting && risk ? early?.choose(tick, v, risk.retreat, risk.meal) : undefined;
        const chasing = approach === 'chase';
        const stop =
            tactical || waiting || chasing
                ? undefined
                : interrupt?.(tick, v, use('freeze') ? risk?.retreat : undefined, approach === 'bind', rush);
        if (stop !== undefined) {
            early?.finish();
            style = -1;
            resume = true;
            pendingAir = 0;
            return stop;
        }
        if (attacks && !waiting && (!tactical || league)) {
            const option = league?.decide(tick, v);
            const rushMelee = pressure === 'rush' && v.foe.distance <= 3 && !reply?.attack;
            const pick = option
                ? attacks.act(tick, v, false, option, league?.committed())
                : tactical ? undefined : attacks.act(tick, v, chasing || !!close || rushMelee, reply?.attack, read?.committed());
            if (pick !== undefined) {
                style = -1;
                resume = true;
                pendingAir = 0;
                const sent = tempo ? tempo.dispatch(tick, v, pick) : pick;
                league?.dispatch(sent, v);
                if (reply) read?.hold?.dispatch(sent, v, !!reply.attack);
                return sent;
            }
        }
        const usable = [true, v.weapon === 811 || enough(811, 1), enough(554, 4) && enough(565, 2) && enough(556, 1)];
        const blocked = (s: number) => !!(v.overhead! & (8 << s));
        const closing = hp <= plan.finish && v.foe.distance <= 1 && !blocked(0) && v.energy >= 25;
        if (forecast) {
            if (style < 0 || !usable[style] || (chasing && style !== 0) || (until >= 0 && tick >= hold)) {
                option = chasing ? (closing ? 3 : 0) : (pursuit?.choose(tick, v, usable) ?? forecast.choose(usable));
                if (risk && use('dagger') && risk.meal >= 0.45 && closing && risk.prayer[1] < 0.3 && option !== 3) {
                    if (step) step.mealBursts = (step.mealBursts ?? 0) + 1;
                    option = 3;
                }
                style = option === 3 ? 0 : option;
                pendingAir = 0;
                until = -1;
                resume = true;
            }
        } else if (
            style < 0 ||
            !usable[style] ||
            (until >= 0 && tick >= hold && (tick >= until || blocked(style) || (closing && style !== 0)))
        ) {
            const prefer = plan.order.slice(rotate).concat(plan.order.slice(0, rotate));
            const choices = prefer.filter(s => usable[s] && !blocked(s));
            style = closing ? 0 : (choices.find(s => s || plan.chase || v.foe.distance <= 1) ?? choices[0] ?? 0);
            pendingAir = 0;
            rotate = (plan.order.indexOf(style) + 1) % 3;
            until = -1;
            resume = true;
        }
        const spec =
            !style &&
            v.energy >= 25 &&
            (forecast ? option === 3 : closing || burst === 2 || (burst === 1 && v.hp >= hp));
        const weapon = style === 2 ? 2417 : style === 1 ? 811 : spec ? 1231 : 4151;
        for (const [slot, id] of [
            [4, style === 2 && plan.robes ? 4091 : 2503],
            [7, style === 2 && plan.robes === 2 ? 4093 : 4087],
            [3, weapon]
        ]) {
            const swap = item(id);
            if (v.worn[slot] !== id && swap) {
                resume = true;
                return { equip: id, slot: swap[0] };
            }
        }
        if (spec && !v.armed) {
            resume = true;
            return { special: true };
        }
        if (waiting) return null;
        if (style === 2) {
            if (tick < nextCast) return null;
            pendingAir = item(556)![2];
            nextCast = tick + 2;
            if (until < 0) hold = tick + 6;
            if (until < 0) until = tick + plan.dwell;
            pursuit?.attack(tick);
            return { cast: v.foe.index, component: 1192 };
        }
        if (resume || (!style && v.foe.distance !== 1)) {
            resume = false;
            if (until < 0) {
                until = tick + plan.dwell;
                hold = tick + (forecast ? (style === 1 ? 3 : 4) : style === 1 ? 3 : 2);
            }
            pursuit?.attack(tick);
            return { attack: v.foe.index };
        }
        if (!style && v.points && strength && !v.active.includes(10)) {
            resume = true;
            return { pray: 10 };
        }
        return null;
    };
}
