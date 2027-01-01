import { expect, spyOn, test } from 'bun:test';
import { BotActions } from '../actions';
import { executionContext, executionWait } from '../execution-context';
import { BotSDK } from '../index';
import { executeToolkitRoute } from '../navgrid/travel-executor';
import * as planner from '../navgrid/planner-client';
import { teleportById } from '../navgrid/teleports';
import { allTransports, planMultiLevel, teleportLeg, type Leg } from '../navgrid/levels';
import type { BotWorldState } from '../types';

const start = { x: 3166, z: 3222, level: 0 };
const zanarisBank = { x: 2384, z: 4458, level: 0 };
const staff = { id: 772, name: 'Dramen staff', slot: 0, count: 1, optionsWithIndex: [] };

function travelFixture(at = start) {
    const sdk = new BotSDK({ botUsername: 'toolkit-route-test' });
    const state = {
        inGame: true, tick: 100, gameMessages: [], inventory: [], equipment: [], skills: [], nearbyNpcs: [], nearbyLocs: [],
        dialog: { isOpen: false, isWaiting: false, options: [] }, interface: { isOpen: false, interfaceId: 0, options: [] },
        player: { worldX: at.x, worldZ: at.z, level: at.level, spellbook: 'standard', lifeId: 1, isDead: false },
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

test('travel rejects a disallowed glory returned by the planner before rubbing it', async () => {
    const { sdk, bot, state } = travelFixture();
    state.inventory = [{ ...staff, id: 1712, name: 'Amulet of glory(4)' }, { ...staff, id: 995, count: 30 }];
    const glory = teleportById('glory-edgeville')!;
    const use = spyOn(sdk, 'sendUseItem').mockResolvedValue({ success: false, message: 'unexpected rub' });
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async (_from, _to, opts) => {
        expect(opts.teleports?.only).toEqual(['camelot']);
        return { id: 1, plan: [{ waypoints: [start], teleport: teleportLeg(glory) }] };
    });
    try {
        const result = await bot.travelTo(glory.landing, { allowedTeleports: ['camelot'] });
        expect(search).toHaveBeenCalledTimes(1);
        expect(use).not.toHaveBeenCalled();
        expect(result.success).toBeTrue();
        expect(state.player).toMatchObject({ worldX: glory.landing.x, worldZ: glory.landing.z });
    } finally {
        search.mockRestore();
        use.mockRestore();
    }
});

test('an exhausted shortcut search retries with broader toolkit bounds and falls back to walking', async () => {
    const { bot, state } = travelFixture();
    state.inventory = [{ ...staff, id: 995, name: 'Coins', count: 10 }];
    const destination = { x: 2809, z: 3441, level: 0 };
    const budgets: Array<number | undefined> = [];
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async (_from, _to, opts) => {
        budgets.push(opts.maxMs);
        expect(opts.maxPortals).toBe(budgets.length === 1 ? 6 : 12);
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
        const diagnostics: string[] = [];
        await expect(fixture.bot.travelTo(fixture.destination, { report: message => diagnostics.push(message) }))
            .resolves.toMatchObject({ success: false, reason: 'no_path' });
        expect(search).toHaveBeenCalledTimes(3); // original plan, then normal and broad replanning
        expect(fixture.walks).toEqual([]);
        expect(fixture.dispatched).toEqual([]);
        expect(diagnostics.some(m => m.includes('Planning: toolkit search (6 transitions) found no route'))).toBe(true);
        expect(diagnostics.some(m => m.includes('Planning: toolkit search (12 transitions) found no route; no legs of this search were executed'))).toBe(true);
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
    fixture.state.nearbyNpcs = [{ id: 380, index: 42, x: 3209, z: 3220,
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
}, 30_000);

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
            move({ x: 2452, z: 4472, level: 0 });
            return { success: true, message: 'Opened.' };
        },
    });
    const diagnostics: string[] = [];
    await expect(bot.travelTo(zanarisBank, { report: m => diagnostics.push(m) })).resolves.toMatchObject({ success: true });
    expect(opened).toEqual([[3202, 3169, 2406, 1]]);
    expect(state.player).toMatchObject({ worldX: 2384, worldZ: 4458, level: 0 });
    expect(diagnostics).toContain('Landed at (2452, 4472) on floor 0.');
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
                move({ x: 2452, z: 4472, level: 0 });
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
    expect(state.player).toMatchObject({ worldX: 2384, worldZ: 4458, level: 0 });
    expect(diagnostics).toContain('Landed at (2452, 4472) on floor 0 while approaching the transition. Replanning from the landing.');
}, 20_000);

test.each(['walkTo', 'travelTo'] as const)('%s climbs the Zanaris entrance ladder to the shed', async method => {
    const entry = { x: 2452, z: 4472, level: 0 };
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
            return [{ id: 1755, level: 0, x: 2454, z: 4468, reachable: true,
                optionsWithIndex: [{ opIndex: 1, text: 'Climb-up' }] }];
        },
        async sendInteractLoc(x: number, z: number, id: number, op: number) {
            expect([state.player?.worldX, state.player?.worldZ]).toEqual([2454, 4469]);
            interactions.push([x, z, id, op]);
            move(shed);
            return { success: true, message: 'Climbed.' };
        },
    });
    const result = method === 'walkTo' ? await bot.walkTo(shed.x, shed.z, 0) : await bot.travelTo(shed);
    expect(result).toMatchObject({ success: true });
    expect(interactions).toEqual([[2454, 4468, 1755, 1]]);
    expect(state.player).toMatchObject({ worldX: shed.x, worldZ: shed.z, level: 0 });
});

const westBank = { x: 3185, z: 3436, level: 0 };
const camelot = teleportLeg(teleportById('camelot')!);
const refusal = "You need to be on a members' server to use this spell.";
function castFixture() {
    const f = travelFixture(westBank);
    const { state, sdk } = f;
    state.revision = 200;
    state.skills = [{ name: 'Magic', level: 99, baseLevel: 99, experience: 13034431 }];
    state.inventory = [
        { ...staff, id: 556, name: 'Air rune', count: 17 },
        { ...staff, id: 563, name: 'Law rune', count: 19, slot: 1 },
    ];
    const clicks: number[] = [];
    const message = (type = 0) => state.gameMessages.push({ type, tick: state.tick, observationId: state.revision,
        text: refusal, sender: '', fromSelf: false });
    message(); // A previous cast's refusal is still in history.
    const frames: (() => void)[] = [];
    Object.assign(sdk, {
        async sendClickComponent(id: number) {
            clicks.push(id);
            return { success: true, message: 'Dispatched' };
        },
        async waitForCondition(ready: (s: BotWorldState) => boolean) {
            while (!ready(state)) {
                const next = frames.shift();
                if (!next) throw new Error('waitForCondition timed out');
                state.revision!++;
                next();
            }
            return state;
        },
    });
    const cast = () => executeToolkitRoute(sdk, { lifeId: state.player!.lifeId }, [{ waypoints: [westBank], teleport: camelot }],
        camelot.dest, 0, f.walk);
    return { ...f, frames, message, clicks, cast };
}

test.each(['ancient', undefined] as const)('a planned Camelot cast is skipped with spellbook %s', async spellbook => {
    const { state, cast, clicks } = castFixture();
    state.player!.spellbook = spellbook;
    await expect(cast()).resolves.toMatchObject({ success: false, reason: 'replan_teleport' });
    expect(clicks).toEqual([]);
});

test.each(['planning', 'dispatch'] as const)('Ardougne travel continues on foot when the book changes at %s', async stage => {
    const { bot, sdk, state } = travelFixture(westBank);
    const ardougne = teleportLeg(teleportById('ardougne')!);
    state.skills = [{ name: 'Magic', level: 51, baseLevel: 51, experience: 0 }];
    state.questJournal = { 7372: 'complete' };
    state.inventory = [555, 563].map((id, slot) => ({ ...staff, id, slot, count: 2 }));
    const click = spyOn(sdk, 'sendClickComponent');
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async from => {
        if (stage === 'planning') state.player!.spellbook = 'ancient';
        // The SDK validates against its own latest frame even if the executor read an earlier one.
        Object.assign(sdk, { state: { ...state, player: { ...state.player, spellbook: 'ancient' } } });
        return { id: 1, plan: [{ waypoints: [from], teleport: ardougne }] };
    });
    try {
        const result = await bot.travelTo(ardougne.dest, { allowedTeleports: ['ardougne'] });
        expect(result.success).toBe(true);
        expect(search).toHaveBeenCalledTimes(1);
        expect(click).toHaveBeenCalledTimes(stage === 'planning' ? 0 : 1);
        if (stage === 'dispatch') expect(click).toHaveBeenCalledWith(1540);
        expect(state.player).toMatchObject({ worldX: ardougne.dest.x, worldZ: ardougne.dest.z });
    } finally { search.mockRestore(); click.mockRestore(); }
});

test('Camelot waits through rune use and animation, ignores stale messages and chat, and confirms scatter', async () => {
    const { frames, message, state, move, cast, clicks } = castFixture();
    frames.push(() => { state.tick++; message(2); }, () => {
        state.tick++;
        state.inventory[0]!.count -= 5;
        state.inventory[1]!.count--;
        state.skills[0]!.experience += 55;
        state.player!.animId = 714;
    }, () => { state.tick += 3; move({ ...camelot.dest, x: 2756 }); });
    await expect(cast()).resolves.toMatchObject({ success: true, reason: 'replan_landing' });
    expect(clicks).toEqual([1174]);
    expect(frames).toHaveLength(0);
});

test('a fresh spell refusal is reported even in a second publication of the same tick', async () => {
    const { frames, cast, clicks, message } = castFixture();
    frames.push(() => { message(); }, () => { throw new Error('ignored refusal'); });
    const result = await cast();
    expect(result.reason).toBe('replan_teleport');
    expect(result.message).toContain(refusal);
    expect(clicks).toEqual([1174]);
});

test.each([false, true])('surface spell refusal respects fallbackWithoutTeleports=%s', async fallbackWithoutTeleports => {
    const { bot, frames, clicks, message, state } = castFixture();
    frames.push(() => { message(); });
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async (from, to, opts) => {
        if (!opts.teleports?.only) return { id: 1, plan: [{ waypoints: [from], teleport: camelot }] };
        expect(opts.teleports.only).toEqual([]);
        return { id: 2, plan: [{ waypoints: [from, to] }] };
    });
    try {
        const result = await bot.travelTo(camelot.dest, { fallbackWithoutTeleports });
        expect(result.success).toBe(fallbackWithoutTeleports);
        expect(search).toHaveBeenCalledTimes(1);
        expect(clicks).toEqual([1174]);
        const end = fallbackWithoutTeleports ? camelot.dest : westBank;
        expect(state.player).toMatchObject({ worldX: end.x, worldZ: end.z, level: end.level });
    } finally { search.mockRestore(); }
});

test('cancelling an in-flight Camelot cast cancels the observation without starting recovery', async () => {
    const { cast, sdk, clicks } = castFixture();
    const controller = new AbortController();
    Object.assign(sdk, { waitForCondition: BotSDK.prototype.waitForCondition });
    const pending = executionContext.run({ signal: controller.signal }, cast);
    await Bun.sleep(1);
    controller.abort(new Error('Cancel travel'));
    await expect(pending).rejects.toThrow('Cancel travel');
    expect(clicks).toEqual([1174]);
});

test.each(['spent', 'animation', 'stale', 'frozen', 'dead', 'respawn', 'moved', 'modal'] as const)(
    'an uncertain Camelot outcome (%s) stops instead of issuing another action', async mode => {
        const { frames, cast, state, clicks, sdk } = castFixture();
        frames.push(() => {
            if (mode !== 'stale') state.tick += 20;
            if (mode === 'frozen') Object.assign(sdk, { getStateAge: () => 9000 });
            if (mode === 'spent') state.inventory[1]!.count--;
            if (mode === 'animation') state.player!.animId = 714;
            if (mode === 'dead') state.player!.isDead = true;
            if (mode === 'respawn') state.player!.lifeId++;
            if (mode === 'moved') state.player!.worldX++;
            if (mode === 'modal') state.interface.isOpen = true;
        });
        const result = await cast();
        expect(result).toMatchObject({ success: false, reason: 'unconfirmed_transition' });
        if (mode === 'spent') expect(result.message).toContain('19 → 18');
        expect(clicks).toEqual([1174]);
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
    state.nearbyNpcs = [{ id: npc, index: 42, x: npc === 380 ? 2772 : 2779, z: npc === 380 ? 3231 : 3211, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] } as BotWorldState['nearbyNpcs'][number]];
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

for (const mode of ['incomplete', 'direct', 'stale', 'menu'] as const) {
    test('holy barrier admission guard: ' + mode, async () => {
        const portal = allTransports().find(p => p.id === 'morytania-holy-barrier')!;
        const from = { x: 3440, z: 9887, level: 0 };
        const { sdk, state, move, walk } = travelFixture(from);
        state.questJournal = { 8115: mode === 'incomplete' ? 'in-progress' : 'complete' };
        state.revision = 20;
        state.recentDialogs = [{ tick: 90, interfaceId: 1, observationId: 19, text: ['speak to me first'] }];
        let probes = 0;
        Object.assign(sdk, {
            async scanNearbyLocs() {
                return [{ ...portal, id: portal.locId, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Pass-through' }] }];
            },
            async sendInteractLoc() {
                probes++;
                if (mode === 'direct') move(portal.dest);
                else state.dialog = { isOpen: true, isWaiting: false, pageId: 'new',
                    options: [{ index: 1, text: mode === 'menu' ? 'Start another quest' : 'Click here to continue' }] };
                return { success: true, message: 'Sent' };
            },
            async sendClickDialog() {
                expect(mode).toBe('stale');
                state.dialog = { isOpen: false, isWaiting: false, options: [] };
                return { success: true, message: 'Closed' };
            },
            async sendInteractNpc() { throw Error('Unconfirmed refusal must never trigger a conversation'); },
        });
        const result = await executeToolkitRoute(sdk, state.player!, [{ portal, waypoints: [from] }], portal.dest, 0, walk);
        expect(probes).toBe(mode === 'incomplete' ? 0 : 1);
        expect(result.success).toBe(mode === 'direct');
        if (mode === 'menu') expect(result.reason).toBe('transport_dialogue_unconfirmed');
        if (mode === 'stale') expect(result.reason).toBe('unconfirmed_transition');
    });
}

const nomad = { x: 3378, z: 3266, level: 0 };
const southBank = { x: 2656, z: 3283, level: 0 };
const castleWars = teleportLeg(teleportById('dueling-castlewars')!);
function ringFixture() {
    const f = travelFixture(nomad);
    const { sdk, state, move } = f;
    state.inventory = [{ ...staff, slot: 4, id: 2560, name: 'Ring of dueling(4)' }];
    const open = () => {
        state.dialog = { isOpen: true, isWaiting: false, pageId: 'ring',
            options: ['Al Kharid Duel Arena.', 'Castle Wars Arena.', 'Nowhere.']
                .map((text, i) => ({ index: i + 1, text, componentId: 100 + i })) };
    };
    const rub = spyOn(sdk, 'sendUseItem').mockImplementation(async () => {
        open();
        return { success: true, message: 'Rubbed' };
    });
    const click = spyOn(sdk as unknown as { sendAction(action: unknown): Promise<{ success: boolean; message: string }> }, 'sendAction').mockImplementation(async action => {
        expect(action).toMatchObject({ type: 'clickDialogOption', optionIndex: 2, guard: { pageId: 'ring', componentId: 101 } });
        state.dialog.isOpen = false;
        move(castleWars.dest);
        return { success: true, message: 'Selected' };
    });
    Object.assign(sdk, { state, getStateAge: () => 50 });
    const execute = () => executeToolkitRoute(sdk, { lifeId: 1 }, [{ waypoints: [nomad], teleport: castleWars }],
        southBank, 4, f.walk);
    return { ...f, open, rub, click, execute };
}

test.each([true, false])('Castle Wars selects the actual ring choice once (already open: %s)', async existing => {
    const { open, execute, rub, click } = ringFixture();
    if (existing) open();
    expect((await execute()).success).toBe(true);
    expect(rub).toHaveBeenCalledTimes(existing ? 0 : 1);
    expect(click).toHaveBeenCalledTimes(1);
});

test('a failed ring with fresh stationary ticks walks directly before considering another shortcut', async () => {
    const { bot, rub, state, click } = ringFixture();
    rub.mockImplementation(async () => {
        state.tick += 30;
        return { success: true, message: 'Sent' };
    });
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async (from, to, opts) => {
        if (!opts.teleports?.only) return { id: 1, plan: [{ waypoints: [from], teleport: castleWars }] };
        expect(opts.teleports.only).toEqual([]);
        return { id: 2, plan: [{ waypoints: [from, to] }] };
    });
    try {
        expect((await bot.travelTo(southBank)).success).toBe(true);
        expect(search).toHaveBeenCalledTimes(1);
        expect(rub).toHaveBeenCalledTimes(1);
        expect(click).not.toHaveBeenCalled();
        expect(state.player).toMatchObject({ worldX: southBank.x, worldZ: southBank.z });
    } finally { search.mockRestore(); }
});

test.each(['quest', 'partial', 'waiting', 'stale', 'different jewellery'])('do not touch a %s menu on resume', async mode => {
    const { state, sdk, rub, click, open, execute } = ringFixture();
    open();
    if (mode === 'quest') state.dialog.options[0]!.text = 'Tell me about Castle Wars.';
    if (mode === 'partial') state.dialog.options.pop();
    if (mode === 'waiting') state.dialog.isWaiting = true;
    if (mode === 'stale') sdk.getStateAge = () => 3000;
    if (mode === 'different jewellery') state.dialog.options = [{ index: 1, text: 'Burthorpe Games Rooms.' }, { index: 2, text: 'Nowhere.' }];
    expect((await execute()).success).toBe(false);
    expect(rub).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
});

test.each(['stale', 'animation', 'charge', 'moved', 'life', 'no ticks', 'interface'])(
    'no walking fallback for an uncertain item teleport (%s)', async mode => {
        const { state, sdk, move, rub, execute } = ringFixture();
        rub.mockImplementation(async () => {
            if (mode !== 'no ticks') state.tick += 30;
            if (mode === 'stale') sdk.getStateAge = () => 3000;
            if (mode === 'animation') state.player!.animId = 714;
            if (mode === 'charge') state.inventory[0]!.id = 2562;
            if (mode === 'moved') move({ ...nomad, x: nomad.x + 1 });
            if (mode === 'life') state.player!.lifeId = 2;
            if (mode === 'interface') state.interface.isOpen = true;
            return { success: true, message: 'Sent' };
        });
        expect((await execute()).reason).toBe('unconfirmed_transition');
        expect(rub).toHaveBeenCalledTimes(1);
    });

test('a refused rub cannot loop even if the planner returns the same ring again', async () => {
    const { bot, rub, sdk } = ringFixture();
    Object.assign(bot, { _walkToRoute: async () => ({ success: false, reason: 'no_path', message: 'Blocked' }) });
    sdk.canRouteToTile = async () => false;
    rub.mockResolvedValue({ success: false, message: 'Rejected', phase: 'validation', reason: 'client_rejected' });
    const search = spyOn(planner, 'requestToolkitRoute').mockImplementation(async from =>
        ({ id: 1, plan: [{ waypoints: [from], teleport: castleWars }] }));
    try {
        expect((await bot.travelTo(southBank)).reason).toBe('portal_unavailable');
        expect(search).toHaveBeenCalledTimes(2);
        expect(search.mock.calls[1]![2].teleports?.only).toEqual([]);
        expect(rub).toHaveBeenCalledTimes(1);
    } finally { search.mockRestore(); }
});
