import type { BotWorldState } from '../../../sdk/types';
import type { StandaloneProgress } from './standalone';
import type { ScriptContext } from '../../../sdk/runner';

export type BarrowsContext = Pick<ScriptContext, 'sdk' | 'bot'> & {
    standalone?: StandaloneProgress;
    log(event: string, details?: Record<string, unknown>): void;
};

export const BROTHERS = ['ahrim', 'dharok', 'guthan', 'karil', 'torag', 'verac'] as const;
export const TARGET = 1000 + 2 * BROTHERS.length;

export class Restock extends Error {}
export function requireRestock(message: string): never {
    throw new Restock(message);
}

// Only the two transmitted values are needed. The puzzle answer is server-only.
export function decodeProgress({ layout, kills: raw }: { layout: number; kills: number }) {
    const kills = raw & 63;
    const levels = (raw >>> 6) & 2047;
    const brothers = BROTHERS.filter((_, i) => kills & (1 << i)).length;
    return {
        kills, levels, brothers, count: raw >>> 17, potential: levels + brothers * 2,
        tunnel: BROTHERS.findIndex((_, i) => (layout & 63) === 1 << i),
        locked: (layout >>> 10) & 65535,
        looted: !!(layout & (1 << 26)),
        puzzleSolved: (layout >>> 29) === 3,
    };
}

export function barrowsFields(values?: { layout: number; kills: number }) {
    return { layout: Number.isInteger(values?.layout), kills: Number.isInteger(values?.kills) };
}

export function supportsObservation(state: BotWorldState) {
    const prayers = state.prayers;
    return state.barrows === undefined && Number.isInteger(state.player?.lifeId) &&
        state.combatTargetTelemetryVersion === 2 && Number.isInteger(prayers?.prayerPoints) &&
        Number.isInteger(prayers?.prayerLevel) && Array.isArray(prayers?.activePrayers) &&
        prayers.activePrayers.length > 0 && prayers.activePrayers.every(v => typeof v === 'boolean');
}

export function progress({ sdk, standalone }: BarrowsContext) {
    const state = sdk.getState();
    const values = state?.barrows;
    if (standalone) {
        if (!state || !supportsObservation(state)) throw Error('Barrows observation source changed during the run.');
        return standalone.read();
    }
    const fields = barrowsFields(values);
    if (!values || !fields.layout || !fields.kills) {
        const missing = [!fields.layout && 'layout', !fields.kills && 'kills'].filter(Boolean).join(' and ');
        const build = state?.browserRevision;
        const label = build && /^[0-9a-f]{8}$/.test(build) ? 'Browser ' + build : 'The active game session';
        throw Error(label + ' is missing Barrows progress (' + missing + '). Cannot verify this run.');
    }
    return decodeProgress(values);
}
