import type Player from '#/engine/entity/Player.js';

export const combatAuditEnabled = process.env.COMBAT_AUDIT_MESSAGES === '1';
const prefix = '[rs-sdk-combat-v1]';
let sequence = 0;

type Target = {
    x: number;
    z: number;
    level: number;
};

/** Send credit only to the player who earned it, over the existing game-message channel. */
export function sendCombatOutcome(player: Player, tick: number, outcome: 'hit' | 'kill',
    targetType: 'npc' | 'player', target: Target, index: number, id: number | null, name: string, damage: number): void {
    if (!combatAuditEnabled || (outcome === 'hit' && damage <= 0)) return;
    player.messageGame(prefix + JSON.stringify([
        ++sequence, tick, outcome, targetType, index, id, name.slice(0, 60), target.x, target.z, target.level, damage,
    ]));
}
