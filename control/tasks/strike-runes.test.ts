import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { nextStrikeStep } from '../../sdk/strike-runes';
import type { BankItem, BotWorldState, InventoryItem } from '../../sdk/types';
import type { ScriptContext } from '../../sdk/runner';
import * as mining from './mine-resources';
import * as craft from './craft-body-runes';
import * as quest from './quests/rune-mysteries';
import * as shared from './quests/shared';
import { createSupplyResolver } from './supply-requirements';

afterEach(() => mock.restore());

const stack = (id: number, count = 1) => ({ id, name: String(id), count, slot: 0, optionsWithIndex: [] });
function setup(level = 1) {
    const rc = { name: 'Runecraft', baseLevel: level, level, experience: 0 };
    const state = {
        inGame: true, player: { isDead: false, lifeId: 2 }, skills: [rc], inventory: [],
        bank: { isOpen: true, items: [] }, questJournal: { 7335: 'complete' },
    } as unknown as BotWorldState;
    const open = spyOn(shared, 'openNearestQuestBank').mockImplementation(async () => { state.bank.isOpen = true; });
    function move(from: BankItem[], to: BankItem[], id: number, n: number) {
        const source = from.find(i => i.id === id)!;
        const actual = n === -1 ? source.count : n;
        expect(source.count).toBeGreaterThanOrEqual(actual);
        source.count -= actual;
        if (!source.count) from.splice(from.indexOf(source), 1);
        const dest = to.find(i => i.id === id);
        if (dest) dest.count += actual;
        else to.push(stack(id, actual));
        return { success: true, message: 'OK' };
    }
    const ctx = {
        sdk: { getState: () => state, getStateAge: () => 0, getInventory: () => state.inventory,
            isBankOpen: () => state.bank.isOpen },
        bot: {
            closeBank: async () => { state.bank.isOpen = false; },
            withdrawItem: async ({ id }: InventoryItem, n: number) => move(state.bank.items, state.inventory, id, n),
            depositItem: async ({ id }: InventoryItem, n: number) => move(state.inventory, state.bank.items, id, n),
        },
    } as unknown as ScriptContext;
    return { ctx, state, rc, open, resolver: createSupplyResolver(ctx) };
}

test('use the current pair before inspecting unknown stock, then load partial stacks without producing more', async () => {
    const { state, open, resolver } = setup();
    state.bank.isOpen = false;
    state.inventory = [stack(556), stack(558)];
    await resolver.ensureStrikeRunes();
    expect(open).not.toHaveBeenCalled();
    state.inventory.pop();
    state.bank.items = [stack(558, 4)];
    expect(nextStrikeStep(state)).toEqual({ kind: 'inspect' });
    await resolver.ensureStrikeRunes();
    expect(state.inventory).toEqual([stack(556), stack(558, 4)]);
    expect(state.bank.isOpen).toBeFalse();
});

test('stock and base Runecraft determine the next altar, multiplier and mining target', () => {
    const { state, rc } = setup();
    state.bank.items = [stack(1438), stack(1448)];
    expect(nextStrikeStep(state)).toEqual({ kind: 'mine', target: 26 });
    state.bank.items.push(stack(1436, 2));
    expect(nextStrikeStep(state)).toEqual({ kind: 'craft', rune: 'air', essence: 1 });
    state.inventory = [stack(556, 10)];
    rc.level = 30;
    expect(nextStrikeStep(state)).toEqual({ kind: 'craft', rune: 'air', essence: 1 });
    rc.baseLevel = 28;
    expect(nextStrikeStep(state)).toEqual({ kind: 'craft', rune: 'mind', essence: 2 });
    state.bank.items.pop();
    expect(nextStrikeStep(state)).toEqual({ kind: 'mine', target: 4 });
    state.bank.items = [stack(1438), stack(1436, 20)];
    state.inventory = [stack(558, 3)];
    expect(nextStrikeStep(state)).toEqual({ kind: 'craft', rune: 'air', essence: 1 });
});

test('quest reward, mining, Air level gain and Mind production return a usable pair without a shop', async () => {
    const { state, rc, resolver } = setup();
    state.questJournal![7335] = 'not-started';
    state.bank.items = [stack(1448)];
    const calls: string[] = [];
    spyOn(quest, 'runeMysteries').mockImplementation(async () => {
        calls.push('quest');
        state.questJournal![7335] = 'complete';
        state.inventory.push(stack(1438));
    });
    spyOn(mining, 'mineResources').mockImplementation(async (_, task, target, _checkpoint, preference) => {
        calls.push('mine');
        expect([task, target, preference]).toEqual(['mine-essence-bank', 26, 'Automatic']);
        state.bank.items.push(stack(1436, 26));
    });
    spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, rune) => {
        calls.push(rune);
        expect(state.bank.isOpen).toBeFalse();
        const index = state.inventory.findIndex(i => i.id === 1436);
        const amount = state.inventory.splice(index, 1)[0]!.count;
        expect(amount).toBe(13);
        state.inventory.push(stack(rune === 'air' ? 556 : 558, amount));
        rc.baseLevel = 5;
    });
    await resolver.ensureStrikeRunes();
    expect(calls).toEqual(['quest', 'mine', 'air', 'mind']);
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556, 13), stack(558, 13)]));
});

test('Wizard rune fallbacks stay separate from the reusable Mind talisman goal', () => {
    const { state, rc } = setup(1);
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'air' });
    state.inventory.push(stack(556));
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'mind-talisman' });
    state.bank.items.push(stack(1448));
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'mind' });
    rc.baseLevel = 2;
    expect(nextStrikeStep(state)).toEqual({ kind: 'mine', target: 1 });
});

test('a dry Wizard streak and loose Mind runes cannot end the talisman hunt, then the altar reuses it', async () => {
    const { ctx, state, resolver } = setup(2);
    state.bank.items = [stack(556, 3), stack(1436, 6)];
    Object.assign(state.player!, { worldX: 3111, worldZ: 3166, level: 0, combat: { inCombat: false } });
    const go = spyOn(shared, 'travel').mockResolvedValue(undefined);
    let attacks = 0;
    const taken: number[] = [];
    const wizard = { name: 'Wizard', hp: 9, optionsWithIndex: [{ text: 'Attack' }] };
    const runes = { id: 558, name: 'Mind rune' };
    const talisman = { id: 1448, name: 'Mind talisman' };
    Object.assign(ctx.sdk, {
        getNearbyNpcs: () => [wizard],
        scanGroundItems: async () => attacks >= 40 ? [runes, talisman] : attacks ? [runes] : [],
        waitForCondition: async () => state,
        waitForTicks: async () => {},
    });
    Object.assign(ctx.bot, {
        walkTo: async () => ({ success: true }),
        attack: async () => {
            if (++attacks > 40) throw new Error('Missed the talisman');
            return { success: true };
        },
        pickupItem: async ({ id }: { id: number }) => {
            taken.push(id);
            state.inventory.push(stack(id));
            return { success: true };
        },
    });
    const altar = spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, kind) => {
        expect(state.bank.isOpen).toBeFalse();
        expect(kind).toBe('mind');
        expect(state.inventory).toEqual([stack(1448), stack(1436, 3)]);
        state.inventory = [stack(1448), stack(558, 3)];
    });
    await resolver.ensureStrikeRunes();
    expect(attacks).toBe(40);
    expect(taken).toEqual([1448]);
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556, 3), stack(558, 3)]));
    expect(state.bank.items).toEqual([stack(1436, 3)]);
    // Bank the reusable tool and spend the Mind stack before the next request.
    state.inventory = [stack(556, 3)];
    state.bank.items.push(stack(1448));
    await resolver.ensureStrikeRunes();
    expect(altar).toHaveBeenCalledTimes(2);
    expect(go).toHaveBeenCalledTimes(1);
});

test('a Wizard hunt cannot report success with only dropped runes or in a new life', async () => {
    const { state, resolver } = setup(2);
    state.bank.items = [stack(556), stack(1436)];
    spyOn(shared, 'travel').mockResolvedValue(undefined);
    const loot = spyOn(shared, 'lootFromNpc').mockImplementation(async (_, _item, _npc, _x, _z, _count, options) => {
        state.inventory.push(stack(558));
        expect(options?.stop?.()).toBeFalse();
    });
    await expect(resolver.ensureStrikeRunes()).rejects.toThrow('No verified Wizard drop');
    state.inventory = [];
    loot.mockImplementation(async () => {
        state.player!.lifeId++;
        state.inventory.push(stack(1448));
    });
    await expect(resolver.ensureStrikeRunes()).rejects.toThrow('same life');
});

test('banked essence permits crafting before the mine quest, a missing journal cannot start mining', async () => {
    const { state, resolver } = setup(2);
    state.questJournal = {};
    state.bank.items = [stack(556, 4), stack(1448), stack(1436, 3)];
    expect(nextStrikeStep(state)).toEqual({ kind: 'craft', rune: 'mind', essence: 3 });
    state.bank.items.pop();
    const mine = spyOn(mining, 'mineResources').mockResolvedValue(undefined);
    await expect(resolver.ensureStrikeRunes()).rejects.toThrow('Waiting for the journal');
    expect(mine).not.toHaveBeenCalled();
});

test('a changed life cannot continue from a rune mining checkpoint', async () => {
    const { state, resolver } = setup();
    state.bank.items = [stack(1438), stack(1448)];
    spyOn(mining, 'mineResources').mockImplementation(async () => { state.player!.lifeId++; });
    await expect(resolver.ensureStrikeRunes()).rejects.toThrow('same life');
});

test.each([false, true])('Mind entry handles a first-visit warning and stops on repetition (repeated %p)', async repeat => {
    const { state, rc, ctx } = setup(2);
    state.bank.isOpen = false;
    state.inventory = [stack(1448), stack(1436)];
    Object.assign(state.player!, { worldX: 2979, worldZ: 3513, level: 0 });
    const location = (id: number) => ({ id, x: 2981, z: 3513, optionsWithIndex: [{ opIndex: 1, text: 'Use' }] });
    Object.assign(state, { nearbyLocs: [2453, 2479, 2466].map(location), modalInterface: -1 });
    let entries = 0, closed = 0, crafts = 0;
    const ok = { success: true, message: 'sent' };
    Object.assign(ctx.bot, {
        dismissBlockingUI() {},
        useItemOnLoc() {
            if (++entries === 1 || repeat) state.modalInterface = 1908;
            else Object.assign(state.player!, { worldX: 2793, worldZ: 4829 });
            return ok;
        },
        interactLoc() {
            crafts++;
            rc.experience++;
            state.inventory = [stack(1448), stack(558)];
            return ok;
        },
    });
    Object.assign(ctx.sdk, {
        sendCloseModal() { closed++; state.modalInterface = -1; },
        waitForCondition(check: (s: BotWorldState) => boolean) { expect(check(state)).toBeTrue(); return state; },
        waitForTicks() {},
        async interactUntil(send: () => Promise<unknown>, effect: (s: BotWorldState) => boolean) {
            await send();
            expect(effect(state)).toBeTrue();
            return state;
        },
        sendInteractLoc() { Object.assign(state.player!, { worldX: 2980, worldZ: 3511 }); return ok; },
    });
    const batch = craft.craftRuneBatch(ctx, 'mind');
    if (repeat) await expect(batch).rejects.toThrow('Wilderness warning');
    else await batch;
    expect([entries, closed, crafts]).toEqual([2, 1, repeat ? 0 : 1]);
});

test.each([
    { x: 2841, z: 4830, portal: 2465, outside: [2983, 3288] },
    { x: 2793, z: 4829, portal: 2466, outside: [2980, 3511] },
])('resume from portal $portal with the finished runes and no duplicate work', async ({ x, z, portal, outside }) => {
    const { state, ctx, resolver, open } = setup(5);
    state.bank.isOpen = false;
    Object.assign(state.player!, { worldX: x, worldZ: z, level: 0 });
    state.inventory = [stack(556), stack(558)];
    Object.assign(state, { nearbyLocs: [{ id: portal, x, z, optionsWithIndex: [{ opIndex: 1, text: 'Use' }] }] });
    const exits: number[] = [];
    Object.assign(ctx.sdk, {
        async interactUntil(send: () => Promise<unknown>, effect: (s: BotWorldState) => boolean) {
            await send();
            expect(effect(state)).toBeTrue();
            return state;
        },
        sendInteractLoc(_x: number, _z: number, id: number) {
            exits.push(id);
            Object.assign(state.player!, { worldX: outside[0], worldZ: outside[1] });
            return { success: true };
        },
    });
    await resolver.ensureStrikeRunes();
    expect(exits).toEqual([portal]);
    expect(open).not.toHaveBeenCalled();
    expect(state.inventory).toEqual([stack(556), stack(558)]);
});
