import { expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { alKharidTollOnSegment } from '../al-kharid-toll';
import { BotSDK } from '../index';
import { findLongPath, getDoorAt, type DoorInfo } from '../pathfinding';
import type { BotWorldState, DialogState, NearbyLoc } from '../types';

const closed: DialogState = { isOpen: false, isWaiting: false, options: [] };
const narrate: DialogState = { isOpen: true, isWaiting: false, pageId: 'offer',
    options: [{ index: 1, text: 'Click here to continue' }] };
const choice: DialogState = { isOpen: true, isWaiting: false, pageId: 'choice', options: [
    { index: 1, text: "No thank you, I'll walk around." },
    { index: 2, text: 'Who does my money go to?' },
    { index: 3, text: 'Yes, ok.' },
] };

function atGate(coins: number, dialog = closed, free = false, east = false) {
    const sdk = new BotSDK({ botUsername: 'toll-test' });
    const state = {
        inGame: true, player: { worldX: east ? 3268 : 3267, worldZ: 3228, level: 0 },
        inventory: [{ id: 995, count: coins }], dialog, nearbyLocs: [3227, 3228].map((z, i) => ({
            id: 2882 + i, x: 3268, z, distance: 1, optionsWithIndex: [{ text: 'Open', opIndex: 1 }],
        } as NearbyLoc)),
    } as BotWorldState;
    const blocked: DoorInfo[] = [];
    const clicked: string[] = [];
    const walks: Array<{ x: number; z: number }> = [];
    let gateInteractions = 0;
    const success = { success: true, message: 'dispatched' };
    function cross() {
        state.player!.worldX = east ? 3267 : 3268;
        state.dialog = closed;
    }
    Object.assign(sdk, {
        getState: () => state,
        getStateAge: () => 0,
        getNearbyLocs: () => state.nearbyLocs,
        sendInteractLoc: async () => { gateInteractions++; state.dialog = narrate; return success; },
        clickDialogByText: async (pattern: RegExp) => {
            const option = state.dialog.options.find(option => pattern.test(option.text));
            if (!option) throw new Error('Choice missing from active page');
            clicked.push(option.text);
            if (state.dialog === narrate && !free) state.dialog = choice;
            else {
                if (state.dialog === choice) state.inventory[0]!.count -= 10;
                cross();
            }
            return success;
        },
        sendCloseModal: async () => { state.dialog = closed; return success; },
        waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
            if (!predicate(state)) throw new Error('waitForCondition timed out');
            return state;
        },
        isDoorTemporarilyBlocked: (_level: number, x: number, z: number) => blocked.some(door => door.x === x && door.z === z),
        sendBlockDoorTemporarily: async (level: number, x: number, z: number) => {
            const door = getDoorAt(level, x, z);
            if (door) blocked.push(door);
            return !!door;
        },
        sendFindPath: async (x: number, z: number) => ({ success: true, reachedDestination: true,
            waypoints: findLongPath(0, state.player!.worldX, state.player!.worldZ, x, z, 500, blocked) }),
    });
    const bot = new BotActions(sdk);
    const { helpers } = bot as unknown as { helpers: {
        walkStepToward: (x: number, z: number) => Promise<{ status: string; pos: { x: number; z: number } }>;
    } };
    helpers.walkStepToward = async (x: number, z: number) => {
        const from = { x: state.player!.worldX, z: state.player!.worldZ };
        if (state.dialog.isOpen || alKharidTollOnSegment(from, { x, z })) throw new Error('Walk dispatched through closed toll gate');
        walks.push({ x, z });
        state.player!.worldX = x;
        state.player!.worldZ = z;
        return { status: 'progress', pos: { x, z } };
    };
    return { bot, state, blocked, clicked, walks, interactions: () => gateInteractions };
}

test('walkTo pays the toll and replans from the east side after crossing', async () => {
    const trip = atGate(10);
    expect(await trip.bot.walkTo(3269, 3167, 0)).toMatchObject({ success: true });
    expect(trip.clicked).toEqual(['Click here to continue', 'Yes, ok.']);
    expect(trip.state.inventory[0]!.count).toBe(0);
    expect(trip.interactions()).toBe(1);
    expect(trip.walks.at(-1)).toEqual({ x: 3269, z: 3167 });
});

test('walkTo resumes an open toll choice and routes around both leaves without ten coins', async () => {
    const trip = atGate(9, choice);
    expect(await trip.bot.walkTo(3269, 3167, 0)).toMatchObject({ success: true });
    expect(trip.clicked).toEqual([]);
    expect(trip.interactions()).toBe(0);
    expect(trip.state.inventory[0]!.count).toBe(9);
    expect(trip.blocked.map(door => door.z)).toEqual([3227, 3228]);
    expect(trip.walks.some(point => point.z > 3300)).toBe(true);
});

test('travel uses the toll detour on a same-floor route when the player cannot pay', async () => {
    const trip = atGate(9, choice);
    expect(await trip.bot.travelTo({ x: 3269, z: 3167, level: 0 })).toMatchObject({ success: true });
    expect(trip.state.inventory[0]!.count).toBe(9);
    expect(trip.blocked.map(door => door.z)).toEqual([3227, 3228]);
    expect(trip.walks.some(point => point.z > 3300)).toBe(true);
});

test('walkTo recognizes a free crossing, including a route with no gate waypoint', async () => {
    const trip = atGate(0, closed, true, true);
    expect(await trip.bot.walkTo(3263, 3228, 0)).toMatchObject({ success: true });
    expect(trip.clicked).toEqual(['Click here to continue']);
    expect(trip.interactions()).toBe(1);
    expect(trip.blocked).toEqual([]);
});
