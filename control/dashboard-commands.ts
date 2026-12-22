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
    parallelDelivery?: true;
    retryAtBank?: true;
};

type Participant = {
    name: string;
    idle?: boolean;
    hold(signal: AbortSignal, run: () => Promise<void>, force: AbortSignal): Promise<void>;
};

export type CommandReporter = (message: string, actor?: string) => void;
export type CommandExecution = { immediate: boolean; report: CommandReporter; log: CommandReporter; signal?: AbortSignal; preparedDelivery?: true; deliveryReady?: () => Promise<void> };
type ExecuteStep = (step: CommandStep, execution: CommandExecution) => Promise<CommandOutcome>;
type PrepareDelivery = (step: CommandStep, execution: CommandExecution) => Promise<CommandOutcome>;

export function independentTransfers(steps: readonly CommandStep[]) {
    return steps.length > 1 && steps.every(({ command, waitForBank }) =>
        !waitForBank && command.action === 'trade' && !!command.transfer && !command.manualRecipient);
}
export function collectionDelivery(steps: readonly CommandStep[]) {
    return steps.length > 0 && steps.every(({ command, waitForBank }) =>
        !waitForBank && command.action === 'trade' && !command.manualRecipient &&
        command.transfer?.source === 'bank' && command.transfer.reserve !== undefined && command.transfer.destination === 'here') &&
        new Set(steps.map(({ command }) => command.action === 'trade' && command.partner.toLowerCase())).size === steps.length;
}
export function parallelCollectionDelivery(steps: readonly CommandStep[]) {
    return steps.length > 1 && collectionDelivery(steps);
}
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
            (entry.record.status !== 'waiting' && !(entry.record.status === 'running' && entry.record.parallelDelivery)) || entry.record.stopping) {
            throw new Error('This command is no longer waiting.');
        }
        if (entry.bankOnly) throw new Error('A queued bank action must wait for a bank.');
        const { bots, record, force } = entry;
        if (!force.signal.aborted) {
            const updated = { ...record, immediate: true as const, message: 'Interrupting the current activities now.' };
            // A running delivery has separate donor progress records. Escalate
            // the shared checkpoint signal without replacing their current legs.
            for (const name of bots) {
                const prior = latest(name);
                if (prior?.id === id) save([name], { ...prior, immediate: true,
                    message: prior.status === 'waiting' ? updated.message : prior.message },
                    { kind: 'progress', message: updated.message, actor: bot });
            }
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
        if (record.parallelDelivery && record.status === 'running') {
            throw new Error('Delivery preparation has started. Stop the queue before changing quantities.');
        }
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
        execute: ExecuteStep, sequence?: CommandSequence, prepareDelivery?: PrepareDelivery, immediate = false) {
        if (immediate && !collectionDelivery(steps)) throw new Error('Run now requires a collection delivered to one recipient.');
        const bots = participants.map(({ name }) => name);
        if (bots.some(busy)) throw new Error('A participating bot already has a temporary command.');
        const idle = participants.filter(participant => participant.idle).length;
        const message = immediate ? 'Interrupting the current activities now.' : idle === participants.length ? 'Preparing the game clients.'
            : idle ? 'Preparing game clients and waiting for safe checkpoints.'
                : 'Waiting for the running activities to reach safe checkpoints.';
        const { command, waitForBank: bankOnly } = steps[0];
        const independent = !!sequence && independentTransfers(steps);
        const parallel = independent && !!prepareDelivery && parallelCollectionDelivery(steps);
        const record: CommandRecord = { id: randomUUID(), bot: participants[0].name, command, sequence, steps,
            ...(parallel && { parallelDelivery: true as const }), ...(immediate && { immediate: true as const }),
            editRevision: randomUUID(), issuedAt: Date.now(), status: 'waiting', message };
        for (const bot of bots) pruneEvents.run(bot, bot);
        save(bots, record, { kind: 'queued', message });
        for (const bot of bots) running.set(bot.toLowerCase(), record.id);
        const force = new AbortController();
        if (immediate) force.abort();
        const stop = new AbortController();
        active.set(record.id, { bots, record, force, stop, bankOnly });
        const work = independent
            ? dispatchTransfers(bots, record, participants, force.signal, stop.signal, steps, execute, parallel ? prepareDelivery : undefined)
            : dispatch(bots, record, participants, force.signal, stop.signal, steps, execute);
        void work.finally(() => {
            active.delete(record.id);
            for (const bot of bots) releaseBot(bot, record.id);
        }).catch(() => console.error('Could not save the Fleet Desk command outcome.'));
        return record;
    }

    // A pure transfer queue has one owner but independent partners. Never hold
    // a later bank partner just because it was reserved at submission. Delivery
    // collection can prepare all unique donors concurrently; the owner trades
    // only after a donor arrives, and only with one donor at a time.
    async function dispatchTransfers(bots: string[], record: CommandRecord, participants: Participant[],
        force: AbortSignal, stop: AbortSignal, steps: CommandStep[], execute: ExecuteStep, prepareDelivery?: PrepareDelivery) {
        const sequence = record.sequence!;
        const owner = participants[0]!;
        const byName = new Map(participants.map(p => [p.name.toLowerCase(), p]));
        const remaining = new Set(bots);
        const releases = new Map<string, { release: () => void; ready: Promise<void>; done: Promise<string | undefined> }>();
        const resumes: Promise<void>[] = [];
        const ids = new Map(steps.map((step, i) => [step, i === 0 ? record.id : randomUUID()]));
        // EditStep replaces a step object while it is still waiting; IDs are
        // allocated on first use as well as for the original reviewed steps.
        const eventFor = (step: CommandStep) => {
            let id = ids.get(step);
            if (!id) { id = randomUUID(); ids.set(step, id); }
            return { ...record, id, command: step.command };
        };
        const partnerFor = (step: CommandStep) => {
            if (step.command.action !== 'trade') throw new Error('Expected a managed transfer.');
            return byName.get(step.command.partner.toLowerCase())!;
        };
        function acquire(participant: Participant, step: CommandStep, waitingSignal = stop) {
            if (releases.has(participant.name)) return releases.get(participant.name)!.ready;
            const ready = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
            const cancel = new AbortController();
            const timeout = setTimeout(() => cancel.abort(new Error('The activity did not reach a safe checkpoint in time.')), 90_000);
            const onStop = () => cancel.abort(waitingSignal.reason);
            const onAbort = () => ready.reject(cancel.signal.reason);
            waitingSignal.addEventListener('abort', onStop, { once: true });
            cancel.signal.addEventListener('abort', onAbort, { once: true });
            if (waitingSignal.aborted) onStop();
            let yielded = false;
            const done = Promise.resolve().then(() => participant.hold(cancel.signal, async () => {
                cancel.signal.throwIfAborted();
                yielded = true;
                appendEvent([participant.name, ...(participant === owner ? [] : [owner.name])], eventFor(step),
                    { kind: 'diagnostic', actor: participant.name, message: 'Released game control to the command.' });
                ready.resolve();
                await release.promise;
            }, force)).then(() => {
                if (!yielded) ready.reject(new Error(participant.name + ' did not yield to the command.'));
                return undefined;
            }, error => {
                if (!yielded) { ready.reject(error); return undefined; }
                return error instanceof Error ? error.message : 'The prior activity could not resume.';
            });
            const waiting = ready.promise.finally(() => {
                clearTimeout(timeout);
                waitingSignal.removeEventListener('abort', onStop);
                cancel.signal.removeEventListener('abort', onAbort);
            });
            releases.set(participant.name, { release: release.resolve, ready: waiting, done });
            return waiting;
        }
        function finish(participant: Participant, completed: CommandRecord, step: CommandStep) {
            const name = participant.name;
            if (!remaining.delete(name)) return;
            // Stop/update commands must never overwrite a donor which has
            // already completed this queue and may have started a new command.
            const entry = active.get(record.id);
            if (entry) entry.bots = entry.bots.filter(bot => bot !== name);
            const held = releases.get(name);
            save([name], { ...completed, ...(held && { resuming: true as const }) });
            held?.release();
            const resume = (async () => {
                const failure = await held?.done;
                const result = failure ? { ...completed, resumeFailed: true as const,
                    message: completed.message + ' Could not resume ' + name + '. ' + failure } : completed;
                save([name], result);
                if (held) appendEvent([name], eventFor(step), { kind: 'diagnostic', actor: name,
                    message: failure ? 'Could not resume the activity. ' + failure : 'Released temporary command control.' });
                if (failure) appendEvent([owner.name], eventFor(step),
                    { kind: 'diagnostic', actor: name, message: 'Could not resume the activity. ' + failure });
                releaseBot(name, record.id);
                return;
            })();
            resumes.push(resume);
            void resume.catch(() => {});
        }
        function stepExecution(step: CommandStep, signal: AbortSignal, preparedDelivery?: true): CommandExecution {
            const partner = partnerFor(step);
            const event = eventFor(step);
            const targets = [owner.name, partner.name];
            const report: CommandReporter = (message, actor) => {
                if (signal.aborted || !remaining.has(partner.name)) return;
                // Parallel preparation reports to its own history rather than
                // overwriting the shared queue owner's current trading step.
                if (record.command === step.command) {
                    record.message = actor ? actor + ' · ' + message : message;
                    save([owner.name], record);
                }
                save([partner.name], { ...record, command: step.command, status: 'running', message: actor ? actor + ' · ' + message : message });
                appendEvent(targets, event, { kind: 'progress', message, actor });
            };
            return { immediate: force.aborted, signal, report,
                log: (message, actor) => appendEvent(targets, event, { kind: 'diagnostic', message, actor }),
                ...(preparedDelivery && { preparedDelivery }) };
        }
        let offset = 0;
        let current = steps[0]!;
        let executing = false;
        let outcome: CommandOutcome = { status: 'failed', message: 'The command did not start.' };
        const succeeded = new Set<CommandStep>();
        const prepared = new Set<CommandStep>();
        const failed = new Map<CommandStep, CommandOutcome>();
        const loggedFailures = new Set<CommandStep>();
        const signal = stop;
        function begin(step: CommandStep, waiting = false) {
            // The reviewed order is retained for bank transfers. For delivery
            // the completed prefix reflects actual arrival/trade order.
            if (prepareDelivery) {
                const index = steps.indexOf(step);
                if (index !== offset) [steps[offset], steps[index]] = [steps[index]!, steps[offset]!];
            }
            current = step;
            record.command = step.command;
            record.sequence = { ...sequence, position: sequence.position + offset };
            record.status = waiting ? 'waiting' : 'running';
            record.message = waiting ? 'Waiting for the next partner to reach a safe checkpoint.' : 'Connecting to the game client.';
            save([owner.name, partnerFor(step).name], record);
        }
        function endLeg(step: CommandStep, result: CommandOutcome) {
            const partner = partnerFor(step);
            appendEvent([owner.name, partner.name], eventFor(step), { kind: result.status, message: result.message });
            if (result.status === 'succeeded') {
                succeeded.add(step);
                offset++;
                // A repeated partner is released only after its last use.
                if (!steps.slice(offset).some(next => partnerFor(next) === partner)) {
                    finish(partner, { ...record, command: step.command, ...result, stopping: undefined }, step);
                }
            } else { failed.set(step, result); loggedFailures.add(step); }
        }
        try {
            await acquire(owner, current);
            stop.throwIfAborted();
            if (prepareDelivery) {
                record.status = 'running';
                record.message = 'Preparing deliveries in parallel.';
                save([owner.name], record);
                // Snapshot all legs before the actual trade order is established.
                const legs = [...steps];
                let turn = Promise.resolve();
                // A failed donor does not cancel other withdrawals or trips. Only an explicit stop does.
                const jobs = legs.map(async step => {
                    const partner = partnerFor(step);
                    let ownsTurn: (() => void) | undefined;
                    let previous: Promise<void> | undefined;
                    const join = () => {
                        if (!previous) {
                            previous = turn;
                            const next = Promise.withResolvers<void>();
                            // A waiting donor can fail before its predecessor
                            // finishes. Preserve the chain even in that case.
                            turn = previous.then(() => next.promise);
                            ownsTurn = next.resolve;
                        }
                        return previous;
                    };
                    let begun = false;
                    const fail = (result: CommandOutcome) => {
                        failed.set(step, result);
                        if (!loggedFailures.has(step)) {
                            appendEvent([owner.name, partner.name], eventFor(step), { kind: result.status, message: result.message });
                            loggedFailures.add(step);
                        }
                        finish(partner, { ...record, command: step.command, ...result, stopping: undefined }, step);
                    };
                    try {
                        await acquire(partner, step, signal);
                        signal.throwIfAborted();
                        const prep = await prepareDelivery(step, { ...stepExecution(step, signal), deliveryReady: join });
                        if (prep.status !== 'succeeded') { fail(prep); return; }
                        prepared.add(step);
                        // Real donors join at their first arrival and keep following
                        // while waiting. Fixture/legacy providers may join here.
                        await join();
                        signal.throwIfAborted();
                        begin(step);
                        begun = true;
                        const result = await execute(step, stepExecution(step, stop, true));
                        endLeg(step, result);
                        if (result.status !== 'succeeded') {
                            offset++;
                            fail({ ...result, message: result.message + ' Check the donor backpack.' });
                        }
                    } catch (error) {
                        if (begun) offset++;
                        fail({ status: prepared.has(step) ? 'uncertain' : stop.aborted ? 'stopped' : 'failed',
                            message: (error instanceof Error ? error.message : 'Delivery did not complete.') +
                                (prepared.has(step) ? ' Check the donor backpack.' : '') });
                    } finally {
                        ownsTurn?.();
                    }
                });
                await Promise.all(jobs);
                if (failed.size) {
                    const results = [...failed.entries()];
                    record.sequence = { ...sequence, position: sequence.position + legs.length - 1 };
                    outcome = {
                        status: results.some(([, result]) => result.status === 'uncertain') ? 'uncertain' : stop.aborted ? 'stopped' : 'failed',
                        message: `Completed ${succeeded.size} of ${legs.length} deliveries. ` +
                            results.map(([step, result]) => partnerFor(step).name + ': ' + result.message).join(' '),
                    };
                } else outcome = { status: 'succeeded', message: 'Completed all ' + sequence.total + ' actions.' };
            } else {
                for (let i = 0; i < steps.length; i++) {
                    const step = steps[i]!;
                    stop.throwIfAborted();
                    begin(step, true);
                    await acquire(partnerFor(step), step);
                    stop.throwIfAborted();
                    // Quantity edits are allowed while a bank leg is waiting.
                    const readyStep = steps[i]!;
                    begin(readyStep);
                    executing = true;
                    outcome = await execute(readyStep, stepExecution(readyStep, stop));
                    executing = false;
                    endLeg(readyStep, outcome);
                    if (outcome.status !== 'succeeded') break;
                }
                if (outcome.status === 'succeeded') outcome = { status: 'succeeded', message: 'Completed all ' + sequence.total + ' actions.' };
            }
        } catch (error) {
            outcome = { status: executing ? 'uncertain' : stop.aborted ? 'stopped' : 'failed', message: error instanceof Error ? error.message : 'The transfer stopped unexpectedly.' };
            failed.set(current, outcome);
            appendEvent([owner.name, partnerFor(current).name], eventFor(current), { kind: outcome.status, message: outcome.message });
        } finally {
            if (outcome.status !== 'succeeded' && succeeded.size < steps.length && !prepareDelivery) outcome.message += ' Remaining actions skipped.';
            const completed = { ...record, ...outcome, stopping: undefined };
            record.status = outcome.status;
            for (const participant of participants) if (participant !== owner && remaining.has(participant.name)) {
                const leg = steps.find(step => partnerFor(step) === participant && !succeeded.has(step)) ?? current;
                const result = prepared.has(leg) ? { status: 'uncertain' as const, message: (failed.get(leg)?.message ?? 'Prepared delivery did not trade.') + ' Check the backpack.' } : failed.get(leg) ?? (
                    outcome.status === 'succeeded' ? outcome : { status: 'stopped' as const, message: 'Transfer skipped.' });
                finish(participant, { ...completed, command: leg.command, ...result }, leg);
            }
            // The queue cannot be reconciled or replayed while individual
            // handoffs are still completing.
            save([owner.name], { ...completed, resuming: true });
            await Promise.allSettled(resumes);
            finish(owner, completed, current);
            await Promise.allSettled(resumes);
        }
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
                const result = failure ? { ...completed, resumeFailed: true as const, message: `${completed.message} Could not resume ${name}. ${failure}` }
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

