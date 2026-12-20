import { handleWorkerRequest } from './dashboard-worker-api';
import { expect, test } from 'bun:test';
import { itemOrders } from './dashboard-item-orders';
import { itemMetadata, runItemCommand } from './dashboard-command-actions';
import { parseFleetCommand, type ItemCommand } from './dashboard-commands';

const names = ['Scout', 'Mage', 'Smith', 'Miner'];
const order = (action: ItemCommand['action'], item = '1275', quantity = 1): ItemCommand => ({
    action,
    items: action === 'visit-bank' ? [] : [{ item, quantity, noted: false }],
});
const execution = { immediate: false, report() {}, log() {} };
type Session = Parameters<typeof runItemCommand>[0];

test('inventory commands require an exact ID and unambiguous quantity', () => {
    for (const action of ['equip', 'unequip', 'eat', 'drop', 'visit-bank'] as const) {
        expect(parseFleetCommand(order(action))).toEqual(order(action));
    }
    for (const bad of [
        order('eat', 'Shark'),
        order('equip', '65536'),
        order('unequip', '131', -1),
        order('drop', '563', 0),
        { action: 'visit-bank', items: order('eat').items },
        { action: 'drop', items: [{ item: '1515', quantity: 1, noted: true }] },
    ])
        expect(parseFleetCommand(bad)).toBeNull();
});

test('typed steps preserve wait boundaries, notes, exact tiles, and recipient flags alongside item actions', () => {
    const deferred = { action: 'withdraw', queueAtBank: true, items: [{ item: '2353', label: 'Steel bar', quantity: 40, noted: true }] };
    const travel = { action: 'travel', x: 3185, y: 3436, level: 0 };
    const trade = { action: 'trade', partner: 'Mage', bankRecipientItems: true, items: [{ item: '563', quantity: 20, noted: false }] };
    const mixed = [
        { b: 0, kind: 'Custom', step: deferred },
        { b: 0, kind: 'Withdraw', k: 563, n: 20 },
        { b: 0, kind: 'Custom', step: travel },
        { b: 0, kind: 'Custom', step: trade, to: [1] },
    ];
    const [{ payload }] = itemOrders(mixed, names, 4) as any[];
    expect(payload.action).toBe('sequence');
    expect(payload.steps).toHaveLength(4);
    expect(payload.steps[0]).toEqual({ action: 'withdraw', queueAtBank: true, items: [{ item: '2353', quantity: 40, noted: true }] });
    expect(payload.steps[1].queueAtBank).toBeUndefined();
    expect(payload.steps[2]).toEqual(travel);
    expect(payload.steps[3]).toEqual(trade);
    for (const step of payload.steps) expect(parseFleetCommand(step)).not.toBeNull();
    expect(() => itemOrders(mixed, names, 3)).toThrow('limit');
    expect(() => itemOrders([...mixed, { b: 1, kind: 'Visit bank' }], names, 8)).toThrow('two queues');
});

test('bulk commands, equipment swaps and distributed bank transfers retain exact IDs and order', () => {
    const actions = [
        { b: 0, kind: 'Deposit', k: 1515, n: 8 },
        { b: 0, kind: 'Deposit', k: 453, n: 2 },
        { b: 0, kind: 'Equip', source: 'bank', k: 1275, n: 1 },
        { b: 0, kind: 'Transfer', k: 385, n: 10, to: [1, 2, 3] },
    ];
    const [{ payload }] = itemOrders(actions, names, 8) as any[];
    expect(payload.steps.map((s: any) => s.action)).toEqual(['deposit', 'withdraw', 'equip', 'trade', 'trade', 'trade']);
    expect(payload.steps[0].items.map((i: any) => i.item)).toEqual(['1515', '453']);
    for (const step of payload.steps) expect(parseFleetCommand(step)).toEqual(step);
    expect(() => itemOrders(actions, names, 5)).toThrow('limit');
    expect(() => itemOrders([...actions, { b: 1, kind: 'Deposit', k: 385, n: 1 }], names, 8)).toThrow('two queues');
    expect(
        itemOrders(
            actions.slice(0, 2).map((a, b) => ({ ...a, b })),
            names,
            8,
        ),
    ).toHaveLength(2);
});

test('catalog reads worn positions, notes and stackability from game content', async () => {
    const catalog = await itemMetadata();
    expect(catalog.worn[1275]).toBe('righthand');
    expect(catalog.stackable).toContain(563);
    expect(catalog.stackable).not.toContain(385);
    expect(catalog.notes[1515]).toBe(1516);
});

function fixture() {
    const pick = { slot: 0, id: 1275, count: 1, name: 'Rune pickaxe', optionsWithIndex: [{ opIndex: 2, text: 'Wield' }] };
    const bronze = { ...pick, slot: 3, id: 1265, name: 'Bronze pickaxe' };
    const state = {
        player: {},
        inGame: true,
        inventory: [pick],
        equipment: [bronze],
        modalOpen: false,
        bank: { isOpen: false, items: [] },
        dialog: { isOpen: false },
        shop: { isOpen: false },
    };
    const sdk = {
        getState: () => state,
        getInventory: () => state.inventory,
        getEquipment: () => state.equipment,
        waitForCondition: async (check: (s: typeof state) => boolean) => {
            if (!check(state)) throw Error('No observed change');
        },
        sendDropItem: async () => {
            state.inventory = [];
            return { success: true };
        },
        sendUseItem: async () => {
            state.inventory.shift();
            return { success: true };
        },
    };
    const bot = {
        equipItem: async () => {
            state.inventory = [bronze];
            state.equipment = [pick];
            return { success: true };
        },
        unequipItem: async () => {
            state.inventory.push(...state.equipment);
            state.equipment = [];
            return { success: true };
        },
        openBank: async () => {
            state.bank.isOpen = true;
            return { success: true };
        },
        closeBank: async () => {
            state.bank.isOpen = false;
            return { success: true };
        },
    };
    let effects = 0;
    const run = (cmd: ItemCommand) =>
        runItemCommand({ name: 'Scout', bot, sdk } as unknown as Session, cmd, () => effects++, execution);
    return { pick, bot, state, run, effects: () => effects };
}
test('swap confirms the worn item and returns the old tool, then removes the new one', async () => {
    const { state, run } = fixture();
    expect((await run(order('equip'))).status).toBe('succeeded');
    expect(state.inventory[0]?.id).toBe(1265);
    expect((await run(order('unequip'))).status).toBe('succeeded');
    expect(state.equipment).toHaveLength(0);
    expect(state.inventory.map((i) => i.id)).toEqual([1265, 1275]);
});
test('a stale selection or unconfirmed equip never reports success', async () => {
    const { run, bot, effects } = fixture();
    await expect(run(order('equip', '123'))).rejects.toThrow('no longer');
    expect(effects()).toBe(0);
    bot.equipItem = async () => ({ success: true });
    await expect(run(order('equip'))).rejects.toThrow('No observed change');
    expect(effects()).toBe(1);
});
test('dropping a partial or changed stack and eating a non-food item are rejected before effects', async () => {
    const { run, pick, effects } = fixture();
    pick.count = 20;
    await expect(run(order('drop', '1275', 10))).rejects.toThrow('stack');
    await expect(run(order('eat'))).rejects.toThrow('Eat');
    expect(effects()).toBe(0);
    expect((await run(order('drop', '1275', 20))).status).toBe('succeeded');
    expect(effects()).toBe(1);
});
test('visit closes the bank and eating uses an observed option', async () => {
    const { run, pick, state } = fixture();
    expect((await run(order('visit-bank'))).status).toBe('succeeded');
    expect(state.bank.isOpen).toBe(false);
    pick.optionsWithIndex = [{ opIndex: 1, text: 'Eat' }];
    expect((await run(order('eat'))).status).toBe('succeeded');
    expect(state.inventory).toHaveLength(0);
});

test('the API gates a full sequence on runtime support, including the bank leg', async () => {
    let ready = false;
    let signedIn = true;
    const queued: unknown[] = [];
    const api = {
        sessions: { authenticate: async () => (signedIn ? 'test-session' : undefined) },
        demo: { allowed: async () => false },
        botProfile: async (name: string) => ({ name }),
        commands: {
            supportsItemCommands: async () => ready,
            itemMetadata: async () => ({ worn: { 1275: 'righthand' } }),
            queueSequence: async (_name: string, steps: unknown[]) => {
                queued.push(...steps);
                return { id: 'test' };
            },
        },
    } as unknown as Parameters<typeof handleWorkerRequest>[1];
    const read = () =>
        handleWorkerRequest(new Request('https://fixture.invalid/bots/activity?view=command&itemMetadata=1'), api);
    const send = () =>
        handleWorkerRequest(
            new Request('https://fixture.invalid/bots/activity?view=command&bot=Scout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'sequence',
                    steps: [{ action: 'withdraw', items: order('equip').items }, order('equip')],
                }),
            }),
            api,
        );
    expect((await read()).status).toBe(200);
    expect((await send()).status).toBe(503);
    expect(queued).toHaveLength(0);
    signedIn = false;
    expect((await read()).status).toBe(401);
    expect((await send()).status).toBe(401);
    signedIn = ready = true;
    expect(await (await read()).json()).toMatchObject({
        canUseItemCommands: true,
        catalog: { worn: { 1275: 'righthand' } },
    });
    expect((await send()).status).toBe(202);
    expect(queued).toEqual([{ command: { action: 'withdraw', items: order('equip').items } }, { command: order('equip') }]);
});

test('the approved equipment count must match the whole stack at execution time', async () => {
    const { run, pick, effects } = fixture();
    pick.count = 25;
    await expect(run(order('equip'))).rejects.toThrow('stack changed');
    expect(effects()).toBe(0);
    expect((await run(order('equip', '1275', 25))).status).toBe('succeeded');
    expect((await run(order('unequip', '1275', 25))).status).toBe('succeeded');
});
