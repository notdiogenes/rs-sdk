import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import type Player from '#/engine/entity/Player.js';

export function enterLobby(player: Player) {
    player.x = 38 * 64 + 9;
    player.z = 48 * 64 + 18;
    player.level = 0;
    player.vars[VarPlayerType.getId('tutorial')] = 1000;
    for (let stat = 0; stat <= 6; stat++) player.setLevel(stat, 99);
    const worn = InvType.getId('worn');
    for (const [slot, name] of [[3, 'rune_scimitar'], [4, 'rune_platebody'], [5, 'rune_kiteshield'], [7, 'rune_platelegs']] as const) {
        player.invSet(worn, ObjType.getId(name), 1, slot);
    }
    const inv = InvType.getId('inv');
    for (const [name, count] of [['magic_shortbow', 1], ['rune_arrow', 1000], ['airrune', 1000], ['firerune', 1000], ['deathrune', 500]] as const) {
        player.invAdd(inv, ObjType.getId(name), count);
    }
}
