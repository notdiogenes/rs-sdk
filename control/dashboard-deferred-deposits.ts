import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { hostedBotState } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';
import type { CommandRecord, FleetCommand } from './dashboard-commands';
import type { RuntimeCall } from './dashboard-runtime-transport';

export type DeferredDeposit = Extract<FleetCommand, { action: 'deposit' | 'withdraw' }> & { action: 'deposit' };
export type CommandStep = { command: FleetCommand; waitForBank?: true };
export const maxCommandSteps = 8;
export type BankQueueRecord = CommandRecord & {
    waitingForBank?: true;
    bankQueueLocked?: true;
    sequence?: { id: string; position: number; total: number };
};
type QueueEntry = BankQueueRecord & { steps?: CommandStep[] };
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
    const keyFor = (record: QueueEntry) => record.sequence ? `${record.id}:${record.sequence.position}` : record.id;
    const matches = (record: QueueEntry, current?: CommandRecord | null) =>
        (current?.command as { deferredDepositId?: string } | undefined)?.deferredDepositId === keyFor(record);

    function queued(record: QueueEntry, step: CommandStep): QueueEntry {
        return { ...record, command: step.command, status: 'waiting', waitingForBank: step.waitForBank,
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

    function publicRecord({ steps: _steps, ...record }: QueueEntry): BankQueueRecord {
        return record;
    }

    function enqueue(bot: string, command: DeferredDeposit) {
        return enqueueSteps(bot, [{ command, waitForBank: true }], false);
    }

    function cancel(bot: string, id: string): CommandRecord {
        const row = read(bot);
        const record = row && JSON.parse(row.data) as QueueEntry;
        if (!record || record.id !== id || !active(record) || !store(db => db.run(
            'DELETE FROM deferred_deposit WHERE bot = ? AND id = ? AND (dispatching = 0 OR dispatching <= ?)',
            [bot, id, Date.now() - submissionTimeout])).changes) {
            throw new Error('This command is no longer waiting.');
        }
        return { ...publicRecord(record), status: 'failed', message: record.sequence ? 'Remaining actions cancelled.' : 'Queued deposit cancelled.' };
    }

    function merge(commands: Commands, rows = list()): Commands {
        const byBot = new Map(commands.map(entry => [entry.bot.toLowerCase(), entry]));
        for (const row of rows) {
            const saved = JSON.parse(row.data) as QueueEntry;
            const record = publicRecord(saved);
            const key = record.bot.toLowerCase();
            const current = byBot.get(key)?.command ?? null;
            if (matches(saved, current) && current && active(saved)) {
                if (record.sequence) {
                    byBot.set(key, { bot: record.bot, command: { ...current, sequence: record.sequence,
                        ...(active(current) ? {} : { status: 'waiting' as const, bankQueueLocked: true as const }) } });
                } else remove(record.bot, record.id);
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
        const sample = await observe(bot, profile.directory);
        const state = sample?.state;
        if (!state || sample.botStatus === 'dead' || sample.botStatus === 'stale' ||
            !isSafeTaskUpdateState(state, sample.stateAge)) return false;
        return state.nearbyLocs?.some(loc => loc.level === state.player?.level && loc.distance <= 4 && loc.reachable !== false &&
            /bank booth|bank chest/i.test(loc.name) && !/^closed/i.test(loc.name) && loc.optionsWithIndex.some(option => /bank|use/i.test(option.text))) ||
            state.nearbyNpcs?.some(npc => npc.distance <= 4 && npc.reachable !== false &&
                /banker/i.test(npc.name) && npc.optionsWithIndex.some(option => /^bank$/i.test(option.text)));
    }

    async function poll() {
        await Promise.allSettled(list().map(async row => {
            const record = JSON.parse(row.data) as QueueEntry;
            if (!active(record)) return;
            const { bot, id } = record;
            if (row.dispatching) {
                const current = await call('command', bot);
                if (!current || !matches(record, current)) return;
                if (!record.sequence) { remove(bot, id); return; }
                if (active(current) || await call('commandBusy', bot)) return;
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
            const running = (await call('activeUpdate', bot)).running;
            if (!running?.supported && !(await call('standaloneUpdates')).some(activity =>
                activity.bot === bot && activity.running.supported)) return;
            if (record.waitingForBank && !await bankAvailable(bot)) return;
            const dispatching = Date.now();
            if (!replace(row, record, dispatching)) return;
            try {
                // The runtime stores the submitted command payload with its generated run ID.
                // The queue ID lets a replacement supervisor identify a submission it did not acknowledge.
                const command = { ...record.command, deferredDepositId: keyFor(record) };
                await call('submitCommand', bot, command);
                if (!record.sequence) remove(bot, id);
            } catch (error) {
                if (error instanceof Error && error.name === 'PlanEditConflict') {
                    replace({ ...row, dispatching }, record);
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
