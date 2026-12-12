import { readFleetGateway } from './fleet-gateway';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';

export const hostedBotName = /^[A-Za-z0-9][A-Za-z0-9 ]{0,11}$/;
export const isFreshBotState = (age: number) => Number.isFinite(age) && age >= 0 && age <= 10_000;

export async function botCredentials(bot: string, directory: string) {
    const contents = await Bun.file(join(directory, 'bot.env')).text();
    const values = new Map<string, string>();
    for (const raw of contents.split('\n')) {
        const line = raw.trim();
        const separator = line.indexOf('=');
        if (line.startsWith('#') || separator < 1) continue;
        values.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
    }
    const username = values.get('BOT_USERNAME');
    const password = values.get('PASSWORD');
    const server = values.get('SERVER');
    if (username !== bot || !password || server !== 'rs-sdk.maxbittker.com' || values.has('GATEWAY_URL')) {
        throw new Error('Expected a matching bot.env for the hosted demo server, with no GATEWAY_URL override');
    }
    return { username, password };
}

export async function gatewayCredentials(bot: string, directory: string, runtimeDir?: string) {
    const { username, password } = await botCredentials(bot, directory);
    const local = readFleetGateway(runtimeDir, username, password);
    return { username, password: local?.password ?? password, gatewayUrl: local?.gatewayUrl ?? 'wss://rs-sdk.maxbittker.com/gateway' };
}

export async function hostedBotState(bot: string, directory: string, allowUnregistered = false, runtimeDir?: string) {
    const { username, password, gatewayUrl } = await gatewayCredentials(bot, directory, runtimeDir);
    const url = new URL(`/state/${encodeURIComponent(username)}`, gatewayUrl);
    const local = url.protocol === 'ws:';
    url.protocol = local ? 'http:' : 'https:';
    // Only the hosted engine needs credentials in the query string.
    if (!local) url.searchParams.set('password', password);
    const response = await fetch(url, { signal: AbortSignal.timeout(7000), redirect: 'error',
        ...(local && { headers: { Authorization: 'Bearer ' + password } }) });
    if (response.status === 404 || (allowUnregistered && response.status === 401)) return null;
    if (!response.ok) throw new Error('Game gateway request failed');
    return await response.json() as {
        state: BotWorldState | null;
        stateAge: number;
        botStatus?: 'active' | 'stale' | 'dead';
    };
}
