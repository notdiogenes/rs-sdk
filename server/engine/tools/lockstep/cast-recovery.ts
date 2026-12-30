import { EDGE_Z } from './arena-map.js';
import type { MobileView } from './tactics.js';

export type Line = (level: number, x: number, z: number, X: number, Z: number) => boolean;

// An unchanged position and unchanged rune counts after consecutive spell
// requests identify a blocked cast. Only inspect nearby map collision.
export function castRecovery(walk: Line, sight: Line) {
    let last = '', time = -2, attempts = 0;
    return (t: number, v: MobileView, rooted: boolean): [number, number] | undefined => {
        const X = v.foeX!, Z = v.foeZ!;
        const key = [v.x,v.z,X,Z,...v.pack!.filter(s => s[1] === 561 || s[1] === 565).map(s => s[2])].join(',');
        attempts = time === t - 1 && key === last ? attempts + 1 : 1;
        last = key;
        time = t;
        if (rooted || attempts < 3 || sight(0, v.x, v.z, X, Z)) return;
        const queue: [number, number, number][] = [[v.x,v.z,0]];
        const seen = new Set([v.x + ',' + v.z]);
        for (const [x,z,d] of queue) {
            if (d === 4) break;
            for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
                const a = x+dx, b = z+dz;
                const id = a + ',' + b;
                if (seen.has(id) || b < (v.duelFloor ?? EDGE_Z) || (a === X && b === Z) || !walk(0,x,z,a,b)) continue;
                seen.add(id);
                if (Math.max(Math.abs(a-X),Math.abs(b-Z)) <= 9 && sight(0,a,b,X,Z)) {
                    attempts = 0;
                    return [a,b];
                }
                queue.push([a,b,d+1]);
            }
        }
    };
}
