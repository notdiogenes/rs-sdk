import { expect, test } from 'bun:test';
import { containDeathmatch } from '../tools/lockstep/arena-rules.js';
import { spawn, type Pair } from '../tools/lockstep/gear.js';

for (const studyLevel of [22, 30] as const) {
    test(`Level ${studyLevel} keeps the ring edges and resets each seat only when outside`, () => {
        const kit = { deep: true, deathmatch: true, studyLevel, spare: 4675, worn: { 3: 4151 } };
        const gear: Pair = [kit, kit];
        const center = spawn(kit, 0);
        const actions: number[][] = [];
        const fighter = (side: number, dx: number, dz: number) => ({
            x: center.x + 1 + dx,
            z: center.z + dz,
            clearWaypoints() { actions.push([side]); },
            teleport(x: number, z: number, level: number) { actions.push([side, x, z, level]); }
        });
        const check = (dx: number, dz: number) => {
            actions.length = 0;
            const pair = [fighter(0, dx, dz), fighter(1, -dx, -dz)];
            containDeathmatch(pair as unknown as Parameters<typeof containDeathmatch>[0], gear);
            return actions;
        };
        expect(check(6, 5)).toEqual([]);
        expect(check(-6, -5)).toEqual([]);
        for (const [dx, dz] of [[7, 0], [0, 6], [-7, 0], [0, -6]] as const) {
            expect(check(dx, dz)).toEqual([[0], [0, center.x, center.z, 0], [1], [1, center.x + 3, center.z, 0]]);
        }
    });
}
