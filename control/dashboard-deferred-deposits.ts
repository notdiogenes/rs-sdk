import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { hostedBotState } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';
import type { CommandRecord, FleetCommand } from './dashboard-commands';
import type { RuntimeCall } from './dashboard-runtime-transport';

export type DeferredDeposit = Extract<FleetCommand, { action: 'deposit' | 'withdraw' }> & { action: 'deposit' };
export type BankQueueRecord = CommandRecord & { waitingForBank?: true; bankQueueLocked?: true };
type Row = { data: string; dispatching: number };
type Commands = { bot: string; command: BankQueueRecord }[];
const submissionTimeout = 120_000;

export function deferredDeposits(directory: string, call: RuntimeCall, observe = hostedBotState) {
    // The queue is shared across supervisor policy revisions.
    function store<T>(use: (db: Database) => T): T {
        const db = new Database(join(directory, 'fleet-deferred-deposits.sqlite'));
        try { return use(db); } finally { db.close(); }
    }
    store(db => db.exec(`CREATE TABLE IF NOT EXISTS deferred_deposit (
        bot TEXT PRIMARY KEY COLLATE NOCASE, id TEXT NOT NULL, data TEXT NOT NULL, dispatching INTEGER NOT NULL DEFAULT 0
    )`));
    const read = (bot: string) => store(db => db.query<Row, [string]>('SELECT data, dispatching FROM deferred_deposit WHERE bot = ?').get(bot));
    const list = () => store(db => db.query<Row, []>('SELECT data, dispatching FROM deferred_deposit').all());
    const remove = (bot: string, id: string) => store(db => db.run('DELETE FROM deferred_deposit WHERE bot = ? AND id = ?', [bot, id]));

    async function enqueue(bot: string, command: DeferredDeposit): Promise<BankQueueRecord> {
        if (await call('commandBusy', bot) || read(bot)) throw new Error('This bot already has a temporary command.');
        const record: BankQueueRecord = { bot, command, id: crypto.randomUUID(), status: 'waiting', waitingForBank: true,
            message: 'Queued until bank is available.' };
        store(db => db.run('INSERT INTO deferred_deposit (bot, id, data) VALUES (?, ?, ?)', [bot, record.id, JSON.stringify(record)]));
        return record;
    }

    function cancel(bot: string, id: string): CommandRecord {
        const row = read(bot);
        const record = row && JSON.parse(row.data) as CommandRecord;
        if (!record || record.id !== id || !store(db => db.run(
            'DELETE FROM deferred_deposit WHERE bot = ? AND id = ? AND (dispatching = 0 OR dispatching <= ?)',
            [bot, id, Date.now() - submissionTimeout])).changes) {
            throw new Error('This deposit is no longer waiting for a bank.');
        }
        return { ...record, status: 'failed', message: 'Queued deposit cancelled.' };
    }

    function accepted(record: CommandRecord, current: CommandRecord | null) {
        if ((current?.command as { deferredDepositId?: string } | undefined)?.deferredDepositId !== record.id) return false;
        remove(record.bot, record.id);
        return true;
    }

    function merge(commands: Commands, rows = list()): Commands {
        const byBot = new Map(commands.map(entry => [entry.bot.toLowerCase(), entry]));
        for (const row of rows) {
            const record = JSON.parse(row.data) as BankQueueRecord;
            const key = record.bot.toLowerCase();
            const current = byBot.get(key)?.command ?? null;
            if (accepted(record, current) || current?.status === 'running' || current?.status === 'waiting' || current?.resuming) continue;
            if (row.dispatching) {
                const submitting = Date.now() - row.dispatching < submissionTimeout;
                record.bankQueueLocked = submitting ? true : undefined;
                record.message = submitting ? 'Submitting the deposit at the bank.'
                    : 'Deposit submission could not be confirmed. Check the inventory before retrying.';
            }
            byBot.set(key, { bot: record.bot, command: record });
        }
        return [...byBot.values()];
    }

    async function poll() {
        await Promise.allSettled(list().map(async row => {
            const record = JSON.parse(row.data) as CommandRecord;
            const { bot, id } = record;
            if (row.dispatching) {
                accepted(record, await call('command', bot));
                return;
            }
            if (await call('commandBusy', bot)) return;
            if (await call('controlMode', bot) !== 'managed') return;
            const running = (await call('activeUpdate', bot)).running;
            if (!running?.supported && !(await call('standaloneUpdates')).some(activity =>
                activity.bot === bot && activity.running.supported)) return;
            const profile = await call('findBot', bot);
            if (!profile) return;
            const sample = await observe(bot, profile.directory);
            const state = sample?.state;
            if (!state || sample.botStatus === 'dead' || sample.botStatus === 'stale' ||
                !isSafeTaskUpdateState(state, sample.stateAge)) return;
            const booth = state.nearbyLocs?.some(loc => loc.level === state.player?.level && loc.distance <= 4 && loc.reachable !== false &&
                /bank booth|bank chest/i.test(loc.name) && !/^closed/i.test(loc.name) && loc.optionsWithIndex.some(option => /bank|use/i.test(option.text)));
            const banker = state.nearbyNpcs?.some(npc => npc.distance <= 4 && npc.reachable !== false &&
                /banker/i.test(npc.name) && npc.optionsWithIndex.some(option => /^bank$/i.test(option.text)));
            if (!booth && !banker) return;
            if (!store(db => db.run('UPDATE deferred_deposit SET dispatching = ? WHERE bot = ? AND id = ? AND dispatching = 0',
                [Date.now(), bot, id])).changes) return;
            try {
                // The runtime stores the submitted command payload with its generated run ID.
                // The queue ID lets a replacement supervisor identify a submission it did not acknowledge.
                const command = { ...record.command, deferredDepositId: id };
                await call('submitCommand', bot, command);
                remove(bot, id);
            } catch (error) {
                if (error instanceof Error && error.name === 'PlanEditConflict') {
                    store(db => db.run('UPDATE deferred_deposit SET dispatching = 0 WHERE bot = ? AND id = ?', [bot, id]));
                }
            }
        }));
    }

    return {
        enqueue, cancel, merge, poll,
        latest(bot: string, command: CommandRecord | null) {
            const row = read(bot);
            return merge(command ? [{ bot, command }] : [], row ? [row] : [])[0]?.command ?? null;
        },
    };
}
