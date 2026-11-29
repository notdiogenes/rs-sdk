import { BotActions } from '../sdk/actions';
import { abortable, executionContext } from '../sdk/execution-context';
import { BotSDK } from '../sdk/index';
import { countInventoryById } from '../sdk/trade-helpers';
import type { BankItem, InventoryItem, TradeItem } from '../sdk/types';
import { bankLocations, fishingGuildBank, place } from './bank-locations';
import type { CommandItem, CommandOutcome, FleetCommand } from './dashboard-commands';
import { botCredentials } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';

type Profile = { name: string; directory: string };
type Session = { name: string; sdk: BotSDK; bot: BotActions };
type ResolvedItem = { id: number; name: string; quantity: number; carriedId: number };

const banks = [place('Catherby Bank', 2809, 3441), fishingGuildBank, ...Object.values(bankLocations)];
const distance = (x: number, z: number, to: { x: number; z: number }) => Math.max(Math.abs(x - to.x), Math.abs(z - to.z));
const normalize = (name: string) => name.trim().toLowerCase();
const namePattern = (name: string) => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
const actionVerb = { deposit: 'Deposited', withdraw: 'Withdrew', trade: 'Traded' };
let noteIds: Promise<Map<number, number>> | undefined;

function banknotes() {
    return noteIds ??= Bun.file(new URL('../server/content/pack/obj.pack', import.meta.url)).text().then(contents => {
        const ids = new Map<string, number>();
        for (const line of contents.split('\n')) {
            const match = /^(\d+)=(\w+)$/.exec(line.trim());
            if (match) ids.set(match[2]!, Number(match[1]));
        }
        const notes = new Map<number, number>();
        for (const [name, id] of ids) {
            const note = ids.get('cert_' + name);
            if (note !== undefined) notes.set(id, note);
        }
        return notes;
    }).catch(error => { noteIds = undefined; throw error; });
}

export function resolveCommandItems(source: (InventoryItem | BankItem)[], requested: CommandItem[], withdraw: boolean,
    notes: ReadonlyMap<number, number>): ResolvedItem[] {
    const contents = countInventoryById(source);
    const notedIds = new Set(notes.values());
    const prepared = new Map<number, ResolvedItem>();
    for (const order of requested) {
        const name = normalize(order.item);
        const isId = /^\d+$/.test(name);
        const exactCarriedId = isId && !order.noted;
        const eligible = [...contents].filter(([id]) => withdraw || exactCarriedId || notedIds.has(id) === order.noted);
        const byName = (plural: boolean) => eligible.filter(([, item]) => normalize(item.name) + (plural ? 's' : '') === name);
        const exact = isId ? eligible.filter(([id]) => id === Number(name) ||
            !withdraw && order.noted && notes.get(Number(name)) === id) : byName(false);
        const matches = exact.length || isId ? exact : byName(true);
        if (matches.length !== 1) {
            throw new Error(matches.length ? `More than one item matches ${order.item}. Enter its item ID.`
                : `Could not find ${order.noted ? 'noted ' : ''}${order.item} in the ${withdraw ? 'bank' : 'backpack'}.`);
        }
        const [id, item] = matches[0]!;
        const carriedId = withdraw && order.noted ? notes.get(id) : id;
        if (carriedId === undefined) throw new Error(`${item.name} cannot be withdrawn as a banknote.`);
        if (prepared.has(id)) throw new Error(`Enter ${item.name} once per command.`);
        if (item.count < order.quantity) {
            throw new Error(`Found ${item.count} × ${item.name}. The command requires ${order.quantity}.`);
        }
        prepared.set(id, { id, name: item.name, quantity: order.quantity, carriedId });
    }
    return [...prepared.values()];
}

async function openNearestBank({ bot, sdk }: Session) {
    if (sdk.getState()?.bank.isOpen) return;
    const tryBank = async () => {
        const opened = await bot.openBank();
        if (opened.success) {
            await sdk.waitForCondition(state => state.bank.isOpen, 2500).catch(() => {
                throw new Error('A game interface opened instead of the bank.');
            });
        }
        return opened;
    };
    const nearby = await tryBank();
    if (nearby.success) return;
    const player = sdk.getState()?.player;
    if (!player || player.level !== 0) throw new Error(nearby.message + '. No known bank route starts on this floor.');
    const closest = [...banks].sort((a, b) => distance(player.worldX, player.worldZ, a) - distance(player.worldX, player.worldZ, b));
    for (const target of closest.slice(0, 3)) {
        const travelled = await bot.walkTo(target.x, target.z, 3, { timeout: 95_000 });
        if (!travelled.success) continue;
        if ((await tryBank()).success) return;
    }
    throw new Error('Could not open a nearby bank or reach one of the closest known banks.');
}

async function bank(session: Session, action: 'deposit' | 'withdraw', items: CommandItem[], notes: Map<number, number>,
    effects: () => void): Promise<CommandOutcome> {
    const { bot, sdk } = session;
    const withdraw = action === 'withdraw';
    const completed: string[] = [];
    try {
        await openNearestBank(session);
        const prepared = resolveCommandItems(withdraw ? sdk.getState()!.bank.items : sdk.getInventory(), items, withdraw, notes);
        for (const { id, name, quantity, carriedId } of prepared) {
            const before = countInventoryById(sdk.getInventory()).get(carriedId)?.count ?? 0;
            const entry = withdraw ? sdk.getState()?.bank.items.find(item => item.id === id) : sdk.getInventory().find(item => item.id === id);
            if (!entry) throw new Error(`${name} is no longer available.`);
            effects();
            const result = withdraw ? await bot.withdrawItem(entry, quantity, { asNote: id !== carriedId })
                : await bot.depositItem(entry as InventoryItem, quantity);
            const after = countInventoryById(sdk.getInventory()).get(carriedId)?.count ?? 0;
            const moved = withdraw ? after - before : before - after;
            const label = id !== carriedId ? 'noted ' + name : name;
            if (moved > 0) completed.push(`${moved} × ${label}`);
            if (moved !== quantity) {
                const detail = result.success ? `The requested item ID ${carriedId} did not change by ${quantity}.` : result.message;
                return { status: 'uncertain', message: `Confirmed ${completed.join(', ') || 'no items'}. ${detail}` };
            }
        }
        return { status: 'succeeded', message: `${actionVerb[action]} ${completed.join(', ')}.` };
    } finally {
        const state = sdk.getState();
        const closed = state?.bank.isOpen ? await bot.closeBank() : state?.interface.isOpen ? await bot.closeInterface() : undefined;
        if (closed && !closed.success) throw new Error(closed.message);
    }
}

export function exactTradeOffer(offer: TradeItem[], expected: readonly { id: number; quantity: number }[]) {
    const received = countInventoryById(offer);
    return received.size === expected.length && expected.every(({ id, quantity }) => received.get(id)?.count === quantity);
}

async function trade(giver: Session, receiver: Session, items: CommandItem[], notes: Map<number, number>,
    effects: () => void): Promise<CommandOutcome> {
    const prepared = resolveCommandItems(giver.sdk.getInventory(), items, false, notes);
    const from = giver.sdk.getState()?.player;
    const to = receiver.sdk.getState()?.player;
    if (!from || !to || from.level !== to.level) throw new Error('Both bots must be on the same floor to meet.');
    const recipient = namePattern(receiver.name);
    const sender = namePattern(giver.name);
    if (!giver.sdk.findNearbyPlayer(recipient) || distance(from.worldX, from.worldZ, { x: to.worldX, z: to.worldZ }) > 5) {
        const walk = await giver.bot.walkTo(to.worldX, to.worldZ, 3);
        if (!walk.success) throw new Error(`Could not reach ${receiver.name}: ${walk.message}`);
    }
    await Promise.all([
        giver.sdk.waitForCondition(() => !!giver.sdk.findNearbyPlayer(recipient), 10_000),
        receiver.sdk.waitForCondition(() => !!receiver.sdk.findNearbyPlayer(sender), 10_000),
    ]);
    effects();
    const [give, receive] = await Promise.allSettled([
        giver.bot.trade(recipient, { give: prepared.map(({ id, quantity }) => ({ item: id, amount: quantity })),
            accept: offer => offer.length === 0 }),
        receiver.bot.trade(sender, { accept: offer => exactTradeOffer(offer, prepared) }),
    ]);
    if (give.status === 'fulfilled' && receive.status === 'fulfilled') {
        if (give.value.success && receive.value.success && exactTradeOffer(give.value.gave, prepared) &&
            exactTradeOffer(receive.value.received, prepared)) {
            return { status: 'succeeded', message: `Traded ${prepared.map(item => `${item.quantity} × ${item.name}`).join(', ')} to ${receiver.name}.` };
        }
        if (!give.value.success && !receive.value.success && give.value.reason === 'declined' && receive.value.reason === 'declined') {
            return { status: 'failed', message: 'Both bots reported that the trade was declined.' };
        }
    }
    return { status: 'uncertain', message: 'Both bots could not verify the exact trade. Check their backpacks before issuing it again.' };
}

export async function executeFleetCommand(command: FleetCommand, profiles: [Profile, ...Profile[]], pathfindingSocket?: string): Promise<CommandOutcome> {
    const sessions: Session[] = [];
    const signal = AbortSignal.timeout(240_000);
    let effectsStarted = false;
    const effects = () => { effectsStarted = true; };
    try {
        const notes = await banknotes();
        for (const profile of profiles) {
            const { username, password } = await botCredentials(profile.name, profile.directory);
            const sdk = new BotSDK({ botUsername: username, password, gatewayUrl: 'wss://rs-sdk.maxbittker.com/gateway',
                connectionMode: 'control', autoLaunchBrowser: false, autoReconnect: false, showChat: false, pathfindingSocket,
                connectTimeout: 10_000, readyTimeout: 10_000 });
            sessions.push({ name: profile.name, sdk, bot: new BotActions(sdk) });
        }
        return await executionContext.run({ signal }, async () => {
            const connected = await Promise.allSettled(sessions.map(async ({ name, sdk }) => {
                await abortable(sdk.connect());
                const tick = sdk.getState()?.tick;
                const live = await sdk.waitForCondition(state => state.tick !== tick && !!state.player, 10_000);
                if (!isSafeTaskUpdateState(live, sdk.getStateAge())) throw new Error(`${name} is no longer at a safe point.`);
            }));
            for (const result of connected) if (result.status === 'rejected') throw result.reason;
            return command.action === 'trade' ? trade(sessions[0]!, sessions[1]!, command.items, notes, effects)
                : bank(sessions[0]!, command.action, command.items, notes, effects);
        });
    } catch (error) {
        return { status: effectsStarted ? 'uncertain' : 'failed',
            message: signal.aborted ? 'The temporary command timed out.' : error instanceof Error ? error.message : 'The command stopped unexpectedly.' };
    } finally {
        await Promise.allSettled(sessions.map(async ({ sdk, bot }) => {
            try {
                if (sdk.getTradeState().isOpen) await bot.declineTrade();
                const state = sdk.getState();
                if (state?.bank.isOpen) await bot.closeBank();
                else if (command.action !== 'trade' && state?.interface.isOpen) await bot.closeInterface();
            } finally { await sdk.disconnect(); }
        }));
    }
}
