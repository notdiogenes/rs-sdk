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

// The browser Referee requires three clear ticks followed by eight ticks
// for a manual reaction. A gap before combat never proves disengagement.
export const ESCAPE_CLEAR_TICKS = 11;
export class EscapeWindow {
    combatLocked = false;
    clearTicks = 0;

    observe(locked: boolean, separated: boolean) {
        this.combatLocked ||= locked;
        this.clearTicks = this.combatLocked && !locked && separated ? this.clearTicks + 1 : 0;
        return this.clearTicks >= ESCAPE_CLEAR_TICKS;
    }
}

export type EscapeResult = 'You escaped' | 'Bot escaped' | 'Both escaped';
export function escapeResult(human: boolean, bot: boolean): EscapeResult | undefined {
    if (human && bot) return 'Both escaped';
    if (human) return 'You escaped';
    if (bot) return 'Bot escaped';
}

// Only completed Escape rounds have a score. A KO remains a separate
// win/loss counter. Both players can survive a disengagement.
export function escapeScores(outcome: string, safety: number) {
    const survival = safety / 100;
    switch (outcome) {
        case 'You win by KO': return { human: survival, bot: 0 };
        case 'Bot wins by KO': return { human: 0, bot: survival };
        case 'Double KO': return { human: 0, bot: 0 };
        case 'You escaped': return { human: 1, bot: survival };
        case 'Bot escaped': return { human: survival, bot: 1 };
        case 'Both escaped': return { human: 1, bot: 1 };
        default: return undefined;
    }
}
