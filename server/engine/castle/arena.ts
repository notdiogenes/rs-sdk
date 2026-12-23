import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import type Player from '#/engine/entity/Player.js';

export function enterLobby(player: Player) {
    player.x = 38 * 64 + 9;
    player.z = 48 * 64 + 18;
    player.level = 0;
    player.vars[VarPlayerType.getId('tutorial')] = 1000;
    const worn = InvType.getId('worn');
    for (const [slot, name] of [[3, 'bronze_scimitar'], [4, 'bronze_platebody'], [5, 'bronze_kiteshield'], [7, 'bronze_platelegs']] as const) {
        player.invSet(worn, ObjType.getId(name), 1, slot);
    }
}
