import type { FleetBankFrame, FleetStateFrame, FleetTransportFrame, FleetViewState } from '../sdk/fleet-telemetry';
import type { BankItem, BotWorldState } from '../sdk/types';
import { gatewayCredentials, hostedBotState, isFreshBotState } from './hosted-bot';

export type FleetStateReading = {
    state: (FleetViewState & { bank?: BotWorldState['bank'] }) | null;
    stateAge: number;
    botStatus?: 'active' | 'stale' | 'dead';
};

export function fleetStateReading(frame: FleetStateFrame): FleetStateReading {
    const stateAge = Date.now() - frame.at;
    return { state: frame.state, stateAge, botStatus: isFreshBotState(stateAge) ? 'active' : 'stale' };
}

export function fleetAvailability(result: FleetStateReading | null | undefined) {
    if (result === undefined) return 'unavailable';
    if (result?.botStatus === 'stale') return 'stale';
    if (!result || result.botStatus === 'dead' || !result.state?.inGame || !result.state.player) return 'offline';
    return isFreshBotState(result.stateAge) ? 'live' : 'stale';
}

export function dashboardClientFeed(recordBank: (items: BankItem[], at: number) => void) {
    let frame: FleetStateFrame | undefined;
    let transport: FleetTransportFrame | undefined;
    function receive(message: unknown) {
        const update = message as FleetBankFrame | FleetStateFrame | FleetTransportFrame | null;
        if (update?.type === 'fleet-state' && Number.isSafeInteger(update.at) && (!frame || update.at >= frame.at)) {
            frame = update;
        }
        if (update?.type === 'fleet-bank' && Number.isSafeInteger(update.at) && Array.isArray(update.items)) {
            try { recordBank(update.items, update.at); }
            catch { console.error('Could not save the bank snapshot'); }
        }
        if (update?.type === 'fleet-transport' && Number.isSafeInteger(update.at) && /^[a-f0-9-]{36}$/.test(update.probe) &&
            Number.isSafeInteger(update.packetAgeMs)) transport = update;
    }
    return { receive, state: () => frame, transport: () => transport };
}

export function dashboardStateReader(runtimeDir?: string) {
    const pending = new Map<string, ReturnType<typeof hostedBotState>>();
    return async function readState(bot: string, directory: string, frame?: FleetStateFrame): Promise<FleetStateReading | null> {
        if (frame) return fleetStateReading(frame);
        const key = `${bot}\0${directory}`;
        let request = pending.get(key);
        if (!request) {
            request = hostedBotState(bot, directory, false, runtimeDir).finally(() => pending.delete(key));
            pending.set(key, request);
        }
        return request;
    };
}

// A liveness check for an already attached adapter. Never use this as a
// world snapshot, a finish receipt or evidence that it is safe to stop.
export async function localGatewayActive(bot: string, directory: string, runtimeDir: string): Promise<boolean> {
    const { username, password, gatewayUrl } = await gatewayCredentials(bot, directory, runtimeDir);
    const url = new URL(`/status/${encodeURIComponent(username)}`, gatewayUrl);
    if (url.protocol !== 'ws:' || url.hostname !== '127.0.0.1') return false;
    url.protocol = 'http:';
    const response = await fetch(url, { signal: AbortSignal.timeout(1000), redirect: 'error',
        headers: { Authorization: 'Bearer ' + password } });
    if (!response.ok) return false;
    const status = await response.json() as { status?: string; inGame?: boolean; player?: object; stateAge?: number };
    return status.status === 'active' && status.inGame === true && !!status.player &&
        typeof status.stateAge === 'number' && isFreshBotState(status.stateAge) && status.stateAge <= 2000;
}
