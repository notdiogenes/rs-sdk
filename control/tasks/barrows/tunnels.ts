import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { BotWorldState, InterfaceState, InventoryItem, NearbyLoc } from '../../../sdk/types';
import { prayerDoses } from '../barrows-supplies';
import { care, clearAttackers, killForPotential } from './combat';
import { progress, requireRestock, TARGET, type BarrowsContext } from './context';
import { exits, leaf, PASSAGES, route, section, visibleLocks, X, Z, type Crossing, type Section } from './rooms';
import { confirmSix } from './standalone';

const ALL = 0b111111;
const PUZZLE = 30820;
const CHEST_X = 3551, CHEST_Z = 9695;

function observe(ctx: BarrowsContext) {
    throwIfExecutionAborted();
    const state = ctx.sdk.getState();
    const p = state?.player;
    if (!state?.inGame || !p || p.isDead || p.hp <= 0 || p.level !== 0 || ctx.sdk.getStateAge() > 10_000) {
        throw new Error('Lost the living player in the Barrows tunnels.');
    }
    const here = section(p.worldX, p.worldZ);
    if (here === null) throw new Error('Outside the Barrows tunnel map.');
    return { state, p, here };
}

/** barrows_puzzle.rs2 supplies four groups of six visible models. Check all
 * three sequence frames and the entire shuffled choice set before clicking. */
export function puzzleAnswer(ui: InterfaceState) {
    if (!ui.isOpen || ui.interfaceId !== PUZZLE) return;
    const frames = [30822, 30823, 30824].map(id => ui.models?.find(m => m.componentId === id)?.modelId);
    const base = (frames[0] ?? 0) - 3;
    if (![6713, 6719, 6725, 6731].includes(base) || frames[1] !== base + 4 || frames[2] !== base + 5) return;
    const choices = ui.options.filter(o => o.componentId >= 30827 && o.componentId <= 30829);
    if (choices.length !== 3 || new Set(choices.map(o => o.componentId)).size !== 3 ||
        ![base, base + 1, base + 2].every(id => choices.some(o => o.modelId === id))) return;
    return choices.find(o => o.modelId === base);
}

/** Older browsers expose the actual three buttons without the images.
 * The answer is shuffled on every opening. A button dispatch is never
 * credited without the corresponding new system message. */
function standaloneAnswer(ui: InterfaceState, trial: number) {
    if (ui.models?.length) return;
    const choices = [30827, 30828, 30829].map(id => ui.options.find(o => o.componentId === id));
    if (choices.some(o => !o) || ui.options.filter(o => o.componentId >= 30827 && o.componentId <= 30829).length !== 3) return;
    if (choices.every(o => o?.modelId === undefined)) return choices[trial % 3];
    // Some builds publish the option models but omit the sequence frames.
    const base = [6713, 6719, 6725, 6731].find(b => [b, b + 1, b + 2].every(m => choices.some(o => o?.modelId === m)));
    if (base !== undefined) return choices.find(o => o?.modelId === base);
}

type Cursor = Pick<BotWorldState, 'tick' | 'revision'>;

function message(state: BotWorldState, since: Cursor, text: string) {
    return state.gameMessages?.some(m => m.type === 0 && !m.sender && !m.fromSelf && m.text === text &&
        (m.observationId !== undefined && since.revision !== undefined ?
            m.observationId > since.revision : m.tick > since.tick));
}

// A scan can be incomplete while a pair of doors is swinging or a region
// is loading. Never reuse an earlier layout after a wrong answer.
async function scanRoute(ctx: BarrowsContext, rejected?: number) {
    const standalone = ctx.standalone!;
    standalone.locked = 0xffff;
    for (let tick = 0; tick < 8; tick++) {
        const doors = await ctx.sdk.scanNearbyLocs(60);
        const { here, state } = observe(ctx);
        const locked = visibleLocks(doors);
        const central = exits('C', locked);
        if (central.length === 1 && central[0]!.passage !== rejected && route(here, 'C', locked)) {
            standalone.locked = locked;
            return { doors, tick: state.tick };
        }
        await ctx.sdk.waitForTicks(1);
    }
    requireRestock('No confirmed Barrows route through visible Open doors.');
}

async function solve(ctx: BarrowsContext, trials: { count: number }) {
    const { sdk } = ctx;
    const before = progress(ctx);
    // The solved flag can arrive before the next UI frame closes the puzzle.
    if (before.puzzleSolved) {
        await sdk.waitForTicks(1);
        return;
    }
    for (let tick = 0; tick < 4; tick++) {
        const state = observe(ctx).state;
        const ui = state.interface;
        if (!ui.isOpen || ui.interfaceId !== PUZZLE) return;
        const answer = puzzleAnswer(ui) ?? (ctx.standalone && standaloneAnswer(ui, trials.count));
        if (!answer) {
            await sdk.waitForTicks(1);
            continue;
        }
        if (ctx.standalone && (!ready(before) || ++trials.count > 16))
            requireRestock('Barrows could not confirm a safe puzzle attempt.');
        const since = { tick: state.tick, revision: state.revision };
        const clicked = await sdk.clickInterfaceOption(answer);
        if (ctx.standalone) {
            let solved = false, reshuffled = false;
            for (let t = 0; t < 7; t++) {
                const now = observe(ctx).state;
                solved = message(now, since, "You hear the doors' locking mechanism grind open.");
                reshuffled = message(now, since, 'You got the puzzle wrong! You can hear the catacombs moving around you.');
                // The server response can precede the interface-close frame.
                // Do not spend another attempt on the previous buttons.
                if ((solved || reshuffled) && (!now.interface.isOpen || now.interface.interfaceId !== PUZZLE)) break;
                await sdk.waitForTicks(1);
            }
            const uiAfter = observe(ctx).state.interface;
            if (uiAfter.isOpen && uiAfter.interfaceId === PUZZLE)
                requireRestock('Barrows puzzle did not close after the answer.');
            if (solved && reshuffled) requireRestock('Conflicting Barrows puzzle messages.');
            ctx.standalone.puzzleSolved = solved && clicked.success;
            if (reshuffled) await scanRoute(ctx, exits('C', before.locked)[0]?.passage);
            ctx.log('barrows-puzzle', { model: answer.modelId, component: answer.componentId, standalone: true,
                clicked: clicked.success, solved: ctx.standalone.puzzleSolved, reshuffled,
                evidence: solved || reshuffled ? 'message' : undefined });
            return;
        }
        for (let i = 0; i < 5 && !progress(ctx).puzzleSolved && progress(ctx).locked === before.locked; i++) {
            await sdk.waitForTicks(1);
            if (!observe(ctx).state.interface.isOpen) break;
        }
        const after = progress(ctx);
        ctx.log('barrows-puzzle', { model: answer.modelId, component: answer.componentId,
            clicked: clicked.success, solved: after.puzzleSolved, reshuffled: after.locked !== before.locked });
        return; // attacks can close the interface. Always re-plan and re-open from fresh observations.
    }
    requireRestock('Barrows puzzle is missing its visible sequence or choices.');
}

function action(loc: NearbyLoc, name: string) {
    return loc.optionsWithIndex.find(o => o.text.toLowerCase() === name)?.opIndex;
}

// Use only the selected end of this passage. The client keeps the map ID
// of each leaf while substituting the current lock-dependent options.
async function cross(ctx: BarrowsContext, from: Section, step: Crossing, trials: { count: number },
    scan?: { doors: NearbyLoc[]; tick: number }): Promise<boolean> {
    const stopWatching = ctx.standalone && progress(ctx).levels < 1000
        ? ctx.standalone.watchDoor(ctx.sdk, from, step.to) : undefined;
    try {
        return await crossDoor(ctx, from, step, trials, scan);
    } finally {
        stopWatching?.();
    }
}

async function crossDoor(ctx: BarrowsContext, from: Section, step: Crossing, trials: { count: number },
    scan?: { doors: NearbyLoc[]; tick: number }) {
    const { sdk } = ctx;
    const { passage, to } = step;
    const doors = scan && scan.tick === observe(ctx).state.tick ? scan.doors : await sdk.scanNearbyLocs(60);
    const door = doors.find(l => leaf(l, passage, step.door) && action(l, 'open') === 1);
    if (observe(ctx).here !== from) return true;
    if (!door) {
        await sdk.waitForTicks(1); // opened double doors become inactive for three ticks
        return false;
    }
    const result = await sdk.sendInteractLoc(door.x, door.z, door.id, action(door, 'open')!);
    let prev = observe(ctx).p;
    let stationary = 0;
    // The SDK's generic interaction result does not detect one-tile
    // crossings. A retry after a successful crossing would take us back.
    for (let tick = 0; tick < 65; tick++) {
        const { state, p, here } = observe(ctx);
        if (here === to) {
            ctx.log('barrows-door', { from, to, x: door.x, z: door.z, passage });
            await sdk.waitForTicks(1); // include the NPC update for the door spawn
            return true;
        }
        if (state.interface.isOpen && state.interface.interfaceId === PUZZLE) {
            await solve(ctx, trials);
            return progress(ctx).puzzleSolved || !!(progress(ctx).locked & (1 << passage));
        }
        stationary = prev.worldX === p.worldX && prev.worldZ === p.worldZ ? stationary + 1 : 0;
        if (!result.success || stationary >= 7) break;
        prev = p;
        await sdk.waitForTicks(1);
    }
    ctx.log('barrows-door-retry', { from, to, passage, x: door.x, z: door.z, message: result.message });
    await sdk.waitForTicks(1);
    return false;
}

function totals(items: InventoryItem[]) {
    const quantities = new Map<number, number>();
    for (const item of items) quantities.set(item.id, (quantities.get(item.id) ?? 0) + item.count);
    return quantities;
}

function gains(before: Map<number, number>, items: InventoryItem[]) {
    const loot = new Map<number, number>();
    for (const [id, count] of totals(items)) {
        const gained = count - (before.get(id) ?? 0);
        if (gained > 0) loot.set(id, gained);
    }
    return loot;
}

const ready = (p: ReturnType<typeof progress>) => p.kills === ALL && p.potential === TARGET;

// barrows_give_other and the 24 unique entries in barrows_pieces.
function reward(id: number) {
    return [995, 558, 562, 560, 565, 4740, 985, 987, 1149].includes(id) ||
        id >= 4708 && id <= 4738 && id % 2 === 0 || id >= 4745 && id <= 4759 && id % 2 === 1;
}

/** barrows_stone_chest_open commits the collapse before the first payout.
 * Older clients lack that bit. Require an isolated, settled inventory update
 * from this search. An ambiguous result must never cause a second search. */
async function standaloneReceipt(ctx: BarrowsContext, since: Cursor & { life: number }, stock: Map<number, number>) {
    let previous: Map<number, number> | undefined;
    let tick = since.tick;
    for (let i = 0; i < 24; i++) {
        const { state: now, here, p } = observe(ctx);
        if (p.lifeId !== since.life || here !== 'C' || message(now, since, 'The chest is empty.'))
            throw new Error('Could not attribute the Barrows search to a new chest.');
        const current = totals(now.inventory);
        const loot = gains(stock, now.inventory);
        if ([...stock].some(([id, n]) => (current.get(id) ?? 0) < n) ||
            [...loot].some(([id, n]) => !reward(id) || !Number.isSafeInteger(n)) || loot.size > 7)
            throw new Error('Unrelated inventory change during the Barrows search.');
        if (loot.size && now.tick > tick) {
            if (Math.max(Math.abs(p.worldX - CHEST_X), Math.abs(p.worldZ - CHEST_Z)) > 2)
                throw new Error('Inventory changed before reaching the Barrows chest.');
            if (previous && previous.size === loot.size && [...loot].every(([id, n]) => previous!.get(id) === n))
                return loot;
            previous = loot;
            tick = now.tick;
        }
        await ctx.sdk.waitForTicks(1);
    }
    throw new Error('Barrows search did not confirm a stable reward. Stopping before another search.');
}

/** The chest can be open because another player got there first. Search
 * requires our own full progress and a fresh inventory snapshot either way. */
async function collect(ctx: BarrowsContext) {
    const { sdk } = ctx;
    if (ctx.standalone) {
        if (!ctx.standalone.puzzleSolved || observe(ctx).here !== 'C' || !ready(progress(ctx)))
            requireRestock('Unconfirmed Barrows puzzle crossing.');
        await confirmSix(ctx);
        if (!ctx.standalone.sixConfirmed) requireRestock('Missing confirmation of all six Barrows brothers.');
    }
    for (let attempt = 0; attempt < 8; attempt++) {
        await care(ctx);
        const chest = (await sdk.scanNearbyLocs(15)).find(l => l.level === 0 && l.x === CHEST_X && l.z === CHEST_Z &&
            (l.id === 6774 || l.id === 6775));
        const searching = chest?.id === 6775;
        const op = chest && action(chest, searching ? 'search' : 'open');
        if (!chest || op === undefined) {
            await sdk.waitForTicks(1);
            continue;
        }
        const { state, here, p } = observe(ctx);
        const before = progress(ctx);
        if (here !== 'C' || !ready(before) || !before.puzzleSolved || before.looted)
            requireRestock('Barrows chest prerequisites changed before the interaction.');
        if (28 - state.inventory.length < 7) requireRestock('Keep seven free inventory slots for Barrows rewards.');
        const stock = totals(state.inventory);
        const since = { tick: state.tick, revision: state.revision, life: p.lifeId };
        const sent = await sdk.sendInteractLoc(chest.x, chest.z, chest.id, op);
        if (searching && ctx.standalone) {
            if (!sent.success) throw new Error('Barrows search dispatch was not confirmed.');
            const loot = await standaloneReceipt(ctx, since, stock);
            ctx.standalone.looted = true;
            ctx.log('chest', { ...before, looted: true, standalone: true, sixConfirmed: true, loot: Object.fromEntries(loot) });
            return loot;
        }
        for (let i = 0; i < 18; i++) {
            const now = observe(ctx).state;
            if (searching && progress(ctx).looted) {
                const loot = gains(stock, now.inventory);
                if (loot.size) {
                    ctx.log('chest', { ...before, looted: true, loot: Object.fromEntries(loot) });
                    return loot;
                }
            } else if (!sent.success || !searching && now.nearbyLocs.some(l =>
                l.id === 6775 && l.x === CHEST_X && l.z === CHEST_Z && action(l, 'search') !== undefined)) break;
            await sdk.waitForTicks(1);
        }
        if (progress(ctx).looted) requireRestock('Barrows chest emptied without a confirmed reward in inventory.');
        await sdk.waitForTicks(1);
    }
    requireRestock('Barrows chest did not confirm a reward.');
}

// Reach the outer room of the one unlocked central passage first. Use
// ordinary doors there to roll for the final brother before the puzzle.
export function stagingRoom(locked: number) {
    const [entry] = exits('C', locked);
    return entry && PASSAGES[entry.passage]!.find(([r]) => r !== 'C')?.[0];
}

function farmingDoor(from: Section, locked: number, x: number, z: number) {
    const distance = ({ door: [, dx, dz] }: Crossing) => Math.max(Math.abs(x - X - dx), Math.abs(z - Z - dz));
    return exits(from, locked)
        .filter(e => !PASSAGES[e.passage]!.some(([r]) => r === 'C'))
        .sort((a, b) => distance(a) - distance(b))[0];
}

export async function runTunnels(ctx: BarrowsContext): Promise<Map<number, number>> {
    let stalled = 0;
    const trials = { count: 0 };
    for (let attempt = 0; attempt < 140; attempt++) {
        const { state } = observe(ctx);
        const start = progress(ctx);
        if (start.looted) return new Map();
        if (start.tunnel < 0 || (start.kills | (1 << start.tunnel)) !== ALL)
            requireRestock('Barrows requires the five crypt kills before farming the tunnels.');
        if (state.interface.isOpen && state.interface.interfaceId === PUZZLE) {
            await solve(ctx, trials);
            continue;
        }
        await clearAttackers(ctx);
        const { here, p, state: currentState } = observe(ctx);
        if (here === 'C' && ready(progress(ctx))) return collect(ctx);
        if (ctx.standalone && !ctx.standalone.sixConfirmed && currentState.prayers.prayerPoints < 15 &&
            !currentState.inventory.some(i => prayerDoses.has(i.id)))
            requireRestock('Reserve enough prayer to confirm the six Barrows kills.');
        const scan = ctx.standalone ? await scanRoute(ctx) : undefined;
        const current = progress(ctx);
        const stage = stagingRoom(current.locked);
        if (!stage) requireRestock('No unlocked Barrows chest passage.');
        const path = route(here, ready(current) ? 'C' : stage, current.locked);
        if (!path) requireRestock('No path from the current Barrows room or passage.');
        let step = path[0];
        if (!step) {
            if (current.kills === ALL) {
                await killForPotential(ctx);
                if (ready(progress(ctx))) continue;
            }
            step = farmingDoor(here, current.locked, p.worldX, p.worldZ);
        }
        if (!step) requireRestock('No ordinary Barrows door available to draw enemies.');
        await care(ctx, current.kills === ALL ? undefined : current.tunnel);
        if (await cross(ctx, here, step, trials, scan)) stalled = 0;
        else if (++stalled >= 10) requireRestock('Could not verify crossing Barrows door ' + step.passage + '.');
    }
    requireRestock('Barrows tunnel encounter budget exhausted before full rewards.');
}
