import { expect, test } from 'bun:test';
import { executionContext } from '../../sdk/execution-context';
import type { ScriptContext } from '../../sdk/runner';
import { resolveItemSupply } from './supply-sources';

function fixture() {
    let held = 0;
    const state = { inGame: true, player: { lifeId: 1, isDead: false } };
    const ctx = { sdk: { getState: () => state, getStateAge: () => 0 } } as ScriptContext;
    const calls: [string, number][] = [];
    return {
        ctx, state, calls, count: () => held,
        source: (id: string, amount: number) => ({
            id,
            async acquire(missing: number) {
                calls.push([id, missing]);
                held += amount;
            },
        }),
    };
}

test('audited acquisition tries only eligible sources and requests the residual stack', async () => {
    const f = fixture();
    const result = await resolveItemSupply(f.ctx, {
        name: 'Test stock', target: 6, count: f.count,
        sources: [
            { ...f.source('ineligible', 2), unavailable: () => 'Requires another skill level' },
            f.source('bank', 2), f.source('empty-shop', 0), f.source('next-shop', 4), f.source('unneeded', 6),
        ],
    });
    expect(f.calls).toEqual([['bank', 6], ['empty-shop', 4], ['next-shop', 4]]);
    expect(result).toMatchObject({ count: 6, shortage: 0, source: 'next-shop', failures: [{ source: 'empty-shop' }] });
});

test('only an explicitly recoverable source error advances to another provider', async () => {
    const f = fixture();
    const missing = new Error('Spawn empty');
    const stock = {
        name: 'Test stock', count: f.count, sources: [
            { id: 'spawn', async acquire() { throw missing; }, recover: (error: unknown) => error === missing },
            f.source('bank', 1),
        ],
    };
    await expect(resolveItemSupply(f.ctx, stock)).resolves.toMatchObject({ shortage: 0, source: 'bank' });
    const other = fixture();
    await expect(resolveItemSupply(other.ctx, { ...stock, count: other.count,
        sources: [{ id: 'spawn', async acquire() { throw missing; } }, other.source('bank', 1)],
    })).rejects.toThrow('Spawn empty');
    expect(other.calls).toEqual([]);
});

test('a life change or cancellation prevents dispatching a fallback', async () => {
    const f = fixture();
    const second = f.source('bank', 1);
    await expect(resolveItemSupply(f.ctx, {
        name: 'Test stock', count: f.count,
        sources: [{ id: 'life-change', async acquire() { f.state.player.lifeId++; } }, second],
    })).rejects.toThrow('same living player');
    const controller = new AbortController();
    controller.abort(new Error('Stopped'));
    await expect(executionContext.run({ signal: controller.signal }, () => resolveItemSupply(f.ctx, {
        name: 'Test stock', count: f.count, sources: [second],
    }))).rejects.toThrow('Stopped');
    expect(f.calls).toEqual([]);
});

test('price comparable sources only after the bank and use the remaining requirement', async () => {
    const f = fixture();
    const estimate = (risk: number) => (missing: number) => {
        expect(missing).toBe(1);
        return { work: 1, travel: risk ? 1 : 3, coins: 0, risk };
    };
    const result = await resolveItemSupply(f.ctx, {
        name: 'Test stock', target: 3, count: f.count,
        weights: { work: 1, travel: 1, coins: 1, risk: 4 },
        sources: [f.source('bank', 2),
            { ...f.source('blocked', 1), unavailable: () => 'No access', estimate: () => { throw new Error('blocked'); } },
            { ...f.source('short', 1), estimate: estimate(2) },
            { ...f.source('safe', 1), estimate: estimate(0) },
            f.source('restock', 1)],
    });
    expect(f.calls).toEqual([['bank', 3], ['safe', 1]]);
    expect(result.shortage).toBe(0);
});

test('exhaustion reports both unavailable and ineffective sources', async () => {
    const f = fixture();
    const result = await resolveItemSupply(f.ctx, {
        name: 'Test stock', count: f.count, sources: [
            { ...f.source('merchant', 1), unavailable: () => 'Missing access' }, f.source('spawn', 0),
        ],
    });
    expect(result.blocker).toContain('merchant (Missing access)');
    expect(result.blocker).toContain('spawn (No item gain observed)');
    expect(f.calls).toEqual([['spawn', 1]]);
});

test('external stock at the checkpoint prevents a second dispatch after a lost reply', async () => {
    const f = fixture();
    let received = 0;
    await resolveItemSupply(f.ctx, {
        name: 'Test stock', count: () => received,
        sources: [f.source('first', 0), f.source('fallback', 1)],
        checkpoint: async () => { received = 1; },
    });
    expect(f.calls).toEqual([['first', 1]]);
});

test('Doric resolves three items independently through the same mine and retries only a short fill', async () => {
    const { ctx } = fixture();
    const bag = new Map<number, number>();
    const requests: [number, number][] = [];
    const ores = [[434, 'Clay', 6], [436, 'Copper ore', 4], [440, 'Iron ore', 2]] as const;
    async function gather() {
        const shortages = [];
        for (const [id, name, target] of ores) {
            const count = () => bag.get(id) ?? 0;
            const result = await resolveItemSupply(ctx, {
                name, target, count,
                sources: [{
                    id: 'doric-mine',
                    async acquire(missing) {
                        requests.push([id, missing]);
                        // A successful interaction still leaves one copper ore outstanding.
                        const gained = id === 436 && count() === 0 ? missing - 1 : missing;
                        bag.set(id, count() + gained);
                    },
                }],
            });
            shortages.push(result.shortage);
        }
        return shortages;
    }

    expect(await gather()).toEqual([0, 1, 0]);
    expect(await gather()).toEqual([0, 0, 0]);
    expect(await gather()).toEqual([0, 0, 0]);
    expect(requests).toEqual([[434, 6], [436, 4], [440, 2], [436, 1]]);
    expect([...bag]).toEqual([[434, 6], [436, 4], [440, 2]]);
});
