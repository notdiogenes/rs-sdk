import { expect, test } from 'bun:test';
import { prepareHeroesEelRod } from './eel-rod';
import { eelReader, eelShop } from './eel-oil';
import type { QuestContext } from '../shared';

const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
const ok = { success: true, message: 'ok' };
function fixture(...items: number[]) {
    const pack = [1583, ...items], bank: number[] = [], buys: number[] = [], landings: number[][] = [];
    const data = { tick: 1, life: 1, open: false, shop: 0, coats: 0, missing: false, listeners: 0,
        spawn: false, ack: true, skip: false, after: () => {}, withdraw: () => {} };
    const inv = () => pack.map(row);
    const state = () => ({
        tick: data.tick, inGame: true, player: { lifeId: data.life, hp: 70, maxHp: 70, isDead: false,
            level: 0, worldX: 3013, worldZ: 3225 },
        inventory: inv(), equipment: [], questJournal: { 7363: 'in-progress' }, questPoints: 55,
        dialog: { isOpen: false }, modalInterface: -1,
        shop: { isOpen: !!data.shop, shopItems: [{ id: 313, count: data.shop === 558 ? 0 : 1, buyPrice: 1 }] },
        nearbyNpcs: [{ id: 558, name: 'Gerrant' }, { id: 576, name: 'Harry' }].map(n =>
            ({ ...n, optionsWithIndex: [{ text: 'Trade' }] })),
    });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inv, isBankOpen: () => data.open,
            getBankItems: () => bank.map(row),
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                queueMicrotask(() => { data.tick++; notify(state()); });
                return () => { data.listeners--; };
            },
            scanGroundItems: async () => data.spawn ?
                [309, 307].map(id => ({ id, count: 1, x: 2860, z: 3335, reachable: true })) : [],
            sendUseItemOnItem: async (a: number, b: number) => {
                expect(data.open).toBe(false);
                expect([pack[a], pack[b]]).toEqual([1582, 307]);
                if (++data.coats > 3) throw new Error('Repeated coating');
                if (data.skip) data.skip = false;
                else {
                    pack[a] = 1585;
                    if (data.missing) pack.splice(b, 1);
                    else pack[b] = 229;
                    data.after();
                }
                data.tick++;
                return { ...ok, success: data.ack };
            },
        },
        bot: {
            openBank: async () => { data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async ({ slot }: { slot: number }) => {
                pack.push(...bank.splice(slot, 1));
                data.withdraw();
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => { landings.push([x, z]); return ok; },
            pickupItem: async ({ id }: { id: number }) => { expect(id).toBe(307); pack.push(id); return ok; },
            openShop: async ({ id }: { id: number }) => { data.shop = id; return ok; },
            closeShop: async () => { data.shop = 0; return ok; },
            buyFromShop: async ({ id }: { id: number }, amount: number) => {
                expect(amount).toBe(1);
                expect(pack).toContain(995);
                buys.push(data.shop);
                pack.splice(pack.indexOf(995), 1, id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, pack, bank, buys, landings };
}

test('a lost coating reply still needs both products and a resumed rod is never coated twice', async () => {
    const f = fixture(1582, 307, 313, 229);
    f.data.ack = false;
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ next: 'eel-entry', count: 1, bait: 1, source: 'coat' });
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ itemId: 1585, source: 'held' });
    expect(f.data.coats).toBe(1);
    expect(f.pack).toEqual([1583, 1585, 229, 313, 229]);
});

test('a banked oily rod and bait preserve unused coating ingredients', async () => {
    const f = fixture(1582, 307);
    f.bank.push(1585, 313);
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ source: 'bank', baitSource: 'bank', bait: 1 });
    expect(f.data.coats).toBe(0);
    expect(f.pack).toEqual([1583, 1582, 307, 1585, 313]);
    expect(f.bank).toEqual([]);
});

test('the plain rod spawn and a zero-stock Gerrant fallback yield one paid bait from Harry', async () => {
    const f = fixture(1582, 995);
    f.data.spawn = true;
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ source: 'coat', baitSource: 'shop-fishingshop2' });
    expect(f.landings).toEqual([[2860, 3335], [3013, 3225], [2834, 3445]]);
    expect(f.buys).toEqual([576]);
    expect(f.pack).toEqual([1583, 1585, 313, 229]);
    expect(f.data.shop).toBe(0);
});

test('Harry is reopened after a rejected order and only one bait is bought', async () => {
    const f = fixture(1585, 995);
    const buy = f.ctx.bot.buyFromShop;
    const attempts: number[] = [];
    f.ctx.bot.buyFromShop = async (target, amount) => {
        attempts.push(f.data.tick);
        if (attempts.length === 1) return { success: false, message: 'rejected' };
        return buy(target, amount);
    };
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ baitSource: 'shop-fishingshop2', bait: 1 });
    expect(f.landings).toEqual([[3013, 3225], [2834, 3445], [2834, 3445]]);
    expect(attempts).toEqual([1, 2]);
    expect(f.buys).toEqual([576]);
    expect(f.data.listeners).toBe(0);
});

for (const effect of ['debit', 'late', 'rejected']) {
    test('bounded retry for a shop order with ' + effect + ' effect', async () => {
        const f = fixture(1585, 995);
        let count = 0;
        f.ctx.bot.buyFromShop = async () => {
            count++;
            if (effect === 'debit') f.pack.pop();
            if (effect === 'late') queueMicrotask(() => f.pack.splice(f.pack.indexOf(995), 1, 313));
            return { success: false, message: 'no reply' };
        };
        const shop = eelShop(f.ctx, await eelReader(f.ctx), { id: 'shop-fishingshop2', itemId: 313,
            tile: [2834, 3445], npc: /^Harry$/, npcId: 576 });
        if (effect === 'late') {
            await shop.acquire(1);
            expect(f.pack).toContain(313);
        } else {
            await expect(shop.acquire(1)).rejects.toThrow('No purchase effect');
        }
        expect(count).toBe(effect === 'rejected' ? 2 : 1);
        expect(f.data.shop).toBe(0);
        expect(f.data.listeners).toBe(0);
    });
}

test('only unchanged balances permit retry after a suppressed coating', async () => {
    const f = fixture(1582, 307, 313);
    f.data.skip = true;
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ source: 'coat', bait: 1 });
    expect(f.data.coats).toBe(2);
    expect(f.data.listeners).toBe(0);
});

test('losing a verified rod while withdrawing bait uses only the remaining oil and rod', async () => {
    const f = fixture(1585, 1582, 307);
    f.bank.push(313);
    f.data.withdraw = () => { f.pack.splice(f.pack.indexOf(1585), 1); };
    expect(await prepareHeroesEelRod(f.ctx)).toMatchObject({ source: 'recoat', bait: 1 });
    expect(f.data.coats).toBe(1);
    expect(f.pack).toEqual([1583, 1585, 229, 313]);
});

for (const fault of ['vial', 'life']) {
    test('no second dose or handoff after a changed ' + fault, async () => {
        const f = fixture(1582, 307, 313);
        if (fault === 'vial') f.data.missing = true;
        else f.data.after = () => { f.data.life++; };
        await expect(prepareHeroesEelRod(f.ctx)).rejects.toThrow(/Unexpected inventory|Life or quest/);
        expect(f.data.coats).toBe(1);
        expect(f.data.listeners).toBe(0);
    });
}
