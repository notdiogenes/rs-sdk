import { expect, test } from 'bun:test';
import type { ScriptContext } from '../../sdk/runner';
import { batBoneSources, ensureBatBones, nearMerlinsBatGround } from './merlin-bones';
import { collectMerlinsBatBones } from './quests/merlins-crystal-supplies';
import { createSupplyResolver } from './supply-requirements';
import { TaskUpdateAccepted } from './update-checkpoint';

const bones = { id: 530, count: 1, name: 'Bat bones' };
const disabled = (...ids: string[]) => new Map(ids.map(id => [id, 'Isolate source']));
const isolate = (id: string) => disabled(...batBoneSources.filter(source => source !== id));

function fixture() {
    const player = { lifeId: 1, isDead: false, hp: 60, maxHp: 60, level: 0,
        worldX: 2752, worldZ: 3410, combat: { inCombat: false } };
    const inventory = [{ id: 2309, count: 1, name: 'Bread' }, { id: 1891, count: 1, name: 'Cake' }];
    const equipment = [{ id: 1420, slot: 3 }];
    const bank: typeof inventory = [];
    const actions: string[] = [];
    const drop = { ...bones, x: 2752, z: 3410, distance: 1, reachable: true };
    const ground: (typeof drop)[] = [];
    const npcs = new Map([[2752, 78], [2578, 78], [3343, 412]]);
    const data = {
        age: 0, tick: 0, open: false, dialog: false, waits: 0,
        onWait: () => {}, onPickup: () => { inventory.push(bones); }, onDismiss: () => {},
    };
    const state = () => {
        const id = npcs.get(player.worldX);
        const npc = { index: 81, id, name: id === 78 ? 'Giant bat' : 'Bat', x: player.worldX, z: player.worldZ,
            distance: 1, hp: 8, reachable: true, inCombat: false };
        return { inGame: true, tick: data.tick, player, inventory, equipment, combatEvents: [],
            nearbyNpcs: id ? [npc] : [], groundItems: ground.filter(g => Math.abs(g.x - player.worldX) < 10),
            modalInterface: -1, dialog: { isOpen: data.dialog, isWaiting: false } };
    };
    const ok = { success: true, message: 'Dispatched' };
    const ctx = {
        sdk: {
            getState: state, getInventory: () => inventory, getEquipment: () => equipment, getStateAge: () => data.age,
            getSkill: (name: string) => ({ baseLevel: name === 'Magic' ? 1 : 60 }),
            countInventoryItems: (pattern: RegExp) => inventory.filter(item => pattern.test(item.name)).length,
            isBankOpen: () => data.open, getBankItems: () => bank,
            waitForTicks: async (n: number) => {
                data.tick += n;
                if (n === 10) {
                    if (++data.waits > 1) throw new Error('Unexpected second exhausted pass.');
                    data.onWait();
                }
                return state();
            },
            waitForCondition: async (predicate: (s: ReturnType<typeof state>) => boolean) => {
                if (!predicate(state())) throw new Error('waitForCondition timed out');
                return state();
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                actions.push('travel:' + x);
                player.worldX = x;
                player.worldZ = z;
                return ok;
            },
            openBank: async () => { actions.push('bank'); data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async (item: typeof bones, amount: number) => {
                actions.push('withdraw:' + item.id + ':' + amount);
                item.count -= amount;
                inventory.push({ ...item, count: amount });
                return ok;
            },
            depositItem: async (item: typeof bones) => {
                actions.push('deposit:' + item.id);
                inventory.splice(inventory.indexOf(item), 1);
                bank.push(item);
                return ok;
            },
            pickupItem: async (item: typeof drop) => {
                actions.push('pickup:' + item.x);
                ground.splice(ground.indexOf(item), 1);
                data.onPickup();
                return ok;
            },
            attack: async ({ id, x, z }: { id: number; x: number; z: number }) => {
                actions.push('npc:' + id + ':' + x);
                ground.push({ ...drop, x, z });
                npcs.delete(x);
                return ok;
            },
            dismissBlockingUI: async () => { actions.push('clear'); data.dialog = false; data.onDismiss(); },
        },
    } as unknown as ScriptContext;
    return { ctx, data, inventory, bank, player, actions, ground, drop, npcs, equipment };
}

test('carried bones are reused and the UI is cleared without visiting a source', async () => {
    const f = fixture();
    f.data.dialog = true;
    f.inventory.push(bones);
    const result = await ensureBatBones(f.ctx);
    expect(result.source).toBe('inventory');
    expect(result.state.dialog.isOpen).toBe(false);
    expect(f.actions).toEqual(['clear']);
});

test('bank precedes loose drops and withdraws exactly one copy, even at capacity', async () => {
    const f = fixture();
    for (let i = 0; i < 26; i++) f.inventory.unshift({ id: 100, name: 'Unused', count: 1 });
    f.bank.push({ ...bones, count: 4 });
    f.ground.push(f.drop);
    let observed: number | undefined;
    const result = await ensureBatBones(f.ctx, {
        bank: [2809, 3441], keep: /Bread|Cake/,
        observeBank: items => { observed = items.find(item => item.id === 530)?.count; },
    });
    expect(result.source).toBe('bank');
    expect(observed).toBe(3);
    expect(f.actions).toEqual(['travel:2809', 'bank', 'deposit:100', 'withdraw:530:1']);
    expect(f.data.open).toBe(false);
    expect(result.state.inventory.filter(item => item.id === 530).map(item => item.count)).toEqual([1]);
    expect(result.state.inventory.some(item => item.id === 2309)).toBe(true);
});

test('after an empty bank, return to an observed loose drop, skipping unreachable or wrong IDs', async () => {
    const f = fixture();
    f.ground.push({ ...f.drop, id: 526, distance: 0, x: 2753 },
        { ...f.drop, reachable: false, distance: 0, x: 2754 }, f.drop);
    const result = await ensureBatBones(f.ctx, { bank: [2809, 3441] });
    expect(result.source).toBe('loose-drop');
    expect(f.actions).toEqual(['travel:2809', 'bank', 'travel:2752', 'pickup:2752']);
});

test('an interrupted withdrawal whose effect landed does not cause a second acquisition', async () => {
    const f = fixture();
    const result = await ensureBatBones(f.ctx, { withdrawBones: async slots => {
        expect(slots).toBe(1);
        f.inventory.push(bones);
        throw new Error('Disconnected after acknowledgement.');
    } });
    expect(result.source).toBe('bank');
    expect(f.actions).toEqual([]);
});

test('a contested loose pickup acknowledged without a delta falls back to the Keep', async () => {
    const f = fixture();
    f.ground.push(f.drop);
    f.data.onPickup = () => { f.data.onPickup = () => { f.inventory.push(bones); }; };
    const result = await ensureBatBones(f.ctx, { unavailable: disabled('bank') });
    expect(result.source).toBe('keep-bats');
    expect(f.actions).toEqual(['pickup:2752', 'npc:78:2752', 'pickup:2752']);
    expect(nearMerlinsBatGround(result.state)).toBe(true);
});

for (const lost of [true, false]) {
    test('alternate bats replace a ' + (lost ? 'lost Keep drop' : 'missing Keep target'), async () => {
        const f = fixture();
        if (lost) f.data.onPickup = () => { f.data.onPickup = () => { f.inventory.push(bones); }; };
        else f.npcs.delete(2752);
        const result = await ensureBatBones(f.ctx, { unavailable: disabled('bank', 'loose-drop') });
        expect(result.source).toBe('alternate-bats');
        expect(f.actions.slice(-3)).toEqual(['travel:2578', 'npc:78:2578', 'pickup:2578']);
        expect(nearMerlinsBatGround(result.state)).toBe(true);
    });
}

test('both giant clusters unavailable selects small bats, with an exact NPC ID check', async () => {
    const f = fixture();
    f.npcs.set(2752, 412);
    f.npcs.set(2578, 412);
    const result = await ensureBatBones(f.ctx, { unavailable: disabled('bank', 'loose-drop') });
    expect(result.source).toBe('small-bats');
    expect(f.actions).toEqual(['travel:2578', 'travel:3343', 'npc:412:3343', 'pickup:3343']);
    expect(nearMerlinsBatGround(result.state)).toBe(true);
});

test('a missing meal is replaced only for a bat encounter and the loaf is reserved', async () => {
    const f = fixture();
    f.inventory.pop();
    f.ground.push(f.drop);
    let calls = 0;
    const options = { unavailable: disabled('bank'), prepareFight: async () => {
        calls++;
        f.inventory.push({ id: 1891, name: 'Cake', count: 1 });
    } };
    expect((await ensureBatBones(f.ctx, options)).source).toBe('loose-drop');
    expect(calls).toBe(0);
    f.inventory.pop();
    expect((await ensureBatBones(f.ctx, options)).source).toBe('keep-bats');
    expect(calls).toBe(1);
    expect(f.inventory.map(i => i.id)).toEqual([2309, 1891, 530]);
});

test('wait for a temporarily exhausted last provider then retry without restarting', async () => {
    const f = fixture();
    f.npcs.delete(3343);
    f.data.onWait = () => { f.npcs.set(3343, 412); };
    const result = await ensureBatBones(f.ctx, { unavailable: isolate('small-bats') });
    expect(result.source).toBe('small-bats');
    expect(f.data.waits).toBe(1);
    expect(f.actions).toEqual(['travel:3343', 'npc:412:3343', 'pickup:3343']);
});

test('loss during UI cleanup causes a fresh deficit check', async () => {
    const f = fixture();
    f.inventory.push(bones);
    f.data.dialog = true;
    f.data.onDismiss = () => { f.inventory.pop(); };
    f.ground.push(f.drop);
    const result = await ensureBatBones(f.ctx, { unavailable: isolate('loose-drop') });
    expect(result.source).toBe('loose-drop');
    expect(f.actions).toEqual(['clear', 'pickup:2752']);
});

test('confirmed ineligibility fails without retry and task updates are propagated', async () => {
    const f = fixture();
    await expect(ensureBatBones(f.ctx, { unavailable: disabled(...batBoneSources) })).rejects.toThrow('No eligible');
    await expect(ensureBatBones(f.ctx, { withdrawBones: async () => { throw new TaskUpdateAccepted(); } }))
        .rejects.toBeInstanceOf(TaskUpdateAccepted);
    expect(f.actions).toEqual([]);
    expect(f.data.waits).toBe(0);
});

test('a stale carried copy and a pickup on a new life cannot satisfy the old request', async () => {
    const f = fixture();
    f.data.age = 11_000;
    f.inventory.push(bones);
    await expect(ensureBatBones(f.ctx)).rejects.toThrow('fresh');
    f.data.age = 0;
    f.inventory.pop();
    f.ground.push(f.drop);
    f.data.onPickup = () => { f.inventory.push(bones); f.player.lifeId++; };
    await expect(ensureBatBones(f.ctx, { unavailable: disabled('bank') })).rejects.toThrow('fresh');
    expect(f.actions).toEqual(['pickup:2752']);
});

test('an ineligible Giant bat loadout goes directly to an eligible small bat', async () => {
    const f = fixture();
    f.player.hp = f.player.maxHp = 10;
    const result = await ensureBatBones(f.ctx, { unavailable: disabled('bank', 'loose-drop') });
    expect(result.source).toBe('small-bats');
    expect(f.actions).toEqual(['travel:3343', 'npc:412:3343', 'pickup:3343']);
});

test('a newly visible pile is credited to the loose provider instead of an unattempted encounter', async () => {
    const f = fixture();
    f.ground.push({ ...f.drop, x: 2578, z: 3476 });
    const result = await ensureBatBones(f.ctx, { unavailable: disabled('bank', 'keep-bats') });
    expect(result.source).toBe('loose-drop');
    expect(f.actions).toEqual(['travel:2578', 'pickup:2578']);
});

test('a failed approach falls back to the second tile of the same group', async () => {
    const f = fixture();
    f.player.worldX = 2810;
    f.npcs.set(2753, 78);
    const travel = f.ctx.bot.travelTo.bind(f.ctx.bot);
    Object.assign(f.ctx.bot, { travelTo: async (tile: { x: number; z: number; level: number }) =>
        tile.x === 2752 ? { success: false, message: 'Blocked' } : travel(tile) });
    const result = await ensureBatBones(f.ctx, { unavailable: isolate('keep-bats') });
    expect(result.source).toBe('keep-bats');
    expect(f.actions).toEqual(['travel:2753', 'npc:78:2753', 'pickup:2753']);
});

test('shared bank observations suppress duplicate withdrawals after loss', async () => {
    const f = fixture();
    let calls = 0;
    const resolver = createSupplyResolver(f.ctx, { withdraw: async (items, slots, any, visit) => {
        calls++;
        expect(items).toEqual([bones]);
        expect(slots).toBe(1);
        expect(any).toBe(false);
        f.inventory.push(bones);
        visit?.observeBank?.([]);
    } });
    expect((await resolver.ensureBatBones()).source).toBe('bank');
    f.inventory.pop();
    f.ground.push(f.drop);
    expect((await resolver.ensureBatBones()).source).toBe('loose-drop');
    expect(calls).toBe(1);
    expect(f.actions).toEqual(['pickup:2752']);
});

test('ritual recovery after a combined bank visit reuses the same drop provider', async () => {
    const f = fixture();
    f.inventory.push({ id: 32, name: 'Lit black candle', count: 1 });
    const state = await collectMerlinsBatBones(f.ctx, true);
    expect(state.inventory.map(item => item.id)).toEqual([2309, 1891, 32, 530]);
    expect(f.actions).toEqual(['npc:78:2752', 'pickup:2752']);
});
