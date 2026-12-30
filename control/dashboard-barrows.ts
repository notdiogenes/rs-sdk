import { fleetAvailability } from './dashboard-live-state';
import { hostedBotState } from './hosted-bot';
import { barrowsFields, supportsObservation } from './tasks/barrows/context';

/** Query only on request. The dashboard's compact player feed omits the activity fields. */
export function barrowsDiagnostic(runtimeDir?: string, read = hostedBotState) {
    return async (profile: { name: string; directory: string }) => {
        const sample = await read(profile.name, profile.directory, false, runtimeDir).catch(() => undefined);
        const availability = fleetAvailability(sample);
        if (availability !== 'live' || !sample?.state) return { availability, ready: false };
        const state = sample.state;
        const fields = barrowsFields(state.barrows);
        const source = fields.layout && fields.kills ? 'native' : supportsObservation(state) ? 'observed' : null;
        return {
            availability, tick: state.tick, ageMs: sample.stateAge,
            ready: source !== null, source, ...fields,
            browserRevision: typeof state.browserRevision === 'string' && /^[0-9a-f]{8}$/.test(state.browserRevision)
                ? state.browserRevision : null,
            journalPresent: state.questJournal !== undefined,
            priestEntryPresent: state.questJournal?.[8115] !== undefined,
            lifeIdPresent: Number.isInteger(state.player?.lifeId),
            combatTelemetryV2: state.combatTargetTelemetryVersion === 2,
        };
    };
}
