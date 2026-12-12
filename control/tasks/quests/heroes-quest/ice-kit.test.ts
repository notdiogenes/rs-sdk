import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import { mealItems } from '../../food';
import { runHeroesIceRoute } from '../heroes-quest';
import type { QuestContext } from '../shared';
import { prepareHeroesIceKit } from './ice-kit';

const noGloves = '1) An Entranan firebird feather. I should check where I can find an Entrana firebird.';
const hasGloves = '1) An Entranan firebird feather. I obtained ice gloves from the Ice Queen.';
const hasFeather = '1) An Entranan firebird feather - I now have one!';
const meals = [379, 333, 329, 2140, 1893, 1895, 2142, 361];
const goals = [1577, 1579, 1584, 1585, 1586, 1588, 2148, 2149, 556, 558];
const row = (id: number, slot: number) => ({
    id, slot, count: 1, name: mealItems.find(i => i.id === id)?.name ?? 'Item ' + id,
});

function fixture(pack: number[] = [], bank: number[] = []) {
    const calls: string[] = [];
    const ok = { success: true, message: 'ok' };
    const data = { tick: 1, page: noGloves, journal: 'in-progress', age: 0, mining: 50, open: false,
        modal: -1, reachable: true, restore: true, take: true, arrive: () => {}, waited: () => {} };
    const player = { lifeId: 1, worldX: 2904, worldZ: 3510, level: 0, isDead: false, hp: 70, maxHp: 70,
        combat: { inCombat: false } };
    const equipment: ReturnType<typeof row>[] = [];
    const prayers = { prayerLevel: 43, prayerPoints: 43, activePrayers: Array<boolean>(15).fill(false) };
    const inventory = () => pack.map(row);
    const state = () => ({ inGame: true, tick: data.tick, player: { ...player }, prayers: { ...prayers },
        equipment, inventory: inventory(), nearbyNpcs: [], skills: [{ name: 'Mining', level: data.mining, baseLevel: 50 }],
        modalInterface: data.modal, dialog: { isOpen: false }, questJournal: { 7363: data.journal },
        openQuestJournal: { title: "Heroes' Quest", text: data.page } });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: inventory, getSkill: () => ({ level: 50 }),
            isBankOpen: () => data.open, getBankItems: () => bank.map(row),
            sendClickComponent: async (id: number) => { calls.push('page-' + id); data.tick++; return ok; },
            waitForTicks: async (n: number) => {
                if ((data.tick += n) > 100) throw new Error('Unexpected loop');
                data.waited();
                return state();
            },
            waitForCondition: async (fn: (s: ReturnType<typeof state>) => boolean) => {
                if (!fn(state())) throw new Error('Unconfirmed effect');
                return state();
            },
            scanNearbyLocs: async () => [{ id: 410, x: 2925, z: 3483, level: 0, reachable: data.reachable,
                optionsWithIndex: [{ opIndex: 1, text: 'Pray-at' }] }],
        },
        bot: {
            closeInterface: async () => ok,
            openBank: async () => { data.open = true; calls.push('bank'); return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async ({ id }: { id: number }, amount: number, { asNote }: { asNote: boolean }) => {
                if (!data.open || asNote || amount !== 1) throw new Error('Wrong withdrawal');
                calls.push('take-' + id);
                if (data.take) pack.push(...bank.splice(bank.indexOf(id), 1));
                return ok;
            },
            depositItem: async ({ slot }: { slot: number }) => {
                calls.push('deposit-' + pack[slot]);
                bank.push(...pack.splice(slot, 1));
                return ok;
            },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                calls.push([x, z, level].join(','));
                Object.assign(player, { worldX: x, worldZ: z, level });
                data.arrive();
                return ok;
            },
            deactivateAllPrayers: async () => { prayers.activePrayers.fill(false); return ok; },
            interactLoc: async ({ id }: { id: number }) => {
                if (id !== 410) throw new Error('Unexpected interaction');
                calls.push('altar');
                if (data.restore) prayers.prayerPoints = prayers.prayerLevel;
                return ok;
            },
            eatFood: async ({ slot }: { slot: number }) => {
                calls.push('ate-' + pack[slot]);
                pack.splice(slot, 1);
                player.hp += 12;
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, pack, bank, calls, data, equipment, player, prayers };
}

test('skip the mountain when gloves are worn, carried or banked, even at Mining 1', async () => {
    for (const source of ['worn', 'pack', 'bank']) {
        const f = fixture(source === 'pack' ? [1580] : [], source === 'bank' ? [1580] : []);
        if (source === 'worn') f.equipment.push(row(1580, 9));
        f.data.mining = 1;
        expect(await prepareHeroesIceKit(f.ctx, hasGloves)).toMatchObject({ next: 'entrana', itemId: 1580, source });
        expect(f.calls).toEqual(source === 'bank' ? ['bank', 'take-1580'] : []);
        expect(f.data.open).toBe(false);
    }
});

test('a banked pair is still withdrawn at the ice-kit stop before admission', async () => {
    const f = fixture([], [1580]);
    expect(await runHeroesIceRoute(f.ctx, hasGloves, 'ice-kit')).toMatchObject({
        next: 'entrana', source: 'bank', itemId: 1580,
    });
    expect(f.calls).toEqual(['bank', 'take-1580']);
});

test('after a west retreat retry the interrupted page before any withdrawal and take the banked pair once', async () => {
    for (const fault of ['combat', 'idle', 'life', 'other']) {
        const f = fixture([1265, ...meals, 2149], [1580]);
        Object.assign(f.player, { worldX: 2837, worldZ: 3518 });
        f.data.page = noGloves;
        const wait = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
        let reads = 0;
        f.ctx.sdk.waitForCondition = async (...args) => {
            if (++reads === 1) {
                f.player.combat.inCombat = fault !== 'idle';
                f.data.tick += 17;
                if (fault === 'life') f.player.lifeId++;
                f.data.page = hasGloves;
                throw new Error(fault === 'other' ? 'Disconnected' : 'waitForCondition timed out');
            }
            return wait(...args);
        };
        const result = prepareHeroesIceKit(f.ctx);
        if (fault === 'combat') {
            expect(await result).toMatchObject({ next: 'entrana', source: 'bank', itemId: 1580, meals: 8 });
            expect(f.calls).toEqual(['page-7363', 'page-7363', 'bank', 'take-1580']);
            expect(f.bank).toHaveLength(0);
        } else {
            await expect(result).rejects.toThrow(fault === 'other' ? 'Disconnected' : 'waitForCondition timed out');
            expect(f.calls).toEqual(['page-7363']);
            expect(f.bank).toEqual([1580]);
        }
        expect(f.data.open).toBe(false);
    }
});

test('resume past Entrana when the feather is already carried or in the bank', async () => {
    const carried = fixture([1580, 1583]);
    expect(await runHeroesIceRoute(carried.ctx, hasFeather, 'entrana')).toMatchObject({
        next: 'eel-kit', source: 'pack', itemId: 1583,
    });
    expect(carried.calls).toEqual([]);
    const banked = fixture([1580], [1583]);
    expect(await runHeroesIceRoute(banked.ctx, hasFeather, 'entrana')).toMatchObject({
        next: 'eel-kit', source: 'bank', itemId: 1583,
    });
    expect(banked.calls).toEqual(['bank', 'take-1583']);
});

test('a carried or banked feather takes precedence over gloves and supplies', async () => {
    const carried = fixture([1583]);
    expect(await prepareHeroesIceKit(carried.ctx)).toMatchObject({ next: 'eel-kit', source: 'pack' });
    expect(carried.calls).toEqual([]);
    const banked = fixture([1580, ...goals], [1580, 1583]);
    banked.data.page = hasFeather;
    expect(await prepareHeroesIceKit(banked.ctx)).toMatchObject({ next: 'eel-kit', source: 'bank', itemId: 1583 });
    expect(banked.calls).toEqual(['page-7363', 'bank', 'take-1583']);
    expect(banked.pack).toEqual([1580, ...goals, 1583]);
});

test('require the actual item after a positive journal line or a successful bank click', async () => {
    const gone = fixture([1265, ...meals]);
    expect((await prepareHeroesIceKit(gone.ctx, hasFeather)).next).toBe('rockslide');
    expect(gone.calls).toEqual(['bank', '2837,3517,0']);
    const missed = fixture([], [1580]);
    missed.data.take = false;
    await expect(prepareHeroesIceKit(missed.ctx, hasGloves)).rejects.toThrow('Unconfirmed');
    expect(missed.data.open).toBe(false);
});

test('reconcile an equipped tool and mixed food on the exact west tile without crossing or moving', async () => {
    const f = fixture([...meals, ...goals]);
    f.equipment.push(row(1275, 3));
    Object.assign(f.player, { worldX: 2837, worldZ: 3517 });
    expect(await prepareHeroesIceKit(f.ctx, noGloves)).toMatchObject({
        next: 'rockslide', itemId: 1275, source: 'worn', meals: 8, prayer: 43, tick: 2,
        position: { x: 2837, z: 3517, level: 0 },
    });
    expect(f.calls).toEqual([]);
});

test('resolve the selected pick and final meal from bank while protecting gang and eel progress', async () => {
    const f = fixture([...Array(11).fill(42), ...goals, ...meals.slice(1)], [1267, 1275, 379]);
    const result = await prepareHeroesIceKit(f.ctx, noGloves, { pickaxe: { itemId: 1267 } });
    expect(result).toMatchObject({ next: 'rockslide', itemId: 1267, source: 'bank', meals: 8, freeSlots: 1 });
    expect(f.bank).toEqual([1275, 42, 42, 42]);
    expect(f.pack.slice(-19)).toEqual([...goals, ...meals.slice(1), 1267, 379]);
});

test('heal and replace the meal, then replenish Prayer before approaching the rockslide', async () => {
    const f = fixture([1265, ...meals], [379]);
    f.prayers.prayerPoints = 11;
    f.prayers.activePrayers[14] = true;
    f.player.hp = 43;
    expect(await prepareHeroesIceKit(f.ctx, noGloves)).toMatchObject({ meals: 8, prayer: 43 });
    expect(f.calls).toEqual(['ate-379', 'bank', 'take-379', '2925,3482,0', 'altar', '2837,3517,0']);
    const missed = fixture([1265, ...meals]);
    missed.data.restore = false;
    missed.prayers.prayerPoints = 0;
    await expect(prepareHeroesIceKit(missed.ctx, noGloves)).rejects.toThrow('restore Prayer');
    expect(missed.calls).toEqual(['2925,3482,0', 'altar']);
});

for (const fault of ['warning', 'wrong-tile', 'unreachable']) {
    test('do not click the altar on ' + fault, async () => {
        const f = fixture([1265, ...meals]);
        f.prayers.prayerPoints = 0;
        f.data.arrive = () => {
            if (fault === 'warning') f.data.modal = 1908;
            if (fault === 'wrong-tile') f.player.worldZ--;
            if (fault === 'unreachable') f.data.reachable = false;
        };
        await expect(prepareHeroesIceKit(f.ctx, noGloves)).rejects.toThrow('Guthix altar');
        expect(f.calls).toEqual(['2925,3482,0']);
        expect(f.prayers.prayerPoints).toBe(0);
    });
}

test('reject stale, inactive, untrained or depleted entry observations before any supply action', async () => {
    for (const key of ['age', 'journal', 'mining', 'prayer'] as const) {
        const f = fixture([1265, ...meals]);
        if (key === 'age') f.data.age = 2500;
        if (key === 'journal') f.data.journal = 'not-started';
        if (key === 'mining') f.data.mining = 49;
        if (key === 'prayer') f.prayers.prayerLevel = 42;
        await expect(prepareHeroesIceKit(f.ctx, noGloves)).rejects.toThrow();
        expect(f.calls).toEqual([]);
    }
});

test('travel success alone cannot prove a valid handoff', async () => {
    for (const change of ['tile', 'floor', 'boost', 'item', 'life'] as const) {
        const f = fixture([1265, ...meals, 1579]);
        f.data.waited = () => {
            if (change === 'tile') f.player.worldX++;
            if (change === 'floor') f.player.level++;
            if (change === 'boost') f.data.mining--;
            if (change === 'item') f.pack.pop();
            if (change === 'life') f.player.lifeId++;
        };
        await expect(prepareHeroesIceKit(f.ctx, noGloves)).rejects.toThrow();
        expect(f.calls).toEqual(['2837,3517,0']);
    }
});

test('a stale west return with seven meals stops during funding and rechecks all supplies on a fresh resume', async () => {
    // prayer2 reached the west landing at 54 HP after one lobster, then
    // lost updates during the 11-tick wait after a pickpocket stun.
    const f = fixture([1265, 1584, 2149, ...Array<number>(7).fill(379)]);
    Object.assign(f.player, { worldX: 2837, worldZ: 3518, hp: 54 });
    f.prayers.prayerPoints = 0;
    let attempts = 0;
    Object.assign(f.ctx.sdk, {
        getNearbyNpcs: () => [{ id: 1, index: 12, distance: 1,
            optionsWithIndex: [{ opIndex: 3, text: 'Pickpocket' }] }],
        waitForTicks: async (n: number) => {
            if (n === 11) {
                f.data.age = 92_040;
                throw new Error('waitForTicks(11) safety timeout - no state updates received');
            }
            f.data.tick += n;
        },
    });
    Object.assign(f.ctx.bot, { pickpocketNpc: async () => {
        attempts++;
        return { success: false, reason: 'stunned', message: 'Stunned while pickpocketing Man' };
    } });
    await expect(prepareHeroesIceKit(f.ctx)).rejects.toThrow('fresh state');
    expect(attempts).toBe(1);
    expect(f.calls).not.toContain('altar');
    expect(f.data.open).toBe(false);
    expect(f.pack).toEqual([1265, 1584, 2149, ...Array<number>(7).fill(379)]);
    f.data.age = 0;
    f.data.tick++;
    f.bank.push(379);
    expect(await prepareHeroesIceKit(f.ctx)).toMatchObject({ next: 'rockslide', pickaxe: 1265, meals: 8, prayer: 43 });
    expect(f.calls.filter(c => c === 'page-7363' || c === 'take-379' || c === 'altar'))
        .toEqual(['page-7363', 'page-7363', 'take-379', 'altar']);
    expect(attempts).toBe(1);
});

test('a lost meal after arrival is replenished before credit', async () => {
    const f = fixture([1265, ...meals], [379]);
    f.data.arrive = () => { f.pack.pop(); };
    expect((await prepareHeroesIceKit(f.ctx, noGloves)).meals).toBe(8);
    expect(f.calls).toEqual(['2837,3517,0', 'bank', 'take-379']);
});

test('cancel the old life on approach, then rebuild only missing supplies in the new attempt', async () => {
    const f = fixture([1265, ...meals, 1579], [1267]);
    const attempt = new AbortController();
    f.data.arrive = () => {
        f.player.isDead = true;
        f.player.hp = 0;
        f.pack.shift();
        attempt.abort(new Error('life ended'));
    };
    await expect(executionContext.run({ signal: attempt.signal }, () =>
        prepareHeroesIceKit(f.ctx, noGloves))).rejects.toThrow('life ended');
    expect(f.calls).toEqual(['2837,3517,0']);
    Object.assign(f.player, { isDead: false, hp: 70, lifeId: 2, worldX: 3221, worldZ: 3218 });
    f.data.arrive = () => {};
    expect(await prepareHeroesIceKit(f.ctx, noGloves)).toMatchObject({
        next: 'rockslide', lifeId: 2, itemId: 1267, source: 'bank', meals: 8,
    });
    expect(f.calls).toEqual(['2837,3517,0', 'bank', 'take-1267', '2837,3517,0']);
    expect(f.pack).toEqual([...meals, 1579, 1267]);
});

test.each([false, true])('verify a real glove arrives after an ineffective withdrawal, success=%s', async success => {
    const f = fixture([2149], [1580]);
    const original = f.ctx.bot.withdrawItem;
    f.ctx.bot.withdrawItem = async () => {
        f.ctx.bot.withdrawItem = original;
        return { success, amountWithdrawn: 0, message: 'missing effect' };
    };
    expect(await prepareHeroesIceKit(f.ctx, hasGloves)).toMatchObject({ next: 'entrana', source: 'bank' });
    expect(f.pack).toEqual([2149, 1580]);
    expect(f.calls).toEqual(['bank', 'bank', 'take-1580']);
});

test('on Entrana resolve a missing meal before taking the banked pickaxe and rechecking the kit', async () => {
    const f = fixture([2149,...meals.slice(1)], [1265,379]);
    Object.assign(f.player,{worldX:2851,worldZ:3372});
    const result = await prepareHeroesIceKit(f.ctx,noGloves);
    expect(result).toMatchObject({next:'rockslide',pickaxe:1265,meals:8,source:'bank'});
    expect(f.calls.filter(call => call.startsWith('take-'))).toEqual(['take-379','take-1265']);
    expect(f.pack).toContain(2149);
});

test('retain the original tool source while healing and replacing a meal', async () => {
    const f = fixture([...meals], [1267, 379]);
    f.player.hp = 42;
    expect(await prepareHeroesIceKit(f.ctx, noGloves, { pickaxe: { itemId: 1267 } })).toMatchObject({
        next: 'rockslide', itemId: 1267, source: 'bank', meals: 8,
    });
    expect(f.calls.filter(call => call.startsWith('take-'))).toEqual(['take-1267', 'take-379']);
});

test('a replacement of the same tier has its own source after loss on approach', async () => {
    const f = fixture([1267, ...meals], [1267]);
    f.data.arrive = () => { f.pack.shift(); };
    expect(await prepareHeroesIceKit(f.ctx, noGloves)).toMatchObject({
        next: 'rockslide', itemId: 1267, source: 'bank', meals: 8,
    });
    expect(f.calls).toEqual(['2837,3517,0', 'bank', 'take-1267']);
});
