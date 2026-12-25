import { expect, test } from 'bun:test';
import { createArtisanTrainer, nextYewBowRequirement } from './artisan-training';
import { createTaskUpdateCheckpoint, TaskUpdateAccepted } from '../update-checkpoint';
import { taskUpdateChannel } from '../../dashboard-task-update';
import type { QuestContext } from './shared';

test('an unstrung yew shortbow and bow string skip all three training steps', () => {
    const step = nextYewBowRequirement(goal => goal === 'unstrung' || goal === 'string');
    expect(step?.goal).toBe('bow');
    expect(step?.source.id).toBe('string-yew-shortbow');
});

test('an available yew log avoids Woodcutting even when Fletching needs training', () => {
    const met = new Set(['yew-log', 'string']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Fletching');
    met.add('Fletching');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('unstrung');
});

test('the yew log source calls for Woodcutting only when a log must be cut', () => {
    const met = new Set(['Fletching', 'string']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Woodcutting');
    met.add('Woodcutting');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('yew-log');
});

test('the bow string source requests Crafting only when the string is missing', () => {
    const met = new Set(['unstrung']);
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('Crafting');
    met.add('Crafting');
    expect(nextYewBowRequirement(goal => met.has(goal))?.goal).toBe('string');
    met.add('bow');
    expect(nextYewBowRequirement(goal => met.has(goal))).toBeUndefined();
});

const names: Record<number, string> = {
    56: 'Oak longbow (u)', 66: 'Yew longbow (u)', 855: 'Yew longbow', 1521: 'Oak logs', 1519: 'Willow logs',
    50: 'Shortbow (u)', 64: 'Maple shortbow (u)', 68: 'Yew shortbow (u)', 857: 'Yew shortbow', 946: 'Knife', 995: 'Coins',
    1351: 'Bronze axe', 1359: 'Rune axe', 1511: 'Logs', 1515: 'Yew logs', 1517: 'Maple logs', 1735: 'Shears', 1737: 'Wool',
    1759: 'Ball of wool', 1777: 'Bow string', 1779: 'Flax', 86: "Lucien's pendant",
};

function trainingFixture(skill: string, initial: number, gainsNeeded: number, startingItems: number[], bank: Record<number, number>,
    product?: { label: string; item: number; log: number }) {
    const inventory = startingItems.map((id, slot) => ({ id, slot, name: names[id]!, count: 1 }));
    const player = { worldX: 2981, worldZ: 3313, level: 0, lifeId: 1, isDead: false, combat: { inCombat: false } };
    const withdrawn: { id: number; amount: number }[] = [];
    const deposits: number[] = [];
    const depositRequests: { id: number; amount: number }[] = [];
    const limits = { deposit: Infinity, withdraw: Infinity, spinTimeouts: 0 };
    let spinAttempts = 0;
    let firstSpin: number[] | undefined;
    let bankVisits = 0;
    const drops: number[] = [];
    const route: [number, number, number][] = [];
    const climbs: number[] = [];
    let open = false;
    let gains = 0;
    let picked = 0;
    let logSlot = -1;
    const success = { success: true };
    function add(id: number) {
        const slot = Array.from({ length: 28 }, (_, index) => index)
            .find(index => !inventory.some(item => item.slot === index));
        if (slot === undefined) throw new Error('The backpack is full');
        inventory.push({ id, slot, name: names[id]!, count: 1 });
    }
    function remove(slot: number) {
        const index = inventory.findIndex(entry => entry.slot === slot);
        if (index < 0) throw new Error('Tried to consume an empty inventory slot');
        inventory.splice(index, 1);
    }
    const bankItems = () => Object.entries(bank).map(([id, count]) => ({ id: Number(id), count, name: names[Number(id)] }));

    const ctx = {
        sdk: {
            getInventory: () => inventory,
            getEquipment: () => [],
            getSkill: (name: string) => ({
                baseLevel: name === skill ? initial + Number(gains >= gainsNeeded) : 1,
                experience: name === skill ? gains : 0,
            }),
            getStateAge: () => 1,
            getState: () => ({ player: { ...player }, bank: { isOpen: open, items: bankItems() } }),
            getBankItems: bankItems,
            isBankOpen: () => open,
            scanNearbyLocs: async () => [
                { id: 2646, name: 'Flax', x: 2743, z: 3444, distance: 1, optionsWithIndex: [{ text: 'Pick', opIndex: 1 }] },
                { id: 2644, name: 'Spinning wheel', distance: 1 },
                { id: player.level === 0 ? 1747 : 1746, name: 'Ladder', x: 2715, z: 3470, distance: 1, reachable: true,
                    optionsWithIndex: [{ text: player.level === 0 ? 'Climb-up' : 'Climb-down', opIndex: 1 }] },
                { id: 1276, name: 'Tree', distance: 1 },
                { id: 1739, name: 'Staircase', x: 3204, z: 3207, distance: 1, reachable: true,
                    optionsWithIndex: [{ text: 'Climb-down', opIndex: 3 }] },
            ],
            sendInteractLoc: async () => {
                expect([player.worldX, player.worldZ, player.level]).toEqual([2742, 3444, 0]);
                add(1779);
                picked++;
                return success;
            },
            waitForCondition: async (check: (state: { player: typeof player }) => boolean) => {
                expect(check({ player })).toBe(true);
                return { player };
            },
            waitForTicks: async () => {},
            getDialog: () => ({ options: [{ text: product?.label ?? '15 Arrow Shafts', index: 4 }] }),
            sendUseItemOnItem: async (source: number, target: number) => {
                if (inventory.find(item => item.slot === source)?.id === 1777) {
                    expect(inventory.find(item => item.slot === target)?.id).toBe(product?.item ?? 68);
                    remove(source);
                    remove(target);
                    add(product?.item === 66 ? 855 : 857);
                    if (skill === 'Fletching') gains++;
                } else {
                    logSlot = target;
                }
                return success;
            },
            sendClickDialog: async () => {
                if (product) expect(inventory.find(item => item.slot === logSlot)?.id).toBe(product.log);
                remove(logSlot);
                if (product) add(product.item);
                gains++;
                return success;
            },
        },
        bot: {
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                Object.assign(player, { worldX: x, worldZ: z, level });
                route.push([x, z, level]);
                return success;
            },
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                route.push([x, z, player.level]);
                return success;
            },
            openBank: async () => { bankVisits++; open = true; return success; },
            closeBank: async () => { open = false; },
            depositItem: async ({ id }: { id: number }, amount = -1) => {
                const items = inventory.filter(item => item.id === id);
                const requested = amount === -1 ? items.length : amount;
                const transferred = Math.min(requested, limits.deposit);
                depositRequests.push({ id, amount });
                for (const item of items.slice(0, transferred)) {
                    deposits.push(id);
                    bank[id] = (bank[id] ?? 0) + 1;
                    remove(item.slot);
                }
                return { success: requested === transferred, message: 'partial deposit' };
            },
            dropItem: async ({ id }: { id: number }, amount: number | 'all' = 'all') => {
                const matching = inventory.filter(item => item.id === id);
                const quantity = amount === 'all' || amount === -1 ? matching.length : amount;
                for (const item of matching.slice(0, quantity)) {
                    drops.push(id);
                    remove(item.slot);
                }
                return success;
            },
            withdrawItem: async ({ id }: { id: number }, amount: number) => {
                withdrawn.push({ id, amount });
                const transferred = Math.min(amount, limits.withdraw);
                bank[id] = bank[id]! - transferred;
                for (let index = 0; index < transferred; index++) add(id);
                return { success: amount === transferred, message: 'partial withdrawal' };
            },
            useItemOnLoc: async ({ id, slot }: { id: number; slot: number }) => {
                spinAttempts++;
                firstSpin ??= inventory.map(item => item.id);
                if (spinAttempts <= limits.spinTimeouts) {
                    return { success: false, message: 'Timeout using Flax on Spinning wheel' };
                }
                remove(slot);
                add(id === 1779 ? 1777 : 1759);
                gains++;
                return success;
            },
            chopTree: async () => { add(1511); gains++; return success; },
            interactLoc: async ({ id }: { id: number }) => {
                player.level = id === 1747 ? 1 : 0;
                climbs.push(player.level);
                return success;
            },
            dismissBlockingUI: async () => {},
        },
    } as unknown as QuestContext;
    return {
        ctx, inventory, withdrawn, deposits, depositRequests, drops, route, climbs, limits, add, player,
        picked: () => picked, bankVisits: () => bankVisits, firstSpin: () => firstSpin,
        spinAttempts: () => spinAttempts,
    };
}

test.each([0, 4, 35])('Crafting from Falador uses Seers’ Village with %i banked flax', async banked => {
    const loadout = [995, 86, ...Array(20).fill(1777), ...Array(5).fill(1737), 1735];
    const fixture = trainingFixture('Crafting', 10, 26, loadout, { 1779: banked });

    await createArtisanTrainer(fixture.ctx, { keep: /^Lucien's pendant$/ }).trainCrafting(11);

    expect(fixture.withdrawn).toEqual(banked ? [{ id: 1779, amount: Math.min(banked, 26) }] : []);
    expect(fixture.picked()).toBe(26 - Math.min(banked, 26));
    const patchVisit: [number, number, number][] = banked < 26 ? [[2742, 3444, 0]] : [];
    expect(fixture.route).toEqual([[2725, 3493, 0], ...patchVisit, [2714, 3470, 0], [2712, 3471, 1]]);
    expect(fixture.climbs).toEqual([1, 0]);
    expect(fixture.deposits).toHaveLength(26);
    expect(fixture.inventory.map(item => item.id).sort((a, b) => a - b)).toEqual([86, 995, ...Array(26).fill(1777)]);
});

test('Crafting takes carried flax directly to the Seers’ Village wheel', async () => {
    const fixture = trainingFixture('Crafting', 10, 1, [1779], {});

    await createArtisanTrainer(fixture.ctx).trainCrafting(11);

    expect(fixture.route).toEqual([[2714, 3470, 0], [2712, 3471, 1]]);
    expect(fixture.climbs).toEqual([1, 0]);
    expect(fixture.withdrawn).toEqual([]);
    expect(fixture.picked()).toBe(0);
    expect(fixture.inventory.map(item => item.id)).toEqual([1777]);
});

test('Crafting below level 10 can withdraw a full load of banked wool', async () => {
    const fixture = trainingFixture('Crafting', 9, 25, [995, 1735], { 1737: 40 });

    await createArtisanTrainer(fixture.ctx).trainCrafting(10);

    expect(fixture.withdrawn).toEqual([{ id: 1737, amount: 26 }]);
    expect(fixture.inventory.filter(item => item.id === 1759)).toHaveLength(25);
});

test('Fletching takes all the logs that fit alongside its knife', async () => {
    const fixture = trainingFixture('Fletching', 1, 25, [946], { 1511: 40 });

    await createArtisanTrainer(fixture.ctx).trainFletching(2);

    expect(fixture.withdrawn).toEqual([{ id: 1511, amount: 27 }]);
    expect(fixture.inventory.filter(item => item.id === 1511)).toHaveLength(2);
});

test('Woodcutting banks the full load of logs before returning to cut', async () => {
    const fixture = trainingFixture('Woodcutting', 1, 26, [1351, ...Array(27).fill(1511)], {});

    await createArtisanTrainer(fixture.ctx).trainWoodcutting(2);

    expect(fixture.deposits).toEqual(Array(27).fill(1511));
    expect(fixture.inventory.filter(item => item.id === 1511)).toHaveLength(26);
});

test('Ikov still withdraws just one flax to finish a carried unstrung bow', async () => {
    const fixture = trainingFixture('Crafting', 10, 100, [68], { 1779: 40 });

    await createArtisanTrainer(fixture.ctx).ensureYewShortbow();

    expect(fixture.withdrawn).toEqual([{ id: 1779, amount: 1 }]);
    expect(fixture.route).toEqual([[2725, 3493, 0], [2714, 3470, 0], [2712, 3471, 1]]);
    expect(fixture.climbs).toEqual([1, 0]);
    expect(fixture.inventory.map(item => item.id)).toEqual([857]);
});

test.each(['bank', 'drop'] as const)('selected Maple shortbows use a full load and %s the finished bows', async mode => {
    const run = trainingFixture('Fletching', 55, 28, [946, ...Array(27).fill(1517)], { 1517: 5, 1511: 40 },
        { label: 'Maple Short Bow', item: 64, log: 1517 });

    await createArtisanTrainer(run.ctx).trainFletching(56, { tree: 'maple', product: 'shortbow', mode });

    expect(run.withdrawn).toEqual([{ id: 1517, amount: 5 }]);
    expect(run.deposits).toEqual(mode === 'bank' ? Array(27).fill(64) : []);
    expect(run.drops).toEqual(mode === 'drop' ? Array(27).fill(64) : []);
    expect(run.inventory.some(item => item.id === 946)).toBe(true);
});

function trackFletchingStart(ctx: QuestContext) {
    const observed = { visits: 0, firstCut: undefined as number[] | undefined };
    const open = ctx.bot.openBank.bind(ctx.bot);
    const cut = ctx.sdk.sendUseItemOnItem.bind(ctx.sdk);
    ctx.bot.openBank = (...args) => {
        observed.visits++;
        return open(...args);
    };
    ctx.sdk.sendUseItemOnItem = (...args) => {
        observed.firstCut ??= ctx.sdk.getInventory().map(item => item.id);
        return cut(...args);
    };
    return observed;
}

test.each(['bank', 'drop'] as const)('standalone Fletching banks surplus before its first cut in %s mode', async mode => {
    const surplus = [86, 946, 995, 1351, 1515, 1779, 50];
    const run = trainingFixture('Fletching', 12, 1, [946, 1359, 1511, ...surplus], {},
        { label: 'Short Bow', item: 50, log: 1511 });

    const observed = trackFletchingStart(run.ctx);
    await createArtisanTrainer(run.ctx).trainFletching(13, { tree: 'normal', product: 'shortbow', mode });

    expect(observed.firstCut?.sort((a, b) => a - b)).toEqual([946, 1359, 1511]);
    expect(run.deposits.sort((a, b) => a - b)).toEqual(surplus.sort((a, b) => a - b));
    expect(run.drops).toEqual([]);
    expect(observed.visits).toBe(1);
});

test('standalone Fletching banks unrelated items, gets a knife, and fills the other 27 slots in one visit', async () => {
    const run = trainingFixture('Fletching', 1, 1, [995, 86, 1779, 1515], { 946: 1, 1511: 40 });

    const observed = trackFletchingStart(run.ctx);
    await createArtisanTrainer(run.ctx).trainFletching(2, { tree: 'auto', product: 'auto', mode: 'bank' });

    expect(run.withdrawn).toEqual([{ id: 946, amount: 1 }, { id: 1511, amount: 27 }]);
    expect(observed.firstCut).toEqual([946, ...Array(27).fill(1511)]);
    expect(observed.visits).toBe(1);
});

test('standalone Fletching deposits one log to make room for a missing knife in a full input load', async () => {
    const run = trainingFixture('Fletching', 65, 1, Array(28).fill(1515), { 946: 1 },
        { label: 'Yew Short Bow', item: 68, log: 1515 });

    const observed = trackFletchingStart(run.ctx);
    await createArtisanTrainer(run.ctx).trainFletching(66, { tree: 'yew', product: 'shortbow', mode: 'bank' });

    expect(run.deposits).toEqual([1515]);
    expect(run.withdrawn).toEqual([{ id: 946, amount: 1 }]);
    expect(observed.firstCut).toHaveLength(28);
    expect(observed.visits).toBe(1);
});

test('Fletching resumes a ready partial batch without opening the bank', async () => {
    const run = trainingFixture('Fletching', 12, 1, [946, 1511, 1511], { 1511: 30 },
        { label: 'Short Bow', item: 50, log: 1511 });

    const observed = trackFletchingStart(run.ctx);
    await createArtisanTrainer(run.ctx).trainFletching(13, { tree: 'normal', product: 'shortbow', mode: 'bank' });

    expect(observed.firstCut).toEqual([946, 1511, 1511]);
    expect(observed.visits).toBe(0);
});

test('Fletching retries only the remaining quantities after partial bank transfers', async () => {
    const run = trainingFixture('Fletching', 12, 1, [946, 946, 946, 86, 86, 1511], { 1511: 3 },
        { label: 'Short Bow', item: 50, log: 1511 });
    run.limits.deposit = 1;
    run.limits.withdraw = 2;

    const observed = trackFletchingStart(run.ctx);
    await createArtisanTrainer(run.ctx).trainFletching(13, { tree: 'normal', product: 'shortbow', mode: 'bank' });

    expect(run.depositRequests).toEqual([{ id: 946, amount: 2 }, { id: 946, amount: 1 }, { id: 86, amount: -1 }, { id: 86, amount: -1 }]);
    expect(run.withdrawn).toEqual([{ id: 1511, amount: 3 }, { id: 1511, amount: 1 }]);
    expect(observed.firstCut).toEqual([946, 1511, 1511, 1511, 1511]);
    expect(observed.visits).toBe(1);
});

test('Crafting banks old products once per type and tops up a partial flax load with available stock', async () => {
    const run = trainingFixture('Crafting', 10, 1, [1779, 1777, 1777, 946, 1735], { 1779: 4 });

    await createArtisanTrainer(run.ctx).trainStandaloneCrafting(11);

    expect(run.depositRequests).toEqual([{ id: 1777, amount: -1 }, { id: 946, amount: -1 }, { id: 1735, amount: -1 }]);
    expect(run.withdrawn).toEqual([{ id: 1779, amount: 4 }]);
    expect(run.firstSpin()).toEqual(Array(5).fill(1779));
    expect(run.picked()).toBe(0);
    expect(run.bankVisits()).toBe(1);
});

test('Crafting fills an initially empty flax load from the bank and patch', async () => {
    const run = trainingFixture('Crafting', 10, 1, [], { 1779: 4 });

    await createArtisanTrainer(run.ctx).trainStandaloneCrafting(11);

    expect(run.withdrawn).toEqual([{ id: 1779, amount: 4 }]);
    expect(run.picked()).toBe(24);
    expect(run.firstSpin()).toEqual(Array(28).fill(1779));
    expect(run.bankVisits()).toBe(1);
});

test('Crafting uses a ready flax load and leaves the bank alone on resume', async () => {
    const run = trainingFixture('Crafting', 10, 1, [1779], { 1779: 30 });

    await createArtisanTrainer(run.ctx).trainStandaloneCrafting(11);

    expect(run.firstSpin()).toEqual([1779]);
    expect(run.bankVisits()).toBe(0);
});

test('Crafting retries one unconfirmed spin and verifies that flax becomes bow string', async () => {
    const run = trainingFixture('Crafting', 10, 1, [1779], {});
    run.limits.spinTimeouts = 1;

    await createArtisanTrainer(run.ctx).trainStandaloneCrafting(11);

    expect(run.spinAttempts()).toBe(2);
    expect(run.inventory.map(item => item.id)).toEqual([1777]);
});

test('Crafting still fails after two consecutive unconfirmed spins', async () => {
    const run = trainingFixture('Crafting', 10, 1, [1779], {});
    run.limits.spinTimeouts = 2;

    await expect(createArtisanTrainer(run.ctx).trainStandaloneCrafting(11))
        .rejects.toThrow('Could not verify spinning Flax');
    expect(run.spinAttempts()).toBe(2);
    expect(run.inventory.map(item => item.id)).toEqual([1779]);
});

test('Crafting reports a blocked deposit from its preparation phase before spinning', async () => {
    const run = trainingFixture('Crafting', 10, 1, [1779, 995], {});
    run.limits.deposit = 0;

    await expect(createArtisanTrainer(run.ctx).trainStandaloneCrafting(11))
        .rejects.toThrow('Crafting preparation for Flax: Could not reconcile Coins: partial deposit');

    expect(run.firstSpin()).toBeUndefined();
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
});

test('a banked Fletching goal skips tool preparation and credits the final partial load', async () => {
    const method = { tree: 'maple', product: 'shortbow', mode: 'bank' } as const;
    const product = { label: 'Maple Short Bow', item: 64, log: 1517 };
    const ready = trainingFixture('Fletching', 55, 10, [], { 64: 250 }, product);
    await createArtisanTrainer(ready.ctx).trainFletching(Infinity, method, 250);
    expect(ready.withdrawn).toEqual([]);
    expect(ready.deposits).toEqual([]);
    const bank = { 64: 248, 1517: 12 };
    const run = trainingFixture('Fletching', 55, 10, [946], bank, product);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, method, 250);
    expect(run.deposits).toEqual([64, 64]);
    expect(bank[64]).toBe(250);
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
});

test('stringing checks already banked bows and fits fourteen pairs without withdrawing a knife', async () => {
    const selection = { tree: 'yew', product: 'strung-shortbow', mode: 'bank' } as const;
    const ready = trainingFixture('Fletching', 65, 1, [], { 857: 14 });
    await createArtisanTrainer(ready.ctx).trainFletching(Infinity, selection, 14);
    expect(ready.withdrawn).toEqual([]);

    const bank = { 68: 20, 946: 1 };
    const run = trainingFixture('Fletching', 65, 14, Array(28).fill(1777), bank);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, selection, 14);
    expect(run.withdrawn).toEqual([{ id: 68, amount: 14 }]);
    expect(run.deposits).toEqual([...Array(14).fill(1777), ...Array(14).fill(857)]);
    expect(run.ctx.sdk.getBankItems().find(item => item.id === 857)?.count).toBe(14);
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
});

test('stringing in drop mode drops the newly made bow and retains the finished bows already held', async () => {
    const run = trainingFixture('Fletching', 65, 1, [68, 1777, 857, 857], {});
    await createArtisanTrainer(run.ctx).trainFletching(66, { tree: 'yew', product: 'strung-shortbow', mode: 'drop' });
    expect(run.drops).toEqual([857]);
    expect(run.ctx.sdk.getInventory().map(item => item.id)).toEqual([857, 857]);
    expect(run.bankVisits()).toBe(0);
});

test('fixed-method Crafting counts only the selected output and banks the final partial load', async () => {
    const bank = { 1759: 500, 1777: 249, 1779: 10 };
    const run = trainingFixture('Crafting', 10, 10, [], bank);
    await createArtisanTrainer(run.ctx).trainStandaloneCrafting(Infinity, 'spin-flax-bank', 250);
    expect(run.deposits).toEqual([1777]);
    expect(bank[1777]).toBe(250);
    expect(bank[1759]).toBe(500);
    expect(run.ctx.sdk.isBankOpen()).toBe(false);
});

test.each(['before', 'after'] as const)('oak longbows recover from combat %s a dialog click without losing the load', async when => {
    const run = trainingFixture('Fletching', 26, 1, [1351, 946, ...Array(26).fill(1521)], {},
        { label: 'Oak Long Bow', item: 56, log: 1521 });
    const { sdk } = run.ctx;
    const read = sdk.getState;
    let fighting = when === 'before';
    let clicks = 0;
    sdk.getState = () => {
        const state = read()!;
        Object.assign(state.player!, { worldX: 3115, worldZ: 3242, combat: { inCombat: fighting } });
        return state;
    };
    const click = sdk.sendClickDialog;
    sdk.sendClickDialog = async index => {
        expect(fighting).toBe(false);
        if (++clicks === 1 && when === 'after') {
            fighting = true;
            return { success: true, message: 'dispatched' };
        }
        return click(index);
    };
    const travel = run.ctx.bot.travelTo;
    run.ctx.bot.travelTo = async (...args) => {
        const result = await travel(...args);
        fighting = false;
        return result;
    };
    await createArtisanTrainer(run.ctx).trainFletching(27, { tree: 'auto', product: 'auto', mode: 'bank' });
    expect(run.route).toEqual([[3092, 3243, 0]]);
    expect(run.inventory.filter(item => item.id === 1521)).toHaveLength(25);
    expect(run.inventory.filter(item => item.id === 56)).toHaveLength(1);
    expect(run.bankVisits()).toBe(0);
});

test.each(['none', 'logs', 'bows'] as const)('yew longbows train Woodcutting only on a verified shortage (%s)', async stock => {
    const bank = { 1777: 1, 946: 1, 1515: Number(stock === 'logs'), 66: Number(stock === 'bows') };
    const run = trainingFixture('Fletching', 70, 2, [1351], bank,
        { label: 'Yew Long Bow', item: 66, log: 1515 });
    const { sdk } = run.ctx;
    const read = sdk.getSkill;
    const chops: number[] = [];
    sdk.getSkill = name => name === 'Woodcutting'
        ? { name, level: 59 + chops.length, baseLevel: 59 + chops.length, experience: chops.length }
        : read(name);
    sdk.getNearbyPlayers = () => [];
    sdk.scanNearbyLocs = async () => [{
        id: chops.length ? 1309 : 1308, x: run.player.worldX, z: run.player.worldZ, distance: 1,
    }] as Awaited<ReturnType<typeof sdk.scanNearbyLocs>>;
    sdk.sendInteractLoc = async (_x, _z, id) => {
        expect(sdk.isBankOpen()).toBe(false);
        expect(chops.length).toBeLessThan(2);
        chops.push(id);
        run.add(id === 1308 ? 1519 : 1515);
        return { success: true, message: 'Chopped' };
    };
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, { tree: 'yew', product: 'strung-longbow', mode: 'bank' }, 1);
    expect(chops).toEqual(stock === 'none' ? [1308, 1309] : []);
    expect(run.deposits).toContain(855);
    expect(sdk.isBankOpen()).toBe(false);
});

test('combat recovery rechecks the player before using a knife and tries a second route if needed', async () => {
    const run = trainingFixture('Fletching', 26, 1, [946, 1521], {}, { label: 'Oak Long Bow', item: 56, log: 1521 });
    const combat = { inCombat: true };
    Object.assign(run.player, { combat });
    let attempts = 0;
    run.ctx.bot.travelTo = async () => {
        if (++attempts === 1) throw new Error('Unreachable');
        combat.inCombat = false;
        return { success: true, message: 'Reached the bank' };
    };
    await createArtisanTrainer(run.ctx).trainFletching(27, { tree: 'oak', product: 'longbow', mode: 'drop' });
    expect(attempts).toBe(2);
    expect(run.inventory.map(i => i.id)).toEqual([946, 56]);
});

test('combat recovery cannot act on stale state or count an unchanged log as progress', async () => {
    const run = trainingFixture('Fletching', 26, 1, [946, 1521], {}, { label: 'Oak Long Bow', item: 56, log: 1521 });
    Object.assign(run.player, { combat: { inCombat: true } });
    run.ctx.sdk.getStateAge = () => 11_000;
    const cut = trackFletchingStart(run.ctx);
    await expect(createArtisanTrainer(run.ctx).trainFletching(27, { tree: 'oak', product: 'longbow', mode: 'bank' }))
        .rejects.toThrow('fresh state');
    expect(cut.firstCut).toBeUndefined();
    expect(run.inventory.map(i => i.id)).toEqual([946, 1521]);
});

test.each(['combat', 'dead', 'life', 'stale', 'unknown', 'string'] as const)(
    'Fletching rechecks the player after dismissing UI before using items (%s)', async change => {
        const stringing = change === 'string';
        const run = stringing ? trainingFixture('Fletching', 65, 1, [68, 1777], {}) :
            trainingFixture('Fletching', 26, 1, [946, 1521], {}, { label: 'Oak Long Bow', item: 56, log: 1521 });
        const {player,ctx} = run;
        player.combat.inCombat = true;
        const travel = ctx.bot.travelTo;
        ctx.bot.travelTo = async (...args) => {
            player.combat.inCombat = false;
            return travel(...args);
        };
        let dismissals = 0, actions = 0;
        const dismiss = ctx.bot.dismissBlockingUI;
        ctx.bot.dismissBlockingUI = async (...args) => {
            if (++dismissals === 2) {
                if (change === 'dead') player.isDead = true;
                else if (change === 'life') player.lifeId++;
                else if (change === 'stale') ctx.sdk.getStateAge = () => 11000;
                else if (change === 'unknown') Reflect.deleteProperty(player,'combat');
                else player.combat.inCombat = true;
            }
            return dismiss(...args);
        };
        ctx.sdk.sendUseItemOnItem = async () => { actions++; throw Error('unsafe item dispatch'); };
        const trainer = createArtisanTrainer(ctx);
        await expect(stringing ? trainer.trainFletching(66, {tree:'yew',product:'strung-shortbow',mode:'drop'}) :
            trainer.trainFletching(27, {tree:'oak',product:'longbow',mode:'bank'})).rejects.toThrow('Fletching');
        expect(dismissals).toBe(2);
        expect(actions).toBe(0);
    });

test('Fletching rejects a changed life between using the knife and choosing a recipe', async () => {
    const run = trainingFixture('Fletching', 26, 1, [946, 1521], {}, { label: 'Oak Long Bow', item: 56, log: 1521 });
    const {sdk} = run.ctx;
    const use = sdk.sendUseItemOnItem;
    sdk.sendUseItemOnItem = async (...args) => {
        const result = await use(...args);
        run.player.lifeId++;
        return result;
    };
    let clicks = 0;
    sdk.sendClickDialog = async () => { clicks++; throw Error('unsafe recipe dispatch'); };
    await expect(createArtisanTrainer(run.ctx).trainFletching(27, {tree:'oak',product:'longbow',mode:'bank'}))
        .rejects.toThrow('fresh state');
    expect(clicks).toBe(0);
});

const yewLongbows = { tree: 'yew', product: 'longbow', mode: 'bank' } as const;
const strungYews = { ...yewLongbows, product: 'strung-longbow' } as const;
const yewRecipe = { label: 'Yew Long Bow', item: 66, log: 1515 };

function bowBatchFixture(bank: Record<number, number>, interruptAfter = Infinity) {
    const run = trainingFixture('Fletching', 90, interruptAfter, [], bank, yewRecipe);
    const { sdk, bot } = run.ctx;
    const use = sdk.sendUseItemOnItem;
    const cut = sdk.sendClickDialog;
    const success = { success: true, message: 'ok' };
    const queued: number[] = [];
    const strung: number[] = [];
    let tick = 0, pending = 0, made = 0, interrupted = false;
    const choices = ['Make X', 'Make 10', 'Make 5', 'Yew Short Bow', 'Make X', 'Make 10', 'Make 5', 'Yew Long Bow'];
    sdk.getDialog = () => ({
        isOpen: interrupted,
        isWaiting: false,
        options: (interrupted ? ['Click here to continue'] : choices).map((text, i) => ({ index: i + 1, text })),
    });
    sdk.sendClickDialog = async index => {
        expect(index).toBe(5);
        expect(interrupted).toBe(false);
        return success;
    };
    sdk.sendCountDialog = async amount => {
        expect(pending).toBe(0);
        queued.push(amount);
        pending = amount;
        return success;
    };
    bot.dismissBlockingUI = async () => { interrupted = false; };
    sdk.sendUseItemOnItem = async (source, target) => {
        if (run.inventory.find(i => i.slot === source)?.id === 1777) strung.push(tick);
        return use(source, target);
    };
    sdk.waitForTicks = async (ticks = 1) => {
        tick += ticks;
        if (pending) {
            const slot = (id: number) => run.inventory.find(i => i.id === id)!.slot;
            await use(slot(946), slot(1515));
            await cut(8);
            pending--;
            if (++made === interruptAfter) {
                interrupted = true;
                pending = 0;
            }
        }
        return sdk.getState()!;
    };
    return { ...run, queued, strung };
}

// Fleet Desk can publish the closed bank on a new revision of the same tick.
function bankTickFixture(closeTicks: number) {
    const run = bowBatchFixture({ 946: 1, 1515: 26, 1777: 26 });
    const { sdk, bot } = run.ctx;
    const state = sdk.getState, close = bot.closeBank, wait = sdk.waitForTicks, use = sdk.sendUseItemOnItem;
    let tick = 100;
    const closes: number[] = [], knives: number[] = [];
    sdk.getState = () => ({ ...state()!, tick });
    bot.closeBank = async () => {
        closes.push(tick);
        tick += closeTicks;
        return close();
    };
    sdk.waitForTicks = async (n = 1) => {
        tick += n;
        return wait(n);
    };
    sdk.sendUseItemOnItem = async (source, target) => {
        if (run.inventory.find(i => i.slot === source)?.id === 946) {
            expect(sdk.isBankOpen()).toBe(false);
            knives.push(tick);
        }
        return use(source, target);
    };
    return { ...run, closes, knives };
}

test.each([0, 1, 2])('a bank close taking %i ticks never cancels the next bow dialog or adds a redundant wait', async ticks => {
    const run = bankTickFixture(ticks);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 26);
    expect(run.knives.map((t, i) => t - run.closes[i]!)).toEqual(Array(2).fill(Math.max(1, ticks)));
    expect(run.queued).toEqual([13, 13]);
    expect(run.deposits.filter(id => id === 855)).toHaveLength(26);
});

test('unstrung bows also wait for the tick after a same-tick bank close', async () => {
    const run = bankTickFixture(0);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, yewLongbows, 13);
    expect(run.knives).toEqual([run.closes[0]! + 1]);
});

test('a life change on the bank close tick stops the first knife action', async () => {
    const run = bankTickFixture(0);
    const wait = run.ctx.sdk.waitForTicks;
    run.ctx.sdk.waitForTicks = async n => {
        run.player.lifeId++;
        return wait(n);
    };
    await expect(createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 13)).rejects.toThrow('fresh state');
    expect(run.knives).toEqual([]);
});

test.each(['restock', 'cut', 'string'] as const)('a safe update during %s resumes the same bow target without repeating work', async stage => {
    const run = bankTickFixture(0);
    const { sdk, bot } = run.ctx;
    const state = sdk.getState;
    sdk.getState = () => {
        const s = state()!;
        Object.assign(s.player!, { hp: 99, maxHp: 99 });
        s.player!.combat = { ...s.player!.combat, lastDamageTick: -1 };
        return Object.assign(s, { inGame: true, modalOpen: sdk.isBankOpen(), interface: { isOpen: sdk.isBankOpen() },
            dialog: sdk.getDialog(), shop: { isOpen: false } });
    };
    let receive: (message: unknown) => void = () => {};
    const parent = taskUpdateChannel(message => receive(message));
    let publish = () => {};
    const child = createTaskUpdateCheckpoint({
        getState: sdk.getState, getStateAge: sdk.getStateAge,
        onStateUpdate(listener) {
            publish = () => listener(sdk.getState()!);
            return () => { publish = () => {}; };
        },
    }, {
        subscribe(listener) { receive = listener; return () => { receive = () => {}; }; },
        send(message) {
            parent.receive(message);
            if (message.type === 'fleet-update-ready') {
                parent.commit(message.id);
                void sdk.waitForTicks(1).then(() => publish());
            }
            return true;
        },
    });
    const close = bot.closeBank, queue = sdk.sendCountDialog, use = sdk.sendUseItemOnItem;
    if (stage === 'restock') bot.closeBank = async () => { parent.request('release'); return close(); };
    if (stage === 'cut') sdk.sendCountDialog = async n => { parent.request('release'); return queue(n); };
    if (stage === 'string') sdk.sendUseItemOnItem = async (from, to) => {
        if (run.inventory.find(i => i.slot === from)?.id === 1777) parent.request('release');
        return use(from, to);
    };
    const trainer = createArtisanTrainer(run.ctx, { checkpoint: child.atBoundary });
    await expect(trainer.trainFletching(Infinity, strungYews, 13)).rejects.toBeInstanceOf(TaskUpdateAccepted);
    expect(parent.state().checkpoint?.phase).toBe('accepted');
    child.close();
    expect(sdk.isBankOpen()).toBe(false);
    expect(run.queued).toEqual(stage === 'restock' ? [] : [13]);
    expect(run.strung).toHaveLength(stage === 'string' ? 5 : 0);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 13);
    expect(run.queued).toEqual([13]);
    expect(run.strung).toHaveLength(13);
    expect(run.deposits.filter(id => id === 855)).toHaveLength(13);
});

test('Make X restarts only the unfinished cuts after a level-up and stops at the bank deficit', async () => {
    const bank = { 946: 1, 1515: 40, 66: 23 };
    const run = bowBatchFixture(bank, 21);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, yewLongbows, 50);
    expect(run.queued).toEqual([27, 6]);
    expect(bank[1515]).toBe(13);
    expect(bank[66]).toBe(50);
});

test('cuts a load before stringing in groups of five and preserves excess supply', async () => {
    const bank = { 946: 1, 1515: 40, 1777: 40, 855: 5 };
    const run = bowBatchFixture(bank);
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 18);
    expect(run.queued).toEqual([13]);
    expect(run.strung).toEqual([...Array(5).fill(14), ...Array(5).fill(15), ...Array(3).fill(16)]);
    expect(bank).toEqual({ 946: 0, 1515: 27, 1777: 27, 855: 18 });
});

test('stringing replans moved slots after the first five pairs', async () => {
    const bank = { 66: 14, 1777: 14, 855: 0 };
    const run = bowBatchFixture(bank);
    const { sdk } = run.ctx;
    const wait = sdk.waitForTicks;
    sdk.waitForTicks = async ticks => {
        if (run.strung.length === 5) {
            const bow = run.inventory.find(i => i.id === 66)!;
            const string = run.inventory.find(i => i.id === 1777)!;
            [string.slot, bow.slot] = [bow.slot, string.slot];
        }
        return wait(ticks);
    };
    await createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 14);
    expect(run.strung).toEqual([...Array(5).fill(0), ...Array(5).fill(1), ...Array(4).fill(2)]);
    expect(bank[855]).toBe(14);
});

test('a new life stops the next stringing group even when inventory slots still match', async () => {
    const run = bowBatchFixture({ 66: 14, 1777: 14 });
    run.ctx.sdk.waitForTicks = async () => {
        run.player.lifeId++;
        return run.ctx.sdk.getState()!;
    };
    await expect(createArtisanTrainer(run.ctx).trainFletching(Infinity, strungYews, 14)).rejects.toThrow('fresh state');
    expect(run.strung).toHaveLength(5);
});
