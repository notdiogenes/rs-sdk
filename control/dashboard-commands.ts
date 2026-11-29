import { Database } from 'bun:sqlite';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { MAX_BANK_ACTION_QUANTITY } from '../sdk/action-quantity';
import { hostedBotName } from './hosted-bot';

export type CommandItem = { item: string; quantity: number; noted: boolean };
export type FleetCommand = { items: CommandItem[] } & (
    { action: 'deposit' | 'withdraw' } | { action: 'trade'; partner: string }
);
export type CommandOutcome = { status: 'succeeded' | 'failed' | 'uncertain'; message: string };
export type CommandRecord = {
    id: string;
    bot: string;
    command: FleetCommand;
    status: 'waiting' | 'running' | CommandOutcome['status'];
    message: string;
    immediate?: true;
};

type Participant = {
    name: string;
    hold(signal: AbortSignal, run: () => Promise<void>, force: AbortSignal): Promise<void>;
};

export type CommandExecution = { immediate: boolean; report(message: string): void };

export function parseFleetCommand(value: unknown): FleetCommand | null {
    if (!value || typeof value !== 'object') return null;
    const { action, items, partner } = value as Record<string, unknown>;
    if (action !== 'deposit' && action !== 'withdraw' && action !== 'trade') return null;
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
    if (action !== 'trade') return { action, items: parsed };
    if (typeof partner !== 'string' || !hostedBotName.test(partner.trim())) return null;
    return { action, items: parsed, partner: partner.trim() };
}

export function dashboardCommands(directory: string) {
    const db = new Database(join(directory, 'fleet-commands.sqlite'), { create: true });
    db.exec(`CREATE TABLE IF NOT EXISTS last_fleet_command (
        bot TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL
    )`);
    const read = db.query<{ data: string }, [string]>('SELECT data FROM last_fleet_command WHERE bot = ?');
    const readAll = db.query<{ bot: string; data: string }, []>('SELECT bot, data FROM last_fleet_command ORDER BY bot');
    const write = db.query('INSERT OR REPLACE INTO last_fleet_command (bot, data) VALUES (?, ?)');
    const save = db.transaction((bots: readonly string[], record: CommandRecord) => {
        const data = JSON.stringify(record);
        for (const bot of bots) write.run(bot, data);
    });
    const running = new Set<string>();
    const active = new Map<string, { bots: string[]; record: CommandRecord; force: AbortController }>();
    const busy = (bot: string) => running.has(bot.toLowerCase());

    function readRecord(bot: string, data: string): CommandRecord {
        const record = JSON.parse(data) as CommandRecord;
        if (!busy(bot) && record.status === 'running') return { ...record, status: 'uncertain',
            message: 'The worker restarted during the command. Check both inventories or the bank before issuing it again.' };
        if (!busy(bot) && record.status === 'waiting') return { ...record, status: 'failed',
            message: 'The worker restarted before the command began.' };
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
        if (!entry || !entry.bots.some(name => name.toLowerCase() === bot.toLowerCase()) || entry.record.status !== 'waiting') {
            throw new Error('This command is no longer waiting.');
        }
        const { bots, record, force } = entry;
        if (!force.signal.aborted) {
            const updated = { ...record, immediate: true as const, message: 'Interrupting the current activities now.' };
            save(bots, updated);
            Object.assign(record, updated);
            force.abort();
        }
        return record;
    }

    function submit(command: FleetCommand, participants: [Participant, ...Participant[]], execute: (execution: CommandExecution) => Promise<CommandOutcome>) {
        const bots = participants.map(({ name }) => name);
        if (bots.some(busy)) throw new Error('A participating bot already has a temporary command.');
        const record: CommandRecord = { id: randomUUID(), bot: participants[0].name, command, status: 'waiting',
            message: 'Waiting for the running activities to reach safe checkpoints.' };
        save(bots, record);
        for (const bot of bots) running.add(bot.toLowerCase());
        const force = new AbortController();
        active.set(record.id, { bots, record, force });
        void dispatch(bots, record, participants, force.signal, execute).finally(() => {
            active.delete(record.id);
            for (const bot of bots) running.delete(bot.toLowerCase());
        }).catch(() => console.error('Could not save the Fleet Desk command outcome.'));
        return record;
    }

    async function dispatch(bots: string[], record: CommandRecord, participants: Participant[], force: AbortSignal,
        execute: (execution: CommandExecution) => Promise<CommandOutcome>) {
        const ready = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        const cancel = new AbortController();
        const timeout = setTimeout(() => cancel.abort(new Error('The activities did not reach safe checkpoints in time.')), 90_000);
        const fail = () => ready.reject(cancel.signal.reason);
        cancel.signal.addEventListener('abort', fail, { once: true });
        let held = 0;
        let outcome: CommandOutcome;
        let started = false;
        const holds = participants.map(async participant => {
            let yielded = false;
            try {
                await participant.hold(cancel.signal, async () => {
                    cancel.signal.throwIfAborted();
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
            const report = (message: string) => save(bots, { ...record, message });
            record.status = 'running';
            report('Connecting to the game client.');
            started = true;
            outcome = await execute({ immediate: force.aborted, report });
            report('Returning control to the prior activities.');
        } catch (error) {
            outcome = { status: started ? 'uncertain' : 'failed',
                message: error instanceof Error ? error.message : 'The command stopped unexpectedly.' };
        } finally {
            clearTimeout(timeout);
            cancel.signal.removeEventListener('abort', fail);
            release.resolve();
        }
        const resumeFailures = (await Promise.all(holds)).filter((message): message is string => !!message);
        if (resumeFailures.length) {
            outcome.message += ' Resume issue: ' + resumeFailures.join(' ');
        }
        save(bots, { ...record, ...outcome });
    }

    return { latest, list, busy, submit, runNow };
}
