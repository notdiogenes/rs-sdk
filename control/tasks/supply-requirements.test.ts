import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ScriptContext } from '../../sdk/runner';
import { auditEvent, auditPrefix } from '../../sdk/audit-trace';
import { executionContext } from '../../sdk/execution-context';
import { dashboardAudit } from '../dashboard-audit';
import { readDashboardAudit } from '../dashboard-audit-report';
import type { QuestBankVisit } from './quests/shared';
import { createSupplyResolver, ensureBronzeBar, ensureMiningPickaxe } from './supply-requirements';

const bronze = 2349;
const copper = 436;
const tin = 438;
const pickaxe = 1265;

function fixture(initial: readonly [number, number][], bank: readonly [number, number][] = []) {
    const items = new Map(initial);
    const stock = new Map(bank);
    const actions: string[] = [];
    const player = { worldX: 3222, worldZ: 3222, level: 0, combatLevel: 30, hp: 20, maxHp: 20,
        lifeId: 1, isDead: false, combat: { inCombat: false } };
    const inventory = () => [...items].filter(([, count]) => count > 0).map(([id, count]) => ({ id, count, name: '' }));
    let tick = 1;
    let failedSmelts = 0;
    let drop: number | undefined;
    let canMine = false;
    let shopBars = 0;
    const smithing = { name: 'Smithing', level: 1, baseLevel: 1, experience: 0 };
    let grantXp = true;
    const state = () => ({ inGame: true, tick, player, inventory: inventory(), equipment: [],
        bank: { isOpen: false }, skills: [{ name: 'Mining', level: 1 }, smithing], shop: { shopItems: shopBars > 0 ? [{ id: bronze, count: shopBars, buyPrice: 16 }] : [] } });
    const success = { success: true, message: 'Applied' };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory,
            countInventoryItems: () => 0,
            getNearbyNpcs: () => [],
            waitForTicks: async (ticks: number) => { tick += ticks; },
            waitForCondition: async (predicate: (value: ReturnType<typeof state>) => boolean) => {
                if (predicate(state())) return state();
                throw new Error('waitForCondition timed out');
            },
            canRouteToTile: async () => true,
            scanNearbyLocs: async () => {
                const here = { x: player.worldX, z: player.worldZ };
                if (canMine && here.x >= 3283 && here.x <= 3286 && here.z >= 3364 && here.z <= 3366) {
                    return [{ id: 2090, x: 3285, z: 3365, distance: 1 }, { id: 2094, x: 3285, z: 3365, distance: 1 }];
                }
                return [{ id: 2781, ...here }];
            },
            scanGroundItems: async () => drop === undefined ? [] :
                [{ id: drop, name: drop === pickaxe ? 'Bronze pickaxe' : 'Bronze bar', x: 3229, z: 3223, reachable: true }],
        },
        bot: {
            travelTo: async (tile: { x: number; z: number; level: number }) => {
                Object.assign(player, { worldX: tile.x, worldZ: tile.z, level: tile.level });
                actions.push(`travel ${tile.x},${tile.z}`);
                return success;
            },
            walkTo: async (x: number, z: number) => {
                Object.assign(player, { worldX: x, worldZ: z });
                actions.push(`walk ${x},${z}`);
                return success;
            },
            openShop: async () => { actions.push('open shop'); return success; },
            buyFromShop: async () => {
                actions.push('buy bar');
                shopBars--;
                items.set(995, (items.get(995) ?? 0) - 16);
                items.set(bronze, (items.get(bronze) ?? 0) + 1);
                return success;
            },
            closeShop: async () => { actions.push('close shop'); },
            mineRock: async (rock: { id: number }) => {
                const id = rock.id === 2090 ? copper : tin;
                actions.push(`mine ${id}`);
                items.set(id, (items.get(id) ?? 0) + 1);
                return success;
            },
            useItemOnLoc: async () => {
                actions.push('smelt');
                items.set(copper, items.get(copper)! - 1);
                items.set(tin, items.get(tin)! - 1);
                if (failedSmelts > 0) {
                    failedSmelts--;
                    return { success: false, message: 'Consumed the materials' };
                }
                items.set(bronze, (items.get(bronze) ?? 0) + 1);
                if (grantXp) {
                    smithing.experience += 6;
                    if (smithing.experience >= 12) smithing.baseLevel = 2;
                }
                return success;
            },
            pickupItem: async (item: { id: number }) => {
                auditEvent('action', 'pickupItem', { itemId: item.id });
                actions.push(`pickup ${item.id}`);
                items.set(item.id, 1);
                drop = undefined;
                return success;
            },
        },
    } as unknown as ScriptContext;
    const snapshot = () => [...stock].map(([id, count]) => ({ id, count }));
    const options = { withdraw: async (requests: readonly { id: number; count: number }[],
        _slots: number, any?: boolean, visit?: QuestBankVisit) => {
        actions.push('open bank');
        for (const { id, count } of visit?.selectWithdrawals?.(snapshot()) ?? requests) {
            if (id === undefined) continue;
            const amount = Math.min(count - (items.get(id) ?? 0), stock.get(id) ?? 0);
            actions.push(`bank ${id}: ${amount}`);
            if (amount > 0) {
                items.set(id, (items.get(id) ?? 0) + amount);
                stock.set(id, stock.get(id)! - amount);
                if (any) break;
            }
        }
        visit?.observeBank?.(snapshot());
    } };
    return { ctx, options, actions, items, snapshot, stock, smithing, blockXp: () => { grantXp = false; }, failNextSmelt: () => { failedSmelts++; },
        setDrop: (id: number) => { drop = id; }, allowMining: () => { canMine = true; },
        setShopBars: (amount: number) => { shopBars = amount; } };
}

test('an exact carried bronze bar satisfies the requirement without actions', async () => {
    const f = fixture([[bronze, 1]]);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.actions).toEqual([]);
});

test('takes a banked bar without acquiring its prerequisites', async () => {
    const f = fixture([], [[bronze, 1]]);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.actions).toEqual(['open bank', `bank ${bronze}: 1`]);
});

test('smelts multiple requested bronze bars in one furnace visit', async () => {
    const f = fixture([[copper, 3], [tin, 3]]);
    await ensureBronzeBar(f.ctx, f.options, 3);
    expect(f.items.get(bronze)).toBe(3);
    expect(f.actions.filter(action => action === 'smelt')).toHaveLength(3);
    expect(f.actions.filter(action => action.startsWith('travel '))).toHaveLength(1);
});

test('re-evaluates lost ingredients after a failed smelt and recovers from the bank', async () => {
    const f = fixture([[copper, 1], [tin, 1]], [[copper, 1], [tin, 1]]);
    f.failNextSmelt();
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.items.get(bronze)).toBe(1);
    expect(f.actions.filter(action => action === 'smelt')).toHaveLength(2);
    expect(f.actions).toContain(`bank ${copper}: 1`);
    expect(f.actions).toContain(`bank ${tin}: 1`);
});

test('picks up a direct dwarf bar after the copper locations are depleted', async () => {
    const f = fixture([[tin, 1], [pickaxe, 1]]);
    f.setDrop(bronze);
    await ensureBronzeBar(f.ctx, f.options);
    expect(f.items.get(bronze)).toBe(1);
    expect(f.actions).toContain(`pickup ${bronze}`);
    expect(f.actions).not.toContain('smelt');
    expect(f.actions.at(-1)).toBe(`pickup ${bronze}`);
});

test('withdraws bars and the ore for the remaining shortfall in one visit', async () => {
    const f = fixture([], [[bronze, 1], [copper, 3], [tin, 3]]);
    await ensureBronzeBar(f.ctx, f.options, 3);
    expect(f.actions.filter(action => action === 'open bank')).toHaveLength(1);
    expect(f.actions).toContain(`bank ${copper}: 2`);
    expect(f.actions).toContain(`bank ${tin}: 2`);
    expect(f.items.get(bronze)).toBe(3);
});

test('mines paired ores together and reuses verified bank shortages for the next batch', async () => {
    const f = fixture([], [[pickaxe, 1]]);
    f.allowMining();
    const resolver = createSupplyResolver(f.ctx, f.options);
    await resolver.ensureBronzeBar(2);
    expect(f.actions.filter(action => action === 'open bank')).toHaveLength(1);
    const copperIndex = f.actions.indexOf(`mine ${copper}`);
    const tinIndex = f.actions.indexOf(`mine ${tin}`);
    expect(tinIndex).toBeGreaterThan(copperIndex);
    expect(f.actions.slice(copperIndex, tinIndex)).not.toContain('open bank');
    f.items.delete(bronze);
    await resolver.ensureBronzeBar(1);
    expect(f.actions.filter(action => action === 'open bank')).toHaveLength(1);
    expect(f.items.get(bronze)).toBe(1);

    f.items.delete(bronze);
    f.stock.set(bronze, 1);
    resolver.observeBank(f.snapshot());
    await resolver.ensureBronzeBar(1);
    expect(f.actions.slice(-2)).toEqual(['open bank', `bank ${bronze}: 1`]);
});

test('purchases several bars without reopening the shop', async () => {
    const f = fixture([[995, 80]]);
    f.setShopBars(4);
    await ensureBronzeBar(f.ctx, f.options, 3);
    expect(f.actions.filter(action => action.includes('shop') || action === 'buy bar')).toEqual([
        'open shop', 'buy bar', 'buy bar', 'buy bar', 'close shop',
    ]);
    expect(f.items.get(bronze)).toBe(3);
});

test('the shared pickaxe provider checks the bank before using the castle landing', async () => {
    const spare = fixture([], [[pickaxe, 1]]);
    expect(await ensureMiningPickaxe(spare.ctx, spare.options)).toBe(pickaxe);
    expect(spare.actions).toEqual(['open bank', 'bank 1267: 0', 'bank 1265: 1']);

    const fresh = fixture([]);
    fresh.setDrop(pickaxe);
    expect(await ensureMiningPickaxe(fresh.ctx, fresh.options)).toBe(pickaxe);
    expect(fresh.actions.slice(-2)).toEqual(['travel 3229,3223', 'pickup 1265']);
    expect(fresh.ctx.sdk.getState()!.player!.level).toBe(2);
});

test('accepts an eligible pickaxe and propagates parent cancellation before doing work', async () => {
    const f = fixture([[pickaxe, 1]]);
    expect(await ensureMiningPickaxe(f.ctx, { withdraw: false })).toBe(pickaxe);
    const controller = new AbortController();
    controller.abort(new Error('Task stopped'));
    await expect(executionContext.run({ signal: controller.signal }, () => ensureBronzeBar(f.ctx, f.options)))
        .rejects.toThrow('Task stopped');
    expect(f.actions).toEqual([]);
});


test('audit traces a blocked source and the fallback that satisfies its parent goal', async () => {
    const script = [
        `import { dashboardAudit } from '../dashboard-audit';
import { readDashboardAudit } from '../dashboard-audit-report';
import { ensureBronzeBar } from ${JSON.stringify(new URL('./supply-requirements.ts', import.meta.url).pathname)};`,
        `import { auditEvent } from ${JSON.stringify(new URL('../../sdk/audit-trace.ts', import.meta.url).pathname)};`,
        `const bronze = ${bronze}, copper = ${copper}, tin = ${tin}, pickaxe = ${pickaxe};`,
        `const fixture = ${fixture.toString()};`,
        'const f = fixture([[tin, 1], [pickaxe, 1]]); f.setDrop(bronze);',
        'await ensureBronzeBar(f.ctx, f.options);',
    ].join('\n');
    const child = Bun.spawn([process.execPath, '--eval', script], {
        env: { ...process.env, RS_ACTIVITY_AUDIT: '1' }, stdout: 'pipe', stderr: 'pipe',
    });
    const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
    ]);
    if (exitCode !== 0) throw new Error(stderr || stdout);
    const events = stdout.split('\n').filter(line => line.startsWith(auditPrefix))
        .map(line => JSON.parse(line.slice(auditPrefix.length)));
    const bank = events.find(event => event.name === 'requirement-source-outcome' && event.kind === 'setback');
    expect(bank).toMatchObject({
        source: 'bank', reason: 'bank-shortage', before: 1, remaining: 1,
        path: [{ need: '1 × Bronze bar', source: 'bank', itemId: bronze }],
    });
    expect(events).toContainEqual(expect.objectContaining({
        name: 'requirement-source-skipped', reason: 'source-unavailable', sourceReason: 'bank-shortage', path: bank.path,
    }));
    const pick = events.find(event => event.kind === 'action' && event.name === 'pickupItem');
    const intent = events.find(event => event.kind === 'intent' && event.operationId === pick.operationId);
    expect(pick.operationId).toEqual(expect.any(Number));
    expect(intent.parentOperationId).toEqual(expect.any(Number));
    expect(intent.parameters.path).toEqual([
        { need: '1 × Bronze bar', source: 'smelt', itemId: bronze },
        { need: '1 × Copper ore', source: 'dwarf-drop', itemId: copper },
    ]);
    const directory = mkdtempSync(join(process.cwd(), '.requirement-audit-'));
    const writer = dashboardAudit(directory);
    const db = new Database(join(directory, 'activity-audit.sqlite'), { readonly: true });
    try {
        const run = writer.begin('Scout', 'prince-ali-rescue', 'revision-a', 'script-a', []);
        for (const event of events) writer.append(run, event);
        const report = readDashboardAudit(db, Date.now(), new URLSearchParams({
            run, operation: String(pick.operationId),
        }));
        if (!report || !('events' in report) || !report.events) throw new Error('Missing operation audit');
        expect(report.events.map(event => event.kind)).toEqual(['intent', 'decision', 'check', 'action', 'result']);
        expect(report.events[0]?.data.parameters.path).toEqual(intent.parameters.path);
        expect(report.events.at(-1)?.data).toMatchObject({
            operationId: pick.operationId, name: 'requirement-source-outcome', kind: 'result',
            outcome: 'satisfied', reason: 'goal-satisfied', remaining: 1, goalRemaining: 0,
        });
    } finally {
        db.close();
        writer.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('shared meals use carried portions and withdraw only the mixed bank deficit without touching bread', async () => {
    const f = fixture([[2309, 1], [1893, 1]], [[2309, 10], [1893, 1], [1895, 4]]);
    const resolver = createSupplyResolver(f.ctx, f.options);
    expect((await resolver.ensureFood()).source).toBe('bank');
    expect(f.actions).toEqual(['open bank', 'bank 1893: 1', 'bank 1895: 1']);
    expect(f.items.get(2309)).toBe(1);
    expect(f.stock.get(2309)).toBe(10);
    expect((await resolver.ensureFood()).source).toBe('inventory');
    f.items.delete(1895);
    expect((await resolver.ensureFood()).source).toBe('bank');
    expect(f.stock.get(1895)).toBe(2);
    expect(f.items.get(1895)).toBe(1);
});

test('shared meals reject invalid targets without banking or travelling', async () => {
    const f = fixture([[2309, 1]]);
    const resolver = createSupplyResolver(f.ctx, f.options);
    for (const target of [0, NaN, 1.5, 29]) await expect(resolver.ensureFood(target)).rejects.toThrow('Invalid meal target');
    expect(f.actions).toEqual([]);
});

test('Smithing training uses ore, ignores finished bars and stops on the observed base level', async () => {
    const f = fixture([[995, 500], [bronze, 2]], [[bronze, 50], [copper, 9], [tin, 9]]);
    f.smithing.level = 10;
    f.setShopBars(99);
    const resolver = createSupplyResolver(f.ctx, f.options);
    await resolver.trainSmithing(2);
    expect(f.actions.filter(action => action === 'smelt')).toHaveLength(2);
    expect(f.stock.get(bronze)).toBe(50);
    expect(f.items.get(bronze)).toBe(4);
    expect(f.items.get(995)).toBe(500);
    expect(f.items.get(copper)).toBe(7);
    const before = [...f.actions];
    await resolver.trainSmithing(2);
    expect(f.actions).toEqual(before);
});

test('Smithing training rejects a batch without a confirmed XP gain', async () => {
    const f = fixture([[copper, 9], [tin, 9]]);
    f.blockXp();
    await expect(createSupplyResolver(f.ctx, f.options).trainSmithing(2)).rejects.toThrow('no verified Smithing XP');
});

test('Smithing mines only three more pairs after nine bronze bars earn 1,395 XP', async () => {
    const f = fixture([[pickaxe, 1]]);
    f.allowMining();
    const smelt = f.ctx.bot.useItemOnLoc;
    f.ctx.bot.useItemOnLoc = async (...args) => {
        const result = await smelt(...args);
        const xp = f.items.get(bronze)! * 155;
        Object.assign(f.smithing, { experience: xp, baseLevel: xp >= 1860 ? 15 : xp >= 1395 ? 12 : 1 });
        return result;
    };
    await createSupplyResolver(f.ctx, f.options).trainSmithing(15);
    for (const ore of [copper, tin]) expect(f.actions.filter(a => a === `mine ${ore}`)).toHaveLength(12);
    expect(f.items.get(bronze)).toBe(12);
    expect(f.smithing.experience).toBe(1860);
});
