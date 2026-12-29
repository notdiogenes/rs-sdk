import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { BotActions } from '../sdk/actions';
import { BotSDK } from '../sdk';
import type { BotWorldState } from '../sdk/types';
import { exactTradeOffer, resolveCommandItems, runBankTransfer, runFleetTrade, runFleetTravel, tradeCapacityIssue } from './dashboard-command-actions';
import { dashboardCommands, parseFleetCommand, type CommandSequence, type CommandStep, type FleetCommand } from './dashboard-commands';
import { deferredDeposits } from './dashboard-deferred-deposits';
import type { RuntimeCall } from './dashboard-runtime-transport';

const trade = parseFleetCommand({ action: 'trade', partner: 'A Vagrant',
    items: [{ item: 'sharks', quantity: 500, noted: true }] });
if (trade?.action !== 'trade') throw new Error('Expected the trade fixture to parse.');
const tradeObservation = { tick: 100, revision: 120, inGame: true, nearbyPlayers: [] };

async function until(check: () => boolean) {
    const deadline = Date.now() + 1000;
    while (!check()) {
        if (Date.now() >= deadline) throw new Error('Timed out waiting for the command.');
        await Bun.sleep(5);
    }
}

test('travel accepts whole-number X and Y coordinates and validates an exact bank preset', () => {
    expect(parseFleetCommand({ action: 'travel', x: 3000, y: 3500 })).toEqual({ action: 'travel', x: 3000, y: 3500 });
    expect(parseFleetCommand({ action: 'travel', x: 3092, y: 3243, bank: true }))
        .toEqual({ action: 'travel', x: 3092, y: 3243, bank: true });
    expect(parseFleetCommand({ action: 'travel', x: 2384, y: 4458, bank: true }))
        .toEqual({ action: 'travel', x: 2384, y: 4458, bank: true });
    expect(parseFleetCommand({ action: 'travel', x: 3152, y: 9578, bank: true })).toBeNull();
    expect(parseFleetCommand({ action: 'travel', x: 3093, y: 3243, bank: true })).toBeNull();
    expect(parseFleetCommand({ action: 'travel', x: 3208, y: 3220, level: 2 }))
        .toEqual({ action: 'travel', x: 3208, y: 3220, level: 2 });
    expect(parseFleetCommand({ action: 'travel', x: 3092, y: 3243, bank: true, level: 1 })).toBeNull();
    expect(parseFleetCommand({ action: 'travel', x: 3000, y: 3500, level: 4 })).toBeNull();
    for (const x of [-1, 16_384, 3000.5, '3000', null]) {
        expect(parseFleetCommand({ action: 'travel', x, y: 3500 })).toBeNull();
    }
});

test('travel verifies the exact destination tile on the intended floor', async () => {
    const state = { inGame: true, player: { worldX: 3082, worldZ: 3250, level: 0, isDead: false } };
    const progress: string[] = [];
    const walks: number[][] = [];
    let landOnTarget = false;
    const session = {
        sdk: { getState: () => state },
        bot: { async travelTo({ x, z, level }: { x: number; z: number; level: number }) {
            walks.push([x, z, level]);
            state.player.worldX = x;
            state.player.worldZ = landOnTarget ? z : z - 1;
            return { success: true, message: 'Arrived' };
        } },
    } as Parameters<typeof runFleetTravel>[0];
    const bank = { action: 'travel', x: 3092, y: 3243, bank: true } as const;
    const report = (message: string) => progress.push(message);
    await expect(runFleetTravel(session, bank, report)).rejects.toThrow('Could not confirm arrival at Draynor Bank');
    landOnTarget = true;
    await expect(runFleetTravel(session, bank, report)).resolves.toEqual({
        status: 'succeeded', message: 'Arrived at Draynor Bank (3092, 3243) on floor 0.',
    });
    state.player.level = 1;
    await expect(runFleetTravel(session, bank, report)).rejects.toThrow('on floor 0');
    await expect(runFleetTravel(session, { action: 'travel', x: 3102, y: 3225 }, report)).resolves.toEqual({
        status: 'succeeded', message: 'Arrived at (3102, 3225) on floor 1.',
    });
    await expect(runFleetTravel(session, { action: 'travel', x: 3102, y: 3225, level: 2 }, report))
        .rejects.toThrow('on floor 2');
    expect(walks).toEqual([[3092, 3243, 0], [3092, 3243, 0], [3092, 3243, 0], [3102, 3225, 1], [3102, 3225, 2]]);
    expect(progress).toContain('Travelling to Draynor Bank (3092, 3243).');
});

test.each([
    ['Aubury scatter tile', false, { worldX: 3253, worldZ: 3403, level: 0 }, ['portal', 'bank from 3253,3403']],
    ['Cromperty scatter tile', false, { worldX: 2686, worldZ: 3322, level: 0 }, ['portal', 'bank from 2686,3322']],
    ['live mine approach', true, { worldX: 2685, worldZ: 3323, level: 0 }, ['portal', 'bank from 2685,3323']],
    ['Sedridor basement', false, { worldX: 3106, worldZ: 9572, level: 0 }, ['portal', 'ladder', 'bank from 3105,3162']],
    ['no movement', false, null, null],
    ['wrong floor', false, { worldX: 2684, worldZ: 3322, level: 1 }, null],
    ['outside every landing area', false, { worldX: 2687, worldZ: 3322, level: 0 }, null],
    ['the reported route to Varrock West Bank', false, { worldX: 3253, worldZ: 3403, level: 0 }, ['portal', 'bank from 3253,3403']],
] as const)('Fleet travel from the essence mine handles %s', async (label, liveApproach, landing, expectedSteps) => {
    const varrock = label === 'the reported route to Varrock West Bank';
    const state = { inGame: true, player: { worldX: varrock ? 2926 : 2889, worldZ: varrock ? 4818 : 4815, level: 0, lifeId: 1, isDead: false } };
    const portal = { x: varrock ? 2933 : 2889, z: varrock ? 4815 : 4813 };
    const bank = { x: varrock ? 3185 : 3092, z: varrock ? 3436 : 3243 };
    const steps: string[] = [];
    const progress: string[] = [];
    const sdk = new BotSDK({ botUsername: 'essence-route-test' });
    const canRouteToTile = sdk.canRouteToTile.bind(sdk);
    Object.assign(sdk, {
        getState: () => state,
        canRouteToTile: (...args: Parameters<BotSDK['canRouteToTile']>) =>
            liveApproach ? Promise.resolve(false) : canRouteToTile(...args),
        async scanNearbyLocs(radius: number) {
            expect(radius).toBe(liveApproach ? 36 : 8);
            if (state.player.worldZ > 6400) {
                return [{ id: 2148, x: 3103, z: 9576, level: 0, reachable: true, optionsWithIndex: [{ text: 'Climb-up', opIndex: 1 }] }];
            }
            return [{ id: 2492, ...portal, level: 0, distance: 2, reachable: true, optionsWithIndex: [{ text: 'Use', opIndex: 1 }] }];
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            if (id === 2492) {
                expect([x, z, op]).toEqual([portal.x, portal.z, 1]);
                expect([state.player.worldX, state.player.worldZ]).toEqual(varrock ? [2932, 4815] : [2889, liveApproach ? 4815 : 4814]);
                steps.push('portal');
                if (landing) Object.assign(state.player, landing);
            } else {
                expect([x, z, id, op]).toEqual([3103, 9576, 2148, 1]);
                expect(steps).toEqual(['portal']);
                steps.push('ladder');
                Object.assign(state.player, { worldX: 3105, worldZ: 3162 });
            }
            return { success: true };
        },
        async waitForCondition(ready: (snapshot: BotWorldState) => boolean) {
            if (!ready(state as BotWorldState)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    const bot = new BotActions(sdk);
    Object.assign(bot, { async _walkToRoute(x: number, z: number, tolerance: number, level: number) {
        expect(level).toBe(state.player.level);
        expect(tolerance).toBe(0);
        if (x === bank.x && z === bank.z) steps.push(`bank from ${state.player.worldX},${state.player.worldZ}`);
        Object.assign(state.player, { worldX: x, worldZ: z });
        return { success: true };
    } });
    const run = runFleetTravel({ sdk, bot }, { action: 'travel', x: bank.x, y: bank.z, bank: true }, message => progress.push(message));
    if (expectedSteps) {
        await expect(run).resolves.toMatchObject({ status: 'succeeded' });
        expect(steps).toEqual([...expectedSteps]);
        expect(progress).toContain(`Landed at (${landing?.worldX}, ${landing?.worldZ}) on floor 0 after using the essence mine portal.`);
    } else {
        await expect(run).rejects.toThrow('Could not confirm a landing from the essence mine portal');
        expect(steps).toEqual(['portal']);
        expect(progress.some(message => message.startsWith('Landed at'))).toBe(false);
    }
});

test('a trade holds both activities, records their command events, and releases both after it', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-command-test-'));
    try {
        const commands = dashboardCommands(dir);
        const partnerReady = Promise.withResolvers<void>();
        const transfer = Promise.withResolvers<void>();
        const senderResume = Promise.withResolvers<void>();
        const recipientResume = Promise.withResolvers<void>();
        const log: string[] = [];
        const order = commands.submit(trade, [
            { name: 'A Bohemian', async hold(_signal, run) {
                log.push('sender ready');
                await run();
                await senderResume.promise;
                log.push('sender resumed');
            } },
            { name: 'A Vagrant', async hold(_signal, run) {
                await partnerReady.promise;
                log.push('recipient ready');
                await run();
                await recipientResume.promise;
                log.push('recipient resumed');
            } },
        ], async ({ report, log: diagnostic }) => {
            report('Travelling to Varrock West Bank.', 'A Bohemian');
            diagnostic('Trade meeting point at (3185, 3436) on floor 0.', 'A Vagrant');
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
        expect(commands.latest('A Bohemian')).toMatchObject({ status: 'running', message: 'A Bohemian · Travelling to Varrock West Bank.' });
        expect(log).toEqual(['sender ready', 'recipient ready', 'trade started']);

        transfer.resolve();
        await until(() => commands.latest('A Bohemian')?.resuming === true);
        expect(commands.latest('A Vagrant')).toMatchObject({ id: order.id, status: 'succeeded', resuming: true });
        senderResume.resolve();
        await until(() => !commands.busy('A Bohemian'));
        expect(commands.latest('A Bohemian')?.resuming).toBeUndefined();
        expect(commands.latest('A Vagrant')?.resuming).toBe(true);
        recipientResume.resolve();
        await until(() => !commands.busy('A Vagrant'));
        expect(commands.latest('A Vagrant')).toMatchObject({ id: order.id, status: 'succeeded' });
        expect(log.slice(3).sort()).toEqual(['recipient resumed', 'sender resumed']);
        const reopened = dashboardCommands(dir);
        expect(reopened.latest('A Bohemian')).toMatchObject({ status: 'succeeded' });
        const events = reopened.recentEvents('a bohemian');
        expect(events).toEqual(reopened.recentEvents('A Vagrant'));
        expect(events.map(({ actor, kind, message }) => [actor, kind, message])).toEqual([
            [null, 'succeeded', 'Confirmed both inventories.'],
            ['A Vagrant', 'diagnostic', 'Trade meeting point at (3185, 3436) on floor 0.'],
            ['A Bohemian', 'progress', 'Travelling to Varrock West Bank.'],
            [null, 'progress', 'Connecting to the game client.'],
            ['A Vagrant', 'diagnostic', 'Released game control to the command.'],
            ['A Bohemian', 'diagnostic', 'Released game control to the command.'],
            [null, 'queued', 'Waiting for the running activities to reach safe checkpoints.'],
        ]);
        expect(events.every(event => event.commandId === order.id && event.action === 'trade' && Number.isFinite(Date.parse(event.at)))).toBe(true);
        const next = reopened.submit({ action: 'travel', x: 3185, y: 3436 }, [
            { name: 'A Bohemian', idle: true, hold: (_signal, run) => run() },
        ], async () => ({ status: 'succeeded', message: 'Arrived.' }));
        await until(() => !reopened.busy('A Bohemian'));
        expect(reopened.latest('A Bohemian')?.id).toBe(next.id);
        expect(reopened.recentEvents('A Bohemian').filter(event => event.commandId === order.id)).toEqual(events);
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
        expect(commands.recentEvents('A Bohemian')[0]).toMatchObject({ kind: 'failed', message: 'Recipient activity ended.' });
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test.each(['succeeded', 'failed', 'uncertain'] as const)(
    'the travel → trade sequence keeps both plans held when trade is %s',
    async outcome => {
        const dir = mkdtempSync(join(process.cwd(), '.fleet-sequence-test-'));
        const confirm = Promise.withResolvers<void>();
        try {
            const commands = dashboardCommands(dir);
            const giver = 'A Bohemian';
            const receiver = 'A Pirate';
            const log: string[] = [];
            const destination = { worldX: 3092, worldZ: 3243, level: 0 };
            const position = { worldX: 2634, worldZ: 3290, level: 0 };
            const coins = { id: 995, name: 'Coins', count: 52_500_000, slot: 0 };
            const participant = (name: string) => ({ name, async hold(_signal: AbortSignal, run: () => Promise<void>) {
                log.push(`held ${name}`);
                await run();
                log.push(`resumed ${name}`);
                if (name === giver) Object.assign(position, { worldX: 2972, worldZ: 3286 });
            } });
            function session(name: string, sending: boolean) {
                const state = { ...tradeObservation, player: sending ? position : destination, bank: { isOpen: false, items: [] } };
                return {
                    name,
                    sdk: {
                        getState: () => state, getStateAge: () => 0,
                        getInventory: () => sending ? [coins] : [],
                        findNearbyPlayer: () => ({ distance: 0 }),
                        async waitForCondition(ready: (snapshot: typeof state) => boolean) { expect(ready(state)).toBe(true); },
                    },
                    bot: {
                        async travelTo({ x, z, level }: { x: number; z: number; level: number }) {
                            log.push('travel arrived');
                            Object.assign(position, { worldX: x, worldZ: z, level });
                            return { success: true, message: 'Arrived' };
                        },
                        async openBank() { state.bank.isOpen = true; return { success: true }; },
                        async closeBank() { state.bank.isOpen = false; return { success: true }; },
                        async trade(_partner: RegExp, options: { accept(offer: typeof coins[]): boolean }) {
                            expect(options.accept(sending ? [] : [coins])).toBe(true);
                            await confirm.promise;
                            const accepted = outcome === 'succeeded' || outcome === 'uncertain' && sending;
                            return { success: accepted, message: accepted ? 'Traded' : 'Declined', reason: 'declined',
                                gave: accepted && sending ? [coins] : [], received: accepted && !sending ? [coins] : [] };
                        },
                    },
                } as unknown as Parameters<typeof runFleetTrade>[0];
            }
            const senderSession = session(giver, true);
            const recipientSession = session(receiver, false);
            let submissions = 0;
            const call = ((operation: string, bot: string, steps: [CommandStep, ...CommandStep[]], sequence: CommandSequence) => {
                if (operation === 'commandBusy') return commands.busy(bot);
                if (operation === 'command') return commands.latest(bot);
                if (operation === 'controlMode') return 'managed';
                if (operation !== 'submitCommandSequence') throw new Error(operation);
                submissions++;
                return commands.submitSteps(steps, [participant(giver), participant(receiver)], ({ command }, execution) => {
                    if (command.action === 'travel') return runFleetTravel(senderSession, command, execution.report);
                    if (command.action !== 'trade') throw new Error('Unexpected action.');
                    expect(position).toEqual(destination);
                    log.push('trade started at Draynor Bank');
                    return runFleetTrade(senderSession, recipientSession, command.items, { notes: new Map(), stackable: new Set([995]) },
                        () => {}, execution.report, false, execution.log);
                }, sequence);
            }) as unknown as RuntimeCall;
            const queue = deferredDeposits(dir, call);
            const steps: CommandStep[] = [
                { command: { action: 'travel', x: 3092, y: 3243, bank: true } },
                { command: { action: 'trade', partner: receiver, items: [{ item: 'Coins', quantity: coins.count, noted: false }] } },
            ];
            if (outcome !== 'succeeded') steps.push({ command: { action: 'travel', x: 2656, y: 3283 } });
            const order = await queue.enqueueSequence(giver, steps);
            await Promise.all([queue.poll(), deferredDeposits(dir, call).poll()]);
            await until(() => log.includes('trade started at Draynor Bank'));
            expect(log).toEqual([`held ${giver}`, `held ${receiver}`, 'travel arrived', 'trade started at Draynor Bank']);
            expect(queue.latest(giver, commands.latest(giver))).toMatchObject({ status: 'running', sequence: { id: order.id, position: 2 } });
            expect(commands.busy(receiver)).toBe(true);
            confirm.resolve();
            await until(() => !commands.busy(giver) && !commands.busy(receiver));
            await queue.poll();
            await queue.poll();
            expect(submissions).toBe(1);
            expect(log.slice(4).sort()).toEqual([`resumed ${giver}`, `resumed ${receiver}`]);
            expect(log.filter(event => event === 'travel arrived')).toHaveLength(1);
            expect(queue.pending(giver)).toBe(false);
            expect(queue.latest(giver, commands.latest(giver))).toMatchObject({ status: outcome, sequence: { position: 2 } });
            const events = commands.recentEvents(giver);
            const arrivals = events.filter(event => event.kind === 'succeeded' && event.action === 'travel');
            expect(arrivals).toHaveLength(1);
            expect(events[0]).toMatchObject({ kind: outcome, action: 'trade' });
            expect(events[0]?.commandId).not.toBe(arrivals[0]?.commandId);
        } finally {
            confirm.resolve();
            rmSync(dir, { recursive: true, force: true });
        }
    },
);

test('a later bank-only action cannot retry the sequence after travel has succeeded', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-sequence-test-'));
    try {
        const commands = dashboardCommands(dir);
        const observed: Array<FleetCommand['action'] | 'resumed'> = [];
        const travel = { action: 'travel', x: 3092, y: 3243 } as const;
        const deposit = { action: 'deposit', items: [{ item: 'Coins', quantity: 100, noted: false }] } satisfies FleetCommand;
        commands.submitSteps([
            { command: travel }, { command: deposit, waitForBank: true }, { command: travel },
        ], [{ name: 'Scout', async hold(_signal, run) { await run(); observed.push('resumed'); } }],
        async ({ command, waitForBank }) => {
            observed.push(command.action);
            if (waitForBank) return { status: 'failed', retryAtBank: true, message: 'The bot is no longer at a nearby bank.' };
            return { status: 'succeeded', message: 'Arrived.' };
        }, { id: crypto.randomUUID(), position: 1, total: 3 });
        await until(() => !commands.busy('Scout'));
        expect(observed).toEqual(['travel', 'deposit', 'resumed']);
        expect(commands.latest('Scout')).toMatchObject({ status: 'failed', sequence: { position: 2 },
            message: 'The bot is no longer at a nearby bank. Remaining actions skipped.' });
        expect(commands.latest('Scout')?.retryAtBank).toBeUndefined();
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('editing the upcoming trade during travel changes the action that executes', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-sequence-test-'));
    const travelFinished = Promise.withResolvers<void>();
    const tradeFinished = Promise.withResolvers<void>();
    const acted: FleetCommand[] = [];
    try {
        const commands = dashboardCommands(dir);
        const visit = { action: 'travel', x: 3012, y: 3355 } as const;
        const sequence = { id: crypto.randomUUID(), position: 1, total: 2 };
        const order = commands.submitSteps([{ command: visit }, { command: trade }],
            [{ name: 'A Bohemian', hold: (_signal, run) => run() }, { name: 'A Vagrant', hold: (_signal, run) => run() }],
            async ({ command }) => {
                acted.push(command);
                await (command.action === 'travel' ? travelFinished.promise : tradeFinished.promise);
                return { status: 'succeeded', message: 'Verified.' };
            }, sequence);
        const revision = order.editRevision;
        await until(() => acted.length === 1);
        expect(() => commands.editStep('A Bohemian', order.id, 1, visit, revision)).toThrow('already started');
        expect(() => commands.editStep('A Vagrant', order.id, 2, trade, revision)).toThrow('no longer be edited');
        expect(() => commands.editStep('A Bohemian', order.id, 2, { ...trade, partner: 'A Pirate' }, revision)).toThrow('fixed');
        const edited = { ...trade, bankRecipientItems: true } as const;
        commands.editStep('A Bohemian', order.id, 2, edited, revision);
        expect(commands.latest('A Vagrant')?.steps?.[1]?.command).toEqual(edited);
        expect(() => commands.editStep('A Bohemian', order.id, 2, trade, revision)).toThrow('settings changed');
        travelFinished.resolve();
        await until(() => acted.length === 2);
        expect(acted[1]).toEqual(edited);
        expect(() => commands.editStep('A Bohemian', order.id, 2, trade, commands.latest('A Bohemian')?.editRevision))
            .toThrow('already started');
        tradeFinished.resolve();
        await until(() => !commands.busy('A Bohemian'));
        expect(commands.latest('A Bohemian')?.steps?.[1]?.command).toEqual(edited);
    } finally { travelFinished.resolve(); tradeFinished.resolve(); rmSync(dir, { recursive: true, force: true }); }
});

test.each([false, true])('stopping a queue releases participants and skips trade (travel started: %s)', async travelStarted => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-sequence-test-'));
    const reached: string[] = [];
    try {
        const commands = dashboardCommands(dir);
        const order = commands.submitSteps([{ command: { action: 'travel', x: 3012, y: 3355 } }, { command: trade }], [
            { name: 'A Bohemian', async hold(signal, run) {
                if (!travelStarted) {
                    await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
                    signal.throwIfAborted();
                }
                await run();
                reached.push('sender resumed');
            } },
            { name: 'A Vagrant', async hold(_signal, run) { await run(); reached.push('recipient resumed'); } },
        ], async ({ command }, { signal }) => {
            reached.push(command.action);
            await new Promise(resolve => signal!.addEventListener('abort', resolve, { once: true }));
            signal!.throwIfAborted();
            throw new Error('The command should have stopped.');
        }, { id: crypto.randomUUID(), position: 1, total: 2 });
        if (travelStarted) await until(() => reached.includes('travel'));
        expect(commands.stopCommand('A Bohemian', order.id)?.stopping).toBe(true);
        await until(() => !commands.busy('A Bohemian') && !commands.busy('A Vagrant'));
        expect(commands.latest('A Bohemian')).toMatchObject({ status: 'stopped', sequence: { position: 1 },
            message: 'Stopped by request. Remaining actions skipped.' });
        expect(reached.sort()).toEqual(travelStarted ? ['recipient resumed', 'sender resumed', 'travel'] : ['recipient resumed']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Run now interrupts both participants of the exact waiting command and reports progress', async () => {
    const dir = mkdtempSync(join(process.cwd(), '.fleet-command-test-'));
    try {
        const commands = dashboardCommands(dir);
        const finish = Promise.withResolvers<void>();
        const held: string[] = [];
        const hold = (name: string) => ({ name, async hold(_signal: AbortSignal, run: () => Promise<void>, force: AbortSignal) {
            await new Promise<void>(resolve => force.addEventListener('abort', () => resolve(), { once: true }));
            held.push(name);
            await run();
        } });
        const order = commands.submit(trade, [hold('A Bohemian'), hold('A Vagrant')], async ({ immediate, report }) => {
            expect(immediate).toBe(true);
            expect(held).toHaveLength(2);
            report('Travelling to the recipient.');
            await finish.promise;
            return { status: 'succeeded', message: 'Traded the items.' };
        });
        expect(() => commands.runNow('A Pirate', order.id)).toThrow('no longer waiting');
        expect(() => commands.runNow('A Bohemian', crypto.randomUUID())).toThrow('no longer waiting');
        expect(commands.runNow('a vagrant', order.id)).toMatchObject({ id: order.id, immediate: true, status: 'waiting' });
        await until(() => commands.latest('A Bohemian')?.status === 'running');
        expect(commands.list()).toEqual(['A Bohemian', 'A Vagrant'].map(bot => ({
            bot, command: expect.objectContaining({ id: order.id, status: 'running', message: 'Travelling to the recipient.' }),
        })));
        expect(() => commands.runNow('A Bohemian', order.id)).toThrow('no longer waiting');
        finish.resolve();
        await until(() => !commands.busy('A Bohemian'));
        expect(commands.latest('A Vagrant')).toMatchObject({ status: 'succeeded', message: 'Traded the items.' });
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

test('recipient capacity accounts for separate items, new stacks, existing stacks and overflow', () => {
    const fill = Array.from({ length: 27 }, (_, id) => ({ id, count: 1 }));
    const note = { id: 386, name: 'Shark', quantity: 500 };
    const shark = { id: 385, name: 'Shark', quantity: 2 };
    const stackable = new Set([note.id]);
    expect(tradeCapacityIssue(fill, [note], stackable)).toBeUndefined();
    expect(tradeCapacityIssue(fill, [shark], stackable)).toBe('has 1 free backpack slot and needs 2 for this trade.');
    expect(tradeCapacityIssue([...fill, { id: note.id, count: 1 }], [note], stackable)).toBeUndefined();
    expect(tradeCapacityIssue([...fill, { id: shark.id, count: 1 }], [note], stackable)).toBe('has 0 free backpack slots and needs 1 for this trade.');
    expect(tradeCapacityIssue([{ id: note.id, count: 2_147_483_646 }], [note], stackable))
        .toBe('cannot fit 500 × Shark in the existing stack.');
});

test.each([true, false])('opt-in trade makes verified room before opening (deposit succeeds: %s)', async deposited => {
    const state = { ...tradeObservation, player: { worldX: 3200, worldZ: 3300, level: 0 }, bank: { isOpen: false, items: [{ id: 1005 }] } };
    const recipient = Array.from({ length: 28 }, (_, slot) => ({ id: 1000 + slot, count: 1, slot, name: `Item ${slot}` }));
    const traded = [{ id: 386, name: 'Shark', count: 500, slot: 0 }];
    const events: string[] = [];
    const sdk = {
        getState: () => state,
        getStateAge: () => 0,
        findNearbyPlayer: () => ({ distance: 1 }),
        async waitForCondition(ready: (snapshot: typeof state) => boolean) { expect(ready(state)).toBe(true); },
    };
    const giver = {
        name: 'A Bohemian', sdk: { ...sdk, getInventory: () => traded },
        bot: { async trade() { events.push('sender trade'); return { success: true, message: 'Traded', gave: traded, received: [] }; } },
    } as unknown as Parameters<typeof runFleetTrade>[0];
    const receiver = {
        name: 'A Vagrant', sdk: { ...sdk, getInventory: () => recipient },
        bot: {
            async openBank() { state.bank.isOpen = true; events.push('open bank'); return { success: true }; },
            async closeBank() { state.bank.isOpen = false; events.push('close bank'); return { success: true }; },
            async depositItem(item: typeof recipient[number], amount: number) {
                expect(item.id).toBe(1005);
                expect(amount).toBe(1);
                events.push('deposit');
                if (deposited) recipient.splice(5, 1);
                return { success: deposited, message: deposited ? 'Deposited' : 'Bank is full.' };
            },
            async trade(_sender: RegExp, options: { accept(items: typeof traded): boolean }) {
                expect(options.accept(traded)).toBe(true);
                events.push('recipient trade');
                return { success: true, message: 'Traded', gave: [], received: traded };
            },
        },
    } as unknown as Parameters<typeof runFleetTrade>[1];
    const command = parseFleetCommand({ ...trade, bankRecipientItems: true });
    if (command?.action !== 'trade') throw new Error('Expected an opt-in trade.');
    expect(command.bankRecipientItems).toBe(true);
    const run = runFleetTrade(giver, receiver, command.items, { notes: new Map([[385, 386]]), stackable: new Set([386]) },
        () => {}, () => {}, command.bankRecipientItems);
    if (deposited) {
        await expect(run).resolves.toMatchObject({ status: 'succeeded' });
        expect(recipient).toHaveLength(27);
        expect(events).toEqual(['open bank', 'deposit', 'close bank', 'sender trade', 'recipient trade']);
    } else {
        await expect(run).rejects.toThrow('Bank is full. The trade did not open.');
        expect(events).toEqual(['open bank', 'deposit', 'close bank']);
    }
});

test.each([[500, 'surface'], [175, 'surface'], [0, 'surface'], [500, 'essence mine']] as const)(
    'the trade chooses the meeting bank with %i noted sharks initially carried from the %s', async (carried, start) => {
    const log: string[] = [];
    const diagnostics: { message: string; actor?: string }[] = [];
    const note = { id: 386, name: 'Shark', slot: 0, count: 500 };
    const giverInventory: (typeof note)[] = carried > 0 ? [{ ...note, count: carried }] : [];
    const bankStock = { ...note, id: 385, count: 500 - carried };
    const recipientInventory = Array.from({ length: 28 }, (_, id) => ({ id, count: 1 }));
    const senderBanks = carried < 500;
    const bankVisit = senderBanks ? ['sender opened the bank', 'sender closed the bank'] : [];
    const withdrawal = carried < 500 ? ['sender opened the bank', `withdrew ${500 - carried} noted sharks`, 'sender closed the bank'] : [];
    const fixture = (name: string, sending: boolean, worldX: number) => {
        const underground = sending && start === 'essence mine';
        const state = { ...tradeObservation, player: { worldX: underground ? 2926 : worldX, worldZ: underground ? 4818 : 3300, level: 0 },
            bank: { isOpen: false, items: sending ? [bankStock] : [] } };
        const role = sending ? 'sender' : 'receiver';
        return {
            name,
            sdk: {
                getState: () => state,
                getStateAge: () => 0,
                getInventory: () => sending ? giverInventory : recipientInventory,
                findNearbyPlayer: () => log.includes('meeting bank reached') ? { distance: 1 } : null,
                async waitForCondition(ready: (snapshot: typeof state) => boolean) { expect(ready(state)).toBe(true); },
            },
            bot: {
                async openBank() { state.player.worldX = sending ? 3103 : 3200; state.bank.isOpen = true; log.push(role + ' opened the bank'); return { success: true }; },
                async closeBank() { state.bank.isOpen = false; log.push(role + ' closed the bank'); return { success: true }; },
                async withdrawItem(item: typeof bankStock, quantity: number, options: { asNote: boolean }) {
                    expect(item.id).toBe(bankStock.id);
                    expect(options.asNote).toBe(true);
                    expect(quantity).toBe(500 - carried);
                    bankStock.count -= quantity;
                    giverInventory.splice(0, giverInventory.length, { ...note, count: carried + quantity });
                    log.push(`withdrew ${quantity} noted sharks`);
                },
                async travelTo(destination: { x: number; z: number; level: number }, options: { tolerance: number }) {
                    expect(sending).toBe(!senderBanks);
                    expect(destination).toEqual({ x: senderBanks ? 3103 : 3200, z: 3300, level: 0 });
                    expect(options.tolerance).toBe(1);
                    expect(log).toEqual(senderBanks ? withdrawal : ['receiver opened the bank', 'receiver closed the bank']);
                    if (underground) expect(state.player).toEqual({ worldX: 2926, worldZ: 4818, level: 0 });
                    log.push('meeting bank reached');
                    return { success: true };
                },
                async trade(_partner: RegExp, options: { accept(offer: typeof note[]): boolean }) {
                    expect(giverInventory).toEqual([note]);
                    expect(options.accept(sending ? [] : [note])).toBe(true);
                    log.push(name + ' traded');
                    return { success: true, message: 'Traded', gave: sending ? [note] : [], received: sending ? [] : [note] };
                },
            },
        } as unknown as Parameters<typeof runFleetTrade>[0];
    };
    const giver = fixture('A Bohemian', true, 3100);
    const receiver = fixture('A Vagrant', false, 3190);
    const catalog = { notes: new Map([[385, 386]]), stackable: new Set([386]) };
    const run = () => runFleetTrade(giver, receiver, trade.items, catalog, () => {}, () => {}, false,
        (message, actor) => diagnostics.push({ message, actor }));
    await expect(run()).rejects.toThrow('A Vagrant has 0 free backpack slots and needs 1');
    expect(log).toEqual(bankVisit);
    log.length = 0;
    recipientInventory.pop();
    if (carried === 175) {
        const mixedForms = [...trade.items, { item: 'Shark', noted: false, quantity: 1 }];
        await expect(runFleetTrade(giver, receiver, mixedForms, catalog, () => {}, () => {}))
            .rejects.toThrow('needs 326 × Shark from the bank and has 325');
        expect(log).toEqual(bankVisit);
        log.length = 0;
    }
    await expect(run()).resolves.toMatchObject({ status: 'succeeded' });
    expect(log).toEqual([...(senderBanks ? withdrawal : ['receiver opened the bank', 'receiver closed the bank']), 'meeting bank reached',
        'A Bohemian traded', 'A Vagrant traded']);
    expect(diagnostics).toContainEqual(senderBanks
        ? { actor: 'A Bohemian', message: 'Trade meeting point at (3103, 3300) on floor 0.' }
        : { actor: 'A Vagrant', message: 'Trade meeting point at (3200, 3300) on floor 0.' });
    expect(diagnostics).toContainEqual({ actor: 'A Bohemian', message: 'Trade action succeeded · Traded · Gave 500 × item 386 · received none' });
    expect(diagnostics).toContainEqual({ actor: 'A Vagrant', message: 'Trade action succeeded · Traded · Gave none · received 500 × item 386' });
    if (carried < 500) expect(diagnostics).toContainEqual({ actor: 'A Bohemian',
        message: `Verified withdrawal of ${500 - carried} × Shark (inventory item 386, count ${carried} to 500).` });
});

test('a sender withdrawing at Falador keeps the meeting there when the recipient must bank one item', async () => {
    const falador = { worldX: 3011, worldZ: 3355, level: 0 };
    const recipientTile = { worldX: 2834, worldZ: 3331, level: 1 };
    const coins = { id: 995, name: 'Coins', slot: 0, count: 7_300_000 };
    const giverInventory = [{ ...coins, count: 996 }];
    const recipientInventory = Array.from({ length: 28 }, (_, slot) => ({ id: 1436 + slot, name: slot ? 'Carried item' : 'Rune essence', slot, count: 1 }));
    const events: string[] = [];
    const diagnostics: string[] = [];
    function client(name: string, giver: boolean) {
        const state = { ...tradeObservation, player: { ...(giver ? falador : recipientTile) },
            bank: { isOpen: false, items: giver ? [coins] : [recipientInventory[0]!] } };
        return {
            name,
            sdk: {
                getState: () => state, getStateAge: () => 0, getInventory: () => giver ? giverInventory : recipientInventory,
                findNearbyPlayer: () => events.includes('recipient reached Falador') ? { distance: 1 } : null,
                async waitForCondition(check: (snapshot: typeof state) => boolean) { expect(check(state)).toBe(true); },
            },
            bot: {
                async travelTo(tile: { x: number; z: number; level: number }) {
                    expect(giver).toBe(false);
                    expect(tile).toEqual({ x: falador.worldX, z: falador.worldZ, level: falador.level });
                    if (state.player.level === 1) {
                        Object.assign(state.player, { worldX: 3048, worldZ: 3232, level: 0 });
                        events.push('recipient landed at Port Sarim');
                        return { success: false, message: 'Gangplank landing was not confirmed.' };
                    }
                    Object.assign(state.player, falador);
                    events.push('recipient reached Falador');
                    return { success: true };
                },
                async openBank() {
                    expect(state.player).toEqual(falador);
                    events.push(name + ' opened Falador bank');
                    state.bank.isOpen = true;
                    return { success: true };
                },
                async closeBank() { state.bank.isOpen = false; return { success: true }; },
                async depositItem(item: typeof coins, quantity: number) {
                    expect([item.name, quantity]).toEqual(['Rune essence', 1]);
                    recipientInventory.shift();
                    events.push('banked one rune essence');
                    return { success: true, message: 'Deposited.' };
                },
                async withdrawItem(_item: typeof coins, quantity: number) {
                    expect(quantity).toBe(7_299_004);
                    giverInventory[0] = coins;
                },
                async trade(_partner: RegExp, options: { accept(offer: typeof coins[]): boolean }) {
                    expect(options.accept(giver ? [] : [coins])).toBe(true);
                    return { success: true, message: 'Traded.', gave: giver ? [coins] : [], received: giver ? [] : [coins] };
                },
            },
        } as unknown as Parameters<typeof runFleetTrade>[0];
    }
    await expect(runFleetTrade(client('A Vagabond', true), client('A Pirate', false), [{ item: '995', quantity: coins.count, noted: false }],
        { notes: new Map(), stackable: new Set([995]) }, () => {}, () => {}, true, message => diagnostics.push(message)))
        .resolves.toMatchObject({ status: 'succeeded' });
    expect(events).toEqual(['A Vagabond opened Falador bank', 'recipient landed at Port Sarim', 'recipient reached Falador',
        'A Pirate opened Falador bank', 'banked one rune essence']);
    expect(diagnostics).toContain('Trade meeting point at (3011, 3355) on floor 0.');
});

test('trade diagnostics preserve each client view when the partner check times out', async () => {
    const diagnostics: { actor?: string; message: string }[] = [];
    const sendName = 'A Bohemian';
    const receiveName = 'A Vagrant';
    const sharks = [{ id: 386, name: 'Shark', count: 500, slot: 0 }];
    function client(name: string, partner: string, tick: number, age: number, observations: (boolean | null)[]) {
        const state = { ...tradeObservation, tick, player: { worldX: 2586, worldZ: 3418, level: 0 },
            bank: { isOpen: false }, nearbyPlayers: [] as { name: string }[] };
        let observation = observations[0] ?? null;
        if (observation !== null) state.nearbyPlayers = [{ name: partner }];
        return {
            name,
            sdk: {
                getState: () => state,
                getStateAge: () => age,
                getInventory: () => name === sendName ? sharks : [],
                findNearbyPlayer(pattern: RegExp) {
                    expect(pattern.test(partner)).toBe(true);
                    return observation === null ? null : { name: partner, index: 42, x: 2587, z: 3418, distance: 1, reachable: observation };
                },
                async waitForCondition(ready: (snapshot: typeof state) => boolean, timeout: number) {
                    if (state.bank.isOpen && ready(state)) return;
                    expect(timeout).toBe(10_000);
                    for (observation of observations) {
                        state.tick++;
                        state.nearbyPlayers = observation === null ? [] : [{ name: partner }];
                        if (ready(state)) return;
                    }
                    throw new Error('waitForCondition timed out');
                },
            },
            bot: {
                async openBank() { state.bank.isOpen = true; return { success: true }; },
                async closeBank() { state.bank.isOpen = false; return { success: true }; },
                async trade() { throw new Error('The trade must not open before the check passes.'); },
            },
        } as unknown as Parameters<typeof runFleetTrade>[0];
    }
    const sender = client(sendName, receiveName, 101, 20, [null, false, false]);
    const receiver = client(receiveName, sendName, 98, 800, [true]);
    const catalog = { notes: new Map([[385, 386]]), stackable: new Set([386]) };
    await expect(runFleetTrade(sender, receiver, trade.items, catalog, () => {}, () => {}, false,
        (message, actor) => diagnostics.push({ message, actor })))
        .rejects.toThrow('Partner check failed for A Bohemian (client flagged partner unreachable)');
    expect(diagnostics.filter(({ message }) => message.startsWith('Trade check changed'))).toEqual([
        { actor: sendName, message: expect.stringContaining('Saw A Vagrant at (2587, 3418), player index 42, distance 1, reachable false') },
    ]);
    expect(diagnostics).toContainEqual({ actor: sendName, message: expect.stringContaining('Initial trade check for A Vagrant · no matching nearby player') });
    expect(diagnostics).toContainEqual({ actor: sendName, message: expect.stringContaining('tick 104, revision 120, state age 20 ms') });
    expect(diagnostics).toContainEqual({ actor: receiveName, message: expect.stringContaining('Trade check passed. Latest observation for A Bohemian · ready') });
    expect(diagnostics).toContainEqual({ actor: receiveName, message: expect.stringContaining('tick 99, revision 120, state age 800 ms') });
});

test('daily command settings reject manual, noted and off-site requests', () => {
    const transfer = { action: 'trade', partner: 'Scout', items: [{ item: '563', quantity: 50 }], bankTransfer: true };
    expect(parseFleetCommand(transfer)).toMatchObject({ bankTransfer: true });
    expect(parseFleetCommand({ ...transfer, manualRecipient: true })).toBeNull();
    expect(parseFleetCommand({ ...transfer, items: [{ ...transfer.items[0], noted: true }] })).toBeNull();
    const trip = { action: 'travel', level: 0, x: 2599, y: 3491, coalPlanRevision: 'saved' } as const;
    expect(parseFleetCommand(trip)).toEqual(trip);
    expect(parseFleetCommand({ ...trip, level: 1 })).toBeNull();
    expect(parseFleetCommand({ ...trip, x: 3185 })).toBeNull();
    expect(parseFleetCommand({ ...trip, coalPlanRevision: '' })).toBeNull();
});

test.each(['success', 'withdraw', 'trade', 'deposit', 'collect', 'restock', 'reserve', 'overfill', 'pack-short', 'keep-carried', 'pack-bank', 'pack-pack', 'deliver', 'deliver-moved', 'deliver-retry', 'deliver-full',
    'deliver-collect', 'deliver-reserve', 'deliver-restock', 'deliver-overfill', 'deliver-changed'])('bank transfer verifies each leg · %s', async stop => {
    const delivery = stop.startsWith('deliver');
    const item = { id: 563, name: 'Law rune', slot: 0, count: 50 };
    const events: string[] = [];
    function player(name: string, giving: boolean) {
        const state = { ...tradeObservation, player: { worldX: delivery && !giving ? 2900 : 3185, worldZ: 3436, level: 0 },
            bank: { isOpen: false, items: [item] }, interface: { isOpen: false } };
        let tradeAttempts = 0;
        const stack = { ...item, count: giving && ['pack-bank','pack-pack'].includes(stop) ? 57 : 7 };
        return { name, sdk: {
            getState: () => state, getStateAge: () => 0, findNearbyPlayer: () => delivery && !events.includes('Scout travelled') ? null : ({ distance: 1 }),
            getInventory: () => !giving && stop === 'deliver-full' ? Array.from({length:28},(_,slot)=>({id:slot+1,count:1,slot})) : [stack], async waitForCondition(ready: (s: typeof state) => boolean) { expect(ready(state)).toBe(true); },
        }, bot: {
            async travelTo(tile: { x: number; z: number; level: number }) {
                expect(giving).toBe(true);
                const target = recipient.sdk.getState()!.player!;
                expect(tile).toEqual({x:target.worldX,z:target.worldZ,level:target.level});
                Object.assign(state.player, { worldX: tile.x, worldZ: tile.z, level: tile.level });
                events.push(name + ' travelled');
                if (stop === 'deliver-changed') recipient.sdk.getInventory()[0]!.count++;
                if (stop === 'deliver-moved') recipient.sdk.getState()!.player!.worldX++;
                return {success:true};
            },
            async openBank() {
                if (delivery) expect(giving).toBe(true);
                state.bank.isOpen = true;
                return { success: true };
            },
            async closeBank() { state.bank.isOpen = false; return { success: true }; },
            async withdrawItem(_: unknown, amount: number) {
                events.push('withdraw ' + amount);
                if (stop !== 'withdraw') stack.count += amount;
                return { success: true };
            },
            async trade() {
                events.push(name);
                if (stop === 'deliver-retry' && tradeAttempts++ === 0) {
                    if (giving) Object.assign(recipient.sdk.getState()!.player!, { worldX: 2600, worldZ: 3100, level: 1 });
                    return { success: false, message: 'Player moved', reason: 'player_not_found', gave: [], received: [] };
                }
                if (stop === 'trade') return { success: false, message: 'Declined', reason: 'declined', gave: [], received: [] };
                stack.count += giving ? -50 : 50;
                return { success: true, message: 'OK', gave: giving ? [item] : [], received: giving ? [] : [item] };
            },
            async depositItem(_: unknown, amount: number) {
                events.push('deposit ' + amount);
                if (stop !== 'deposit') stack.count -= amount;
                return { success: true };
            },
        } } as unknown as Parameters<typeof runFleetTrade>[0];
    }
    const sender = player('Scout', true), recipient = player('Miner', false);
    const reverse = ['collect', 'reserve', 'deliver-collect', 'deliver-reserve'].includes(stop);
    const legacy = ['success', 'withdraw', 'trade', 'deposit'].includes(stop);
    const transfer = legacy ? undefined : {
        source: stop.startsWith('pack-') ? 'pack' as const : 'bank' as const,
        destination: delivery ? 'here' as const : ['keep-carried','pack-pack'].includes(stop) ? 'pack' as const : 'bank' as const,
        ...(reverse && { reserve: stop.endsWith('reserve') ? 1 : 0 }),
        ...(['deliver-restock', 'deliver-changed', 'deliver-overfill'].includes(stop) && { target: stop === 'deliver-overfill' ? 56 : 57 }),
        ...(['overfill', 'restock'].includes(stop) && { target: stop === 'overfill' ? 99 : 100 }),
    };
    const run = () => runBankTransfer(reverse ? recipient : sender, reverse ? sender : recipient, {
        action: 'trade', partner: reverse ? 'Scout' : 'Miner', ...(legacy && { bankTransfer: true }), transfer,
        items: [{ item: '563', quantity: 50, noted: false }] }, { notes: new Map(), stackable: new Set([563]) },
        () => {}, { immediate: true, log() {}, report() {} });
    if (stop === 'deliver-overfill' || stop === 'deliver-changed') {
        await expect(run()).rejects.toThrow('already carries');
        expect(events).toEqual(stop === 'deliver-changed' ? ['withdraw 50', 'Scout travelled'] : []);
        return;
    }
    if (stop === 'deliver-full') {
        await expect(run()).rejects.toThrow('slot');
        expect(events).toEqual([]);
        return;
    }
    if (['reserve', 'deliver-reserve', 'overfill', 'pack-short'].includes(stop)) {
        await expect(run()).rejects.toThrow(stop.endsWith('reserve') ? 'needs to keep' : stop === 'overfill' ? 'already has' : 'backpack');
        expect(events).toEqual([]);
        return;
    }
    const result = await run();
    if (stop === 'deliver-retry') {
        expect(result.status).toBe('succeeded');
        expect(events).toEqual(['withdraw 50', 'Scout travelled', 'Scout', 'Miner', 'Scout travelled', 'Scout', 'Miner']);
        expect(recipient.sdk.getInventory()[0]?.count).toBe(57);
        return;
    }
    if (transfer) {
        expect(result.status).toBe('succeeded');
        expect(events).toEqual([...(transfer.source === 'bank' ? ['withdraw 50'] : []), ...(delivery ? ['Scout travelled'] : []), 'Scout', 'Miner',
            ...(transfer.destination === 'bank' ? ['deposit 50'] : [])]);
        expect(recipient.sdk.getInventory()[0]?.count).toBe(transfer.destination === 'bank' ? 7 : 57);
        return;
    }
    expect(events).toEqual(stop === 'withdraw' ? ['withdraw 50'] :
        ['withdraw 50', 'Scout', 'Miner', ...stop === 'trade' ? [] : ['deposit 50']]);
    expect(result.status).toBe(stop === 'success' ? 'succeeded' : stop === 'trade' ? 'failed' : 'uncertain');
    if (stop === 'success') expect(recipient.sdk.getInventory()[0]?.count).toBe(7);
});
