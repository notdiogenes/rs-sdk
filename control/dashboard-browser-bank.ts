import { BotSDK } from '../sdk/index';
import type { BankItem, BotWorldState } from '../sdk/types';
import { gatewayCredentials, isFreshBotState } from './hosted-bot';

type Credentials = Awaited<ReturnType<typeof gatewayCredentials>>;

// Browser clients do not send the managed Lite runner's fleet-bank IPC.
// Subscribe to their hosted world stream instead of sampling an open modal
// on the dashboard refresh interval. This socket never owns gameplay control.
export function observeBrowserBank(
    credentials: () => Promise<Credentials>,
    recordBank: (items: BankItem[], at: number) => void,
    retryMs = 1000,
) {
    let stopped = false;
    let sdk: BotSDK | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = retryMs;
    let latestAt = 0;
    let lastContents: string | undefined;

    function record(state: BotWorldState, at: number) {
        if (!Number.isSafeInteger(at) || at < latestAt || !isFreshBotState(Date.now() - at)) return;
        latestAt = at;
        if (!state.inGame || !state.player || !state.bank?.isOpen || !Array.isArray(state.bank.items)) {
            lastContents = undefined;
            return;
        }
        const contents = JSON.stringify(state.bank.items);
        if (contents === lastContents) return;
        try {
            recordBank(state.bank.items, at);
            lastContents = contents;
        } catch {
            // Leave this frame eligible for another attempt on the next update.
            console.error('Could not save the browser bank snapshot');
        }
    }

    function retry() {
        if (stopped || timer) return;
        timer = setTimeout(() => {
            timer = undefined;
            void connect();
        }, retryDelay);
        timer.unref();
        retryDelay = Math.min(retryDelay * 2, 30_000);
    }

    async function connect() {
        if (stopped) return;
        let connection: BotSDK | undefined;
        try {
            const { username, password, gatewayUrl } = await credentials();
            if (stopped) return;
            connection = sdk = new BotSDK({
                botUsername: username, password, gatewayUrl,
                connectionMode: 'observe', autoLaunchBrowser: false,
                autoReconnect: false, readyTimeout: 0, showChat: false,
            });
            const current = connection;
            lastContents = undefined;
            current.onStateUpdate(state => {
                if (!stopped && sdk === current) record(state, current.getStateReceivedAt());
            });
            current.onConnectionStateChange(state => {
                if (stopped || sdk !== current) return;
                if (state === 'disconnected') {
                    sdk = undefined;
                    retry();
                }
            });
            await current.connect();
            if (!stopped && sdk === current) retryDelay = retryMs;
        } catch {
            if (connection && sdk === connection) {
                sdk = undefined;
                void connection.disconnect().catch(() => {});
            }
            retry();
        }
    }

    void connect();
    return {
        stop() {
            stopped = true;
            clearTimeout(timer);
            const current = sdk;
            sdk = undefined;
            void current?.disconnect().catch(() => {});
        },
    };
}
