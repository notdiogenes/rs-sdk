import { throwIfExecutionAborted } from '../../../sdk/execution-context';
import type { InterfaceState, InventoryItem, NearbyLoc } from '../../../sdk/types';
import { care, clearAttackers, killForPotential } from './combat';
import { progress, requireRestock, TARGET, type BarrowsContext } from './context';
import { exits, PASSAGES, route, section, X, Z, type Crossing, type Section } from './rooms';

const ALL = 0b111111;
const PUZZLE = 30820;
const CHEST_X = 3551, CHEST_Z = 9695;

function observe(ctx: BarrowsContext) {
    throwIfExecutionAborted();
    const state = ctx.sdk.getState();
    const p = state?.player;
    if (!state?.inGame || !p || p.isDead || p.hp <= 0 || p.level !== 0) {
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

async function solve(ctx: BarrowsContext) {
    const { sdk } = ctx;
    const before = progress(ctx);
    // The solved flag can arrive before the next UI frame closes the puzzle.
    if (before.puzzleSolved) {
        await sdk.waitForTicks(1);
        return;
    }
    for (let tick = 0; tick < 4; tick++) {
        const ui = observe(ctx).state.interface;
        if (!ui.isOpen || ui.interfaceId !== PUZZLE) return;
        const answer = puzzleAnswer(ui);
        if (!answer) {
            await sdk.waitForTicks(1);
            continue;
        }
        const clicked = await sdk.clickInterfaceOption(answer);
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
async function cross(ctx: BarrowsContext, from: Section, step: Crossing): Promise<boolean> {
    const { sdk } = ctx;
    const { passage, door: [, dx, dz], to } = step;
    const doors = await sdk.scanNearbyLocs(60);
    const door = doors.find(l => l.level === 0 && (l.id === 6735 + passage || l.id === 6716 + passage) &&
        Math.max(Math.abs(l.x - X - dx), Math.abs(l.z - Z - dz)) <= 1 && action(l, 'open') !== undefined);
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
            await solve(ctx);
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

/** The chest can be open because another player got there first. Search
 * requires our own full progress and a fresh inventory snapshot either way. */
async function collect(ctx: BarrowsContext) {
    const { sdk } = ctx;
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
        const { state, here } = observe(ctx);
        const before = progress(ctx);
        if (here !== 'C' || !ready(before) || !before.puzzleSolved || before.looted)
            requireRestock('Barrows chest prerequisites changed before the interaction.');
        if (28 - state.inventory.length < 7) requireRestock('Keep seven free inventory slots for Barrows rewards.');
        const stock = totals(state.inventory);
        const sent = await sdk.sendInteractLoc(chest.x, chest.z, chest.id, op);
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
    for (let attempt = 0; attempt < 140; attempt++) {
        const { state } = observe(ctx);
        const start = progress(ctx);
        if (start.looted) return new Map();
        if (start.tunnel < 0 || (start.kills | (1 << start.tunnel)) !== ALL)
            requireRestock('Barrows requires the five crypt kills before farming the tunnels.');
        if (state.interface.isOpen && state.interface.interfaceId === PUZZLE) {
            await solve(ctx);
            continue;
        }
        await clearAttackers(ctx);
        const { here, p } = observe(ctx);
        const current = progress(ctx);
        if (here === 'C' && ready(current)) return collect(ctx);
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
        if (await cross(ctx, here, step)) stalled = 0;
        else if (++stalled >= 10) requireRestock('Could not verify crossing Barrows door ' + step.passage + '.');
    }
    requireRestock('Barrows tunnel encounter budget exhausted before full rewards.');
}
