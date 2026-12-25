import type { PickpocketResult } from '../../sdk/types';

export interface PocketOptions {
    stunAlchemy?: boolean;
    coordinatePockets?: boolean;
}

export function pocketOptions(env: Readonly<Record<string, string | undefined>>): PocketOptions {
    return {
        stunAlchemy: env.RS_ACTIVITY_PICKPOCKET_ALCH === '1',
        coordinatePockets: env.RS_ACTIVITY_PICKPOCKET_COORDINATE === '1',
    };
}

// The failure line precedes damage by two ticks. The interaction sent on the
// last locked tick reaches the server on the first unlocked tick. A client
// missing the initial message gets the conservative recovery window.
export function pocketCooldown(result: PickpocketResult, name: string, tick: number) {
    if (result.reason !== 'stunned') return 0;
    const duration = /^hero$/i.test(name) ? 10 : 8;
    return result.failureTick === undefined ? duration + 3 :
        Math.max(0, duration + 1 - Math.max(0, tick - result.failureTick));
}
