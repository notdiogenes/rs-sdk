import { expect, test } from 'bun:test';
import { executionContext } from '../../../sdk/execution-context';
import { ensureCoins } from '../coin-supply';
import { buyTool } from '../tool-shop';
import { TaskUpdateAccepted } from '../update-checkpoint';
import { ensureQuestCoins, questCoinSourceIds } from './quest-world-supplies';
import type { QuestContext } from './shared';

const npc = (id: number, index = id) => ({
    id, index, name: 'Man', distance: 1, reachable: true, hp: 5, inCombat: false,
    optionsWithIndex: [{ text: 'Pickpocket' }],
});
const pile = (x: number, z: number, count = 3) => ({ id: 995, x, z, count, distance: 1, reachable: true });
const except = (...permitted: string[]) => ({
    unavailable: new Map(questCoinSourceIds.filter(id => !permitted.includes(id)).map(id => [id, 'isolated'])),
});

function fixture() {
    const data = { balance: 0, bank: 0, age: 0, tick: 1, level: 1, loot: 3, stun: false,
        onPick: () => {}, onPickup: () => {}, onWait: (_n: number) => {}, onTravel: () => true };
    const player = { lifeId: 1, worldX: 2803, worldZ: 3431, level: 0, hp: 20, maxHp: 20, combat: { inCombat: false } };
    const questJournal: Record<number, string> = {};
    const other: { id: number; name: string; count: number; slot?: number }[] = [
        { id: 2309, name: 'Bread', count: 1 }, { id: 996, name: 'Coins', count: 500 },
    ];
    const inventory = () => data.balance ? [...other, { id: 995, name: 'Coins', count: data.balance }] : other;
    const bank = () => [{ id: 996, name: 'Coins', count: 500 }, { id: 995, name: 'Coins', count: data.bank }];
    const ground: ReturnType<typeof pile>[] = [];
    const targets: ReturnType<typeof npc>[] = [];
    const travel: number[][] = [], pockets: number[] = [], picked: number[][] = [], withdrawn: number[] = [];
    const state = () => ({ inGame: true, player, inventory: inventory(), questJournal, tick: data.tick });
    const ok = { success: true, message: 'ok' };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: inventory, getBankItems: bank,
            getSkill: () => ({ level: data.level }), getNearbyNpcs: () => targets, isBankOpen: () => true,
            findInventoryItem: (pattern: RegExp) => inventory().find(i => pattern.test(i.name)),
            scanGroundItems: async () => ground,
            waitForTicks: async (n: number) => { data.onWait(n); data.tick += n; return state(); },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                travel.push([x, z]);
                if (!data.onTravel()) return { success: false, message: 'Route blocked' };
                player.worldX = x;
                player.worldZ = z;
                return ok;
            },
            openBank: async () => ok, closeBank: async () => ok,
            withdrawItem: async (item: { id: number }, count: number) => {
                withdrawn.push(item.id, count);
                data.balance += count;
                data.bank -= count;
                return ok;
            },
            pickpocketNpc: async (n: ReturnType<typeof npc>) => {
                pockets.push(n.index);
                data.onPick();
                if (data.stun) return { success: false, reason: 'stunned' };
                data.balance += data.loot;
                return ok;
            },
            pickupItem: async (p: ReturnType<typeof pile>) => {
                picked.push([p.x, p.z]);
                data.onPickup();
                data.balance += p.count;
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, player, questJournal, other, data, ground, targets, travel, pockets, picked, withdrawn };
}

test('reprice a previously funded supply and withdraw the exact additional coin stack by ID', async () => {
    const f = fixture();
    f.data.balance = 3;
    f.data.bank = 8;
    await ensureQuestCoins(f.ctx, 3);
    expect(f.travel).toEqual([]);
    await ensureQuestCoins(f.ctx, 5);
    expect(f.withdrawn).toEqual([995, 2]);
    expect(f.data.balance).toBe(5);
    expect(f.data.bank).toBe(6);
});

test('a shared coin request keeps the caller’s withdrawal, stock observation, and remaining-source order', async () => {
    const f = fixture();
    f.targets.push(npc(1));
    const withdrawals: number[][] = [];
    const observed: number[] = [];
    await ensureCoins(f.ctx, 5, { slots: 2, observeBank: stock => observed.push(stock.length) }, [], {
        ...except('bank', 'citizens'),
        async withdrawCoins(target, slots, visit) {
            withdrawals.push([target, slots]);
            f.data.balance = 2;
            visit.observeBank?.([]);
        },
    });
    expect(withdrawals).toEqual([[5, 2]]);
    expect(observed).toEqual([0]);
    expect(f.pockets).toEqual([1]);
    expect(f.data.balance).toBe(5);
    expect(f.withdrawn).toEqual([]);
});

test('reopen the shop after a price rise, earn only the new deficit, then verify the intended purchase', async () => {
    const f = fixture();
    const shop = { isOpen: false, shopItems: [{ id: 590, count: 1, buyPrice: 3 }] };
    const item = shop.shopItems[0]!;
    const state = f.ctx.sdk.getState;
    Object.assign(f.ctx.sdk, { getState: () => ({ ...state(), shop }) });
    Object.assign(f.ctx.bot, {
        openShop: async () => { shop.isOpen = true; return { success: true }; },
        closeShop: async () => { shop.isOpen = false; },
        buyFromShop: async () => {
            f.data.balance -= item.buyPrice;
            f.other.push({ id: 590, name: 'Tinderbox', count: 1 });
            return { success: true };
        },
    });
    f.data.bank = 3;
    f.targets.push(npc(1));
    const requested: number[] = [];
    const cost = await buyTool(f.ctx, { id: 'arhein', itemId: 590, npc: /^Arhein$/, tile: [2803, 3430] },
        () => Number(!f.other.some(i => i.id === 590)), async total => {
            expect(shop.isOpen).toBe(false);
            requested.push(total);
            await ensureQuestCoins(f.ctx, total, { slots: 1 + Number(!f.data.balance) });
            item.buyPrice = 5;
        });
    expect(requested).toEqual([3, 5]);
    expect(f.withdrawn).toEqual([995, 3]);
    expect(f.pockets).toEqual([1]);
    expect(cost).toBe(5);
    expect(f.data.balance).toBe(1);
    expect(f.other.filter(i => i.id === 590)).toHaveLength(1);
});

test('partial bank, missing citizens and an unreachable farmer cause a fresh eligible target selection', async () => {
    const f = fixture();
    f.data.bank = 2;
    f.data.loot = 9;
    f.data.level = 10;
    f.targets.push(npc(555), { ...npc(1), optionsWithIndex: [] }, { ...npc(7, 1), reachable: false },
        { ...npc(7, 2), hp: 0 }, { ...npc(7, 3), inCombat: true }, npc(7, 4));
    await ensureQuestCoins(f.ctx, 11);
    expect(f.withdrawn).toEqual([995, 2]);
    expect(f.pockets).toEqual([4]);
    expect(f.data.balance).toBe(11);
    expect(f.travel).toContainEqual([3217, 3226]);
});

for (const [source, level, id] of [
    ['citizens', 1, 25], ['farmer', 10, 7], ['warrior', 25, 18], ['rogue', 32, 187], ['guard', 40, 32],
    ['fremennik', 45, 1305], ['knight', 55, 23], ['watchman', 65, 34], ['paladin', 70, 20],
    ['gnome', 75, 169], ['hero', 80, 21],
] as const) {
    test('coin source ' + source + ' requires current Thieving level and a reachable NPC', async () => {
        const f = fixture();
        f.targets.push(npc(id));
        f.data.level = level - 1;
        const run = () => ensureQuestCoins(f.ctx, 3, {}, [], except(source));
        await expect(run()).rejects.toThrow('Requires Thieving ' + level);
        f.data.level++;
        if (source === 'fremennik') {
            await expect(run()).rejects.toThrow('Requires The Fremennik Trials');
            f.questJournal[10115] = 'complete';
        }
        expect(f.pockets).toEqual([]);
        await run();
        expect(f.pockets).toEqual([id]);
        expect(f.travel).toEqual([]);
    });
}

test('no coin delta after a reported success switches targets and rechecks HP after a stun without eating reserved bread', async () => {
    const f = fixture();
    f.targets.push(npc(3), npc(5));
    f.data.onPick = () => {
        f.data.loot = f.pockets.length === 1 ? 0 : 3;
        f.data.stun = f.pockets.length === 2;
    };
    f.data.onWait = (n) => {
        if (n === 11) f.player.hp = 4;
        if (n === 10) f.player.hp = 7;
    };
    await ensureQuestCoins(f.ctx, 3, {}, [], { ...except('citizens'), reserveBread: true });
    expect(f.pockets).toEqual([3, 5, 3]);
    expect(f.player.hp).toBe(7);
    expect(f.other[0]!.id).toBe(2309);
});

test('contested local coins, a false pickup acknowledgment and partial stacks advance to a mapped pile', async () => {
    const f = fixture();
    f.ground.push({ ...pile(2802, 3430), reachable: false }, { ...pile(2803, 3430), id: 996 },
        pile(2804, 3430), pile(2805, 3430, 2));
    f.data.onPickup = () => { if (f.picked.length === 1) f.ground[2]!.count = 0; };
    f.data.onTravel = () => { f.ground.push(pile(3228, 3504, 3), pile(3232, 3500, 4)); return true; };
    await ensureQuestCoins(f.ctx, 5, {}, [], except('ground-local', 'ground-varrock-west', 'ground-varrock-east'));
    expect(f.picked).toEqual([[2804, 3430], [2805, 3430], [3228, 3504]]);
    expect(f.data.balance).toBe(5);
    expect(f.travel).toEqual([[3228, 3504]]);
});

for (const [source, x, z] of [
    ['ground-varrock-west', 3228, 3504], ['ground-varrock-east', 3232, 3500],
] as const) {
    test(source + ' requires local-region access and exact observed coordinates', async () => {
        const f = fixture();
        const run = () => ensureQuestCoins(f.ctx, 3, {}, [], except(source));
        f.ground.push(pile(x + 1, z), { ...pile(x, z), id: 996 }, pile(x, z));
        await run();
        expect(f.travel).toEqual([[x, z]]);
        expect(f.picked).toEqual([[x, z]]);
    });
}

function mansion() {
    const f = fixture();
    const doors: number[][] = [];
    const access = { shield: 'I searched the Black Arm Gang Headquarters', hero: 'I presented myself to Grip',
        denyEntry: false, denyExit: false };
    f.questJournal[7345] = 'complete';
    f.questJournal[7363] = 'in-progress';
    f.other.push({ id: 1588, name: "Grips' keyring", count: 1, slot: 2 });
    const move = (x: number, z: number) => { f.player.worldX = x; f.player.worldZ = z; };
    move(2767, 3122);
    const ok = { success: true };
    let component = 0;
    const state = f.ctx.sdk.getState;
    Object.assign(f.ctx.sdk, {
        getState: () => ({ ...state(), dialog: { isOpen: false }, openQuestJournal: component === 7345 ?
            { title: 'Shield of Arrav', text: access.shield } : { title: "Heroes' Quest", text: access.hero } }),
        sendClickComponent: async (id: number) => { component = id; f.data.tick++; return ok; },
        sendCloseModal: async () => ok,
        waitForCondition: async (check: (s: unknown) => boolean) => {
            const s = f.ctx.sdk.getState();
            if (!check(s)) throw new Error('Wrong journal');
            return s;
        },
        scanNearbyLocs: async () => [{ id: 2627, x: 2774, z: 3187, level: 0 }, { id: 2621, x: 2764, z: 3197, level: 0 }],
        sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
            doors.push([id, x, z, f.player.worldX, f.player.worldZ, slot]);
            if (!access.denyEntry) move(2764, 3197);
            return ok;
        },
        sendInteractLoc: async (x: number, z: number, id: number) => {
            doors.push([id, x, z, f.player.worldX, f.player.worldZ]);
            if (id === 2621) move(2763, 3197);
            else if (f.player.worldZ === 3187) move(2774, 3188);
            else if (!access.denyExit) move(2774, 3187);
            return ok;
        },
    });
    Object.assign(f.ctx.bot, { walkTo: async (x: number, z: number) => { move(x, z); return ok; }, closeInterface: async () => ok });
    return { ...f, doors, access };
}

for (const [source, x, z] of [
    ['ground-brimhaven-1', 2765, 3198], ['ground-brimhaven-2', 2767, 3197],
    ['ground-brimhaven-3', 2767, 3199], ['ground-brimhaven-4', 2768, 3198], ['ground-brimhaven-5', 2772, 3197],
] as const) {
    test(source + ' verifies both doors in both directions and only takes the requested pile', async () => {
        const f = mansion();
        f.ground.push(pile(x + 1, z), { ...pile(x, z), id: 996 }, pile(x, z));
        await ensureQuestCoins(f.ctx, 3, {}, [], except(source));
        expect(f.travel).toEqual([[2774, 3187]]);
        expect(f.picked).toEqual([[x, z]]);
        expect(f.doors).toEqual([
            [2627, 2774, 3187, 2774, 3187], [2621, 2764, 3197, 2763, 3197, 2],
            [2621, 2764, 3197, 2764, 3197], [2627, 2774, 3187, 2774, 3188],
        ]);
        expect(f.player.worldZ).toBe(3187);
    });
}

test('island access alone, a Phoenix account, missing papers or missing keyring cannot enter the mansion', async () => {
    for (const reason of ['mainland', 'phoenix', 'papers', 'missing-key', 'unstarted']) {
        const f = mansion();
        if (reason === 'mainland') f.player.worldZ = 3450;
        if (reason === 'phoenix') f.access.shield = 'I searched the Phoenix Gang Headquarters';
        if (reason === 'papers') f.access.hero = 'Now I need to present myself to Grip';
        if (reason === 'missing-key') f.other.pop();
        if (reason === 'unstarted') f.questJournal[7363] = 'not-started';
        f.ground.push(pile(2765, 3198));
        await expect(ensureQuestCoins(f.ctx, 3, {}, [], except('ground-local', 'ground-brimhaven-1')))
            .rejects.toThrow('Still need');
        expect(f.picked).toEqual([]);
        expect(f.travel).toEqual([]);
        expect(f.doors).toEqual([]);
    }
});

test('a rejected entry or a contested pile returns outside and a blocked exit does not credit coins', async () => {
    for (const fault of ['entry', 'contested', 'exit']) {
        const f = mansion();
        f.questJournal[7363] = 'complete';
        f.access.denyEntry = fault === 'entry';
        f.access.denyExit = fault === 'exit';
        if (fault !== 'contested') f.ground.push(pile(2765, 3198));
        await expect(ensureQuestCoins(f.ctx, 3, {}, [], except('ground-brimhaven-1')))
            .rejects.toThrow(fault === 'exit' ? 'Could not verify the return' : 'Still need');
        expect(f.data.balance).toBe(fault === 'exit' ? 3 : 0);
        expect(f.player.worldZ).toBe(fault === 'exit' ? 3188 : 3187);
    }
});

test('retry a contested final coin spawn after a dry pass in the same run', async () => {
    const f = fixture();
    f.data.onWait = (n) => {
        if (n !== 10 || f.ground.length) throw new Error('Unexpected wait');
        f.ground.push(pile(3232, 3500));
    };
    await ensureQuestCoins(f.ctx, 3, {}, [], { ...except('ground-varrock-east'), revisitSources: true });
    expect(f.travel).toEqual([[3232, 3500], [3232, 3500]]);
    expect(f.data.balance).toBe(3);
});

test('failed travel switches routes, while stale state, death, cancellation and updates stop dispatch', async () => {
    const f = fixture();
    f.data.onTravel = () => f.travel.length > 1;
    f.ground.push(pile(3232, 3500));
    await ensureQuestCoins(f.ctx, 3, {}, [], except('ground-varrock-west', 'ground-varrock-east'));
    expect(f.travel).toEqual([[3228, 3504], [3232, 3500]]);
    for (const cause of ['stale', 'death', 'cancel', 'update']) {
        const g = fixture();
        const ac = new AbortController();
        g.targets.push(npc(1));
        g.data.onPick = () => {
            if (cause === 'stale') g.data.age = 12_000;
            if (cause === 'death') g.player.lifeId++;
            if (cause === 'cancel') ac.abort(new Error('cancelled'));
            if (cause === 'update') throw new TaskUpdateAccepted();
        };
        await expect(executionContext.run({ signal: ac.signal },
            () => ensureQuestCoins(g.ctx, 3, {}, [], except('citizens', 'ground-varrock-east')))).rejects.toThrow();
        expect(g.pockets).toEqual([1]);
        expect(g.travel).toEqual([]);
    }
});

test('a full backpack blocks new stacks and a spare purchase slot cannot be filled with incidental loot', async () => {
    const f = fixture();
    f.data.level = 99;
    f.targets.push(npc(20));
    while (f.other.length < 26) f.other.push({ id: 1891, name: 'Cake', count: 1 });
    const fund = () => ensureQuestCoins(f.ctx, 3, { slots: 2 }, [], except('paladin', 'ground-local'));
    f.ground.push(pile(2803, 3430));
    await fund();
    expect(f.pockets).toEqual([]);
    expect(f.data.balance).toBe(3);
    f.data.balance = 0;
    f.other.push({ id: 28, name: 'Insect repellent', count: 1 }, { id: 1925, name: 'Bucket', count: 1 });
    await expect(fund()).rejects.toThrow('No space');
    expect(f.picked).toHaveLength(1);
});

for (const start of ['inside', 'outside', 'blocked']) {
    test('farmer coins verify the west stile from ' + start, async () => {
        const f = fixture();
        f.data.level = 10;
        f.data.balance = 14;
        f.data.loot = 9;
        const crossing: number[] = [];
        f.player.worldX = start === 'outside' ? 2654 : 2652;
        f.player.worldZ = start === 'outside' ? 3311 : 3351;
        if (start !== 'outside') f.targets.push(npc(7));
        Object.assign(f.ctx.sdk, {
            scanNearbyLocs: async () => [{ id: 993, x: 2638, z: 3350, level: 0 }],
            sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
                crossing.push(f.player.worldX);
                if (x === 2638 && z === 3350 && id === 993 && op === 1 && start !== 'blocked') {
                    f.player.worldX = f.player.worldX === 2637 ? 2640 : 2637;
                    if (f.player.worldX === 2640) f.targets.push(npc(7));
                }
                return { success: true };
            },
        });
        const run = () => ensureQuestCoins(f.ctx, 15, {}, [], except('farmer'));
        if (start === 'blocked') await expect(run()).rejects.toThrow('Could not return');
        else {
            await run();
            expect(crossing).toEqual(start === 'outside' ? [2637, 2640] : [2640]);
            expect([f.player.worldX, f.player.worldZ]).toEqual([2637, 3350]);
        }
        expect(f.data.balance).toBe(23);
        expect(f.pockets).toEqual([7]);
    });
}
