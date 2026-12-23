import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { camelotDemand, needsCamelotRestock, nextMagicStep, strikesLeft, windStrikeCasts, windStrikeCosts, windStrikeDemand } from '../../sdk/magic-training';
import { skillXpForLevel } from '../../sdk/production';
import { nextStrikeStep } from '../../sdk/strike-runes';
import type { BankItem, BotWorldState, InventoryItem } from '../../sdk/types';
import type { ScriptContext } from '../../sdk/runner';
import * as plateau from './quests/death-plateau';
import * as troll from './quests/troll-stronghold';
import * as agility from './train-agility-gnome';
import * as law from './craft-law-runes';
import * as mining from './mine-resources';
import * as craft from './craft-body-runes';
import * as quest from './quests/rune-mysteries';
import * as shops from './shop-supply';
import * as shared from './quests/shared';
import { createSupplyResolver } from './supply-requirements';
import { trainAdditionalSkill } from './training-supplies';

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

test('recover the Air talisman after Rune Mysteries even when only the Mind level gate needs Air', () => {
    const { state, rc } = setup(1);
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'air-talisman' });
    state.inventory.push(stack(556));
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'air-talisman' });
    rc.baseLevel = 2;
    expect(nextStrikeStep(state)).toEqual({ kind: 'drops', target: 'mind-talisman' });
    state.bank.items.push(stack(1448));
    expect(nextStrikeStep(state)).toEqual({ kind: 'mine', target: 1 });
});

test('Goblin replacement hands off to Air crafting without starting the completed quest again', async () => {
    const { state, resolver } = setup(1);
    state.bank.items = [stack(558), stack(1436)];
    spyOn(shared, 'travel').mockResolvedValue(undefined);
    spyOn(shared, 'lootFromNpc').mockImplementation(async (_, item, monster, _x, _z, _count, options) => {
        expect(monster.test('Goblin')).toBeTrue();
        expect(item.test('Air talisman')).toBeTrue();
        expect(options?.itemId).toBe(1438);
        state.inventory.push(stack(1438));
    });
    spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, kind) => {
        expect(kind).toBe('air');
        expect(state.inventory).toEqual([stack(1438), stack(1436)]);
        state.inventory = [stack(1438), stack(556)];
    });
    await resolver.ensureStrikeRunes();
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556), stack(558)]));
});

test('a 40-fight Wizard hunt collects partial Mind drops, credits them toward the forecast and reuses the talisman', async () => {
    const { ctx, state, resolver } = setup(2);
    state.skills.push({ name: 'Magic', level: 1, baseLevel: 1, experience: 0 });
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
        scanGroundItems: async () => attacks >= 40 ? [talisman] : attacks && !taken.length ? [runes] : [],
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
    const loads: number[] = [];
    const altar = spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, kind) => {
        expect(state.bank.isOpen).toBeFalse();
        expect(kind).toBe('mind');
        const amount = state.inventory.find(i => i.id === 1436)!.count;
        loads.push(amount);
        expect(state.inventory).toEqual([stack(1448), stack(1436, amount)]);
        state.inventory = [stack(1448), stack(558, amount)];
    });
    // Three strikes reach level 5 on the 25x world; credit the one Wizard drop.
    await resolver.ensureStrikeRunes(5);
    expect(attacks).toBe(40);
    expect(taken).toEqual([558, 1448]);
    expect(loads).toEqual([2]);
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556, 3), stack(558, 3), stack(1448)]));
    // Spend the Mind stack and bank the reusable talisman before restocking.
    state.inventory = [stack(556, 3)];
    state.bank.items.push(stack(1448));
    await resolver.ensureStrikeRunes(5);
    expect(loads).toEqual([2, 3]);
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556, 3), stack(558, 3)]));
    expect(state.bank.items).toEqual([stack(1436)]);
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
    await expect(resolver.ensureStrikeRunes()).rejects.toThrow('No verified drop');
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

function magicFixture(level: number, rc = 2) {
    const f = setup(rc);
    f.rc.experience = skillXpForLevel(rc);
    for (const name of ['Hitpoints', 'Attack', 'Strength', 'Defence'])
        f.state.skills.push({ name, baseLevel: 99, level: 99, experience: skillXpForLevel(99) });
    f.state.skills.push({ name: 'Magic', baseLevel: level, level, experience: skillXpForLevel(level) });
    f.state.equipment = [];
    return f;
}

test('a small Wizard drop covers a short Magic goal and avoids talisman and altar work', async () => {
    const { state, resolver } = magicFixture(1);
    state.bank.items = [stack(556, 3), stack(1436, 4)];
    expect(strikesLeft(state, 2)).toBe(1);
    spyOn(shared, 'travel').mockResolvedValue(undefined);
    spyOn(shared, 'lootFromNpc').mockImplementation(async (_, _item, _npc, _x, _z, _count, options) => {
        expect(options?.extraItemId).toBe(558);
        expect(options?.stop?.()).toBeFalse();
        state.inventory.push(stack(558, 5));
        expect(options?.stop?.()).toBeTrue();
    });
    const altar = spyOn(craft, 'craftRuneBatch');
    await resolver.ensureStrikeRunes(2);
    expect(altar).not.toHaveBeenCalled();
    expect(state.inventory).toEqual(expect.arrayContaining([stack(556, 3), stack(558, 5)]));
});

test.each([[25, 'varrock'], [31, 'lumbridge'], [37, 'falador'], [45, 'camelot']] as const)(
    'Magic %i can use stocked %s teleports with no quest journal', async (level, spell) => {
        const { state, resolver } = magicFixture(level);
        state.questJournal = {};
        state.bank.items = [stack(554), stack(555), stack(556, 5), stack(557), stack(563)];
        expect(await resolver.ensureStrikeRunes(level + 1)).toBe(spell);
        expect(state.inventory.some(i => i.id === 563)).toBeTrue();
        expect(state.bank.isOpen).toBeFalse();
    });

test('Camelot uses a wielded Air staff, buys nothing and respects the base Magic gate', () => {
    const { state } = magicFixture(44);
    state.skills.find(s => s.name === 'Magic')!.level = 45;
    state.equipment = [stack(1381)] as unknown as BotWorldState['equipment'];
    state.inventory = [stack(563), stack(556), stack(558, windStrikeCasts(state, 46))];
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'ready' });
    state.skills.find(s => s.name === 'Magic')!.baseLevel = 45;
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'teleport', spell: 'camelot' });
});

test('short goals skip a Law unlock, long goals reuse Air training and recheck the Runecraft gate', () => {
    const { state, rc } = magicFixture(45);
    state.questJournal![191] = 'not-started';
    state.bank.items = [stack(556, 5)];
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'drops', target: 'mind-talisman' });
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'law-quest' });
    state.questJournal![191] = 'complete';
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'reclaim-law' });
    state.bank.items.push(stack(1458), stack(1438));
    const training = Math.ceil((skillXpForLevel(54) - rc.experience) / 125);
    const targets:unknown[] = [];
    const decide = (level:number) => nextMagicStep(state,level,undefined,target => targets.push(target));
    expect(decide(99)).toEqual({ kind: 'mine', target: training });
    state.bank.items.push(stack(1436, training));
    expect(decide(99)).toEqual({ kind: 'craft', rune: 'air', essence: 27 });
    rc.baseLevel = 54;
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'law-batch', essence: 2 });
    state.bank.items.push(stack(563, 2));
    expect(decide(46)).toEqual({ kind: 'craft', rune: 'air', essence: 1 });
    expect(targets).toEqual(Array(2).fill({type:'level',skill:'Runecraft',level:54}));
    state.bank.items[0]!.count = 10;
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'teleport', spell: 'camelot' });
    state.bank.items.shift();
    expect(nextMagicStep(state, 46)).toEqual({ kind: 'craft', rune: 'air', essence: 2 });
});

test.each([{ done: false }, { done: true }])('Magic resumes after Law prerequisites, Death Plateau complete = $done', async ({ done }) => {
    const { state, resolver } = magicFixture(45, 54);
    const journal = state.questJournal!;
    journal[8438] = done ? 'complete' : 'not-started';
    journal[191] = 'not-started';
    const skill = { name: 'Agility', level: 1, baseLevel: 1, experience: 0 };
    state.skills.push(skill);
    state.bank.items = [stack(556, 10), stack(1436, 2)];
    const order: string[] = [];
    spyOn(plateau, 'deathPlateau').mockImplementation(async () => {
        order.push('plateau');
        journal[8438] = 'complete';
    });
    spyOn(agility, 'trainAgility').mockImplementation(async (_, target) => {
        expect(target).toBe(15);
        order.push('agility');
        skill.level = skill.baseLevel = target;
    });
    spyOn(troll, 'trollStronghold').mockImplementation(async () => {
        expect(state.bank.isOpen).toBeFalse();
        order.push('troll');
        journal[191] = 'complete';
        state.inventory.push(stack(1458));
        // Re-evaluate the level target after a long prerequisite chain.
        Object.assign(state.skills.find(s => s.name === 'Magic')!, {
            level: 98, baseLevel: 98, experience: skillXpForLevel(99) - 2000,
        });
    });
    spyOn(law, 'craftLawRunes').mockImplementation(async (_, _checkpoint, batch) => {
        expect(batch).toBe(2);
        order.push('entrana');
        state.bank.items = [stack(556, 10)];
        state.inventory = [stack(1458), stack(563, 2)];
    });
    expect(await resolver.ensureStrikeRunes(99)).toBe('camelot');
    expect(order).toEqual([...(done ? [] : ['plateau']), 'agility', 'troll', 'entrana']);
    expect(state.bank.isOpen).toBeFalse();
});

test('a missing quest effect blocks the next Magic leg', async () => {
    const { state, resolver } = magicFixture(45, 54);
    Object.assign(state.questJournal!, { 8438: 'not-started', 191: 'not-started' });
    spyOn(plateau, 'deathPlateau').mockResolvedValue(undefined);
    const trollQuest = spyOn(troll, 'trollStronghold');
    await expect(resolver.ensureStrikeRunes(99)).rejects.toThrow('Could not verify');
    expect(trollQuest).not.toHaveBeenCalled();
});

test('non-members training excludes Camelot and its Law unlock even for long goals', () => {
    const previous = process.env.NODE_MEMBERS;
    try {
        process.env.NODE_MEMBERS = 'false';
        const { state } = magicFixture(45);
        state.bank.items = [stack(556, 5), stack(563), stack(555)];
        expect(nextMagicStep(state, 99)).toEqual({ kind: 'teleport', spell: 'falador' });
        state.bank.items = [stack(556, 5)];
        expect(nextMagicStep(state, 99, new Set([1381]))).toEqual({ kind: 'drops', target: 'mind-talisman' });
    } finally {
        if (previous === undefined) delete process.env.NODE_MEMBERS;
        else process.env.NODE_MEMBERS = previous;
    }
});

test('A Nomad buys once, mines the deficit, chains Law loads and equips only after the last return', async () => {
    const { ctx, state, resolver } = magicFixture(69, 58);
    state.skills.find(s => s.name === 'Magic')!.experience = 125150;
    state.inventory = [stack(563, 13), stack(556, 180), stack(1458)];
    state.bank.items = [stack(995, 1500), stack(1436, 30)];
    const loads: number[] = [];
    Object.assign(state, { shop: { isOpen: false, shopItems: [{ id: 1381, count: 3, buyPrice: 1500 }] } });
    const travel = spyOn(shared, 'travel').mockResolvedValue(undefined);
    const shop = mock(async (row: { id: number }, n: number) => {
        expect([row.id, n]).toEqual([1381, 1]);
        expect(state.inventory).toEqual([stack(995, 1500)]);
        state.inventory = [stack(1381)];
        return { success: true, message: 'Bought one' };
    });
    Object.assign(ctx.bot, {
        openShop: async (npc: RegExp) => {
            expect(state.bank.isOpen).toBeFalse();
            expect(npc.test('Zaff')).toBeTrue();
            state.shop.isOpen = true;
            return { success: true };
        },
        closeShop: async () => { state.shop.isOpen = false; return { success: true }; },
        buyFromShop: shop,
    });
    const stored = (id: number) => state.bank.items.find(i => i.id === id)!;
    const mine = spyOn(mining, 'mineResources').mockImplementation(async (_, task, goal) => {
        expect(task).toBe('mine-essence-bank');
        expect(goal).toBe(617);
        expect(stored(1436).count).toBe(30);
        state.bank.items.push(stack(1381));
        state.inventory = [];
        stored(1436).count = 617;
    });
    spyOn(law, 'craftLawRunes').mockImplementation(async (_, _checkpoint, load) => {
        expect(state.equipment).toHaveLength(0);
        expect(state.bank.isOpen).toBeFalse();
        loads.push(load!);
        expect(loads.length).toBeLessThanOrEqual(23);
        stored(563).count += state.inventory.find(i => i.id === 563)?.count ?? 0;
        stored(1436).count -= load!;
        state.inventory = [stack(563, load!)];
    });
    Object.assign(ctx.bot, { equipItem: async (item: InventoryItem) => {
        expect(loads).toEqual([...Array(22).fill(27), 23]);
        expect(item.id).toBe(1381);
        state.inventory = state.inventory.filter(i => i.id !== item.id);
        state.equipment = [item] as unknown as BotWorldState['equipment'];
        return { success: true };
    } });
    expect(await resolver.ensureStrikeRunes(99)).toBe('camelot');
    expect(shop).toHaveBeenCalledTimes(1);
    expect(mine).toHaveBeenCalledTimes(1);
    expect(travel.mock.calls[0]?.slice(1, 3)).toEqual([3203, 3433]);
    expect(state.shop.isOpen).toBeFalse();
    expect(state.inventory).toEqual([stack(563, 630)]);
    expect(stored(556).count).toBe(180);
});

test('stock, reusable staves, a rejected upgrade and level gains change the remaining workload', () => {
    const { state, rc } = magicFixture(69, 58);
    state.skills.find(s => s.name === 'Magic')!.experience = 125150;
    state.bank.items = [stack(1458), stack(563, 13), stack(556, 180)];
    expect(camelotDemand(state, 99)).toMatchObject({ buy: true, casts: 630, target: 617 });
    const report = mock((_demand:unknown) => {});
    expect(nextMagicStep(state, 99, new Set([1381]), undefined, report)).toEqual({ kind: 'mine', target: 617 + 495 });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith({name:'camelot-demand',...camelotDemand(state,99,new Set([1381]))});
    rc.baseLevel = 66;
    expect(nextMagicStep(state, 99, new Set([1381]))).toEqual({ kind: 'mine', target: 617 + 425 });
    state.bank.items.push(stack(1397), stack(1436, 617));
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'law-batch', essence: 27 });
    state.bank.items[1]!.count = 630;
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'equip-staff', id: 1397 });
    state.bank.items.pop();
    state.bank.items.pop();
    state.bank.items[2]!.count = 3150;
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'teleport', spell: 'camelot' });
});

test('Zaff stockout falls back once and consumes existing essence before casting', async () => {
    const { state, resolver } = magicFixture(69, 58);
    state.bank.items = [stack(563, 630), stack(1438), stack(1436, 525)];
    state.skills.find(s => s.name === 'Magic')!.experience = 125150;
    const shop = spyOn(shops, 'buyShopSupply').mockRejectedValue(new shops.ShopSupplyError('zero-stock', 'Sold out'));
    const altar = spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, rune) => {
        expect(rune).toBe('air');
        const raw = state.inventory.find(i => i.id === 1436)!;
        state.inventory = [stack(1438), stack(556, raw.count * 6)];
    });
    expect(await resolver.ensureStrikeRunes(99)).toBe('camelot');
    expect(shop).toHaveBeenCalledTimes(1);
    expect(altar).toHaveBeenCalledTimes(20);
    expect(state.inventory).toContainEqual(stack(556, 3150));
});

test('a carried Law stack still requires an Air forecast unless equipped or fully supplied', () => {
    const { state } = magicFixture(69, 58);
    state.skills.find(s => s.name === 'Magic')!.experience = 125150;
    state.inventory = [stack(563, 630), stack(556, 5)];
    expect(needsCamelotRestock(state, 99)).toBeTrue();
    state.inventory[1]!.count = 3150;
    expect(needsCamelotRestock(state, 99)).toBeFalse();
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'teleport', spell: 'camelot' });
    state.inventory.pop();
    state.equipment = [stack(1381)] as unknown as BotWorldState['equipment'];
    expect(needsCamelotRestock(state, 99)).toBeFalse();
});

test('A Vagrant at Magic 38 and Runecraft 30 forecasts both shortages through Camelot, not one pair', async () => {
    const { state, resolver } = magicFixture(38, 30);
    state.skills.find(s => s.name === 'Magic')!.experience = 14037;
    state.inventory = [stack(556)];
    state.bank.items = [stack(1438), stack(1448), stack(1436, 100)];
    const demand = windStrikeDemand(state, 99);
    expect(demand).toMatchObject({ casts: 64, airInputs: 21, mind: { inputs: 22 }, target: 43, buy: false });
    expect(nextMagicStep(state, 99)).toEqual({ kind: 'craft', rune: 'mind', essence: 22 });
    const loads: [string, number][] = [];
    const mine = spyOn(mining, 'mineResources');
    const shop = spyOn(shops, 'buyShopSupply');
    spyOn(craft, 'craftRuneBatch').mockImplementation(async (_, kind) => {
        expect(state.bank.isOpen).toBeFalse();
        const amount = state.inventory.find(i => i.id === 1436)!.count;
        loads.push([kind, amount]);
        state.inventory = [stack(kind === 'mind' ? 1448 : 1438), stack(kind === 'mind' ? 558 : 556, amount * 3)];
    });
    await resolver.ensureStrikeRunes(99);
    expect(loads).toEqual([['mind', 22], ['air', 21]]);
    expect(mine).not.toHaveBeenCalled();
    expect(shop).not.toHaveBeenCalled();
    expect(state.inventory.find(i => i.id === 558)?.count).toBe(64);
    expect(state.bank.items.find(i => i.id === 558)?.count).toBe(2);
    expect(state.inventory.find(i => i.id === 556)?.count).toBe(64);
    expect(state.bank.items.find(i => i.id === 1436)?.count).toBe(57);
});

test('Wind Strike mines the combined raw-material stock and limits each altar load independently', () => {
    const { state } = magicFixture(35, 2);
    state.bank.items = [stack(1438), stack(1448), stack(1436, 4)];
    state.inventory = [stack(556, 3), stack(558, 1)];
    const rejected = new Set([1381]);
    const demand = windStrikeDemand(state, 45, rejected);
    expect(demand.target).toBe(demand.air.inputs + demand.mind.inputs);
    expect(demand.target).toBeGreaterThan(54);
    expect(nextMagicStep(state, 45, rejected)).toEqual({ kind: 'mine', target: demand.target });
    state.bank.items.find(i => i.id === 1436)!.count = demand.target;
    expect(nextMagicStep(state, 45, rejected)).toEqual({ kind: 'craft', rune: 'mind', essence: 27 });
});

test('Wind Strike compares acquisition with crafting, and a wielded Air staff requires only Mind runes', async () => {
    const { ctx, state, resolver } = magicFixture(35, 2);
    state.bank.items = [stack(995, 1500), stack(1438), stack(1448), stack(1436, 500)];
    expect(nextMagicStep(state, 45)).toEqual({ kind: 'buy-staff', price: 1500 });
    state.bank.items.push(stack(1381));
    expect(nextMagicStep(state, 45)).toEqual({ kind: 'equip-staff', id: 1381 });
    const casts = windStrikeCasts(state, 45);
    state.bank.items.push(stack(558, casts));
    Object.assign(ctx.bot, { equipItem: async (item: InventoryItem) => {
        state.inventory = state.inventory.filter(i => i.id !== item.id);
        state.equipment = [item] as unknown as BotWorldState['equipment'];
        return { success: true };
    } });
    await resolver.ensureStrikeRunes(45);
    expect(windStrikeCosts(state)).toEqual([{ obj: 558, count: 1 }]);
    expect(state.inventory).toContainEqual(stack(558, casts));
    expect(state.inventory.some(i => i.id === 556)).toBeFalse();
    expect(nextMagicStep({ ...state, bank: { ...state.bank, isOpen: true } }, 45)).toEqual({ kind: 'ready' });
});

test('Wind Strike casts repeatedly with a wielded Air staff and no Air rune inventory', async () => {
    const { ctx, state, open } = magicFixture(38, 30);
    state.tick = 1;
    const magic = state.skills.find(s => s.name === 'Magic')!;
    magic.experience = skillXpForLevel(39) - 275;
    state.bank.isOpen = false;
    state.bank.items = [stack(558, 2)];
    state.equipment = [stack(1381)] as unknown as BotWorldState['equipment'];
    state.nearbyNpcs = [{ id: 41, index: 1, hp: 3, reachable: true, inCombat: false, distance: 1 }] as BotWorldState['nearbyNpcs'];
    spyOn(shared, 'travel').mockResolvedValue(undefined);
    let casts = 0;
    Object.assign(ctx.bot, {
        dismissBlockingUI: async () => {},
        castSpell: async () => {
            expect(state.inventory.some(i => i.id === 556)).toBeFalse();
            const i = state.inventory.findIndex(i => i.id === 558);
            expect(i).toBeGreaterThanOrEqual(0);
            if (--state.inventory[i]!.count === 0) state.inventory.splice(i, 1);
            magic.experience += 138;
            if (++casts === 2) magic.level = magic.baseLevel = 39;
            return { success: true };
        },
    });
    await trainAdditionalSkill(ctx, 'Magic', 39, async () => {}, () => state);
    expect(casts).toBe(2);
    expect(open).toHaveBeenCalledTimes(1);
});

// Runecraft restock can restart in the middle of its prerequisite, before a
// bank is reachable. Preserve the carried quest kit until the controller
// confirms its journal effect.
test.each(['plateau', 'troll'] as const)('Magic resumes a started %s dependency before attempting to bank', async dependency => {
    const { state, resolver, open } = magicFixture(46, 36);
    state.bank.isOpen = false;
    Object.assign(state.player!, { worldX: 2826, worldZ: 10086, level: 2, hp: 37 });
    Object.assign(state.questJournal!, { 8438: dependency === 'plateau' ? 'in-progress' : 'complete',
        191: dependency === 'troll' ? 'in-progress' : 'not-started' });
    state.skills.push({ name: 'Agility', level: 99, baseLevel: 99, experience: skillXpForLevel(99) });
    state.inventory = [stack(995, 3566), stack(3135)];
    const run = async () => {
        expect(open).not.toHaveBeenCalled();
        expect(state.bank.isOpen).toBeFalse();
        expect(state.inventory).toEqual([stack(995, 3566), stack(3135)]);
        state.questJournal![dependency === 'plateau' ? 8438 : 191] = 'complete';
        Object.assign(state.skills.find(skill => skill.name === 'Magic')!, { baseLevel: 99, level: 99 });
    };
    const started = dependency === 'plateau' ? spyOn(plateau, 'deathPlateau').mockImplementation(run)
        : spyOn(troll, 'trollStronghold').mockImplementation(run);
    await resolver.ensureStrikeRunes(99);
    expect(started).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
});

for (const rune of ['air','mind'] as const) test('short Camelot fallback uses Wind Strike demand for ' + rune, async () => {
    const {state,resolver} = magicFixture(45);
    state.questJournal![191] = 'not-started';
    state.bank.items = [stack(556,5),stack(1438),stack(1448),stack(1436,100)];
    if (rune === 'air') state.bank.items.push(stack(558,13));
    const batch = spyOn(craft,'craftRuneBatch').mockImplementation(async () => { throw Error('batch reached'); });
    await expect(resolver.ensureStrikeRunes(46)).rejects.toThrow('batch reached');
    expect(batch.mock.calls[0]![1]).toBe(rune);
    expect(batch.mock.calls[0]![3]).toMatchObject({name:'wind-strike-demand',casts:13,airInputs:8});
});
