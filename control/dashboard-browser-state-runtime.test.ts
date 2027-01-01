import { expect, test } from 'bun:test';
import { dashboardStateReader, preferBrowserState } from './dashboard-live-state';
import type { hostedBotState } from './hosted-bot';

const sample = (tick: number, botStatus: 'active' | 'stale' | 'dead' = 'active') => ({
    state: { tick, inGame: true, player: {} },
    stateAge: botStatus === 'stale' ? 11_000 : 25,
    botStatus,
}) as unknown as NonNullable<Awaited<ReturnType<typeof hostedBotState>>>;

test('browser diagnostics bypass local frames and local gateway routes; managed reads retain them', async () => {
    const routes: Array<string | undefined> = [];
    const reader = dashboardStateReader('/runtime', async (_bot, _dir, _unregistered, runtime) => {
        routes.push(runtime);
        return sample(runtime ? 10 : 20);
    });
    const frame = { state: sample(30).state, at: Date.now() } as unknown as Parameters<typeof reader>[2];
    const [managed, browser] = await Promise.all([
        reader('Scout', '/bot'),
        reader('Scout', '/bot', frame, true),
    ]);
    expect(routes).toEqual(['/runtime', undefined]);
    expect(managed?.state?.tick).toBe(10);
    expect(browser?.state?.tick).toBe(20);
    expect((await reader('Scout', '/bot', frame))?.state?.tick).toBe(30);
    expect(routes).toEqual(['/runtime', undefined]);
});

test('browser selection retries transient errors, then allows VPS when no SDK is available', async () => {
    let reads = 0;
    const live = await preferBrowserState(async () => {
        if (++reads === 1) throw new Error('transient gateway error');
        return reads === 2 ? sample(1, 'stale') : sample(2);
    }, async () => {});
    expect(live?.state?.tick).toBe(2);
    expect(reads).toBe(3);
    reads = 0;
    const absent = await preferBrowserState(async () => { reads++; return null; }, async () => {});
    expect(absent).toBeNull();
    expect(reads).toBe(3);
});
