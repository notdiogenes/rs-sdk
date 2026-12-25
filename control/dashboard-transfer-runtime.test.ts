import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dashboardCommands, type CommandExecution, type CommandStep, type FleetCommand } from './dashboard-commands';
import { prepareCollectionDonor, runBankTransfer } from './dashboard-command-actions';
import { abortable } from '../sdk/execution-context';

const names = ['Collector', 'First', 'Second', 'Third'] as const;
const target = { worldX: 3000, worldZ: 3300, level: 0 };
const coin = (count: number) => ({ id: 995, name: 'Coins', count, slot: 0 });
const catalog = { notes: new Map<number, number>(), stackable: new Set([995]) };
const success = { status: 'succeeded' as const, message: 'Verified transfer.' };
const item = { item: '995', quantity: 50, noted: false };
async function until(check: () => boolean) {
    const limit = Date.now() + 3000;
    while (!check()) {
        if (Date.now() > limit) throw new Error('Expected handoff did not occur.');
        await Bun.sleep(5);
    }
}
function collection(destination: 'bank' | 'here'): [CommandStep, ...CommandStep[]] {
    return names.slice(1).map(partner => ({
        command: { action: 'trade', partner, items: [item], transfer: { source: 'bank', destination, reserve: 100 } },
    })) as [CommandStep, ...CommandStep[]];
}

test.each(['short reserve', 'full bank', 'changed reserve', 'ready'])('Collect makes only the required room before travel · %s', async scenario => {
    const shark = { id: 385, name: 'Shark', count: scenario === 'short reserve' ? 4 : 5, slot: 0 };
    const bank = { isOpen: true, items: [shark] };
    const pack = Array.from({ length: 27 }, (_, slot) => ({ id: 1515, name: 'Yew logs', count: 1, slot }));
    const events: string[] = [];
    const session = {
        name: 'First',
        sdk: {
            getState: () => ({ bank, player: target, inGame: true }), getStateAge: () => 0,
            getInventory: () => pack,
        },
        bot: {
            async depositItem(entry: typeof shark, n: number) {
                assert.equal(n, 1);
                events.push('deposit');
                if (scenario === 'full bank') return { success: false, message: 'Bank is full.' };
                pack.splice(pack.indexOf(entry), 1);
                if (scenario === 'changed reserve') bank.items = [{ ...shark, count: 4 }];
                return { success: true };
            },
            async withdrawItem(_: unknown, n: number) {
                events.push('withdraw');
                assert.equal(pack.length, 25);
                for (let i = 0; i < n; i++) pack.push({ ...shark, count: 1, slot: pack.length });
                return { success: true };
            },
            async closeBank() { bank.isOpen = false; events.push('close'); return { success: true }; },
        },
    } as unknown as Parameters<typeof prepareCollectionDonor>[0];
    const run = prepareCollectionDonor(session, [{ item: '385', quantity: 3, noted: false }], 2,
        async () => { events.push('locate'); return target; }, catalog, () => {}, { immediate: true, report() {}, log() {} });
    if (scenario === 'ready') {
        assert.equal((await run).status, 'succeeded');
        assert.deepEqual(events, ['deposit', 'deposit', 'withdraw', 'close', 'locate']);
    } else {
        await assert.rejects(run, scenario === 'full bank' ? /Bank is full/ : /needs to keep/);
        assert.deepEqual(events, scenario === 'short reserve' ? ['close'] :
            scenario === 'full bank' ? ['deposit', 'close'] : ['deposit', 'deposit', 'close']);
    }
});

test.each([['bank', false, false], ['here', false, false], ['here', true, false], ['here', true, true]] as const)('three donors independently resume during %s collection (immediate: %s, teleport: %s)', async (destination, immediate, moving) => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-transfer-handoff-'));
    const commands = dashboardCommands(dir);
    const steps = collection(destination);
    const events: string[] = [];
    const destinations: { name: string; x: number; z: number; level: number }[] = [];
    const travel = names.slice(1).map(() => Promise.withResolvers<void>());
    const trade = names.slice(1).map(() => Promise.withResolvers<void>());
    const states = names.map((name, i) => ({
        name, player: { ...target, worldX: target.worldX + 20 * i, isDead: false }, tick: 100, revision: 100,
        inGame: true, bank: { isOpen: false, items: [coin(i ? 200 : 0)] },
        interface: { isOpen: false }, nearbyPlayers: [],
        nearbyNpcs: i ? [{ name: 'Banker', distance: 1, optionsWithIndex: [{ text: 'Bank', opIndex: 2 }] }] : [],
        pack: 0,
        // First must make one slot, Second can merge into an existing stack, Third has room.
        cargo: Array.from({ length: i === 1 ? 28 : i === 2 ? 27 : 0 }, (_, slot) =>
            ({ id: 1515, name: 'Yew logs', count: 1, slot: slot + (i === 2 ? 1 : 0) })),
        carried: i === 2 ? 7 : 0,
    }));
    let collectorTrades = 0;
    const sessions = states.map((state, i) => {
        const sdk = {
            getState: () => state, getStateAge: () => 0,
            getInventory: () => state.pack + state.carried
                ? [...state.cargo, coin(state.pack + state.carried)] : state.cargo,
            findNearbyPlayer: (pattern: RegExp) => {
                const other = states.find(s => pattern.test(s.name))!;
                return { name: other.name, distance: Math.abs(state.player.worldX - other.player.worldX), reachable: true };
            },
            async waitForCondition(check: (s: typeof state) => boolean) { assert.equal(check(state), true); },
        };
        return {
            name: state.name, sdk,
            bot: {
                async openBank() { state.bank.isOpen = true; return { success: true }; },
                async closeBank() { state.bank.isOpen = false; return { success: true }; },
                async withdrawItem(_: unknown, n: number) {
                    assert.ok(state.bank.isOpen && (state.carried || state.cargo.length < 28));
                    state.bank.items[0]!.count -= n; state.pack += n;
                    events.push('withdraw ' + state.name); return { success: true };
                },
                async depositItem(entry: ReturnType<typeof coin>, n: number) {
                    if (i) {
                        assert.ok(state.bank.isOpen);
                        assert.equal(entry.id, 1515);
                        assert.equal(n, 1);
                        state.cargo.splice(state.cargo.indexOf(entry), 1);
                        events.push('make room ' + state.name);
                        return { success: true };
                    }
                    state.bank.items[0]!.count += n; state.pack -= n;
                    events.push('deposit ' + n); return { success: true };
                },
                async travelTo(tile: { x: number; z: number; level: number }) {
                    const donor = i || states.findIndex(s => s.player.worldX === tile.x);
                    assert.ok(donor > 0);
                    assert.equal(!!i, destination === 'here');
                    events.push('travel ' + names[donor]);
                    destinations.push({ name: names[donor]!, ...tile });
                    await abortable(travel[donor - 1]!.promise);
                    Object.assign(state.player, { worldX: tile.x, worldZ: tile.z, level: tile.level });
                    return { success: true, message: 'Arrived' };
                },
                async trade(pattern: RegExp) {
                    const donor = i || states.findIndex(s => pattern.test(s.name));
                    if (!i) {
                        assert.equal(++collectorTrades, 1, 'Only one trade may control the collector');
                        events.push('trade ' + names[donor]);
                    }
                    await trade[donor - 1]!.promise;
                    state.pack += i ? -50 : 50;
                    if (!i) collectorTrades--;
                    return { success: true, message: 'Verified exact offer', gave: i ? [coin(50)] : [], received: i ? [] : [coin(50)] };
                },
            },
        } as unknown as Parameters<typeof runBankTransfer>[0];
    });
    const participants = names.map(name => ({ name, async hold(_signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) {
        assert.equal(force.aborted, immediate);
        events.push('hold ' + name); await ready(); events.push('resume ' + name);
    } })) as [{ name: string; hold: (signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) => Promise<void> }, ...Array<{
        name: string; hold: (signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) => Promise<void>;
    }>];
    const donor = (step: CommandStep) => {
        assert.equal(step.command.action, 'trade');
        return sessions[names.indexOf((step.command as Extract<FleetCommand, { action: 'trade' }>).partner as typeof names[number])]!;
    };
    try {
        const order = commands.submitSteps(steps, participants, async (step, execution) => {
            assert.equal(step.command.action, 'trade');
            const command = step.command as Extract<FleetCommand, { action: 'trade' }>;
            assert.equal(!!execution.preparedDelivery, destination === 'here');
            assert.equal(execution.immediate, immediate);
            return runBankTransfer(sessions[0]!, donor(step), execution.preparedDelivery
                ? { ...command, transfer: { ...command.transfer!, source: 'pack' } } : command,
                catalog, () => {}, execution, execution.preparedDelivery ? target : undefined);
        }, { id: crypto.randomUUID(), total: 3, position: 1 }, destination === 'here' ?
            (step, execution) => {
                assert.equal(execution.immediate, immediate);
                return prepareCollectionDonor(donor(step), [item], 100, async () => ({ ...states[0]!.player }), catalog, () => {}, execution);
            } : undefined, immediate);
        assert.equal(!!order.immediate, immediate);

        if (destination === 'bank') {
            await until(() => events.includes('travel First'));
            assert.ok(!events.includes('hold Second') && !events.includes('hold Third'));
            travel[0]!.resolve(); await until(() => events.includes('trade First')); trade[0]!.resolve();
            await until(() => !commands.busy('First') && events.includes('travel Second'));
            assert.ok(events.includes('resume First') && !events.includes('hold Third'));
            assert.ok(commands.busy('Collector'));
            travel[1]!.resolve(); await until(() => events.includes('trade Second')); trade[1]!.resolve();
            await until(() => !commands.busy('Second') && events.includes('travel Third'));
            travel[2]!.resolve(); await until(() => events.includes('trade Third')); trade[2]!.resolve();
        } else {
            await until(() => names.slice(1).every(name => events.includes('travel ' + name)));
            if (moving) {
                // All three are travelling when the collector teleports to another map region/floor.
                const teleported = { worldX: 2600, worldZ: 3100, level: 1 };
                Object.assign(states[0]!.player, teleported);
                await until(() => names.slice(1).every(name => destinations.some(d => d.name === name &&
                    d.x === teleported.worldX && d.z === teleported.worldZ && d.level === teleported.level)));
            }
            // The second donor arrives first, third next, and first last.
            travel[1]!.resolve(); await until(() => events.includes('trade Second'));
            travel[2]!.resolve(); travel[0]!.resolve();
            assert.ok(!events.includes('trade First') && !events.includes('trade Third'));
            if (moving) {
                // While Second is trading, First and Third have finished their
                // original routes but still need to follow the moving collector.
                await Bun.sleep(20);
                const next = { worldX: 2900, worldZ: 3500, level: 0 };
                Object.assign(states[0]!.player, next);
                await until(() => ['First', 'Third'].every(name => destinations.some(d => d.name === name &&
                    d.x === next.worldX && d.z === next.worldZ && d.level === next.level)));
                assert.ok(!events.includes('trade First') && !events.includes('trade Third'));
            }
            trade[1]!.resolve();
            await until(() => events.includes('resume Second') && events.includes('trade Third'));
            assert.ok(!commands.busy('Second') && commands.busy('Collector'));
            assert.ok(!events.includes('trade First'));
            trade[2]!.resolve();
            await until(() => events.includes('resume Third') && events.includes('trade First'));
            trade[0]!.resolve();
        }
        await until(() => names.every(name => !commands.busy(name)));
        assert.equal(commands.latest('Collector')?.status, 'succeeded');
        assert.equal(commands.latest('Collector')?.sequence?.position, 3);
        assert.equal(states[0]!.pack, destination === 'here' ? 150 : 0);
        assert.equal(states[0]!.bank.items[0]!.count, destination === 'bank' ? 150 : 0);
        assert.deepEqual(states.slice(1).map(s => [s.bank.items[0]!.count, s.pack]), [[150, 0], [150, 0], [150, 0]]);
        for (const name of names.slice(1)) {
            assert.equal(events.filter(e => e === 'withdraw ' + name).length, 1);
            assert.equal(events.filter(e => e === 'resume ' + name).length, 1);
            assert.equal(commands.latest(name)?.status, 'succeeded');
        }
        assert.deepEqual(events.filter(e => e.startsWith('make room')), ['make room First']);
        assert.ok(events.indexOf('make room First') < events.indexOf('withdraw First'));
        assert.equal(events.at(-1), 'resume Collector');
        assert.equal(order.parallelDelivery, destination === 'here' ? true : undefined);
        assert.equal(commands.recentEvents('Collector').filter(e => e.kind === 'succeeded').length, 3);
    } finally {
        travel.forEach(g => g.resolve()); trade.forEach(g => g.resolve());
        await until(() => names.every(name => !commands.busy(name)));
        rmSync(dir, { recursive: true, force: true });
    }
});

test.each(['distribution', 'restock', 'delivery distribution', 'delivery restock', 'repeated partner'] as const)('%s releases partners only after their final use', async mode => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-transfer-partner-'));
    const commands = dashboardCommands(dir);
    const events: string[] = [];
    const gates = [0, 1, 2].map(() => Promise.withResolvers<void>());
    const partners = mode === 'repeated partner' ? ['First', 'Second', 'First'] : names.slice(1);
    const steps = partners.map(partner => ({ command: { action: 'trade', partner, items: [item],
        transfer: { source: 'bank', destination: mode.startsWith('delivery') ? 'here' : 'bank', ...(mode.endsWith('restock') && { target: 100 }) } } })) as [CommandStep, ...CommandStep[]];
    const participants = [names[0], ...new Set(partners)].map(name => ({
        name, async hold(_signal: AbortSignal, ready: () => Promise<void>) {
            events.push('hold ' + name); await ready(); events.push('resume ' + name);
        },
    })) as [{ name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void> }, ...Array<{
        name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void>;
    }>];
    let started = 0;
    try {
        commands.submitSteps(steps, participants, async () => {
            const index = started++; await gates[index]!.promise; return success;
        }, { id: crypto.randomUUID(), total: 3, position: 1 });
        await until(() => started === 1);
        assert.ok(!events.includes('hold Second'));
        gates[0]!.resolve(); await until(() => started === 2);
        if (mode === 'repeated partner') assert.ok(commands.busy('First') && !events.includes('resume First'));
        else await until(() => !commands.busy('First'));
        gates[1]!.resolve(); await until(() => started === 3 && !commands.busy('Second'));
        if (mode === 'repeated partner') assert.equal(events.filter(e => e === 'hold First').length, 1);
        gates[2]!.resolve(); await until(() => participants.every(p => !commands.busy(p.name)));
        assert.equal(events.at(-1), 'resume Collector');
        assert.equal(commands.latest('Collector')?.status, 'succeeded');
    } finally { gates.forEach(g => g.resolve()); await until(() => participants.every(p => !commands.busy(p.name))); rmSync(dir, { recursive: true, force: true }); }
});

test('stopping a collection does not overwrite a released donor or launch later donors', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-transfer-stop-'));
    const commands = dashboardCommands(dir);
    const gate = Promise.withResolvers<void>();
    const held: string[] = [], resumed: string[] = [];
    const participants = names.map(name => ({ name, async hold(_signal: AbortSignal, ready: () => Promise<void>) {
        held.push(name); await ready(); resumed.push(name);
    } })) as [{ name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void> }, ...Array<{
        name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void>;
    }>];
    let calls = 0;
    try {
        const issued = commands.submitSteps(collection('bank'), participants, async (_step, execution: CommandExecution) => {
            if (++calls === 1) return success;
            await gate.promise;
            return { status: execution.signal?.aborted ? 'stopped' : 'succeeded', message: 'Second leg.' };
        }, { id: crypto.randomUUID(), total: 3, position: 1 });
        await until(() => calls === 2 && !commands.busy('First'));
        const prior = commands.latest('First');
        commands.stopCommand('Collector', issued.id);
        gate.resolve();
        await until(() => names.every(name => !commands.busy(name)));
        assert.equal(calls, 2);
        assert.ok(!held.includes('Third') && !resumed.includes('Third'));
        assert.deepEqual(commands.latest('First'), prior);
        assert.equal(commands.latest('Collector')?.status, 'stopped');
    } finally { gate.resolve(); await until(() => names.every(name => !commands.busy(name))); rmSync(dir, { recursive: true, force: true }); }
});

test.each(['prepare', 'trade'] as const)('parallel %s failure releases only the failed donor while other deliveries continue', async phase => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-delivery-failure-'));
    const commands = dashboardCommands(dir);
    const gates = names.slice(1).map(() => Promise.withResolvers<void>());
    const preparing: string[] = [];
    const resumed: string[] = [];
    const traded: string[] = [];
    const participants = names.map(name => ({ name, async hold(_signal: AbortSignal, ready: () => Promise<void>) {
        await ready(); resumed.push(name);
    } })) as [{ name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void> }, ...Array<{
        name: string; hold: (signal: AbortSignal, ready: () => Promise<void>) => Promise<void>;
    }>];
    try {
        commands.submitSteps(collection('here'), participants, async (step) => {
            assert.equal(step.command.action, 'trade');
            const partner = (step.command as Extract<FleetCommand, { action: 'trade' }>).partner;
            traded.push(partner);
            if (phase === 'trade' && partner === 'Second') return { status: 'uncertain', message: 'Trade outcome unverified.' };
            return success;
        }, { id: crypto.randomUUID(), total: 3, position: 1 }, async (step, execution) => {
            const partner = (step.command as Extract<FleetCommand, { action: 'trade' }>).partner;
            preparing.push(partner);
            await gates[names.indexOf(partner as typeof names[number]) - 1]!.promise;
            if (phase === 'prepare' && partner === 'Second') return { status: 'failed', message: 'Protected reserve unavailable.' };
            return execution.signal?.aborted ? { status: 'uncertain', message: 'Withdrawal needs reconciliation.' } : success;
        });
        await until(() => preparing.length === 3);
        gates[1]!.resolve(); await until(() => !commands.busy('Second'));
        assert.ok(commands.busy('First') && commands.busy('Third') && commands.busy('Collector'));
        assert.equal(commands.latest('Second')?.status, phase === 'prepare' ? 'failed' : 'uncertain');
        gates[0]!.resolve(); gates[2]!.resolve();
        await until(() => names.every(name => !commands.busy(name)));
        assert.deepEqual(traded.sort(), phase === 'prepare' ? ['First', 'Third'] : ['First', 'Second', 'Third']);
        assert.equal(commands.latest('Collector')?.status, phase === 'prepare' ? 'failed' : 'uncertain');
        assert.match(commands.latest('Collector')!.message, /Completed 2 of 3 deliveries/);
        assert.equal(commands.latest('First')?.status, 'succeeded');
        assert.equal(commands.latest('Third')?.status, 'succeeded');
        assert.deepEqual([...resumed].sort(), [...names].sort());
    } finally { gates.forEach(g => g.resolve()); await until(() => names.every(name => !commands.busy(name))); rmSync(dir, { recursive: true, force: true }); }
});


test('one Run now escalates an already-running collection, without touching a released donor', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-collection-now-'));
    const commands = dashboardCommands(dir);
    const waiting: string[] = [], interrupted: string[] = [], resumed: string[] = [];
    const trades: string[] = [];
    const participants = names.map((name, i) => ({ name, async hold(signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) {
        if (i > 1) {
            waiting.push(name);
            if (!force.aborted) await new Promise<void>((resolve, reject) => {
                force.addEventListener('abort', () => resolve(), { once: true });
                signal.addEventListener('abort', () => reject(signal.reason), { once: true });
            });
            interrupted.push(name);
        }
        await ready(); resumed.push(name);
    } })) as [
        { name: string; hold: (signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) => Promise<void> },
        ...Array<{ name: string; hold: (signal: AbortSignal, ready: () => Promise<void>, force: AbortSignal) => Promise<void> }>
    ];
    try {
        const order = commands.submitSteps(collection('here'), participants, async (step, execution) => {
            assert.equal(step.command.action, 'trade');
            if (step.command.partner !== 'First') assert.equal(execution.immediate, true);
            trades.push(step.command.partner);
            return success;
        }, { id: crypto.randomUUID(), total: 3, position: 1 }, async () => success);
        await until(() => waiting.length === 2 && !commands.busy('First'));
        const completed = commands.latest('First');
        assert.equal(commands.latest('Collector')?.status, 'running');
        assert.throws(() => commands.runNow('First', order.id), /no longer waiting/);
        assert.equal(commands.runNow('Collector', order.id).immediate, true);
        await until(() => names.every(name => !commands.busy(name)));
        assert.deepEqual(interrupted.sort(), ['Second', 'Third']);
        assert.deepEqual(trades.sort(), ['First', 'Second', 'Third']);
        assert.deepEqual(commands.latest('First'), completed);
        assert.deepEqual(resumed.sort(), [...names].sort());
        assert.equal(commands.latest('Collector')?.status, 'succeeded');
    } finally {
        if (commands.busy('Collector')) commands.stopCommand('Collector', commands.latest('Collector')!.id);
        await until(() => names.every(name => !commands.busy(name)));
        rmSync(dir, { recursive: true, force: true });
    }
});
