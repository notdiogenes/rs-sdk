import { describe, expect, test } from 'bun:test';
import type { NearbyNpc } from '../../../sdk/types';
import { journal, runRegicide, stageFromJournal } from './regicide';
import type { QuestContext } from './shared';
import { toolkitFight } from './toolkit-quest';

describe('Regicide journal recovery', () => {
    const tracker = 'The tracker didn\'t trust me and asked for some proof that I had been sent by Lord Iorwerth.';
    const pendant = 'Lord Iorwerth has given me his pendant as proof that I am not the intruder that the tracker believes me to be.';
    const tracks = 'I have found some tracks leading off into the undergrowth but I am unable to follow them.';
    const letter = 'Lord Iorwerth has given me a message to carry to King Lathas. He also mentioned a pass over the mountains.';

    test('the two pendant journal entries both resume the tracker handoff', () => {
        expect(stageFromJournal(tracker)).toBe(5);
        expect(stageFromJournal(pendant)).toBe(5);
    });

    test('the latest entry wins when earlier progress remains visible', () => {
        expect(stageFromJournal(`${tracker} ${tracks}`)).toBe(7);
        expect(stageFromJournal(`${tracker} ${tracks} ${letter}`)).toBe(13);
        expect(stageFromJournal(`${letter} When returning home I met an elf who showed me the truth of who's side I really was on.`)).toBe(14);
    });

    test('unexpected text fails before it can dispatch a stage', () => {
        expect(() => stageFromJournal('This is another quest journal.')).toThrow('Could not identify the Regicide journal stage');
    });
});

test('Regicide resumes the courier wait once after game ticks advance', async () => {
    const stalled = new Error('waitForTicks(5) safety timeout - no state updates received');
    const courierWaits: number[] = [];
    let state = {
        tick: 40, inGame: true,
        player: { worldX: 2615, worldZ: 3332, level: 0, lifeId: 1 },
        questJournal: { [journal]: 'not-started', 9927: 'complete' },
    };
    const ctx = {
        sdk: {
            getState: () => state,
            getDialog: () => null,
            getSkill: () => ({ baseLevel: 60 }),
            getInventory: () => [],
            waitForCondition: async (ready: (candidate: typeof state) => boolean) => {
                if (!ready(state)) state = { ...state, tick: 41 };
                expect(ready(state)).toBe(true);
                return state;
            },
            waitForTicks: async (ticks: number) => {
                if (ticks === 5) {
                    courierWaits.push(state.tick);
                    throw stalled;
                }
                expect(ticks).toBe(1);
                expect(state.tick).toBe(41);
                state = { ...state, tick: 42 };
                return state;
            },
        },
    } as unknown as QuestContext;

    await expect(runRegicide(ctx)).rejects.toBe(stalled);
    expect(courierWaits).toEqual([40, 42]);
});

test('Regicide closes the previous task’s bow menu before waiting for the courier', async () => {
    const reachedCourier = new Error('Reached the courier wait');
    const bowChoices = ['Make X', 'Make 10', 'Make 5', '\\n\\nYew Short Bow', 'Make X', 'Make 10', 'Make 5', '\n\nYew Long Bow'];
    const openDialog = { isOpen: true, options: bowChoices.map((text, index) => ({ index: index + 1, text })) };
    const state = {
        tick: 40, inGame: true,
        player: { worldX: 2615, worldZ: 3332, level: 0, lifeId: 1 },
        questJournal: { [journal]: 'not-started', 9927: 'complete' },
    };
    let dialog: typeof openDialog | null = openDialog;
    let closed = false;
    const ctx = { sdk: {
        getState: () => state,
        getDialog: () => dialog,
        getSkill: () => ({ baseLevel: 60 }),
        getInventory: () => [],
        sendCloseModal: async () => { closed = true; return { success: true, message: 'Closed modal' }; },
        waitForCondition: async (ready: (candidate: typeof state) => boolean) => {
            if (!ready(state)) {
                expect(closed).toBe(true);
                dialog = null;
                expect(ready(state)).toBe(true);
            }
            return state;
        },
        waitForTicks: async (ticks: number) => {
            expect(dialog).toBeNull();
            expect(ticks).toBe(5);
            throw reachedCourier;
        },
    } } as unknown as QuestContext;

    await expect(runRegicide(ctx)).rejects.toBe(reachedCourier);
    dialog = { isOpen: true, options: [{ index: 1, text: 'Choose the other quest branch' }] };
    closed = false;
    await expect(runRegicide(ctx)).rejects.toThrow('Unexpected quest choices');
    expect(closed).toBe(false);
});

test('the Tyras Guard health reserve retreats before another attack without food', async () => {
    const guard = { id: 1203, index: 10, name: 'Tyras guard', hp: 110 } as NearbyNpc;
    const ctx = { sdk: {
        getState: () => ({ player: { lifeId: 1, isDead: false, hp: 33, maxHp: 65 }, nearbyNpcs: [guard] }),
        findInventoryItem: () => null,
    }, bot: {} } as unknown as QuestContext;
    let retreated = false;
    await expect(toolkitFight(ctx, guard, undefined, { persistent: true, survival: {
        healAt: 49, retreatAt: 34, retreat: async () => { retreated = true; },
    } })).rejects.toThrow('Bring food before resuming');
    expect(retreated).toBe(true);
});
