import { expect, test } from 'bun:test';
import type { BotWorldState } from '../../../sdk/types';
import { collectRemains, dwarfCannonStage, fixCannon } from './dwarf-cannon';
import type { QuestContext } from './shared';

test.each([
    ['My first task is to fix the broken railings in the dwarves defensive perimeter.', 'railings'],
    ['I have repaired all the broken railings, I should report back to the Commander.', 'report-railings'],
    ['The Commander has asked me to check up on his guards at the watchtower to the South of his camp.', 'watchtower'],
    ['I went to the watchtower where I found some dwarf remains. I should take them back to the Commander.', 'watchtower'],
    ['I gave the remains to the Commander. He sent me to find the Goblin base.', 'enter-cave'],
    ["I found the Goblin's base. Next I need to find the Dwarf child.", 'rescue'],
    ['I have rescued the dwarf child and sent him back to the Commander. I need to speak to the Commander again.', 'report-rescue'],
    ['The Commander has asked me to fix the multicannon.', 'repair-cannon'],
    ["I've fixed the broken multicannon, I need to speak to the Commander again.", 'report-repair'],
    ['The Commander asked me to find Nulodion the Cannon Engineer, he needs to know what ammunition the multicannon fires.', 'get-ammo-notes'],
    ["I've spoken to Nulodion, He gave me an ammo mould and notes, I need to speak to the Commander again.", 'deliver-ammo-notes'],
] as const)('resumes from journal text %s', (text, stage) => {
    expect(dwarfCannonStage('in-progress', text)).toBe(stage);
});

test('starts and finishes from the quest list status alone', () => {
    expect(dwarfCannonStage('not-started')).toBe('start');
    expect(dwarfCannonStage('complete', 'The Commander has asked me to fix the multicannon.')).toBe('complete');
});

test('rejects missing or unidentified quest stages', () => {
    expect(() => dwarfCannonStage(undefined)).toThrow('Could not identify');
    expect(() => dwarfCannonStage('in-progress', 'I need to speak to the Commander again.')).toThrow('Could not identify');
});

function watchtower(appearances: number[], losses: number) {
    const pile = { id: 0, x: 2567, z: 3444, count: 1 };
    const state = {
        inGame: true, tick: 0, player: { worldX: 2567, worldZ: 3443, level: 2, lifeId: 1 }, inventory: [],
    } as unknown as BotWorldState;
    const pickups: number[] = [];
    const ctx = {
        sdk: {
            getState: () => state,
            getInventory: () => state.inventory,
            scanGroundItems: async () => appearances.includes(state.tick) ? [pile] : [],
            waitForTicks: async (ticks: number) => { state.tick += ticks; },
        },
        bot: {
            pickupItem: async () => {
                pickups.push(state.tick);
                if (pickups.length <= losses) return { success: false, reason: 'taken_by_other', message: 'Already taken' };
                state.inventory.push({ ...pile, slot: 0, name: 'Dwarf remains', optionsWithIndex: [] });
                return { success: true, message: 'Picked up Dwarf remains' };
            },
        },
    } as unknown as QuestContext;
    return { state, ctx, pickups };
}

test('a late contested pickup renews the wait through the following remains spawn', async () => {
    const { ctx, pickups } = watchtower([115, 215], 1);
    await collectRemains(ctx, 1);
    expect(pickups).toEqual([115, 215]);
});

test('repeated contested pickups cannot extend the watchtower wait indefinitely', async () => {
    const { state, ctx, pickups } = watchtower([115, 215, 315, 415], 4);
    await expect(collectRemains(ctx, 1)).rejects.toThrow('Dwarf remains did not become available');
    expect(pickups).toEqual([115, 215, 315]);
    expect(state.tick).toBe(360);
});

test('an inspection reported as rejected can retry one tick after the feedback', async () => {
    const closed = { isOpen: false, options: [] };
    let state = {
        inGame: true, tick: 0, player: { worldX: 2576, worldZ: 3462, level: 0, lifeId: 1 },
        inventory: [{ id: 1, count: 1 }], gameMessages: [], dialog: closed, opFeedback: { opRejectedCount: 7 },
    } as unknown as BotWorldState;
    const dispatches: number[] = [];
    const ctx = {
        sdk: {
            getState: () => state,
            getDialog: () => state.dialog,
            scanNearbyLocs: async () => [{ id: 5, x: 2577, z: 3461, level: 0, optionsWithIndex: [{ text: 'Inspect', opIndex: 1 }] }],
            sendInteractLoc: async () => {
                dispatches.push(state.tick);
                if (dispatches.length > 1) {
                    state = { ...state, dialog: { ...state.dialog, isOpen: true, text: 'The Cannon seems to be in working order' } };
                }
                return { success: true, message: 'Sent inspection' };
            },
            waitForCondition: async (predicate: (state: BotWorldState) => boolean) => {
                if (predicate(state)) return state;
                if (dispatches.length === 1 && state.tick === 0) {
                    state = { ...state, tick: 1, opFeedback: { ...state.opFeedback!, opRejectedCount: 8 } };
                    if (predicate(state)) return state;
                }
                throw new Error('waitForCondition timed out');
            },
            waitForTicks: async (ticks: number) => { state = { ...state, tick: state.tick + ticks }; },
            sendClickDialog: async () => {
                state = { ...state, dialog: { ...state.dialog, isOpen: false } };
                return { success: true };
            },
        },
        bot: { travelTo: async () => ({ success: true }), dismissBlockingUI: async () => {} },
    } as unknown as QuestContext;
    await fixCannon(ctx, 1);
    expect(dispatches).toEqual([0, 2]);
});
