import { expect, spyOn, test } from 'bun:test';
import { executionContext } from '../../../sdk/execution-context';
import { itemCount } from '../../../sdk/item-requirements';
import { teleportById } from '../../../sdk/navgrid/teleports';
import { travelCapabilities } from '../../../sdk/navgrid/travel-capabilities';
import { nextActivityRequirement } from '../../activity-requirements';
import { activity } from '../../dashboard-task-catalog';
import { hasActivityProvider } from '../activity-providers';
import * as training from '../skill-training';
import { expeditionPlan, prayerDoses } from '../barrows-supplies';
import type { BarrowsContext } from './context';
import { bankRewards, escape, prepare, readyAtHills, travel } from './preparation';

const spell = teleportById('varrock')!;
const item = (id: number, count = 1, slot = 0) => ({ id, count, slot, name: 'item-' + id, optionsWithIndex: [] });

function fixture() {
    const state = {
        inGame: true, tick: 0, player: { worldX: 3253, worldZ: 3420, level: 0, lifeId: 1, hp: 99, isDead: false,
            spellbook: 'standard', combat: { inCombat: false } },
        skills: ['Prayer', 'Magic', 'Herblore'].map(name => ({ name, level: 99, baseLevel: 99 })),
        questJournal: { 8115: 'complete' }, dialog: { isOpen: false }, inventory: [] as ReturnType<typeof item>[],
        equipment: [item(4151, 1, 3), item(1127, 1, 4), item(1079, 1, 7), item(1163), item(1201, 1, 5)],
        bank: { isOpen: false, items: [item(952), item(2434, 9), item(385, 8), item(554), item(556, 3), item(563)] },
    };
    const actions: string[] = [];
    const ok = { success: true, message: 'ok' };
    const move = (x: number, z: number) => Object.assign(state.player, { worldX: x, worldZ: z });
    const held = (id: number) => itemCount(state.inventory, id);
    const banked = (id: number) => itemCount(state.bank.items, id);
    const settings = { badDeposit: false, stuckBoat: false, keepRunes: false };
    const ctx = {
        sdk: {
            getState: () => state, getStateAge: () => 0, getInventory: () => state.inventory,
            getEquipment: () => state.equipment, getBankItems: () => state.bank.items, isBankOpen: () => state.bank.isOpen,
            waitForCondition: async (predicate: (s: typeof state) => boolean) => {
                if (!predicate(state)) throw new Error('Unconfirmed effect');
                return state;
            },
            waitForTicks: async () => { state.tick++; return state; },
            sendUseItemOnItem: async (a: number, b: number) => {
                expect(state.bank.isOpen).toBe(false);
                const first = state.inventory[a]!, second = state.inventory[b]!;
                if (first.id === 231 && second.id === 99) {
                    second.id = 139;
                    state.inventory.splice(a, 1);
                    state.inventory.forEach((i, n) => { i.slot = n; });
                    actions.push('brew');
                    return ok;
                }
                const total = prayerDoses.get(first.id)! + prayerDoses.get(second.id)!;
                const ids = [229, 143, 141, 139, 2434];
                first.id = ids[Math.min(4, total)]!;
                second.id = ids[Math.max(0, total - 4)]!;
                actions.push('decant');
                return ok;
            },
            scanNearbyLocs: async () => [{ x: 3498, z: 3377, id: 6970, optionsWithIndex: [{ text: 'Board', opIndex: 1 }] }],
            sendInteractLoc: async (x: number, z: number, id: number) => {
                expect([x, z, id]).toEqual([3498, 3377, 6970]);
                if (!settings.stuckBoat) move(3522, 3284);
                actions.push('boat');
                return ok;
            },
            sendClickComponent: async (id: number) => {
                expect(id).toBe(1164);
                move(3213, 3424);
                if (!settings.keepRunes) state.inventory = state.inventory.filter(i => ![554, 556, 563].includes(i.id));
                actions.push('teleport');
                return ok;
            },
        },
        bot: {
            dismissBlockingUI: async () => {},
            openBank: async () => { state.bank.isOpen = true; return ok; },
            closeBank: async () => { state.bank.isOpen = false; return ok; },
            withdrawItem: async (row: ReturnType<typeof item>, count: number) => {
                expect(state.bank.isOpen).toBe(true);
                expect(row.count).toBeGreaterThanOrEqual(count);
                row.count -= count;
                if ([554, 556, 563].includes(row.id)) state.inventory.push(item(row.id, count, state.inventory.length));
                else for (let n = 0; n < count; n++) state.inventory.push(item(row.id, 1, state.inventory.length));
                actions.push('withdraw-' + row.id);
                return ok;
            },
            depositItem: async ({ id }: { id: number }, quantity: number) => {
                expect(state.bank.isOpen).toBe(true);
                if (quantity < 0) quantity = held(id);
                if (!settings.badDeposit) {
                    const row = state.bank.items.find(i => i.id === id);
                    if (row) row.count += quantity;
                    else state.bank.items.push(item(id, quantity));
                }
                for (const row of state.inventory.filter(i => i.id === id)) {
                    const n = Math.min(quantity, row.count);
                    row.count -= n;
                    quantity -= n;
                }
                state.inventory = state.inventory.filter(i => i.count);
                state.inventory.forEach((i, n) => { i.slot = n; });
                actions.push('deposit-' + id);
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }, options: { allowedTeleports?: string[] }) => {
                expect(options.allowedTeleports).toEqual([]);
                move(x, z);
                return ok;
            },
        },
        log: (event: string) => actions.push(event),
    } as unknown as BarrowsContext;
    return { state, ctx, actions, held, banked, settings };
}

function planned<T>(work: () => Promise<T>, override: Record<string, string | undefined> = {}) {
    const env = { RS_PLANNED: '1', RS_ACTIVITY: 'barrows', RS_BARROWS_PRIEST_COMPLETED: '1', ...override };
    return executionContext.run({ signal: new AbortController().signal,
        fleet: { env, send: () => true, subscribe: () => () => {} } }, work);
}

test('a saved managed completion covers a missing quest entry through banking, travel and hill checks', async () => {
    const { ctx, state, actions } = fixture();
    const live = ctx.sdk.getState()!;
    live.questJournal = undefined;
    const move = ctx.bot.travelTo;
    const routes: string[][] = [];
    ctx.bot.travelTo = (...args) => {
        routes.push(travelCapabilities(live).transports.quests ?? []);
        const updated = travelCapabilities({ ...live, questJournal: { 8115: 'in-progress' } }).transports;
        expect(updated.quests).not.toContain('priestperil');
        expect(updated.questsStarted).toContain('priestperil');
        return move(...args);
    };
    await planned(async () => {
        await prepare(ctx);
        expect(actions).toContain('withdraw-952');
        await travel(ctx);
        expect(routes.length).toBeGreaterThan(0);
        expect(routes.every(quests => quests.includes('priestperil'))).toBe(true);
        expect(executionContext.getStore()?.travelCompletions).toBeUndefined();
        expect(readyAtHills(ctx)).toBe(true);
        expect(state.questJournal).toBeUndefined();
        actions.length = 0;
        await prepare(ctx);
        expect(actions).toEqual(['barrows-ready']);
    });
    expect(readyAtHills(ctx)).toBe(false);
    expect(live.questJournal).toBeUndefined();
});

test.each([{ RS_PLANNED: '0' }, { RS_ACTIVITY: 'another-task' }, { RS_BARROWS_PRIEST_COMPLETED: undefined }])(
    'a missing journal requires an account-specific managed Barrows completion %j', async override => {
        const { ctx, actions } = fixture();
        ctx.sdk.getState()!.questJournal = {};
        await expect(planned(() => prepare(ctx), override)).rejects.toThrow('Unconfirmed effect');
        expect(actions).toEqual([]);
    });

test.each(['not-started', 'in-progress'] as const)('a live %s status overrides a saved completion', async status => {
    const { ctx, state } = fixture();
    await prepare(ctx);
    Object.assign(state.player, { worldX: 3565, worldZ: 3312 });
    state.questJournal[8115] = status;
    await planned(async () => {
        expect(readyAtHills(ctx)).toBe(false);
        const live = ctx.sdk.getState()!;
        expect(nextActivityRequirement(activity('barrows').requirements!, live)?.task).toBe('priest-in-peril');
        expect(travelCapabilities(live).transports.quests).not.toContain('priestperil');
    });
});

test('a contradictory live entry arriving during a bank transaction prevents a ready receipt', async () => {
    const { ctx, actions } = fixture();
    const live = ctx.sdk.getState()!;
    live.questJournal = {};
    const close = ctx.bot.closeBank;
    ctx.bot.closeBank = async (...args) => {
        live.questJournal = { 8115: 'in-progress' };
        return close(...args);
    };
    await expect(planned(() => prepare(ctx))).rejects.toThrow('Barrows access');
    expect(actions).not.toContain('barrows-ready');
});

test('stocked trip retains the spade, reserves the teleport and leaves room for Wolfbane and seven rewards', async () => {
    const { state, ctx, actions, held } = fixture();
    state.inventory.push(item(952), item(995, 122, 1));
    await prepare(ctx);
    expect(state.inventory.length).toBe(20);
    expect(held(2434)).toBe(9);
    expect(held(385)).toBe(7);
    expect(actions).not.toContain('withdraw-952');
    expect(state.bank.isOpen).toBe(false);
    actions.length = 0;
    await prepare(ctx);
    expect(actions).toEqual(['barrows-ready']);
    await travel(ctx);
    expect(actions).toContain('boat');
    state.inventory.push(item(2952, 1, 20));
    expect(28 - state.inventory.length).toBe(7);
    expect(held(563)).toBe(1);
    state.player.worldZ = 9695;
    await escape(ctx);
    expect(actions).toContain('teleport');
    expect([state.player.worldX, state.player.worldZ]).toEqual([3253, 3420]);
});

test('the activity can resolve an unfinished Priest in Peril and train Prayer after the quest', () => {
    const { state, ctx } = fixture();
    const next = () => nextActivityRequirement(activity('barrows').requirements!, ctx.sdk.getState()!, { available: hasActivityProvider });
    state.questJournal[8115] = 'not-started';
    state.skills[0]!.baseLevel = 10;
    expect(next()?.task).toBe('priest-in-peril');
    state.questJournal[8115] = 'complete';
    expect(next()?.task).toBe('train-prayer');
});

test('counts partial doses, brews only the deficit and decants to fit the chest reserve', async () => {
    const { state, ctx, actions, held } = fixture();
    state.bank.items.find(i => i.id === 2434)!.count = 8;
    state.bank.items.push(item(143), item(231), item(99));
    expect(expeditionPlan(state.bank.items, spell.runes!).brew.inputs).toBe(1);
    await prepare(ctx);
    expect(actions.filter(a => a === 'brew')).toHaveLength(1);
    expect(actions.filter(a => a === 'decant')).toHaveLength(1);
    expect(held(2434)).toBe(9);
    expect(state.inventory).toHaveLength(20);
});

test('banks only confirmed gains and preserves otherwise identical items', async () => {
    const { state, ctx, held, banked, actions } = fixture();
    state.inventory.push(item(995, 103), item(560, 80));
    state.bank.items.push(item(995, 300));
    await bankRewards(ctx, new Map([[995, 100], [560, 80]]));
    expect(held(995)).toBe(3);
    expect(banked(995)).toBe(400);
    expect(banked(560)).toBe(80);
    expect(actions.at(-1)).toBe('barrows-banked');
});

test('an inventory delta alone does not verify banking', async () => {
    const { state, ctx, settings, actions } = fixture();
    state.inventory.push(item(995, 10));
    settings.badDeposit = true;
    await expect(bankRewards(ctx, new Map([[995, 10]]))).rejects.toThrow('Unconfirmed effect');
    expect(actions).not.toContain('barrows-banked');
    expect(state.bank.isOpen).toBe(false);
});

test('a boat click without a landing does not permit entry to the mounds', async () => {
    const { ctx, settings, actions } = fixture();
    await prepare(ctx);
    settings.stuckBoat = true;
    await expect(travel(ctx)).rejects.toThrow('arrival');
    expect(actions).not.toContain('barrows-arrived');
});

test('landing without rune consumption is not credited as a teleport', async () => {
    const { ctx, settings, state } = fixture();
    await prepare(ctx);
    settings.keepRunes = true;
    state.player.worldZ = 9695;
    await expect(escape(ctx)).rejects.toThrow('rune consumption');
});

test('ready at the hills skips the bank and refuses an incomplete supply load', async () => {
    const { ctx, state, actions } = fixture();
    await prepare(ctx);
    expect(readyAtHills(ctx)).toBe(false);
    state.player.worldX = 3565;
    state.player.worldZ = 3312;
    expect(readyAtHills(ctx)).toBe(true);
    actions.length = 0;
    await prepare(ctx);
    await travel(ctx);
    expect(actions).toEqual(['barrows-ready', 'barrows-arrived']);
    state.inventory.find(i => i.id === 2434)!.id = 139;
    expect(readyAtHills(ctx)).toBe(false);
});

test('second trip replaces only used supplies and keeps earlier chest gains banked', async () => {
    const { ctx, state, actions, held, banked } = fixture();
    for (const row of state.bank.items) if (row.id !== 952) row.count *= 2;
    await prepare(ctx);
    const first = state.inventory.find(i => i.id === 2434)!;
    first.id = 229;
    state.inventory.splice(state.inventory.findIndex(i => i.id === 385), 1);
    state.inventory.push(item(560, 73));
    state.player.worldZ = 9695;
    await escape(ctx);
    await bankRewards(ctx, new Map([[560, 73]]));
    actions.length = 0;
    await prepare(ctx);
    expect(held(385)).toBe(7);
    expect(held(2434)).toBe(9);
    expect(banked(385)).toBe(8);
    expect(banked(2434)).toBe(8);
    expect(banked(229)).toBe(1);
    expect(banked(560)).toBe(73);
    expect(actions).not.toContain('withdraw-952');
    expect(state.inventory).toHaveLength(20);
});

test('a stock of one-dose potions can fill a trip across two decant batches', async () => {
    const { ctx, state, held, banked } = fixture();
    state.bank.items.find(i => i.id === 2434)!.count = 0;
    state.bank.items.push(item(143, 36));
    await prepare(ctx);
    expect(held(2434)).toBe(9);
    expect(banked(229)).toBe(27);
    expect(state.inventory).toHaveLength(20);
});

test('a combat flag lasting beyond the teleport and walk clears before the next bank loadout', async () => {
    const { ctx, state, actions } = fixture();
    await prepare(ctx);
    state.player.worldZ = 9701;
    state.player.combat.inCombat = true;
    Object.assign(ctx.sdk, { waitForTicks: async () => {
        state.tick++;
        if (state.tick === 80) state.player.combat.inCombat = false;
        return state;
    } });
    await escape(ctx);
    expect(actions.slice(-3)).toEqual(['barrows-wait-for-quiet', 'barrows-quiet', 'barrows-at-bank']);
    expect(state.tick).toBe(80);
    expect(state.player.combat.inCombat).toBe(false);
});

for (const source of ['manor', 'blocked approach', 'blocked pickup', 'absent spade']) {
    test('spade supply checks the manor first and bounds each pickup attempt, ' + source, async () => {
        const { ctx, state, held } = fixture();
        state.bank.items = state.bank.items.filter(row => row.id !== 952);
        const walked: number[][] = [], picked: number[][] = [];
        const travel = ctx.bot.travelTo;
        Object.assign(ctx.bot, {
            travelTo: async (dest: { x: number; z: number; level: number }, options: { tolerance: number }) => {
                expect(state.bank.isOpen).toBe(false);
                expect(options.tolerance).toBe(0);
                walked.push([dest.x, dest.z]);
                if (dest.x === 3120 && source === 'blocked approach') return travel({ ...dest, x: 3119 }, options);
                return travel(dest, options);
            },
            pickupItem: async ({ id, x, z }: { id: number; x: number; z: number }) => {
                expect(id).toBe(952);
                picked.push([x, z]);
                if (x === 3120 && source === 'blocked pickup') return { success: false, reason: 'cant_reach' };
                state.inventory.push(item(952));
                return { success: true };
            },
        });
        Object.assign(ctx.sdk, {
            scanGroundItems: async () => {
                const { worldX: x, worldZ: z } = state.player;
                const id = x === 3120 && source === 'absent spade' ? 995 : 952;
                return [{ id: 952, x: x + 1, z }, { id, x: x === 2982 ? 2981 : x, z }];
            },
        });
        await prepare(ctx);
        const manor = [3120, 3359], falador = [2981, 3369];
        expect(walked).toEqual(source === 'manor' ? [manor] : [manor, [2982, 3369]]);
        expect(picked).toEqual(source === 'manor' ? [manor] : source === 'blocked pickup' ? [manor, falador] : [falador]);
        expect(held(952)).toBe(1);
        expect(state.inventory).toHaveLength(20);
    });
}

test('low Prayer is resolved before loading supplies and the parent resumes with the verified level', async () => {
    const { ctx, state, held } = fixture();
    const prayer = state.skills[0]!;
    prayer.level = prayer.baseLevel = 42;
    const train = spyOn(training, 'trainSkill').mockImplementation(async (_, task, skill, level) => {
        expect([task, skill, level]).toEqual(['train-prayer', 'Prayer', 43]);
        expect(state.bank.isOpen).toBe(false);
        expect(held(2434)).toBe(0);
        prayer.level = prayer.baseLevel = level;
    });
    try {
        await prepare(ctx);
        expect(train).toHaveBeenCalledTimes(1);
        expect(held(2434)).toBe(9);
    } finally {
        train.mockRestore();
    }
});

test('bank transfer retries on fresh ticks only while both balances are unchanged', async () => {
    const { state, ctx, held, banked } = fixture();
    state.inventory.push(item(995, 10));
    const transfer = ctx.bot.depositItem.bind(ctx.bot);
    const attempts: number[] = [];
    ctx.bot.depositItem = async (...args) => {
        attempts.push(state.tick);
        if (attempts.length < 3) return { success: attempts.length === 1, message: 'No effect' };
        return transfer(...args);
    };
    await bankRewards(ctx, new Map([[995, 10]]));
    expect(attempts).toEqual([0, 1, 2]);
    expect(held(995)).toBe(0);
    expect(banked(995)).toBe(10);
});

test('an effect that arrives on the next tick is verified once without a second dispatch', async () => {
    const { state, ctx, held, banked, actions } = fixture();
    state.inventory.push(item(995, 10));
    let attempts = 0;
    ctx.bot.depositItem = async () => {
        attempts++;
        return { success: true, message: 'Delayed' };
    };
    const tick = ctx.sdk.waitForTicks.bind(ctx.sdk);
    ctx.sdk.waitForTicks = async (...args) => {
        state.inventory = [];
        state.bank.items.push(item(995, 10));
        return tick(...args);
    };
    await bankRewards(ctx, new Map([[995, 10]]));
    expect(attempts).toBe(1);
    expect(held(995)).toBe(0);
    expect(banked(995)).toBe(10);
    expect(actions.filter(a => a === 'barrows-deposit')).toHaveLength(1);
});

test('the food provider only acquires the shortfall after six carried manta rays', () => {
    const plan = expeditionPlan([item(391, 6)], spell.runes!);
    expect(plan.missingMeals).toBe(1);
    expect(plan.providerMeals).toBe(1);
});

test('a managed entry that disappears during travel stays available only to the current trip', async () => {
    const { ctx } = fixture();
    const live = ctx.sdk.getState()!;
    const move = ctx.bot.travelTo;
    let calls = 0;
    ctx.bot.travelTo = (...args) => {
        if (calls++) live.questJournal = undefined;
        expect(travelCapabilities(live).transports.quests).toContain('priestperil');
        return move(...args);
    };
    await planned(async () => {
        await prepare(ctx);
        await travel(ctx);
        expect(calls).toBeGreaterThan(1);
        expect(travelCapabilities(live).transports.quests).not.toContain('priestperil');
    });
});
