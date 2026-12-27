import { expect, test } from 'bun:test';
import { ensurePrayerLevel, restorePrayerAtAltar } from './prayer-supply';
import { ikovWarriorStocked } from './quests/temple-of-ikov';
import type { QuestContext } from './quests/shared';

const destination = { x: 2809, z: 3441 };

function fixture() {
    const inventory: { id: number; count: number }[] = [];
    const equipment: typeof inventory = [];
    const bank: typeof inventory = [];
    const state = {
        inGame: true, tick: 1, inventory, equipment, skills: [], questJournal: {},
        player: { lifeId: 1, isDead: false, worldX: 2925, worldZ: 3482, level: 0, combat: { inCombat: false }, hp: 99 },
        prayers: { prayerLevel: 37, prayerPoints: 1, activePrayers: [false] },
        modalInterface: -1, modalOpen: false, dialog: { isOpen: false, isWaiting: false },
    };
    const visits: string[] = [];
    const altar = { id: 410, level: 0, x: 2925, z: 3483, reachable: true,
        optionsWithIndex: [{ opIndex: 1, text: 'Pray-at' }] };
    let opened = false;
    const sdk = {
        getState: () => state, getStateAge: () => 0,
        getSkill: (name: string) => ({ baseLevel: name === 'Prayer' ? state.prayers.prayerLevel : 40 }),
        getInventory: () => inventory, getEquipment: () => equipment, getBankItems: () => bank,
        isBankOpen: () => opened, scanNearbyLocs: async () => [altar],
        waitForCondition: async () => {},
    };
    const bot = {
        closeBank: async () => { opened = false; visits.push('closed'); },
        travelTo: async (tile: unknown, options: unknown) => {
            expect(tile).toEqual({ x: 2925, z: 3482, level: 0 });
            expect(options).toEqual({ tolerance: 0 });
            visits.push('altar');
            return { success: true };
        },
        interactLoc: async () => {
            state.prayers.prayerPoints = 37;
            visits.push('restored');
            return { success: true, message: 'ok' };
        },
    };
    return { ctx: { sdk, bot } as unknown as QuestContext, state, sdk, bot, visits, bank, altar, open: () => { opened = true; } };
}

test('Ikov honors equipped bows, banked bows at the planned Ranged floor, and stocked knives', () => {
    const { ctx, sdk, state, bank } = fixture();
    sdk.getSkill = () => ({ baseLevel: 1 });
    expect(ikovWarriorStocked(ctx)).toBe(false);
    state.equipment.push({ id: 857, count: 1 });
    expect(ikovWarriorStocked(ctx)).toBe(true);
    state.equipment.pop();
    bank.push({ id: 861, count: 1 });
    expect(ikovWarriorStocked(ctx, bank)).toBe(false);
    bank.push({ id: 855, count: 1 });
    expect(ikovWarriorStocked(ctx, bank)).toBe(true);
    bank.pop();
    state.inventory.push({ id: 864, count: 10 });
    bank.push({ id: 864, count: 10 });
    expect(ikovWarriorStocked(ctx, bank)).toBe(true);
});

test('existing level skips training and a stocked alternative skips training at the bank', async () => {
    const { ctx, visits, state, open, bank } = fixture();
    await ensurePrayerLevel(ctx, 37, destination);
    expect(visits).toEqual([]);
    open();
    state.prayers.prayerLevel = 1;
    bank.push({ id: 857, count: 1 });
    await ensurePrayerLevel(ctx, 37, destination, () => ikovWarriorStocked(ctx, ctx.sdk.getBankItems()));
    expect(visits).toEqual(['closed']);
});

test('full points skip the altar while depleted points require observed restoration', async () => {
    const { ctx, visits } = fixture();
    await restorePrayerAtAltar(ctx, 'test-altar');
    await restorePrayerAtAltar(ctx, 'test-altar');
    expect(visits).toEqual(['altar', 'restored']);
});

test('altar success without restored points is rejected', async () => {
    const { ctx, bot } = fixture();
    bot.interactLoc = async () => ({ success: true, message: 'ok' });
    await expect(restorePrayerAtAltar(ctx, 'test-altar')).rejects.toThrow('did not restore');
});

test('active protection stays on in combat and a changed life stops the altar action', async () => {
    const { ctx, visits, state, sdk } = fixture();
    state.player.combat.inCombat = true;
    state.prayers.activePrayers[0] = true;
    await expect(restorePrayerAtAltar(ctx, 'test-altar')).rejects.toThrow('during combat');
    state.prayers.activePrayers[0] = false;
    state.player.combat.inCombat = false;
    sdk.scanNearbyLocs = async () => { state.player.lifeId++; return []; };
    await expect(restorePrayerAtAltar(ctx, 'test-altar')).rejects.toThrow('same life');
    expect(visits).toEqual(['altar']);
});


for (const origin of ['restored', 'unreachable', 'approach blocked', 'no gain', 'life changed'] as const) {
    test('Burthorpe Prayer source and exact Guthix fallback ' + origin, async () => {
        const { ctx, state, sdk, bot, altar } = fixture();
        const route: number[] = [];
        const actions: number[] = [];
        const chaos = { ...altar, id: 411, x: 2932, z: 3513, reachable: origin !== 'unreachable' };
        bot.travelTo = async (tile, options) => {
            const first = !route.length;
            expect(tile).toEqual(first ? { x: 2932, z: 3513, level: 0 } : { x: 2925, z: 3482, level: 0 });
            expect(options).toEqual({ tolerance: first ? 2 : 0 });
            route.push(first ? 411 : 410);
            if (first && origin === 'approach blocked') return { success: false };
            Object.assign(state.player, first ? { worldX: 2931, worldZ: 3512 } : { worldX: 2925, worldZ: 3482 });
            return { success: true };
        };
        sdk.scanNearbyLocs = async () => {
            if (origin === 'life changed') state.player.lifeId++;
            return [chaos, altar];
        };
        Object.assign(bot, { interactLoc: async ({ id }: { id: number }) => {
            actions.push(id);
            if (id === 410 || origin === 'restored') state.prayers.prayerPoints = 37;
            return { success: true, message: 'ok' };
        } });
        const visit = restorePrayerAtAltar(ctx, 'test-altar', undefined, 'burthorpe');
        if (origin === 'life changed') {
            await expect(visit).rejects.toThrow('same life');
            expect(route).toEqual([411]);
            expect(actions).toEqual([]);
        } else {
            await visit;
            expect(route).toEqual(origin === 'restored' ? [411] : [411, 410]);
            expect(actions).toEqual(origin === 'unreachable' || origin === 'approach blocked' ? [410] : route);
            expect(state.prayers.prayerPoints).toBe(37);
        }
    });
}

for (const mode of ['warning', 'unrelated', 'still open', 'life changed'] as const) {
    test('Chaos altar interface guard ' + mode, async () => {
        const { ctx, state, bot, sdk, visits } = fixture();
        bot.travelTo = async tile => {
            const { x } = tile as { x: number };
            visits.push('walk-' + x);
            if (x === 2932) {
                Object.assign(state.player, { worldX: 2934, worldZ: 3512 });
                state.modalInterface = mode === 'unrelated' ? 1907 : 1908;
                state.modalOpen = true;
            } else Object.assign(state.player, { worldX: 2925, worldZ: 3482 });
            return { success: true };
        };
        Object.assign(sdk, { sendCloseModal: async () => {
            visits.push('close');
            if (mode === 'life changed') state.player.lifeId++;
            if (mode !== 'still open') {
                state.modalInterface = -1;
                state.modalOpen = false;
            }
            return { success: true };
        } });
        const visit = restorePrayerAtAltar(ctx, 'test-altar', undefined, 'burthorpe');
        if (mode === 'warning') {
            await visit;
            expect(visits).toEqual(['walk-2932', 'close', 'walk-2925', 'restored']);
        } else {
            await expect(visit).rejects.toThrow(mode === 'life changed' ? 'same life' : /Chaos altar/);
            expect(visits).toEqual(mode === 'unrelated' ? ['walk-2932'] : ['walk-2932', 'close']);
        }
    });
}

test.each([true, false])('restart with warning at Chaos approach (near=%s)', async near => {
    const { ctx, state, sdk, visits, bot } = fixture();
    if (near) Object.assign(state.player, { worldX: 2934, worldZ: 3512 });
    state.modalInterface = 1908;
    state.modalOpen = true;
    Object.assign(sdk, { sendCloseModal: async () => {
        visits.push('close');
        state.modalInterface = -1;
        state.modalOpen = false;
        return { success: true };
    } });
    const travel = bot.travelTo;
    bot.travelTo = async (tile, options) => {
        Object.assign(state.player, { worldX: 2925, worldZ: 3482 });
        return travel(tile, options);
    };
    const visit = restorePrayerAtAltar(ctx, 'test-altar', undefined, 'burthorpe');
    if (near) {
        await visit;
        expect(visits).toEqual(['close', 'altar', 'restored']);
    } else {
        await expect(visit).rejects.toThrow('outside');
        expect(visits).toEqual([]);
    }
});
