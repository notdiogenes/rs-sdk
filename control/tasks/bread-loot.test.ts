import { expect, test } from 'bun:test';
import { countItems } from '../../sdk/action-quantity';
import type { InventoryItem } from '../../sdk/types';
import { ensureBread } from './bread';
import { BreadReturnError, breadDrops, canTakeGroundBread, takeGroundBread } from './bread-loot';
import type { QuestContext } from './quests/shared';

const names = new Map([[2309, 'Bread'], [2307, 'Bread dough'], [2311, 'Burnt bread'], [379, 'Lobster'], [333, 'Trout']]);
const entry = (id: number, slot: number): InventoryItem =>
    ({ id, slot, name: names.get(id) ?? 'Other', count: 1, optionsWithIndex: [] });

function fixture(npc = 708, drops = [2309]) {
    const player = {
        worldX: npc === 191 ? 2729 : 2570, worldZ: npc === 191 ? 3164 : 3268,
        hp: 60, maxHp: 60, combat: { inCombat: false }, lifeId: 1, isDead: false, level: 0,
    };
    const inventory = [2309, 379, 2448].map(entry);
    const target = { id: npc, index: 7, hp: 8, inCombat: false, reachable: true,
        x: 1, z: 1, tileX: 0, tileZ: 0, optionsWithIndex: [{ text: 'Attack' }] };
    const state = { player, inGame: true, inventory, tick: 0, nearbyNpcs: [target], combatEvents: [], gameMessages: [] };
    const actions: string[] = [];
    const faults = { lost: false, died: false, noDoseEffect: false, exitFailures: 0, lostCellar: false };
    const move = (x: number, z: number) => {
        player.worldX = x;
        player.worldZ = z;
        return { success: true };
    };
    const ctx = {
        sdk: {
            getInventory: () => inventory,
            countInventoryItems: (pattern: RegExp) => countItems(inventory, pattern),
            findInventoryItem: (pattern: RegExp) => inventory.find(i => pattern.test(i.name)),
            getSkill: () => ({ level: 60, baseLevel: 60 }),
            getState: () => ({ ...state, player: { ...player } }),
            getStateAge: () => 0,
            waitForTicks: async (n: number) => {
                if (n === 10) throw new Error('The selected source failed to satisfy the fixture.');
                state.tick += n;
                return state;
            },
            waitForCondition: async (condition: (s: typeof state) => boolean) => {
                expect(condition(state)).toBe(true);
                return state;
            },
            scanNearbyLocs: async () => {
                const down = player.worldZ === 3268;
                if (!down && player.worldZ !== 9668) return [{ id: 2728, x: player.worldX, z: player.worldZ, level: 0 }];
                return [{ id: down ? 1754 : 1755, x: 2570, z: down ? 3267 : 9667, level: 0,
                    name: 'Ladder', optionsWithIndex: [{ text: down ? 'Climb-down' : 'Climb-up', opIndex: 1 }] }];
            },
            scanGroundItems: async () => {
                if (player.worldZ === 9671) return drops.map(id => ({ id, x: 2564, z: 9670, reachable: false }));
                return [{ id: 2309, x: 1, z: 1 }, ...drops.map(id => ({ id, x: target.tileX, z: target.tileZ }))];
            },
            sendUseItem: async (slot: number) => {
                actions.push('drink');
                if (!faults.noDoseEffect) inventory[slot] = entry(181, slot);
                return { success: true };
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
            walkTo: async (x: number, z: number) => move(x, z),
            interactLoc: async ({ id }: { id: number }) => {
                actions.push('ladder ' + id);
                if (id === 1755 && faults.exitFailures-- > 0) return { success: false };
                return move(2570, id === 1754 ? 9668 : 3268);
            },
            attack: async () => {
                actions.push('attack ' + target.id);
                target.hp = 0;
                target.tileX = player.worldX + 1;
                target.tileZ = player.worldZ;
                return { success: true };
            },
            eatFood: async (item: InventoryItem) => {
                actions.push('eat ' + item.id);
                player.hp = 60;
                inventory.splice(inventory.indexOf(item), 1);
                return { success: true };
            },
            pickupItem: async ({ id }: { id: number }) => {
                actions.push('take ' + id);
                if (faults.died) player.lifeId++;
                if (!faults.lost && !faults.died && !(faults.lostCellar && player.worldZ === 9671)) {
                    inventory.push(entry(id, inventory.length));
                }
                return { success: true };
            },
            useItemOnLoc: async (item: InventoryItem, loc: { id: number }) => {
                actions.push('bake ' + item.id + ' at ' + loc.id);
                inventory[item.slot] = entry(2309, item.slot);
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, actions, inventory, player, target, faults };
}

const earlier = ['bank', 'baker', 'bakery-stall', 'watchman', 'chadwell', 'jiminua', 'obli', 'sigmund',
    'quartermaster', 'quartermaster-upgraded', 'wydin', 'ground', 'oven', 'imp', 'black-knight', 'tribesman'];
const force = (source: string) => ({ unavailable: new Map(earlier.slice(0, earlier.indexOf(source)).map(id => [id, 'forced outage'])) });

test('ground route uses the kitchen ladder both ways and takes one loaf from the table', async () => {
    const { ctx, player, actions, inventory } = fixture(708, [2307, 2311, 2309]);
    expect((await ensureBread(ctx, 2, force('ground'))).source).toBe('ground');
    expect(actions).toEqual(['ladder 1754', 'take 2309', 'ladder 1755']);
    expect(countItems(inventory, 2309)).toBe(2);
    expect(player.worldZ).toBe(3268);
});

test('no loaf and contested pickup both leave the cellar before reselection', async () => {
    for (const drops of [[2311], [2309]]) {
        const { ctx, faults, actions, player } = fixture(708, drops);
        faults.lost = true;
        await expect(takeGroundBread(ctx)).rejects.toThrow(/unavailable|no gain/);
        expect(actions.at(-1)).toBe('ladder 1755');
        expect(player.worldZ).toBe(3268);
    }
});

test('a lost cellar claim reselects the next eligible provider back on the surface', async () => {
    const { ctx, faults, actions, inventory } = fixture();
    faults.lostCellar = true;
    const options = force('ground');
    options.unavailable.set('oven', 'no ingredients');
    expect((await ensureBread(ctx, 2, options)).source).toBe('imp');
    expect(actions).toEqual(['ladder 1754', 'take 2309', 'ladder 1755', 'attack 708', 'take 2309']);
    expect(countItems(inventory, 2309)).toBe(2);
});

test('a transient exit failure retries without taking another loaf or descending again', async () => {
    const { ctx, faults, actions, player } = fixture();
    player.worldZ = 9668;
    faults.exitFailures = 1;
    await takeGroundBread(ctx);
    expect(actions).toEqual(['take 2309', 'ladder 1755', 'ladder 1755']);
    expect(player.worldZ).toBe(3268);
});

test('repeated exit failure is surfaced even after a successful pickup', async () => {
    const { ctx, faults, actions } = fixture();
    faults.exitFailures = 3;
    await expect(ensureBread(ctx, 2, force('ground'))).rejects.toThrow(BreadReturnError);
    expect(actions.slice(-3)).toEqual(Array(3).fill('ladder 1755'));
});

test('a changed life cancels cellar work without trying to exit at the respawn point', async () => {
    const { ctx, faults, actions } = fixture();
    faults.died = true;
    await expect(takeGroundBread(ctx)).rejects.toThrow(/active player/);
    expect(actions).toEqual(['ladder 1754', 'take 2309']);
});

for (const [source, npc] of [['imp', 708], ['black-knight', 178], ['tribesman', 191]] as const) {
    test(`${source} obtains one additional loaf with every higher source disabled`, async () => {
        const { ctx, actions, inventory } = fixture(npc);
        expect((await ensureBread(ctx, 2, force(source))).source).toBe(source);
        expect(actions).toEqual([...(npc === 191 ? ['drink'] : []), 'attack ' + npc, 'take 2309']);
        expect(countItems(inventory, 2309)).toBe(2);
    });

    test(`${source} rejects unrelated and lost drops even with another loaf nearby`, async () => {
        const drop = breadDrops.find(d => d.id === source)!;
        for (const ids of [[2311], [2309]]) {
            const { ctx, faults, inventory } = fixture(npc, ids);
            faults.lost = true;
            await expect(drop.work(ctx, /Bread/i)).rejects.toThrow(/no gain|No usable/);
            expect(countItems(inventory, 2309)).toBe(1);
        }
    });
}

test('imp dough is baked separately and only the additional loaf meets the deficit', async () => {
    const { ctx, actions, inventory } = fixture(708, [2311, 2307]);
    expect((await ensureBread(ctx, 2, force('imp'))).source).toBe('imp');
    expect(actions).toEqual(['attack 708', 'take 2307', 'bake 2307 at 2728']);
    expect(countItems(inventory, 2309)).toBe(2);
});

test('non-bread meals are required for the knight and used before a reserved loaf', async () => {
    const { ctx, player, inventory, actions } = fixture(178);
    const knight = breadDrops.find(d => d.id === 'black-knight')!;
    player.hp = 30;
    await knight.work(ctx, /Bread/i);
    expect(actions[0]).toBe('eat 379');
    expect(knight.eligible(ctx)).toBe(false);
    expect(countItems(inventory, 2309)).toBe(2);
});

test('Tribesman requires local access and verified poison protection before attack', async () => {
    const { ctx, actions, inventory, faults } = fixture(191);
    const tribe = breadDrops.find(d => d.id === 'tribesman')!;
    expect(tribe.eligible(fixture().ctx)).toBe(false);
    expect(canTakeGroundBread(ctx)).toBe(false);
    faults.noDoseEffect = true;
    await expect(tribe.work(ctx, /Bread/i)).rejects.toThrow(/verify super antipoison/);
    expect(actions).toEqual(['drink']);
    inventory.pop();
    expect(tribe.eligible(ctx)).toBe(false);
});

test('full inventory, low health and contested targets block unnecessary encounters', async () => {
    const { ctx, player, inventory, target, actions } = fixture();
    const imp = breadDrops.find(d => d.id === 'imp')!;
    target.inCombat = true;
    await expect(imp.work(ctx, /Bread/i)).rejects.toThrow(/No available/);
    expect(actions).toEqual([]);
    player.hp = 2;
    expect(imp.eligible(ctx)).toBe(false);
    player.hp = 60;
    while (inventory.length < 28) inventory.push(entry(379, inventory.length));
    expect(imp.eligible(ctx)).toBe(false);
    expect(canTakeGroundBread(ctx)).toBe(false);
});

test('bread drop encounters cannot plan around or eat trout reserved for Tenzing', async () => {
    const { ctx, player, inventory, actions } = fixture(178);
    Object.assign(player, { hp: 99, maxHp: 99 });
    inventory[1] = entry(333, 1);
    const knight = breadDrops.find(d => d.id === 'black-knight')!;
    expect(knight.eligible(ctx)).toBeTrue();
    expect(knight.eligible(ctx, /trout/i)).toBeFalse();
    await expect(knight.work(ctx, /trout/i, /trout/i)).rejects.toThrow('Unsafe or inaccessible');
    expect(actions).toEqual([]);
});
