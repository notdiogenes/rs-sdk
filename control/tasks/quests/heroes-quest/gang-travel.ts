import { countItems } from '../../../../sdk/action-quantity';
import { auditEvent, auditState } from '../../../../sdk/audit-trace';
import { executionWait, throwIfExecutionAborted } from '../../../../sdk/execution-context';
import type { PlayerState } from '../../../../sdk/types';
import { onKaramja } from '../../bread-merchants';
import { mealCount } from '../../food';
import { ensureQuestCoins } from '../quest-coins';
import { continueDialog, makeQuestBankSpace, openNearestQuestBank, questPhase, walk, type QuestContext } from '../shared';
import { wearingBlackArmour } from './black-arm-disguise';
import { blackArmRooms, gruborOutside } from './black-arm-rooms';
import { readHeroesGangPage } from './gang-journal';
import { inHeroesHideout, leaveHeroesStraven, reachHeroesStraven } from './phoenix-routes';
import { phoenixStockReady, preparePhoenixRunes } from './phoenix-supplies';
import { freshHeroesState, freshHeroesVoyageState, visibleHeroesPlayer } from './state';

type Snapshot = Awaited<ReturnType<typeof freshHeroesState>>;
type Tile = readonly [number, number];
type Gang = 'phoenix' | 'black-arm';
type Direction = 'outbound' | 'return';
type Route = 'brimhaven' | 'karamja';
type Sailing = { route: Route; dock: Tile; sailors: number[]; deck: Tile; plank: number; shore: Tile };

// sailors.rs2, captain_barnaby.rs2, customs_officer.rs2 and the *_off
// gangplanks. Each disembarkation moves three squares from its arrival tile.
const routes: Record<Direction, Sailing[]> = {
    outbound: [
        { route: 'brimhaven', dock: [2683,3272], sailors: [381], deck: [2775,3234], plank: 2088, shore: [2772,3234] },
        { route: 'karamja', dock: [3029,3217], sailors: [376,377,378], deck: [2956,3143], plank: 2082, shore: [2956,3146] },
    ],
    return: [
        { route: 'brimhaven', dock: [2772,3232], sailors: [380], deck: [2683,3268], plank: 2086, shore: [2683,3271] },
        { route: 'karamja', dock: [2954,3147], sailors: [380], deck: [3032,3217], plank: 2084, shore: [3029,3217] },
    ],
};
const steps = {
    'phoenix-outbound': { direction: 'outbound', gang: 'phoenix', stage: 2, next: 'alfonse' },
    'black-arm-outbound': { direction: 'outbound', gang: 'black-arm', stage: 7, next: 'grubor' },
    'phoenix-return': { direction: 'return', gang: 'phoenix', stage: 5, next: 'straven' },
    'black-arm-return': { direction: 'return', gang: 'black-arm', stage: 12, next: 'katrine' },
} as const;
export type HeroesGangTravelStep = keyof typeof steps;
const fare = 30, candle = 1577;
const coins = (s: Snapshot) => countItems(s.inventory, 995);
const rum = (id: number) => id === 431 || id === 3164;
const at = (p: PlayerState, [x,z]: Tile, level = 0, radius = 0) =>
    p.level === level && Math.max(Math.abs(p.worldX - x), Math.abs(p.worldZ - z)) <= radius;

const keep = new Set([995,556,558,1165,1125,1077,1577,1579,1580,1583,1584,1586,1588,2149,3496,431,3164]);

export class MissingHeroesCandle extends Error {
    constructor(readonly bankChecked: boolean) {
        super('Missing Pete’s candlestick. Recheck both partners and their bank stock.');
    }
}

function assertKit(s: Snapshot, step: HeroesGangTravelStep) {
    if (steps[step].direction === 'return') {
        const n = countItems(s.inventory, candle);
        if (!n) throw new MissingHeroesCandle(false);
        if (n !== 1) throw new Error('Each partner must have exactly one candlestick before returning.');
    } else if (step === 'black-arm-outbound') {
        if (!wearingBlackArmour(s)) throw new Error('Missing plain black disguise for Brimhaven.');
    } else if (!phoenixStockReady(s))
        throw new Error('Missing Wind Strike runes or eight meals for Brimhaven.');
}

function monitor(ctx: QuestContext, entry: Snapshot) {
    const saved = [1583,2149,1584,1586,1588,1579].map(id => [id, countItems(entry.inventory, id)] as const);
    return async () => {
        const s = await freshHeroesVoyageState(ctx, entry.player.lifeId);
        throwIfExecutionAborted();
        if (s.questPoints === undefined || s.questPoints !== entry.questPoints || s.questJournal?.[7363] !== 'in-progress')
            throw new Error('Quest changed during gang travel.');
        for (const [id, n] of saved)
            if (countItems(s.inventory, id) < n) throw new Error('Lost Heroes’ Quest item ' + id);
        return s;
    };
}
type Read = ReturnType<typeof monitor>;

function island(ctx: QuestContext, s: Snapshot) {
    if (s.player.level !== 0 || s.player.worldZ >= 4000 || s.player.combat.inCombat)
        throw new Error('Need a safe shore for gang travel.');
    return onKaramja(ctx);
}

const protect = (item: Snapshot['inventory'][number]) => keep.has(item.id) || mealCount([item]) > 0;

// Never let the nearest-bank search take a second ship from the island.
// Shilo's bankers (499) are at (2851,2954) and (2853,2955) in m44_46.
export async function openHeroesGangBank(ctx: QuestContext): Promise<void> {
    const { sdk, bot } = ctx;
    const entry = await ready(ctx);
    const current = monitor(ctx, entry);
    const onIsland = island(ctx, await current());
    if (!sdk.isBankOpen()) {
        if (onIsland) {
            if (entry.questJournal?.[7376] !== 'complete') throw new Error('Shilo Village bank access required.');
            await walk(ctx, 2852, 2953, 2);
            if (!at((await current()).player, [2852, 2953], 0, 2)) throw new Error('Unverified Shilo bank approach.');
            await bot.openBank();
        } else await openNearestQuestBank(ctx);
    }
    const after = await current();
    if (!sdk.isBankOpen() || island(ctx, after) !== onIsland || coins(after) !== coins(entry) ||
        countItems(after.inventory, candle) !== countItems(entry.inventory, candle))
        throw new Error('Could not verify gang bank without changing shores or supplies.');
}

async function bankKit(ctx: QuestContext, current: Read, collect: boolean, coinTarget = 0) {
    const { sdk, bot } = ctx;
    const s = await current();
    if (collect && island(ctx, s) && !sdk.isBankOpen() && s.questJournal?.[7376] !== 'complete')
        throw new MissingHeroesCandle(false);
    const stock = (id: number) => sdk.getBankItems().find(i => i.id === id);
    try {
        await openHeroesGangBank(ctx);
        await current();
        if (collect && !stock(candle)?.count) throw new MissingHeroesCandle(true);
        for (;;) {
            const before = await current();
            const bottle = before.inventory.find(i => rum(i.id));
            const id = bottle?.id ?? (collect ? candle : 995);
            const packBefore = countItems(before.inventory, id);
            const wanted = (collect ? 1 : coinTarget) - packBefore;
            if (!bottle && wanted <= 0) break;
            if (!bottle && !packBefore) await makeQuestBankSpace(ctx, 1, undefined, protect);
            const bankBefore = stock(id)?.count ?? 0;
            const delta = bottle ? -packBefore : Math.min(wanted, bankBefore);
            if (!delta) break;
            const result = bottle ? await bot.depositItem(bottle, -1) :
                await bot.withdrawItem(stock(id)!, delta, { asNote: false });
            const matches = (s: Snapshot) => sdk.isBankOpen() &&
                countItems(s.inventory, id) === packBefore + delta && (stock(id)?.count ?? 0) === bankBefore - delta;
            let after = await current();
            if (!matches(after)) {
                await sdk.waitForTicks(2);
                after = await current();
            }
            auditEvent('check', 'heroes-gang-bank', { id, delta, bankBefore, bankAfter: stock(id)?.count ?? 0,
                packBefore, packAfter: countItems(after.inventory, id), result, state: auditState(after) });
            if (!matches(after)) throw new Error('Unconfirmed gang travel bank transfer.');
        }
    } finally {
        if (sdk.isBankOpen()) await bot.closeBank();
    }
}

async function reserve(ctx: QuestContext, current: Read, direction: Direction, gang: Gang) {
    const s = await current(), onIsland = island(ctx, s);
    const target = direction === 'outbound' ? 2 * fare : fare;
    const unavailable = new Map<string, string>();
    if (onIsland && !ctx.sdk.isBankOpen() && s.questJournal?.[7376] !== 'complete') unavailable.set('bank', 'Shilo Village access required');
    if (gang === 'phoenix') for (let i = 1; i <= 5; i++)
        unavailable.set('ground-brimhaven-' + i, 'Only Black Arm may re-enter the treasure room');
    await ensureQuestCoins(ctx, target, {
        bank: onIsland ? [2852, 2953] : 'nearest',
        keep: /./, bankIfNeeded: item => !protect(item),
    }, [], {
        unavailable, revisitSources: 'ground',
        withdrawCoins: onIsland ? amount => bankKit(ctx, current, false, amount) : undefined,
    });
    const funded = await current();
    if (island(ctx, funded) !== onIsland || coins(funded) < target)
        throw new Error('Could not confirm fare reserve on the departure shore.');
    auditEvent('check', 'heroes-gang-fare', { direction, gang, target, before: coins(s), coins: coins(funded),
        lifeId: funded.player.lifeId, tick: funded.tick, state: auditState(funded) });
}

const busy = (s: Snapshot) => s.dialog.isOpen || s.dialog.isWaiting || s.modalOpen || s.modalInterface !== -1;
const observe = (ctx: QuestContext) => executionWait<void>(resolve => ctx.sdk.onStateUpdate(() => resolve()));

function proof(s: Snapshot, direction: Direction, gang: Gang, route: Route | 'ashore') {
    return { direction, gang, route, lifeId: s.player.lifeId, tick: s.tick, coins: coins(s), state: auditState(s) };
}

async function embark(ctx: QuestContext, current: Read, direction: Direction, gang: Gang, sailing: Sailing,
    beforeCoins: number) {
    const { dock, sailors, route, deck } = sailing;
    const { sdk } = ctx;
    const choices = direction === 'outbound' ? [/^Yes please\.$/i] :
        [/^Can I journey on this ship\?$/i, /^Search away, I have nothing to hide\.$/i, /^Ok\.$/i];
    const start = await current();
    if (!at(start.player, dock, 0, 4)) {
        try {
            await walk(ctx, ...dock, 2);
        } catch (error) {
            throwIfExecutionAborted();
            const s = await current();
            if (coins(s) !== beforeCoins || busy(s) || island(ctx, s) !== (direction === 'return')) throw error;
            auditEvent('setback', 'heroes-gang-dock', { ...proof(s, direction, gang, route), message: String(error) });
            if (!at(s.player, dock, 0, 4)) return false;
        }
    }

    let pending: number | undefined, attempts = 0;
    const arrived = (await current()).tick;
    for (;;) {
        const s = await current();
        const debit = beforeCoins - coins(s);
        if (at(s.player, deck, 1)) {
            if (debit !== fare || !attempts) throw new Error('Unverified gang ferry payment.');
            return true;
        }
        if (!at(s.player, dock, 0, 10) || (debit !== 0 && debit !== fare))
            throw new Error('Unexpected ferry location or payment.');
        if (s.inventory.some(i => rum(i.id))) throw new Error('Stow rum before Customs.');
        if (pending !== undefined && !debit && (s.dialog.isOpen || s.dialog.isWaiting)) {
            await continueDialog(ctx, choices);
            pending = (await current()).tick;
            continue;
        }
        // set_sail waits seven ticks and hides the quest tab. A charge or
        // pending modal prohibits retrying, even when the dispatch was rejected.
        if (debit || busy(s) || pending !== undefined && s.tick < pending + 16) {
            await observe(ctx);
            continue;
        }
        const npc = sailors.flatMap(id => s.nearbyNpcs.filter(n => n.id === id && !n.inCombat &&
            n.reachable !== false && n.optionsWithIndex.some(o => o.opIndex === 1 && /^Talk-to$/i.test(o.text)) &&
            !(id === 376 && countItems(s.inventory, 3496))).sort((a,b) => a.distance - b.distance))[0];
        if (attempts >= 2 || (!npc && s.tick >= arrived + 8)) {
            auditEvent('setback', 'heroes-gang-ferry-unavailable', { ...proof(s, direction, gang, route), attempts });
            return false;
        }
        if (!npc) {
            await observe(ctx);
            continue;
        }
        attempts++;
        pending = s.tick;
        const sent = await sdk.sendTalkToNpc(npc.index);
        auditEvent('check', 'heroes-gang-sailor', { ...proof(s, direction, gang, route),
            id: npc.id, index: npc.index, x: npc.x, z: npc.z, optionIndex: 1,
            command: 'talkToNpc', success: sent.success, attempts });
    }
}

function onDeck(p: PlayerState, sailing: Sailing) {
    return at(p, sailing.deck, 1) || at(p, plankTile(sailing), 1);
}

function plankTile({ deck, shore }: Sailing): Tile {
    return [deck[0] + Math.sign(shore[0] - deck[0]), deck[1] + Math.sign(shore[1] - deck[1])];
}

async function disembark(ctx: QuestContext, current: Read, direction: Direction, gang: Gang, sailing: Sailing,
    beforeCoins: number, cost: 0 | 30) {
    const { sdk } = ctx;
    const { route, plank: id, shore } = sailing;
    const [x, z] = plankTile(sailing);
    const deck = await current();
    const source = cost ? 'paid' : 'deck';
    if (!onDeck(deck.player, sailing)) throw new Error('Missing gang ferry arrival.');
    auditEvent('milestone', 'heroes-gang-deck', { ...proof(deck, direction, gang, route), beforeCoins, cost, source });
    await continueDialog(ctx);
    let pending: number | undefined;
    for (;;) {
        const s = await current();
        if (coins(s) !== beforeCoins - cost) throw new Error('Ferry balance changed during disembarkation.');
        if (at(s.player, shore)) return;
        if (!onDeck(s.player, sailing)) throw new Error('Unexpected gangplank landing.');
        if (s.dialog.isOpen || s.dialog.isWaiting) {
            await continueDialog(ctx);
            continue;
        }
        if (busy(s) || !at(s.player, sailing.deck, 1) || pending !== undefined && s.tick < pending + 6) {
            await observe(ctx);
            continue;
        }
        const plank = (await sdk.scanNearbyLocs(6)).find(l => l.id === id && l.level === 1 &&
            l.x === x && l.z === z && l.reachable !== false &&
            l.optionsWithIndex.some(o => o.opIndex === 1 && /^Cross$/i.test(o.text)));
        if (!visibleHeroesPlayer(sdk.getState()) || sdk.getStateAge() >= 2000) continue;
        const before = await current();
        if (!at(before.player, sailing.deck, 1) || busy(before) || coins(before) !== beforeCoins - cost) continue;
        if (!plank) {
            await observe(ctx);
            continue;
        }
        pending = before.tick;
        const sent = await sdk.sendInteractLoc(x, z, id, 1);
        auditEvent('check', 'heroes-gang-plank', { ...proof(before, direction, gang, route),
            command: 'interactLoc', id, x, z, optionIndex: 1, success: sent.success });
    }
}

async function ready(ctx: QuestContext) {
    const first = await freshHeroesState(ctx);
    let s = await freshHeroesVoyageState(ctx, first.player.lifeId);
    while (s.modalInterface === 3281) {
        await observe(ctx);
        s = await freshHeroesVoyageState(ctx, first.player.lifeId);
    }
    return s;
}

async function cross(ctx: QuestContext, current: Read, direction: Direction, gang: Gang) {
    const entry = await current();
    let sailing = routes[direction].find(r => onDeck(entry.player, r));
    let beforeCoins = coins(entry), cost: 0 | 30 = 0;
    if (!sailing && island(ctx, entry) === (direction === 'return')) {
        if (entry.inventory.some(i => rum(i.id))) await bankKit(ctx, current, false);
        await reserve(ctx, current, direction, gang);
        beforeCoins = coins(await current());
        for (const r of routes[direction]) {
            const s = await current();
            if (busy(s) || coins(s) !== beforeCoins || island(ctx, s) !== (direction === 'return'))
                throw new Error('Unconfirmed departure shore or fare.');
            if (!await embark(ctx, current, direction, gang, r, beforeCoins)) continue;
            sailing = r;
            cost = fare;
            break;
        }
        if (!sailing) throw new Error('No verified gang ferry crossing available.');
    }
    if (sailing) await disembark(ctx, current, direction, gang, sailing, beforeCoins, cost);
    const landed = await current();
    if (island(ctx, landed) !== (direction === 'outbound') || coins(landed) !== beforeCoins - cost ||
        sailing && !at(landed.player, sailing.shore)) throw new Error('Wrong gang ferry landing or fare.');
    const route: Route | 'ashore' = sailing?.route ?? 'ashore';
    auditEvent('milestone', 'heroes-gang-ashore', { ...proof(landed, direction, gang, route), cost, beforeCoins });
    return { route, cost };
}

// A restock trip can precede the partnership handoff. It never stands in for
// a journal checkpoint and cannot claim the candlestick or either trade.
export async function crossHeroesFerry(ctx: QuestContext, direction: Direction, gang: Gang) {
    return cross(ctx, monitor(ctx, await ready(ctx)), direction, gang);
}

export async function continueHeroesGangTravel(ctx: QuestContext, step: HeroesGangTravelStep) {
    const { direction, gang, next, stage } = steps[step];
    const entry = await ready(ctx);
    const read = monitor(ctx, entry);
    const checked = async () => {
        const state = await read();
        assertKit(state, step);
        return state;
    };
    questPhase('heroes-' + step, { stage, step, state: auditState(entry) },
        direction === 'outbound' ? 'Sailing to Brimhaven' : 'Returning to Varrock with Pete’s candlestick');
    let aboard = routes[direction].some(r => onDeck(entry.player, r));
    if (aboard && step === 'phoenix-outbound' && !phoenixStockReady(entry)) {
        // Complete the already-paid landing before any attempt to bank.
        await cross(ctx, read, direction, gang);
        aboard = false;
    }
    if (!aboard) {
        const start = await read();
        if (!inHeroesHideout(start) || gang !== 'phoenix') island(ctx, start);
        await readHeroesGangPage(ctx, stage);
        const s = await read();
        if (direction === 'return' && !countItems(s.inventory, candle)) {
            if (inHeroesHideout(s)) await leaveHeroesStraven(ctx);
            await bankKit(ctx, read, true);
        }
        if (step === 'phoenix-outbound') {
            // A death preserves Straven's password but can remove the full
            // travel kit. Rebuild it before any checked departure or fare.
            if (!phoenixStockReady(s)) {
                const stock = await preparePhoenixRunes(ctx);
                await checked();
                await readHeroesGangPage(ctx, stage);
                const after = await checked();
                auditEvent('check', 'heroes-phoenix-restocked', { ...stock, lifeId: after.player.lifeId,
                    tick: after.tick, state: auditState(after) });
            }
            if (inHeroesHideout(await checked())) await leaveHeroesStraven(ctx);
        }
    }
    const voyage = next === 'straven' && inHeroesHideout(await checked()) ?
        { route: 'ashore' as const, cost: 0 as const } : await cross(ctx, checked, direction, gang);
    const target: Tile = next === 'alfonse' ? [2793,3188] : next === 'grubor' ? gruborOutside :
        next === 'straven' ? [3246,9781] : [3186,3385];
    const tolerance = next === 'katrine' ? 2 : next === 'alfonse' ? 1 : 0;
    const before = await checked();
    if (next === 'straven') await reachHeroesStraven(ctx);
    else if (next === 'grubor') await (await blackArmRooms(ctx)).approachGrubor();
    else if (!at(before.player, target, 0, tolerance)) await walk(ctx, ...target, tolerance);
    const { page } = await readHeroesGangPage(ctx, stage);
    const after = await checked();
    if (!at(after.player, target, 0, tolerance) || coins(after) !== coins(before))
        throw new Error('Gang travel handoff position or balance changed.');
    const result = { step, next, stage, ...voyage, coins: coins(after), lifeId: after.player.lifeId, tick: after.tick };
    auditEvent('milestone', 'heroes-gang-travel-ready', { ...result, page, state: auditState(after) });
    return result;
}
