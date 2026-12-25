// Adapted from TestingPurposes/rs-stun-toolkit at 4e40de3 (MIT, see LICENSE).
import DbRowType from '#/cache/config/DbRowType.js';
import DbTableType from '#/cache/config/DbTableType.js';
import LocType from '#/cache/config/LocType.js';
import { ParamHelper } from '#/cache/config/ParamHelper.js';
import ParamType from '#/cache/config/ParamType.js';
import type World from '#/engine/World.js';
import type Zone from '#/engine/zone/Zone.js';
import { randomStream } from './clock.js';

type Res = { kind: 'rock' | 'tree'; next: number; respawn: number };

export function miningResources() {
    const RES = new Map<number, Res>();
    {
        const tid = DbTableType.getId('mining_table');
        const pid = ParamType.getId('next_loc_stage_mining');
        if (tid < 0 || pid < 0) console.error('[simcrowd] mining_table / next_loc_stage_mining not in the pack: no rock competition');
        else {
            const t = DbTableType.get(tid), cRock = t.columnNames.indexOf('rock'), cResp = t.columnNames.indexOf('rock_respawnrate');
            const dflt = ParamType.get(pid).defaultInt;   // loc_param() falls back to the param default (rocks1)
            for (const row of DbRowType.getInTable(tid)) {
                const respawn = Number(row.getValue(cResp, 0)[0] ?? 0);
                if (!(respawn > 0)) continue;   // rune essence: never depletes
                for (const id of (row.columnValues[cRock] ?? []) as number[]) {
                    const lt = LocType.get(id);
                    if (!lt) continue;
                    const next = ParamHelper.getIntParam(pid, lt, dflt);
                    if (next >= 0) RES.set(id, { kind: 'rock', next, respawn });
                }
            }
        }
    }
    return RES;
}

export function competitors(world: typeof World, seed: number, record?: (kind: string, data: object) => void) {
    const competeRng = randomStream(seed ^ 0x51ab);
    let index = 0;
    const draw = () => { index++; return competeRng(); };
    const RES = miningResources();
    {
        const tid = DbTableType.getId('woodcutting_trees');
        const pid = ParamType.getId('next_loc_stage');
        if (tid < 0 || pid < 0) console.error('[simcrowd] woodcutting_trees / next_loc_stage not in the pack: no tree competition');
        else {
            const t = DbTableType.get(tid), cTree = t.columnNames.indexOf('tree'), cResp = t.columnNames.indexOf('respawnrate');
            for (const row of DbRowType.getInTable(tid)) {
                const respawn = Number(row.getValue(cResp, 0)[0] ?? 0);   // 0 = normal tree: 120 + random(80)
                for (const id of (row.columnValues[cTree] ?? []) as number[]) {
                    const lt = LocType.get(id);
                    if (!lt) continue;
                    const next = ParamHelper.getIntParam(pid, lt, -1);   // default null: no stump = cannot fall
                    if (next >= 0) RES.set(id, { kind: 'tree', next, respawn });
                }
            }
        }
    }
    return (account: string) => {
        const counts = { rocks: 0, trees: 0 };
        let target;
        const zones = new Set<Zone>();
        for (const p of world.playerLoop.all()) {
            if (p.username !== account) continue;
            target = p.target;
            for (let zx = (p.x - 40) >> 3; zx <= (p.x + 40) >> 3; zx++)
                for (let zz = (p.z - 40) >> 3; zz <= (p.z + 40) >> 3; zz++)
                    zones.add(world.gameMap.getZone(zx << 3, zz << 3, p.level));
        }
        for (const zone of zones) {
            for (const loc of [...zone.getAllLocsUnsafe()]) {
                const r = RES.get(loc.type);
                if (!r) continue;   // depleted rocks/stumps are other loc types: never matched
                if (!loc.isActive || loc.isChanged()) continue;   // already depleted / felled by someone
                const depleted = draw() < 0.05;
                if (record && r.kind === 'rock') {
                    record('competition-roll', { index: index - 1, rock: loc.type, x: loc.x, z: loc.z,
                        target: target === loc, depleted });
                }
                if (!depleted) continue;
                // the scripts' duration: ~scale_by_playercount(base); a normal tree's base is 120 + random(80)
                const base = r.respawn > 0 ? r.respawn : 120 + Math.floor(draw() * 80);
                const dur = world.scaleByPlayerCount(base);
                world.changeLoc(loc, r.next, loc.shape, loc.angle, dur);   // = loc_change(next, dur)
                if (r.kind === 'rock') { counts.rocks++; } else { counts.trees++; }
            }
        }
        return counts;
    };
}
