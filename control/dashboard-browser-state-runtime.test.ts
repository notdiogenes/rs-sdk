import { expect, test } from 'bun:test';
import { browserLoginGraceMs, dashboardStateReader, newerBrowserState, preferBrowserState } from './dashboard-live-state';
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

test('a browser taking over a logged-out managed client can publish well after the first three samples', async () => {
    let reads = 0, waited = 0;
    const live = await preferBrowserState(async () => ++reads <= 7 ? null : sample(42),
        async ms => { waited += ms; }, browserLoginGraceMs);
    expect(live?.state?.tick).toBe(42);
    expect(waited).toBe(6000);
    reads = waited = 0;
    const absent = await preferBrowserState(async () => { reads++; return null; },
        async ms => { waited += ms; }, browserLoginGraceMs);
    expect(absent).toBeNull();
    expect(waited).toBe(browserLoginGraceMs);
    expect(reads).toBe(17);
});

test('an old hosted frame cannot displace an already-running local managed client', () => {
    const now = Date.now(), startedAt = new Date(now - 1000).toISOString();
    expect(newerBrowserState({ ...sample(1), stateAge: 2000 }, startedAt, now)).toBe(false);
    expect(newerBrowserState(sample(2, 'stale'), startedAt, now)).toBe(false);
    expect(newerBrowserState(sample(3), startedAt, now)).toBe(true);
});
