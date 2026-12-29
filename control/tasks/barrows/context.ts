import type { ScriptContext } from '../../../sdk/runner';

export type BarrowsContext = Pick<ScriptContext, 'sdk' | 'bot'> & {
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

export function progress({ sdk }: BarrowsContext) {
    const values = sdk.getState()?.barrows;
    if (!values || !Number.isInteger(values.layout) || !Number.isInteger(values.kills))
        throw Error('The active game session is missing Barrows progress. Refresh the Fleet Desk game window or reconnect the Lite client, then retry.');
    return decodeProgress(values);
}
