import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InventoryItem } from '../../../sdk/types';
import type { QuestContext } from './shared';
import { bankMerlinWildernessLoadout, leaveMerlinWilderness, prepareMerlinWilderness } from './merlins-crystal-wilderness.ts';

function item(slot: number, id: number, name: string, count = 1): InventoryItem {
    return { slot, id, name, count, optionsWithIndex: [] };
}

type BankCase = 'partial then stalled' | 'full' | 'empty' | 'equipped only' | 'backpack only' | 'partial deposit' | 'one stalled deposit'
    | 'bank unavailable' | 'bank stuck open' | 'deposits stalled' | 'unequip ignored' | 'life changed' | 'late item';

function bankFixture(scenario: BankCase) {
    const inventory = [item(0, 995, 'Coins', 1841), item(1, 35, 'Excalibur'), item(2, 32, 'Lit black candle'),
        item(3, 530, 'Bat bones'), ...Array.from({ length: 24 }, (_, i) => item(i + 4, 385, 'Shark'))];
    const equipment = [item(3, 1420, 'Iron mace'), item(13, 882, 'Bronze arrow', 113)];
    const state = {
        player: { lifeId: 1, isDead: false, worldX: 3253, worldZ: 3420, level: 0 },
        inventory: scenario === 'empty' || scenario === 'equipped only' ? [] : inventory,
        equipment: scenario === 'empty' || scenario === 'backpack only' ? [] : equipment,
    };
    const original = [...state.inventory, ...state.equipment];
    const deposited = new Map<number, number>();
    let open = false;
    let deposits = 0;
    const ctx = {
        sdk: {
            getState: () => state,
            isBankOpen: () => open,
            waitForTicks: async () => {
                if (scenario === 'late item' && !state.inventory.length && !state.equipment.length) {
                    state.inventory.push(item(0, 995, 'Coins'));
                }
                return state;
            },
        },
        bot: {
            openBank: async () => {
                open = scenario !== 'bank unavailable';
                return { success: open };
            },
            closeBank: async () => {
                open = scenario === 'bank stuck open';
                return { success: !open };
            },
            depositItem: async (target: InventoryItem, quantity: number) => {
                assert.ok(open);
                assert.equal(quantity, -1);
                assert.ok(state.inventory.includes(target));
                deposits++;
                if ((scenario === 'partial then stalled' && deposited.has(target.id)) ||
                    scenario === 'deposits stalled' || (scenario === 'one stalled deposit' && deposits === 1)) {
                    return { success: true }; // Acknowledgement without a changed inventory.
                }
                if (scenario === 'life changed') state.player.lifeId++;
                const matching = state.inventory.filter(i => i.id === target.id);
                const partial = (scenario === 'partial deposit' || scenario === 'partial then stalled') && matching.length > 1;
                const removed = partial ? [target] : matching;
                state.inventory = state.inventory.filter(i => !removed.includes(i));
                const count = removed.reduce((n, i) => n + i.count, 0);
                deposited.set(target.id, (deposited.get(target.id) ?? 0) + count);
                return { success: !partial, partial, amountDeposited: count };
            },
            unequipItem: async (target: InventoryItem) => {
                assert.ok(!open);
                assert.ok(state.inventory.length < 28);
                if (scenario !== 'unequip ignored') {
                    state.equipment = state.equipment.filter(i => i.slot !== target.slot);
                    state.inventory.push({ ...target, slot: state.inventory.length });
                }
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, state, original, deposited, isOpen: () => open, attempts: () => deposits };
}

for (const scenario of ['full', 'empty', 'equipped only', 'backpack only', 'partial deposit', 'one stalled deposit'] as const) {
    test(`Merlin banks the entire loadout before the Wilderness (${scenario})`, async () => {
        const bank = bankFixture(scenario);
        await bankMerlinWildernessLoadout(bank.ctx);
        assert.equal(bank.isOpen(), false);
        assert.deepEqual(bank.state.inventory, []);
        assert.deepEqual(bank.state.equipment, []);
        const expected = new Map<number, number>();
        for (const i of bank.original) expected.set(i.id, (expected.get(i.id) ?? 0) + i.count);
        assert.deepEqual(bank.deposited, expected);
    });
}

for (const [scenario, failure] of [
    ['bank unavailable', /open the bank/i],
    ['bank stuck open', /bank stayed open/i],
    ['deposits stalled', /could not bank/i],
    ['unequip ignored', /could not remove/i],
    ['life changed', /life changed/i],
    ['late item', /refusing to enter/i],
] as const) {
    test(`Merlin blocks Wilderness entry (${scenario})`, async () => {
        const bank = bankFixture(scenario);
        await assert.rejects(() => bankMerlinWildernessLoadout(bank.ctx), failure);
        if (scenario === 'deposits stalled') assert.equal(bank.attempts(), 3);
        if (scenario !== 'bank stuck open') assert.equal(bank.isOpen(), false);
    });
}

const westBank = [3185, 3436];
const approach = [[3212, 3515], [3212, 3550], [3212, 3584]];
const exit = [...approach].reverse().concat([westBank]);

function routeFixture(scenario: BankCase = 'empty', fault?: 'stall' | 'death' | 'inventory' | 'equipment') {
    const bank = bankFixture(scenario);
    const { player } = bank.state;
    const moves: number[][] = [];
    const loadouts: number[] = [];
    const place = (worldX: number, worldZ: number) => Object.assign(player, { worldX, worldZ });
    Object.assign(bank.ctx.bot, {
        travelTo: async ({ x, z }: { x: number; z: number }) => {
            assert.ok(player.worldZ < 3520, 'Cannot use unrestricted travel from the Wilderness');
            assert.deepEqual([x, z], westBank);
            moves.push([x, z]);
            place(x, z);
            return { success: true };
        },
        walkTo: async (x: number, z: number) => {
            assert.ok(!bank.isOpen());
            moves.push([x, z]);
            loadouts.push(bank.state.inventory.length + bank.state.equipment.length);
            if (fault !== 'stall') place(x, z);
            if (fault === 'death') player.lifeId++;
            if (z === 3515 && fault === 'inventory') bank.state.inventory.push(item(0, 35, 'Excalibur'));
            if (z === 3515 && fault === 'equipment') bank.state.equipment.push(item(3, 1420, 'Iron mace'));
            return { success: true };
        },
    });
    return { ...bank, moves, loadouts, place };
}

test('Merlin approaches from Varrock West carrying nothing and returns south to the bank', async () => {
    const route = routeFixture('full');
    await prepareMerlinWilderness(route.ctx);
    assert.deepEqual(route.moves, [westBank, ...approach]);
    assert.deepEqual(route.loadouts, [0, 0, 0]);
    route.place(3239, 3607);
    assert.equal(await leaveMerlinWilderness(route.ctx), true);
    assert.deepEqual(route.moves, [westBank, ...approach, ...exit]);
    assert.equal(await leaveMerlinWilderness(route.ctx), false);
});

test('Merlin resumes a southbound return without turning back north', async () => {
    const route = routeFixture();
    route.place(3212, 3568);
    assert.equal(await leaveMerlinWilderness(route.ctx), true);
    assert.deepEqual(route.moves, [[3212, 3550], [3212, 3515], westBank]);
});

test('A resumed Merlin carrying items inside the Wilderness exits and banks before re-entry', async () => {
    const route = routeFixture('full');
    route.place(3239, 3607);
    await prepareMerlinWilderness(route.ctx);
    assert.deepEqual(route.moves, [...exit, ...approach]);
    assert.deepEqual(route.loadouts.slice(exit.length), [0, 0, 0]);
});

for (const [fault, failure] of [['death', /life or floor changed/i], ['stall', /could not confirm/i]] as const) {
    test(`Merlin abandons stale return directions after a ${fault}`, async () => {
        const route = routeFixture('empty', fault);
        route.place(3239, 3607);
        await assert.rejects(() => leaveMerlinWilderness(route.ctx), failure);
        assert.deepEqual(route.moves, [[3212, 3584]]);
    });
}

test('A partial deposit followed by stalls keeps Merlin at the bank', async () => {
    const route = routeFixture('partial then stalled');
    await assert.rejects(() => prepareMerlinWilderness(route.ctx), /could not bank/i);
    assert.equal(route.deposited.get(385), 1);
    assert.deepEqual(route.moves, [westBank]);
});

for (const source of ['inventory', 'equipment'] as const) {
    test(`Merlin stops at the last safe waypoint if an item reappears in ${source}`, async () => {
        const route = routeFixture('full', source);
        await assert.rejects(() => prepareMerlinWilderness(route.ctx), /refusing to enter/i);
        assert.deepEqual(route.moves, [westBank, [3212, 3515]]);
    });
}
