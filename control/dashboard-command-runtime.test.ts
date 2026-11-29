import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { exactTradeOffer, resolveCommandItems } from './dashboard-command-actions';
import { dashboardCommands, parseFleetCommand } from './dashboard-commands';

const trade = parseFleetCommand({ action: 'trade', partner: 'A Vagrant',
    items: [{ item: 'sharks', quantity: 500, noted: true }] })!;

async function until(check: () => boolean) {
    const deadline = Date.now() + 1000;
    while (!check()) {
        if (Date.now() >= deadline) throw new Error('Timed out waiting for the command.');
        await Bun.sleep(5);
    }
}

test('a trade holds both activities before execution and releases both after it', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-command-test-'));
    try {
        const commands = dashboardCommands(dir);
        const partnerReady = Promise.withResolvers<void>();
        const transfer = Promise.withResolvers<void>();
        const log: string[] = [];
        const order = commands.submit(trade, [
            { name: 'A Bohemian', async hold(_signal, run) { log.push('sender ready'); await run(); log.push('sender resumed'); } },
            { name: 'A Vagrant', async hold(_signal, run) { await partnerReady.promise; log.push('recipient ready'); await run(); log.push('recipient resumed'); } },
        ], async () => {
            log.push('trade started');
            await transfer.promise;
            return { status: 'succeeded', message: 'Confirmed both inventories.' };
        });
        await until(() => log.length === 1);
        expect(log).toEqual(['sender ready']);
        expect(commands.latest('a vagrant')?.status).toBe('waiting');
        expect(() => commands.submit(trade, [{ name: 'A Vagrant', hold: async () => {} }], async () => {
            throw new Error('A competing command must not execute.');
        })).toThrow('already has a temporary command');

        partnerReady.resolve();
        await until(() => log.includes('trade started'));
        expect(commands.latest('A Bohemian')?.status).toBe('running');
        expect(log).toEqual(['sender ready', 'recipient ready', 'trade started']);

        transfer.resolve();
        await until(() => !commands.busy('A Vagrant'));
        expect(commands.latest('A Vagrant')).toMatchObject({ id: order.id, status: 'succeeded' });
        expect(log.slice(3).sort()).toEqual(['recipient resumed', 'sender resumed']);
        expect(dashboardCommands(dir).latest('A Bohemian')).toMatchObject({ status: 'succeeded' });
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a failed handoff releases the other bot without starting the trade', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-command-test-'));
    try {
        const commands = dashboardCommands(dir);
        const ready = Promise.withResolvers<void>();
        let resumed = false;
        let executed = false;
        commands.submit(trade, [
            { name: 'A Bohemian', async hold(_signal, run) { ready.resolve(); await run(); resumed = true; } },
            { name: 'A Vagrant', async hold() { await ready.promise; throw new Error('Recipient activity ended.'); } },
        ], async () => {
            executed = true;
            return { status: 'succeeded', message: 'Unexpected execution.' };
        });
        await until(() => !commands.busy('A Bohemian'));
        expect(resumed).toBe(true);
        expect(executed).toBe(false);
        expect(commands.latest('A Bohemian')).toMatchObject({ status: 'failed', message: 'Recipient activity ended.' });
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('command quantities are positive and noted transfers resolve and verify exact item IDs', () => {
    expect(parseFleetCommand({ action: 'deposit', items: [{ item: 'Shark', quantity: 0 }] })).toBeNull();
    expect(parseFleetCommand({ action: 'withdraw', items: [{ item: 'Shark', quantity: 1.5 }] })).toBeNull();
    if (trade.action !== 'trade') throw new Error('Expected a trade command.');
    const shark = { slot: 1, id: 385, count: 650, name: 'Shark' };
    const note = { slot: 2, id: 386, count: 500, name: 'Shark' };
    const notes = new Map([[shark.id, note.id]]);
    const prepared = resolveCommandItems([shark, note], trade.items, false, notes);
    expect(prepared).toEqual([{ id: note.id, carriedId: note.id, quantity: 500, name: 'Shark' }]);
    expect(resolveCommandItems([shark], trade.items, true, notes)[0]?.carriedId).toBe(note.id);
    expect(exactTradeOffer([note], prepared)).toBe(true);
    expect(exactTradeOffer([{ ...shark, count: note.count }], prepared)).toBe(false);
    expect(exactTradeOffer([{ ...note, count: note.count + 1 }], prepared)).toBe(false);
    expect(exactTradeOffer([note, shark], prepared)).toBe(false);
    expect(() => resolveCommandItems([shark], trade.items, false, notes)).toThrow('noted sharks');
});
