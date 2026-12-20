import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { hostedBotState } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';
import { nearbyCommandBank } from './bank-locations';
import { replaceCommandSettings, type BankCommand, type CommandRecord, type CommandStep, type FleetCommand } from './dashboard-commands';
import type { RuntimeCall } from './dashboard-runtime-transport';

export type { CommandStep } from './dashboard-commands';
export const maxCommandSteps = 8;
export type BankQueueRecord = CommandRecord & {
    waitingForBank?: true;
    bankQueueLocked?: true;
};
type QueueEntry = BankQueueRecord & { dispatchKey?: string; browserBots?: string[] };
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

    function participants(bot: string, steps: CommandStep[]) {
        // Keep a queued action tied to the selected client type, including both sides of a trade.
        const names = new Set([bot.toLowerCase()]);
        for (const { command } of steps) {
            if (command.action === 'trade' && !command.manualRecipient) names.add(command.partner.toLowerCase());
        }
        return names;
    }

    async function enqueueSteps(bot: string, steps: CommandStep[], sequence: boolean): Promise<BankQueueRecord> {
        if (await call('commandBusy', bot)) throw new Error('This bot already has a temporary command.');
        const browserBots: string[] = [];
        for (const name of participants(bot, steps)) {
            const mode = await call('controlMode', name);
            if (mode === 'browser') browserBots.push(name);
            else if (mode !== 'managed') throw new Error(`Choose Managed or Browser control for ${name} before queuing actions.`);
        }
        const id = crypto.randomUUID();
        const record = queued({ bot, id, browserBots, command: steps[0]!.command, status: 'waiting', message: '', steps,
            editRevision: crypto.randomUUID(), issuedAt: Date.now(),
            ...(sequence && { sequence: { id, position: 1, total: steps.length } }) }, steps[0]!);
        const saved = store(db => db.run(`INSERT INTO deferred_deposit (bot, id, data) VALUES (?, ?, ?)
            ON CONFLICT(bot) DO UPDATE SET id = excluded.id, data = excluded.data, dispatching = 0
            WHERE json_extract(deferred_deposit.data, '$.status') NOT IN ('waiting', 'running')`,
        [bot, id, JSON.stringify(record)]).changes);
        if (!saved) throw new Error('This bot already has a temporary command.');
        return publicRecord(record);
    }

    function publicRecord({ dispatchKey: _dispatchKey, browserBots: _browserBots, ...record }: QueueEntry): BankQueueRecord {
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

    function editStep(bot: string, id: string, position: number, command: FleetCommand, revision?: string) {
        const row = read(bot);
        const record = row && JSON.parse(row.data) as QueueEntry;
        if (!row || !record || record.id !== id || row.dispatching || record.status !== 'waiting' || record.stopping) {
            throw new Error('The queue changed. Reopen the action before editing.');
        }
        if (record.editRevision !== revision) throw new Error('The action settings changed. Reopen the action before editing.');
        const current = record.sequence?.position ?? 1;
        const steps = record.steps ?? [{ command: record.command, waitForBank: record.waitingForBank }];
        const step = steps[position - 1];
        if (!step || position < current) throw new Error('This action has already started or finished.');
        const replacement = { ...step, command: replaceCommandSettings(step.command, command) };
        const updated = { ...record, steps: steps.with(position - 1, replacement), editRevision: crypto.randomUUID(),
            command: position === current ? replacement.command : record.command };
        if (!replace(row, updated)) throw new Error('The queue changed. Reopen the action before editing.');
        return publicRecord(updated);
    }

    async function stop(bot: string, id: string) {
        const row = read(bot);
        const record = row && JSON.parse(row.data) as QueueEntry;
        if (!row || !record || record.id !== id || !active(record)) throw new Error('This command is no longer active.');
        if (row.dispatching) {
            const current = await call('command', bot);
            if (current && matches(record, current) && active(current) && !current.resuming) {
                return call('stopCommand', bot, current.id);
            }
            if (current && matches(record, current)) throw new Error('This command is no longer active.');
        }
        const stopped: QueueEntry = { ...record, ...(row.dispatching ? { stopping: true, message: 'Stop requested.' }
            : { status: 'stopped', waitingForBank: undefined, message: 'Stopped before starting.' }) };
        if (!replace(row, stopped, row.dispatching)) throw new Error('The queue changed. Check its current status before stopping.');
        return publicRecord(stopped);
    }

    function mergedSteps(record: QueueEntry, current: CommandRecord) {
        if (!current.steps || record.sequence && !current.sequence) return record.steps;
        if (!current.sequence) return current.steps;
        return [...(record.steps ?? []).slice(0, current.sequence.total - current.steps.length), ...current.steps];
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
                        steps: mergedSteps(saved, current),
                        ...(saved.stopping && active(current) && { stopping: true as const, message: 'Stop requested.' }),
                        ...(current.status === 'waiting' && record.waitingForBank && { bankQueueLocked: true as const }) } });
                } else if (record.sequence || active(current) && record.waitingForBank) {
                    byBot.set(key, { bot: record.bot, command: { ...current, sequence: record.sequence, steps: record.steps,
                        ...(!active(current) && { status: 'waiting' as const }),
                        ...((record.waitingForBank || !active(current)) && { bankQueueLocked: true as const }) } });
                } else if (!active(current)) remove(record.bot, record.id);
                continue;
            }
            if (active(current) || (!active(saved) && current && !matches(saved, current) &&
                (current.issuedAt ?? 0) >= (saved.issuedAt ?? 0))) continue;
            if (row.dispatching && active(saved)) {
                const submitting = Date.now() - row.dispatching < submissionTimeout;
                record.bankQueueLocked = submitting ? true : undefined;
                record.message = record.stopping ? 'Stop requested.' : submitting ? 'Submitting the action.'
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
                if (!current || !matches(record, current)) {
                    if (record.stopping && Date.now() - row.dispatching >= submissionTimeout) {
                        replace(row, { ...record, stopping: undefined, waitingForBank: undefined, status: 'uncertain',
                            message: 'Could not confirm that the runtime received the command or stopped it.' });
                    }
                    return;
                }
                if (record.stopping && active(current) && !current.stopping && !current.resuming) {
                    await call('stopCommand', bot, current.id);
                    return;
                }
                if (active(current) || await call('commandBusy', bot)) return;
                if (record.stopping && current.retryAtBank) {
                    replace(row, { ...record, stopping: undefined, waitingForBank: undefined,
                        status: 'stopped', message: 'Stopped before starting.' });
                    return;
                }
                if (record.waitingForBank && current.retryAtBank && !current.resumeFailed && !record.stopping) {
                    replace(row, queued({ ...record, steps: mergedSteps(record, current), editRevision: current.editRevision ?? record.editRevision },
                        { command: current.command, waitForBank: true }));
                    return;
                }
                if (!record.sequence) { remove(bot, id); return; }
                if (current.sequence) {
                    replace(row, { ...record, command: current.command, sequence: current.sequence, waitingForBank: undefined,
                        steps: mergedSteps(record, current), editRevision: current.editRevision, stopping: undefined,
                        status: current.status, resumeFailed: current.resumeFailed, message: current.message });
                    return;
                }
                // A sequence submitted by an older supervisor may already have one action in flight.
                const { position, total } = record.sequence;
                const succeeded = current.status === 'succeeded' && !current.resumeFailed;
                const next = succeeded && !record.stopping ? record.steps?.[position] : undefined;
                if (next) {
                    replace(row, queued({ ...record, sequence: { ...record.sequence, position: position + 1 } }, next));
                } else {
                    replace(row, { ...record, waitingForBank: undefined, stopping: undefined,
                        status: record.stopping && position < total && succeeded ? 'stopped' : current.status,
                        resumeFailed: current.resumeFailed,
                        message: succeeded ? record.stopping && position < total ? 'Stopped remaining actions.' : `Completed all ${total} actions.` : current.message +
                            (position < total ? ' Remaining actions skipped.' : '') });
                }
                return;
            }
            if (await call('commandBusy', bot)) return;
            for (const name of participants(bot, record.steps ?? [{ command: record.command }])) {
                const mode = await call('controlMode', name);
                if (mode !== 'managed' && mode !== 'browser') return;
                if ((mode === 'browser') !== !!record.browserBots?.includes(name)) {
                    replace(row, { ...record, waitingForBank: undefined, status: 'stopped',
                        message: 'Control mode changed. Submit the command again.' });
                    return;
                }
            }
            if (record.waitingForBank && !await bankAvailable(bot)) return;
            const dispatching = Date.now();
            const dispatch = { ...record, dispatchKey: crypto.randomUUID() };
            if (!replace(row, dispatch, dispatching)) return;
            try {
                // The runtime stores the submitted command payload with its generated run ID.
                // The queue ID lets a replacement supervisor identify a submission it did not acknowledge.
                if (record.sequence && record.steps) {
                    const [first, ...remaining] = record.steps.slice(record.sequence.position - 1).map(step => ({
                        ...step, command: { ...step.command, deferredDepositId: keyFor(dispatch), browserBots: record.browserBots ?? [] },
                    }));
                    if (!first) throw new Error('The sequence has no remaining actions.');
                    await call('submitCommandSequence', bot, [first, ...remaining], record.sequence);
                    return;
                }
                const command = { ...record.command, deferredDepositId: keyFor(dispatch), browserBots: record.browserBots ?? [] };
                const operation = !record.waitingForBank ? 'submitCommand'
                    : command.action === 'withdraw' ? 'submitBankWithdrawal' : 'submitBankDeposit';
                await call(operation, bot, command);
            } catch (error) {
                if (error instanceof Error && (error.name === 'PlanEditConflict' ||
                    error.message.endsWith('needs a running activity with an available safe checkpoint.') ||
                    ((record.sequence || record.waitingForBank) && error.message === 'Incompatible Fleet Desk runtime operation.'))) {
                    // These rejections, including those from older runtimes, happen before execution.
                    const pending = read(bot);
                    const saved = pending && JSON.parse(pending.data) as QueueEntry;
                    if (pending && saved?.dispatchKey === dispatch.dispatchKey) {
                        replace(pending, saved.stopping ? { ...saved, stopping: undefined, waitingForBank: undefined,
                            status: 'stopped', message: 'Stopped before starting.' } : record.sequence &&
                            error.message === 'Incompatible Fleet Desk runtime operation.'
                            ? { ...record, message: 'Restart the Fleet Desk bot runtime to run this sequence.' } : record);
                    }
                }
            }
        }));
    }

    return {
        enqueue, cancel, merge, poll, editStep, stop,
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
