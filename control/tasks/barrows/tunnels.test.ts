import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { PRAYER_INDICES, type GameMessage, type InterfaceState, type NearbyLoc, type NearbyNpc, type PrayerName } from '../../../sdk/types';
import { Restock, type BarrowsContext } from './context';
import { exits, leaf, PASSAGES, room, route, section, visibleLocks, X, Z, type Room, type Section } from './rooms';
import { StandaloneProgress } from './standalone';
import { puzzleAnswer, runTunnels, stagingRoom } from './tunnels';

const corners = ['NW', 'NE', 'SW', 'SE'] as const;
const middle = [4, 8, 9, 11];
const bits = (indices: number[]) => indices.reduce((mask, index) => mask | (1 << index), 0);

describe('Barrows navigation', () => {
    test('all 64 layouts allow travel from every accessible room and passage to the central room', () => {
        let layouts = 0;
        for (const corner of corners) {
            const outside = exits(corner, 0).map(e => e.passage);
            for (const open of outside) for (const central of middle) {
                const locked = bits([...outside, ...middle].filter(i => i !== open && i !== central));
                expect(exits(corner, locked).map(e => e.passage)).toEqual([open]);
                expect(exits('C', locked).map(e => e.passage)).toEqual([central]);
                const stage = stagingRoom(locked)!;
                expect(route(stage, 'C', locked)?.map(s => s.passage)).toEqual([central, central]);
                const rooms: Room[] = [...corners, 'N', 'S', 'W', 'E', 'C'];
                const starts: Section[] = [...rooms, ...PASSAGES.keys()].filter(i => typeof i === 'string' || !(locked & (1 << i)));
                for (const from of starts) {
                    const path = route(from, 'C', locked);
                    if (from !== 'C') expect(path?.at(-1)?.to).toBe('C');
                    expect(path?.every(e => !(locked & (1 << e.passage)))).toBe(true);
                    expect(route(from, stage, locked)).not.toBeNull();
                }
                layouts++;
            }
        }
        expect(layouts).toBe(64);
    });

    test('each mapped door leaf is in its passage and crosses into the correct room', () => {
        const map = readFileSync(new URL('../../../server/content/maps/m55_151.jm2', import.meta.url), 'utf8');
        const faces = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const;
        let leaves = 0;
        for (const m of map.matchAll(/^0 (\d+) (\d+): (\d+) 0(?: (\d))?$/gm)) {
            const x = Number(m[1]), z = Number(m[2]), id = Number(m[3]);
            const passage = id >= 6735 ? id - 6735 : id - 6716;
            if (passage < 0 || passage >= 16) continue;
            const [dx, dz] = faces[Number(m[4] ?? 0)]!;
            const end = PASSAGES[passage]!.find(([, ax, az]) => Math.abs(x - ax) + Math.abs(z - az) <= 1);
            expect(end).toBeDefined();
            expect(leaf({ id, level: 0, x: X + x, z: Z + z } as NearbyLoc, passage, end!)).toBe(true);
            expect(section(X + x, Z + z)).toBe(passage);
            expect(room(X + x + dx, Z + z + dz)).toBe(end![0]);
            leaves++;
        }
        expect(leaves).toBe(64);
        expect(section(3200, 3200)).toBeNull();
    });

    test('only a mapped, active leaf can reveal an open passage', () => {
        const live = { id: 6739, x: X + 31, z: Z + 41, level: 0,
            optionsWithIndex: [{ opIndex: 1, text: 'Open' }] } as NearbyLoc;
        const right = { ...live, id: 6720, x: X + 32 };
        const locked = { ...live, optionsWithIndex: [] };
        expect(visibleLocks([live])).toBe(65535 ^ 16);
        expect(visibleLocks([right])).toBe(65535 ^ 16);
        for (const scan of [[], [locked], [right, locked], [{ ...live, level: 3 }], [{ ...live, id: 6732 }],
            [{ ...right, id: 6713 }], [{ ...live, x: X + 32 }], [{ ...live, id: 6735 }]]) {
            expect(visibleLocks(scan)).toBe(65535);
        }
    });
});

function puzzle(base: number, order: number[]): InterfaceState {
    return { isOpen: true, interfaceId: 30820,
        models: [3, 4, 5].map((k, j) => ({ componentId: 30822 + j, modelId: base + k })),
        options: order.map((k, j) => ({ componentId: 30827 + j, modelId: base + k, index: j + 1, text: 'Ok' })) };
}

test('all four visible puzzles in all six answer orders, interrupted and partial views', () => {
    for (const base of [6713, 6719, 6725, 6731]) {
        for (const order of [[0,1,2], [0,2,1], [1,0,2], [2,0,1], [1,2,0], [2,1,0]]) {
            const ui = puzzle(base, order);
            expect(puzzleAnswer(ui)?.componentId).toBe(30827 + order.indexOf(0));
            expect(puzzleAnswer({ ...ui, isOpen: false })).toBeUndefined();
            expect(puzzleAnswer({ ...ui, models: ui.models!.slice(1) })).toBeUndefined();
        }
    }
    expect(puzzleAnswer(puzzle(6713, [0, 0, 1]))).toBeUndefined();
    expect(puzzleAnswer(puzzle(6723, [0, 1, 2]))).toBeUndefined();
});

// Stand immediately north of the central passage. The first puzzle closes
// during the answer, and the inventory follows the collapse flag by one tick.
function fixture({ levels = 1000, kills = 63, pay = true, slots = 1 } = {}) {
    const loc = (id: number, x: number, z: number, text: string) =>
        ({ id, x: X + x, z: Z + z, level: 0, optionsWithIndex: [{ text, opIndex: 1 }] });
    const open = loc(6775, 31, 31, 'Search');
    const player = { worldX: X + 31, worldZ: Z + 47, level: 0, lifeId: 1, hp: 99 };
    const barrows = { layout: 1 | (bits([0, 1, 2, 8, 9, 11]) << 10), kills: kills | (levels << 6) | (12 << 17) };
    const closed: InterfaceState = { isOpen: false, interfaceId: -1, options: [] };
    const inventory = Array.from({ length: slots }, (_, i) => ({ id: 995 + i, count: 40 }));
    const state = { player, barrows, inventory, inGame: true, tick: 5, interface: closed,
        prayers: { prayerPoints: 99, activePrayers: Array<boolean>(15).fill(false) },
        nearbyNpcs: [] as NearbyNpc[], nearbyPlayers: [],
        nearbyLocs: [loc(6739, 31, 41, 'Open'), loc(6739, 32, 37, 'Open'), loc(6774, 31, 31, 'Open')] };
    if (kills === 62) state.nearbyLocs.push(loc(6738, 25, 48, 'Open'));
    const clicks: number[] = [];
    const events: string[] = [];
    let answers = 0, paid = false;
    const sdk = {
        getState: () => state, getStateAge: () => 0,
        waitForTicks: async (ticks: number) => {
            state.tick += ticks;
            if (barrows.layout >>> 29 === 3) state.interface = closed;
            if (pay && !paid && barrows.layout & (1 << 26)) {
                inventory[0]!.count += 500;
                inventory.push({ id: 565, count: 39 });
                paid = true;
            }
            return state;
        },
        scanNearbyLocs: async () => state.nearbyLocs,
        clickInterfaceOption: async (answer: { componentId: number }) => {
            expect(answer.componentId).toBe(30828);
            // The correct response updates the layout one frame before the modal disappears.
            expect(answers).toBeLessThan(2);
            if (++answers === 2) barrows.layout |= 3 << 29;
            else state.interface = closed;
            return { success: true };
        },
        sendInteractNpc: async (index: number) => {
            expect(index).toBe(32);
            expect(state.prayers.activePrayers[PRAYER_INDICES.protect_from_magic]).toBe(true);
            barrows.kills |= 1;
            state.nearbyNpcs = [];
            return { success: true };
        },
        sendInteractLoc: async (x: number, z: number, id: number) => {
            clicks.push(id);
            if (id === 6738) {
                if ((barrows.kills & 1) === 0) {
                    Object.assign(player, { worldX: x, worldZ: z });
                    state.nearbyNpcs.push({ id: 2025, index: 32, name: 'Ahrim', distance: 2, hp: 100,
                        targetIndex: 32769, optionsWithIndex: [{ text: 'Attack', opIndex: 2 }] } as NearbyNpc);
                } else Object.assign(player, { worldX: x + 1, worldZ: z });
            } else if (id === 6739) {
                if (answers < 2) state.interface = puzzle(6725, [2, 0, 1]);
                else Object.assign(player, { worldX: x, worldZ: z === Z + 41 ? z : z - 1 });
            } else if (id === 6774) state.nearbyLocs = [open];
            else if (id === 6775) {
                barrows.layout |= 1 << 26;
                barrows.kills = 63;
            }
            return { success: true };
        },
    };
    const toggle = async (name: PrayerName) => {
        const i = PRAYER_INDICES[name];
        state.prayers.activePrayers[i] = !state.prayers.activePrayers[i];
        return { success: true };
    };
    const bot = { activatePrayer: toggle, deactivatePrayer: toggle };
    const ctx = { sdk, bot, log: (event: string) => events.push(event) } as unknown as BarrowsContext;
    return { ctx, state, clicks, events };
}

test('interrupted puzzle, two observed door crossings, one search and delayed stacked rewards', async () => {
    const { ctx, clicks, events } = fixture();
    expect(await runTunnels(ctx)).toEqual(new Map([[995, 500], [565, 39]]));
    expect(clicks).toEqual([6739, 6739, 6739, 6739, 6774, 6775]);
    expect(events.filter(e => e === 'chest')).toHaveLength(1);
    expect(await runTunnels(ctx)).toEqual(new Map());
    expect(clicks.filter(id => id === 6775)).toHaveLength(1);
});

test('no search before six kills, full potential or seven free slots', async () => {
    for (const options of [{ kills: 61 }, { levels: 999 }, { slots: 22 }]) {
        const { ctx, clicks } = fixture(options);
        await expect(runTunnels(ctx)).rejects.toBeInstanceOf(Restock);
        expect(clicks).not.toContain(6775);
    }
});

test('when levels are capped with five kills, find the sixth brother at a noncentral door first', async () => {
    const { ctx, clicks, events } = fixture({ kills: 62 });
    await runTunnels(ctx);
    expect(clicks.slice(0, 3)).toEqual([6738, 6738, 6739]);
    expect(events.indexOf('barrows-kill')).toBeGreaterThan(-1);
    expect(events.indexOf('barrows-kill')).toBeLessThan(events.indexOf('barrows-puzzle'));
    expect(clicks.at(-1)).toBe(6775);
});

test('a collapse without a reward is not credited or searched twice', async () => {
    const { ctx, clicks, events } = fixture({ pay: false });
    await expect(runTunnels(ctx)).rejects.toThrow('without a confirmed reward');
    expect(clicks.filter(id => id === 6775)).toHaveLength(1);
    expect(events).not.toContain('chest');
});

// No Barrows varps, sequence models or answer models. The first failed
// attempt changes the central entrance from north to west.
function standaloneFixture(fault = '') {
    const { state: initial, events, ctx: native } = fixture();
    const { barrows: _, ...base } = initial;
    const state = { ...base, gameMessages: [] as GameMessage[], combatTargetTelemetryVersion: 2,
        prayers: { ...base.prayers, prayerLevel: 99 } };
    const player = state.player;
    const progress = new StandaloneProgress();
    Object.assign(progress, { kills: 63, levels: 1000, count: 12, tunnel: 0 });
    let unlocked = false, central = 4, answers = 0, searches = 0, scans = 0;
    const crossed: number[] = [];
    const success = { success: true };
    const loc = (id: number, x: number, z: number, text: string) =>
        ({ id, x: X + x, z: Z + z, level: 0, optionsWithIndex: [{ text, opIndex: 1 }] });
    const announce = (text: string) => state.gameMessages.push({ type: 0, sender: '', fromSelf: false, text, tick: state.tick });
    const correct = "You hear the doors' locking mechanism grind open.";
    announce(correct); // an old success must not override this opening's result
    const sdk = {
        getState: () => state, getStateAge: () => 0,
        waitForTicks: async (n: number) => {
            state.tick += n;
            if (section(player.worldX, player.worldZ) === 'C' && state.tick % 5 === 0)
                state.prayers.prayerPoints -= fault === 'five' ? 13 : 14;
            return state;
        },
        scanNearbyLocs: async () => {
            // Both doors are still inactive while the region is loading.
            if (++scans <= 2 || fault === 'unavailable') return [loc(6732, 31, 41, 'Open')];
            return [2, 3, central].flatMap(i => PASSAGES[i]!.map(([, x, z]) => loc(6735 + i, x, z, 'Open')))
                .concat(loc(6775, 31, 31, 'Search'));
        },
        clickInterfaceOption: async (option: { componentId: number }) => {
            expect([30827, 30828, 30829]).toContain(option.componentId);
            state.tick++;
            state.interface.isOpen = false;
            if (++answers === 1) {
                if (fault !== 'no-shuffle') central = 8;
                announce('You got the puzzle wrong! You can hear the catacombs moving around you.');
            } else {
                unlocked = true;
                if (fault !== 'stale') announce(correct);
            }
            return success;
        },
        sendInteractLoc: async (x: number, z: number, id: number) => {
            if (id === 6775) {
                expect(progress.puzzleSolved && progress.sixConfirmed).toBe(true);
                searches++;
                player.worldX = X + 31;
                player.worldZ = Z + 30;
                if (fault !== 'unpaid') state.inventory[0]!.count += 500;
                if (fault === 'other') state.inventory.push({ id: 952, count: 1 });
                return { success: fault !== 'rejected' };
            }
            const passage = id - 6735;
            if (passage === central && !unlocked) {
                const options = [30827, 30828, 30829].map((componentId, i) => ({ componentId, index: i + 1, text: 'Ok' }));
                state.interface = { isOpen: true, interfaceId: 30820, options };
                return success;
            }
            crossed.push(passage);
            if (section(player.worldX, player.worldZ) === passage) {
                const [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => room(x + a!, z + b!))!;
                player.worldX = x + dx!;
                player.worldZ = z + dz!;
            } else Object.assign(player, { worldX: x, worldZ: z });
            return success;
        },
    };
    const ctx = { ...native, sdk, standalone: progress } as unknown as BarrowsContext;
    return { ctx, progress, events, crossed, attempts: () => ({ answers, searches }) };
}

test('standalone reroutes on a fresh failure and credits only the new unlock, crossing and stacked reward', async () => {
    const f = standaloneFixture();
    expect(await runTunnels(f.ctx)).toEqual(new Map([[995, 500]]));
    expect(f.crossed).toEqual([3, 3, 2, 2, 8, 8]);
    expect(f.attempts()).toEqual({ answers: 2, searches: 1 });
    expect(f.progress.looted).toBe(true);
    expect(await runTunnels(f.ctx)).toEqual(new Map());
    expect(f.attempts().searches).toBe(1);
});

test('standalone refuses missing doors, stale messages, unconfirmed shuffles and ambiguous chest results', async () => {
    for (const fault of ['unavailable', 'no-shuffle', 'stale', 'five', 'unpaid', 'other', 'rejected']) {
        const f = standaloneFixture(fault);
        await expect(runTunnels(f.ctx)).rejects.toThrow();
        expect(f.attempts().searches).toBe(['unpaid', 'other', 'rejected'].includes(fault) ? 1 : 0);
        expect(f.progress.looted).toBe(false);
        expect(f.events).not.toContain('chest');
    }
});
