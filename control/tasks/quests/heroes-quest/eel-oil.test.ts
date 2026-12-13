import { expect, test } from 'bun:test';
import { prepareHeroesEelOil } from './eel-oil';
import type { QuestContext } from '../shared';

const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const ok = { success: true, message: 'ok' };
function fixture(...items: number[]) {
    const pack = [1583, 1579, ...items], bank: number[] = [], calls: number[][] = [];
    const data = { tick: 1, life: 1, journal: 'in-progress', qp: 55, open: false, level: 25, listeners: 0,
        ack: true, skip: false, after: () => {}, late: () => {} };
    const inv = () => pack.map(row);
    const state = () => ({ tick: data.tick, inGame: true, player: { lifeId: data.life, hp: 70, maxHp: 70, level: 0,
        worldX: 3013, worldZ: 3225, isDead: false }, inventory: inv(), equipment: [], nearbyNpcs: [],
        skills: [{ name: 'Herblore', level: data.level }, { name: 'Magic', level: 33 }], questJournal: { 7363: data.journal }, questPoints: data.qp,
        dialog: { isOpen: false }, modalInterface: -1 });
    function advance() {
        if (++data.tick > 100) throw new Error('Unexpected extra action');
        data.late();
    }
    function make(slots: number[], expected: number[], product: number) {
        const ids = slots.map(slot => pack[slot]!);
        expect(ids).toEqual(expected);
        expect(data.open).toBe(false);
        calls.push(ids);
        if (data.skip) data.skip = false;
        else {
            for (const slot of slots.sort((a, b) => b - a)) pack.splice(slot, 1);
            pack.push(product);
            data.after();
        }
        advance();
        return { ...ok, success: data.ack };
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inv, isBankOpen: () => data.open,
            getBankItems: () => bank.map(row), waitForTicks: async () => advance(),
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                queueMicrotask(() => { advance(); notify(state()); });
                return () => { data.listeners--; };
            },
            sendUseItem: async (slot: number, op: number) => {
                expect(op).toBe(1);
                return make([slot], [205], 255);
            },
            sendUseItemOnItem: async (a: number, b: number) => pack[a] === 255 ?
                make([a, b], [255, 227], 97) : make([a, b], [1581, 97], 1582),
            scanNearbyLocs: async () => [{ id: 879, x: 3221, z: 3226 }],
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                expect([x, z, id]).toEqual([3221, 3226, 879]);
                return make([slot], [229], 227);
            },
        },
        bot: {
            openBank: async () => { data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            travelTo: async () => ok,
            withdrawItem: async (item: ReturnType<typeof row>, amount: number) => {
                expect(amount).toBe(1);
                pack.push(...bank.splice(item.slot, amount));
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, pack, bank, calls };
}

test('only ID 205 is identified, the empty vial is filled and each distinct product is consumed once', async () => {
    const f = fixture(199, 205, 229, 1581);
    f.data.ack = false;
    expect(await prepareHeroesEelOil(f.ctx)).toMatchObject({ itemId: 1582, count: 1, next: 'eel-rod', source: 'brew' });
    expect(f.calls).toEqual([[205], [229], [255, 227], [1581, 97]]);
    expect(f.pack).toEqual([1583, 1579, 199, 1582]);
    expect(f.data.listeners).toBe(0);
});

test('a banked unfinished potion wins over the ingredients in the pack', async () => {
    const f = fixture(1581, 255, 227);
    f.bank.push(97);
    await prepareHeroesEelOil(f.ctx);
    expect(f.calls).toEqual([[1581, 97]]);
    expect(f.bank).toEqual([]);
    expect(f.pack).toEqual([1583, 1579, 255, 227, 1582]);
});

test('the second vial needs a fresh scan after rejection and one receipt before filling', async () => {
    const f = fixture(1581, 255, 556, 563);
    const vial = { id: 229, count: 1, x: 2809, z: 3342, reachable: false };
    const scans: number[] = [], pickupTicks: number[] = [];
    Object.assign(f.ctx.sdk, {
        scanGroundItems: async () => {
            scans.push(f.data.tick);
            return [{ ...vial, x: 2808 }, { ...vial, id: 227 }, { ...vial, version: scans.length }];
        },
        sendSpellOnGroundItem: async (x: number, z: number, itemId: number, component: number) => {
            expect([x,z,itemId,component]).toEqual([vial.x,vial.z,vial.id,1168]);
            expect(scans.length).toBe(pickupTicks.length + 2);
            pickupTicks.push(f.data.tick);
            if (pickupTicks.length === 1) return { success: false, message: 'rejected' };
            f.pack.splice(f.pack.indexOf(556), 1);
            f.pack.splice(f.pack.indexOf(563), 1);
            f.pack.push(229);
            return ok;
        },
    });
    expect(await prepareHeroesEelOil(f.ctx)).toMatchObject({ source: 'brew', itemId: 1582 });
    expect(pickupTicks).toEqual([1, 2]);
    expect(scans).toEqual([1, 1, 2]);
    expect(f.calls).toEqual([[229], [255, 227], [1581, 97]]);
    expect(f.data.listeners).toBe(0);
});

test('a late vial receipt cancels the second pickup', async () => {
    const f = fixture(1581, 255, 556, 563);
    let count = 0;
    Object.assign(f.ctx.sdk, {
        scanGroundItems: async () => [{ id: 229, count: 1, x: 2808, z: 3343, reachable: false }],
        sendSpellOnGroundItem: async () => {
        count++;
        f.data.late = () => { f.pack.push(229); f.data.late = () => {}; };
        return { success: false, message: 'timeout' };
    } });
    expect(await prepareHeroesEelOil(f.ctx)).toMatchObject({ itemId: 1582 });
    expect(count).toBe(1);
    expect(f.pack).not.toContain(229);
});

test('a no-effect dose retries only while the same inputs remain, then reload skips the brew', async () => {
    const f = fixture(1581, 97, 97);
    f.data.skip = true;
    await prepareHeroesEelOil(f.ctx);
    expect(await prepareHeroesEelOil(f.ctx)).toMatchObject({ source: 'held', itemId: 1582, count: 1 });
    expect(f.calls).toEqual([[1581, 97], [1581, 97]]);
    expect(f.pack).toEqual([1583, 1579, 97, 1582]);
    expect(f.data.listeners).toBe(0);
});

for (const fault of ['life', 'points', 'quest', 'feather', 'extra']) {
    test('no handoff after ' + fault + ' changes during the brew', async () => {
        const f = fixture(1581, 97);
        f.data.after = () => {
            if (fault === 'life') f.data.life++;
            if (fault === 'points') f.data.qp++;
            if (fault === 'quest') f.data.journal = 'complete';
            if (fault === 'feather') f.pack.shift();
            if (fault === 'extra') f.pack.push(1582);
        };
        await expect(prepareHeroesEelOil(f.ctx)).rejects.toThrow(/changed|Lost protected|Unexpected inventory/);
        expect(f.calls).toHaveLength(1);
        expect(f.data.listeners).toBe(0);
    });
}

test('a dialogue after brewing closes once without consuming more ingredients', async () => {
    const f = fixture(1581, 97);
    const original = f.ctx.sdk.getState.bind(f.ctx.sdk);
    let open = false, clicks = 0;
    f.data.after = () => { open = true; };
    const dialog = () => ({ isOpen: open, isWaiting: false, options: [{ index: 0, text: 'Click here to continue' }] });
    Object.assign(f.ctx.sdk, {
        getState: () => ({ ...original(), dialog: dialog() }),
        getDialog: dialog,
        waitForTicks: async (ticks: number) => { f.data.tick += ticks; },
        sendClickDialog: async () => { clicks++; open = false; return ok; },
        clickDialogByText: async () => { clicks++; open = false; return ok; },
    });
    expect(await prepareHeroesEelOil(f.ctx)).toMatchObject({ itemId: 1582, next: 'eel-rod' });
    expect(f.calls).toEqual([[1581, 97]]);
    expect(clicks).toBe(1);
    expect(open).toBe(false);
});
