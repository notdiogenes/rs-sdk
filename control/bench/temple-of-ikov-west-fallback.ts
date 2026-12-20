import { auditEvent } from '../../sdk/audit-trace';
import { BotSDK } from '../../sdk/index';

// Mask only the first camp's candidates. Movement, combat, loot, and quest state are live.
const getNearbyNpcs = BotSDK.prototype.getNearbyNpcs;
let recorded = false;
BotSDK.prototype.getNearbyNpcs = function () {
    const nearby = getNearbyNpcs.call(this);
    const player = this.getState()?.player;
    if (player?.level !== 0 || Math.max(Math.abs(player.worldX - 2908), Math.abs(player.worldZ - 3291)) > 12) {
        return nearby;
    }
    const candidates = nearby.filter(npc => npc.id !== 122 && npc.id !== 123);
    if (!recorded && candidates.length < nearby.length) {
        recorded = true;
        auditEvent('setback', 'fixture-east-hobgoblins-unavailable', { candidatesWithheld: nearby.length - candidates.length });
    }
    return candidates;
};
