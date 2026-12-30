import { CoordGrid } from '#/engine/CoordGrid.js';
import { findPath } from '#/engine/GameMap.js';
import { PlayerInfoProt } from '#/network/rsbuf/index.js';
import ClientGameProt from '#/network/game/client/ClientGameProt.js';
import World from '#/engine/World.js';
import type Player from '#/engine/entity/Player.js';
import { Assistant, type Plan, type Model, type Mode, type Input } from './assistant.js';
import { bufferAction, type MemoryClient } from './duel-client.js';
import type { MobileView } from './tactics.js';

export type Scenario = {
    kit: string;
    hp: number;
    prayer: number;
    weapon: number;
    food: number;
    darts: number;
    robes: boolean;
    spell: 'ice' | 'wave' | 'wind' | 'dry' | '';
    bare: boolean;
    mode: Mode;
    plan: Plan | Model;
    stop?: number;
    verifyEscape?: boolean;
    wideMap?: boolean;
    probeAt?: number;
};

// Fleet Desk routes game clicks around terrain. Supply the engine's normal
// path turns for both fighters, with the same packet format and 25-point cap.
export function routedWalk(client: MemoryClient, p: Player, [x, z]: [number, number], via?: [number, number], unavailable?: () => void) {
    const [tx,tz] = via ?? [x,z];
    const path = [...findPath(p.level, p.x, p.z, tx, tz)];
    if (via && path.length) {
        const last = CoordGrid.unpackCoord(path[path.length-1]);
        if (last.x === tx && last.z === tz) path.push(...findPath(p.level, tx, tz, x, z));
    }
    path.length = Math.min(path.length, 25);
    if (!path.length && unavailable) return unavailable();
    if (!path.length) throw Error(`Empty walk from ${p.x},${p.z} to ${x},${z}`);
    const start = CoordGrid.unpackCoord(path[0]);
    const bytes = [ClientGameProt.MOVE_GAMECLICK.id, 3 + 2 * path.length, 1,
        start.x >> 8, start.x & 255, start.z >> 8, start.z & 255];
    for (const coord of path.slice(1)) {
        const turn = CoordGrid.unpackCoord(coord);
        bytes.push(turn.x - start.x, turn.z - start.z);
    }
    client.buffer(Buffer.from(bytes));
}

// Fixture construction only. No replenishment or fitting inside an episode.
export function prepare(p: Player, s: Scenario) {
    p.invClear(93);
    if (s.bare) p.invClear(94);
    if (s.weapon > 0) p.invSet(94, s.weapon, s.weapon === 811 ? 150 : 1, 3);
    if (s.robes) {
        p.invSet(94, 3387, 1, 4);
        p.invSet(94, 4093, 1, 7);
    }
    for (let i = 0; i < s.food; i++) p.invAdd(93, 385, 1);
    if (s.darts) p.invAdd(93, 811, s.darts);
    if (s.spell === 'ice') {
        p.setVarBit(358, 15);
        p.setVarBit(357, 1);
        p.invAdd(93, 555, 300);
        p.invAdd(93, 560, 200);
        p.invAdd(93, 565, 200);
    } else if (s.spell === 'wind') {
        p.invAdd(93, 562, 100);
        if (s.weapon !== 1381) p.invAdd(93, 556, 200);
    } else if (s.spell === 'wave') {
        p.invAdd(93, 554, 700);
        p.invAdd(93, 556, 500);
        p.invAdd(93, 565, 100);
    }
}

export function initial(p: Player, s: Scenario) {
    p.levels[3] = s.hp;
    p.levels[5] = s.prayer;
    p.setVar(172, 0);
    if (s.spell === 'wave' || s.spell === 'ice' || s.spell === 'wind') {
        p.setVar(59, s.spell === 'wind' ? 4 : s.spell === 'wave' ? 15 : 211);
        p.setVar(108, 3);
    }
    if (
        (p.invGetSlot(94, 3)?.id ?? -1) !== s.weapon ||
        p.invTotal(93, 385) !== s.food ||
        p.getVar(78) ||
        p.getVar(172) ||
        !p.baseLevels.slice(0, 4).every(n => n === 99)
    )
        throw Error('Wrong assistant fixture ' + s.kit);
}

export function session(s: Scenario, client: MemoryClient) {
    const policy = new Assistant(s.mode, s.plan);
    policy.arm();
    const commands: [number, Input][] = [];
    const frames: number[][] = [];
    let stopped = -1,
        proposed = 0;
    return {
        data: {
            logoutAccepted: false,
            commands,
            frames,
            get stopped() {
                return stopped;
            },
            get proposed() {
                return proposed;
            }
        },
        record(t: number, v: MobileView, facing: boolean, done: boolean, p: Player, rival: Player) {
            // Only the same fresh public masks emitted to the browser, never a rival's selected spell.
            const foe = {
                key: 'rival', distance: v.foe.distance, weapon: v.foe.weapon ?? -1, overhead: v.overhead!,
                animation: rival.masks & PlayerInfoProt.ANIM ? rival.animId : undefined,
                castEffect: rival.masks & PlayerInfoProt.SPOT_ANIM ? rival.spotanimId : undefined
            };
            const hit = v.hits.some(h => h.type === 'damage_taken');
            const autoSpell = p.getVar(108) !== 3 ? '' :
                s.spell === 'wind' ? 'Wind Bolt' : s.spell === 'wave' ? 'Fire Wave' : 'Ice Blitz';
            if (s.stop === t && policy.draft('stop')) stopped = t;
            if (!done) {
                policy.step(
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
                        weapon: v.weapon ?? -1,
                        pack: v.pack!.map(([slot, id, n]) => [slot, id, n]),
                        native: p.getVar(172) === 0,
                        magic: p.levels[6],
                        ranged: p.levels[4],
                        attack: p.levels[0],
                        ancient: p.getVarBit(357) === 1,
                        autoSpell,
                        special: p.getVar(301) === 1,
                        iceCaught: v.iceCaught,
                        bound: !!v.caught && !v.iceCaught,
                        nearby: foe.distance <= 15 ? [foe] : [],
                        threats: facing && foe.distance <= 15 ? [foe] : []
                    },
                    a => {
                        commands.push([t, a]);
                        if (s.verifyEscape && 'walk' in a) routedWalk(client, p, a.walk);
                        else bufferAction(client, a);
                    }
                );
                proposed += policy.proposed.length;
            }
            // Only the Referee reads either player's skull, freeze and remaining stock.
            frames.push([
                +hit,
                +facing,
                +policy.responding,
                Number(p.getVar(78)) > 0 ? 1 : 0,
                v.food.length,
                v.points,
                v.weapon ?? -1,
                rival.invTotal(93, 385),
                rival.levels[5],
                v.foe.distance,
                Number(p.getVar(42)) - World.currentTick,
                Number(rival.getVar(42)) - World.currentTick,
                v.hp,
                rival.levels[3],
                v.z,
                rival.z,
                Math.max(0, p.preventLogoutUntil - World.currentTick),
                v.x,
                rival.x
            ]);
        }
    };
}
