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
