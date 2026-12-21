import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { MAX_BANK_ACTION_QUANTITY } from '../sdk/action-quantity';
import { maxTileCoordinate, travelBankPresets } from './bank-locations';
import { coalTrucks } from './mining-routes';
import { hostedBotName } from './hosted-bot';

export type CommandItem = { item: string; quantity: number; noted: boolean };
export type TravelCommand = { action: 'travel'; x: number; y: number; bank?: true; level?: number; coalPlanRevision?: string };
export type BankCommand = { action: 'deposit' | 'withdraw'; items: CommandItem[] };
export type ItemCommand = { action: 'equip' | 'unequip' | 'eat' | 'drop' | 'visit-bank'; items: CommandItem[] };
// The queue owner is the recipient only for a collection (including a zero reserve).
export type Transfer = { source: 'bank' | 'pack'; destination: 'bank' | 'pack' | 'here'; reserve?: number; target?: number };
export type FleetCommand = TravelCommand | BankCommand | ItemCommand |
    { action: 'trade'; partner: string; items: CommandItem[]; transfer?: Transfer; bankRecipientItems?: true; bankTransfer?: true; manualRecipient?: true };
export type CommandStep = { command: FleetCommand; waitForBank?: true };
export type CommandSequence = { id: string; position: number; total: number };

export function isBankCommand(command: FleetCommand): command is BankCommand {
    return command.action === 'deposit' || command.action === 'withdraw';
}

export type CommandOutcome = { status: 'succeeded' | 'failed' | 'uncertain' | 'stopped'; message: string; retryAtBank?: true };
export type CommandRecord = {
    id: string;
    bot: string;
    command: FleetCommand;
    sequence?: CommandSequence;
    steps?: CommandStep[];
    editRevision?: string;
    issuedAt?: number;
    status: 'waiting' | 'running' | CommandOutcome['status'];
    message: string;
    immediate?: true;
    stopping?: true;
    resuming?: true;
    resumeFailed?: true;
    retryAtBank?: true;
};

type Participant = {
    name: string;
    idle?: boolean;
    hold(signal: AbortSignal, run: () => Promise<void>, force: AbortSignal): Promise<void>;
};

export type CommandReporter = (message: string, actor?: string) => void;
export type CommandExecution = { immediate: boolean; report: CommandReporter; log: CommandReporter; signal?: AbortSignal };
type CommandEvent = {
    at: string;
    commandId: string;
    action: FleetCommand['action'];
    kind: 'queued' | 'progress' | 'diagnostic' | CommandOutcome['status'];
    actor: string | null;
    message: string;
};
type EventInput = Pick<CommandEvent, 'kind' | 'message'> & { actor?: string };

function isTileCoordinate(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= maxTileCoordinate;
}

export function parseFleetCommand(value: unknown): FleetCommand | null {
    if (!value || typeof value !== 'object') return null;
    const { transfer, action: requested, items, partner, x, y, bank, level, coalPlanRevision, bankTransfer, bankRecipientItems, manualRecipient } = value as Record<string, unknown>;
    if (requested === 'transfer' && !transfer) return null;
    const action = requested === 'transfer' ? 'trade' : requested;
    if (transfer !== undefined && (action !== 'trade' || !transfer || typeof transfer !== 'object' ||
        manualRecipient || bankTransfer || bankRecipientItems)) return null;
    if (coalPlanRevision !== undefined && (action !== 'travel' || bank || level !== 0 ||
        typeof coalPlanRevision !== 'string' || !coalPlanRevision || coalPlanRevision.length > 100 ||
        !isTileCoordinate(x) || !isTileCoordinate(y) || Math.max(Math.abs(x - coalTrucks.mine.x), Math.abs(y - coalTrucks.mine.z)) > 20)) return null;
    if (bankTransfer !== undefined && (action !== 'trade' || typeof bankTransfer !== 'boolean' || (bankTransfer && manualRecipient))) return null;
    if (bankRecipientItems !== undefined && (action !== 'trade' || typeof bankRecipientItems !== 'boolean')) return null;
    if (manualRecipient !== undefined && (action !== 'trade' || typeof manualRecipient !== 'boolean' || (manualRecipient && bankRecipientItems))) return null;
    if (action === 'travel') {
        if (!isTileCoordinate(x) || !isTileCoordinate(y)) return null;
        if (bank !== undefined && (bank !== true || !travelBankPresets.some(tile => tile.x === x && tile.z === y))) return null;
        if (level !== undefined && (!isTileCoordinate(level) || level > 3 || (bank === true && level !== 0))) return null;
        return { action, x, y, ...(coalPlanRevision && { coalPlanRevision }), ...(bank && { bank: true }), ...(level !== undefined && { level }) };
    }
    if (action === 'visit-bank') return Array.isArray(items) && !items.length ? { action, items: [] } : null;
    const itemAction = action === 'equip' || action === 'unequip' || action === 'eat' || action === 'drop';
    if (!itemAction && action !== 'deposit' && action !== 'withdraw' && action !== 'trade') return null;
    if (!Array.isArray(items) || !items.length || items.length > 28) return null;
    const parsed: CommandItem[] = [];
    for (const entry of items) {
        if (!entry || typeof entry !== 'object') return null;
        const { item, quantity, noted = false } = entry;
        if (typeof item !== 'string' || !item.trim() || item.length > 100 ||
            !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_BANK_ACTION_QUANTITY ||
            typeof noted !== 'boolean') return null;
        parsed.push({ item: item.trim(), quantity, noted });
    }
    if (itemAction) {
        const first = parsed[0]!;
        if (parsed.length !== 1 || first.noted || !/^\d{1,5}$/.test(first.item) || Number(first.item) > 65535 ||
            (action === 'eat' && first.quantity !== 1)) return null;
    }
    if (action !== 'trade') return { action, items: parsed };
    if (typeof partner !== 'string' || !hostedBotName.test(partner.trim())) return null;
    if (transfer) {
        const { source, destination, reserve, target } = transfer as Transfer;
        const valid = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= MAX_BANK_ACTION_QUANTITY;
        if ((source !== 'bank' && source !== 'pack') || (destination !== 'bank' && destination !== 'pack' && destination !== 'here') ||
            parsed.some(i => i.noted || !/^\d{1,5}$/.test(i.item) || Number(i.item) > 65535) ||
            new Set(parsed.map(i => Number(i.item))).size !== parsed.length) return null;
        if (reserve !== undefined || target !== undefined) {
            if (source !== 'bank' || (destination !== 'bank' && destination !== 'here') || parsed.length !== 1 ||
                (reserve !== undefined && (target !== undefined || !valid(reserve))) ||
                (target !== undefined && (!valid(target) || target < parsed[0]!.quantity))) return null;
        }
        return { action, items: parsed, partner: partner.trim(), transfer: { source, destination,
            ...(reserve !== undefined && { reserve }), ...(target !== undefined && { target }) } };
    }
    if (bankTransfer && parsed.some(item => item.noted)) return null;
    return { action, items: parsed, ...(bankTransfer && { bankTransfer: true }), partner: partner.trim(), ...(bankRecipientItems && { bankRecipientItems: true }), ...(manualRecipient && { manualRecipient: true }) };
}

export function replaceCommandSettings(previous: FleetCommand, command: FleetCommand): FleetCommand {
    if (previous.action !== command.action || previous.action === 'trade' &&
        (command.action !== 'trade' || previous.partner.toLowerCase() !== command.partner.toLowerCase() || !!previous.manualRecipient !== !!command.manualRecipient)) {
        throw new Error('The action type, trade recipient and recipient control mode are fixed after submission.');
    }
    if (previous.action === 'trade' && command.action === 'trade' &&
        (JSON.stringify(previous.transfer) !== JSON.stringify(command.transfer) ||
         (previous.transfer && (previous.transfer.reserve != null || previous.transfer.target != null) &&
             previous.items[0]?.item !== command.items[0]?.item))) {
        throw new Error('The transfer direction, protected item and stock rule are fixed after submission.');
    }
    // Keep the dispatch reference used by the supervisor to reconcile its queue.
    const { deferredDepositId } = previous as FleetCommand & { deferredDepositId?: string };
    return Object.assign(command.action === 'trade' && previous.action === 'trade' ? { ...command, partner: previous.partner }
        : { ...command }, deferredDepositId && { deferredDepositId });
}

export function dashboardCommands(directory: string) {
    const db = new Database(join(directory, 'fleet-commands.sqlite'), { create: true });
    db.exec(`CREATE TABLE IF NOT EXISTS last_fleet_command (
        bot TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS fleet_command_events (
        id INTEGER PRIMARY KEY, bot TEXT NOT NULL COLLATE NOCASE, at TEXT NOT NULL,
        commandId TEXT NOT NULL, action TEXT NOT NULL, kind TEXT NOT NULL, actor TEXT, message TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS fleet_command_events_bot_id ON fleet_command_events (bot, id DESC);`);
    const read = db.query<{ data: string }, [string]>('SELECT data FROM last_fleet_command WHERE bot = ?');
    const readAll = db.query<{ bot: string; data: string }, []>('SELECT bot, data FROM last_fleet_command ORDER BY bot');
    const write = db.query('INSERT OR REPLACE INTO last_fleet_command (bot, data) VALUES (?, ?)');
    const writeEvent = db.query(`INSERT INTO fleet_command_events (bot, at, commandId, action, kind, actor, message)
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const readEvents = db.query<CommandEvent, [string]>(`SELECT at, commandId, action, kind, actor, message
        FROM fleet_command_events WHERE bot = ? ORDER BY id DESC LIMIT 100`);
    const pruneEvents = db.query(`DELETE FROM fleet_command_events WHERE bot = ? AND id <= (
        SELECT id FROM fleet_command_events WHERE bot = ? ORDER BY id DESC LIMIT 1 OFFSET 249
    )`);
    const appendEvent = db.transaction((bots: readonly string[], record: CommandRecord, event: EventInput) => {
        const at = new Date().toISOString();
        for (const bot of bots) {
            writeEvent.run(bot, at, record.id, record.command.action, event.kind, event.actor ?? null, event.message);
        }
    });
    const save = db.transaction((bots: readonly string[], record: CommandRecord, event?: EventInput, eventId = record.id) => {
        const data = JSON.stringify(record);
        for (const bot of bots) write.run(bot, data);
        if (event) appendEvent(bots, { ...record, id: eventId }, event);
    });
    const running = new Map<string, string>();
    const active = new Map<string, { bots: string[]; record: CommandRecord; force: AbortController; stop: AbortController; bankOnly?: true }>();
    const busy = (bot: string) => running.has(bot.toLowerCase());
    function releaseBot(bot: string, id: string) {
        const key = bot.toLowerCase();
        if (running.get(key) === id) running.delete(key);
    }

    function readRecord(bot: string, data: string): CommandRecord {
        const record = JSON.parse(data) as CommandRecord;
        if (!busy(bot) && record.status === 'running') return { ...record, stopping: undefined, status: 'uncertain',
            message: 'The worker restarted during the command. Check both inventories or the bank before issuing it again.' };
        if (!busy(bot) && record.status === 'waiting') return { ...record, stopping: undefined, status: 'failed',
            message: 'The worker restarted before the command began.' };
        if (!busy(bot) && record.resuming) return { ...record, resuming: undefined };
        return record;
    }

    function latest(bot: string): CommandRecord | null {
        const row = read.get(bot);
        return row ? readRecord(bot, row.data) : null;
    }

    function list() {
        return readAll.all().map(({ bot, data }) => ({ bot, command: readRecord(bot, data) }));
    }

    function runNow(bot: string, id: string) {
        const entry = active.get(id);
        if (!entry || !entry.bots.some(name => name.toLowerCase() === bot.toLowerCase()) ||
            entry.record.status !== 'waiting' || entry.record.stopping) {
            throw new Error('This command is no longer waiting.');
        }
        if (entry.bankOnly) throw new Error('A queued bank action must wait for a bank.');
        const { bots, record, force } = entry;
        if (!force.signal.aborted) {
            const updated = { ...record, immediate: true as const, message: 'Interrupting the current activities now.' };
            save(bots, updated, { kind: 'progress', message: updated.message, actor: bot });
            Object.assign(record, updated);
            force.abort();
        }
        return record;
    }

    function editStep(bot: string, id: string, position: number, command: FleetCommand, expectedRevision?: string) {
        const entry = active.get(id);
        const record = entry?.record;
        if (!entry || !record || record.bot.toLowerCase() !== bot.toLowerCase() || record.stopping ||
            record.status !== 'waiting' && record.status !== 'running') throw new Error('This command can no longer be edited.');
        if (record.editRevision !== expectedRevision) throw new Error('The action settings changed. Reopen the action before editing.');
        const current = record.sequence?.position ?? 1;
        const offset = position - ((record.sequence?.total ?? 1) - (record.steps?.length ?? 1) + 1);
        const steps = record.steps;
        const step = steps?.[offset];
        if (!steps || !step || position < current || position === current && record.status !== 'waiting') {
            throw new Error('This action has already started or finished.');
        }
        const replacement = { ...step, command: replaceCommandSettings(step.command, command) };
        const updated = { ...record, steps: steps.with(offset, replacement), editRevision: randomUUID(),
            command: position === current ? replacement.command : record.command };
        save(entry.bots, updated);
        steps[offset] = replacement;
        record.editRevision = updated.editRevision;
        record.command = updated.command;
        return record;
    }

    function stopCommand(bot: string, id: string) {
        const entry = active.get(id);
        if (!entry || !entry.bots.some(name => name.toLowerCase() === bot.toLowerCase()) ||
            entry.record.status !== 'waiting' && entry.record.status !== 'running') throw new Error('This command is no longer active.');
        const { record, bots, stop } = entry;
        if (!stop.signal.aborted) {
            const updated = { ...record, stopping: true as const, message: 'Stop requested.' };
            save(bots, updated);
            Object.assign(record, updated);
            stop.abort(new Error('Stopped by request.'));
        }
        return record;
    }

    function submit(command: FleetCommand, participants: [Participant, ...Participant[]],
        execute: (execution: CommandExecution) => Promise<CommandOutcome>, bankOnly?: true) {
        return submitSteps([{ command, waitForBank: bankOnly }], participants, (_step, execution) => execute(execution));
    }

    function submitSteps(steps: [CommandStep, ...CommandStep[]], participants: [Participant, ...Participant[]],
        execute: (step: CommandStep, execution: CommandExecution) => Promise<CommandOutcome>, sequence?: CommandSequence) {
        const bots = participants.map(({ name }) => name);
        if (bots.some(busy)) throw new Error('A participating bot already has a temporary command.');
        const idle = participants.filter(participant => participant.idle).length;
        const message = idle === participants.length ? 'Preparing the game clients.'
            : idle ? 'Preparing game clients and waiting for safe checkpoints.'
                : 'Waiting for the running activities to reach safe checkpoints.';
        const { command, waitForBank: bankOnly } = steps[0];
        const record: CommandRecord = { id: randomUUID(), bot: participants[0].name, command, sequence, steps,
            editRevision: randomUUID(), issuedAt: Date.now(), status: 'waiting', message };
        for (const bot of bots) pruneEvents.run(bot, bot);
        save(bots, record, { kind: 'queued', message });
        for (const bot of bots) running.set(bot.toLowerCase(), record.id);
        const force = new AbortController();
        const stop = new AbortController();
        active.set(record.id, { bots, record, force, stop, bankOnly });
        void dispatch(bots, record, participants, force.signal, stop.signal, steps, execute).finally(() => {
            active.delete(record.id);
            for (const bot of bots) releaseBot(bot, record.id);
        }).catch(() => console.error('Could not save the Fleet Desk command outcome.'));
        return record;
    }

    async function dispatch(bots: string[], record: CommandRecord, participants: Participant[], force: AbortSignal, stop: AbortSignal,
        steps: [CommandStep, ...CommandStep[]], execute: (step: CommandStep, execution: CommandExecution) => Promise<CommandOutcome>) {
        const ready = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        const cancel = new AbortController();
        const checkpointTimeout = new Error('The activities did not reach safe checkpoints in time.');
        const timeout = setTimeout(() => cancel.abort(checkpointTimeout), 90_000);
        const fail = () => ready.reject(cancel.signal.reason);
        const stopWaiting = () => cancel.abort(stop.reason);
        cancel.signal.addEventListener('abort', fail, { once: true });
        stop.addEventListener('abort', stopWaiting, { once: true });
        let held = 0;
        let outcome: CommandOutcome = { status: 'failed', message: 'The command did not start.' };
        let started = false;
        let eventId = record.id;
        const sequence = record.sequence;
        const holds = participants.map(async participant => {
            let yielded = false;
            try {
                await participant.hold(cancel.signal, async () => {
                    cancel.signal.throwIfAborted();
                    appendEvent(bots, record, { kind: 'diagnostic', actor: participant.name, message: 'Released game control to the command.' });
                    yielded = true;
                    if (++held === participants.length) ready.resolve();
                    await release.promise;
                }, force);
            } catch (error) {
                if (!yielded) cancel.abort(error);
                else return error instanceof Error ? error.message : 'A prior activity could not resume.';
            }
        });
        try {
            await ready.promise;
            clearTimeout(timeout);
            const report: CommandReporter = (message, actor) => {
                if (stop.aborted) return;
                record.message = actor ? `${actor} · ${message}` : message;
                save(bots, record, { kind: 'progress', message, actor }, eventId);
            };
            const log: CommandReporter = (message, actor) => appendEvent(bots, { ...record, id: eventId }, { kind: 'diagnostic', message, actor });
            record.status = 'running';
            for (const [offset, step] of steps.entries()) {
                if (sequence && offset) {
                    record.command = step.command;
                    record.sequence = { ...sequence, position: sequence.position + offset };
                    eventId = randomUUID();
                }
                stop.throwIfAborted();
                report('Connecting to the game client.');
                started = true;
                outcome = await execute(step, { immediate: offset === 0 && force.aborted, report, log, signal: stop });
                if (!sequence || outcome.status !== 'succeeded') {
                    // After any action succeeds, a later missed bank handoff cannot replay the sequence.
                    if (offset && outcome.retryAtBank) outcome = { status: outcome.status, message: outcome.message };
                    break;
                }
                appendEvent(bots, { ...record, id: eventId }, { kind: 'succeeded', message: outcome.message });
            }
        } catch (error) {
            outcome = { status: stop.aborted && error === stop.reason ? 'stopped' : started ? 'uncertain' : 'failed',
                ...(steps[0].waitForBank && !started && error === checkpointTimeout && { retryAtBank: true as const }),
                message: error instanceof Error ? error.message : 'The command stopped unexpectedly.' };
        } finally {
            clearTimeout(timeout);
            cancel.signal.removeEventListener('abort', fail);
            stop.removeEventListener('abort', stopWaiting);
        }
        const completed = { ...record, ...outcome, stopping: undefined };
        if (sequence && outcome.status === 'succeeded') completed.message = `Completed all ${sequence.total} actions.`;
        else if (record.sequence && record.sequence.position < record.sequence.total && !outcome.retryAtBank) {
            completed.message += ' Remaining actions skipped.';
        }
        record.status = outcome.status;
        try {
            save(bots, { ...completed, resuming: true }, sequence && outcome.status === 'succeeded'
                ? undefined : { kind: outcome.status, message: completed.message }, eventId);
        }
        finally {
            release.resolve();
            const results = await Promise.allSettled(holds.map(async (hold, index) => {
                const failure = await hold;
                const name = participants[index]!.name;
                const result = failure ? { ...completed, resumeFailed: true, message: `${completed.message} Could not resume ${name}. ${failure}` }
                    : completed;
                save([name], result);
                if (failure) appendEvent(bots, record, { kind: 'diagnostic', message: `Could not resume the activity. ${failure}`, actor: name });
                if (!sequence) releaseBot(name, record.id);
            }));
            for (const result of results) if (result.status === 'rejected') throw result.reason;
        }
    }

    return { latest, list, busy, submit, submitSteps, runNow, editStep, stopCommand, recentEvents: (bot: string) => readEvents.all(bot) };
}
