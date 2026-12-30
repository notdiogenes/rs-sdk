import { combatSession } from './combat-session.js';
import efficiency from './efficiency-options.js';
import { items, spells } from './combat-items.js';
import { attackCue, equippedCue, weaponStyle } from './combat-read.js';
import { dagger, supplies } from './combat-loadout.js';
import { rapidButton } from './combat-efficiency.js';
import { iceEffect } from './ice-effects.js';
import { food } from './assistant.js';
import type { CombatFrame, Terrain } from './full-combat.js';
import type { MobileAction } from './tactics.js';
import type { DuelFactory, DuelResult, Snapshot } from './duel-port.js';

// The six rectangles in game_duelarena/configs/duelarena.dbrow, on plane zero.
export function ringAt(x: number, z: number) {
    for (const minX of [3333, 3364])
        for (const minZ of [3206, 3225, 3244]) {
            const inside = (a: number, b: number) =>
                Number.isInteger(a) && Number.isInteger(b) && a >= minX && a <= minX + 24 && b >= minZ && b <= minZ + 14;
            if (inside(x, z)) return { minZ, inside };
        }
}

export function duelLimits(bits: number) {
    const on = (i: number) => !!(bits & (1 << i));
    return {
        noMovement: on(1),
        noRanged: on(4),
        noMelee: on(5),
        noMagic: on(6),
        noFood: on(8),
        noPrayer: on(9),
        noSpecial: on(13),
        noWeapons: on(2),
        noArmour: on(3),
        fun: on(12)
    };
}

type Order = NonNullable<MobileAction>;
const prayers = ['strength', 'attack', 'protect magic', 'protect missiles', 'protect melee'];
const name = (n: number) => prayers[n - 10] ?? 'prayer ' + n;

function describe(a: Order) {
    if ('pray' in a) return name(a.pray);
    if ('walk' in a) return 'move to ' + a.walk.join(', ');
    if ('equip' in a) return 'equip #' + a.equip;
    if ('eat' in a) return 'eat #' + a.id;
    if ('cast' in a) return 'cast ' + (spells.find(s => s.component === a.component)?.name ?? a.component);
    if ('rapid' in a) return 'Rapid';
    if ('special' in a) return 'special attack';
    if ('attack' in a) return 'attack';
    return 'charge';
}

export const duelCombat: DuelFactory = (game, model, start) => {
    let actor: ReturnType<typeof combatSession> | undefined;
    let arena: ReturnType<typeof ringAt>;
    let bound: Snapshot['duel'] = start.duel;
    let bits: number | undefined;
    let selfSlot: number | undefined;
    let cycles = start.cycles.slice(),
        other = start.combat?.foeCycles.slice() ?? [];
    let stopped = false,
        tick = 0;
    const map: Terrain = {
        walk: (_, x, z, X, Z) => !!arena?.inside(X, Z) && !!game.pvpLine?.(false, x, z, X, Z),
        sight: (_, x, z, X, Z) => !!arena?.inside(X, Z) && !!game.pvpLine?.(true, x, z, X, Z)
    };
    function stop() {
        stopped = true;
        actor?.stop();
    }
    function authorized(v: Snapshot | null) {
        const c = v?.combat,
            ring = v?.duel;
        return (
            !stopped &&
            game.ingame &&
            !!v &&
            !!c &&
            !!ring?.started &&
            !v.blocked &&
            !v.npc &&
            c.level === 0 &&
            c.selfSlot === selfSlot &&
            c.rules === bits &&
            v.hp > 0 &&
            c.animation !== 836 &&
            c.foeHp !== 0 &&
            ring.slot === bound?.slot &&
            ring.opponent === bound.opponent &&
            v.visible.has(ring.opponent) &&
            !!v.nearby?.some(p => p.key === ring.opponent) &&
            v.threats.length <= 1 &&
            v.threats.every(p => p.key === ring.opponent) &&
            arena?.inside(c.x, c.z) &&
            arena.inside(c.foeX, c.foeZ)
        );
    }

    function step(v: Snapshot): DuelResult {
        const c = v.combat,
            ring = v.duel;
        const before = cycles;
        cycles = v.cycles.slice();
        const prior = other;
        other = c?.foeCycles.slice() ?? [];
        if (stopped || !game.ingame || v.hp <= 0) return { off: 'Stopped' };
        if (bound && (!ring || ring.slot !== bound.slot || (bound.started && !ring.started))) return { off: 'Duel ended' };
        if (!ring) return { status: 'Full Combat · waiting for a duel' };
        if (bound?.opponent && bound.opponent !== ring.opponent) return { off: 'Duel opponent lost or changed' };
        bound = ring;
        if (!ring.started) return { status: 'Full Combat · waiting for FIGHT!' };
        if (!ring.opponent && !actor) return { status: 'Full Combat · waiting for marked opponent' };
        const foe = v.nearby?.find(p => p.key === ring.opponent);
        if (
            !c ||
            !foe ||
            !ring.opponent.startsWith(ring.slot + '/') ||
            ring.slot === c.selfSlot ||
            !Number.isInteger(ring.slot) ||
            ring.slot < 0 ||
            ring.slot >= 2047 ||
            !Number.isInteger(c.rules) ||
            c.rules < 0 ||
            c.rules >= 1 << 14 ||
            c.worn.length < 14 ||
            c.worn[3] !== v.weapon
        )
            return { off: 'Incomplete duel information' };
        arena ??= ringAt(c.x, c.z);
        bits ??= c.rules;
        selfSlot ??= c.selfSlot;
        if (!arena || !authorized(v)) return { off: 'Duel interrupted or target uncertain' };
        if (v.autoSpell) return { off: 'Turn off autocast for Full Combat' };
        const limits = duelLimits(bits);
        if (limits.fun) return { off: 'Fun weapons duel unsupported' };
        const rules = { ...limits, noPrayer: limits.noPrayer || ring.noPrayer, noFood: limits.noFood || ring.noFood };
        const canWear = (id: number) => {
            const item = items[id];
            if (!item) return false;
            if (item[0] === 3) {
                const skill = weaponStyle(id) === 'ranged' ? 4 : weaponStyle(id) === 'magic' ? 6 : 0;
                return !limits.noWeapons && (c.base[skill] ?? 0) >= item[4];
            }
            return !limits.noArmour && (item[0] === 4 || item[0] === 7) && (c.base[1] ?? 0) >= item[4];
        };
        actor ??= combatSession({
            mode: 'deathmatch',
            efficiency: efficiency.deathmatch,
            escapeModel: model,
            seat: c.selfSlot < ring.slot ? 0 : 1,
            opponent: ring.slot,
            opponentKey: ring.opponent,
            duel: arena,
            map
        });
        const hits: CombatFrame['hits'] = [];
        for (const [i, cycle] of cycles.entries()) {
            if (cycle > (before[i] ?? 0) && (v.types[i] === 0 || v.types[i] === 1))
                hits.push({ type: 'damage_taken', damage: c.damage[i] ?? 0 });
        }
        let targetDamage: number | undefined;
        for (const [i, cycle] of other.entries()) {
            if (prior[i] !== undefined && cycle > prior[i]!) {
                const damage = c.foeDamage[i] ?? 0;
                hits.push({ type: 'damage_dealt', damage });
                targetDamage = (targetDamage ?? 0) + damage;
            }
        }
        const distance = Math.max(Math.abs(c.x - c.foeX), Math.abs(c.z - c.foeZ));
        const spare = v.pack.find(([, id]) => id === 2415) ?? v.pack.find(([, id]) => items[id]?.[0] === 3);
        const animation = c.animation,
            impact = c.impact;
        const frame: CombatFrame = {
            authorized: true,
            rules,
            canWear,
            allowArea: false,
            dead: false,
            hp: v.hp,
            maxHp: v.maxHp,
            points: v.prayer,
            prayerLevel: v.basePrayer,
            active: v.active,
            ancient: v.ancient,
            magic: v.magic,
            rapid: c.rapid,
            armed: v.special,
            energy: c.energy,
            x: c.x,
            z: c.z,
            foeX: c.foeX,
            foeZ: c.foeZ,
            pack: v.pack,
            worn: c.worn,
            weapon: v.weapon,
            food: v.pack.filter(([, id]) => food.has(id)).map(([slot]) => slot),
            spare: spare?.[1] ?? -1,
            slot: spare?.[0] ?? -1,
            shield: c.worn[5],
            shieldSlot: -1,
            foe: { index: ring.slot, weapon: foe.weapon, distance, hp: c.foeHp, maxHp: c.foeMax },
            hits,
            targetDamage,
            overhead: foe.overhead,
            signals: { animation, foeAnimation: foe.animation, castEffect: foe.castEffect },
            iceCaught: iceEffect(impact ?? -1),
            iceImpact: iceEffect(foe.castEffect ?? -1),
            caught: impact === 179 || !!iceEffect(impact ?? -1),
            impact: foe.castEffect === 179,
            swing: animation === 1658 ? 4151 : animation === 929 ? 811 : undefined,
            staffSwing: animation === 401,
            incoming: foe.animation === 710 || foe.animation === 1161,
            elementalCast: [711, 727, 1162, 1167].includes(foe.animation ?? -1)
        };
        const orders = actor.step(tick++, frame, { ...v, nearby: v.nearby! });
        if (actor.stopped) return { off: 'Duel interrupted' };
        const evidence = attackCue(foe) ?? equippedCue(foe);
        const style = evidence ? evidence.style + ' (' + evidence.source + ')' : 'unknown';
        if (actor.contact < 0) return { status: 'Full Combat · waiting for incoming hit', decision: 'Opponent · ' + style };

        // Equipment requests and the hit share one client tick. The server
        // confirms equipment on a later frame. Abort a failed prerequisite.
        let weapon = v.weapon;
        let prayer = rules.noPrayer
            ? 'No prayer'
            : v.prayer <= 0
              ? 'Out of prayer'
              : v.active
                    .filter(n => n >= 12)
                    .map(name)
                    .join(', ') || 'No protection';
        const send = (a: Order) => {
            const now = game.pvpFrame();
            if (
                !now ||
                !authorized(now) ||
                now.weapon !== v.weapon ||
                now.autoSpell ||
                now.combat?.foeX !== c.foeX ||
                now.combat.foeZ !== c.foeZ
            )
                return false;
            const has = (slot: number, id: number) => now.pack.some(([s, item, n]) => s === slot && item === id && n > 0);
            if ('pray' in a) {
                if (rules.noPrayer || now.prayer <= 0 || a.pray < 0 || a.pray > 14) return false;
                const ok = game.clickComponent(5609 + a.pray);
                if (a.pray >= 12) prayer = (ok ? 'Requested ' : 'Blocked ') + name(a.pray);
                return ok;
            }
            if ('walk' in a) return !rules.noMovement && map.walk(0, c.x, c.z, ...a.walk) && game.walkTo(...a.walk, true).moved;
            if ('eat' in a) {
                const id = a.id ?? 385;
                return !rules.noFood && food.has(id) && has(a.eat, id) && game.useInventoryItem(a.eat, 1);
            }
            if ('equip' in a) {
                if (!canWear(a.equip) || !has(a.slot, a.equip) || !game.useInventoryItem(a.slot, 2)) return false;
                if (items[a.equip]?.[0] === 3) weapon = a.equip;
                return true;
            }
            if ('special' in a)
                return (
                    !rules.noSpecial &&
                    !rules.noMelee &&
                    dagger(now.weapon) &&
                    c.energy >= 25 &&
                    !!game.setSpecialAttack?.(true).success
                );
            if ('rapid' in a) return !rules.noRanged && a.rapid === rapidButton(now.weapon) && game.clickComponent(a.rapid);
            if ('cast' in a) {
                if (
                    now.combat?.magicTab !== (now.ancient ? 12855 : 1151) ||
                    now.ancient !== v.ancient ||
                    rules.noMagic ||
                    a.cast !== ring.slot ||
                    distance > 9 ||
                    !map.sight(0, c.x, c.z, c.foeX, c.foeZ)
                )
                    return false;
                const kit = supplies({ ...frame, pack: now.pack }, { ...frame, magic: now.magic });
                return (
                    kit.magic.some(m => m.spell.component === a.component) &&
                    !!game.spellOnPlayer?.(ring.slot, a.component, false).success
                );
            }
            if ('attack' in a) {
                const ranged = weaponStyle(weapon) === 'ranged';
                if (a.attack !== ring.slot || (ranged ? rules.noRanged : rules.noMelee) || (rules.noSpecial && now.special))
                    return false;
                const reach = ranged ? (items[weapon]?.[3] ?? 1) : 1;
                const approach = distance > reach || !map.sight(0, c.x, c.z, c.foeX, c.foeZ);
                if (rules.noMovement && approach) return false;
                return !!game.interactPlayer?.(ring.slot, 2, approach).success;
            }
            return false;
        };
        const log: string[] = [];
        for (const order of [...orders.extras, orders.primary]) {
            if (!order) continue;
            const ok = send(order);
            log.push(describe(order) + (ok ? '' : ' (blocked)'));
            if (!ok) break;
        }
        return {
            status: 'Full Combat · ' + ring.opponent.slice(ring.opponent.indexOf('/') + 1),
            decision: 'Opponent · ' + style + ' · ' + prayer,
            record: log.length ? tick + ' · Requested ' + log.join(', ') : undefined
        };
    }
    return { step, stop };
};
