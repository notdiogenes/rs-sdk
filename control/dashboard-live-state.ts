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

// A requesting activity should prefer a usable external SDK, including one
// that publishes during a brief gateway interruption. Never wait for proof of
// closure: after a bounded retry the caller may use its normal VPS fallback.
export const browserLoginGraceMs = 15_000;
export const browserWorkGraceMs = 5000;

// The hosted frame must have been published after this managed client
// started: a recent frame from a previously closed browser is not a takeover.
export function newerBrowserState(reading: FleetStateReading | null | undefined, startedAt: string, now = Date.now()) {
    return fleetAvailability(reading) === 'live' && now - reading!.stateAge > Date.parse(startedAt);
}

export async function preferBrowserState(sample: () => ReturnType<typeof hostedBotState>,
    delay: (ms: number) => Promise<unknown> = Bun.sleep, graceMs = 1000) {
    const deadline = Date.now() + graceMs;
    let reading = await sample().catch(() => undefined);
    for (let waited = 0; waited < graceMs && fleetAvailability(reading) !== 'live';) {
        // Keep the original quick retry for ordinary reads, but let a login
        // that displaced a VPS or an opening window register its SDK first.
        const interval = Math.min(waited < 1000 ? 500 : 1000, graceMs - waited);
        if (waited >= 1000 && Date.now() >= deadline) break;
        await delay(interval);
        waited += interval;
        reading = await sample().catch(() => undefined);
    }
    return reading;
}

export function dashboardStateReader(runtimeDir?: string, sample = hostedBotState) {
    const pending = new Map<string, ReturnType<typeof hostedBotState>>();
    return async function readState(bot: string, directory: string, frame?: FleetStateFrame, browser = false): Promise<FleetStateReading | null> {
        // The browser publishes to the hosted gateway, even if a local pool
        // route from a previous VPS client has not been removed yet.
        if (frame && !browser) return fleetStateReading(frame);
        const key = `${bot}\0${directory}\0${browser ? 'browser' : 'managed'}`;
        let request = pending.get(key);
        if (!request) {
            request = sample(bot, directory, false, browser ? undefined : runtimeDir).finally(() => pending.delete(key));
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
