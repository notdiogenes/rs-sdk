import * as mining from './mine-resources';
import { ensureFaladorSupplies } from './falador-supplies';
import { expect, spyOn, test } from 'bun:test';
import { planBronzeLoad, coinRequirement, selectMiningPickaxe, resolveItemRequirements, resolveProductionGoal, type ItemRequirement } from '../../sdk/index';
import type { BotWorldState } from '../../sdk/types';
import type { ScriptContext } from '../../sdk/runner';
import * as coinSupply from './coin-supply';
import { advanceItemRequirements, fundPurchase } from './item-providers';
import * as supply from './supply-requirements';

const iron = 440, coal = 453, mould = 4;
const need = (itemId: number, quantity = 1, location: ItemRequirement['location'] = 'available') =>
    ({ itemId, quantity, location });
const stack = (id: number, count = 1) => ({ id, count, name: String(id), slot: 0, optionsWithIndex: [] });

function fixture() {
    const state = {
        inGame: true, player: { lifeId: 1, hp: 99, isDead: false },
        inventory: [], equipment: [], bank: { isOpen: true, items: [] }, questJournal: { 7356: 'complete' },
        skills: ['Mining', 'Smithing', 'Attack', 'Strength', 'Defence', 'Hitpoints'].map(name =>
            ({ name, level: 99, baseLevel: 99, experience: 0 })),
    } as unknown as BotWorldState;
    const ctx = {
        sdk: { getState: () => state, getStateAge: () => 0 },
        bot: {},
    } as unknown as ScriptContext;
    return { ctx, state };
}

test('a closed bank cannot justify mining or buying, even with stale bank rows', async () => {
    const { state, ctx } = fixture();
    state.bank.isOpen = false;
    state.bank.items = [stack(mould)];
    for (const item of [iron, coal, mould]) {
        expect(await advanceItemRequirements(ctx, [need(item)])).toBe('inspect-bank');
    }
    state.inventory = [stack(mould)];
    expect(await advanceItemRequirements(ctx, [need(mould)])).toBe('satisfied');
    expect(await advanceItemRequirements(ctx, [need(mould, 1, 'bank')])).toBe('inspect-bank');
});

test('combined stock includes separate bag slots, while a bank target requires a verified transfer', async () => {
    const { state, ctx } = fixture();
    state.bank.items = [stack(coal, 2)];
    state.inventory = [stack(coal), stack(coal)];
    expect(await advanceItemRequirements(ctx, [need(coal, 4)])).toBe('satisfied');
    const goal = [need(coal, 3, 'bank')];
    Object.assign(ctx.bot, { depositItem: async (_: unknown, quantity: number) => {
        expect(quantity).toBe(1);
        state.inventory.pop();
        state.bank.items[0]!.count++;
        return { success: true };
    } });
    expect(await advanceItemRequirements(ctx, goal)).toBe('recheck');
    expect(await advanceItemRequirements(ctx, goal)).toBe('satisfied');
});

test('inventory-only requests withdraw exactly the shortage and reject a false bank acknowledgement', async () => {
    const { state, ctx } = fixture();
    state.bank.items = [stack(mould)];
    const goal = [need(mould, 1, 'inventory')];
    Object.assign(ctx.bot, { withdrawItem: async () => ({ success: true }) });
    await expect(advanceItemRequirements(ctx, goal)).rejects.toThrow('Unverified transfer');
    Object.assign(ctx.bot, { withdrawItem: async (_: unknown, n: number, options: { asNote: boolean }) => {
        expect([n, options.asNote]).toEqual([1, false]);
        state.bank.items = [];
        state.inventory.push(stack(mould));
        return { success: true };
    } });
    expect(await advanceItemRequirements(ctx, goal)).toBe('recheck');
    expect(await advanceItemRequirements(ctx, goal)).toBe('satisfied');
});

test('one banked coal pair permits a smaller load without forcing Mining 30', () => {
    const { state } = fixture();
    state.skills[0]!.baseLevel = 15;
    state.bank.items = [stack(coal, 3)];
    const plan = resolveProductionGoal('steel', 9, state);
    expect(plan).toMatchObject({ step: 'gather', bars: 1, reserveIron: 9 });
    expect(resolveItemRequirements(plan.items!, state)).toMatchObject({
        provider: 'mine', deficits: [{ itemId: iron, missing: 1, ore: 'iron' }],
        prerequisites: [{ type: 'level', skill: 'Mining', level: 15 }],
    });
    state.bank.items = [stack(iron), stack(coal)];
    const next = resolveProductionGoal('steel', 9, state);
    expect(next.requirements).toContainEqual({ type: 'level', skill: 'Mining', level: 30 });
});

test('the mould requests Dwarf Cannon only for a confirmed missing tool and unstarted quest', () => {
    const { state } = fixture();
    state.questJournal![7356] = 'not-started';
    expect(resolveItemRequirements([need(mould)], state)).toMatchObject({
        provider: 'ammo-mould', prerequisites: [{ type: 'quest', task: 'dwarf-cannon' }],
    });
    state.bank.items = [stack(mould)];
    expect(resolveItemRequirements([need(mould)], state)).toEqual({ step: 'satisfied' });
    state.bank.items = [];
    for (const status of ['in-progress', 'complete'] as const) {
        state.questJournal![7356] = status;
        expect(resolveItemRequirements([need(mould)], state)).toMatchObject({ provider: 'ammo-mould', prerequisites: [] });
    }
});

test('a partial ore trip is replanned from the next open bank and cannot repeat the same ore', async () => {
    const { state, ctx } = fixture();
    state.bank.items = [stack(iron), stack(coal)];
    state.inventory = [stack(coal)];
    const goals = [need(iron, 2), need(coal, 4)];
    const gather = spyOn(supply, 'gatherOreDeficits').mockImplementation(async (_, ores) => {
        expect(ores).toEqual([{ id: iron, ore: 'iron', target: 1 }, { id: coal, ore: 'coal', target: 3 }]);
        state.inventory.push(stack(iron));
        state.bank.isOpen = false;
        return true;
    });
    try {
        expect(await advanceItemRequirements(ctx, goals)).toBe('recheck');
        expect(await advanceItemRequirements(ctx, goals)).toBe('inspect-bank');
        state.bank.isOpen = true;
        expect(resolveItemRequirements(goals, state)).toMatchObject({
            provider: 'mine', deficits: [{ itemId: coal, missing: 2, carried: 1, banked: 1 }],
        });
        expect(gather).toHaveBeenCalledTimes(1);
    } finally {
        gather.mockRestore();
    }
});

test('a provider reply without a tool or a journal transition cannot confirm a mould', async () => {
    const { ctx } = fixture();
    const get = spyOn(supply, 'ensureSmithingMould').mockResolvedValue(true);
    try {
        await expect(advanceItemRequirements(ctx, [need(mould)])).rejects.toThrow(/No item gain.*ammo-mould.*4/);
    } finally {
        get.mockRestore();
    }
});

test('a satisfied item needs no registered source and a real shortage names the missing quantity', () => {
    const { state } = fixture();
    state.bank.items = [stack(9999, 2)];
    expect(resolveItemRequirements([need(9999, 2)], state)).toEqual({ step: 'satisfied' });
    expect(() => resolveItemRequirements([need(9999, 5)], state)).toThrow(/9999.*missing 3 of 5/);
    expect(() => resolveItemRequirements([need(coal, 0)], state)).toThrow('positive quantity');
});

test('a delayed bank row is observed before confirming the transfer', async () => {
    const { ctx, state } = fixture();
    state.inventory = [stack(coal)];
    Object.assign(ctx.bot, { depositItem: async () => {
        state.inventory = [];
        return { success: true };
    } });
    Object.assign(ctx.sdk, { waitForCondition: async (check: (s: BotWorldState) => boolean) => {
        expect(check(state)).toBe(false);
        state.bank.items = [stack(coal)];
        expect(check(state)).toBe(true);
    } });
    expect(await advanceItemRequirements(ctx, [need(coal, 1, 'bank')])).toBe('recheck');
});

test('drained Mining does not spend a bank action or attempt an inaccessible rock', async () => {
    const { ctx, state } = fixture();
    state.skills[0]!.level = 29;
    expect(await advanceItemRequirements(ctx, [need(coal)])).toBe('blocked');
    expect(state.bank.isOpen).toBe(true);
});

const tool = [{ tool: 'pickaxe' }] as const;

test('supply trips keep a usable equipped or carried pickaxe while Mining can upgrade at an open bank', () => {
    const { state } = fixture();
    state.equipment = [stack(1265)];
    state.bank.items = [stack(1275)];
    expect(resolveItemRequirements(tool, state)).toEqual({ step: 'satisfied' });
    expect(selectMiningPickaxe(state, 'upgrade')).toMatchObject({ source: 'bank', pickaxe: { id: 1275 } });
    state.inventory = state.equipment;
    state.equipment = [];
    state.bank.isOpen = false;
    expect(resolveItemRequirements(tool, state)).toEqual({ step: 'satisfied' });
    state.inventory = [];
    expect(resolveItemRequirements(tool, state)).toEqual({ step: 'inspect-bank' });
});

test('an unusable tool cannot mask the need to withdraw one eligible pickaxe', async () => {
    const { state, ctx } = fixture();
    state.skills[0]!.level = 6;
    state.equipment = [stack(1275)];
    state.bank.items = [stack(1273), stack(1269, 2), stack(1265)];
    Object.assign(ctx.bot, { withdrawItem: async (row: { id: number; count: number }, n: number, opts: { asNote: boolean }) => {
        expect([row.id, n, opts.asNote]).toEqual([1269, 1, false]);
        state.inventory.push(stack(row.id));
        row.count--;
        return { success: true };
    } });
    expect(await advanceItemRequirements(ctx, tool)).toBe('recheck');
    expect(await advanceItemRequirements(ctx, tool)).toBe('satisfied');
    expect(state.bank.items[1]!.count).toBe(1);
});

test('replacement hands off to the shared pickaxe handler and requires a usable tool on return', async () => {
    const { state, ctx } = fixture();
    const replace = spyOn(supply, 'readyMiningTool').mockResolvedValue(undefined);
    try {
        await expect(advanceItemRequirements(ctx, tool)).rejects.toThrow('No eligible pickaxe');
        replace.mockImplementation(async () => { state.inventory.push(stack(1265)); });
        expect(await advanceItemRequirements(ctx, tool)).toBe('recheck');
        expect(await advanceItemRequirements(ctx, tool)).toBe('satisfied');
        expect(replace).toHaveBeenCalledTimes(2);
    } finally {
        replace.mockRestore();
    }
});

test('funding combines a partial bank withdrawal with only the remaining shortfall', async () => {
    const { ctx, state } = fixture();
    state.inventory = [stack(995, 2)];
    state.bank.items = [stack(995, 3)];
    Object.assign(ctx.bot, {
        withdrawItem: async (_: unknown, n: number) => {
            expect(n).toBe(3);
            state.bank.items = [];
            state.inventory[0]!.count += n;
        },
        closeBank: async () => { state.bank.isOpen = false; },
    });
    const earn = spyOn(coinSupply, 'ensureCoins').mockImplementation(async (_, target) => {
        expect([target, target - state.inventory[0]!.count]).toEqual([7, 2]);
        state.inventory[0]!.count = target;
    });
    try {
        await fundPurchase(ctx, 7);
        expect(state.bank.isOpen).toBe(false);
        await fundPurchase(ctx, 7);
        expect(earn).toHaveBeenCalledTimes(1);
        expect(await advanceItemRequirements(ctx, [coinRequirement(7)])).toBe('satisfied');
    } finally {
        earn.mockRestore();
    }
});

test('banked coins credited to total ownership cannot also fund the shortfall', async () => {
    const { ctx, state } = fixture();
    state.inventory = [stack(995, 2)];
    state.bank.items = [stack(995, 6)];
    Object.assign(ctx.bot, { closeBank: async () => { state.bank.isOpen = false; } });
    const earn = spyOn(coinSupply, 'ensureCoins').mockImplementation(async (_, target, _bank, _spots, options) => {
        expect(options?.unavailable?.has('bank')).toBe(true);
        expect(target).toBe(4);
        state.inventory[0]!.count = target;
    });
    try {
        const goal = [need(995, 10)];
        expect(await advanceItemRequirements(ctx, goal)).toBe('recheck');
        state.bank.isOpen = true;
        expect(await advanceItemRequirements(ctx, goal)).toBe('satisfied');
        expect(state.bank.items[0]!.count).toBe(6);
    } finally {
        earn.mockRestore();
    }
});

test('a missing castle spawn falls back to Bob at the observed price and protects the parent reserve', async () => {
    const { ctx, state } = fixture();
    state.inventory = [stack(995, 5)];
    state.bank.items = [stack(995, 10)];
    const row = { id: 1265, count: 3, buyPrice: 7 };
    const actions: string[] = [];
    const ok = { success: true, message: 'ok' };
    state.shop = { isOpen: false, shopItems: [row] } as unknown as BotWorldState['shop'];
    Object.assign(ctx.sdk, {
        scanGroundItems: async () => [],
        isBankOpen: () => state.bank.isOpen,
        getNearbyNpcs: () => [],
    });
    Object.assign(ctx.bot, {
        closeBank: async () => { state.bank.isOpen = false; return ok; },
        openBank: async () => { state.bank.isOpen = true; return ok; },
        travelTo: async (tile: { x: number; z: number; level: number }) => {
            Object.assign(state.player!, { worldX: tile.x, worldZ: tile.z, level: tile.level });
            return ok;
        },
        openShop: async () => { actions.push('quote'); state.shop.isOpen = true; return ok; },
        closeShop: async () => { state.shop.isOpen = false; return ok; },
        withdrawItem: async (_: unknown, n: number) => {
            actions.push('withdraw ' + n);
            state.inventory[0]!.count += n;
            state.bank.items[0]!.count -= n;
            return ok;
        },
        buyFromShop: async () => {
            actions.push('buy');
            state.inventory[0]!.count -= row.buyPrice;
            state.inventory.push(stack(1265));
            return ok;
        },
    });
    expect(await advanceItemRequirements(ctx, tool, { reserveCoins: 2 })).toBe('recheck');
    expect(actions).toEqual(['quote', 'withdraw 4', 'quote', 'buy']);
    expect([state.inventory[0]!.count, state.bank.items[0]!.count]).toEqual([2, 6]);
    expect(await advanceItemRequirements(ctx, tool)).toBe('satisfied');
});

test('failed funding and invalid reserves stop before an unverified payment', async () => {
    const { ctx, state } = fixture();
    const earn = spyOn(coinSupply, 'ensureCoins').mockResolvedValue(undefined);
    try {
        await expect(fundPurchase(ctx, 1)).rejects.toThrow('No item gain from coins');
        expect(earn).toHaveBeenCalledTimes(1);
        state.bank.items = [stack(995, 10)];
        await expect(advanceItemRequirements(ctx, [need(mould)], { reserveCoins: -2 })).rejects.toThrow('coin reserve');
        await expect(fundPurchase(ctx, NaN)).rejects.toThrow('funding target');
    } finally {
        earn.mockRestore();
    }
});

test('bronze stock, already credited bars and XP require different loads', () => {
    const stock = new Map([[2349, 3], [436, 8], [438, 9]]);
    const bank = (id: number) => stock.get(id) ?? 0;
    expect(planBronzeLoad(3, 'stock', () => 0, bank, 28, true)).toMatchObject({ bars: 3, pairs: 0, takeTool: false });
    for (const mode of ['deficit', 'training'] as const) {
        const result = planBronzeLoad(9, mode, () => 0, bank, 28, true);
        expect(result).toMatchObject({ pairs: 9, bars: 0, takeTool: true });
        expect(result.ores.map(o => [o.itemId, o.withdraw, o.missing])).toEqual([[436, 8, 1], [438, 9, 0]]);
    }
    expect(planBronzeLoad(9, 'training', () => 0, () => 0, 18, true).pairs).toBe(8);
});

test('registered copper and tin coalesce only missing ore and return to the original goals', async () => {
    const { ctx, state } = fixture();
    state.skills[0]!.level = state.skills[0]!.baseLevel = 1;
    state.bank.items = [stack(436, 2), stack(438)];
    state.inventory = [stack(438)];
    const goals = [need(436, 3), need(438, 4)];
    const gather = spyOn(supply, 'gatherOreDeficits').mockImplementation(async (_, ores) => {
        expect(ores).toEqual([{ id: 436, ore: 'copper', target: 1 }, { id: 438, ore: 'tin', target: 3 }]);
        state.inventory.push(stack(436), stack(438), stack(438));
        return true;
    });
    try {
        expect(await advanceItemRequirements(ctx, goals)).toBe('recheck');
        expect(await advanceItemRequirements(ctx, goals)).toBe('satisfied');
        expect(gather).toHaveBeenCalledTimes(1);
    } finally {
        gather.mockRestore();
    }
});

test('only newly acquired bars count toward a registered deficit', async () => {
    const { ctx, state } = fixture();
    state.bank.items = [stack(2349, 7)];
    state.inventory = [stack(2349)];
    const goal = [need(2349, 9)];
    const make = spyOn(supply, 'acquireBronzeDeficit').mockImplementation(async (_, target) => {
        expect(target).toBe(2);
        state.inventory.push(stack(2349));
    });
    try {
        state.bank.isOpen = false;
        expect(await advanceItemRequirements(ctx, goal)).toBe('inspect-bank');
        state.bank.isOpen = true;
        expect(await advanceItemRequirements(ctx, goal)).toBe('recheck');
        expect(await advanceItemRequirements(ctx, goal)).toBe('satisfied');
        expect(make).toHaveBeenCalledTimes(1);
    } finally {
        make.mockRestore();
    }
});

test('the acquisition caller keeps parent reserves and shares one retained tool', async () => {
    const { ctx, state } = fixture();
    const budget = [{ ...coinRequirement(1), use: 'consume' }, { ...coinRequirement(3), use: 'reserve' }] as const;
    state.inventory = [stack(995, 2), stack(mould)];
    state.bank.items = [stack(995, 2)];
    const goals = [need(mould), ...budget, need(mould)];
    let transfers = 0;
    Object.assign(ctx.bot, { withdrawItem: async (_: unknown, quantity: number) => {
        expect(quantity).toBe(2);
        transfers++;
        state.bank.items = [];
        state.inventory[0]!.count = 4;
        return { success: true };
    } });
    expect(await advanceItemRequirements(ctx, goals)).toBe('recheck');
    expect(await advanceItemRequirements(ctx, goals)).toBe('satisfied');
    expect(transfers).toBe(1);
});

test('bulk steel stages both ore targets despite one ready load and resumes from partial stock', async () => {
    const { ctx, state } = fixture();
    Object.assign(ctx.sdk, { getSkill: (name: string) => state.skills.find(s => s.name === name) });
    state.bank.items = [stack(iron, 12), stack(coal, 18), stack(2353, 10)];
    const calls: unknown[] = [];
    const mine = spyOn(mining, 'mineResources').mockImplementation(async (_, task, target) => {
        calls.push([task, target]);
        const id = task === 'mine-iron-bank' ? iron : coal;
        state.bank.items.find(i => i.id === id)!.count = Number(target);
    });
    try {
        const run = () => ensureFaladorSupplies(ctx, { product: 'steel', target: 100, reason: 'exhausted' });
        expect(await run()).toBeTrue();
        expect(await run()).toBeTrue();
        expect(await run()).toBeFalse();
        expect(calls).toEqual([['mine-iron-bank', 90], ['mine-coal-bank', 180]]);
    } finally {
        mine.mockRestore();
    }
});
