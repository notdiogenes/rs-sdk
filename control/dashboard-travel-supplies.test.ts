import { expect, test, spyOn } from 'bun:test';
import { BotActions } from '../sdk/actions';
import { BotSDK } from '../sdk/index';
import { executionContext } from '../sdk/execution-context';
import { solveToolkitRoute, warmToolkitPlanner } from '../sdk/navgrid/planner-engine';
import { handleToolkitPlannerRequest } from '../sdk/navgrid/planner-service';
import { allTransports, teleportLeg, type Leg } from '../sdk/navgrid/levels';
import { DUELING_RINGS, GAMES_NECKLACES, GLORY_CHARGED, teleportById, usableTeleports } from '../sdk/navgrid/teleports';
import { potentialTravelStock, suppliedTravelCapabilities, travelSupplies } from '../sdk/travel-supplies';
import type { BankItem, BotAction, BotWorldState, InventoryItem } from '../sdk/types';
import { runFleetTravel } from './dashboard-command-actions';
import { planTravelPreparation } from './dashboard-travel-supplies';

const tile = (x: number, z: number, level = 0) => ({ x, z, level });
const item = (id: number, count = 1, name = String(id)): InventoryItem => ({ id, count, name, slot: 0, optionsWithIndex: [] });
const runes = [item(556, 12, 'Air rune'), item(563, 2, 'Law rune')];
function fixture(stock: BankItem[] = []) {
    return {
        tick: 1, inGame: true, inventory: [], equipment: [], interface: { isOpen: false },
        player: { worldX: 3092, worldZ: 3243, level: 0, spellbook: 'standard', isDead: false, hp: 99, maxHp: 99 },
        skills: ['Attack', 'Strength', 'Defence', 'Hitpoints', 'Woodcutting', 'Magic'].map(name =>
            ({ name, level: name === 'Magic' ? 45 : 99 })),
        bank: { isOpen: true, items: structuredClone(stock) }, nearbyNpcs: [], nearbyLocs: [],
    } as unknown as BotWorldState;
}
const prepare = (state: BotWorldState, x: number, z: number, saved?: BankItem[]) =>
    planTravelPreparation(state, tile(x, z), saved, async (from, to, opts) => solveToolkitRoute({ id: 1, from, to, opts }));

test('Varrock West booth dispatches once after loading Fleet Desk travel supplies', async () => {
    warmToolkitPlanner();
    const state = fixture([item(995, 2000, 'Coins'), item(1351, 1, 'Bronze axe')]);
    state.bank.isOpen = false;
    Object.assign(state.player!, { worldX: 3185, worldZ: 3436 });
    Object.assign(state, { dialog: { isOpen: false, options: [] }, gameMessages: [] });
    state.nearbyLocs = [{
        ...tile(3186, 3436), id: 2213, name: 'Bank booth', reachable: true, distance: 1,
        options: ['Use', 'Use-quickly'], optionsWithIndex: [{ text: 'Use', opIndex: 1 }, { text: 'Use-quickly', opIndex: 2 }],
    }];
    const sdk = new BotSDK({ botUsername: 'travel-booth-test' });
    const packets: BotAction[] = [];
    Object.assign(sdk, {
        state, isConnected: () => true,
        async sendPacket(action: BotAction) {
            packets.push(action);
            state.interface.isOpen = state.bank.isOpen = true;
            return { success: true, message: 'Sent' };
        },
    });
    // Exercise the real SDK dispatch with the same catalogue already loaded by Fleet Desk.
    expect((await prepare(state, 2739, 9506))?.withdraw.some(order => order.id === 995)).toBeTrue();
    expect((await new BotActions(sdk).openBank()).success).toBeTrue();
    expect(packets).toEqual([expect.objectContaining({ type: 'interactLoc', x: 3186, z: 3436, locId: 2213, optionIndex: 2 })]);
}, 30_000);

test('planner picks only the missing Camelot runes, respects worn staves, Magic and full carried supplies', async () => {
    warmToolkitPlanner();
    const state = fixture(runes);
    state.inventory = [item(556, 2)];
    expect((await prepare(state, 2725, 3493))?.withdraw).toEqual([
        { id: 556, quantity: 3, name: 'Air rune' }, { id: 563, quantity: 1, name: 'Law rune' },
    ]);
    state.equipment = [item(1381)];
    expect((await prepare(state, 2725, 3493))?.withdraw.map(order => order.id)).toEqual([563]);
    state.inventory.push(item(563));
    expect(await prepare(state, 2725, 3493)).toBeUndefined();
    state.inventory = [];
    state.skills.find(skill => skill.name === 'Magic')!.level = 1;
    expect(await prepare(state, 2725, 3493)).toBeUndefined();
}, 30_000);

test('Ancients excludes banked teleport runes but keeps the enchanted lyre available', async () => {
    const state = fixture(runes);
    state.player!.spellbook = 'ancient';
    expect(await prepare(state, 2725, 3493)).toBeUndefined();
    const caps = suppliedTravelCapabilities(state, [...runes, item(3691), item(DUELING_RINGS[0]!)]);
    expect(usableTeleports(caps.teleports).map(t => t.id)).toEqual(['lyre-rellekka']);
});

test('planner funds the crossing to Karamja and equips banked or carried Dramen staff for Zanaris', async () => {
    const state = fixture([item(995, 1000, 'Coins'), item(772, 1, 'Dramen staff')]);
    state.inventory = [item(995, 7)];
    expect((await prepare(state, 2918, 3176))?.withdraw).toEqual([{ id: 995, quantity: 23, name: 'Coins' }]);
    expect(await prepare(state, 2384, 4458)).toMatchObject({
        withdraw: [{ id: 772, quantity: 1, name: 'Dramen staff' }], equip: [{ id: 772, name: 'Dramen staff' }],
    });
    state.inventory.push(item(772));
    expect(await prepare(state, 2384, 4458)).toMatchObject({ withdraw: [], equip: [{ id: 772, name: '772' }] });
}, 30_000);

test('no charge level of teleport jewellery is a travel supply or an allowed shortcut', () => {
    const ids = [...GLORY_CHARGED, ...DUELING_RINGS, ...GAMES_NECKLACES];
    const jewels = ids.map(id => item(id));
    const state = fixture(jewels);
    const potential = potentialTravelStock();
    expect(potential.filter(entry => ids.includes(entry.id))).toEqual([]);
    const projected = suppliedTravelCapabilities(state, jewels);
    expect(projected.teleports.inv).toEqual({});
    state.inventory = jewels;
    state.equipment = [item(1712)];
    expect(usableTeleports(suppliedTravelCapabilities(state, jewels).teleports)).toEqual([]);
    for (const id of ['glory-karamja', 'dueling-arena', 'games-burthorpe']) {
        const leg = { waypoints: [], teleport: teleportLeg(teleportById(id)!) };
        expect(travelSupplies(state, jewels, [leg])).toBeUndefined();
        expect(travelSupplies(fixture(), jewels, [leg])).toBeUndefined();
    }
});

test('Karamja travel takes the missing ferry fare even with banked and carried glories', async () => {
    const state = fixture([item(1712), item(995, 1000, 'Coins')]);
    state.inventory = [item(1710), item(995, 7)];
    const events: string[] = [];
    await manualTravel(state, events, 2918, 3176);
    expect(events).toEqual(['withdraw 995 x 23', 'close', 'travel 2918,3176']);
    expect(state.bank.items[0]?.count).toBe(1);
}, 20_000);

test('exact deficits include every fare, one reusable tool and no banknotes', () => {
    const state = fixture();
    state.inventory = [item(995, 20), item(954)];
    const bank = [item(995, 5000), item(1351, 1, 'Bronze axe'), item(946), item(1710), item(1590)];
    const portal = (req: object) => ({ waypoints: [], portal: { req } }) as unknown as Leg;
    const route = [
        portal({ coins: 30, items: [1590] }), portal({ coins: 875 }), portal({ axe: true }),
        portal({ axe: true }), portal({ slash: true }), portal({ anyItems: [954] })];
    const order = travelSupplies(state, bank, route)!;
    expect(order.withdraw.map(w => [w.id, w.quantity])).toEqual([[995, 885], [1590, 1], [1351, 1], [946, 1]]);
    expect(travelSupplies(state, bank.slice(1), route)).toBeUndefined();
    expect(travelSupplies(state, [item(563)], [{ waypoints: [], teleport: teleportLeg(teleportById('camelot')!) }])).toBeUndefined();
});

function session(state: BotWorldState, events: string[], partial = false, unreachable = false) {
    return {
        name: 'Scout',
        sdk: {
            getState: () => state, getStateAge: () => 0,
            waitForCondition: async (fn: (s: BotWorldState) => boolean) => { expect(fn(state)).toBeTrue(); },
        },
        bot: {
            openBank: async () => {
                events.push('open');
                if (unreachable) return { success: false, message: 'No nearby banker.' };
                state.bank.isOpen = true;
                return { success: true };
            },
            closeBank: async () => {
                events.push('close');
                state.bank.isOpen = false;
                return { success: true };
            },
            withdrawItem: async (entry: BankItem, amount: number, options: { asNote: boolean }) => {
                expect(options.asNote).toBeFalse();
                expect(state.bank.isOpen).toBeTrue();
                events.push('withdraw ' + entry.id + ' x ' + amount);
                const delivered = partial ? amount - 1 : amount;
                entry.count -= delivered;
                state.inventory.push(item(entry.id, delivered, entry.name));
                return { success: true, message: 'OK' };
            },
            equipItem: async (entry: InventoryItem) => {
                expect(state.bank.isOpen).toBeFalse();
                events.push('equip ' + entry.id);
                state.equipment.push(entry);
                state.inventory = state.inventory.filter(i => i !== entry);
                return { success: true };
            },
            travelTo: async (target: ReturnType<typeof tile>, options: { tolerance?: number; allowedTeleports?: readonly string[] }) => {
                expect(options.allowedTeleports).toContain('camelot');
                expect(options.allowedTeleports).not.toContain('glory-karamja');
                expect(state.bank.isOpen).toBeFalse();
                events.push('travel ' + target.x + ',' + target.z);
                if (unreachable && options.tolerance) return { success: false, message: 'No path to bank.' };
                Object.assign(state.player!, { worldX: target.x, worldZ: target.z, level: target.level });
                return { success: true };
            },
        },
    } as unknown as Parameters<typeof runFleetTravel>[0];
}

async function manualTravel(state: BotWorldState, events: string[], x = 2725, y = 3493, partial = false, stock = runes, unreachable = false) {
    const intercept = async (...[url, init]: Parameters<typeof globalThis.fetch>) => {
        expect(init && 'unix' in init && init.unix).toBe('/fleet/toolkit.sock');
        return handleToolkitPlannerRequest(new Request(url, init));
    };
    const mock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(intercept, { preconnect: globalThis.fetch.preconnect }));
    try {
        return await executionContext.run({ toolkitPlannerSocket: '/fleet/toolkit.sock', signal: new AbortController().signal },
            () => runFleetTravel(session(state, events, partial, unreachable), { action: 'travel', x, y, level: 0 }, () => {}, {
                stock, effects() {}, log() {},
            }));
    } finally { mock.mockRestore(); }
}


test.each(['no response', 'delayed landing'] as const)('manual Varrock West to Brimhaven via Camelot: %s', async mode => {
    warmToolkitPlanner();
    const state = fixture([item(1351, 1, 'Bronze axe')]);
    state.skills.push({ name: 'Agility', level: 99, baseLevel: 99, experience: 13034431 });
    Object.assign(state.skills.find(s => s.name === 'Magic')!, { level: 99, experience: 13034431 });
    const closed = { isOpen: false, options: [], isWaiting: false };
    Object.assign(state, { dialog: closed, gameMessages: [], recentDialogs: [], revision: 100 });
    const air = item(556, 17, 'Air rune'), law = item(563, 19, 'Law rune'), coins = item(995, 5000, 'Coins');
    state.inventory = [air, item(554, 9), coins, item(555, 10), item(557, 10), law];
    state.nearbyNpcs = [
        { id: 381, name: 'Captain Barnaby', index: 1, x: 2679, z: 3275, distance: 4, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] },
        { id: 1595, name: 'Saniboch', index: 2, x: 2745, z: 3152, distance: 2, optionsWithIndex: [{ opIndex: 3, text: 'Pay' }] },
    ] as BotWorldState['nearbyNpcs'];
    const events: string[] = [], logs: string[] = [];
    const sdk = new BotSDK({ botUsername: 'fleet-camelot' });
    const bot = new BotActions(sdk);
    const ack = { success: true, message: 'Dispatched' };
    const move = ({ x, z, level }: ReturnType<typeof tile>) => {
        state.tick++;
        state.revision!++;
        Object.assign(state.player!, { worldX: x, worldZ: z, level });
        state.dialog = closed;
        return ack;
    };
    move(tile(3185, 3436));
    const frames: (() => void)[] = [];
    const objects = allTransports().filter(p => ['plank-brimhaven-off', 'brimhaven-dungeon-enter',
        'brim-vine1-w', 'brim-stones-s', 'brim-vine4-e', 'brim-vine5-e'].includes(p.id!));
    let admitted = false;
    Object.assign(sdk, {
        state, getState: () => ({ ...state }), isConnected: () => true, getStateAge: () => 0, canRouteToTile: async () => false,
        async sendPacket(action: BotAction) {
            expect(state.bank.isOpen).toBeFalse();
            expect(action).toMatchObject({ type: 'clickComponent', componentId: 1174 });
            events.push('cast');
            if (mode === 'no response') frames.push(() => { state.tick += 20; });
            else frames.push(() => { state.tick++; air.count -= 5; law.count--; }, () => move(tile(2756, 3479)));
            return ack;
        },
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            while (!ready(state)) {
                const next = frames.shift();
                if (!next) throw new Error('waitForCondition timed out');
                next();
            }
            return state;
        },
        async sendInteractNpc(index: number, op: number) {
            if (index === 1 && op === 1) {
                state.dialog = { isOpen: true, isWaiting: false, options: [{ index: 1, text: 'Yes please.' }] };
            } else {
                expect([index, op]).toEqual([2, 3]);
                events.push('admission');
                coins.count -= 875;
                admitted = true;
                state.dialog = closed;
                state.gameMessages.push({ type: 0, text: 'You pay Saniboch 875 coins.', fromSelf: false,
                    sender: '', tick: ++state.tick, observationId: ++state.revision! });
            }
            return ack;
        },
        async sendClickDialog(index: number) {
            expect(index).toBe(1);
            events.push('ferry');
            coins.count -= 30;
            return move(tile(2775, 3234, 1));
        },
        async scanNearbyLocs() {
            return objects.map(p => ({ ...p, id: p.locId, optionsWithIndex: [{ opIndex: p.op, text: 'Cross' }] }));
        },
        async sendInteractLoc(x: number, z: number, id: number) {
            if (id === 5083 && !admitted) {
                state.dialog = { isOpen: true, isWaiting: false, text: "You can't go in there without paying!", options: [] };
                return ack;
            }
            const portal = objects.find(p => p.x === x && p.z === z && p.locId === id)!;
            events.push(portal.id!);
            return move(portal.dest);
        },
    });
    const bank = session(state, events).bot as BotActions;
    Object.assign(bot, { withdrawItem: bank.withdrawItem, closeBank: bank.closeBank,
        async _walkToRoute(x: number, z: number, _radius: number, level: number) { return move(tile(x, z, level)); } });
    const intercept = async (...[url, init]: Parameters<typeof globalThis.fetch>) => handleToolkitPlannerRequest(new Request(url, init));
    const mock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(intercept, { preconnect: globalThis.fetch.preconnect }));
    try {
        const command = { name: 'Scout', bot, sdk } as Parameters<typeof runFleetTravel>[0];
        const result = await executionContext.run({ toolkitPlannerSocket: '/fleet/toolkit.sock', signal: new AbortController().signal },
            () => runFleetTravel(command, { action: 'travel', x: 2739, y: 9506, level: 0 }, m => logs.push(m),
                { effects() {}, log() {} }));
        expect(result.status).toBe('succeeded');
        expect(state.player).toMatchObject({ worldX: 2739, worldZ: 9506, level: 0 });
        expect(events).toEqual(['withdraw 1351 x 1', 'close', 'cast', 'ferry', 'plank-brimhaven-off', 'admission',
            'brimhaven-dungeon-enter', 'brim-vine1-w', 'brim-stones-s', 'brim-vine4-e', 'brim-vine5-e']);
        expect(coins.count).toBe(4095);
        expect([air.count, law.count]).toEqual(mode === 'no response' ? [17, 19] : [12, 18]);
        expect(logs.some(line => line.includes('without teleports'))).toBe(mode === 'no response');
    } finally { mock.mockRestore(); }
}, 60_000);

test('manual travel checks live stock, closes the bank, and verifies arrival after unnoted withdrawals', async () => {
    const state = fixture(runes);
    state.inventory.push(item(556, 2));
    state.bank.isOpen = false;
    const events: string[] = [];
    expect((await manualTravel(state, events)).status).toBe('succeeded');
    expect(events).toEqual(['open', 'withdraw 556 x 3', 'withdraw 563 x 1', 'close', 'travel 2725,3493']);
    const gear = fixture([item(772)]);
    events.length = 0;
    await manualTravel(gear, events, 2384, 4458);
    expect(events).toEqual(['withdraw 772 x 1', 'close', 'equip 772', 'travel 2384,4458']);
}, 30_000);

test('a stale bank or full backpack leaves a walkable alternative intact without depositing items', async () => {
    const stale = fixture([item(556, 1)]);
    stale.bank.isOpen = false;
    const events: string[] = [];
    await manualTravel(stale, events);
    expect(events).toEqual(['open', 'close', 'travel 2725,3493']);
    const full = fixture(runes);
    full.inventory = Array.from({ length: 28 }, () => item(385));
    events.length = 0;
    await manualTravel(full, events);
    expect(events).toEqual(['close', 'travel 2725,3493']);
    expect(full.inventory).toHaveLength(28);
}, 20_000);

test('manual travel halts on partial withdrawal and closes the bank before any further action', async () => {
    const events: string[] = [];
    await expect(manualTravel(fixture(runes), events, 2725, 3493, true)).rejects.toThrow('Could confirm 4 of 5');
    expect(events).toEqual(['withdraw 556 x 5', 'close']);
}, 20_000);

test('a failed optional bank approach falls back to the original destination', async () => {
    const state = fixture(runes);
    state.bank.isOpen = false;
    state.player!.worldX = 3100;
    const events: string[] = [];
    await manualTravel(state, events, 2725, 3493, false, runes, true);
    expect(events).toEqual(['open', 'travel 3092,3243', 'travel 2725,3493']);
}, 20_000);

test('short walks skip banking, and an old empty snapshot cannot rule out newly banked required gear', async () => {
    const state = fixture([item(772, 1, 'Dramen staff')]);
    state.bank.isOpen = false;
    const events: string[] = [];
    await manualTravel(state, events, 3093, 3243);
    expect(events).toEqual(['travel 3093,3243']);
    events.length = 0;
    await manualTravel(state, events, 2384, 4458, false, []);
    expect(events).toEqual(['open', 'withdraw 772 x 1', 'close', 'equip 772', 'travel 2384,4458']);
}, 20_000);

test('stopping during the supply search cancels before a bank trip or withdrawal', async () => {
    const state = fixture(runes);
    const stop = new AbortController();
    const run = executionContext.run({ signal: stop.signal }, () =>
        planTravelPreparation(state, tile(2725, 3493), runes, async () => {
            stop.abort(new Error('Stop travel'));
            return { id: 1, plan: null };
        }));
    await expect(run).rejects.toThrow('Stop travel');
});

test('a full backpack blocks required gear before withdrawing any part of a loadout', async () => {
    const state = fixture([item(772)]);
    state.inventory = Array.from({ length: 28 }, () => item(385));
    const events: string[] = [];
    await expect(manualTravel(state, events, 2384, 4458)).rejects.toThrow('Free space');
    expect(events).toEqual(['close']);
}, 20_000);
