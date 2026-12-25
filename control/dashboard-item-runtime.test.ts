import { transferSteps, transferDraft } from './dashboard-transfers';
import { handleWorkerRequest } from './dashboard-worker-api';
import { expect, test } from 'bun:test';
import { immediateCollectionOrder, itemOrders } from './dashboard-item-orders';
import { itemMetadata, runItemCommand } from './dashboard-command-actions';
import { replaceCommandSettings, parseFleetCommand, type ItemCommand } from './dashboard-commands';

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
    const deferred = {
        action: 'withdraw',
        queueAtBank: true,
        items: [{ item: '2353', label: 'Steel bar', quantity: 40, noted: true }],
    };
    const travel = { action: 'travel', x: 3185, y: 3436, level: 0 };
    const trade = {
        action: 'trade',
        partner: 'Mage',
        bankRecipientItems: true,
        items: [{ item: '563', quantity: 20, noted: false }],
    };
    const mixed = [
        { b: 0, kind: 'Custom', step: deferred },
        { b: 0, kind: 'Withdraw', k: 563, n: 20 },
        { b: 0, kind: 'Custom', step: travel },
        { b: 0, kind: 'Custom', step: trade, to: [1] },
    ];
    const [{ payload }] = itemOrders(mixed, names, 4) as any[];
    expect(payload.action).toBe('sequence');
    expect(payload.steps).toHaveLength(4);
    expect(payload.steps[0]).toEqual({
        action: 'withdraw',
        queueAtBank: true,
        items: [{ item: '2353', quantity: 40, noted: true }],
    });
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
    expect(payload.steps.map((s: any) => s.action)).toEqual([
        'deposit',
        'withdraw',
        'equip',
        'trade',
        'trade',
        'trade',
    ]);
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
    expect(catalog.names[563]).toBe('Law rune');
    expect(catalog.worn[1275]).toBe('righthand');
    expect(catalog.stackable).toContain(563);
    expect(catalog.stackable).not.toContain(385);
    expect(catalog.notes[1515]).toBe(1516);
});

function fixture() {
    const pick = {
        slot: 0,
        id: 1275,
        count: 1,
        name: 'Rune pickaxe',
        optionsWithIndex: [{ opIndex: 2, text: 'Wield' }],
    };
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
    expect(queued).toEqual([
        { command: { action: 'withdraw', items: order('equip').items } },
        { command: order('equip') },
    ]);
});

test('the approved equipment count must match the whole stack at execution time', async () => {
    const { run, pick, effects } = fixture();
    pick.count = 25;
    await expect(run(order('equip'))).rejects.toThrow('stack changed');
    expect(effects()).toBe(0);
    expect((await run(order('equip', '1275', 25))).status).toBe('succeeded');
    expect((await run(order('unequip', '1275', 25))).status).toBe('succeeded');
});

const transferFleet = [240, 1, 2, 0].map((count, i) => ({
    name: names[i],
    managed: true,
    live: true,
    known: true,
    bankOrder: [385],
    bank: { 385: count, 563: 5000 },
    pack: {},
}));
function planned(patch: object, occupied = 0, max = 8, fleet = transferFleet) {
    const draft = { ...transferDraft(fleet, 0, 385), selected: [1, 2, 3], ...patch };
    return transferSteps(
        draft,
        fleet,
        (k: number) => k === 563,
        () => occupied,
        max,
    ) as any[];
}
test('Collect plans bank trips and deliveries using room at the bank, even for full workers', () => {
    const fleet = transferFleet.map(f => ({ ...f, bank: { ...f.bank, 385: 30 } }));
    const draft = { ...transferDraft(fleet, 0, 385), selected: [1], mode: 2, reserve: 0 };
    const steps = (delivery: boolean, key: number, collectorSlots = 0) => transferSteps(
        { ...draft, delivery, key }, fleet, (k: number) => k === 563,
        (f: typeof fleet[number]) => f === fleet[0] ? collectorSlots : 28, 8,
    );
    expect(steps(false, 385).map(s => s.items[0].quantity)).toEqual([28, 2]);
    expect(steps(true, 563)[0].items[0].quantity).toBe(5000);
    expect(() => steps(true, 563, 28)).toThrow('Free backpack space on Scout');
});

test('delivery uses carried targets and checks combined collection space', () => {
    const fleet = transferFleet.map((f, i) => ({ ...f, known: !i, pack: {385:i} }));
    const distribute = planned({ mode: 1, delivery: true, amount: 2 }, 0, 8, fleet);
    expect(distribute.map(s => s.transfer.destination)).toEqual(['here','here','here']);
    const topUp = planned({ mode: 3, delivery: true, target: 3 }, 0, 8, fleet);
    expect(topUp.map(s => s.items[0].quantity)).toEqual([2,1]);
    for (const order of topUp) expect(parseFleetCommand(order)).toMatchObject({transfer:{destination:'here',target:3}});
    const collect = { mode: 2, reserve: 0, delivery: true };
    expect(planned(collect)[0].transfer).toMatchObject({destination:'here', reserve:0});
    expect(() => planned(collect, 26)).toThrow('Free backpack');
});

test('delivery pins the receiver, respects one backpack and separates manual acceptance', () => {
    const offer = { delivery: true, partner: 1, cart: [[385, 3]] };
    expect(planned(offer)[0]).toMatchObject({partner:names[1], transfer:{source:'bank',destination:'here'}});
    expect(() => planned(offer, 26)).toThrow('Free backpack space');
    const manual = transferFleet.map((f,i) => ({...f,managed:i!==1,manual:i===1}));
    const [step] = planned(offer, 0, 8, manual);
    expect(step.manualRecipient).toBe(true);
    expect(step.transfer).toBeUndefined();
    expect(step.partner).toBe(names[1]);
});

test('distribution shares a total, restock fills deficits, collection protects reserves', () => {
    const amounts = (patch: object) => planned(patch).map((s) => s.items[0].quantity);
    expect(amounts({ mode: 1, amount: 10 })).toEqual([10, 10, 10]);
    expect(amounts({ mode: 1, amount: 31, split: true })).toEqual([10, 10, 10]);
    expect(amounts({ mode: 3, target: 10 })).toEqual([9, 8, 10]);
    expect(amounts({ mode: 3, target: 1, goals: { 3: 7 } })).toEqual([7]);
    expect(amounts({ mode: 2, reserve: 0 })).toEqual([1, 2]);
    expect(amounts({ mode: 2, reserve: 1 })).toEqual([1]);
    expect(() => planned({ mode: 2, reserve: 2 })).toThrow('above reserve');
    expect(() => planned({ mode: 3, target: 0 })).toThrow('targets are met');
    expect(() => planned({ mode: 3, goals: { 1: NaN } })).toThrow('target');
    expect(() => planned({ mode: 2, reserve: NaN })).toThrow('whole');
    expect(() => planned({ mode: 1, split: true, amount: 2 })).toThrow('at least one');
    expect(() =>
        planned(
            { mode: 1, amount: 10 },
            0,
            8,
            transferFleet.map((f, i) => ({ ...f, known: i !== 2 })),
        ),
    ).toThrow('Visit the bank');
});
test('multi-item handoffs respect stacks, free slots, total stock and sequence bounds', () => {
    const offer = {
        cart: [
            [563, 2000],
            [385, 10],
        ],
    };
    expect(planned(offer, 17)).toHaveLength(1);
    expect(planned(offer, 18).map((s) => s.items.map((it: any) => it.quantity))).toEqual([[2000, 9], [1]]);
    expect(() => planned({ ...offer, destination: 'pack' }, 18)).toThrow('Free backpack');
    expect(() => planned({ cart: [[385, 225]] })).toThrow('Too many');
    expect(() => planned({ cart: [[385, 1]] }, 28)).toThrow('Free backpack');
    expect(() => planned({ cart: [[385, 10]], partner: 0 })).toThrow('different');
    expect(() =>
        planned(
            { mode: 1, amount: 12 },
            0,
            8,
            transferFleet.map((f, i) => (i ? f : { ...f, bank: { 385: 30, 563: 1 } })),
        ),
    ).toThrow('Short by 6');
});
test('collection stays one queue with an explicit direction and cannot turn into outgoing trades', () => {
    const steps = planned({ mode: 2, reserve: 0 });
    const actions = steps.map((step, i) => ({ kind: 'Custom', step, b: 0, to: [i + 1] }));
    const [order] = itemOrders(actions, names, 8) as any[];
    expect(order.bot).toBe('Scout');
    expect(order.payload.steps.map((s: any) => s.partner)).toEqual(['Mage', 'Smith']);
    for (const step of order.payload.steps) {
        expect(step.action).toBe('transfer');
        const command = parseFleetCommand(step)!;
        expect(command).toEqual({ ...step, action: 'trade' });
        const outgoing = parseFleetCommand({ ...step, transfer: { source: 'bank', destination: 'bank' } })!;
        expect(() => replaceCommandSettings(command, outgoing)).toThrow('fixed');
        for (const patch of [
            { manualRecipient: true },
            { bankTransfer: true },
            { bankRecipientItems: true },
            { transfer: undefined },
            { transfer: { ...step.transfer, target: 100 } },
            { transfer: { ...step.transfer, reserve: -1 } },
            { transfer: { ...step.transfer, source: 'pack' } },
            { items: [...step.items, ...step.items] },
            { items: [{ item: 'Coin', quantity: 1 }] },
        ]) {
            expect(parseFleetCommand({ ...step, ...patch })).toBeNull();
        }
    }
});

test('Collect counts bank trips per worker and preserves the tray limit for other actions', () => {
    const fleet = Array.from({ length: 13 }, (_, i) => ({
        ...transferFleet[0]!, name: 'Bot' + i, bank: { 385: 30, 563: 5000 },
    }));
    const roster = fleet.map(f => f.name);
    const selected = fleet.slice(1).map((_, i) => i + 1);
    const steps = planned({ mode: 2, selected, reserve: 1 }, 0, 8, fleet);
    expect(steps.map(s => s.items[0].quantity)).toEqual(selected.flatMap(() => [28, 1]));
    const actions = steps.map(step => ({ kind: 'Custom', step, b: 0, to: [roster.indexOf(step.partner)] }));
    const orders = itemOrders(actions, roster, 8);
    expect(orders).toHaveLength(1);
    expect(orders[0]!.payload.steps.map((s: any) => s.partner)).toEqual(roster.slice(1).flatMap(n => [n, n]));
    expect(() => itemOrders([...actions, { b: 0, kind: 'Visit bank' }], roster, 8)).toThrow('limit');
    expect(() => planned({ mode: 2, selected, reserve: 1 }, 27, 8, fleet)).toThrow('bank trips');
    expect(() => planned({ mode: 2, selected, reserve: 27, delivery: true }, 0, 8, fleet)).toThrow('Free backpack');
    expect(() => planned({ mode: 1, selected, amount: 1 }, 0, 8, fleet)).toThrow('Too many');
});

test('worker rejects transfer batches until the runtime can enforce stock rules', async () => {
    let transfers = false, deliverHere = false, deliveryRules = false;
    const queued: unknown[] = [];
    const api = {
        sessions: { authenticate: async () => 'test-session' },
        demo: { allowed: async () => false },
        botProfile: async (name: string) => ({ name }),
        commands: {
            itemMetadata: async () => ({ transfers, deliverHere, deliveryRules }),
            queueSequence: async (_name: string, steps: unknown[]) => {
                queued.push(...steps);
                return { id: 'test' };
            },
        },
    } as unknown as Parameters<typeof handleWorkerRequest>[1];
    const orders = planned({ mode: 2, reserve: 0 }).map((step) => ({ ...step, action: 'transfer' }));
    const submit = (steps: unknown[]) =>
        handleWorkerRequest(
            new Request('https://fixture.invalid/bots/activity?view=command&bot=Scout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'sequence', steps }),
            }),
            api,
        );
    expect((await submit(orders)).status).toBe(503);
    transfers = true;
    const delivery = { ...orders[0], transfer: { source:'bank', destination:'here' } };
    expect((await submit([orders[1], delivery])).status).toBe(503);
    expect(parseFleetCommand(delivery)).toMatchObject({transfer: delivery.transfer});
    const collect = { ...delivery, transfer: { ...delivery.transfer, reserve: 1 } };
    expect(parseFleetCommand(collect)).toMatchObject({ transfer: collect.transfer });
    expect(parseFleetCommand({ ...delivery, transfer: { ...collect.transfer, target: 5 } })).toBeNull();
    expect(parseFleetCommand({...delivery, bankRecipientItems:true})).toBeNull();
    deliverHere = true;
    expect((await submit([orders[1], collect])).status).toBe(503);
    deliveryRules = true;
    expect((await submit([...orders, { ...orders[0], partner: 'Scout' }])).status).toBe(400);
    expect(queued).toEqual([]);
    expect((await submit(orders)).status).toBe(202);
    expect(queued).toEqual(orders.map((order) => ({ command: { ...order, action: 'trade' } })));
    expect((await submit([orders[1], delivery])).status).toBe(202);
    expect(queued.at(-1)).toMatchObject({command:{action:'trade',transfer:delivery.transfer}});
    expect((await submit([orders[1], collect])).status).toBe(202);
});


test('Run now submits only one reviewed collection, including a single worker', async () => {
    const steps = planned({ mode: 2, reserve: 0, delivery: true });
    const actions = steps.map((step, i) => ({ kind: 'Custom', step, b: 0, to: [i + 1] }));
    const orders = itemOrders(actions, names, 8);
    const immediate = immediateCollectionOrder(orders)!;
    expect(immediate.bot).toBe('Scout');
    expect(immediate.payload.action).toBe('collect-now');
    expect(immediate.payload.steps.map((s: { partner: string }) => s.partner)).toEqual(['Mage', 'Smith']);
    expect(immediateCollectionOrder(itemOrders(actions.slice(0, 1), names, 8))?.payload.steps).toHaveLength(1);
    expect(immediateCollectionOrder(itemOrders([...actions, { b: 0, kind: 'Visit bank' }], names, 8))).toBeNull();
    expect(immediateCollectionOrder(itemOrders([...actions, { b: 3, kind: 'Visit bank' }], names, 8))).toBeNull();
    expect(immediateCollectionOrder(itemOrders([...actions, actions[0]], names, 8))).toBeNull();
    let supported = false;
    const submitted: unknown[] = [];
    const workers = Array.from({ length: 12 }, (_, i) => 'Donor' + i);
    const managed = new Set([...names, ...workers]);
    const api = {
        sessions: { authenticate: async () => 'session' }, demo: { allowed: async () => false },
        botProfile: async (name: string) => managed.has(name) ? { name } : null,
        commands: {
            itemMetadata: async () => ({ transfers: true, deliverHere: true, deliveryRules: true }),
            supportsImmediateCollection: async () => supported,
            queueSequence: async (bot: string, steps: unknown[]) => { submitted.push({ bot, steps }); return { id: 'queued' }; },
            submitCollectionNow: async (bot: string, steps: unknown[]) => { submitted.push({ bot, steps }); return { id: 'collection' }; },
        },
    } as unknown as Parameters<typeof handleWorkerRequest>[1];
    const submit = (body: unknown) => handleWorkerRequest(new Request('https://fixture.invalid/bots/activity?view=command&bot=Scout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), api);
    expect((await submit(immediate.payload)).status).toBe(503);
    supported = true;
    const [first, second] = immediate.payload.steps;
    for (const invalid of [[first, first], [first, { ...second, partner: 'Scout' }], [first, { ...second, partner: 'Absent' }],
        [first, { ...second, transfer: { ...second.transfer, destination: 'bank' } }],
        [first, { ...second, transfer: { source: 'bank', destination: 'here' } }], [first, { ...second, queueAtBank: true }]]) {
        expect((await submit({ action: 'collect-now', steps: invalid })).status).toBe(400);
    }
    expect(submitted).toEqual([]);
    expect((await submit(immediate.payload)).status).toBe(202);
    expect(submitted).toEqual([{ bot: 'Scout', steps: immediate.payload.steps.map((step: Record<string, unknown>) => ({ command: { ...step, action: 'trade' } })) }]);
    expect((await submit({ action: 'collect-now', steps: [first] })).status).toBe(202);
    const fleetSteps = workers.map(partner => ({ ...first, partner }));
    for (const action of ['sequence', 'collect-now']) {
        expect((await submit({ action, steps: [] })).status).toBe(400);
        expect((await submit({ action, steps: [...fleetSteps, fleetSteps[0]] })).status).toBe(400);
        const mixed = fleetSteps.with(0, { ...fleetSteps[0], transfer: { ...first.transfer, reserve: 20 } });
        expect((await submit({ action, steps: mixed })).status).toBe(400);
        expect((await submit({ action, steps: fleetSteps })).status).toBe(202);
        expect(submitted.at(-1)).toEqual({ bot: 'Scout', steps: fleetSteps.map(step => ({ command: { ...step, action: 'trade' } })) });
    }
    expect(submitted).toHaveLength(4);
});
