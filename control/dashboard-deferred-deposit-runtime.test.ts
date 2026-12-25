import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import type { BankCommand, CommandRecord, CommandSequence, CommandStep, FleetCommand } from './dashboard-commands';
import { deferredDeposits } from './dashboard-deferred-deposits';
import { handleWorkerRequest } from './dashboard-worker-api';
import type { RuntimeCall } from './dashboard-runtime-transport';

const deposit = { action: 'deposit', items: [{ item: 'Law rune', quantity: 10, noted: false }] } satisfies BankCommand;
const withdraw = { action: 'withdraw', items: [{ item: 'Shark', quantity: 500, noted: true }] } satisfies BankCommand;
const booth = {
    level: 1, distance: 2, reachable: true, name: 'Bank booth', optionsWithIndex: [{ text: 'Bank', opIndex: 1 }],
};

function fixture() {
    const directory = mkdtempSync(join(process.cwd(), '.bank-queue-test-'));
    const state = {
        tick: 40, inGame: true, modalOpen: false,
        player: { level: 1, isDead: false, hp: 30, maxHp: 30, combat: { inCombat: false, lastDamageTick: -1 } },
        interface: { isOpen: false }, bank: { isOpen: false }, shop: { isOpen: false }, dialog: { isOpen: false },
        nearbyLocs: [] as (typeof booth)[], nearbyNpcs: [],
    };
    let current: CommandRecord | null = null;
    let submits = 0;
    let lostReply = false;
    let conflict = false;
    let supportsBankHandoff = true;
    let supportsSequence = true;
    let submittedSteps: CommandStep[] | undefined;
    let submission: Promise<void> | undefined;
    const call = ((operation: string, bot: string, payload: FleetCommand | [CommandStep, ...CommandStep[]], sequence?: CommandSequence) => {
        const command = Array.isArray(payload) ? payload[0].command : payload;
        switch (operation) {
            case 'commandBusy': return false;
            case 'controlMode': return 'managed';
            case 'findBot': return { name: bot, directory };
            case 'command': return current;
            case 'stopCommand':
                if (String(payload) !== current?.id) throw new Error('Wrong command.');
                current = { ...current!, status: 'stopped', message: 'Stopped by request.' };
                return current;
            case 'submitCommandSequence':
                if (!supportsSequence) throw new Error('Incompatible Fleet Desk runtime operation.');
                if (!Array.isArray(payload) || !sequence) throw new Error('Expected a full command sequence.');
                submittedSteps = payload;
                break;
            case 'submitBankDeposit':
            case 'submitBankWithdrawal':
                if (!supportsBankHandoff) throw new Error('Incompatible Fleet Desk runtime operation.');
                if ((command.action === 'withdraw') !== (operation === 'submitBankWithdrawal')) throw new Error('Wrong bank handoff.');
                break;
            case 'submitCommand':
                if (command.action === 'deposit' || command.action === 'withdraw') {
                    throw new Error('A queued bank action used the unrestricted command path.');
                }
                break;
            default: throw new Error(operation);
        }
        submits++;
        if (conflict) throw Object.assign(new Error('Checkpoint changed.'), { name: 'PlanEditConflict' });
        const accept = () => {
            current = { id: 'runtime-id', bot, command, sequence, status: 'waiting', message: 'Waiting for a checkpoint.' };
            if (lostReply) throw new Error('Connection lost.');
            return current;
        };
        return submission ? submission.then(accept) : accept();
    }) as unknown as RuntimeCall;
    const open = () => deferredDeposits(directory, call, async () => ({
        state: state as unknown as BotWorldState, stateAge: 20, botStatus: 'active',
    }));
    return {
        open, state, setLostReply: () => { lostReply = true; }, setConflict: (value: boolean) => { conflict = value; },
        setSupportsBankHandoff: (value: boolean) => { supportsBankHandoff = value; },
        setSupportsSequence: (value: boolean) => { supportsSequence = value; },
        delaySubmission: (until: Promise<void>) => { submission = until; },
        steps: () => submittedSteps,
        store(update: (db: Database) => void) {
            const db = new Database(join(directory, 'fleet-deferred-deposits.sqlite'));
            try { update(db); } finally { db.close(); }
        },
        submits: () => submits, current: () => current, close: () => rmSync(directory, { recursive: true, force: true }),
        updateCurrent(update: Partial<CommandRecord>) { current = { ...current!, ...update }; },
    };
}

test('a deposit waits through supervisor replacement and submits once at a usable bank', async () => {
    const run = fixture();
    try {
        const first = run.open();
        const queued = await first.enqueue('Scout', deposit);
        expect(first.merge([])).toMatchObject([{ command: { id: queued.id, waitingForBank: true } }]);
        await first.poll();
        expect(run.submits()).toBe(0);

        const restarted = run.open();
        expect(restarted.latest('Scout', null)?.id).toBe(queued.id);
        run.state.nearbyLocs = [{ ...booth, name: 'Closed bank booth' }];
        await restarted.poll();
        expect(run.submits()).toBe(0);
        run.state.nearbyLocs = [booth];
        run.state.bank.isOpen = true;
        await Promise.all([first.poll(), restarted.poll()]);
        expect(run.submits()).toBe(1);
        expect(restarted.latest('Scout', run.current())).toMatchObject({ id: 'runtime-id', command: deposit });
    } finally { run.close(); }
});

test('upcoming settings survive supervisor replacement and Stop survives an in-flight submission', async () => {
    const run = fixture();
    const accept = Promise.withResolvers<void>();
    try {
        const source = run.open();
        const travel = { action: 'travel', x: 3012, y: 3355 } as const;
        const trade = { action: 'trade', partner: 'A Pirate', items: [{ item: '995', quantity: 100, noted: false }] } satisfies FleetCommand;
        const saved = await source.enqueueSequence('Scout', [{ command: travel }, { command: trade }]);
        source.editStep('Scout', saved.id, 2, { ...trade, bankRecipientItems: true }, saved.editRevision);
        const restarted = run.open();
        expect(restarted.latest('Scout', null)?.steps?.[1]?.command).toMatchObject({ bankRecipientItems: true });
        run.delaySubmission(accept.promise);
        const polling = restarted.poll();
        while (!run.submits()) await Bun.sleep(1);
        expect(await source.stop('Scout', saved.id)).toMatchObject({ stopping: true });
        accept.resolve();
        await polling;
        const afterStop = run.open();
        await afterStop.poll();
        await afterStop.poll();
        expect(afterStop.latest('Scout', run.current())).toMatchObject({ status: 'stopped' });
        expect(afterStop.pending('Scout')).toBe(false);
        expect(run.submits()).toBe(1);
    } finally { accept.resolve(); run.close(); }
});

test('a fleet-wide Collect stays one queue through submission, late edits and a supervisor reload', async () => {
    const run = fixture();
    const workers = Array.from({ length: 12 }, (_, i) => 'Donor' + i);
    const steps = workers.map(partner => ({
        action: 'transfer', partner, items: [{ item: '563', quantity: 15, noted: false }],
        transfer: { source: 'bank', destination: 'bank', reserve: 185 },
    }));
    const queue = run.open();
    const api = {
        sessions: { authenticate: async () => 'session' }, demo: { allowed: async () => false },
        botProfile: async (name: string) => name === 'Scout' || workers.includes(name) ? { name } : null,
        commands: {
            itemMetadata: async () => ({ transfers: true, deliverHere: true, deliveryRules: true }),
            queueSequence: queue.enqueueSequence, editStep: queue.editStep,
        },
    } as unknown as Parameters<typeof handleWorkerRequest>[1];
    const post = (body: unknown) => handleWorkerRequest(new Request('https://fixture.invalid/bots/activity?view=command&bot=Scout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), api);
    try {
        for (const invalid of [[...steps, { action: 'travel', x: 3012, y: 3355 }], Array(9).fill(steps[0]),
            [...steps, { ...steps[0], partner: 'Absent' }]]) {
            expect((await post({ action: 'sequence', steps: invalid })).status).toBe(400);
        }
        expect(queue.pending('Scout')).toBe(false);
        expect((await post({ action: 'sequence', steps })).status).toBe(202);
        const saved = queue.latest('Scout', null)!;
        const edit = { action: 'edit-command-step', commandId: saved.id, revision: saved.editRevision,
            command: { ...steps.at(-1), items: [{ item: '563', quantity: 10, noted: false }] } };
        expect((await post({ ...edit, position: 13 })).status).toBe(409);
        expect((await post({ ...edit, position: 12 })).status).toBe(200);
        await run.open().poll();
        expect(run.submits()).toBe(1);
        expect(run.steps()?.map(({ command }) => command.action === 'trade' && command.partner)).toEqual(workers);
        expect(run.steps()?.at(-1)?.command).toMatchObject({ items: edit.command.items, transfer: steps[0]!.transfer });
    } finally { run.close(); }
});

test('a stopped pending sequence stays visible over a previous completed command', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const travel = { action: 'travel', x: 3012, y: 3355 } as const;
        run.updateCurrent({ bot: 'Scout', id: 'old', command: travel, status: 'succeeded', message: 'Travel completed.' });
        const issued = await queue.enqueueSequence('Scout', [{ command: travel }, { command: travel }]);
        await queue.stop('Scout', issued.id);
        await queue.poll();
        expect(run.open().latest('Scout', run.current())).toMatchObject({ id: issued.id, status: 'stopped', steps: [{ command: travel }, { command: travel }] });
        expect(run.submits()).toBe(0);
    } finally { run.close(); }
});

test('a lost withdrawal handoff retries at the next bank without advancing the sequence', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const travel = { action: 'travel', x: 3086, y: 3245 } as const;
        const entry = await queue.enqueueSequence('Scout', [{ command: withdraw, waitForBank: true }, { command: travel }]);
        run.state.nearbyLocs = [booth];
        await queue.poll();
        const missed = run.current()!.command;
        run.state.nearbyLocs = [];
        run.updateCurrent({ status: 'failed', retryAtBank: true, resuming: true });
        await queue.poll();
        expect(queue.latest('Scout', run.current())).toMatchObject({ id: entry.id, status: 'waiting', bankQueueLocked: true });
        run.updateCurrent({ resuming: undefined });
        await queue.poll();
        await queue.poll();
        expect(run.submits()).toBe(1);
        expect(queue.latest('Scout', run.current())).toMatchObject({
            id: entry.id, sequence: { position: 1 }, status: 'waiting', waitingForBank: true,
        });
        run.state.nearbyLocs = [booth];
        await queue.poll();
        expect(run.submits()).toBe(2);
        expect(run.current()?.command).not.toEqual(missed);
        expect(run.current()?.command).toMatchObject(withdraw);
        expect(run.steps()).toMatchObject([{ command: withdraw, waitForBank: true }, { command: travel }]);
        run.updateCurrent({ status: 'succeeded', command: run.steps()![1]!.command,
            sequence: { ...entry.sequence!, position: 2 }, message: 'Completed all 2 actions.' });
        await queue.poll();
        await queue.poll();
        expect(run.submits()).toBe(2);
        expect(queue.pending('Scout')).toBe(false);
    } finally { run.close(); }
});

test('a standalone withdrawal stays queued off-bank and can be cancelled before dispatch', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const entry = await queue.enqueue('Scout', withdraw);
        await queue.poll();
        expect(run.submits()).toBe(0);
        expect(queue.latest('Scout', null)).toMatchObject({ id: entry.id, command: withdraw, waitingForBank: true });
        expect((await queue.cancel('Scout', entry.id)).message).toBe('Queued withdrawal cancelled.');
        run.state.nearbyLocs = [booth];
        await queue.poll();
        expect(run.submits()).toBe(0);
        await queue.enqueue('Scout', withdraw);
        await queue.poll();
        expect(run.submits()).toBe(1);
        expect(queue.latest('Scout', run.current())).toMatchObject({
            command: withdraw, bankQueueLocked: true,
        });
    } finally { run.close(); }
});

test('an older runtime leaves the deposit queued until it supports a bank-only handoff', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const entry = await queue.enqueue('Scout', deposit);
        run.state.nearbyLocs = [booth];
        run.setSupportsBankHandoff(false);
        await queue.poll();
        expect(run.submits()).toBe(0);
        expect(queue.latest('Scout', null)).toMatchObject({ id: entry.id, status: 'waiting', waitingForBank: true });
        run.setSupportsBankHandoff(true);
        await queue.poll();
        expect(run.submits()).toBe(1);
    } finally { run.close(); }
});

test('a checkpoint conflict leaves the deposit queued, and a lost acceptance is not replayed', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const queued = await queue.enqueue('Scout', deposit);
        run.state.nearbyLocs = [booth];
        run.setConflict(true);
        await queue.poll();
        expect(queue.latest('Scout', null)).toMatchObject({ id: queued.id, waitingForBank: true });
        run.setConflict(false);
        run.setLostReply();
        await queue.poll();
        expect(run.submits()).toBe(2);
        const restarted = run.open();
        await restarted.poll();
        await restarted.poll();
        expect(restarted.latest('Scout', run.current())?.id).toBe('runtime-id');
        expect(run.submits()).toBe(2);
    } finally { run.close(); }
});

test('cancelling a queued deposit prevents a later bank visit from dispatching it', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const queued = await queue.enqueue('Scout', deposit);
        await expect(queue.enqueue('scout', deposit)).rejects.toThrow('already has');
        expect((await queue.cancel('Scout', queued.id)).message).toBe('Queued deposit cancelled.');
        run.state.nearbyLocs = [booth];
        await queue.poll();
        expect(queue.merge([])).toEqual([]);
        expect(run.submits()).toBe(0);
    } finally { run.close(); }
});

test('one submission survives lost acknowledgement and supervisor replacement while later steps run', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const travel = { action: 'travel', x: 3086, y: 3245 } as const;
        const entry = await queue.enqueueSequence('Scout', [{ command: travel }, { command: deposit, waitForBank: true },
            { command: travel }]);
        expect(entry.sequence).toMatchObject({ position: 1, total: 3 });
        run.setLostReply();
        await queue.poll();
        expect(run.current()?.command).toMatchObject(travel);
        expect(run.steps()).toMatchObject([{ command: travel }, { command: deposit, waitForBank: true }, { command: travel }]);
        expect(queue.latest('Scout', run.current())?.sequence?.position).toBe(1);
        run.updateCurrent({ status: 'running', command: run.steps()![1]!.command, sequence: { ...entry.sequence!, position: 2 } });
        const restarted = run.open();
        await restarted.poll();
        expect(restarted.latest('Scout', run.current())).toMatchObject({ sequence: { position: 2 }, status: 'running' });
        run.store(db => db.run('UPDATE deferred_deposit SET dispatching = ? WHERE bot = ?', [Date.now() - 180_000, 'Scout']));
        await expect(restarted.cancel('Scout', entry.id)).rejects.toThrow('no longer waiting');
        run.updateCurrent({ status: 'failed', resuming: true, message: 'Item missing. Remaining actions skipped.' });
        await Promise.all([queue.poll(), restarted.poll()]);
        expect(restarted.pending('Scout')).toBe(true);
        run.updateCurrent({ resuming: undefined });
        await restarted.poll();
        await restarted.poll();
        expect(run.submits()).toBe(1);
        expect(restarted.latest('Scout', run.current())).toMatchObject({
            status: 'failed', message: 'Item missing. Remaining actions skipped.', sequence: { position: 2 },
        });
        expect(restarted.pending('Scout')).toBe(false);
    } finally { run.close(); }
});

test('a sequence waits for a compatible runtime without dispatching individual actions', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const travel = { action: 'travel', x: 3086, y: 3245 } as const;
        const entry = await queue.enqueueSequence('Scout', [{ command: travel }, { command: travel }]);
        run.setSupportsSequence(false);
        await queue.poll();
        expect(run.submits()).toBe(0);
        expect(queue.latest('Scout', null)).toMatchObject({ id: entry.id, status: 'waiting',
            message: 'Restart the Fleet Desk bot runtime to run this sequence.' });
        run.setSupportsSequence(true);
        await queue.poll();
        expect(run.submits()).toBe(1);
        expect(run.steps()).toHaveLength(2);
    } finally { run.close(); }
});

test('a sequence already started by an older supervisor submits only its remaining actions', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const first = { action: 'travel', x: 3092, y: 3243 } as const;
        const second = { action: 'travel', x: 2656, y: 3283 } as const;
        const third = { action: 'travel', x: 2652, y: 3300 } as const;
        const entry = await queue.enqueueSequence('Scout', [{ command: first }, { command: second }, { command: third }]);
        const dispatchKey = crypto.randomUUID();
        run.store(db => db.run("UPDATE deferred_deposit SET data = json_set(data, '$.dispatchKey', ?), dispatching = ? WHERE bot = ?",
            [dispatchKey, Date.now(), 'Scout']));
        const command = { ...first, deferredDepositId: dispatchKey };
        run.updateCurrent({ id: 'older-runtime-id', bot: 'Scout', command, status: 'succeeded', message: 'Arrived.' });
        await queue.poll();
        await queue.poll();
        expect(run.submits()).toBe(1);
        expect(run.current()?.sequence).toEqual({ id: entry.id, position: 2, total: 3 });
        expect(run.steps()).toMatchObject([{ command: second }, { command: third }]);
    } finally { run.close(); }
});
