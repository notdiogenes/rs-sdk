import { describe, expect, test } from 'bun:test';
import type { InventoryItem, NearbyNpc } from '../../../sdk/types';
import { journal, runRegicide, stageFromJournal } from './regicide';
import { packRegicideJourney } from './regicide-supplies';
import type { QuestContext } from './shared';
import { toolkitFight } from './toolkit-quest';
import { requireArdougneBankAccess } from './underground-pass-route';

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

test('Regicide packing banks clutter and verifies the transfer while keeping the travel kit', async () => {
    const carried = [
        [3206, 'King’s message'], [841, 'Shortbow'], [882, 'Bronze arrow', 15],
        [590, 'Tinderbox'], [952, 'Spade'], [1315, 'Mithril 2h sword'],
        ...Array.from({ length: 3 }, () => [954, 'Rope']),
        ...Array.from({ length: 3 }, () => [179, 'Antipoison(1)']),
        ...Array.from({ length: 4 }, () => [1759, 'Ball of wool']),
        ...Array.from({ length: 8 }, () => [2309, 'Bread']),
        [946, 'Knife'], [1515, 'Yew logs'], [1925, 'Bucket'], [995, 'Coins', 405],
    ].map(([id, name, count], slot) => ({ id, name, count: count ?? 1, slot, optionsWithIndex: [] })) as InventoryItem[];
    const travelKit = carried.slice(0, 24);
    const bank = new Map<number, number>([[995, 22]]);
    let isOpen = false;
    const ctx = {
        sdk: {
            getState: () => ({ player: { level: 0, worldX: 2615, worldZ: 3332 } }),
            getInventory: () => [...carried],
            getBankItems: () => [...bank].map(([id, count]) => ({ id, count })),
            isBankOpen: () => isOpen,
            waitForTicks: async () => {},
            waitForCondition: async (check: () => boolean) => check(),
        },
        bot: {
            openBank: async () => { isOpen = true; return { success: true }; },
            closeBank: async () => { isOpen = false; return { success: true }; },
            depositItem: async (item: InventoryItem, count: number) => {
                carried.splice(carried.indexOf(item), 1);
                bank.set(item.id, (bank.get(item.id) ?? 0) + count);
                return { success: true };
            },
        },
    } as unknown as QuestContext;

    expect(await packRegicideJourney(ctx, 1)).toEqual([{ id: 1925, count: 1 }]);
    expect(carried).toHaveLength(27);
    expect(await packRegicideJourney(ctx)).toEqual([
        { id: 946, count: 1 }, { id: 1515, count: 1 }, { id: 995, count: 405 },
    ]);
    expect(carried).toEqual(travelKit);
    expect(bank.get(995)).toBe(427);
    expect(isOpen).toBe(false);
    expect(await packRegicideJourney(ctx)).toEqual([]);
});

test('the bank access check distinguishes the enclosed booth tile from the public aisle', () => {
    const player = { level: 0, worldX: 2615, worldZ: 3330 };
    const ctx = { sdk: { getState: () => ({ player }) } } as unknown as QuestContext;
    expect(() => requireArdougneBankAccess(ctx)).toThrow('behind the Ardougne bank booths');
    player.worldZ = 3332;
    expect(() => requireArdougneBankAccess(ctx)).not.toThrow();
});

test('Regicide resumes the courier wait after fresh ticks with a bounded recovery budget', async () => {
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
                if (!ready(state)) state = { ...state, tick: state.tick + 1 };
                expect(ready(state)).toBe(true);
                return state;
            },
            waitForTicks: async (ticks: number) => {
                if (ticks === 5) {
                    courierWaits.push(state.tick);
                    throw stalled;
                }
                expect(ticks).toBe(1);
                expect(state.tick).toBe(courierWaits.at(-1)! + 1);
                state = { ...state, tick: state.tick + 1 };
                return state;
            },
        },
    } as unknown as QuestContext;

    await expect(runRegicide(ctx)).rejects.toBe(stalled);
    expect(courierWaits).toEqual([40, 42, 44, 46]);
});

test('the courier checkpoint requires the message even after the journal advances', async () => {
    const state = {
        tick: 40, inGame: true,
        player: { worldX: 2615, worldZ: 3332, level: 0, lifeId: 1 },
        questJournal: { [journal]: 'not-started', 9927: 'complete' },
    };
    const ctx = { sdk: {
        getState: () => state,
        getDialog: () => null,
        getSkill: () => ({ baseLevel: 60 }),
        getInventory: () => [],
        async waitForCondition(ready: (candidate: typeof state) => boolean) {
            if (ready(state)) return state;
            throw new Error('Observation timed out');
        },
        async waitForTicks(ticks: number) {
            expect(ticks).toBe(5);
            state.tick += ticks;
            state.questJournal[journal] = 'in-progress';
            return state;
        },
    } } as unknown as QuestContext;

    await expect(runRegicide(ctx)).rejects.toThrow('message was not observed in the backpack');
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
