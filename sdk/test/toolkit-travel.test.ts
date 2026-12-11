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
