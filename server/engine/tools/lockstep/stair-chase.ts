// Construct one isolated copy of the Wilderness stairs for this direct-clock
// worker. Relocate only the two map keys and destinations in the loaded pack.
// Never write a cache or alter combat, pathing, immunity or logout scripts.
import { isLineOfWalk } from '#/engine/GameMap.js';
import World from '#/engine/World.js';
import { CoordGrid } from '#/engine/CoordGrid.js';
import { EntityLifeCycle } from '#/engine/entity/EntityLifeCycle.js';
import Loc from '#/engine/entity/Loc.js';
import rsmod from '#/engine/routefinder/index.js';
import ScriptProvider from '#/engine/script/ScriptProvider.js';
import ClientGameProt from '#/network/game/client/ClientGameProt.js';
import type { MemoryClient } from './duel-client.js';
import { DEEP, EDGE_START } from './arena-map.js';
import { MID_START } from './gear.js';
import type { MobileAction, MobileView } from './tactics.js';
import type { View } from './duel.js';

const UP = 1734, DOWN = 1733;
const BELOW = 6400;
const origin = (deep: boolean, mid = false) => {
    const start = mid ? MID_START : deep ? DEEP : EDGE_START;
    return { x: start.x + 1, z: start.z - 3 };
};

export function installStairs(deep: boolean, mid = false) {
    const { x, z } = origin(deep, mid);
    // Flat instanced cellar in the second Wilderness band. No dungeon NPCs.
    for (let dx = -32; dx <= 32; dx += 8)
        for (let dz = -32; dz <= 32; dz += 8) rsmod.allocateIfAbsent(x + dx, z + BELOW + dz, 0);
    const pack = (a: number, b: number) => CoordGrid.packCoord(0, a, b);
    for (const down of [true, false]) {
        const offset = down ? 0 : BELOW;
        const name = down ? 'stairs_cellar' : 'loc_1734';
        const script = ScriptProvider.getByName('[oploc1,' + name + ']')!;
        const table = script.switchTables[0];
        const key = pack(3044, 3924 + offset);
        const target = (down ? BELOW - 1 : 3);
        const slot = script.intOperands.indexOf(pack(3045, 3924 + target));
        if (!table || table[key] === undefined || slot < 0) throw Error('Unexpected Wilderness stair layout');
        table[pack(x, z + offset)] = table[key];
        delete table[key];
        script.intOperands[slot] = pack(x + 1, z + target);
        World.addLoc(new Loc(0, x, z + offset, 2, 3, EntityLifeCycle.DESPAWN, down ? DOWN : UP, 10, 0), -1);
        if (!World.getLoc(x, z + offset, 0, down ? DOWN : UP)) throw Error("Missing stair");
    }
}

type Decide = (t: number, input: View) => MobileAction;
export function staircase(deep: boolean, follow: boolean | ((t:number, last:MobileView)=>boolean), departure: number, base: Decide, mid = false, reentry: boolean | 'rapid' = false) {
    const { x, z } = origin(deep, mid);
    let last: MobileView | undefined;
    let visible = true, near = false, tracking = false, wait = -1;
    let down = false, idle = 0;
    let rapid = false, lastReturn = -Infinity;
    const log = {
        crossings: [] as number[], follows: [] as number[], regained: [] as number[],
        reengage: [] as number[], lost: [] as number[], requests: [] as number[], accepted: -1
    };
    const climb = (client: MemoryClient, below: boolean) => {
        const id = below ? UP : DOWN;
        const row = z + (below ? BELOW : 0);
        const a = x + 1, b = row + (below ? -1 : 3);
        client.buffer(Buffer.from([ClientGameProt.MOVE_OPCLICK.id, 5, 1, a >> 8, a & 255, b >> 8, b & 255]));
        client.buffer(Buffer.from([ClientGameProt.OPLOC1.id, x >> 8, x & 255, row >> 8, row & 255, id >> 8, id & 255]));
    };
    return {
        log,
        hunter(t: number, view: View, client: MemoryClient): MobileAction {
            const v = view as MobileView;
            // The observation gate supplies only loss of visibility. Retain the
            // previous visible position, never the hidden player's coordinates.
            if (v.foe.distance > 15) {
                if (visible) {
                    log.lost.push(t);
                    rapid = rapid || t - lastReturn <= 2;
                    tracking = near && (typeof follow === 'boolean' ? follow : !!last && follow(t-1, last));
                }
                visible = false;
                if (tracking && t >= wait) {
                    log.follows.push(t);
                    climb(client, v.z > BELOW);
                    wait = t + 3;
                }
                return null;
            }
            const found = !visible;
            if (found) {
                lastReturn = t;
                log.regained.push(t);
            }
            visible = true;
            last = v;
            const row = v.z > BELOW ? z + BELOW - 1 : z + 3;
            near = Math.abs(v.foeX! - x) <= 3 && Math.abs(v.foeZ! - row) <= 3;
            // Use the same local north/south coordinates on either floor.
            // A surface retreat requested underground must climb first.
            const offset = v.z > BELOW ? BELOW : 0;
            const action = base(t, { ...v, z: v.z - offset, foeZ: v.foeZ! - offset } as MobileView);
            // When both land on the same tile, queue contact before stepping
            // away. Keep the ordinary plan on every other visible tick.
            if (found && (reentry === true || (reentry === 'rapid' && rapid)) && v.foe.distance === 0 && action && 'walk' in action) {
                log.reengage.push(t);
                return { attack: v.foe.index };
            }
            if (!action || !('walk' in action)) return action;
            const [a, b] = action.walk;
            if (offset && b < z - 4) {
                climb(client, true);
                return null;
            }
            if (a === v.x && b + offset === v.z) return null;
            if (!isLineOfWalk(0, v.x, v.z, a, b + offset)) return null;
            return { walk: [a, b + offset] };
        },
        runner(t: number, view: View, client: MemoryClient): MobileAction {
            const v = view as MobileView;
            if (t < departure) return { attack: v.foe.index };
            if ((v.z > BELOW) !== down) {
                down = !down;
                log.crossings.push(t);
                idle = t + departure / 4 + 1;
            }
            if (log.crossings.length && t % 3 === 0) {
                log.requests.push(t);
                client.buffer(Buffer.from([ClientGameProt.IF_BUTTON.id, 2458 >> 8, 2458 & 255]));
            } else if (t >= idle && log.crossings.length < 5) {
                climb(client, down);
                idle = t + 3;
            }
            return null;
        }
    };
}
