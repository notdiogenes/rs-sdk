import { spyOn, test } from 'bun:test';
import * as supply from './supply-requirements';
import * as mining from './mine-resources';
import * as quest from './quests/dwarf-cannon';
import { deepStrictEqual, equal, ok, rejects } from 'node:assert/strict';
import type { ScriptContext } from '../../sdk/runner';
import type { QuestJournal } from '../../sdk/types';
import { faladorSteelCannonballs } from './falador-steel-cannonballs';

type Stock = Record<number, number>;
function fixture(bank: Stock, bag: Stock = {}, members = true,
    fault?: 'lost-reply' | 'late-frame' | 'lost-deposit' | 'death-on-arrival') {
    let recovering = false;
    let recoveries = 0;
    let lateFrame: (() => void) | undefined;
    const calls: number[] = [];
    let opens = 0;
    const player = { lifeId: 1, hp: 99, maxHp: 99, worldX: 3012, worldZ: 3355, level: 0, isDead: false };
    const items = (stock: Stock) => Object.entries(stock).filter(([, n]) => n)
        .map(([key, count], slot) => ({ id: Number(key), name: key, count, slot }));
    // Bank entries aggregate by ID. In the bag each ore, bar and mould uses a slot.
    const inventory = () => {
        const slots = items(bag).flatMap(item =>
            [4, 440, 453, 946, 1511, 2353].includes(item.id)
                ? Array.from({ length: item.count }, () => ({ ...item, count: 1 }))
                : [item]);
        ok(slots.length <= 28, 'inventory overflow');
        return slots.map((item, slot) => ({ ...item, slot }));
    };
    let isOpen = false, tick = 1;
    const dialog = { isOpen: false, options: [] as { text: string }[] };
    const gameMessages: { type: number; tick: number; text: string }[] = [];
    const smithing = { name: 'Smithing', level: 35, baseLevel: 35 };
    const miner = { name: 'Mining', level: 1, baseLevel: 1 };
    const melee = ['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, level: 99, baseLevel: 99 }));
    const questJournal: QuestJournal = {};
    const state = () => ({ inGame: true, tick, player, dialog, gameMessages, inventory: inventory(),
        skills: [smithing, miner, ...melee], questJournal, equipment: [],
        bank: { isOpen, items: items(bank) }, shop: { isOpen: false }, interface: { isOpen: false } });
    const success = { success: true, message: 'ok' };
    const move = (src: Stock, dst: Stock, id: number, amount: number) => {
        ok(isOpen);
        const count = amount === -1 ? src[id]! : amount;
        ok(count > 0 && count <= src[id]!);
        src[id] = src[id]! - count;
        dst[id] = (dst[id] ?? 0) + count;
        tick++;
        return success;
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getSkill: (name: string) => state().skills.find(s => s.name === name),
            waitForReady: async () => {},
            sendCloseModal: async () => {
                ok(dialog.isOpen);
                dialog.isOpen = false;
                tick++;
                return success;
            },
            scanNearbyLocs: async () => [{ id: 2781, x: 2975, z: 3368 }],
            waitForCondition: async (fn: (s: ReturnType<typeof state>) => boolean) => {
                if (lateFrame && !recovering) {
                    recovering = true;
                    throw new Error('waitForCondition timed out');
                }
                if (lateFrame) {
                    lateFrame();
                    lateFrame = undefined;
                }
                if (recovering) {
                    player.isDead = false;
                    tick++;
                    recoveries++;
                    recovering = false;
                }
                ok(fn(state()), 'expected observed change'); return state();
            },
            sendUseItemOnLoc: async (slot: number, x: number, z: number, loc: number) => {
                deepStrictEqual([isOpen, x, z, loc], [false, 2975, 3368, 2781]);
                ok(Math.max(Math.abs(player.worldX - x), Math.abs(player.worldZ - z)) <= 2);
                const id = inventory()[slot]!.id;
                calls.push(id);
                const convert = () => {
                    tick++;
                    if (id === 453) {
                        ok(bag[440]! >= 1 && bag[453]! >= 2);
                        bag[440]!--; bag[453]! -= 2; bag[2353] = (bag[2353] ?? 0) + 1;
                    } else {
                        equal(id, 2353); equal(bag[4], 1);
                        if (!members) gameMessages.push({ tick, type: 0, text: "You need to be on a members' world to make cannonballs." });
                        else { bag[2353]!--; bag[2] = (bag[2] ?? 0) + 4; }
                    }
                };
                if (fault === 'late-frame' && calls.length === 1) lateFrame = convert;
                else convert();
                if (fault === 'lost-reply' && calls.length === 1) {
                    recovering = true;
                    throw new Error('Action timed out');
                }
                return success;
            },
        },
        bot: {
            dismissBlockingUI: async () => { ok(!dialog.isOpen); },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                ok(!isOpen); player.worldX = x; player.worldZ = z; tick++;
                if (fault === 'death-on-arrival' && x === 2975 && player.lifeId === 1) {
                    for (const id of Object.keys(bag)) delete bag[Number(id)];
                    player.isDead = true;
                    player.lifeId++;
                    player.worldX = 3222;
                    player.worldZ = 3218;
                    recovering = true;
                }
                return success;
            },
            openBank: async () => {
                deepStrictEqual([player.worldX, player.worldZ], [3012, 3355]);
                opens++; isOpen = true; return success;
            },
            closeBank: async () => { isOpen = false; return success; },
            depositItem: async ({ id }: { id: number }, n: number) => {
                const result = move(bag, bank, id, n);
                if (fault === 'lost-deposit' && !recoveries) {
                    recovering = true;
                    throw new Error('Action timed out');
                }
                return result;
            },
            withdrawItem: async ({ id }: { id: number }, n: number) => move(bank, bag, id, n),
        },
    } as unknown as ScriptContext;
    return { ctx, bank, bag, calls, state, smithing, miner, questJournal, opens: () => opens, recoveries: () => recoveries };
}

test('bank steel over two trips, then rerun without another conversion', async () => {
    const f = fixture({ 440: 10, 453: 20 });
    await faladorSteelCannonballs(f.ctx, undefined, 'steel', 10);
    equal(f.bank[2353], 10);
    equal(f.state().inventory.length, 0);
    await faladorSteelCannonballs(f.ctx, undefined, 'steel', 10);
    deepStrictEqual(f.calls, Array(10).fill(453));
});

test('resume with partial output and steel, then smelt and cast on one trip', async () => {
    const f = fixture({ 440: 2, 453: 4 }, { 2: 4, 4: 1, 2353: 1 });
    await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 15);
    deepStrictEqual(f.calls, [2353, 453, 453, 2353, 2353]);
    equal(f.bank[2], 16);
    equal(f.bank[4], 1);
    equal(f.state().inventory.length, 0);
});

test('a missing mould or members rejection never consumes steel', async () => {
    const f = fixture({ 2353: 1 });
    await rejects(faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4), /mould/i);
    equal(f.bank[2353], 1);
    const g = fixture({ 2353: 1, 4: 1 }, {}, false);
    await rejects(faladorSteelCannonballs(g.ctx, undefined, 'cannonballs', 4), /members/i);
    deepStrictEqual(g.calls, [2353]);
    equal(g.bag[2353], 1);
});

test('lost furnace reply after consumption does not repeat a committed conversion', async () => {
    for (const product of ['steel', 'cannonballs'] as const) {
        const steel = product === 'steel';
        const f = fixture(steel ? { 440: 2, 453: 4 } : { 2353: 2, 4: 1 }, {}, true, 'lost-reply');
        const target = steel ? 1 : 4;
        await faladorSteelCannonballs(f.ctx, undefined, product, target);
        equal(f.recoveries(), 1);
        deepStrictEqual(f.calls, [steel ? 453 : 2353]);
        equal(f.bank[steel ? 2353 : 2], target);
        equal(f.bank[steel ? 440 : 2353], 1);
        equal(f.bank[steel ? 453 : 4], steel ? 2 : 1);
        equal(f.state().inventory.length, 0);
    }
});

test('death with a full kit lost before casting reloads banked replacements in the same run', async () => {
    const f = fixture({ 2353: 2, 4: 2 }, {}, true, 'death-on-arrival');
    await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4);
    equal(f.recoveries(), 1);
    equal(f.state().player.lifeId, 2);
    deepStrictEqual(f.calls, [2353]);
    equal(f.bank[2353], 0);
    equal(f.bank[4], 1);
    equal(f.bank[2], 4);
    equal(f.state().inventory.length, 0);
});

test('bank targets across ore, bar and full-bag boundaries survive an immediate rerun', async () => {
    const targets = [1, 3, 4, 5, 9, 10, 27, 28, 35, 36, 37, 107, 108, 109, 217];
    for (const product of ['steel', 'cannonballs'] as const) {
        const casting = product === 'cannonballs';
        const output = casting ? 2 : 2353;
        for (const target of targets) {
            for (const carried of [0, 1, 4, 9]) {
                for (const bars of casting ? [0, 1, 27, 28] : [0]) {
                    const required = Math.max(0, Math.ceil((target - carried) / (casting ? 4 : 1)));
                    const smelts = Math.max(0, required - bars);
                    const bank: Stock = { 440: 250, 453: 500 };
                    if (casting) Object.assign(bank, { 2353: bars, 4: 1 });
                    const f = fixture(bank, { [output]: carried });
                    for (let run = 0; run < 2; run++) {
                        await faladorSteelCannonballs(f.ctx, undefined, product, target);
                        equal(f.bank[output], carried + required * (casting ? 4 : 1));
                        equal(f.bank[440], 250 - smelts);
                        equal(f.bank[453], 500 - 2 * smelts);
                        if (casting) {
                            equal(f.bank[4], 1);
                            equal(f.bank[2353], Math.max(0, bars - required));
                        }
                        equal(f.calls.filter(id => id === 453).length, smelts);
                        equal(f.calls.filter(id => id === 2353).length, casting ? required : 0);
                        equal(f.state().inventory.length, 0);
                    }
                }
            }
        }
    }
});

// Exercise the public runner's stop contract with the same controller used for production.
async function stopAt(step: string, run: () => Promise<void>, count = 1) {
    const original = new Map(['RS_BENCH_STOP', 'RS_BENCH_STOP_COUNT', 'RS_ACTIVITY_BANK_TARGET']
        .map(key => [key, process.env[key]] as const));
    process.env.RS_BENCH_STOP = step;
    process.env.RS_BENCH_STOP_COUNT = String(count);
    delete process.env.RS_ACTIVITY_BANK_TARGET;
    try {
        await run();
    } finally {
        for (const [key, value] of original) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
}

function atFurnace(bag: Stock, bank: Stock = {}) {
    const f = fixture(bank, bag);
    Object.assign(f.state().player, { worldX: 2974, worldZ: 3368 });
    return f;
}

test('stop at the first or second verified furnace effect without returning to bank', async () => {
    for (const count of [1, 2]) {
        const bars = atFurnace({ 440: 3, 453: 6 });
        await stopAt('steel', () => faladorSteelCannonballs(bars.ctx), count);
        equal(bars.opens(), 0);
        deepStrictEqual(bars.calls, Array(count).fill(453));
        deepStrictEqual(bars.bag, { 440: 3 - count, 453: 6 - count * 2, 2353: count });

        const balls = atFurnace({ 2353: 3, 4: 1 });
        await stopAt('cast', () => faladorSteelCannonballs(balls.ctx, undefined, 'cannonballs'), count);
        equal(balls.opens(), 0);
        deepStrictEqual(balls.calls, Array(count).fill(2353));
        deepStrictEqual(balls.bag, { 2353: 3 - count, 4: 1, 2: count * 4 });
    }
});

test('carry the smelted bar directly into a cast and stop with mould and balls', async () => {
    const f = atFurnace({ 440: 1, 453: 2, 4: 1 });
    await stopAt('cast', () => faladorSteelCannonballs(f.ctx, undefined, 'cannonballs'));
    equal(f.opens(), 0);
    deepStrictEqual(f.calls, [453, 2353]);
    deepStrictEqual(f.bag, { 440: 0, 453: 0, 4: 1, 2353: 0, 2: 4 });
});

test('even at furnace a numeric target needs a bank check before any consumption', async () => {
    const f = atFurnace({ 2353: 1, 4: 1 }, { 2: 4 });
    await stopAt('finish', () => faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4));
    equal(f.opens(), 1);
    deepStrictEqual(f.calls, []);
    deepStrictEqual(f.bank, { 2: 4, 2353: 1, 4: 1 });
    equal(f.state().bank.isOpen, false);
});

test('stop after loading, after a deposited batch, and after preparing its successor', async () => {
    const stock = { 440: 2, 453: 4 };
    for (const step of ['deposit', 'load']) {
        const f = fixture({ ...stock }, { 2353: 1 });
        await stopAt(step, () => faladorSteelCannonballs(f.ctx, undefined, 'steel', 2));
        equal(f.opens(), 1);
        equal(f.bank[2353], 1);
        equal(f.calls.length, 0);
        if (step === 'deposit') {
            deepStrictEqual(f.bank, { ...stock, 2353: 1 });
            equal(f.state().inventory.length, 0);
        } else {
            deepStrictEqual(f.bank, { 440: 1, 453: 2, 2353: 1 });
            deepStrictEqual(f.bag, { 440: 1, 453: 2, 2353: 0 });
            equal(f.state().bank.isOpen, false);
        }
    }
});

test('one controller invocation can carry either furnace product into a verified deposit', async () => {
    for (const product of ['steel', 'cannonballs'] as const) {
        const bars = product === 'steel';
        const f = atFurnace(bars ? { 440: 1, 453: 2 } : { 2353: 1, 4: 1 });
        await stopAt('deposit', () => faladorSteelCannonballs(f.ctx, undefined, product));
        equal(f.opens(), 1);
        deepStrictEqual(f.calls, [bars ? 453 : 2353]);
        deepStrictEqual(f.bank, bars ? { 2353: 1 } : { 2: 4, 4: 1 });
        equal(f.state().inventory.length, 0);
    }
});

test('close inherited production choices before banking the old activity’s tools and logs', async () => {
    const f = fixture({ 453: 2 }, { 946: 1, 1511: 26, 440: 1 });
    f.state().dialog.isOpen = true;
    f.state().dialog.options.push({ text: 'Arrow shafts' });
    await stopAt('load', () => faladorSteelCannonballs(f.ctx, undefined, 'steel', 1));
    equal(f.state().dialog.isOpen, false);
    deepStrictEqual(f.bank, { 946: 1, 1511: 26, 453: 0 });
    deepStrictEqual(f.bag, { 946: 0, 1511: 0, 440: 1, 453: 2 });
    deepStrictEqual(f.calls, []);
});

test('do not report untargeted completion if the only product disappeared before deposit', async () => {
    const f = atFurnace({ 440: 1, 453: 2 });
    const loseOutput = async () => { delete f.bag[2353]; };
    await rejects(faladorSteelCannonballs(f.ctx, loseOutput), /Insufficient supplies/);
    deepStrictEqual(f.calls, [453]);
    equal(f.bank[2353], undefined);
});

test('untargeted recovery starts with carried ingredients and banks the remaining output', async () => {
    const f = atFurnace({ 2353: 1, 4: 1, 2: 4 });
    f.state().dialog.isOpen = true;
    f.state().dialog.options.push({ text: 'Arrow shafts' }, { text: 'Short Bow' });
    await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs');
    equal(f.opens(), 1);
    deepStrictEqual(f.calls, [2353]);
    deepStrictEqual(f.bank, { 2: 8, 4: 1 });
});

test('recover a committed deposit with a lost reply before starting the next load', async () => {
    for (const bars of [true, false]) {
        const product = bars ? 'steel' : 'cannonballs';
        const f = bars ? fixture({ 440: 1, 453: 2 }, { 2353: 1 }, true, 'lost-deposit') :
            fixture({ 2353: 1, 4: 1 }, { 2: 4, 946: 1 }, true, 'lost-deposit');
        await stopAt('deposit', () => faladorSteelCannonballs(f.ctx, undefined, product, bars ? 2 : 8));
        equal(f.recoveries(), 1);
        deepStrictEqual(f.calls, []);
        deepStrictEqual(f.bank, bars ? { 440: 1, 453: 2, 2353: 1 } : { 2353: 1, 2: 4, 4: 1, 946: 1 });
        equal(f.state().inventory.length, 0);
    }
});

test('the first fresh furnace frame after timeout can confirm an existing dispatch', async () => {
    for (const bars of [true, false]) {
        const product = bars ? 'steel' : 'cannonballs';
        const f = fixture({}, bars ? { 440: 2, 453: 4 } : { 2353: 2, 4: 1 }, true, 'late-frame');
        Object.assign(f.state().player, { worldX: 2974, worldZ: 3368 });
        await stopAt(bars ? 'steel' : 'cast', () => faladorSteelCannonballs(f.ctx, undefined, product));
        equal(f.recoveries(), 1);
        deepStrictEqual(f.calls, [bars ? 453 : 2353]);
        deepStrictEqual(f.bag, bars ? { 440: 1, 453: 2, 2353: 1 } : { 2353: 1, 4: 1, 2: 4 });
    }
});

// Keep the real controller, resolver and bank transitions. Simulate only the
// long-running providers at their entry points and publish their observed effects.
test('one request dispatches each prerequisite and returns to steel and casting after fresh bank reads', async () => {
    const f = fixture({ 440: 1 });
    f.smithing.baseLevel = f.smithing.level = 34;
    f.questJournal[7356] = 'not-started';
    const legs: string[] = [];
    const create = supply.createSupplyResolver;
    const smith = spyOn(supply, 'createSupplyResolver').mockImplementation((ctx, options) => ({
        ...create(ctx, options),
        async trainSmithing(level, reserve) {
            equal(f.state().bank.isOpen, false);
            deepStrictEqual([level, reserve], [35, 1]);
            legs.push('smithing');
            f.smithing.baseLevel = f.smithing.level = level;
        },
    }));
    const dwarf = spyOn(quest, 'dwarfCannon').mockImplementation(async () => {
        equal(f.state().bank.isOpen, false);
        equal(f.questJournal[7356], 'not-started');
        legs.push('quest');
        f.questJournal[7356] = 'complete';
    });
    const mould = spyOn(supply, 'ensureSmithingMould').mockImplementation(async () => {
        equal(f.state().bank.isOpen, true);
        equal(f.questJournal[7356], 'complete');
        legs.push('mould');
        await f.ctx.bot.closeBank();
        f.bag[4] = 1;
        return true;
    });
    const mine = spyOn(mining, 'mineResources').mockImplementation(async (_, task, goal) => {
        equal(f.state().bank.isOpen, false);
        ok(goal && typeof goal === 'object');
        deepStrictEqual([goal.returnTo.x, goal.returnTo.z], [3012, 3355]);
        legs.push(task + ':' + goal.level);
        f.miner.baseLevel = f.miner.level = goal.level;
    });
    const gather = spyOn(supply, 'gatherOreDeficits').mockImplementation(async (_, ores, bank) => {
        equal(f.state().bank.isOpen, true);
        deepStrictEqual(ores, [{ id: 453, ore: 'coal', target: 2 }]);
        equal(bank.find(i => i.id === 440)?.count, 1);
        legs.push('coal');
        await f.ctx.bot.closeBank();
        f.bag[453] = 2;
        return true;
    });
    try {
        await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4);
        equal(f.bank[2], 4);
        equal(f.bank[4], 1);
        await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4);
        deepStrictEqual(legs, ['smithing', 'quest', 'mould', 'mine-copper-bank:15', 'mine-iron-bank:30', 'coal']);
        deepStrictEqual(f.calls, [453, 2353]);
    } finally {
        for (const provider of [smith, dwarf, mould, mine, gather]) provider.mockRestore();
    }
});

test('returning without a journal transition cannot authorize the mould or casting', async () => {
    const f = fixture({ 2353: 1 });
    f.questJournal[7356] = 'not-started';
    const dwarf = spyOn(quest, 'dwarfCannon').mockImplementation(async () => {});
    try {
        await rejects(faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 4), /Could not verify .*dwarf-cannon/);
        equal(dwarf.mock.calls.length, 1);
        equal(f.bank[2353], 1);
        deepStrictEqual(f.calls, []);
    } finally {
        dwarf.mockRestore();
    }
});

test('one empty-bank request reaches 1,000, verifies a late conversion and skips a satisfied rerun', async () => {
    const f = fixture({}, {}, true, 'late-frame');
    f.smithing.baseLevel = f.smithing.level = 1;
    f.questJournal[7356] = 'not-started';
    const legs: string[] = [];
    const totals = new Map<number, number>();
    const create = supply.createSupplyResolver;
    const smith = spyOn(supply, 'createSupplyResolver').mockImplementation((ctx, options) => ({
        ...create(ctx, options),
        async trainSmithing(level, reserve) {
            deepStrictEqual([level, reserve], [35, 250]);
            legs.push('smithing');
            f.smithing.baseLevel = f.smithing.level = level;
        },
    }));
    const dwarf = spyOn(quest, 'dwarfCannon').mockImplementation(async () => {
        legs.push('quest');
        f.questJournal[7356] = 'complete';
    });
    const mould = spyOn(supply, 'ensureSmithingMould').mockImplementation(async () => {
        equal(f.questJournal[7356], 'complete');
        legs.push('mould');
        await f.ctx.bot.closeBank();
        f.bag[4] = 1;
        return true;
    });
    const miner = spyOn(mining, 'mineResources').mockImplementation(async (_, task, goal) => {
        if (typeof goal === 'number') {
            equal(f.miner.baseLevel, 30);
            equal(f.state().bank.isOpen, true);
            equal(f.calls.length, 0);
            const id = task === 'mine-iron-bank' ? 440 : 453;
            legs.push(task + ':' + goal);
            totals.set(id, (totals.get(id) ?? 0) + goal - (f.bank[id] ?? 0));
            f.bank[id] = goal;
            await f.ctx.bot.closeBank();
            return;
        }
        ok(goal && typeof goal === 'object');
        legs.push(task + ':' + goal.level);
        f.miner.baseLevel = f.miner.level = goal.level;
    });
    const gather = spyOn(supply, 'gatherOreDeficits').mockRejectedValue(new Error('Unexpected single-load request'));
    try {
        for (let run = 0; run < 2; run++) {
            await faladorSteelCannonballs(f.ctx, undefined, 'cannonballs', 1000);
            equal(f.bank[2], 1000);
            equal(f.bank[4], 1);
            deepStrictEqual(legs, ['smithing', 'quest', 'mould', 'mine-copper-bank:15', 'mine-iron-bank:30',
                'mine-iron-bank:250', 'mine-coal-bank:500']);
            deepStrictEqual([totals.get(440), totals.get(453)], [250, 500]);
            equal(f.calls.filter(id => id === 453).length, 250);
            equal(f.calls.filter(id => id === 2353).length, 250);
            equal(f.state().inventory.length, 0);
        }
    } finally {
        for (const provider of [smith, dwarf, mould, miner, gather]) provider.mockRestore();
    }
});
