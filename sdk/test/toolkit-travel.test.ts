import { expect, spyOn, test } from 'bun:test';
import { BotActions } from '../actions';
import { executionWait } from '../execution-context';
import { BotSDK } from '../index';
import { executeToolkitRoute } from '../navgrid/travel-executor';
import * as planner from '../navgrid/planner-client';
import { allTransports, planMultiLevel, type Leg } from '../navgrid/levels';
import type { BotWorldState } from '../types';

const start = { x: 3166, z: 3222, level: 0 };
const zanarisBank = { x: 3152, z: 9578, level: 0 };
const staff = { id: 772, name: 'Dramen staff', slot: 0, count: 1, optionsWithIndex: [] };

function travelFixture(at = start) {
    const sdk = new BotSDK({ botUsername: 'toolkit-route-test' });
    const state = {
        inGame: true, tick: 100, gameMessages: [], inventory: [], equipment: [], skills: [], nearbyNpcs: [], nearbyLocs: [],
        dialog: { isOpen: false, isWaiting: false, options: [] }, interface: { isOpen: false, interfaceId: 0, options: [] },
        player: { worldX: at.x, worldZ: at.z, level: at.level, lifeId: 1, isDead: false },
    } as unknown as BotWorldState;
    const move = (to: typeof start) => {
        Object.assign(state.player!, { worldX: to.x, worldZ: to.z, level: to.level });
    };
    Object.assign(sdk, {
        getState: () => state,
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            if (!ready(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    const bot = new BotActions(sdk);
    const walk = async (to: typeof start, _tolerance: number) => {
        move(to);
        return { success: true, message: 'Arrived.' };
    };
    Object.assign(bot, { _walkToRoute: (x: number, z: number, radius: number, level: number) => walk({ x, z, level }, radius) });
    return { sdk, bot, state, move, walk };
}

test('the toolkit routes to the Gnome Stronghold gate with or without Ardougne teleport', () => {
    const from = { x: 3253, z: 3420, level: 0 };
    const gate = { x: 2461, z: 3382, level: 0 };
    const options = { graph: 'v3' as const, maxPortals: 6, maxMs: 8000, transports: {} };
    const teleport = planMultiLevel(from, gate, {
        ...options, teleports: { magicLevel: 60, inv: { 555: 2, 563: 2 }, quests: { plague_city: true } },
    });
    expect(teleport?.[0]?.teleport?.id).toBe('ardougne');
    expect(teleport?.at(-1)?.waypoints.at(-1)).toMatchObject({ x: gate.x, z: gate.z });

    const walking = planMultiLevel(from, gate, options);
    expect(walking).toHaveLength(1);
    expect(walking?.[0]?.teleport).toBeUndefined();
    expect(walking?.[0]?.waypoints.at(-1)).toMatchObject({ x: gate.x, z: gate.z });
}, 20_000);

test('the toolkit reaches and leaves the Wizards’ Tower basement from other regions', () => {
    const edgevilleDungeon = { x: 3109, z: 9827, level: 0 };
    const skull = { x: 3120, z: 9565, level: 0 };
    const grave = { x: 3250, z: 3193, level: 0 };
    const options = { graph: 'v3' as const, maxPortals: 6, maxMs: 8000, transports: {} };
    const entry = planMultiLevel(edgevilleDungeon, skull, options);
    expect(entry?.flatMap(leg => leg.portal?.locId ?? [])).toEqual([1755, 2147]);

    const exit = planMultiLevel(skull, grave, options);
    expect(exit?.flatMap(leg => leg.portal?.locId ?? [])).toEqual([2148]);
}, 20_000);

test('an exhausted shortcut search retries with broader toolkit bounds and falls back to walking', async () => {
    const { bot, state } = travelFixture();
    state.inventory = [{ ...staff, id: 995, name: 'Coins', count: 10 }];
    const destination = { x: 2809, z: 3441, level: 0 };
    const budgets: Array<number | undefined> = [];
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async (_from, _to, opts) => {
        budgets.push(opts.maxMs);
        expect(opts.maxPortals).toBe(6);
        return { id: 1, plan: null, reason: 'search_budget_exhausted', error: 'Search timed out.' };
    });
    try {
        await expect(bot.travelTo(destination)).resolves.toMatchObject({ success: true });
        expect(budgets).toEqual([8000, 16_000]);
        expect(state.player).toMatchObject({ worldX: destination.x, worldZ: destination.z });
    } finally {
        search.mockRestore();
    }
});

test('an unconfirmed glider shortcut walks after the pilot approach moves one tile', async () => {
    const portal = allTransports().find(t => t.id === 'glider-sindarpos-taquirpriw')!;
    const { bot, sdk, state, move } = travelFixture(portal);
    const destination = { x: 3221, z: 3226, level: 0 };
    state.questJournal = { 7361: 'complete' };
    state.nearbyNpcs = [{ id: 170, index: 260,
        optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] } as BotWorldState['nearbyNpcs'][number]];
    const clicks: number[] = [];
    Object.assign(sdk, {
        async sendInteractNpc() {
            move({ x: portal.x + 1, z: portal.z, level: portal.level });
            Object.assign(state.interface, { isOpen: true, interfaceId: 802 });
            return { success: true };
        },
        async sendClickComponent(id: number) {
            clicks.push(id);
            return { success: false };
        },
    });
    const search = spyOn(planner, 'requestToolkitRoute').mockResolvedValue({ id: 1, plan: [{ waypoints: [portal], portal }] });
    try {
        await expect(bot.travelTo(destination)).resolves.toMatchObject({ success: true });
        expect(clicks).toEqual([825]);
        expect(search).toHaveBeenCalledTimes(1);
        expect(state.player).toMatchObject({ worldX: 3221, worldZ: 3226, level: 0 });
    } finally {
        search.mockRestore();
    }
});

test('a cross-floor search uses the broader toolkit and distinguishes exhaustion from no route', async () => {
    const { bot, sdk } = travelFixture();
    Object.assign(sdk, { canRouteToTile: async () => false });
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async () => ({
        id: 1, plan: null, reason: 'search_budget_exhausted', error: 'Search timed out.',
    }));
    try {
        const target = { x: 3208, z: 3220, level: 2 };
        await expect(bot.travelTo(target)).resolves.toMatchObject({ success: false, reason: 'search_budget_exhausted' });
        expect(search).toHaveBeenCalledTimes(2);
    } finally {
        search.mockRestore();
    }
});

function hotTravelFixture() {
    const destination = { x: 3208, z: 3220, level: 2 };
    const approach = { x: 3208, z: 3220, level: 0 };
    const transport = {
        id: 'test-stairs', x: 3208, z: 3221, level: 0, locId: 990,
        dest: destination, transportVersion: 'old-version',
    };
    const fixture = travelFixture();
    const walks: typeof start[] = [];
    const dispatched: number[] = [];
    Object.assign(fixture.bot, {
        async _walkToRoute(x: number, z: number, _radius: number, level: number) {
            walks.push({ x, z, level });
            fixture.move({ x, z, level });
            return { success: true };
        },
    });
    Object.assign(fixture.sdk, {
        canRouteToTile: async () => false,
        async scanNearbyLocs() {
            return [990, 991].map(id => ({ id, level: 0, x: transport.x, z: transport.z, reachable: true,
                optionsWithIndex: [{ opIndex: 1, text: 'Climb-up' }] }));
        },
        async sendInteractLoc(_x: number, _z: number, id: number) {
            dispatched.push(id);
            fixture.move(destination);
            return { success: true };
        },
    });
    const legs = (portal = transport): Leg[] => [{
        waypoints: [{ x: fixture.state.player!.worldX, z: fixture.state.player!.worldZ }, approach], portal,
    }];
    return { ...fixture, destination, approach, walks, dispatched, transport, legs };
}

test('a transport changed during approach is replanned from the observed tile before dispatch', async () => {
    const fixture = hotTravelFixture();
    const starts: typeof start[] = [];
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async from => {
        starts.push(from);
        const edge = starts.length === 1 ? fixture.transport : { ...fixture.transport, locId: 991, transportVersion: 'new-version' };
        return { id: starts.length, plan: fixture.legs(edge), hotTransportCatalog: true };
    });
    let oldChecks = 0;
    const check = spyOn(planner, 'checkToolkitTransport').mockImplementation(async (_id, version) =>
        version === 'old-version' && oldChecks++ > 0 ? 'changed' : 'current');
    try {
        await expect(fixture.bot.travelTo(fixture.destination)).resolves.toMatchObject({ success: true });
        expect(starts).toEqual([start, fixture.approach]);
        expect(fixture.dispatched).toEqual([991]);
    } finally {
        check.mockRestore();
        search.mockRestore();
    }
});

test.each([
    { name: 'unchanged edge', hot: true, outcome: 'current', checks: 2, succeeds: true },
    { name: 'legacy planner', hot: false, outcome: 'unavailable', checks: 0, succeeds: true },
    { name: 'validator outage', hot: true, outcome: 'unavailable', checks: 1, succeeds: false },
] as const)('$name preserves its normal behavior', async ({ hot, outcome, checks, succeeds }) => {
    const fixture = hotTravelFixture();
    const result = { id: 1, plan: fixture.legs(), ...(hot && { hotTransportCatalog: true as const }) };
    const search = spyOn(planner, 'requestToolkitRoute').mockResolvedValue(result);
    const check = spyOn(planner, 'checkToolkitTransport').mockResolvedValue(outcome);
    try {
        const traveled = await fixture.bot.travelTo(fixture.destination);
        expect(traveled.success).toBe(succeeds);
        if (!succeeds) expect(traveled.reason).toBe('transport_validation_unavailable');
        expect(search).toHaveBeenCalledTimes(1);
        expect(check).toHaveBeenCalledTimes(checks);
        expect(fixture.dispatched).toEqual(succeeds ? [990] : []);
    } finally {
        check.mockRestore();
        search.mockRestore();
    }
});

test('removal without a replacement leaves the stale transport untouched', async () => {
    const fixture = hotTravelFixture();
    const search = spyOn(planner, 'requestToolkitRoute')
        .mockResolvedValueOnce({ id: 1, plan: fixture.legs(), hotTransportCatalog: true })
        .mockResolvedValue({ id: 2, plan: null, hotTransportCatalog: true });
    const check = spyOn(planner, 'checkToolkitTransport').mockResolvedValue('changed');
    try {
        await expect(fixture.bot.travelTo(fixture.destination)).resolves.toMatchObject({ success: false, reason: 'no_path' });
        expect(search).toHaveBeenCalledTimes(2);
        expect(fixture.walks).toEqual([]);
        expect(fixture.dispatched).toEqual([]);
    } finally {
        check.mockRestore();
        search.mockRestore();
    }
});

test('continuous transport changes stop after three replans', async () => {
    const fixture = hotTravelFixture();
    const search = spyOn(planner, 'requestToolkitRoute')
        .mockResolvedValue({ id: 1, plan: fixture.legs(), hotTransportCatalog: true });
    const check = spyOn(planner, 'checkToolkitTransport').mockResolvedValue('changed');
    try {
        await expect(fixture.bot.travelTo(fixture.destination)).resolves.toMatchObject({
            success: false, message: 'Transport data kept changing during travel.',
        });
        expect(search).toHaveBeenCalledTimes(4);
        expect(fixture.walks).toEqual([]);
        expect(fixture.dispatched).toEqual([]);
    } finally {
        check.mockRestore();
        search.mockRestore();
    }
});

test('an already dispatched transport completes its interaction after a catalog change', async () => {
    const fixture = hotTravelFixture();
    const portal = { ...fixture.transport, action: { kind: 'npc', npc: 380, npcOp: 1, then: 'land' } as const };
    fixture.state.nearbyNpcs = [{ id: 380, index: 42,
        optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] } as BotWorldState['nearbyNpcs'][number]];
    let changed = false;
    let checks = 0;
    let clicks = 0;
    Object.assign(fixture.sdk, {
        async sendInteractNpc() {
            changed = true;
            fixture.state.dialog = { isOpen: true, isWaiting: false, options: [{ index: 1, text: 'Continue' }] };
            return { success: true };
        },
        async sendClickDialog() {
            clicks++;
            fixture.move(fixture.destination);
            fixture.state.dialog.isOpen = false;
            return { success: true };
        },
    });
    const verify = async () => {
        checks++;
        return changed ? 'changed' as const : 'current' as const;
    };
    await expect(executeToolkitRoute(fixture.sdk, fixture.state.player!, fixture.legs(portal), fixture.destination,
        0, fixture.walk, undefined, verify)).resolves.toMatchObject({ success: true });
    expect(checks).toBe(2);
    expect(clicks).toBe(1);
});

test('travel from the reported tile enters Zanaris with the staff worn and reaches the bank', async () => {
    const { sdk, bot, state, move } = travelFixture();
    const opened: number[][] = [];
    state.equipment = [staff];
    Object.assign(sdk, {
        async scanNearbyLocs() {
            return [{ id: 2406, level: 0, x: 3202, z: 3169, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Open' }] }];
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect([state.player?.worldX, state.player?.worldZ]).toEqual([3201, 3169]);
            opened.push([x, z, id, op]);
            move({ x: 3220, z: 9592, level: 0 });
            return { success: true, message: 'Opened.' };
        },
    });
    const diagnostics: string[] = [];
    await expect(bot.travelTo(zanarisBank, { report: m => diagnostics.push(m) })).resolves.toMatchObject({ success: true });
    expect(opened).toEqual([[3202, 3169, 2406, 1]]);
    expect(state.player).toMatchObject({ worldX: 3152, worldZ: 9578, level: 0 });
    expect(diagnostics).toContain('Landed at (3220, 9592) on floor 0.');
}, 20_000);

test('Zanaris entry is unavailable with a Dramen staff in the backpack only', async () => {
    const { bot, state } = travelFixture();
    state.inventory = [staff];
    await expect(bot.travelTo(zanarisBank)).resolves.toMatchObject({ success: false, reason: 'no_path' });
    expect(state.player).toMatchObject({ worldX: start.x, worldZ: start.z });
}, 18_000);

test('travel abandons the shed approach when the walker opens the door and the teleport lands', async () => {
    const { sdk, state, move } = travelFixture({ x: 3219, z: 3218, level: 0 });
    const bot = new BotActions(sdk);
    bot.dismissBlockingUI = async () => {};
    state.equipment = [staff];
    const door = { id: 2406, level: 0, x: 3202, z: 3169, reachable: true, distance: 12,
        optionsWithIndex: [{ opIndex: 1, text: 'Open' }] } as BotWorldState['nearbyLocs'][number];
    state.nearbyLocs = [door];
    const listeners = new Set<(snapshot: BotWorldState) => void>();
    let doorOpens = 0;
    const groundTargetsAfterLanding: { x: number; z: number }[] = [];
    const noteGroundTarget = (x: number, z: number) => {
        if (state.player!.worldZ >= 6400 && z < 4000) groundTargetsAfterLanding.push({ x, z });
    };
    Object.assign(sdk, {
        getStateAge: () => 0,
        getNearbyLocs: () => state.nearbyLocs,
        onStateUpdate(listener: (snapshot: BotWorldState) => void) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        async sendFindPath(x: number, z: number) {
            noteGroundTarget(x, z);
            return { success: true, reachedDestination: true, waypoints: [{ x, z, level: 0 }],
                doors: x === 3201 && z === 3169 ? [door] : [] };
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect([x, z, id, op]).toEqual([3202, 3169, 2406, 1]);
            doorOpens++;
            state.nearbyLocs = [];
            setTimeout(() => {
                move({ x: 3220, z: 9592, level: 0 });
                for (const listener of listeners) listener(state);
            }, 5);
            return { success: true, message: 'Opened.' };
        },
        waitForTicks: () => executionWait<void>(resolve => {
            const timer = setTimeout(resolve, 30);
            return () => clearTimeout(timer);
        }),
    });
    const { helpers } = bot as unknown as { helpers: {
        walkStepToward: (x: number, z: number) => Promise<{ status: string; pos: { x: number; z: number } }>;
    } };
    helpers.walkStepToward = async (x, z) => {
        noteGroundTarget(x, z);
        move({ x, z, level: 0 });
        return { status: 'arrived', pos: { x, z } };
    };
    const diagnostics: string[] = [];
    await expect(bot.travelTo(zanarisBank, { report: message => diagnostics.push(message) })).resolves.toMatchObject({ success: true });
    expect(doorOpens).toBe(1);
    expect(groundTargetsAfterLanding).toEqual([]);
    expect(listeners.size).toBe(0);
    expect(state.player).toMatchObject({ worldX: 3152, worldZ: 9578, level: 0 });
    expect(diagnostics).toContain('Landed at (3220, 9592) on floor 0 while approaching the transition. Replanning from the landing.');
}, 20_000);

test.each(['walkTo', 'travelTo'] as const)('%s climbs the Zanaris entrance ladder to the shed', async method => {
    const entry = { x: 3220, z: 9592, level: 0 };
    const shed = { x: 3201, z: 3169, level: 0 };
    const { sdk, bot, state, move } = travelFixture(entry);
    const interactions: number[][] = [];
    Object.assign(bot, { async _walkToRoute(x: number, z: number, tolerance: number, level: number) {
        expect(tolerance).toBe(0);
        expect((state.player!.worldZ >= 6400)).toBe(z >= 6400);
        move({ x, z, level });
        return { success: true, message: 'Arrived.' };
    } });
    Object.assign(sdk, {
        async scanNearbyLocs() {
            return [{ id: 1755, level: 0, x: 3222, z: 9588, reachable: true,
                optionsWithIndex: [{ opIndex: 1, text: 'Climb-up' }] }];
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect([state.player?.worldX, state.player?.worldZ]).toEqual([3222, 9589]);
            interactions.push([x, z, id, op]);
            move(shed);
            return { success: true, message: 'Climbed.' };
        },
    });
    const result = method === 'walkTo' ? await bot.walkTo(shed.x, shed.z, 0) : await bot.travelTo(shed);
    expect(result).toMatchObject({ success: true });
    expect(interactions).toEqual([[3222, 9588, 1755, 1]]);
    expect(state.player).toMatchObject({ worldX: shed.x, worldZ: shed.z, level: 0 });
});

test('a spellbook teleport confirms a scattered landing and returns its position for replanning', async () => {
    const { sdk, state, move, walk } = travelFixture();
    state.skills = [{ name: 'Magic', level: 25, baseLevel: 25, experience: 0 }];
    state.inventory = [554, 556, 563].map((id, slot) => ({ ...staff, id, slot, count: id === 556 ? 3 : 1 }));
    const planned = { x: 3212, z: 3424, level: 0 };
    const observed = { ...planned, x: planned.x + 3 };
    Object.assign(sdk, { async sendClickComponent(id: number) {
        expect(id).toBe(1164);
        move(observed);
        return { success: true, message: 'Cast.' };
    } });
    const legs: Leg[] = [{ waypoints: [start], teleport: { id: 'varrock', label: 'Varrock teleport', kind: 'spell',
        dest: planned, scatter: 2, spellCom: 1164 } }];
    await expect(executeToolkitRoute(sdk, state.player!, legs, zanarisBank, 0, walk))
        .resolves.toMatchObject({ success: true, reason: 'replan_landing' });
    expect(state.player).toMatchObject({ worldX: observed.x, worldZ: observed.z, level: observed.level });
});

test.each([
    [2465, 3501, 3, 'exact'],
    [2464, 3501, 3, 'replan_landing'],
    [2466, 3502, 3, 'replan_landing'],
    [2463, 3501, 3, 'unconfirmed_transition'],
    [2464, 3501, 2, 'unconfirmed_transition'],
] as const)('Gnome glider arrival at (%i, %i) on floor %i gives %s', async (x, z, level, expected) => {
    const portal = allTransports().find(t => t.id === 'glider-karhewo-taquirpriw')!;
    const { sdk, state, move, walk } = travelFixture(portal);
    state.questJournal = { 7361: 'complete' };
    state.nearbyNpcs = [{ id: 170, index: 260,
        optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] } as BotWorldState['nearbyNpcs'][number]];
    const clicks: number[] = [];
    Object.assign(sdk, {
        async sendInteractNpc() {
            Object.assign(state.interface, { isOpen: true, interfaceId: 802 });
            return { success: true };
        },
        async sendClickComponent(id: number) {
            clicks.push(id);
            state.interface.isOpen = false;
            move({ x, z, level });
            return { success: true };
        },
    });
    const result = await executeToolkitRoute(sdk, state.player!, [{ waypoints: [portal], portal }], portal.dest, 0, walk);
    expect(clicks).toEqual([825]);
    expect(result.success).toBe(expected !== 'unconfirmed_transition');
    if (expected === 'exact') expect(result.reason).toBeUndefined();
    else expect(result.reason).toBe(expected);
    expect(state.player).toMatchObject({ worldX: x, worldZ: z, level });
});

test.each([
    ['ship-brimhaven-ardougne', 380, 'Can I journey on this ship?'],
    ['cart-brimhaven-shilo', 510, "Yes please, I'd like to go to Shilo Village."],
] as const)('%s waits for the next dialogue page after dispatching Continue', async (id, npc, choice) => {
    const portal = allTransports().find(t => t.id === id)!;
    const { sdk, state, move, walk } = travelFixture(portal);
    state.questJournal = { 7376: 'complete' };
    state.inventory = [{ ...staff, id: 995, name: 'Coins', count: 30 }];
    state.nearbyNpcs = [{ id: npc, index: 42, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] } as BotWorldState['nearbyNpcs'][number]];
    const clicks: string[] = [];
    Object.assign(sdk, {
        async sendInteractNpc() {
            state.dialog = { isOpen: true, isWaiting: false, pageId: 'greeting',
                options: [{ index: 1, text: 'Click here to continue' }] };
            return { success: true };
        },
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            if (!ready(state) && state.dialog.isWaiting) {
                state.dialog = { isOpen: true, isWaiting: false, pageId: 'journey',
                    options: [{ index: 1, text: choice }] };
            }
            if (!ready(state)) throw new Error('waitForCondition timed out');
            return state;
        },
        async sendClickDialog(option: number) {
            clicks.push(state.dialog.pageId + ':' + option);
            if (state.dialog.isWaiting) return { success: false, reason: 'client_rejected' };
            if (state.dialog.pageId === 'greeting') {
                state.dialog = { ...state.dialog, pageId: 'greeting-pending', isWaiting: true };
            } else {
                move(portal.dest);
            }
            return { success: true };
        },
    });
    const legs: Leg[] = [{ waypoints: [portal], portal }];
    await expect(executeToolkitRoute(sdk, state.player!, legs, portal.dest, 0, walk)).resolves.toMatchObject({ success: true });
    expect(clicks).toEqual(['greeting:1', 'journey:1']);
});

test('leave the Haunted Mine with a pickaxe via Mort Myre and the Paterdomus trapdoor', async () => {
    const mine = { x: 2792, z: 4597, level: 0 };
    const bank = { x: 2725, z: 3493, level: 0 };
    const legs = planMultiLevel(mine, bank, { graph: 'v3', maxPortals: 6, maxMs: 8000,
        transports: { quests: ['priestperil'], questsStarted: ['druidspirit'] } })!;
    expect(legs.flatMap(leg => leg.portal?.locId ?? [])).toEqual([4923, 3507, 3432, 1755]);
    const { sdk, state, walk, move } = travelFixture(mine);
    const pick = { ...staff, id: 1267, name: 'Iron pickaxe' };
    state.inventory = [pick];
    state.questJournal = { 8115: 'complete', 8137: 'in-progress' };
    const at = (x: number, z: number, id: number, text: string) => ({
        x, z, id, level: 0, reachable: true, optionsWithIndex: [{ opIndex: 1, text }],
    } as BotWorldState['nearbyLocs'][number]);
    // m43_71, m53_54 and m53_154. The first trapdoor operation only opens it.
    const actions: number[] = [];
    const steps = [
        [at(2790, 4589, 4923, 'Walk-up'), 3454, 3242],
        [at(3443, 3458, 3507, 'Open'), 3443, 3458],
        [at(3422, 3485, 3432, 'Open')],
        [at(3422, 3485, 3433, 'Climb-down'), 3440, 9887],
        [at(3405, 9907, 1755, 'Climb-up'), 3405, 3506],
    ] as const;
    state.nearbyLocs = [steps[0][0]];
    Object.assign(sdk, {
        scanNearbyLocs: async () => state.nearbyLocs,
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            const [loc, endX, endZ] = steps[actions.length]!;
            expect([x, z, id, op]).toEqual([loc.x, loc.z, loc.id, 1]);
            if (id === 3507) expect(state.player).toMatchObject({ worldX: 3443, worldZ: 3457 });
            actions.push(id);
            if (endX !== undefined && endZ !== undefined) move({ x: endX, z: endZ, level: 0 });
            state.nearbyLocs = steps[actions.length] ? [steps[actions.length]![0]] : [];
            return { success: true };
        },
    });
    await expect(executeToolkitRoute(sdk, state.player!, legs, bank, 0, walk)).resolves.toMatchObject({ success: true });
    expect(actions).toEqual([4923, 3507, 3432, 3433, 1755]);
    expect(state.player).toMatchObject({ worldX: bank.x, worldZ: bank.z, level: 0 });
    expect(state.inventory).toEqual([pick]);
}, 20_000);

for (const direction of ['in', 'out']) {
    test('do not reopen the Mort Myre gate after walking ' + direction + ' during the approach', async () => {
        const portal = allTransports().find(p => p.id === 'mortmyre-gate-' + direction)!;
        expect([portal.x, portal.z, portal.locId]).toEqual([3443, 3458, 3507]);
        const from = { x: 3443, z: direction === 'in' ? 3460 : 3455, level: 0 };
        const { sdk, state, move } = travelFixture(from);
        state.questJournal = { 8137: 'in-progress' };
        const listeners = new Set<(s: BotWorldState) => void>();
        let walks = 0;
        Object.assign(sdk, {
            onStateUpdate(fn: (s: BotWorldState) => void) {
                listeners.add(fn);
                return () => listeners.delete(fn);
            },
            sendInteractLoc() { throw new Error('Reopened the gate'); },
        });
        const walk = async () => {
            walks++;
            move(portal.dest);
            listeners.forEach(fn => fn(state));
            return { success: false, message: 'Missed the approach tile' };
        };
        const legs = [{ portal, waypoints: [from, portal.stand!] }];
        await expect(executeToolkitRoute(sdk, state.player!, legs, portal.dest, 0, walk))
            .resolves.toMatchObject({ success: true, reason: 'replan_landing' });
        expect(walks).toBe(1);
        expect(listeners.size).toBe(0);
    });
}

test('Mort Myre still refuses an unstarted Nature Spirit at the exact approach', async () => {
    const portal = allTransports().find(p => p.id === 'mortmyre-gate-out')!;
    const from = { x: 3443, z: 3457, level: 0 };
    const { sdk, state, walk } = travelFixture(from);
    state.questJournal = { 8137: 'not-started' };
    Object.assign(sdk, { scanNearbyLocs() { throw new Error('Attempted to open the gate'); } });
    await expect(executeToolkitRoute(sdk, state.player!, [{ portal, waypoints: [from] }], portal.dest, 0, walk))
        .resolves.toMatchObject({ success: false, reason: 'portal_unavailable' });
});
