import { locomotion, type Motion } from './v161.js';
import { tacticalHead, type Strategy } from './v16.js';
import cues from './combat-data.js';
import { loadoutManager } from './loadout.js';
import { guidedExecution, type Guidance, type Execution } from './guided-execution.js';
import { autonomous, type V15Audit } from './v15.js';
import { rapidButton, type Efficiency, type EfficiencyTable } from './combat-efficiency.js';
import { spacingTile } from './reversal.js';
import choices from './combat-options.js';
import { dagger, supplies, type Capabilities, type Option, type Table } from './combat-loadout.js';
import { items } from './combat-items.js';
import { weaponStyle, protection, type Style } from './combat-read.js';
import { food } from './assistant.js';
import { holdDuration } from './ice-effects.js';
import { holdClock } from './ice.js';
import { EDGE_Z } from './arena-map.js';

import { arenaOpponent } from './adaptive-opponent.js';
import { crossKit, PARAMETERS } from './cross-kit.js';
import { tide, TIDE_PARAMETERS, ADAPTIVE_PARAMETERS, DISTILL_PARAMETERS, STRIDE_PARAMETERS, UNIFIED_PARAMETERS } from './tide.js';
import trained from './reversal-model.js';
import type { MobileAction, MobileView, Tactic } from './tactics.js';
import type { Successor } from './successor.js';
import type { Line } from './cast-recovery.js';
import type { Kit } from './gear.js';

export type CombatMode = 'escape' | 'deathmatch';
export type Terrain = { walk: Line; sight: Line };
export type Orders = { extras: MobileAction[]; primary: MobileAction };
export type Decision = (tick: number, view: MobileView) => Orders;
export const emptyOrders = (): Orders => ({ extras: [], primary: null });

export type Backbone = Tactic & { adaptive: Successor };
function controller(mode: CombatMode, seat: number, map: Terrain, spell: 'barrage' | 'blitz' = 'barrage', base?: Backbone): Decision {
    const source = base ?? (trained[mode] as unknown as Backbone);
    const p = source.adaptive.pressure!;
    // Do not mutate the shared network or attach a previous map to a new fight.
    const pressure = { ...p, ice: { ...p.ice!, spell }, sight: map.sight, intercept: { ...p.intercept!, walkable: map.walk } };
    const plan = { ...source, adaptive: { ...source.adaptive, pressure } };
    const kit: Kit = {
        goondelf: true,
        deathmatch: mode === 'deathmatch',
        spare: base ? 4675 : 2415,
        worn: { 0: 4089, 1: 2412, 2: 1708, 3: 4151, 4: 2503, 5: 3842, 7: 2497, 9: 778, 10: 3105 }
    };
    const extras: MobileAction[] = [];
    const decide = arenaOpponent(plan, seat, kit, action => extras.push(action));
    return (t, v) => {
        extras.length = 0;
        const primary = decide(t, v);
        return { extras: extras.slice(), primary };
    };
}

export type CombatConfig = {
    mode: CombatMode;
    seat: 0 | 1;
    map: Terrain;
    opponent: number;
    duel?: { minZ: number; inside: (x: number, z: number) => boolean };
    // Optional override for Referee ablations. Fleet Desk can use the frozen default.
    policy?: Table | Option;
    efficiency?: EfficiencyTable;
    // Benchmark control for isolating translation loss on the trained equipment.
    forceTranslation?: boolean;
    loadout?: boolean;
    switches?: boolean;
    v16?: Strategy;
    motion?: Motion;
    weapons?: import("./weapon-plan.js").WeaponPlan;
    equipmentRetry?: import("./loadout.js").EquipmentRetry;
    selectOrder?: (view: CombatFrame, orders: Orders, config: CombatConfig) => Orders;
    traceGear?: (note: string) => void;
    guided?: Guidance;
    traceExecution?: (event: Execution, original: Orders, result: Orders) => void;
    backbone?: Backbone;
    weights?: number[];
    routeTrace?: number[][];
    v15?: number[];
    pursuit?: boolean;
    explore?: number;
    fork?: import('./v15-sequence.js').Fork;
    audit?: V15Audit;
    safety?: number;
};
export type CombatFrame = MobileView &
    Capabilities & {
        authorized: boolean;
    foeWorn?: number[];
        levels?: readonly number[];
        quest?: (id: number) => number | undefined;
        routeContact?: boolean;
        incomingStyle?: Style;
        // An observed swing or spell since the preceding decision, never a server timer.
        usedWeapon?: number;
        castObserved?: boolean;
    };

function matches(v: CombatFrame, staff: number) {
    const inventory = (id: number, n = 1) => v.pack!.some(s => s[1] === id && s[2] >= n);
    return (
        v.ancient &&
        v.magic >= (v.allowArea ? 94 : 82) &&
        v.maxHp === 99 &&
        v.prayerLevel >= 70 &&
        v.food.length === 2 &&
        v.food.every(slot => v.pack!.some(s => s[0] === slot && s[1] === 385)) &&
        [4089, 2412, 1708, 4151, 2503, 3842, -1, 2497, -1, 778, 3105].every((id, i) => id === -1 || v.worn![i] === id) &&
        [staff, 3387, 4093].every(id => inventory(id) && v.canWear(id)) &&
        inventory(560, v.allowArea ? 4 : 2) &&
        inventory(555, v.allowArea ? 6 : 3) &&
        inventory(565, 2)
    );
}

// The caller owns opponent attribution, permission and dispatch. Bind a fresh
// controller to one encounter and discard it on a stop or visibility gap.
export function fullCombat(config: CombatConfig) {
    if (config.v15 !== undefined) return autonomous(config, config.v15);
    const { map, duel, opponent, weights } = config;
    if (weights && (!config.backbone || ![PARAMETERS, TIDE_PARAMETERS, ADAPTIVE_PARAMETERS, DISTILL_PARAMETERS, STRIDE_PARAMETERS, UNIFIED_PARAMETERS].includes(weights.length) || !weights.every(Number.isFinite)))
        throw Error('Invalid cross-kit policy');
    // Only the distilled controller translates Arena freeze intent. Historical
    // checkpoints retain the interpretation they were evaluated with.
    const holds = weights?.length === DISTILL_PARAMETERS ? { self: holdClock(), target: holdClock() } : undefined;
    const move = config.motion && locomotion(config, config.motion);
    const tactical = config.v16 && tacticalHead(config, config.v16);
    const gear = config.loadout ? loadoutManager(config.traceGear, config.switches) : undefined;
    if (config.equipmentRetry) gear?.setRetries(config.equipmentRetry);
    if (config.weapons) gear?.setWeapons(config.weapons);
    const select = config.selectOrder;
    if (gear && select) {
        const plan = gear.plan;
        gear.plan = (t, v, orders, calibrated, cooldown) => plan(t, v, select(v, orders, config), calibrated, cooldown);
    }
    const execute = config.guided && holds && (config.duel || config.mode === 'deathmatch') ? guidedExecution(config, config.guided) : undefined;
    let selfLeft = 0;
    let model: Decision,
        area = false;
    let ready = 0,
        frozen = 0,
        nextEat = 0,
        nextBind = 0,
        last = -1;
    let selected: Option | undefined,
        calibrated = false,
        stopped = false;
    let remaining: number | undefined,
        retreat = false;
    let plan: Efficiency | undefined;
    let lastMelee = -Infinity;
    let opening: [number, number] | undefined;
    const lastRunes = new Map<number, number>();
    function step(t: number, v: CombatFrame): Orders {
        if (
            stopped ||
            !v.authorized ||
            v.dead ||
            v.hp <= 0 ||
            !Number.isInteger(opponent) ||
            opponent < 0 ||
            v.foe.index !== opponent ||
            !v.worn ||
            !v.pack ||
            t <= last ||
            (last >= 0 && t !== last + 1) ||
            !Number.isInteger(v.foeX) ||
            !Number.isInteger(v.foeZ) ||
            (duel && (!duel.inside(v.x, v.z) || !duel.inside(v.foeX!, v.foeZ!)))
        ) {
            stopped = true;
            return emptyOrders();
        }
        const rules = v.rules;
        if (last < 0) {
            calibrated = !config.forceTranslation && !Object.values(rules).some(Boolean) && matches(v, config.backbone ? 4675 : 2415);
            area = v.allowArea;
            model = controller(duel ? 'deathmatch' : config.mode, config.seat, map, calibrated && !area ? 'blitz' : 'barrage', config.backbone);
        }
        last = t;
        if (calibrated) {
            if (Object.values(rules).some(Boolean) || (area && !v.allowArea) || !v.ancient) {
                stopped = true;
                return emptyOrders();
            }
            const orders = model(t, duel ? { ...v, duelFloor: duel.minZ, breakContact: false } : v);
            for (const a of [...orders.extras, orders.primary]) {
                if (!a) continue;
                if (
                    ('cast' in a && (a.cast !== opponent || a.component !== (area ? 12891 : 12871))) ||
                    ('attack' in a && a.attack !== opponent) ||
                    ('walk' in a && duel && !duel.inside(...a.walk))
                ) {
                    return emptyOrders();
                }
            }
            return weights?.length === PARAMETERS ? crossKit(config, v, orders, weights) : orders;
        }
        // Available stock and legal styles are recalculated after each frame.
        const kit = supplies(v, v);
        const ice = kit.magic.find(m => m.spell.freeze > 0);
        const policy = config.policy ?? choices[duel ? 'deathmatch' : config.mode];
        selected ??= typeof policy === 'string' ? policy : policy[kit.family];
        opening ??= [v.x, v.z];
        plan ??= config.efficiency?.[kit.family] ?? {};
        const gap = v.foe.distance,
            current = v.weapon ?? -1;
        const melee = kit.melee[0];
        const ranged = kit.ranged[0];
        const target = v.foe;
        if (holds) frozen = t + Math.max(0, selfLeft);
        else if (v.iceCaught) frozen = t + v.iceCaught - 1;
        else if (v.caught) frozen = t + (v.active.includes(12) ? 11 : 23);

        // One server action can appear in separate animation and inventory
        // frames. Attribute the spell animation to the cast, even when the
        // previous weapon is still visible. A late echo cannot restart it.
        const anim = v.signals?.animation ?? -1;
        const spellAnimation = config.switches && (cues.animations as Record<number, string>)[anim] === 'magic';
        const weapon = config.switches && anim === 1058 ? 1305 : v.usedWeapon ?? v.swing;
        const canStart = !config.switches || t >= ready;
        if (canStart && weapon !== undefined) {
            const rapid = v.rapid && weaponStyle(weapon) === 'ranged';
            ready = t + Math.max(0, (items[weapon]?.[2] ?? 4) - (rapid ? 2 : 1));
        }
        let cast = !!v.castObserved;
        for (const id of [558, 562, 560, 565, 561]) {
            const n = v.pack.find(s => s[1] === id)?.[2] ?? 0;
            if (n < (lastRunes.get(id) ?? 0)) cast = true;
            lastRunes.set(id, n);
        }
        if (canStart && (cast || spellAnimation)) ready = t + 4;
        if (v.iceImpact || v.impact) nextBind = t + (v.iceImpact ?? 24) + 5;
        // A visible health update supersedes the previous estimate. Do not
        // invent two sharks for an opponent whose backpack is unobserved.
        if (target.hp !== null && (v.targetDamage !== undefined || remaining === undefined)) remaining = target.hp;
        else remaining = Math.max(0, (remaining ?? target.maxHp ?? v.maxHp) - (v.targetDamage ?? 0));
        const reserve = remaining + (v.opponentHealing ?? 0);
        const input: MobileView = {
            ...v,
            binding: holds ? { component: ice?.spell.component } : undefined,
            food: kit.meals.map(m => m[0]),
            weaponDelay: Math.max(0, ready - t),
            supplies: { healing: kit.healing, target: reserve },
            duelFloor: duel?.minZ,
            breakContact: !duel && config.mode === 'escape'
        };
        const intent = model(t, input);
        const primary = intent.primary;
        const orders: Orders = emptyOrders();
        const add = (a: MobileAction) => {
            if (orders.extras.length >= 4) return false;
            orders.extras.push(a);
            return true;
        };

        if (!rules.noPrayer && v.points > 0) {
            const defense = intent.extras.find(a => a && 'pray' in a && a.pray >= 12);
            const style = v.incomingStyle ?? weaponStyle(target.weapon ?? -1);
            if (gap !== 1 || v.incomingStyle === 'magic' || v.incomingStyle === 'ranged') lastMelee = -Infinity;
            else if (v.incomingStyle === 'melee') lastMelee = t;
            const cover = plan.guard && gap === 1 && t - lastMelee <= 3 && style === 'magic';
            const pray = cover
                ? 14
                : v.incomingStyle
                  ? protection[v.incomingStyle]
                  : style === 'ranged'
                    ? 13
                    : defense && 'pray' in defense
                      ? defense.pray
                      : style
                        ? protection[style]
                        : gap > 1
                          ? 12
                          : 14;
            if (v.prayerLevel >= 37 + 3 * (pray - 12) && !v.active.includes(pray)) add({ pray });
            if (melee && v.prayerLevel >= 34 && v.points >= 8)
                for (const n of [10, 11]) if (!v.active.includes(n)) add({ pray: n });
        }
        const meal = kit.meals[0];
        const strikeFirst = plan.finish && t >= ready && v.hp > 34 && gap === 1;
        const need = Math.ceil(v.maxHp * (selected === 'burst' ? 0.38 : 0.52));
        if (
            meal &&
            !strikeFirst &&
            t >= nextEat &&
            v.hp < v.maxHp &&
            ((primary && 'eat' in primary) || (v.hp <= need && (v.maxHp - v.hp >= food.get(meal[1])! || v.hp <= need / 2)))
        ) {
            orders.primary = { eat: meal[0], id: meal[1] };
            nextEat = t + 3;
            return orders;
        }
        const walk = (x: number, z: number) => {
            if (
                rules.noMovement ||
                t < frozen ||
                (duel ? !duel.inside(x, z) : z < EDGE_Z && config.mode === 'deathmatch') ||
                !map.walk(0, v.x, v.z, x, z)
            )
                return false;
            orders.primary = { walk: [x, z] };
            return true;
        };
        if (!duel && config.mode === 'escape' && selected === 'control' && !rules.noMovement) {
            retreat ||= v.hp + kit.healing <= 65 && reserve > v.hp + kit.healing;
            if (retreat && walk(v.x, Math.max(EDGE_Z - 1, v.z - 6))) return orders;
        }
        const equip = (item: number) => {
            const s = v.pack!.find(x => x[1] === item);
            return !rules.noEquipment && !!s && v.canWear(item) && add({ equip: item, slot: s[0] });
        };
        if (!config.switches && plan.restore && t < ready && !rules.noEquipment && kit.magic.length) {
            for (const slot of [4, 7]) {
                const score = (id: number) => items[id]?.[8] ?? 0;
                const best = v.pack
                    .filter(x => items[x[1]]?.[0] === slot && v.canWear(x[1]))
                    .sort((a, b) => score(b[1]) - score(a[1]))[0];
                if (best && score(best[1]) > score(v.worn[slot])) equip(best[1]);
            }
        }
        const kite = plan.kite && t < ready && ((ranged && items[ranged][3] >= 2) || kit.magic.some(m => m.spell.hit > 0));
        const step = plan.step && !rules.noMelee && t === ready - 2 && v.overhead === 8;
        // A confirmed Arena hold can generate a walk-under during weapon cooldown.
        if (v.freezeLeft !== undefined && v.freezeLeft > 0 && primary && 'walk' in primary && walk(...primary.walk)) return orders;
        if (gap === 1 && (step || kite)) {
            const tile = spacingTile(input, map.walk, map.sight);
            // Do not kite indefinitely across the map or advance deeper
            // into the Wilderness. The opening tile is a visible local anchor.
            if (
                tile &&
                Math.max(Math.abs(tile[0] - opening[0]), Math.abs(tile[1] - opening[1])) <= 6 &&
                (duel || tile[1] <= opening[1]) &&
                walk(...tile)
            )
                return orders;
        }
        if (primary && 'walk' in primary && walk(...primary.walk)) return orders;
        if (gap < 1 || t < ready) return orders;

        const spells = kit.magic;
        // In a magic-only duel, a distant opponent cannot be approached via
        // a melee attack. Stop walking once a cast is in range.
        if (duel && gap > 9 && spells.length && !ranged && rules.noMelee) {
            const approach = (from: number, to: number) => from + Math.max(-4, Math.min(4, to - from));
            walk(approach(v.x, v.foeX!), approach(v.z, v.foeZ!));
            return orders;
        }
        const attack = spells.find(m => m.spell.hit > 0 && (m.spell.ancient || !m.spell.freeze));
        const requested = !!primary && 'cast' in primary;
        const available = v.freezeLeft !== undefined ? v.freezeLeft < -5 : nextBind <= t;
        // Honor the Arena's cast at any distance. Keep the alternate kit's
        // ranged fallback and the historical controller's cooldown policy.
        const bind = ice && (holds && requested || available && (gap > 1 || selected === 'control' || requested));
        const magic = gap <= 9 && map.sight(0, v.x, v.z, v.foeX!, v.foeZ!) ? (bind ? ice : attack) : undefined;
        const shot = ranged && gap <= Math.max(1, items[ranged][3]) && map.sight(0, v.x, v.z, v.foeX!, v.foeZ!);
        const atHand = gap === 1 && melee !== undefined;
        const overhead = v.overhead ?? 0;
        const cleave = config.switches && current === 1305 &&
            (overhead !== 8 || (v.freezeLeft ?? 0) > 0) && map.sight(0, v.x, v.z, v.foeX!, v.foeZ!);
        const spec = !rules.noSpecial && atHand && (v.energy ?? 0) >= 25 && (cleave ? 1305 : kit.melee.find(dagger));
        const wantsSpec = spec && (cleave ? !bind && !v.armed : selected === 'burst' || (target.hp ?? Infinity) <= 38);
        let style: Style;
        if (wantsSpec) style = 'melee';
        else if (plan.press && atHand && (!ice || !available || v.overhead === 32)) style = 'melee';
        else if (atHand && selected === 'contact' && overhead !== 8) style = 'melee';
        else if (magic && (bind || (selected === 'distance' && overhead !== 32))) style = 'magic';
        else if (shot && overhead !== 16 && (selected === 'distance' || !atHand || overhead === 8)) style = 'ranged';
        else if (magic && (!atHand || overhead === 8 || (primary && 'cast' in primary && overhead !== 32))) style = 'magic';
        else if (shot && !atHand) style = 'ranged';
        else if (!rules.noMelee && (melee || !ranged)) style = 'melee';
        else if (magic) style = 'magic';
        else if (ranged) style = 'ranged';
        else return orders;

        if (style === 'ranged' && !shot && rules.noMovement) return orders;
        if (v.armed && rules.noSpecial && style !== 'magic') return orders;
        if (style === 'melee' && gap > 1 && (rules.noMovement || t < frozen)) return orders;
        const id =
            style === 'magic'
                ? magic!.weapon
                : style === 'ranged'
                  ? ranged
                  : wantsSpec
                    ? spec
                    : (melee ?? kit.staff[0] ?? current);
        if (style === 'melee' && weaponStyle(id) === 'ranged') return orders;
        if (plan.rapid && id === current && style === 'ranged' && shot && v.rapid === false) {
            const button = rapidButton(current);
            if (button) add({ rapid: button });
        }
        if (id !== current && !equip(id)) return orders;
        if (wantsSpec && !v.armed && current === id) add(cleave ? { special: true, cleave: true } : { special: true });
        if (!config.switches && !rules.noEquipment) {
            const rank = (item: number) => {
                const stats = items[item];
                if (!stats) return 0;
                return style === 'magic' ? stats[6] : style === 'ranged' ? stats[7] : stats[5] + stats[8];
            };
            for (const slot of [4, 7]) {
                const best = v.pack
                    .filter(s => items[s[1]]?.[0] === slot && v.canWear(s[1]))
                    .sort((a, b) => rank(b[1]) - rank(a[1]))[0]?.[1];
                if (best && rank(best) > rank(v.worn[slot])) equip(best);
            }
        }
        orders.primary = style === 'magic' ? { cast: opponent, component: magic!.spell.component } : { attack: opponent };
        return weights?.length === PARAMETERS ? crossKit(config, v, orders, weights) : orders;
    }
    const adjust = weights && weights.length !== PARAMETERS ? tide(config, weights) : undefined;
    return {
        step(t: number, v: CombatFrame) {
            if (holds && !stopped && v.authorized && v.foe.index === opponent) {
                const incoming = holdDuration(v.signals?.impact, v.active.includes(12)) || v.iceCaught || (v.caught ? (v.active.includes(12) ? 12 : 24) : 0);
                const outgoing = holdDuration(v.signals?.castEffect, v.overhead === 32) || v.iceImpact || (v.impact ? (v.overhead === 32 ? 12 : 24) : 0);
                selfLeft = holds.self(t, v.x, v.z, incoming);
                const left = holds.target(t, v.foeX!, v.foeZ!, v.rules.noMovement ? 0 : outgoing);
                v = { ...v, freezeLeft: left, iceCaught: incoming, caught: !!incoming };
            }
            if (gear && v.worn && v.pack) v = gear.observe(t, v);
            const base = step(t, v);
            const result = !stopped && adjust ? adjust(t, v, base) : base;
            if (selfLeft > 0 && result.primary && 'walk' in result.primary) result.primary = null;
            if (execute && !calibrated && !stopped) {
                let event: Execution | undefined;
                const orders = execute(v, result, Math.max(0,ready-t), selfLeft > 0, e => { event = e; });
                if (event) config.traceExecution?.(event, result, orders);
                const strike = tactical ? tactical(v, orders) : orders;
                const choice = move ? move(v, strike, Math.max(0, ready - t), selfLeft > 0) : strike;
                return gear ? gear.plan(t, v, choice, calibrated, Math.max(0, ready - t)) : choice;
            }
            const strike = tactical && !stopped ? tactical(v, result) : result;
            const choice = move && !stopped ? move(v, strike, Math.max(0, ready - t), selfLeft > 0) : strike;
            return gear && !stopped ? gear.plan(t, v, choice, calibrated) : choice;
        },
        stop() {
            stopped = true;
        }
    };
}
