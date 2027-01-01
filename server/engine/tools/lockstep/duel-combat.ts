import { styles, type Sample, type Strategy } from './v16.js';
import { equipment } from './equipment-data.js';
import { denied } from './loadout.js';
import { EDGE_Z } from './arena-map.js';
import { combatSession } from './combat-session.js';
import efficiency from './efficiency-options.js';
import { items, spells } from './combat-items.js';
import { attackCue, equippedCue, weaponStyle } from './combat-read.js';
import cues from './combat-data.js';
import { dagger, supplies } from './combat-loadout.js';
import { rapidButton } from './combat-efficiency.js';
import { iceEffect } from './ice-effects.js';
import { food } from './assistant.js';
import type { Backbone, CombatFrame, CombatMode, Terrain } from './full-combat.js';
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
    if ('remove' in a) return 'remove #' + a.remove;
    if ('equip' in a) return 'equip #' + a.equip;
    if ('eat' in a) return 'eat #' + a.id;
    if ('cast' in a) return 'cast ' + (spells.find(s => s.component === a.component)?.name ?? a.component);
    if ('rapid' in a) return 'Rapid';
    if ('special' in a) return a.maul ? 'Quick Smash' : a.whip ? 'Energy Drain' : a.cleave ? 'Cleave' : 'special attack';
    if ('attack' in a) return 'attack';
    return 'charge';
}

type Candidate = (mode: CombatMode, safety: number) => { backbone: Backbone; weights: number[]; loadout?: boolean; switches?: boolean; v16?: Strategy; motion?: import('./v161.js').Motion; weapons?: import('./weapon-plan.js').WeaponPlan; equipmentRetry?: import('./loadout.js').EquipmentRetry; selectOrder?: import('./full-combat.js').CombatConfig['selectOrder']; guided?: import('./guided-execution.js').Guidance; allowRescue?: boolean } | { v15: number[]; pursuit?: boolean; explore?: number; fork?: import('./v15-sequence.js').Fork; audit?: import('./v15.js').V15Audit; allowRescue: false };

// A separate local entry point lets a frozen candidate exercise the same contact,
// rules and packet checks. Fleet Desk keeps the released controller by default.
export const duelCombat: DuelFactory = (...args) => createCombat(undefined, ...args);
// Resolve the venue when contact is established. Full Combat may arm before entering a ring.
export function candidateCombat(wilderness: Candidate, duel: Candidate = wilderness, pursuit?: Candidate): DuelFactory {
    return (...args) => createCombat({ wilderness, duel, pursuit }, ...args);
}
function createCombat(resolve: { wilderness: Candidate; duel: Candidate; pursuit?: Candidate } | undefined, ...[game, model, start, requested = 'escape', safety = 50, manualTarget = false]: Parameters<DuelFactory>): ReturnType<DuelFactory> {
    // The hunter has a Deathmatch objective. Only the Wilderness policy changes.
    const policy = requested === 'pursuit' ? 'deathmatch' : requested;
    const field = requested === 'pursuit' ? resolve?.pursuit : resolve?.wilderness;
    if (requested === 'pursuit' && !field) throw Error('Pursuit requires Frontier');
    let learnedRoutes = false;
    let recording = false;
    let loadout = false;
    let switches = false;
    let gear = '';
    let execution = '';
    let choice = '';
    let actor: ReturnType<typeof combatSession> | undefined;
    let arena: ReturnType<typeof ringAt>;
    let bound: Snapshot['duel'] = start.duel;
    let wild = manualTarget ? start.wilderness : undefined;
    let lastFace = start.selfFace ?? -1,
        surface = start.surface;
    let turned = -Infinity,
        lastHit = -Infinity,
        lastAttack = manualTarget ? 0 : -Infinity,
        confirmed = manualTarget;
    let bits: number | undefined;
    let selfSlot: number | undefined;
    let cycles = start.cycles.slice(),
        other = start.combat?.foeCycles.slice() ?? [];
    let stopped = false,
        tick = 0;
    const map: Terrain = {
        walk: (_, x, z, X, Z) => (wild ? Z >= EDGE_Z - 1 : !!arena?.inside(X, Z)) && !!game.pvpLine?.(false, x, z, X, Z),
        sight: (_, x, z, X, Z) => (wild ? Z >= EDGE_Z - 1 : !!arena?.inside(X, Z)) && !!game.pvpLine?.(true, x, z, X, Z)
    };
    function stop() {
        stopped = true;
        actor?.stop();
    }
    function mutual(v: Snapshot) {
        const w = v.wilderness;
        return !!w && v.selfFace === 32768 + w.slot && v.threats.some(p => p.key === w.opponent);
    }

    // Use the same checks when reading a frame and again before each command.
    function interruption(v: Snapshot | null): string | undefined {
        const c = v?.combat, target = bound ?? wild;
        if (!v || !c || !target) return 'Missing combat snapshot';
        if (stopped || !game.ingame) return 'Session stopped';
        if (v.blocked) return 'Interface blocked or combat unavailable';
        if (v.npc) return 'NPC targeting player';
        if (c.level !== 0 || c.selfSlot !== selfSlot || c.rules !== bits) return 'Plane, player slot or rules changed';
        if (v.hp <= 0 || c.animation === 836) return 'Player died';
        if (c.foeHp === 0) return 'Opponent died';
        if (wild) {
            const w = v.wilderness;
            if (v.duel || v.surface !== surface || !(v.surface || v.underground)) return 'Wilderness area changed';
            if (!v.native) return 'Auto Retaliate disabled';
            if (!w || w.slot !== wild.slot || w.opponent !== wild.opponent) return 'Opponent identity changed';
            if (w.presence !== wild.presence) return 'Opponent instance replaced';
            const contested = confirmed && v.threats.length > 1 && v.threats.some(p => p.key === w.opponent);
            if (!manualTarget && !contested && v.selfFace !== -1 && v.selfFace !== 32768 + w.slot)
                return 'Facing a different target';
            if (c.z < EDGE_Z || c.foeZ < EDGE_Z) return 'Outside Wilderness';
            if (Math.max(Math.abs(c.x - c.foeX), Math.abs(c.z - c.foeZ)) > 15) return 'Opponent out of range';
        } else if (!v.duel?.started || v.duel.slot !== bound?.slot || v.duel.opponent !== bound?.opponent ||
            !arena?.inside(c.x, c.z) || !arena.inside(c.foeX, c.foeZ)) return 'Duel opponent or arena changed';
        if (!v.visible.has(target.opponent) || !v.nearby?.some(p => p.key === target.opponent)) return 'Opponent no longer visible';
        if (!(wild && (confirmed || mutual(v))) &&
            (v.threats.length > 1 || v.threats.some(p => p.key !== target.opponent))) return 'Conflicting player targets';
    }

    function step(v: Snapshot): DuelResult {
        // A tentative watch can precede the first real exchange. Keep our hit baseline,
        // but never carry the other player's combat state into a new engagement.
        const facing = (v.selfFace ?? -1) - 32768;
        if (wild && !confirmed && actor && actor.contact < 0 && !v.duel && facing >= 0 && facing !== wild.slot &&
            v.threats.some(p => p.key.startsWith(facing + '/'))) {
            const next = game.pvpFrame(facing);
            if (next && mutual(next) && next.surface === surface && !next.duel && !next.blocked && !next.npc) {
                actor.stop();
                actor = undefined;
                wild = undefined;
                turned = lastHit = lastAttack = -Infinity;
                other = [];
                tick = 0;
                v = next;
            }
        }
        const c = v.combat,
            ring = v.duel;
        const before = cycles,
            priorFace = lastFace;
        lastFace = v.selfFace ?? -1;
        cycles = v.cycles.slice();
        const prior = other;
        other = c?.foeCycles.slice() ?? [];
        if (stopped || !game.ingame || v.hp <= 0)
            return { off: stopped ? 'Session stopped' : !game.ingame ? 'Disconnected' : 'Player died' };
        if (bound && (!ring || ring.slot !== bound.slot || (bound.started && !ring.started))) return { off: 'Duel ended' };
        const gone = !v.wilderness || c?.foeHp === 0 || (c && (c.foeZ < EDGE_Z ||
            Math.max(Math.abs(c.x - c.foeX), Math.abs(c.z - c.foeZ)) > 15));
        if (wild && gone) {
            const rearm = (!!v.wilderness || !v.visible.has(wild.opponent)) &&
                !ring && v.surface === surface && (surface || !!v.underground) &&
                v.native && !v.autoSpell && !v.blocked && !v.npc;
            const why = ring || v.surface !== surface || !(surface || v.underground) ? 'area changed' :
                !v.native ? 'Auto Retaliate disabled' : v.autoSpell ? 'autocast enabled' :
                v.blocked ? 'interface blocked' : v.npc ? 'NPC targeting player' :
                !v.wilderness ? (v.visible.has(wild.opponent) ? 'Attack unavailable' : 'opponent left view') :
                c?.foeHp === 0 ? 'opponent died' : c && c.foeZ < EDGE_Z ? 'opponent left Wilderness' : 'opponent out of range';
            return { off: 'Wilderness contact lost · ' + why + ' · check logout manually', rearm };
        }
        if (ring) {
            if (wild || (bound?.opponent && bound.opponent !== ring.opponent)) return { off: 'Duel opponent lost or changed' };
            bound = ring;
            if (!ring.started) return { status: 'Full Combat · waiting for FIGHT!' };
            if (!ring.opponent && !actor) return { status: 'Full Combat · waiting for marked opponent' };
        } else {
            if (!v.surface && !v.underground) return { status: 'Full Combat · waiting for Wilderness or a duel' };
            if (!v.native) return { off: 'Enable Auto Retaliate for Wilderness Full Combat' };
            if (v.autoSpell) return { off: 'Turn off autocast for Full Combat' };
            if (!wild) {
                const single = v.threats.length === 1 && v.wilderness?.opponent === v.threats[0].key;
                if (v.blocked || v.npc || !v.wilderness || !(single || mutual(v)) || !c || gone ||
                    (lastFace !== -1 && lastFace !== 32768 + v.wilderness.slot))
                    return { status: v.threats.length > 1 ? 'Full Combat · waiting for a matching target' :
                        'Full Combat · watching for a single attacker' };
                wild = v.wilderness;
                surface = v.surface;
            }
        }
        // A player looking at us without contact must not monopolize the next encounter.
        if (wild && !manualTarget && actor && actor.contact < 0 && v.threats.length === 1 &&
            v.threats[0].key !== wild.opponent) return { off: 'Attacker changed', rearm: true };
        const target = ring ?? wild!;
        const foe = v.nearby?.find(p => p.key === target.opponent);
        if (
            !c ||
            !foe ||
            !target.opponent.startsWith(target.slot + '/') ||
            target.slot === c.selfSlot ||
            !Number.isInteger(target.slot) ||
            target.slot < 0 ||
            target.slot >= 2047 ||
            !Number.isInteger(c.rules) ||
            c.rules < 0 ||
            c.rules >= 1 << 14 ||
            c.worn.length < 14 ||
            c.worn[3] !== v.weapon
        )
            return { off: 'Incomplete combat information' };
        if (ring) arena ??= ringAt(c.x, c.z);
        bits ??= c.rules;
        selfSlot ??= c.selfSlot;
        const issue = interruption(v);
        if (issue === 'Conflicting player targets' && wild) return { off: issue, rearm: true };
        if (issue) return { off: issue };
        if (v.autoSpell) return { off: 'Turn off autocast for Full Combat' };
        const limits = duelLimits(bits);
        if (limits.fun) return { off: 'Fun weapons duel unsupported' };
        const candidate = actor || !resolve ? undefined : wild ? field!(policy, safety) : resolve.duel('deathmatch', safety);
        if (candidate) switches = 'switches' in candidate && !!candidate.switches;
        if (candidate) loadout = 'loadout' in candidate && !!candidate.loadout;
        gear = '';
        const rules = { ...limits, noJewelry: loadout && !!(bits & (1 << 11)), noPrayer: limits.noPrayer || !!ring?.noPrayer, noFood: limits.noFood || !!ring?.noFood };
        const canWear = (id: number) => {
            if (loadout) return !denied(id, rules, c.base, c.quest, switches);
            const item = items[id];
            if (!item) return false;
            if (item[0] === 3) {
                const skill = weaponStyle(id) === 'ranged' ? 4 : weaponStyle(id) === 'magic' ? 6 : 0;
                return !limits.noWeapons && (c.base[skill] ?? 0) >= item[4];
            }
            return !limits.noArmour && (item[0] === 4 || item[0] === 7) && (c.base[1] ?? 0) >= item[4];
        };
        if (!actor) learnedRoutes = !!wild && policy === 'escape' && candidate?.allowRescue === false && surface;
        if (candidate) recording = 'guided' in candidate && !!candidate.guided;
        execution = '';
        choice = '';
        const motion = candidate && 'motion' in candidate ? candidate.motion : undefined;
        const student = candidate && 'v16' in candidate ? candidate.v16 : undefined;
        actor ??= combatSession({
            traceGear(note) { gear = note; },
            traceExecution(event, original) {
                const intent = [...original.extras, original.primary].map(a => a ? describe(a) : 'wait').join(', ');
                execution = 'intent ' + intent + ' · ' + event.reason + ' · cooldown ' + event.readyIn +
                    ' · hold ' + Math.max(0,event.left) + (event.opportunity ? ' · cast available' : '') +
                    (event.window ? ' · step available' : '');
            },
            ...candidate,
            ...(motion && !motion.record ? {
                motion: { ...motion, record(revised: boolean) {
                    choice = (motion.version ?? 'v16.1') + (revised ? ' changed movement' : ' retained movement');
                } }
            } : {}),
            ...(student && !student.record ? {
                v16: { ...student, record(s: Sample) {
                    choice = (motion ? 'v16.1 ' : 'v16 ') + styles[s.action] + ' · options ' + styles.filter((_, i) => s.mask & (1 << i)).join(', ');
                } }
            } : {}),
            safety,
            mode: wild ? policy : 'deathmatch',
            efficiency: efficiency[wild ? policy : 'deathmatch'],
            escapeModel: model,
            seat: c.selfSlot < target.slot ? 0 : 1,
            opponent: target.slot,
            opponentKey: target.opponent,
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
            canWear, loadout, levels: c.base, quest: c.quest,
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
            foeWorn: c.foeWorn,
            foe: { index: target.slot, weapon: foe.weapon, distance, hp: c.foeHp, maxHp: c.foeMax },
            hits,
            targetDamage,
            overhead: foe.overhead,
            signals: { animation, impact, foeAnimation: foe.animation, castEffect: foe.castEffect },
            iceCaught: iceEffect(impact ?? -1),
            iceImpact: iceEffect(foe.castEffect ?? -1),
            caught: impact === 179 || !!iceEffect(impact ?? -1),
            impact: foe.castEffect === 179,
            swing: animation === 1658 ? 4151 : animation === 929 ? 811 : undefined,
            staffSwing: animation === 401,
            incoming: foe.animation === 710 || foe.animation === 1161,
            elementalCast: [711, 727, 1162, 1167].includes(foe.animation ?? -1)
        };
        // An onlooker must never supply attack cues to the bound opponent's policy.
        const threats = wild ? v.threats.filter(p => p.key === target.opponent) : v.threats;
        if (wild && v.wilderness) {
            const hit = hits.some(h => h.type === 'damage_taken');
            // A hitmark does not name its source. Require mutual targeting in a crowd.
            const matchedHit = hit && threats.length === 1 && (v.threats.length === 1 || mutual(v));
            if (lastFace === 32768 + wild.slot && (matchedHit || priorFace !== lastFace || turned === tick - 1)) turned = tick;
            if (hit && (matchedHit || (!manualTarget && v.threats.length === 0))) lastHit = tick;
            if (confirmed && threats.length === 1 && attackCue(foe)) lastAttack = tick;
            // Auto-attacks can continue without another order while the opponent flees.
            if (confirmed && lastFace === 32768 + wild.slot && animation !== undefined && animation in cues.animations)
                lastAttack = tick;
            if (actor.contact >= 0 && tick - Math.max(lastAttack, lastHit) > (actor.rescue ? 180 : 10))
                return { off: 'Contact expired · check logout manually', rearm: true };
        }
        const orders = actor.step(tick++, frame, { ...v, threats, nearby: v.nearby! }, manualTarget);
        if (actor.stopped) return { off: 'Combat interrupted' };
        if (wild && actor.contact >= 0 && !confirmed && Math.abs(turned - lastHit) <= 3 && tick - 1 - lastHit <= 3)
            confirmed = true;
        const evidence = attackCue(foe) ?? equippedCue(foe);
        const style = evidence ? evidence.style + ' (' + evidence.source + ')' : 'unknown';
        if (actor.contact < 0) return { status: 'Full Combat · waiting for incoming hit', decision: 'Opponent · ' + style };

        if (wild && !confirmed && !actor.rescue)
            return { status: 'Full Combat · waiting for native retaliation', decision: 'Opponent · ' + style };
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
        let reason = '';
        const send = (a: Order) => {
            const block = (why: string) => {
                reason = why;
                return false;
            };
            const now = game.pvpFrame(wild?.slot);
            if (wild && (!confirmed || actor?.rescue) && !('walk' in a || 'eat' in a || 'pray' in a)) return block('retaliation unconfirmed or disengaging');
            if (!now) return block('Missing combat snapshot');
            const lost = interruption(now);
            if (lost) return block(lost);
            if (now.weapon !== v.weapon) return block('weapon changed');
            if (now.autoSpell) return block('autocast enabled');
            if (now.combat?.foeX !== c.foeX || now.combat.foeZ !== c.foeZ) return block('target moved');
            reason = 'client refused command';
            const has = (slot: number, id: number) => now.pack.some(([s, item, n]) => s === slot && item === id && n > 0);
            if ('pray' in a) {
                if (rules.noPrayer || now.prayer <= 0 || a.pray < 0 || a.pray > 14) return false;
                const ok = game.clickComponent(5609 + a.pray);
                if (a.pray >= 12) prayer = (ok ? 'Requested ' : 'Blocked ') + name(a.pray);
                return ok;
            }
            if ('walk' in a) {
                // Escape waypoints use the client's routefinder around scenery.
                const allowed =
                    wild && (actor?.rescue || learnedRoutes)
                        ? a.walk[1] >= EDGE_Z - 1 && Math.max(Math.abs(a.walk[0] - c.x), Math.abs(a.walk[1] - c.z)) <= 24
                        : map.walk(0, c.x, c.z, ...a.walk);
                if (a.via && (!wild || !learnedRoutes || a.via[1] < EDGE_Z || Math.max(Math.abs(a.via[0]-c.x), Math.abs(a.via[1]-c.z)) > 24)) return false;
                reason = rules.noMovement ? 'movement disabled' : !allowed ? 'outside path limits' : 'no route';
                return !rules.noMovement && allowed && game.walkTo(...a.walk, true, a.via).moved;
            }
            if ('eat' in a) {
                const id = a.id ?? 385;
                return !rules.noFood && food.has(id) && has(a.eat, id) && game.useInventoryItem(a.eat, 1);
            }
            if ('remove' in a) {
                if (!switches || ![0, 5].includes(a.slot) || now.combat.worn[a.slot] !== a.remove ||
                    now.pack.length >= 28 || !canWear(a.remove)) return block('removal unavailable');
                return !!game.clickEquipmentSlot?.(a.slot) || block('removal refused');
            }
            if ('equip' in a) {
                if (loadout) {
                    const issue = denied(a.equip, rules, now.combat.base, now.combat.quest, switches);
                    if (issue) return block(issue);
                }
                if (!canWear(a.equip)) return block('equipment unavailable');
                if (!has(a.slot, a.equip)) return block('inventory changed');
                if (!game.useInventoryItem(a.slot, 2)) return block('equipment request refused');
                if (items[a.equip]?.[0] === 3) weapon = a.equip;
                return true;
            }
            if ('special' in a)
                return (
                    !rules.noSpecial &&
                    !rules.noMelee &&
                    (a.maul ? switches && !a.whip && !a.cleave && now.weapon === 4153 && weapon === 4153 && distance === 1 && !now.special :
                     a.whip ? switches && !a.cleave && now.weapon === 4151 && weapon === 4151 && distance === 1 && !now.special :
                     a.cleave ? switches && now.weapon === 1305 && weapon === 1305 && distance === 1 && !now.special : dagger(now.weapon)) &&
                    now.combat.energy >= (a.maul || a.whip ? 50 : 25) &&
                    !!game.setSpecialAttack?.(true).success
                );
            if ('rapid' in a) return !rules.noRanged && a.rapid === rapidButton(now.weapon) && game.clickComponent(a.rapid);
            if ('cast' in a) {
                if (now.combat.magicTab !== (now.ancient ? 12855 : 1151) || now.ancient !== v.ancient) return block('spellbook changed');
                if (rules.noMagic) return block('magic disabled');
                if (a.cast !== target.slot) return block('target changed');
                if (distance > 9) return block('out of range');
                if (!map.sight(0, c.x, c.z, c.foeX, c.foeZ)) return block('no line of sight');
                const kit = supplies({ ...frame, pack: now.pack }, { ...frame, magic: now.magic });
                if (!kit.magic.some(m => m.spell.component === a.component)) return block('spell or runes unavailable');
                return !!game.spellOnPlayer?.(target.slot, a.component, false).success || block('spell packet refused');
            }
            if ('attack' in a) {
                const ranged = weaponStyle(weapon) === 'ranged';
                if (a.attack !== target.slot || (ranged ? rules.noRanged : rules.noMelee) || (rules.noSpecial && now.special))
                    return false;
                const reach = ranged ? (items[weapon]?.[3] ?? 1) : 1;
                const approach = distance > reach || !map.sight(0, c.x, c.z, c.foeX, c.foeZ);
                if (rules.noMovement && approach) return false;
                return !!game.interactPlayer?.(target.slot, 2, approach).success;
            }
            return false;
        };
        const log: string[] = [];
        let failed = false;
        for (const order of [...orders.extras, orders.primary]) {
            if (failed && order) {
                game.duelCapture?.order(order, 'skipped', 'blocked prerequisite');
                log.push(describe(order) + ' skipped after blocked prerequisite');
                continue;
            }
            if (!order) continue;
            const ok = send(order);
            // send checks authorization, identity and target slot. step already advanced the tick.
            if (ok && wild && ('attack' in order || 'cast' in order)) lastAttack = tick - 1;
            game.duelCapture?.order(order, ok ? 'sent' : 'blocked', ok ? undefined : reason);
            log.push(describe(order) + (ok ? (recording ? ' sent' : '') : ' (blocked)' + (recording ? ' ' + reason : '')));
            if (!ok && !recording) break;
            // A refused optional upgrade cannot invalidate a legal attack.
            // Losing the target or a weapon/ammo prerequisite still stops the batch.
            const optional = loadout && 'equip' in order && ![3, 13].includes(equipment[order.equip]?.[0]);
            failed = !ok && !('remove' in order && (reason === 'removal refused' || reason === 'removal unavailable')) && !(optional && (reason === 'equipment request refused' || reason === 'inventory changed'));
        }
        return {
            status:
                (actor.rescue ? 'Disengaging · ' : 'Full Combat · ') + target.opponent.slice(target.opponent.indexOf('/') + 1),
            decision: 'Opponent · ' + style + ' · ' + prayer,
            record: recording ? [
                'Tick ' + tick, execution || 'Stride policy', choice, log.join(', ') || 'wait',
                'observed gap ' + distance + ' · HP ' + v.hp + ' · weapon ' + v.weapon,
                switches ? 'energy ' + c.energy + ' · animation ' + (c.animation ?? '-') : '',
                gear ? 'gear ' + gear : '',
                foe.castEffect === undefined ? '' : 'target effect ' + foe.castEffect,
                targetDamage === undefined ? '' : 'target damage ' + targetDamage
            ].filter(Boolean).join(' · ') : log.length ? tick + ' · Requested ' + log.join(', ') : undefined
        };
    }
    return {
        step,
        stop,
        policySafety: resolve ? safety : undefined,
        pinTarget(v) {
            const w = v.wilderness;
            if (!wild || !w || wild.presence !== w.presence || wild.opponent !== w.opponent || wild.slot !== w.slot ||
                surface !== v.surface || stopped) return false;
            manualTarget = confirmed = true;
            lastAttack = tick;
            return true;
        },
        get watchSlot() {
            return wild?.slot;
        },
        get contact() {
            return actor?.contact ?? -1;
        },
        get confirmed() {
            return confirmed;
        },
        get rescue() {
            return !!actor?.rescue;
        },
        get delayed() {
            return !!actor?.delayed;
        }
    };
}
