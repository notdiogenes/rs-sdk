import { expect, test } from 'bun:test';
import { BotActions } from '../sdk/actions';
import { fishingGuildCrossing } from '../sdk/fishing-guild';
import { BotSDK } from '../sdk/index';
import { findLongPath } from '../sdk/pathfinding';
import type { BotWorldState } from '../sdk/types';
import { bankLocations, fishingGuildBank } from './bank-locations';
import { openNearestQuestBank } from './tasks/quests/shared';

// Actual collision paths from Glarial's tomb. A generic movement acknowledgement
// cannot prove entry, so only the dedicated door interaction changes sides.
function tombWalk(mode: 'pass' | 'blocked' | 'death') {
    const sdk = new BotSDK({ botUsername: 'guild-bank-test' });
    const bot = new BotActions(sdk);
    const state = {
        inGame: true, tick: 1, player: { worldX: 2557, worldZ: 3444, level: 0, lifeId: 1 },
        skills: [{ name: 'Fishing', level: 99 }], bank: { isOpen: false }, dialog: { isOpen: false },
        inventory: [], equipment: [],
    } as unknown as BotWorldState;
    const gateSides: number[] = [];
    const position = () => ({ x: state.player!.worldX, z: state.player!.worldZ });
    function move(x: number, z: number) {
        if (fishingGuildCrossing(position(), { x, z })) throw new Error('Walk through closed guild entrance');
        Object.assign(state.player!, { worldX: x, worldZ: z });
    }
    Object.assign(sdk, {
        getState: () => state, getStateAge: () => 0, isBankOpen: () => state.bank.isOpen,
        sendFindPath: async (x: number, z: number) => ({ success: true, reachedDestination: true,
            waypoints: findLongPath(0, position().x, position().z, x, z, 500) }),
        scanNearbyLocs: async () => [{ x: 2611, z: 3394, id: 2025, level: 0 }],
        async sendWalk(x: number, z: number) { move(x, z); return { success: true }; },
        async sendInteractLoc(x: number, z: number, id: number, option: number) {
            expect([x, z, id, option]).toEqual([2611, 3394, 2025, 1]);
            expect(position().x).toBe(2611);
            gateSides.push(position().z);
            if (mode === 'pass') state.player!.worldZ = position().z === 3393 ? 3394 : 3393;
            if (mode === 'death') state.player!.isDead = true;
            return { success: true };
        },
        waitForTicks: async () => state,
        waitForCondition: async (predicate: (s: BotWorldState) => boolean) => {
            if (!predicate(state)) throw new Error('waitForCondition timed out');
            return state;
        },
    });
    bot.dismissBlockingUI = async () => {};
    Object.assign(bot, {
        async openBank() {
            const { x, z } = position();
            state.bank.isOpen = [fishingGuildBank, bankLocations.seers].some(bank => bank.x === x && bank.z === z);
            return { success: state.bank.isOpen, message: 'Checked bank' };
        },
    });
    const { helpers } = bot as unknown as { helpers: object };
    Object.assign(helpers, {
        async walkStepToward(x: number, z: number) {
            move(x, z);
            return { status: 'arrived', pos: position() };
        },
    });
    return { sdk, bot, state, position, gateSides };
}

test('Waterfall bank route confirms guild entry and exit before resuming its original destination', async () => {
    const f = tombWalk('pass');
    await openNearestQuestBank(f);
    expect(f.gateSides).toEqual([3393]);
    expect(f.position()).toEqual({ x: fishingGuildBank.x, z: fishingGuildBank.z });
    f.state.bank.isOpen = false;
    const destination = { x: 2510, z: 3494, level: 0 };
    expect(await f.bot.travelTo(destination)).toMatchObject({ success: true });
    expect(f.position()).toEqual({ x: destination.x, z: destination.z });
    expect(f.gateSides).toEqual([3393, 3394]);
}, 15000);

test('acknowledged but ineffective door attempts fall back to Seers’ bank', async () => {
    const f = tombWalk('blocked');
    await openNearestQuestBank(f);
    expect(f.gateSides).toEqual(Array(5).fill(3393));
    expect(f.position()).toEqual({ x: bankLocations.seers.x, z: bankLocations.seers.z });
}, 15000);

test('death during the gate interaction stops the quest without entering a new bank route', async () => {
    const f = tombWalk('death');
    await expect(openNearestQuestBank(f)).rejects.toThrow('Player state changed');
    expect(f.gateSides).toEqual([3393]);
}, 15000);
