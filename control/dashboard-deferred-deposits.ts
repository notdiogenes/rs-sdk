import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { hostedBotState } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';
import { nearbyCommandBank } from './bank-locations';
import type { BankCommand, CommandRecord, CommandStep } from './dashboard-commands';
import type { RuntimeCall } from './dashboard-runtime-transport';

export type { CommandStep } from './dashboard-commands';
export const maxCommandSteps = 8;
export type BankQueueRecord = CommandRecord & {
    waitingForBank?: true;
    bankQueueLocked?: true;
};
type QueueEntry = BankQueueRecord & { steps?: CommandStep[]; dispatchKey?: string };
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
    const replace = (row: Row, record: QueueEntry, dispatching = 0) => store(db => db.run(
        'UPDATE deferred_deposit SET data = ?, dispatching = ? WHERE bot = ? AND id = ? AND data = ? AND dispatching = ?',
        [JSON.stringify(record), dispatching, record.bot, record.id, row.data, row.dispatching])).changes;
    const active = (record?: CommandRecord | null) => record?.status === 'waiting' || record?.status === 'running' || record?.resuming;
    const keyFor = (record: QueueEntry) => record.dispatchKey ??
        (record.sequence ? `${record.id}:${record.sequence.position}` : record.id);
    const matches = (record: QueueEntry, current?: CommandRecord | null) =>
        (current?.command as { deferredDepositId?: string } | undefined)?.deferredDepositId === keyFor(record);

    function queued(record: QueueEntry, step: CommandStep): QueueEntry {
        return { ...record, dispatchKey: undefined, command: step.command, status: 'waiting', waitingForBank: step.waitForBank,
            message: step.waitForBank ? 'Queued until bank is available.' : 'Waiting to start the next action.' };
    }

    async function enqueueSteps(bot: string, steps: CommandStep[], sequence: boolean): Promise<BankQueueRecord> {
        if (await call('commandBusy', bot)) throw new Error('This bot already has a temporary command.');
        const id = crypto.randomUUID();
        const record = queued({ bot, id, command: steps[0]!.command, status: 'waiting', message: '',
            ...(sequence && { steps, sequence: { id, position: 1, total: steps.length } }) }, steps[0]!);
        const saved = store(db => db.run(`INSERT INTO deferred_deposit (bot, id, data) VALUES (?, ?, ?)
            ON CONFLICT(bot) DO UPDATE SET id = excluded.id, data = excluded.data, dispatching = 0
            WHERE json_extract(deferred_deposit.data, '$.status') NOT IN ('waiting', 'running')`,
        [bot, id, JSON.stringify(record)]).changes);
        if (!saved) throw new Error('This bot already has a temporary command.');
        return publicRecord(record);
    }

    function publicRecord({ steps: _steps, dispatchKey: _dispatchKey, ...record }: QueueEntry): BankQueueRecord {
        return record;
    }

    function enqueue(bot: string, command: BankCommand) {
        return enqueueSteps(bot, [{ command, waitForBank: true }], false);
    }

    async function cancel(bot: string, id: string): Promise<CommandRecord> {
        const row = read(bot);
        const record = row && JSON.parse(row.data) as QueueEntry;
        if (!row || !record || record.id !== id || !active(record) ||
            (row.dispatching !== 0 && Date.now() - row.dispatching < submissionTimeout) ||
            (record.sequence && row.dispatching !== 0 && matches(record, await call('command', bot))) ||
            !store(db => db.run('DELETE FROM deferred_deposit WHERE bot = ? AND id = ? AND data = ? AND dispatching = ?',
                [bot, id, row.data, row.dispatching])).changes) {
            throw new Error('This command is no longer waiting.');
        }
        const action = record.command.action === 'withdraw' ? 'withdrawal' : 'deposit';
        return { ...publicRecord(record), status: 'failed',
            message: record.sequence ? 'Remaining actions cancelled.' : `Queued ${action} cancelled.` };
    }

    function merge(commands: Commands, rows = list()): Commands {
        const byBot = new Map(commands.map(entry => [entry.bot.toLowerCase(), entry]));
        for (const row of rows) {
            const saved = JSON.parse(row.data) as QueueEntry;
            const record = publicRecord(saved);
            const key = record.bot.toLowerCase();
            const current = byBot.get(key)?.command ?? null;
            if (row.dispatching && current && matches(saved, current) && active(saved)) {
                if (current.retryAtBank && !current.resumeFailed) {
                    byBot.set(key, { bot: record.bot, command: { ...record, bankQueueLocked: true } });
                } else if (current.sequence) {
                    byBot.set(key, { bot: record.bot, command: { ...current,
                        ...(current.status === 'waiting' && record.waitingForBank && { bankQueueLocked: true as const }) } });
                } else if (record.sequence || active(current) && record.waitingForBank) {
                    byBot.set(key, { bot: record.bot, command: { ...current, sequence: record.sequence,
                        ...(!active(current) && { status: 'waiting' as const }),
                        ...((record.waitingForBank || !active(current)) && { bankQueueLocked: true as const }) } });
                } else if (!active(current)) remove(record.bot, record.id);
                continue;
            }
            if (active(current) || (!active(saved) && current && !matches(saved, current))) continue;
            if (row.dispatching && active(saved)) {
                const submitting = Date.now() - row.dispatching < submissionTimeout;
                record.bankQueueLocked = submitting ? true : undefined;
                record.message = submitting ? 'Submitting the action.'
                    : 'Submission could not be confirmed. Check command history before retrying.';
            }
            byBot.set(key, { bot: record.bot, command: record });
        }
        return [...byBot.values()];
    }

    async function bankAvailable(bot: string) {
        const profile = await call('findBot', bot);
        if (!profile) return false;
        const sample = await observe(bot, profile.directory, false, directory);
        if (!sample) return false;
        const state = sample.state;
        if (!state?.inGame || !state.player || state.player.isDead || sample.botStatus === 'dead' || sample.botStatus === 'stale' ||
            !Number.isFinite(sample.stateAge) || sample.stateAge < 0 || sample.stateAge > 2_000) return false;
        // Arm the handoff while the script is banking so the post-bank checkpoint can pick it up.
        return !!nearbyCommandBank(state) && (state.bank.isOpen || isSafeTaskUpdateState(state, sample.stateAge));
    }

    async function poll() {
        await Promise.allSettled(list().map(async row => {
            const record = JSON.parse(row.data) as QueueEntry;
            if (!active(record)) return;
            const { bot, id } = record;
            if (row.dispatching) {
                const current = await call('command', bot);
                if (!current || !matches(record, current)) return;
                if (active(current) || await call('commandBusy', bot)) return;
                if (record.waitingForBank && current.retryAtBank && !current.resumeFailed) {
                    replace(row, queued(record, { command: record.command, waitForBank: true }));
                    return;
                }
                if (!record.sequence) { remove(bot, id); return; }
                if (current.sequence) {
                    replace(row, { ...record, command: current.command, sequence: current.sequence, waitingForBank: undefined,
                        status: current.status, resumeFailed: current.resumeFailed, message: current.message });
                    return;
                }
                // A sequence submitted by an older supervisor may already have one action in flight.
                const { position, total } = record.sequence;
                const succeeded = current.status === 'succeeded' && !current.resumeFailed;
                const next = succeeded ? record.steps?.[position] : undefined;
                if (next) {
                    replace(row, queued({ ...record, sequence: { ...record.sequence, position: position + 1 } }, next));
                } else {
                    replace(row, { ...record, waitingForBank: undefined, status: current.status, resumeFailed: current.resumeFailed,
                        message: succeeded ? `Completed all ${total} actions.` : current.message +
                            (position < total ? ' Remaining actions skipped.' : '') });
                }
                return;
            }
            if (await call('commandBusy', bot)) return;
            if (await call('controlMode', bot) !== 'managed') return;
            if (record.waitingForBank && !await bankAvailable(bot)) return;
            const dispatching = Date.now();
            const dispatch = { ...record, dispatchKey: crypto.randomUUID() };
            if (!replace(row, dispatch, dispatching)) return;
            try {
                // The runtime stores the submitted command payload with its generated run ID.
                // The queue ID lets a replacement supervisor identify a submission it did not acknowledge.
                if (record.sequence && record.steps) {
                    const [first, ...remaining] = record.steps.slice(record.sequence.position - 1).map(step => ({
                        ...step, command: { ...step.command, deferredDepositId: keyFor(dispatch) },
                    }));
                    if (!first) throw new Error('The sequence has no remaining actions.');
                    await call('submitCommandSequence', bot, [first, ...remaining], record.sequence);
                    return;
                }
                const command = { ...record.command, deferredDepositId: keyFor(dispatch) };
                const operation = !record.waitingForBank ? 'submitCommand'
                    : command.action === 'withdraw' ? 'submitBankWithdrawal' : 'submitBankDeposit';
                await call(operation, bot, command);
            } catch (error) {
                if (error instanceof Error && (error.name === 'PlanEditConflict' ||
                    error.message.endsWith('needs a running activity with an available safe checkpoint.') ||
                    ((record.sequence || record.waitingForBank) && error.message === 'Incompatible Fleet Desk runtime operation.'))) {
                    // These rejections, including those from older runtimes, happen before execution.
                    replace({ data: JSON.stringify(dispatch), dispatching }, record.sequence &&
                        error.message === 'Incompatible Fleet Desk runtime operation.'
                        ? { ...record, message: 'Restart the Fleet Desk bot runtime to run this sequence.' } : record);
                }
            }
        }));
    }

    return {
        enqueue, cancel, merge, poll,
        enqueueSequence: (bot: string, steps: CommandStep[]) => enqueueSteps(bot, steps, true),
        pending(bot: string) {
            const row = read(bot);
            return row ? !!active(JSON.parse(row.data) as QueueEntry) : false;
        },
        latest(bot: string, command: CommandRecord | null) {
            const row = read(bot);
            return merge(command ? [{ bot, command }] : [], row ? [row] : [])[0]?.command ?? null;
        },
    };
}
