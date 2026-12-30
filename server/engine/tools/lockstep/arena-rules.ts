import type Player from '#/engine/entity/Player.js';
import { spawn, type Pair } from './gear.js';

// Mirror the packaged Fleet Desk referee in manual.ts for local KO-only matches.
export function containDeathmatch(players: Player[], gear: Pair) {
    const center = spawn(gear[0], 0);
    for (const [i, player] of players.entries()) {
        if (Math.abs(player.x - (center.x + 1)) > 6 || Math.abs(player.z - center.z) > 5) {
            player.clearWaypoints();
            player.teleport(spawn(gear[i], i).x, center.z, 0);
        }
    }
}
