import { expect, test } from 'bun:test';
import { breadMerchants, canUseKamen, getKamenBread, onKaramja, openQuartermasterShop } from './bread-merchants';
import type { QuestContext } from './quests/shared';

const next = 'Click here to continue';
const offer = ['Okay then.', 'No thanks.'];
const shop = ['Yes please. What are you selling?', 'No thanks.'];

function fixture(npcId = 996, coins = 0) {
    const npc = { id: npcId, name: npcId === 1208 ? 'Quartermaster' : 'Kamen', reachable: true };
    const player = { worldX: 2326, worldZ: 9800, level: 0, hp: 9, isDead: false, lifeId: 1,
        combat: { inCombat: false, targetType: 'none' } };
    const state = {
        player, inGame: true, nearbyNpcs: [npc], questJournal: {} as Record<number, string>,
        inventory: coins ? [{ id: 995, count: coins }] : [],
        shop: { isOpen: false, title: "Quartermaster's Stores" },
    };
    const pages: string[][] = [];
    const clicks: string[] = [];
    const ctx = {
        sdk: {
            getState: () => state,
            findNearbyNpc: (name: RegExp) => name.test(npc.name) ? npc : undefined,
            getDialog: () => ({ isOpen: !!pages.length, options: (pages[0] ?? []).map(text => ({ text })) }),
            waitForTicks: async (ticks: number) => wait(ticks),
            clickDialogByText: async (choice: RegExp) => {
                const selected = pages.shift()?.find(text => choice.test(text));
                if (!selected) throw new Error('Unexpected dialog click');
                clicks.push(selected);
                if (!pages.length) finish();
                return { success: true };
            },
        },
        bot: { talkTo: async () => ({ success: true }) },
    } as unknown as QuestContext;
    let finish = () => {};
    let wait = (_ticks: number) => {};
    return { ctx, state, player, npc, clicks, pages, onFinish(fn: () => void) { finish = fn; },
        onWait(fn: (ticks: number) => void) { wait = fn; } };
}

test('every alternate seller maps to the configured NPC on plane zero', async () => {
    const ids = [971, 560, 516, 1282, 1208, 1208, 557];
    const names = ['Chadwell', 'Jiminua', 'Obli', 'Sigmund The Merchant', 'Quartermaster', 'Quartermaster', 'Wydin'];
    expect(breadMerchants).toHaveLength(ids.length);
    await Promise.all(breadMerchants.map(async ({ tile: [x, z], npc }, i) => {
        expect(npc.test(names[i]!)).toBe(true);
        const path = `../../server/content/maps/m${x >> 6}_${z >> 6}.jm2`;
        const map = await Bun.file(new URL(path, import.meta.url)).text();
        const spawns = map.split('==== NPC ====')[1]!.split('====')[0]!.split(/\r?\n/);
        expect(spawns).toContain(`0 ${x % 64} ${z % 64}: ${ids[i]}`);
    }));
});

test('shop access respects quest gates, location, combat, and the local-only zero-stock store', () => {
    const { ctx, state, player, npc } = fixture(557);
    const eligible = () => breadMerchants.filter(m => m.eligible(ctx)).map(m => m.id);
    Object.assign(player, { worldX: 3014, worldZ: 3204 });
    expect(eligible()).toEqual(['wydin']);
    npc.reachable = false;
    expect(eligible()).toEqual([]);
    state.questJournal = { 7352: 'complete', 10115: 'complete', 7376: 'complete' };
    expect(eligible()).toEqual(['chadwell', 'sigmund']);
    for (const [worldX, worldZ] of [[2767, 3122], [2824, 2959], [2729, 3164], [2772, 3232]]) {
        Object.assign(player, { worldX, worldZ });
        expect(onKaramja(ctx)).toBe(true);
        expect(eligible()).toEqual(['jiminua', 'obli']);
    }
    state.questJournal[7376] = 'in-progress';
    expect(eligible()).toEqual(['jiminua']);
    player.combat.inCombat = true;
    expect(eligible()).toEqual([]);
    player.combat.inCombat = false;
    player.level = 1;
    expect(eligible()).toEqual([]);
});

test('the quartermaster has one active inventory and opens it by dialogue', async () => {
    const { ctx, state, player, pages, clicks, onFinish } = fixture(1208);
    Object.assign(player, { worldX: 2194, worldZ: 3140 });
    for (const [progress, id] of [['in-progress', 'quartermaster'], ['complete', 'quartermaster-upgraded']] as const) {
        state.questJournal[8576] = progress;
        const available = breadMerchants.filter(m => m.eligible(ctx));
        expect(available.map(m => m.id)).toEqual([id]);
        expect(available[0]?.open).toBe(openQuartermasterShop);
        state.shop.isOpen = false;
        pages.push([next], [next], shop, [next]);
        onFinish(() => { state.shop.isOpen = true; });
        await openQuartermasterShop(ctx);
    }
    expect(clicks.filter(text => text === shop[0])).toHaveLength(2);
    state.shop.title = 'Other shop';
    await expect(openQuartermasterShop(ctx)).rejects.toThrow('did not open');
});

test('Kamen requires a reachable camp, three slots, and enough HP for the free offer', async () => {
    const { ctx, state, player, npc, clicks } = fixture(996, 74);
    expect(canUseKamen(ctx)).toBe(true);
    npc.reachable = false;
    expect(canUseKamen(ctx)).toBe(false);
    npc.reachable = true;
    player.hp = 8;
    expect(canUseKamen(ctx)).toBe(false);
    player.hp = 9;
    while (state.inventory.length < 25) state.inventory.push({ id: 1931, count: 1 });
    expect(canUseKamen(ctx)).toBe(true);
    state.inventory.push({ id: 1931, count: 1 });
    await expect(getKamenBread(ctx)).rejects.toThrow('three free slots');
    expect(clicks).toEqual([]);
});

test('free Kamen meal grants one new loaf and never reopens the menu', async () => {
    const { ctx, state, pages, clicks, onFinish } = fixture();
    pages.push([next], offer, [next]);
    onFinish(() => { state.inventory.push({ id: 2309, count: 1 }); });
    await getKamenBread(ctx);
    expect(clicks).toEqual([next, 'Okay then.', next]);
});

test('the brew grants bread before the final page and targetless combat clears later', async () => {
    const { ctx, player, state, pages, clicks, onWait } = fixture();
    pages.push(offer, [next], [next]);
    let tick = 27;
    onWait(ticks => {
        for (let i = 0; i < ticks; i++) {
            tick++;
            if (tick === 35) {
                state.inventory.push({ id: 2309, count: 1 });
                player.combat.inCombat = true;
            }
            if (tick === 36) {
                player.hp -= 3;
                pages.push([next]);
            }
            if (tick === 42) player.combat.inCombat = false;
        }
    });
    await getKamenBread(ctx);
    expect(clicks).toEqual(['Okay then.', next, next, next]);
    expect(ctx.sdk.getDialog()?.isOpen).toBe(false);
    expect(player.combat.inCombat).toBe(false);
    expect(player.hp).toBe(6);
});

test('a real combat target or respawn during the brew is not treated as self damage', async () => {
    for (const change of ['target', 'respawn']) {
        const { ctx, player, state, pages, clicks, onFinish } = fixture();
        pages.push(offer, [next]);
        onFinish(() => {
            state.inventory.push({ id: 2309, count: 1 });
            if (change === 'target') player.combat = { inCombat: true, targetType: 'npc' };
            else player.lifeId++;
        });
        await expect(getKamenBread(ctx)).rejects.toThrow('did not confirm');
        expect(clicks).toEqual(['Okay then.', next]);
    }
});

test('paid Kamen meal declines the brew, accepts the second offer, and verifies 75 coins spent', async () => {
    const { ctx, state, player, pages, clicks, onFinish } = fixture(996, 75);
    player.hp = 8;
    pages.push(offer, [next], [next], [next], offer, [next]);
    onFinish(() => { state.inventory = [{ id: 2309, count: 1 }]; });
    await getKamenBread(ctx);
    expect(clicks).toEqual(['No thanks.', next, next, next, 'Okay then.', next]);
});

test('a stale brew menu or changed life never leads to an acceptance', async () => {
    const { ctx, player, pages, clicks, onWait } = fixture(996, 75);
    pages.push(offer, offer);
    await expect(getKamenBread(ctx)).rejects.toThrow('did not advance');
    pages.unshift([next]);
    onWait(() => { player.lifeId++; });
    await expect(getKamenBread(ctx)).rejects.toThrow('unsafe');
    expect(clicks).toEqual(['No thanks.', next]);
});

test('a preexisting loaf or a missing payment is insufficient proof', async () => {
    const { ctx, state, pages, onFinish } = fixture(996, 75);
    state.inventory.push({ id: 2309, count: 1 });
    pages.push(offer, [next], offer, [next]);
    await expect(getKamenBread(ctx)).rejects.toThrow('did not confirm');
    pages.push(offer, [next], offer, [next]);
    onFinish(() => { state.inventory.push({ id: 2309, count: 1 }); });
    await expect(getKamenBread(ctx)).rejects.toThrow('did not confirm');
});

test('a delayed Kamen choice advances once without clicking the brew twice', async () => {
    const { ctx, state, clicks, pages, onWait, onFinish } = fixture();
    pages.push(offer, offer, [next]);
    let pending = 0;
    onWait(ticks => {
        if (clicks.length === 1 && (pending += ticks) >= 4 && pages[0] === offer) pages.shift();
    });
    onFinish(() => state.inventory.push({ id: 2309, count: 1 }));
    await getKamenBread(ctx);
    expect(clicks).toEqual(['Okay then.', next]);
});
