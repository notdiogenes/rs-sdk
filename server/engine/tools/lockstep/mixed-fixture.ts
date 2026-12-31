import { arenaRouteContact } from './route-progress.js';
import { autonomousSize } from './v15-sequence.js';
import { v15Audit, type V15Audit } from './v15.js';
// Isolated local Referee. No server timers, seed or opposing inventory in model input.
import type Player from '#/engine/entity/Player.js';
import { candidateCombat } from './duel-combat.js';
import { fleetFighter } from './fleet-fixture.js';
import { routedWalk } from './assistant-fixture.js';
import { Assistant, type Model } from './assistant.js';
import cues from './combat-data.js';
import { attackCue, type Style } from './combat-read.js';
import { combatSession, type SessionConfig } from './combat-session.js';
import { fullCombat, type Backbone, type CombatMode, type Terrain } from './full-combat.js';
import type { Option, Table } from './combat-loadout.js';
import { bufferAction, type MemoryClient } from './duel-client.js';
import type { MobileAction, MobileView } from './tactics.js';

export type Outfit = { worn: Record<string, number>; pack: [number, number][]; ancient: boolean; prayer: number };
export type Mixed = {
    defender: Outfit;
    attacker?: Outfit;
    policy: Option | Table;
    rival: Option | Table;
    support?: Model;
    fleet?: Model;
    allowArea?: boolean;
    forceTranslation?: boolean;
    pairedHit?: boolean;
    simultaneous?: boolean;
    actor?: 'v15' | 'v13' | 'v14' | 'reversal';
    v15?: number[];
    rivalWeights?: number[];
    rivalV15?: number[];
    explore?: number;
    fork?: import('./v15-sequence.js').Fork;
    autonomous?: boolean;
    logoutAudit?: boolean;
    hunter?: boolean;
    pursuing?: boolean;
    // Local v14 ablation. The browser session already waits for contact.
    contactRoutes?: boolean;
    rivalContactRoutes?: boolean;
    southProbe?: 'immediate' | 'short';
    rivalExplore?: number;
    development?: boolean;
    curriculumDepth?: number;
    opponent?: 'v15' | 'v14' | 'v13' | 'reversal';
    backbone?: string;
    arenaRelease?: boolean;
    rivalBackbone?: string;
    weights?: number[];
    recordRoutes?: boolean;
    safety?: number;
    verifyEscape?: boolean;
    session?: Pick<SessionConfig, 'efficiency' | 'escapeModel' | 'guardTicks' | 'allowDelayedBlitz' | 'allowRescue'>;
};
export function outfit(p: Player, kit: Outfit) {
    p.invClear(93);
    p.invClear(94);
    for (const [slot, id] of Object.entries(kit.worn)) p.invSet(94, id, id === 811 || +slot === 13 ? 150 : 1, +slot);
    for (const [id, n] of kit.pack) p.invAdd(93, id, n);
    p.setVarBit(357, +kit.ancient);
    if (kit.ancient) p.setVarBit(358, 15);
}
export function confirm(p: Player, kit: Outfit, defender: boolean) {
    p.levels[5] = kit.prayer;
    p.setVar(300, 1000);
    p.setVar(147, 6); // Same Lost City completion as the dagger save in seed.mjs.
    p.setVar(172, defender ? 0 : 1);
    if (
        p.getVar(78) ||
        p.levels[3] !== 99 ||
        !p.baseLevels.slice(0, 4).every(n => n === 99) ||
        p.getVarBit(357) !== +kit.ancient ||
        Object.entries(kit.worn).some(([s, id]) => p.invGetSlot(94, +s)?.id !== id) ||
        kit.pack.some(([id, n]) => p.invTotal(93, id) !== n)
    )
        throw Error('Invalid mixed fighter reset');
}

const animations = cues.animations as Record<number, Style>;
export function mixedFighter(mode: CombatMode, seat: 0 | 1, p: Player, other: Player, map: Terrain, client: MemoryClient, test: Mixed, defending: boolean, base?: Backbone) {
    const actor = defending ? test.actor : test.opponent;
    const audit: V15Audit | undefined = actor === 'v15' ? v15Audit() : undefined;
    if (audit && defending && test.development && test.explore !== undefined) audit.trace = [];
    const candidateWeights = defending ? test.v15 : test.rivalV15;
    const weights = defending ? test.weights : test.rivalWeights;
    if (actor === 'v15' ? !candidateWeights : actor && actor !== 'reversal' && (!base || (actor === 'v14' && !weights))) throw Error('Missing candidate');
    const chasing = !autonomousSize(candidateWeights?.length) && !!(defending ? test.pursuing : test.hunter);
    if (chasing) mode = 'deathmatch';
    const pursuit = chasing && actor === 'v15' && (defending || test.rivalExplore !== undefined);
    const routeTrace: number[][] | undefined = defending && test.recordRoutes ? [] : undefined;
    const config = {
        routeTrace,
        backbone: actor === 'v14' || actor === 'v13' ? base : undefined,
        v15: actor === 'v15' ? candidateWeights : undefined,
        pursuit,
        explore: defending ? test.explore : test.rivalExplore,
        fork: defending ? test.fork : undefined,
        audit,
        safety: test.safety,
        weights: actor === 'v14' ? weights : undefined,
        mode,
        seat,
        map,
        opponent: other.slot,
        forceTranslation: test.forceTranslation,
        policy: defending ? test.policy : test.rival
    };
    const candidate =
        actor === 'v15' && test.fleet
            ? candidateCombat(() => ({ v15: test.v15!, pursuit, audit, explore: test.explore, fork: test.fork, allowRescue: false }))
            : defending && actor === 'v14' && test.fleet
              ? candidateCombat(() => ({ backbone: base!, weights: test.weights!, routeTrace, allowRescue: false }))
              : undefined;
    const fleet = defending && test.fleet ? fleetFighter(mode, p, other, map, test.fleet, candidate, false, test.safety) : undefined;
    const session = defending && test.session ? combatSession({ ...config, ...test.session, opponentKey: 'rival' }) : undefined;
    const fighter = fullCombat(config);
    const routeContact = arenaRouteContact();
    const helper = defending && test.support ? new Assistant('retaliate', test.support) : undefined;
    helper?.arm();
    let lastFacing = -10;
    let lastWeapon = p.invGetSlot(94, 3)?.id,
        lastBody = p.invGetSlot(94, 4)?.id,
        lastLegs = p.invGetSlot(94, 7)?.id;
    const counts = {
        actionDigest: 0,
        contact: -1,
        first: -1,
        firstOffense: -1,
        attack: 0,
        cast: 0,
        eat: 0,
        pray: 0,
        walk: 0,
        remove: 0,
        equip: 0,
        special: 0,
        rapid: 0,
        rapidTicks: 0,
        charge: 0,
        weapons: 0,
        armour: 0,
        skull: 0,
        orders: 0,
        targetErrors: 0
    };
    if (routeTrace) Object.assign(counts, { routeTrace });
    if (audit) Object.assign(counts, { v15: audit });
    const miss =
        test.v15 || test.rivalWeights || test.rivalV15
            ? () => {
                  blockedPath(counts);
              }
            : undefined;
    const used = (t: number, a: MobileAction) => {
        if (!a) return;
        if (counts.first < 0) counts.first = t;
        counts.orders++;
        if (test.safety !== undefined) {
            for (const ch of JSON.stringify([t, a])) counts.actionDigest = (Math.imul(31, counts.actionDigest) + ch.charCodeAt(0)) >>> 0;
        }
        if ('attack' in a || 'cast' in a) {
            if (counts.firstOffense < 0) counts.firstOffense = t;
            if (('attack' in a ? a.attack : a.cast) !== other.slot) throw Error('Wrong interaction target');
        }
        counts[Object.keys(a)[0] as keyof typeof counts]++;
    };
    return {
        counts,
        act(t: number, v: MobileView, facing: boolean, selfFace: number): MobileAction {
            const weapon = v.weapon ?? -1;
            const signals = v.signals!;
            const foe = {
                key: 'rival',
                distance: v.foe.distance,
                weapon: v.foe.weapon ?? -1,
                overhead: v.overhead!,
                animation: signals.foeAnimation,
                castEffect: signals.castEffect
            };
            const hit = v.hits.some(h => h.type === 'damage_taken');
            const usedWeapon = signals.animation !== undefined && animations[signals.animation] ? weapon : undefined;
            if (facing) lastFacing = t;
            if (weapon !== (lastWeapon ?? -1)) counts.weapons++;
            if (v.worn![4] !== (lastBody ?? -1) || v.worn![7] !== (lastLegs ?? -1)) counts.armour++;
            lastWeapon = weapon;
            lastBody = v.worn![4];
            lastLegs = v.worn![7];
            if (p.getVar(78)) counts.skull = 1;
            // Diagnostic only. A local two-player fixture can pin the only possible source.
            // This is never a way to authorize an opponent from a live damage mask.
            if (counts.contact < 0 && hit && (t - lastFacing <= 2 || (defending && test.pairedHit))) counts.contact = t;
            const ancient = p.getVarBit(357) === 1;
            const send = (a: MobileAction) => {
                used(t, a);
                if (test.verifyEscape && a && 'walk' in a) routedWalk(client, p, a.walk, a.via, miss);
                else bufferAction(client, a);
            };
            if (fleet) {
                if (p.getVar(43) === 1) counts.rapidTicks++;
                Object.assign(counts, fleet(t, v, foe, facing, selfFace, send));
                if (counts.orders && counts.contact < 0) throw Error('Fleet command before contact');
                return null;
            }
            if (helper) {
                helper.step(
                    {
                        tick: t,
                        x: v.x,
                        z: v.z,
                        surface: true,
                        hit,
                        blocked: false,
                        npc: false,
                        hp: v.hp,
                        maxHp: v.maxHp,
                        prayer: v.points,
                        basePrayer: p.baseLevels[5],
                        active: v.active,
                        weapon,
                        pack: v.pack!.map(([s, id, n]) => [s, id, n]),
                        native: p.getVar(172) === 0,
                        magic: p.levels[6],
                        ranged: p.levels[4],
                        attack: p.levels[0],
                        ancient,
                        autoSpell: '',
                        special: !!v.armed,
                        iceCaught: v.iceCaught,
                        bound: !!v.caught && !v.iceCaught,
                        nearby: foe.distance <= 15 ? [foe] : [],
                        threats: facing && foe.distance <= 15 ? [foe] : []
                    },
                    send
                );
                return null;
            }
            if (!session && !test.simultaneous && defending && counts.contact < 0) return null;
            const rapid = p.getVar(43) === 1;
            if (rapid && session) counts.rapidTicks++;
            const frame = {
                routeContact: (defending ? test.contactRoutes : test.rivalContactRoutes) ? routeContact(v.hits) : undefined,
                rapid: session ? rapid : undefined,
                ...v,
                authorized: true,
                magic: p.levels[6],
                prayerLevel: p.baseLevels[5],
                ancient,
                allowArea: !!test.allowArea,
                canWear: () => true,
                rules: {},
                incomingStyle: attackCue(foe)?.style,
                usedWeapon
            };
            const orders = session
                ? session.step(t, frame, {
                      npc: false,
                      blocked: false,
                      native: p.getVar(172) === 0,
                      surface: true,
                      autoSpell: '',
                      attack: p.levels[0],
                      ranged: p.levels[4],
                      nearby: foe.distance <= 15 ? [foe] : [],
                      threats: facing && foe.distance <= 15 ? [foe] : []
                  })
                : fighter.step(t, frame);
            if (session) {
                counts.contact = session.contact;
                Object.assign(counts, { delayed: +session.delayed, rescue: +session.rescue, stopped: +session.stopped });
                if ((orders.primary || orders.extras.length) && counts.contact < 0) throw Error('Command before contact');
            }
            orders.extras.forEach(send);
            used(t, orders.primary);
            return orders.primary;
        }
    };
}

// The browser emits no movement packet if its routefinder returns an empty path.
export function blockedPath(stats: object) {
    const record = stats as { emptyPaths?: number };
    record.emptyPaths = (record.emptyPaths ?? 0) + 1;
}
