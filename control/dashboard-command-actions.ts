import { join } from 'node:path';
import { prepareInventoryCommand } from '../sdk/inventory-command';
import { isBankCommand, type ItemCommand } from './dashboard-commands';
import { BotActions } from '../sdk/actions';
import { abortable, executionContext, executionWait, throwIfExecutionAborted } from '../sdk/execution-context';
import { chooseTeleport, teleportMenu } from '../sdk/navgrid/teleport-dialog';
import { nonJewelleryTeleports } from '../sdk/travel-supplies';
import type { TravelTile } from '../sdk/travel-route';
import { planTravelPreparation } from './dashboard-travel-supplies';
import { BotSDK } from '../sdk/index';
import { countInventoryById } from '../sdk/trade-helpers';
import { getPlayerLocation } from '../sdk/player-locations';
import type { BankItem, BotWorldState, InventoryItem, TradeItem, TradeResult } from '../sdk/types';
import { fleetBanks, nearbyCommandBank, travelBankPresets } from './bank-locations';
import type { CommandExecution, CommandItem, CommandOutcome, CommandReporter, FleetCommand, TravelCommand } from './dashboard-commands';
import { gatewayCredentials, hostedBotState } from './hosted-bot';
import { isSafeTaskUpdateState } from './task-update-safety';
import { deliveryDistance, followDelivery, type DeliveryLocator } from './dashboard-delivery-follow';

type Profile = { name: string; directory: string };
type Session = { name: string; sdk: BotSDK; bot: BotActions };
type ResolvedItem = { id: number; name: string; quantity: number; carriedId: number };
type ItemCatalog = { notes: Map<number, number>; stackable: Set<number> };
class CommandStockError extends Error {}
class BankHandoffLost extends Error {}

const distance = (x: number, z: number, to: { x: number; z: number }) => Math.max(Math.abs(x - to.x), Math.abs(z - to.z));
const normalize = (name: string) => name.trim().toLowerCase();
const namePattern = (name: string) => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
const position = (player: TradeTile | null | undefined) => player
    ? `(${player.worldX}, ${player.worldZ}) on floor ${player.level}` : 'an unknown tile';
const actionVerb = { deposit: 'Deposited', withdraw: 'Withdrew', trade: 'Traded' };
let itemCatalog: Promise<ItemCatalog & { names: Map<number, string>; worn: Map<number, string>; twoHanded: Set<number> }> | undefined;

function commandItems() {
    return itemCatalog ??= Bun.file(new URL('../server/content/pack/obj.pack', import.meta.url)).text().then(async contents => {
        const ids = new Map<string, number>();
        for (const line of contents.split('\n')) {
            const match = /^(\d+)=(\w+)$/.exec(line.trim());
            if (match) ids.set(match[2]!, Number(match[1]));
        }
        const notes = new Map<number, number>();
        const stackable = new Set<number>();
        for (const [name, id] of ids) {
            const note = ids.get('cert_' + name);
            if (note !== undefined) {
                notes.set(id, note);
                stackable.add(note);
            }
        }
        const names = new Map<number, string>();
        const worn = new Map<number, string>();
        const twoHanded = new Set<number>();
        const scripts = join(import.meta.dir, '../server/content/scripts');
        for await (const file of new Bun.Glob('**/*.obj').scan(scripts)) {
            const config = (await Bun.file(join(scripts, file)).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
            let id: number | undefined;
            for (const raw of config.split('\n')) {
                const line = raw.trim();
                if (line.startsWith('[')) id = ids.get(line.slice(1, -1));
                else if (id !== undefined && line.startsWith('name=')) names.set(id, line.slice(5));
                else if (id !== undefined && line.startsWith('wearpos=')) worn.set(id, line.slice(8));
                else if (id !== undefined && line === 'wearpos2=lefthand') twoHanded.add(id);
                else if (id !== undefined && /^stackable=(yes|true|1)$/.test(line)) stackable.add(id);
            }
        }
        for (const [base, note] of notes) if (names.has(base)) names.set(note, names.get(base)! + ' (noted)');
        return { names, notes, stackable, worn, twoHanded };
    }).catch(error => { itemCatalog = undefined; throw error; });
}

export async function itemMetadata() {
    const { names, notes, stackable, worn, twoHanded } = await commandItems();
    return { transfers: true, deliverHere: true, deliveryRules: true, names: Object.fromEntries(names), notes: Object.fromEntries(notes), stackable: [...stackable], worn: Object.fromEntries(worn), twoHanded: [...twoHanded] };
}

export function resolveCommandItems(source: (InventoryItem | BankItem)[], requested: CommandItem[], withdraw: boolean,
    notes: ReadonlyMap<number, number>, sourceLabel = withdraw ? 'bank' : 'backpack'): ResolvedItem[] {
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
        if (!matches.length) throw new CommandStockError(`Could not find ${order.noted ? 'noted ' : ''}${order.item} in the ${sourceLabel}.`);
        if (matches.length > 1) throw new Error(`More than one item matches ${order.item}. Enter its item ID.`);
        const [id, item] = matches[0]!;
        const carriedId = withdraw && order.noted ? notes.get(id) : id;
        if (carriedId === undefined) throw new Error(`${item.name} cannot be withdrawn as a banknote.`);
        if (prepared.has(id)) throw new Error(`Enter ${item.name} once per command.`);
        if (item.count < order.quantity) {
            throw new CommandStockError(`Found ${item.count} × ${item.name} in the ${sourceLabel}. The command requires ${order.quantity}.`);
        }
        prepared.set(id, { id, name: item.name, quantity: order.quantity, carriedId });
    }
    return [...prepared.values()];
}

export type TradeTile = Pick<NonNullable<BotWorldState['player']>, 'worldX' | 'worldZ' | 'level'>;

async function reachTradeMeeting({ bot, sdk, name }: Session, tile: TradeTile, report: CommandReporter, delivery = false) {
    const attempted = new Set<string>();
    let message = 'Player location is unavailable.';
    for (;;) {
        throwIfExecutionAborted();
        const state = sdk.getState();
        const player = state?.player;
        const from = position(player);
        if (!player || !state?.inGame || player.isDead || attempted.has(from)) break;
        attempted.add(from);
        const travel = await bot.travelTo({ x: tile.worldX, z: tile.worldZ, level: tile.level },
            { allowedTeleports: nonJewelleryTeleports, tolerance: 1, report: detail => report(detail, name) });
        if (travel.success) return;
        message = travel.message;
        if (travel.reason === 'stale_state') break;
        // A ferry or other transition may have moved the bot even though the full route failed.
        // Replan towards the same meeting tile from the observed landing.
    }
    throw new Error(`${name} could not reach the ${delivery ? 'recipient' : 'meeting bank'} at ${position(tile)}. ${message}`);
}

async function openNearestBank({ name, bot, sdk }: Session, report: CommandReporter, log: CommandReporter,
    meeting?: TradeTile, banks = fleetBanks) {
    const from = sdk.getState()?.player;
    if (meeting && (!from || from.level !== meeting.level ||
        distance(from.worldX, from.worldZ, { x: meeting.worldX, z: meeting.worldZ }) > tradeReachDistance)) {
        report(`Travelling to the sender’s bank at ${position(meeting)}.`, name);
        await reachTradeMeeting({ name, bot, sdk }, meeting, report);
    }
    if (sdk.getState()?.bank.isOpen) {
        log(`Bank already open at ${position(sdk.getState()?.player)}.`, name);
        return;
    }
    const tryBank = async () => {
        const opened = await bot.openBank();
        if (opened.success) {
            await sdk.waitForCondition(state => state.bank.isOpen, 2500).catch(() => {
                throw new Error('A game interface opened instead of the bank.');
            });
            log(`Opened the bank at ${position(sdk.getState()?.player)}.`, name);
        }
        return opened;
    };
    report('Looking for a nearby bank.', name);
    const nearby = await tryBank();
    if (nearby.success) return;
    if (meeting) throw new Error(`Could not open the bank at the trade meeting point: ${nearby.message}`);
    const player = sdk.getState()?.player;
    if (!player) throw new Error(nearby.message + '. Player location is unavailable.');
    const candidates = [...banks].sort((a, b) => distance(player.worldX, player.worldZ, a) - distance(player.worldX, player.worldZ, b));
    log(`${nearby.message} Bank candidates from ${position(player)}: ${candidates.map(bank => bank.name).join(', ')}.`, name);
    for (const target of candidates) {
        throwIfExecutionAborted();
        report(`Travelling to ${target.name}.`, name);
        const travelled = await bot.travelTo({ x: target.x, z: target.z, level: 0 },
            { allowedTeleports: nonJewelleryTeleports, tolerance: 3, report: message => report(message, name) });
        if (!travelled.success) {
            log(`Travel to ${target.name} failed at ${position(sdk.getState()?.player)}. ${travelled.message}`, name);
            const current = sdk.getState();
            if (!current?.inGame || !current.player || current.player.isDead || travelled.reason === 'stale_state') {
                throw new Error(travelled.message);
            }
            continue;
        }
        const opened = await tryBank();
        if (opened.success) return;
        log(`Could not open ${target.name} at ${position(sdk.getState()?.player)}. ${opened.message}`, name);
    }
    throw new Error('Could not open a nearby bank or reach one of the closest known banks.');
}

async function bank(session: Session, action: 'deposit' | 'withdraw', items: CommandItem[], catalog: ItemCatalog,
    effects: () => void, { report, log }: CommandExecution, bankOnly?: true, reserve?: number): Promise<CommandOutcome> {
    const { bot, sdk } = session;
    const withdraw = action === 'withdraw';
    const completed: string[] = [];
    try {
        if (bankOnly && !sdk.getState()?.bank.isOpen) {
            const target = nearbyCommandBank(sdk.getState());
            if (!target) throw new BankHandoffLost('The bot is no longer at a nearby bank.');
            report('Opening the nearby bank.', session.name);
            const sent = target.kind === 'loc'
                ? await sdk.sendInteractLoc(target.loc.x, target.loc.z, target.loc.id, target.opIndex)
                : await sdk.sendInteractNpc(target.npc.index, target.opIndex);
            if (!sent.success) throw new Error(sent.message);
            await sdk.waitForCondition(state => state.bank.isOpen, 10_000);
            log(`Opened the bank at ${position(sdk.getState()?.player)}.`, session.name);
        } else await openNearestBank(session, report, log);
        const prepared = resolveCommandItems(withdraw ? sdk.getState()!.bank.items : sdk.getInventory(), items, withdraw, catalog.notes);
        for (const { id, name, quantity, carriedId } of prepared) {
            const readEntry = () => {
                const entry = withdraw ? sdk.getState()?.bank.items.find(item => item.id === id) : sdk.getInventory().find(item => item.id === id);
                if (!entry) throw new Error(`${name} is no longer available.`);
                if (reserve !== undefined && entry.count - quantity < reserve) {
                    throw new Error(`${session.name} needs to keep ${reserve} × ${name}. Refresh Transfers before collecting.`);
                }
                return entry;
            };
            // Only Collect has a reserve (including zero). Check it before depositing
            // anything and refresh the bank slot if the backpack changed.
            let entry = readEntry();
            if (reserve !== undefined && await bankTradeBackpack(session, prepared, catalog.notes, catalog.stackable, effects, report)) {
                entry = readEntry();
            }
            const before = countInventoryById(sdk.getInventory()).get(carriedId)?.count ?? 0;
            report(`${withdraw ? 'Withdrawing' : 'Depositing'} ${quantity} × ${name}.`, session.name);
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

/** Resolve exact IDs again after taking control. Never retry a destructive packet on timeout. */
export async function runItemCommand(session: Session, command: ItemCommand, effects: () => void,
    { report, log }: CommandExecution): Promise<CommandOutcome> {
    const { name, sdk, bot } = session;
    const { action } = command;
    if (action === 'visit-bank') {
        await openNearestBank(session, report, log);
        const count = sdk.getState()!.bank.items.length;
        const closed = await bot.closeBank();
        if (!closed.success) throw new Error(closed.message);
        return { status: 'succeeded', message: `Visited bank · ${count} stacks observed.` };
    }
    if (sdk.getState()?.bank.isOpen) {
        const closed = await bot.closeBank();
        if (!closed.success) throw new Error(closed.message);
    }
    const { item, quantity } = command.items[0]!;
    const id = Number(item);
    const takingOff = action === 'unequip';
    const entry = (takingOff ? sdk.getEquipment() : sdk.getInventory()).find(it => it.id === id);
    if (!entry) throw new Error(`Item ${item} is no longer ${takingOff ? 'equipped' : 'in the backpack'}.`);
    const count = (items: InventoryItem[]) => items.reduce((n, it) => n + (it.id === id ? it.count : 0), 0);
    const before = count(sdk.getInventory());
    report(`${action} · ${quantity} × ${entry.name}`, name);
    if (action === 'equip' || takingOff) {
        if (entry.count !== quantity) throw new Error('The equipment stack changed. Check the current quantity before retrying.');
        if (!takingOff && !entry.optionsWithIndex?.some(o => /^(wear|wield|equip)$/i.test(o.text))) {
            throw new Error(`${entry.name} cannot be equipped.`);
        }
        const worn = count(sdk.getEquipment());
        effects();
        const result = takingOff ? await bot.unequipItem(entry) : await bot.equipItem(entry);
        if (!result.success) throw new Error(result.message);
        const delta = takingOff ? -entry.count : entry.count;
        await sdk.waitForCondition(state => count(state.equipment) === worn + delta &&
            count(state.inventory) === before - delta, 4000);
    } else {
        if (quantity > before || action === 'drop' && entry.count > 1 && quantity !== entry.count) {
            throw new Error('The stack changed or only part of a stack was selected. Review the backpack again.');
        }
        let remaining = quantity;
        while (remaining > 0) {
            const state = sdk.getState();
            const current = state?.inventory.find(it => it.id === id);
            if (!state || !current || count(state.inventory) !== before - quantity + remaining ||
                action === 'drop' && current.count > remaining) throw new Error('Backpack changed during the action.');
            const plan = prepareInventoryCommand(state, { action, id, count: current.count, slot: current.slot });
            if ('status' in plan) throw new Error(plan.message);
            effects();
            const sent = plan.action.type === 'dropItem' ? await sdk.sendDropItem(current.slot)
                : await sdk.sendUseItem(current.slot, plan.action.optionIndex);
            if (!sent.success) throw new Error(sent.message);
            await sdk.waitForCondition(plan.observed, 5000);
            remaining -= action === 'drop' ? current.count : 1;
        }
    }
    return { status: 'succeeded', message: `${({ equip: 'Equipped', unequip: 'Removed', eat: 'Ate', drop: 'Dropped' })[action]} ${quantity} × ${entry.name}.` };
}

export function exactTradeOffer(offer: TradeItem[], expected: readonly { id: number; quantity: number }[]) {
    const received = countInventoryById(offer);
    return received.size === expected.length && expected.every(({ id, quantity }) => received.get(id)?.count === quantity);
}

function tradeCapacity(inventory: readonly Pick<InventoryItem, 'id' | 'count'>[],
    items: readonly Pick<ResolvedItem, 'id' | 'name' | 'quantity'>[], stackable: ReadonlySet<number>, purpose = 'for this trade') {
    const free = 28 - inventory.length;
    let needed = 0;
    for (const { id, name, quantity } of items) {
        if (!stackable.has(id)) {
            needed += quantity;
            continue;
        }
        const existing = inventory.find(item => item.id === id);
        if (!existing) needed++;
        else if (existing.count + quantity > 2_147_483_647) {
            return { missingSlots: 0, issue: `cannot fit ${quantity} × ${name} in the existing stack.` };
        }
    }
    return { missingSlots: Math.max(0, needed - free),
        issue: needed > free ? `has ${free} free backpack ${free === 1 ? 'slot' : 'slots'} and needs ${needed} ${purpose}.` : undefined };
}

export function tradeCapacityIssue(inventory: readonly Pick<InventoryItem, 'id' | 'count'>[],
    items: readonly Pick<ResolvedItem, 'id' | 'name' | 'quantity'>[], stackable: ReadonlySet<number>, purpose?: string) {
    return tradeCapacity(inventory, items, stackable, purpose).issue;
}

async function prepareTrade(giver: Session, items: CommandItem[], catalog: ItemCatalog, stackable: ReadonlySet<number>,
    ensureReceiverSpace: (prepared: ResolvedItem[]) => Promise<void>, effects: () => void,
    report: CommandReporter, log: CommandReporter) {
    const { sdk, bot } = giver;
    const carried = sdk.getInventory();
    const notes = catalog.notes;
    try {
        const prepared = resolveCommandItems(carried, items, false, notes);
        log('The backpack contains all requested trade items.', giver.name);
        return prepared;
    }
    catch (error) { if (!(error instanceof CommandStockError)) throw error; }

    // Keep the exact variant already identified in the backpack when a bank
    // also contains something with the same display name.
    const orders = items.map(order => {
        try {
            const [match] = resolveCommandItems(carried, [{ ...order, quantity: 1 }], false, notes);
            return { ...order, item: String(match!.id), noted: false };
        } catch (error) {
            if (!(error instanceof CommandStockError)) throw error;
            return order;
        }
    });
    report('Checking the bank for the remaining trade items.', giver.name);
    try {
        await openNearestBank(giver, report, log);
        const bank = sdk.getState()!.bank.items;
        const backpack = sdk.getInventory();
        const available = [...backpack, ...bank.flatMap(item => {
            const noteId = notes.get(item.id);
            return noteId === undefined ? [item] : [item, { ...item, id: noteId }];
        })];
        const prepared = resolveCommandItems(available, orders, false, notes, 'backpack and bank');
        const baseIds = new Map([...notes].map(([id, note]) => [note, id]));
        const contents = countInventoryById(backpack);
        const missing = prepared.map(item => ({ ...item, bankId: baseIds.get(item.id) ?? item.id,
            quantity: Math.max(0, item.quantity - (contents.get(item.id)?.count ?? 0)) })).filter(item => item.quantity > 0);
        const requiredByBankId = new Map<number, number>();
        for (const { bankId, quantity } of missing) requiredByBankId.set(bankId, (requiredByBankId.get(bankId) ?? 0) + quantity);
        for (const [id, quantity] of requiredByBankId) {
            const stock = bank.find(item => item.id === id);
            if (!stock || stock.count < quantity) throw new Error(`${giver.name} needs ${quantity} × ${stock?.name ?? id} from the bank and has ${stock?.count ?? 0}.`);
        }
        const space = tradeCapacityIssue(backpack, missing, stackable, 'to withdraw the remaining trade items');
        if (space) throw new Error(`${giver.name} ${space}`);
        await ensureReceiverSpace(prepared);

        for (const { id, bankId, name, quantity } of missing) {
            const stock = sdk.getState()?.bank.items.find(item => item.id === bankId);
            if (!stock) throw new Error(`${name} is no longer available in the bank.`);
            const before = countInventoryById(sdk.getInventory()).get(id)?.count ?? 0;
            report(`Withdrawing ${quantity} × ${bankId === id ? '' : 'noted '}${name} for the trade.`, giver.name);
            effects();
            await bot.withdrawItem(stock, quantity, { asNote: bankId !== id });
            const after = countInventoryById(sdk.getInventory()).get(id)?.count ?? 0;
            if (after - before !== quantity) {
                throw new Error(`${giver.name} could confirm only ${Math.max(0, after - before)} of ${quantity} × ${name} withdrawn. The trade stopped at withdrawal.`);
            }
            log(`Verified withdrawal of ${quantity} × ${name} (inventory item ${id}, count ${before} to ${after}).`, giver.name);
        }
        return prepared;
    } finally {
        if (sdk.getState()?.bank.isOpen && !(await bot.closeBank()).success) throw new Error(`${giver.name} could not close the bank to trade.`);
    }
}

async function bankTradeBackpack(receiver: Session, prepared: ResolvedItem[], notes: ReadonlyMap<number, number>,
    stackable: ReadonlySet<number>, effects: () => void, report: CommandExecution['report']) {
    const { sdk, bot, name } = receiver;
    const incomingStacks = new Set(prepared.filter(item => stackable.has(item.id)).map(item => item.id));
    const baseIds = new Map([...notes].map(([id, note]) => [note, id]));
    let freed = 0;
    for (;;) {
        const backpack = sdk.getInventory();
        const { missingSlots, issue } = tradeCapacity(backpack, prepared, stackable);
        if (!issue) return freed;
        if (!missingSlots) throw new Error(`${name} ${issue}`);
        const bankIds = new Set(sdk.getState()?.bank.items.map(item => item.id));
        const alreadyBanked = (item: InventoryItem) => bankIds.has(baseIds.get(item.id) ?? item.id);
        const candidates = backpack.filter(item => !incomingStacks.has(item.id))
            .sort((a, b) => Number(alreadyBanked(b)) - Number(alreadyBanked(a)) || b.slot - a.slot);
        if (candidates.length < missingSlots) throw new Error(`${name} could not free enough backpack slots while keeping the incoming stacks.`);
        const item = candidates[0]!;
        const beforeSlots = backpack.length;
        const beforeCount = countInventoryById(backpack).get(item.id)?.count ?? 0;
        report(`Banking ${item.count} × ${item.name} to make room for the trade.`, name);
        effects();
        const result = await bot.depositItem(item, item.count);
        const after = sdk.getInventory();
        const remaining = countInventoryById(after).get(item.id)?.count ?? 0;
        const cleared = beforeSlots - after.length;
        if (cleared < 1 || beforeCount - remaining !== item.count) {
            throw new Error(`${name} could not free a backpack slot by banking ${item.name}. ${result.message} The trade did not open.`);
        }
        freed += cleared;
    }
}

const tradeReachTimeoutMs = 10_000;
const tradeReachDistance = 2;
const tradeReachLogLimit = 5;

function tradeSide({ sdk, name }: Session, partnerName: string, log: CommandReporter) {
    const pattern = namePattern(partnerName);
    const observe = () => {
        const player = sdk.findNearbyPlayer(pattern);
        if (!player) return { player, status: 'no matching nearby player', ready: false };
        if (player.reachable === false) return { player, status: 'client flagged partner unreachable', ready: false };
        if (player.distance <= tradeReachDistance) return { player, status: 'ready', ready: true };
        return { player, status: `outside trade range (${tradeReachDistance} tiles)`, ready: false };
    };
    function record(stage: string, { player, status } = observe()) {
        const state = sdk.getState();
        const own = state ? `Self at ${position(state.player)}, tick ${state.tick}, revision ${state.revision ?? 'unknown'}, ` +
            `state age ${sdk.getStateAge()} ms, in game ${state.inGame}, bank ${state.bank.isOpen ? 'open' : 'closed'}` : 'No game state';
        const observed = player ? `. Saw ${player.name} at (${player.x}, ${player.z}), player index ${player.index}, ` +
            `distance ${player.distance}, reachable ${player.reachable ?? 'unknown'}` : '';
        log(`${stage} for ${partnerName} · ${status}${observed}. ${own}, nearby players ${state?.nearbyPlayers.length ?? 'unknown'}.`, name);
    }
    return {
        name, pattern, observe, record,
        async wait() {
            const initial = observe();
            record('Initial trade check', initial);
            let previousStatus = initial.status;
            let recorded = 1;
            await sdk.waitForCondition(() => {
                const observation = observe();
                if (observation.status !== previousStatus) {
                    if (recorded < tradeReachLogLimit || observation.ready) {
                        record('Trade check changed', observation);
                        recorded++;
                    }
                    previousStatus = observation.status;
                }
                return observation.ready;
            }, tradeReachTimeoutMs);
        },
    };
}

function describeTradeResult(result: PromiseSettledResult<TradeResult>): string {
    if (result.status === 'rejected') {
        return `Trade action threw · ${result.reason instanceof Error ? result.reason.message : 'unknown error'}`;
    }
    const { success, reason, message, gave, received, possiblyDropped } = result.value;
    const quantities = (items: TradeItem[]) => items.map(({ id, count }) => `${count} × item ${id}`).join(', ') || 'none';
    const detail = reason ? ` (${reason})` : '';
    return `Trade action ${success ? 'succeeded' : 'failed'}${detail} · ${message} · ` +
        `Gave ${quantities(gave)} · received ${quantities(received)}` +
        (possiblyDropped?.length ? ` · possibly dropped ${quantities(possiblyDropped)}` : '');
}

type Delivery = { target?: number };

function liveDeliveryTile(state: BotWorldState | null | undefined, age: number): TradeTile | null {
    const player = state?.player;
    if (!Number.isFinite(age) || age < 0 || age > 2000 || !state?.inGame || !player || player.isDead ||
        ![player.worldX, player.worldZ, player.level].every(Number.isInteger)) return null;
    return { worldX: player.worldX, worldZ: player.worldZ, level: player.level };
}

function followRecipient(session: Session, locate: DeliveryLocator, ready: (target: TradeTile) => boolean, report: CommandReporter) {
    return followDelivery({ locate, ready,
        travel: tile => session.bot.travelTo({ x: tile.worldX, z: tile.worldZ, level: tile.level },
            { allowedTeleports: nonJewelleryTeleports, fallbackWithoutTeleports: true, tolerance: 1,
                report: message => report(message, session.name) }),
        report: message => report(message, session.name) });
}

function deliveryTargetIssue(receiver: Session, order: CommandItem, target?: number) {
    if (target === undefined) return;
    const stock = receiver.sdk.getInventory().reduce((sum, item) =>
        sum + (item.id === Number(order.item) ? item.count : 0), 0);
    if (stock + order.quantity > target) {
        return `already carries ${stock}. Refresh Transfers to recalculate the target of ${target}.`;
    }
}

export async function runFleetTrade(giver: Session, receiver: Session, items: CommandItem[], catalog: ItemCatalog,
    effects: () => void, report: CommandReporter, bankRecipientItems = false, log: CommandReporter = () => {}, exactPack = false, delivery?: Delivery): Promise<CommandOutcome> {
    const carried = giver.sdk.getInventory();
    const stackable = new Set(catalog.stackable);
    for (const item of [...carried, ...receiver.sdk.getInventory()]) if (item.count > 1) stackable.add(item.id);
    const receiverSpaceIssue = (prepared: ResolvedItem[]) =>
        deliveryTargetIssue(receiver, items[0]!, delivery?.target) ??
        tradeCapacityIssue(receiver.sdk.getInventory(), prepared, stackable);
    const requireReceiverSpace = (prepared: ResolvedItem[]) => {
        const issue = receiverSpaceIssue(prepared);
        if (issue) throw new Error(`${receiver.name} ${issue}`);
    };
    let recipientBankVisited = false;
    let freed = 0;
    const observedSenderBank = () => {
        const state = giver.sdk.getState();
        const player = state?.player;
        if (player && (state?.bank.isOpen || nearbyCommandBank(state))) {
            const { worldX, worldZ, level } = player;
            return { worldX, worldZ, level };
        }
    };
    let senderBank = delivery ? undefined : observedSenderBank();
    async function visitRecipientBank(prepared: ResolvedItem[], makeRoom: boolean) {
        report('Looking for a bank to meet for the trade.', receiver.name);
        try {
            await openNearestBank(receiver, report, log, senderBank);
            if (makeRoom) freed += await bankTradeBackpack(receiver, prepared, catalog.notes, stackable, effects, report);
            recipientBankVisited = true;
        } finally {
            if (receiver.sdk.getState()?.bank.isOpen && !(await receiver.bot.closeBank()).success) {
                throw new Error(`${receiver.name} could not close the bank to trade.`);
            }
        }
    }
    async function ensureReceiverSpace(prepared: ResolvedItem[]) {
        // prepareTrade can reach a bank to withdraw items before checking capacity.
        if (!delivery) senderBank = observedSenderBank() ?? senderBank;
        const space = tradeCapacity(receiver.sdk.getInventory(), prepared, stackable);
        if (!space.issue) return;
        if (delivery || !bankRecipientItems || !space.missingSlots) throw new Error(`${receiver.name} ${space.issue}`);
        await visitRecipientBank(prepared, true);
    }
    const prepared = exactPack ? resolveCommandItems(carried, items, false, catalog.notes)
        : await prepareTrade(giver, items, catalog, stackable, ensureReceiverSpace, effects, report, log);
    log(`Prepared trade for ${receiver.name} · ${prepared.map(({ id, name, quantity }) => `${quantity} × ${name} (item ${id})`).join(', ')}.`, giver.name);
    await ensureReceiverSpace(prepared);
    if (!delivery && !recipientBankVisited && !senderBank) await visitRecipientBank(prepared, false);
    requireReceiverSpace(prepared);
    const host = senderBank ? giver : receiver;
    const traveller = senderBank ? receiver : giver;
    const from = traveller.sdk.getState()?.player;
    const locate: DeliveryLocator = async () => liveDeliveryTile(receiver.sdk.getState(), receiver.sdk.getStateAge());
    const sending = tradeSide(giver, receiver.name, log);
    const receiving = tradeSide(receiver, giver.name, log);
    const sides = [sending, receiving];
    const bothReady = () => sides.every(side => side.observe().ready);
    const meet = async () => {
        if (delivery) {
            await followRecipient(giver, locate, target => {
                const own = liveDeliveryTile(giver.sdk.getState(), giver.sdk.getStateAge());
                return !!own && deliveryDistance(own, target) <= tradeReachDistance && bothReady();
            }, report);
            return;
        }
        const to = host.sdk.getState()?.player;
        if (!from || !to) throw new Error(`Could not determine the player locations for ${giver.name} and ${receiver.name}.`);
        log(`Trade meeting point at ${position(to)}.`, host.name);
        if (from.level !== to.level || (distance(from.worldX, from.worldZ, { x: to.worldX, z: to.worldZ }) > 0 && !bothReady())) {
            report(`${host.name} is ready at the bank. ${traveller.name} is on the way.`);
            await reachTradeMeeting(traveller, to, report);
        }
    };
    const inventoryKey = (session: Session) => JSON.stringify([...countInventoryById(session.sdk.getInventory())]
        .map(([id, item]) => [id, item.count]).sort(([a], [b]) => a! - b!));
    // Only retry a verified no-exchange. An unconfirmed transfer must never be replayed.
    for (let attempt = 0;; attempt++) {
        await meet();
        report(`Confirming both clients see a trade partner within ${tradeReachDistance} tiles (${tradeReachTimeoutMs / 1000} s).`);
        const checks = await Promise.allSettled(sides.map(side => side.wait()));
        const failures = sides.flatMap((side, index) => {
            const check = checks[index]!;
            const observation = side.observe();
            if (check.status === 'fulfilled') {
                side.record('Trade check passed. Latest observation', observation);
                return [];
            }
            const error = check.reason instanceof Error ? check.reason.message : 'unknown error';
            side.record(`Trade check stopped (${error}). Latest observation`, observation);
            return [`${side.name} (${observation.ready ? error : observation.status})`];
        });
        if (failures.length || (delivery && !bothReady())) {
            if (delivery && attempt < 3) {
                report('Recipient moved or is not yet reachable; reacquiring the trade partner.', giver.name);
                continue;
            }
            throw new Error(`Trade stopped before opening. Partner check failed for ${failures.join(' and ') || receiver.name}.`);
        }
        requireReceiverSpace(prepared);
        const before = delivery ? [inventoryKey(giver), inventoryKey(receiver)] : [];
        effects();
        report('Opening, confirming, and verifying the trade.');
        const [give, receive] = await Promise.allSettled([
            giver.bot.trade(sending.pattern, { give: prepared.map(({ id, quantity }) => ({ item: id, amount: quantity })),
                ...(delivery && { approach: false, retryOnBusy: true }),
                accept: offer => offer.length === 0 && !deliveryTargetIssue(receiver, items[0]!, delivery?.target) }),
            receiver.bot.trade(receiving.pattern, { ...(delivery && { approach: false, retryOnBusy: true }),
                accept: offer => exactTradeOffer(offer, prepared) && !receiverSpaceIssue(prepared) }),
        ]);
        throwIfExecutionAborted();
        log(describeTradeResult(give), giver.name);
        log(describeTradeResult(receive), receiver.name);
        if (give.status === 'fulfilled' && receive.status === 'fulfilled') {
            if (give.value.success && receive.value.success && exactTradeOffer(give.value.gave, prepared) &&
                exactTradeOffer(receive.value.received, prepared)) {
                return { status: 'succeeded', message: `Traded ${prepared.map(item => `${item.quantity} × ${item.name}`).join(', ')} to ${receiver.name}.` +
                    (freed ? ` Freed ${freed} backpack ${freed === 1 ? 'slot' : 'slots'} before trading.` : '') };
            }
            const retryable = (result: TradeResult) => !result.success && !result.gave.length && !result.received.length &&
                !result.possiblyDropped?.length && ['player_not_found', 'no_response', 'busy', 'declined'].includes(result.reason ?? '');
            if (delivery && attempt < 3 && retryable(give.value) && retryable(receive.value) &&
                [giver, receiver].every((session, i) => {
                    const state = session.sdk.getState();
                    return !!liveDeliveryTile(state, session.sdk.getStateAge()) && state?.trade?.isOpen !== true &&
                        inventoryKey(session) === before[i];
                })) {
                report('Both clients confirmed no items exchanged; following the recipient and retrying.', giver.name);
                continue;
            }
            if (!give.value.success && !receive.value.success && give.value.reason === 'declined' && receive.value.reason === 'declined') {
                return { status: 'failed', message: 'Both bots reported that the trade was declined.' };
            }
        }
        return { status: 'uncertain', message: 'Both bots could not verify the exact trade. Check their backpacks before issuing it again.' };
    }
}

export async function runBankTransfer(sender: Session, recipient: Session, command: Extract<FleetCommand, { action: 'trade' }>,
    catalog: ItemCatalog, effects: () => void, execution: CommandExecution, expectedDelivery?: TradeTile): Promise<CommandOutcome> {
    const { log, report } = execution;
    const rule = command.transfer;
    if (rule?.reserve !== undefined) [sender, recipient] = [recipient, sender];
    let delivery: Delivery | undefined;
    if (rule?.destination === 'here') {
        const state = recipient.sdk.getState();
        const player = state?.player;
        if (command.bankRecipientItems || command.manualRecipient)
            throw new Error('Deliver to cannot move or bank for the recipient.');
        if (!state?.inGame || !player || player.isDead ||
            ![player.worldX, player.worldZ, player.level].every(Number.isInteger)) {
            throw new Error(recipient.name + ' needs a live location for delivery.');
        }
        if (expectedDelivery && deliveryDistance(expectedDelivery, player) > 0) {
            report(recipient.name + ' moved during delivery preparation; following the current location.', sender.name);
        }
        delivery = { target: rule.target };
        const issue = deliveryTargetIssue(recipient, command.items[0]!, rule.target);
        if (issue) throw new Error(recipient.name + ' ' + issue);
    }
    if (!delivery && rule?.target !== undefined) {
        // Check before withdrawing anything. Do not silently increase the reviewed quantity.
        try {
            await openNearestBank(recipient, report, log);
            const state = recipient.sdk.getState();
            if (!state?.bank.isOpen) throw new Error('Could not verify the recipient bank.');
            const order = command.items[0]!;
            const stock = state.bank.items.find(item => item.id === Number(order.item))?.count ?? 0;
            if (stock + order.quantity > rule.target) {
                throw new Error(`${recipient.name} already has ${stock}. Refresh Transfers to recalculate the target of ${rule.target}.`);
            }
        } finally {
            if (recipient.sdk.getState()?.bank.isOpen && !(await recipient.bot.closeBank()).success) {
                throw new Error('Could not close the recipient bank.');
            }
        }
    }
    if (rule) {
        const incoming = command.items.map(item => ({ id: Number(item.item), name: item.item, quantity: item.quantity }));
        const stacks = new Set(catalog.stackable);
        for (const item of [...sender.sdk.getInventory(), ...recipient.sdk.getInventory()]) if (item.count > 1) stacks.add(item.id);
        for (const account of rule.source === 'bank' && rule.reserve === undefined ? [sender, recipient] : [recipient]) {
            const issue = tradeCapacityIssue(account.sdk.getInventory(), incoming, stacks);
            if (issue) throw new Error(account.name + ' ' + issue);
        }
    }
    const withdrawal = rule?.source === 'pack' ? { status: 'succeeded' as const, message: 'Using carried items.' }
        : await bank(sender, 'withdraw', command.items, catalog, effects, execution, undefined, rule?.reserve);
    if (withdrawal.status !== 'succeeded') return withdrawal;
    log(withdrawal.message, sender.name);
    const result = await runFleetTrade(sender, recipient, command.items, catalog, effects, report, command.bankRecipientItems, log, !!rule, delivery);
    if (result.status !== 'succeeded') return { ...result, message: withdrawal.message + ' ' + result.message };
    if (delivery || rule?.destination === 'pack') return result;
    report(result.message, recipient.name);
    try {
        const deposit = await bank(recipient, 'deposit', command.items, catalog, effects, execution);
        return { ...deposit, message: result.message + ' ' + deposit.message };
    } catch (error) {
        return { status: 'uncertain', message: result.message + ' Check the recipient bank and backpack before retrying. ' +
            (error instanceof Error ? error.message : 'Deposit unconfirmed.') };
    }
}

/** Deliver a gift to a player controlled outside Fleet Desk. Never connect to the recipient. */
export async function runManualRecipientTrade(giver: Session, partner: string, items: CommandItem[], catalog: ItemCatalog,
    effects: () => void, report: CommandReporter, log: CommandReporter = () => {},
    locate = getPlayerLocation, pause = () => executionWait<void>(resolve => {
        const timer = setTimeout(resolve, 2000);
        return () => clearTimeout(timer);
    })): Promise<CommandOutcome> {
    const { sdk, bot, name } = giver;
    const stackable = new Set(catalog.stackable);
    for (const item of sdk.getInventory()) if (item.count > 1) stackable.add(item.id);
    const prepared = await prepareTrade(giver, items, catalog, stackable, async () => {}, effects, report, log);
    const side = tradeSide(giver, partner, log);
    let previousWait = '';
    const wait = async (message: string) => {
        if (message !== previousWait) report(message, name);
        previousWait = message;
        await pause();
    };
    const key = (tile: { x: number; z: number; level: number }) => `${tile.x},${tile.z},${tile.level}`;
    const activePlayer = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead) throw new Error(`${name} is no longer available in game.`);
        return state.player;
    };
    for (;;) {
        const player = activePlayer();
        if (side.observe().ready) break;
        const observed = await abortable(locate(partner));
        activePlayer();
        if (observed.status !== 'online') {
            await wait(observed.status === 'offline' ? `Waiting for ${partner} to enter the game.` : 'Waiting for a fresh game-world location.');
            continue;
        }
        const target = observed.position;
        if (player.level === target.level && distance(player.worldX, player.worldZ, target) <= tradeReachDistance) {
            await wait(`Waiting for ${partner} to be visible and reachable at (${target.x}, ${target.z}) on floor ${target.level}.`);
            continue;
        }
        previousWait = '';
        report(`Travelling to ${partner} at (${target.x}, ${target.z}) on floor ${target.level}.`, name);
        const travel = await bot.travelTo({ x: target.x, z: target.z, level: target.level },
            { allowedTeleports: nonJewelleryTeleports, tolerance: 1, report: detail => report(detail, name) });
        activePlayer();
        if (side.observe().ready) break;
        if (!travel.success) {
            if (travel.reason === 'stale_state') throw new Error(travel.message);
            const latest = await abortable(locate(partner));
            if (latest.status !== 'online' || key(latest.position) !== key(target)) continue;
            // A failed route to a moving player is not a failed delivery; only
            // fail once the same still-current destination is genuinely unavailable.
            throw new Error(`Could not reach ${partner} at (${target.x}, ${target.z}) on floor ${target.level}: ${travel.message}`);
        }
    }
    side.record('Manual recipient in trade range');
    report(`Requesting trade with ${partner}. Accept the request and confirm both screens in your game client.`, name);
    effects();
    const result = await bot.trade(side.pattern, { give: prepared.map(({ id, quantity }) => ({ item: id, amount: quantity })),
        accept: offer => offer.length === 0, requestTimeout: 120_000, timeout: 180_000, retryOnBusy: true });
    log(describeTradeResult({ status: 'fulfilled', value: result }), name);
    if (result.success && exactTradeOffer(result.gave, prepared) && !result.received.length &&
        (!result.partner || normalize(result.partner) === normalize(partner))) {
        return { status: 'succeeded', message: `Delivered ${prepared.map(item => `${item.quantity} × ${item.name}`).join(', ')} to ${partner}; sender inventory verified.` };
    }
    if (!result.success && result.reason === 'declined' && !result.gave.length) {
        return { status: 'failed', message: `The trade with ${partner} was declined.` };
    }
    return { status: 'uncertain', message: `Could not verify the exact delivery to ${partner}. Check the backpacks before retrying. ${result.message}` };
}

type TravelPreparation = {
    stock?: BankItem[];
    effects: () => void;
    log: CommandReporter;
};

async function prepareFleetTravel(session: Session, { stock, effects, log }: TravelPreparation, to: TravelTile, report: CommandReporter) {
    const { sdk, bot, name } = session;
    const live = () => {
        throwIfExecutionAborted();
        const state = sdk.getState();
        if (!state?.inGame || !state.player || state.player.isDead) throw new Error('Player state changed during travel preparation.');
        return state;
    };
    const close = async () => {
        if (!sdk.getState()?.bank.isOpen) return;
        const closed = await bot.closeBank();
        if (!closed.success) throw new Error(closed.message);
    };
    report('Checking travel supplies and possible shortcuts.');
    let plan: Awaited<ReturnType<typeof planTravelPreparation>>;
    try {
        plan = await planTravelPreparation(live(), to, stock);
        if (plan?.withdraw.length && !live().bank.isOpen) {
            report('Checking the bank for travel supplies.');
            try {
                await openNearestBank(session, report, log, undefined, plan.banks);
            } catch (error) {
                live();
                if (plan.required || sdk.getStateAge() > 2000 || sdk.getState()?.interface.isOpen) throw error;
                log('Optional bank stop unavailable. Continuing with carried supplies.', name);
                return;
            }
            const state = live();
            if (!state.bank.isOpen) throw new Error('The bank closed before travel preparation.');
            plan = await planTravelPreparation(state, to, undefined);
            if (!plan) log('No useful withdrawal from the live bank. Replanning with carried supplies.', name);
        }
        if (!plan) return;
        if (plan.withdraw.length) {
            const { stackable } = await commandItems();
            const space = tradeCapacityIssue(live().inventory, plan.withdraw, stackable, 'for travel supplies');
            if (space) {
                if (plan.required) throw new Error(`${name} ${space} Free space before travelling.`);
                log(`${name} ${space} Continuing with carried supplies.`, name);
                return;
            }
            for (const { id, quantity, name: item } of plan.withdraw) {
                const state = live();
                const entry = state.bank.isOpen && state.bank.items.find(i => i.id === id);
                if (!entry || entry.count < quantity) throw new Error(`No longer enough ${item} in the bank.`);
                const before = countInventoryById(state.inventory).get(id)?.count ?? 0;
                report(`Withdrawing ${quantity} × ${item} for travel.`);
                effects();
                const result = await bot.withdrawItem(entry, quantity, { asNote: false });
                const moved = (countInventoryById(live().inventory).get(id)?.count ?? 0) - before;
                if (moved !== quantity) {
                    throw new Error(`Could confirm ${moved} of ${quantity} × ${item} for travel. ${result.message}`);
                }
                log(`Verified ${quantity} × ${item} withdrawn for travel.`, name);
            }
        }
    } finally {
        await close();
    }
    for (const { id, name: item } of plan.equip) {
        const state = live();
        if (state.equipment.some(i => i.id === id)) continue;
        const entry = state.inventory.find(i => i.id === id);
        if (!entry) throw new Error(`Missing ${item} before travel.`);
        report(`Equipping ${item} for travel.`);
        effects();
        const result = await bot.equipItem(entry);
        if (!live().equipment.some(i => i.id === id)) throw new Error(`Could not equip ${item}. ${result.message}`);
    }
}

export async function runFleetTravel(session: Session | {
    sdk: Pick<BotSDK, 'getState'>; bot: Pick<BotActions, 'travelTo'>;
}, { x, y, bank, level }: TravelCommand, report: CommandReporter, preparation?: TravelPreparation): Promise<CommandOutcome> {
    const { sdk, bot } = session;
    const target = bank && travelBankPresets.find(tile => tile.x === x && tile.z === y);
    const destination = target ? `${target.name} (${x}, ${y})` : `(${x}, ${y})`;
    const startLevel = sdk.getState()?.player?.level;
    if (startLevel === undefined) throw new Error('Could not read the bot’s starting position.');
    const destinationLevel = target ? 0 : (level ?? startLevel);
    const to = { x, z: y, level: destinationLevel };
    if (preparation && 'name' in session) await prepareFleetTravel(session, preparation, to, report);
    throwIfExecutionAborted();
    report(`Travelling to ${destination}.`);
    const walked = await bot.travelTo(to, { report, allowedTeleports: nonJewelleryTeleports, fallbackWithoutTeleports: true });
    const state = sdk.getState();
    if (!walked.success) {
        if (walked.reason === 'no_path' && state) {
            const { explainTravelFailure } = await import('./dashboard-travel-route');
            const needs = await explainTravelFailure(state, to).catch(() => []);
            throwIfExecutionAborted();
            if (needs.length) throw new Error('Travel requirements for ' + destination + '. ' + needs.join(' '));
        }
        throw new Error(walked.message);
    }
    const player = state?.player;
    if (!state?.inGame || !player || player.isDead || player.worldX !== x || player.worldZ !== y || player.level !== destinationLevel) {
        throw new Error(`Could not confirm arrival at ${destination} on floor ${destinationLevel}.`);
    }
    return { status: 'succeeded', message: `Arrived at ${destination} on floor ${destinationLevel}.` };
}

// Sample the collector without taking control from its browser or current trade.
export async function collectionDeliveryLocation(profile: Profile, runtimeDir?: string): Promise<TradeTile | null> {
    const observed = await hostedBotState(profile.name, profile.directory, false, runtimeDir);
    return liveDeliveryTile(observed?.state, observed?.stateAge ?? Infinity);
}

// Validate aggregate capacity once before any donor withdraws; each trade
// checks live capacity again, and all donors follow subsequent locations.
export async function collectionDeliveryTarget(profile: Profile, items: CommandItem[], runtimeDir?: string, signal?: AbortSignal): Promise<TradeTile> {
    // A teleport or reconnect may briefly hide the player or inventory.
    // Wait for a fresh sample instead of failing the entire capacity preflight.
    const deadline = Date.now() + 90_000;
    let state: BotWorldState | null | undefined;
    let tile: TradeTile | null;
    for (;;) {
        signal?.throwIfAborted();
        const observed = await abortable(hostedBotState(profile.name, profile.directory, false, runtimeDir).catch(() => null), signal);
        state = observed?.state;
        tile = liveDeliveryTile(state, observed?.stateAge ?? Infinity);
        if (state && tile && !state.trade?.isOpen) break;
        if (Date.now() >= deadline) throw new Error(profile.name + ' needs a fresh location and inventory for delivery.');
        await executionWait<void>(resolve => {
            const timer = setTimeout(resolve, 1000);
            return () => clearTimeout(timer);
        }, signal);
    }
    const { stackable } = await commandItems();
    const totals = new Map<number, { id: number; name: string; quantity: number }>();
    for (const item of items) {
        const id = Number(item.item);
        const before = totals.get(id);
        totals.set(id, { id, name: item.item, quantity: (before?.quantity ?? 0) + item.quantity });
    }
    if ([...totals.values()].some(item => stackable.has(item.id) && item.quantity > 2_147_483_647)) {
        throw new Error('Combined collection exceeds the maximum stack size.');
    }
    const issue = tradeCapacityIssue(state.inventory, [...totals.values()], stackable);
    if (issue) throw new Error(profile.name + ' ' + issue);
    return tile;
}

export async function prepareCollectionDonor(session: Session, items: CommandItem[], reserve: number, locate: DeliveryLocator,
    catalog: ItemCatalog, effects: () => void, execution: CommandExecution): Promise<CommandOutcome> {
    const { report, log } = execution;
    const withdrawal = await bank(session, 'withdraw', items, catalog, effects, execution, undefined, reserve);
    if (withdrawal.status !== 'succeeded') return withdrawal;
    log(withdrawal.message, session.name);
    const follow = () => followRecipient(session, locate, target => {
        const player = liveDeliveryTile(session.sdk.getState(), session.sdk.getStateAge());
        return !!player && deliveryDistance(player, target) <= tradeReachDistance;
    }, report);
    await follow();
    if (execution.deliveryReady) {
        let turnReady = false;
        let wake: (() => void) | undefined;
        let fail: ((error: unknown) => void) | undefined;
        let turnError: unknown;
        void execution.deliveryReady().then(() => {
            turnReady = true;
            wake?.();
        }, error => {
            turnError = error;
            turnReady = true;
            fail?.(error);
        });
        while (!turnReady) {
            // Keep the donor's SDK connected and follow even after joining
            // the trade line, rather than parking at an obsolete tile.
            await executionWait<void>((resolve, reject) => {
                wake = resolve;
                fail = reject;
                const timer = setTimeout(resolve, 1000);
                return () => { clearTimeout(timer); wake = undefined; fail = undefined; };
            }, execution.signal);
            if (!turnReady) await follow();
        }
        if (turnError) throw turnError;
    }
    return { status: 'succeeded', message: withdrawal.message + ' Arrived for delivery.' };
}

// Fleet travel excludes jewellery. Cancel only an identified teleport menu
// when every other handoff condition holds, then check the actual next state.
async function clearTravelMenu(sdk: BotSDK, state: BotWorldState) {
    if (!teleportMenu(state) || !isSafeTaskUpdateState({
        ...state, dialog: { ...state.dialog, isOpen: false },
    }, sdk.getStateAge())) return state;
    const { tick, player } = state;
    throwIfExecutionAborted();
    const result = await chooseTeleport(sdk, state, 'Nowhere');
    if (!result?.success) throw new Error(result?.message ?? 'Teleport menu changed before travel.');
    const next = await sdk.waitForCondition(s => s.tick > tick && !s.dialog.isOpen, 5_000);
    if (!isSafeTaskUpdateState(next, sdk.getStateAge()) || next.player?.lifeId !== player?.lifeId) {
        throw new Error('Player state changed while closing the teleport menu.');
    }
    return next;
}

export async function executeFleetCommand(command: FleetCommand, profiles: [Profile, ...Profile[]],
    execution: CommandExecution, { pathfindingSocket, toolkitPlannerSocket, bankOnly, runtimeDir, browserBots, travelStock, travelJournal, recordBank, deliveryPreparation, expectedDelivery }: {
        pathfindingSocket?: string; toolkitPlannerSocket: string | null; bankOnly?: true; runtimeDir?: string;
        browserBots?: ReadonlySet<string>; travelStock?: BankItem[]; travelJournal?: BotWorldState['questJournal'];
        deliveryPreparation?: { reserve: number; locate: DeliveryLocator }; expectedDelivery?: TradeTile;
        recordBank?: (name: string, items: BankItem[], at: number) => void;
    }): Promise<CommandOutcome> {
    const { immediate, report, log } = execution;
    const sessions: Session[] = [];
    const signal = execution.signal ?? executionContext.getStore()?.signal ?? new AbortController().signal;
    let effectsStarted = false;
    let controlling = false;
    const effects = () => {
        signal.throwIfAborted();
        effectsStarted = true;
    };
    try {
        signal.throwIfAborted();
        if (command.action === 'trade' && profiles.length !== (command.manualRecipient ? 1 : 2)) {
            throw new Error(command.manualRecipient ? 'Manual delivery may control only the sender.' : 'Managed trade requires two controlled participants.');
        }
        for (const profile of profiles) {
            signal.throwIfAborted();
            if (browserBots?.has(profile.name)) log('Using the existing external game client.', profile.name);
            const { username, password, gatewayUrl } = await gatewayCredentials(profile.name, profile.directory, browserBots?.has(profile.name) ? undefined : runtimeDir);
            const sdk = new BotSDK({ botUsername: username, password, gatewayUrl,
                connectionMode: 'control', autoLaunchBrowser: false, autoReconnect: false, showChat: false, pathfindingSocket,
                connectTimeout: 10_000, readyTimeout: 10_000 });
            sessions.push({ name: profile.name, sdk, bot: new BotActions(sdk) });
        }
        const travelCompletions = command.action === 'travel' && travelJournal
            ? new Set(Object.entries(travelJournal).filter(([, status]) => status === 'complete').map(([id]) => Number(id)))
            : undefined;
        return await executionContext.run({ signal, toolkitPlannerSocket, travelCompletions }, async () => {
            const recipientName = command.action === 'trade' && command.transfer?.destination === 'here'
                ? profiles[command.transfer.reserve !== undefined ? 0 : 1]?.name : undefined;
            const connected = await Promise.allSettled(sessions.map(async ({ name, sdk }) => {
                await abortable(sdk.connect());
                const tick = sdk.getState()?.tick;
                let live = await sdk.waitForCondition(state => state.tick !== tick && !!state.player, 10_000);
                if (command.action === 'travel' && live.dialog.isOpen) live = await clearTravelMenu(sdk, live);
                if (!live.inGame || live.player?.isDead) throw new Error(`${name} is not ready in game.`);
                if (bankOnly && !nearbyCommandBank(live)) throw new BankHandoffLost('The bot is no longer at a nearby bank.');
                if (live.trade?.isOpen) throw new Error(`${name} already has an open trade.`);
                const allowOpenBank = !!browserBots?.has(name) && command.action !== 'trade';
                if (!immediate && name !== recipientName && !isSafeTaskUpdateState(live, sdk.getStateAge(), allowOpenBank)) throw new Error(`${name} is no longer at a safe point.`);
                if (travelCompletions) {
                    const missing = [...travelCompletions].filter(id => live.questJournal?.[id] === undefined);
                    if (missing.length) log('Travel using saved quest completions missing from the live journal: ' + missing.join(', ') + '.', name);
                }
                log(`Game client ready at ${position(live.player)}.`, name);
            }));
            for (const result of connected) if (result.status === 'rejected') throw result.reason;
            controlling = true;
            if (immediate) {
                for (const { sdk, bot } of sessions) {
                    if (sdk.getState()?.bank.isOpen) {
                        if (command.action === 'travel') continue;
                        if (command.action === 'trade') await bot.closeBank();
                    }
                    await bot.dismissBlockingUI();
                }
            }
            if (command.action === 'travel') return runFleetTravel(sessions[0]!, command,
                message => report(message, sessions[0]!.name), { stock: travelStock, effects, log });
            if (!isBankCommand(command) && command.action !== 'trade') {
                return runItemCommand(sessions[0]!, command, effects, execution);
            }
            const catalog = await commandItems();
            if (deliveryPreparation) {
                if (command.action !== 'withdraw') throw new Error('Expected a donor withdrawal.');
                return prepareCollectionDonor(sessions[0]!, command.items, deliveryPreparation.reserve, deliveryPreparation.locate, catalog, effects, execution);
            }
            if (command.action === 'trade' && (command.bankTransfer || command.transfer)) {
                return runBankTransfer(sessions[0]!, sessions[1]!, command, catalog, effects, execution, expectedDelivery);
            }
            return command.action === 'trade' ? command.manualRecipient
                ? runManualRecipientTrade(sessions[0]!, command.partner, command.items, catalog, effects, report, log)
                : runFleetTrade(sessions[0]!, sessions[1]!, command.items, catalog, effects, report, command.bankRecipientItems, log)
                : bank(sessions[0]!, command.action, command.items, catalog, effects, execution, bankOnly);
        });
    } catch (error) {
        if (signal.aborted) {
            return effectsStarted
                ? { status: 'uncertain', message: 'Stopped after item actions began. Check the inventories and bank for the result.' }
                : { status: 'stopped', message: 'Stopped by request.' };
        }
        return { status: effectsStarted ? 'uncertain' : 'failed',
            ...(error instanceof BankHandoffLost && !effectsStarted && { retryAtBank: true as const }),
            message: error instanceof Error ? error.message : 'The command stopped unexpectedly.' };
    } finally {
        await Promise.allSettled(sessions.map(async ({ name, sdk, bot }) => {
            try {
                if (controlling) {
                    const state = sdk.getState();
                    if (effectsStarted && command.action === 'trade' && state?.trade?.isOpen) await bot.declineTrade();
                    // A walk packet continues moving the player after the SDK detaches.
                    // Replace it with a click on the observed tile when returning control.
                    if (signal.aborted && browserBots?.has(name) && state?.inGame && state.player && !state.player.isDead &&
                        !state.bank.isOpen && !state.trade?.isOpen && !state.modalOpen && sdk.getStateAge() <= 2_000) {
                        await sdk.sendWalk(state.player.worldX, state.player.worldZ, false);
                    }
                    if (state?.bank.isOpen) await bot.closeBank();
                    else if (command.action !== 'trade' && state?.interface.isOpen) await bot.closeInterface();
                }
            } finally { await sdk.disconnect(); }
        }));
    }
}
