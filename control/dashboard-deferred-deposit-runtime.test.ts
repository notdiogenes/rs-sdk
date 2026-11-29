import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { BotWorldState } from '../sdk/types';
import type { BankCommand, CommandRecord, FleetCommand } from './dashboard-commands';
import { deferredDeposits } from './dashboard-deferred-deposits';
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
    const call = ((operation: string, bot: string, command: FleetCommand) => {
        switch (operation) {
            case 'commandBusy': return false;
            case 'controlMode': return 'managed';
            case 'activeUpdate': return { running: { supported: true } };
            case 'findBot': return { name: bot, directory };
            case 'command': return current;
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
        current = { id: 'runtime-id', bot, command, status: 'waiting', message: 'Waiting for a checkpoint.' };
        if (lostReply) throw new Error('Connection lost.');
        return current;
    }) as unknown as RuntimeCall;
    const open = () => deferredDeposits(directory, call, async () => ({
        state: state as unknown as BotWorldState, stateAge: 20, botStatus: 'active',
    }));
    return {
        open, state, setLostReply: () => { lostReply = true; }, setConflict: (value: boolean) => { conflict = value; },
        setSupportsBankHandoff: (value: boolean) => { supportsBankHandoff = value; },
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
        run.updateCurrent({ status: 'succeeded' });
        await queue.poll();
        await queue.poll();
        expect(run.current()?.command).toMatchObject(travel);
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
        expect(queue.cancel('Scout', entry.id).message).toBe('Queued withdrawal cancelled.');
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
        expect(queue.cancel('Scout', queued.id).message).toBe('Queued deposit cancelled.');
        run.state.nearbyLocs = [booth];
        await queue.poll();
        expect(queue.merge([])).toEqual([]);
        expect(run.submits()).toBe(0);
    } finally { run.close(); }
});

test('a sequence waits for resumption, applies the next step’s bank gate, and stops after failure', async () => {
    const run = fixture();
    try {
        const queue = run.open();
        const travel = { action: 'travel', x: 3086, y: 3245 } as const;
        const entry = await queue.enqueueSequence('Scout', [{ command: travel }, { command: deposit, waitForBank: true },
            { command: travel }]);
        expect(entry.sequence).toMatchObject({ position: 1, total: 3 });
        await queue.poll();
        expect(run.current()?.command).toMatchObject(travel);
        expect(queue.latest('Scout', run.current())?.sequence?.position).toBe(1);
        run.updateCurrent({ status: 'succeeded', resuming: true });
        const restarted = run.open();
        await restarted.poll();
        expect(run.submits()).toBe(1);
        run.updateCurrent({ resuming: undefined });
        await restarted.poll();
        expect(restarted.latest('Scout', run.current())).toMatchObject({ sequence: { position: 2 }, waitingForBank: true });
        await restarted.poll();
        expect(run.submits()).toBe(1);
        run.state.nearbyLocs = [booth];
        await Promise.all([queue.poll(), restarted.poll()]);
        expect(run.submits()).toBe(2);
        expect(run.current()?.command).toMatchObject(deposit);
        run.updateCurrent({ status: 'failed', message: 'Item missing.' });
        await restarted.poll();
        await restarted.poll();
        expect(run.submits()).toBe(2);
        expect(restarted.latest('Scout', run.current())).toMatchObject({
            status: 'failed', message: 'Item missing. Remaining actions skipped.', sequence: { position: 2 },
        });
        expect(restarted.pending('Scout')).toBe(false);
    } finally { run.close(); }
});
