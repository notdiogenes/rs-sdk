import { StatePublisher, applyPatch, type StatePatch } from './state-stream';
import type { BankItem, BotWorldState, PlayerState } from './types';

export type FleetViewState = Pick<BotWorldState, 'tick' | 'inGame' | 'skills' | 'inventory' | 'questPoints' | 'questJournal'> & {
    equipment?: BotWorldState['equipment'];
    player: Pick<PlayerState, 'worldX' | 'worldZ' | 'level' | 'hp' | 'maxHp' | 'combatLevel'> & {
        combat: Pick<PlayerState['combat'], 'inCombat'>;
    } | null;
};

export type FleetStateFrame = { type: 'fleet-state'; at: number; state: FleetViewState };
export type FleetBankFrame = { type: 'fleet-bank'; at: number; items: BankItem[] };
export type FleetTransportFrame = {
    type: 'fleet-transport';
    at: number;
    probe: string;
    packetAgeMs: number;
    binaryAgeMs: number | null;
    pongAgeMs: number | null;
};

// One ordered IPC stream per native session. Use an independent full frame
// periodically so a lost patch never corrupts subsequent observations.
export type FleetDelta = { type: 'fleet-delta'; at: number; patch: StatePatch };
export function fleetEncoder() {
    let publisher = new StatePublisher();
    let count = 0;
    return (frame: FleetStateFrame): FleetStateFrame | FleetDelta => {
        if (++count > 64) { publisher = new StatePublisher(); count = 1; }
        const patch = publisher.next(frame.state);
        return typeof patch.base === 'number' ? { type: 'fleet-delta', at: frame.at,
            patch: { base: patch.base, changes: patch.changes!, removed: patch.removed! } } : frame;
    };
}
export function fleetDecoder() {
    let last: FleetViewState | null = null;
    let sequence = 0;
    return (frame: FleetStateFrame | FleetDelta): FleetStateFrame | undefined => {
        if (frame.type === 'fleet-state') {
            last = frame.state;
            sequence = 1;
            return frame;
        }
        last = applyPatch(last, sequence, frame.patch);
        if (!last) return;
        sequence++;
        return { type: 'fleet-state', at: frame.at, state: last };
    };
}
