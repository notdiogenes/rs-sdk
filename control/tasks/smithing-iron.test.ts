import * as mining from './mine-resources';
import { expect, spyOn, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { advanceBankedRequirement } from './resolve-activity';
import { createSupplyResolver } from './supply-requirements';
import { ironBar, ironOre, smithingXpForLevel } from './smithing-iron';

const pick = 1265;
const ok = { success: true, message: 'ok' };

function training(outcomes: string[]) {
    const bank = new Map([[ironOre, 2], [pick, 1], [453, 2]]);
    const bag: number[] = [];
    const actions: string[] = [];
    const inventory = () => bag.map((id, slot) => ({ id, name: String(id), count: 1, slot }));
    const stock = () => [...bank].filter(([, n]) => n).map(([id, count]) => ({ id, count }));
    const player = { lifeId: 1, worldX: 3012, worldZ: 3355, level: 0, hp: 99, isDead: false };
    const skill = { name: 'Smithing', baseLevel: 15, level: 15, experience: 1860 };
    const gameMessages = [{ tick: 1, type: 0, text: 'The ore is too impure and you fail to refine it.' }];
    let tick = 2;
    let isOpen = true;
    const state = () => ({
        inGame: true, tick, player, inventory: inventory(), equipment: [], gameMessages,
        bank: { isOpen, items: stock() }, skills: [skill, ...['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, level: 99, baseLevel: 99 })), { name: 'Mining', level: 15, baseLevel: 15 }],
    });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory, getBankItems: stock,
            getSkill: () => skill, isBankOpen: () => isOpen,
            scanNearbyLocs: async () => [{ id: 2093, x: 2904, z: 3354 }, { id: 2781, x: 2975, z: 3368 }],
            canRouteToTile: async () => true, waitForTicks: async (n: number) => { tick += n; },
            waitForCondition: async () => { throw new Error('waitForCondition timed out'); },
            sendUseItemOnLoc: async (slot: number) => {
                expect(bag.splice(slot, 1)).toEqual([ironOre]);
                tick += 5;
                const outcome = outcomes.shift() ?? 'unexpected';
                actions.push(outcome);
                if (outcome === 'unchanged') {
                    bag.push(ironOre);
                    return { success: false, reason: 'timeout', message: 'delivery timed out' };
                }
                if (outcome === 'impure') gameMessages.push({ ...gameMessages[0]!, tick });
                else if (outcome === 'death') player.lifeId++;
                else if (outcome !== 'stale') {
                    bag.push(ironBar);
                    if (outcome !== 'no-xp') Object.assign(skill, { level: 16, baseLevel: 16, experience: 2172 });
                }
                if (outcome === 'timeout') throw new Error('reply timed out');
                return ok;
            },
        },
        bot: {
            openBank: async () => { isOpen = true; return ok; },
            closeBank: async () => { isOpen = false; return ok; },
            dismissBlockingUI: async () => {},
            depositItem: async ({ id }: { id: number }) => {
                expect(isOpen).toBeTrue();
                bank.set(id, (bank.get(id) ?? 0) + bag.filter(i => i === id).length);
                bag.splice(0, bag.length, ...bag.filter(i => i !== id));
                return ok;
            },
            withdrawItem: async ({ id }: { id: number }, n: number) => {
                expect(isOpen).toBe(true);
                actions.push('withdraw ' + id);
                bank.set(id, bank.get(id)! - n);
                bag.push(...Array(n).fill(id));
                return ok;
            },
            walkTo: async () => ok,
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                Object.assign(player, { worldX: x, worldZ: z });
                return ok;
            },
            mineRock: async () => {
                expect(bag).toContain(pick);
                actions.push('mine');
                bag.push(ironOre);
                return ok;
            },
        },
    } as unknown as ScriptContext;
    return { ctx, bank, bag, actions, skill };
}

test('the production caller replaces impure ore, leaves a steel recipe and verifies the level', async () => {
    const f = training(['impure', 'impure', 'bar']);
    expect(await advanceBankedRequirement(f.ctx, [{ type: 'level', skill: 'Smithing', level: 16 }],
        { x: 3012, z: 3355 }, undefined, 1)).toBe(true);
    expect(f.actions).toEqual(['withdraw 440', 'impure', 'withdraw 1265', 'mine', 'mine', 'impure', 'bar']);
    expect(f.bag).toEqual([pick, ironBar]);
    expect(f.bank.get(ironOre)).toBe(1);
    expect(f.bank.get(453)).toBe(2);
    expect(f.skill.experience).toBe(2172);
});

test('a late dispatch reply with confirmed bar and XP is counted once and a met level does no work', async () => {
    const f = training(['timeout']);
    const train = () => createSupplyResolver(f.ctx).trainSmithing(16, 1);
    await train();
    await train();
    expect(f.actions).toEqual(['withdraw 440', 'timeout']);
});

for (const outcome of ['no-xp', 'stale', 'death']) {
    test('iron training rejects ' + outcome + ' without spending a second ore', async () => {
        const f = training([outcome]);
        await expect(createSupplyResolver(f.ctx).trainSmithing(16, 1)).rejects.toThrow(
            outcome === 'death' ? 'Lost player' : 'did not confirm');
        expect(f.actions).toEqual(['withdraw 440', outcome]);
    });
}

test('Smithing thresholds follow the engine experience table', () => {
    expect([1, 15, 30, 35, 50].map(smithingXpForLevel)).toEqual([0, 1860, 7345, 10847, 32619]);
});

test('an unchanged inventory prompts another observation and retry without replenishing', async () => {
    const f = training(['unchanged', 'bar']);
    await createSupplyResolver(f.ctx).trainSmithing(16, 1);
    expect(f.actions).toEqual(['withdraw 440', 'unchanged', 'bar']);
    expect(f.bank.get(ironOre)).toBe(1);
});

test('eight consecutive losses trigger replacement batches, then the first bar ends training', async () => {
    const f = training([...Array(8).fill('impure'), 'bar']);
    await createSupplyResolver(f.ctx).trainSmithing(16, 1);
    expect(f.actions.filter(a => a === 'mine')).toHaveLength(8);
    expect(f.actions.filter(a => a === 'impure')).toHaveLength(8);
    expect(f.actions.filter(a => a === 'bar')).toHaveLength(1);
    expect(f.bank.get(ironOre)).toBe(1);
    expect(f.bag).toEqual([pick, ironBar]);
});

test('a replacement trip keeps the spare ore unspent once the level is met', async () => {
    const f = training(['impure', 'bar']);
    await createSupplyResolver(f.ctx).trainSmithing(16, 1);
    expect(f.actions.slice(-3)).toEqual(['mine', 'mine', 'bar']);
    expect(f.bag).toEqual([pick, ironOre, ironBar]);
    expect(f.bank.get(ironOre)).toBe(1);
});

test('iron item goals reuse held and banked bars even below the Smithing gate', async () => {
    const f = training([]);
    f.skill.baseLevel = 1;
    f.bag.push(ironBar, 333);
    f.bank.set(ironBar, 3);
    const resolver = createSupplyResolver(f.ctx);
    await resolver.ensureIronBar();
    expect(f.actions).toEqual([]);
    await resolver.ensureIronBar(2);
    expect(f.bag).toEqual([ironBar, 333, ironBar]);
    expect(f.bank.get(ironBar)).toBe(2);
    expect(f.actions).toEqual(['withdraw 2351']);
});

test('iron item goal banks coal, mines after impurities and stops on the requested bar', async () => {
    const f = training(['impure', 'impure', 'bar']);
    f.bag.push(453, 453);
    await createSupplyResolver(f.ctx).ensureIronBar();
    expect(f.bank.get(453)).toBe(4);
    expect(f.actions).toEqual(['withdraw 440', 'impure', 'withdraw 440', 'impure',
        'withdraw 1265', 'mine', 'mine', 'bar']);
    expect(f.bag).toContain(ironBar);
    expect(f.ctx.sdk.isBankOpen()).toBeFalse();
});

test('a partial iron bar order spends only the missing quantity and keeps the existing bar', async () => {
    const f = training(['bar']);
    f.bank.set(ironBar, 1);
    await createSupplyResolver(f.ctx).ensureIronBar(2);
    expect(f.bag).toEqual([ironBar, ironBar]);
    expect(f.bank.get(ironOre)).toBe(1);
    expect(f.actions).toEqual(['withdraw 2351', 'withdraw 440', 'bar']);
});

test('iron item production rejects a changed life and restricted inventory', async () => {
    const f = training(['death']);
    await expect(createSupplyResolver(f.ctx, { withdraw: false }).ensureIronBar()).rejects.toThrow('bankable');
    await expect(createSupplyResolver(f.ctx).ensureIronBar()).rejects.toThrow('Lost player');
});

test('multi-load Smithing training protects order stock and checks XP on return', async () => {
    const f = training(['bar']);
    const mine = spyOn(mining, 'mineResources').mockImplementation(async (_, task, target) => {
        expect(task).toBe('mine-iron-bank');
        expect(target).toBe(8 + 2 * Math.ceil((smithingXpForLevel(45) - f.skill.experience) / 312.5));
        f.bank.set(ironOre, Number(target));
        Object.assign(f.skill, { baseLevel: 45, level: 45, experience: smithingXpForLevel(45) });
    });
    try {
        await createSupplyResolver(f.ctx).trainSmithing(45, 8);
        expect(mine).toHaveBeenCalledTimes(1);
        expect(f.actions).toEqual([]);
    } finally {
        mine.mockRestore();
    }
});
