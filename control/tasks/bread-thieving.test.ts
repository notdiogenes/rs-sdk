import { expect, test } from 'bun:test';
import { BreadReturnError } from './bread-loot';
import { bakeryCakeBlocker, collectBakeryBread, collectBakeryCakes, pickpocketBread, thievingBreadBlocker } from './bread-thieving';
import type { QuestContext } from './quests/shared';

function fixture(...loot: (number | 'guard' | 'stun' | 'death')[]) {
    const player = { worldX: 2666, worldZ: 3311, hp: 20, maxHp: 20, lifeId: 1, level: 0, combat: { inCombat: false } };
    const inventory: { id: number; slot: number; count: number }[] = [];
    const add = (id: number) => inventory.push({ id, slot: inventory.length, count: 1 });
    const skills: Record<string, number> = { Thieving: 65, Agility: 18 };
    const state = { player, inventory, questJournal: { 7349: 'not-started' }, tick: 0 };
    const operations: number[] = [], waits: number[] = [], drops: number[] = [], walks: number[][] = [];
    const npcs = [{ id: 34, index: 11 }];
    const success = { success: true };
    const move = (x: number, z: number, floor: number) => {
        walks.push([x, z, floor]);
        state.player = { ...state.player, worldX: x, worldZ: z, level: floor };
        return success;
    };
    let pendingDamage = 0;
    const pull = (id: number) => {
        operations.push(id);
        const item = loot.shift();
        if (item === 'guard') state.player.combat.inCombat = true;
        if (item === 'death') state.player.lifeId++;
        if (item === 'stun') {
            pendingDamage = 3;
            return { success: false, reason: 'stunned' };
        }
        if (typeof item === 'number') add(item);
        return success;
    };
    const ctx = {
        sdk: {
            getState: () => state, getInventory: () => inventory, getNearbyNpcs: () => npcs,
            getSkill: (name: string) => ({ level: skills[name] }), getDialog: () => null,
            scanNearbyLocs: async () => [
                { x: 2667, z: 3310, id: 2561 }, { x: 2655, z: 3311, id: 2561 },
                { x: 2544, z: 3111, id: 1746, name: 'Ladder', optionsWithIndex: [{ text: 'Climb-down', opIndex: 1 }] },
            ],
            sendInteractLoc: async (x: number, z: number, id: number, op: number) => {
                if (id === 2561 && op === 2) return pull(id);
                operations.push(id);
                if (id === 2299 && op === 1) return move(2548, 3117, 1);
                if (id === 2833 && op === 1) return move(2544, 3112, 1);
                throw new Error(`Unexpected interaction ${id} at ${x}, ${z}`);
            },
            waitForTicks: async (n: number) => {
                waits.push(n);
                state.tick += n;
                if (n >= 10) state.player.combat.inCombat = false;
                if (n >= 11) {
                    state.player.hp -= pendingDamage;
                    pendingDamage = 0;
                }
            },
            waitForCondition: async (predicate: (s: typeof state) => boolean) => predicate(state) ? state : null,
            sendDropItem: async (slot: number) => {
                drops.push(slot);
                inventory.splice(slot, 1);
                return success;
            },
        },
        bot: {
            dismissBlockingUI: async () => {},
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => move(x, z, level),
            walkTo: async (x: number, z: number) => move(x, z, state.player.level),
            interactLoc: async ({ id }: { id: number }) => {
                operations.push(id);
                return move(2544, 3112, 0);
            },
            pickpocketNpc: async ({ id }: { id: number }) => pull(id),
        },
    } as unknown as QuestContext;
    return { ctx, state, skills, add, inventory, npcs, waits, operations, walks, drops };
}

test('Death Plateau tops up nine loaves to ten and preserves both original meals', async () => {
    const f = fixture(1891, 1901, 2309);
    for (let i = 0; i < 9; i++) f.add(2309);
    f.add(1891);
    f.add(1901);
    const packed = [...f.inventory];
    await collectBakeryBread(f.ctx, 10);
    await collectBakeryBread(f.ctx, 10);
    expect(f.inventory.slice(0, packed.length)).toEqual(packed);
    expect(f.inventory.filter(item => item.id === 2309)).toHaveLength(10);
    expect(f.drops).toEqual([11, 11]);
    expect(f.operations).toEqual([2561, 2561, 2561]);
});

test('a cake top-up discards only fresh incidental loot and preserves the reserved loaf and mixed meals', async () => {
    const f = fixture(2309, 1901, 1891);
    for (const id of [2309, 1891, 1893, 1901]) f.add(id);
    const packed = [...f.inventory];
    await collectBakeryCakes(f.ctx, 2);
    await collectBakeryCakes(f.ctx, 2);
    expect(f.inventory.slice(0, packed.length)).toEqual(packed);
    expect(f.inventory.map(item => item.id)).toEqual([2309, 1891, 1893, 1901, 1891]);
    expect(f.drops).toEqual([4, 4]);
    expect(f.operations).toEqual([2561, 2561, 2561]);
});

test('cake eligibility checks Thieving, HP and space for only the missing cakes', async () => {
    const f = fixture(1891);
    f.add(1891);
    for (let i = 0; i < 26; i++) f.add(2309);
    f.skills.Thieving = 4;
    expect(bakeryCakeBlocker(f.ctx, 2)).toContain('Thieving 5');
    f.skills.Thieving = 5;
    f.state.player.hp = 12;
    await expect(collectBakeryCakes(f.ctx, 2)).rejects.toThrow('Hitpoints');
    f.state.player.hp = 20;
    expect(bakeryCakeBlocker(f.ctx, 3)).toContain('2 free');
    expect(bakeryCakeBlocker(f.ctx, 2)).toBeUndefined();
    expect(f.walks).toEqual([]);
    await collectBakeryCakes(f.ctx, 2);
    expect(f.inventory).toHaveLength(28);
});

test('a guard interrupts the cake source and a life change ends the next pull', async () => {
    const f = fixture('guard', 1891, 'death', 1891);
    await expect(collectBakeryCakes(f.ctx, 2)).rejects.toThrow('active player');
    expect(f.waits).toContain(10);
    expect(f.operations).toEqual([2561, 2561, 2561]);
    expect(f.inventory.map(item => item.id)).toEqual([1891]);
});

test('depleted stalls leave a partial cake fill and the reserved loaf for the next source', async () => {
    const f = fixture(1891);
    f.add(2309);
    const scan = f.ctx.sdk.scanNearbyLocs;
    f.ctx.sdk.scanNearbyLocs = async () => f.operations.length ? [] : scan(5);
    await expect(collectBakeryCakes(f.ctx, 3)).rejects.toThrow('did not yield loot');
    expect(f.waits).toContain(8);
    expect(f.operations).toEqual([2561]);
    expect(f.inventory.map(item => item.id)).toEqual([2309, 1891]);
});

test('a guard interruption prompts retreat, combat cooldown and the other stall', async () => {
    const f = fixture('guard', 2309);
    await collectBakeryBread(f.ctx, 1);
    expect(f.walks).toEqual([[2668, 3312, 0], [2677, 3320, 0], [2654, 3312, 0]]);
    expect(f.waits).toContain(10);
});

test('empty stalls and competing pickups rotate without reporting a loaf', async () => {
    const f = fixture();
    let scans = 0;
    const scan = f.ctx.sdk.scanNearbyLocs;
    f.ctx.sdk.scanNearbyLocs = async () => (++scans <= 2 ? [] : scan(5));
    await expect(collectBakeryBread(f.ctx, 1)).rejects.toThrow('did not yield loot');
    expect(f.waits).toContain(8);
    expect(f.operations).toHaveLength(11);
});

test('25 consecutive cakes exhaust the stall source with the last free slot restored', async () => {
    const f = fixture(...Array(25).fill(1891));
    for (let i = 0; i < 27; i++) f.add(1891);
    await expect(collectBakeryBread(f.ctx, 1)).rejects.toThrow('yielded no bread');
    expect(f.inventory).toHaveLength(27);
    expect(f.drops).toEqual(Array(25).fill(27));
});

test('Watchman retries a stun and a coins-only result, then returns downstairs with bread', async () => {
    const f = fixture('stun', 995, 2309);
    await pickpocketBread(f.ctx, 1);
    expect(f.waits).toContain(11);
    expect(f.operations).toEqual([2299, 34, 34, 34, 1746]);
    expect(f.state.player.level).toBe(0);
    expect(f.inventory.map(i => i.id)).toEqual([995, 2309]);
});

test('the quest ladder works below Agility 18 and missing Watchmen release the planner downstairs', async () => {
    const f = fixture();
    f.skills.Agility = 17;
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('Agility 18');
    f.state.questJournal[7349] = 'in-progress';
    f.npcs.length = 0;
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('No reachable');
    expect(f.operations).toEqual([2833, 1746]);
    expect(f.state.player.level).toBe(0);
});

test('stun damage prevents another risky pickpocket without consuming food', async () => {
    const f = fixture('stun', 2309);
    f.state.player.hp = 6;
    f.add(1891);
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('Hitpoints');
    expect(f.operations).toEqual([2299, 34, 1746]);
    expect(f.inventory.map(i => i.id)).toEqual([1891]);
});

test('Thieving, Hitpoints and exact coin space are checked before travel', async () => {
    const f = fixture();
    f.skills.Thieving = 4;
    await expect(collectBakeryBread(f.ctx, 1)).rejects.toThrow('Thieving 5');
    f.skills.Thieving = 64;
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('Thieving 65');
    f.skills.Thieving = 65;
    f.state.player.hp = 3;
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('Hitpoints');
    await expect(collectBakeryBread(f.ctx, 1)).rejects.toThrow('Hitpoints');
    f.state.player.hp = 20;
    for (let i = 0; i < 27; i++) f.add(1891);
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('2 free');
    f.inventory[0]!.id = 995;
    expect(thievingBreadBlocker(f.ctx, 'bread-watchman', 1)).toBeUndefined();
    expect(f.walks).toEqual([]);
});

test('an interrupted Watchtower visit can resume upstairs without repeating the climb', async () => {
    const f = fixture(2309, 2309);
    f.skills.Agility = 1;
    Object.assign(f.state.player, { worldX: 2548, worldZ: 3117, level: 1 });
    f.add(2309);
    await pickpocketBread(f.ctx, 3);
    await pickpocketBread(f.ctx, 3);
    expect(f.operations).toEqual([34, 34, 1746]);
    expect(f.inventory.filter(item => item.id === 2309)).toHaveLength(3);
});

test('a life change interrupts both sources before another stale interaction', async () => {
    const stall = fixture('death', 2309);
    await expect(collectBakeryBread(stall.ctx, 1)).rejects.toThrow('active player');
    expect(stall.operations).toEqual([2561]);
    const tower = fixture('death', 2309);
    await expect(pickpocketBread(tower.ctx, 1)).rejects.toThrow('active player');
    expect(tower.operations).toEqual([2299, 34]);
});

test('repeated Watchman actions with no loaf release the planner on the ground floor', async () => {
    const f = fixture();
    await expect(pickpocketBread(f.ctx, 1)).rejects.toThrow('no bread');
    expect(f.operations.filter(id => id === 34)).toHaveLength(8);
    expect(f.state.player.level).toBe(0);
});

test('a stale combat flag does not exhaust the stall source after the cooldown', async () => {
    const f = fixture(2309);
    Object.assign(f.state.player.combat, { inCombat: true, lastDamageTick: 1 });
    f.state.tick = 7;
    const wait = f.ctx.sdk.waitForTicks;
    f.ctx.sdk.waitForTicks = async n => {
        const state = await wait(n);
        f.state.player.combat.inCombat = true;
        return state;
    };
    await collectBakeryBread(f.ctx, 1);
    expect(f.waits).toEqual([10, 4]);
    expect(f.operations).toEqual([2561]);
});

test('a blocked descent is retried and verified at the Watchtower landing', async () => {
    const f = fixture(2309);
    const climb = f.ctx.bot.interactLoc;
    let climbs = 0;
    f.ctx.bot.interactLoc = async (...args) => {
        if (++climbs === 1) throw new Error('Ladder occupied');
        return climb(...args);
    };
    await pickpocketBread(f.ctx, 1);
    expect(climbs).toBe(2);
    expect(f.state.player.level).toBe(0);
});

test('a loaf acquired upstairs cannot mask an unverified return', async () => {
    const f = fixture(2309);
    let climbs = 0;
    f.ctx.bot.interactLoc = async () => {
        climbs++;
        throw new Error('Ladder blocked');
    };
    await expect(pickpocketBread(f.ctx, 1)).rejects.toBeInstanceOf(BreadReturnError);
    expect(climbs).toBe(3);
    expect(f.state.player.level).toBe(1);
    expect(f.inventory[0]?.id).toBe(2309);
});

test('Watchman recovers after delayed stun damage while the targetless combat flag lingers', async () => {
    const f = fixture('stun', 2309);
    const wait = f.ctx.sdk.waitForTicks;
    f.ctx.sdk.waitForTicks = async n => {
        const result = await wait(n);
        if (n === 11) Object.assign(f.state.player.combat, { inCombat: true, lastDamageTick: f.state.tick - 6, targetType: 'none' });
        return result;
    };
    await pickpocketBread(f.ctx, 1);
    expect(f.waits).toContain(2);
    expect(f.inventory.map(item => item.id)).toEqual([2309]);
    expect(f.state.player.level).toBe(0);
});

test('a delayed cake drop is observed before another action without losing a packed cake', async () => {
    const f = fixture(1891, 2309);
    f.add(1891);
    let delay = 0;
    const wait = f.ctx.sdk.waitForTicks;
    f.ctx.sdk.sendDropItem = async slot => {
        f.drops.push(slot);
        delay = 5;
        return { success: true, message: 'dispatched' };
    };
    f.ctx.sdk.waitForTicks = async n => {
        if (delay && (delay -= n ?? 1) <= 0) f.inventory.splice(1, 1);
        return wait(n);
    };
    await collectBakeryBread(f.ctx, 1);
    expect(f.drops).toEqual([1]);
    expect(f.inventory.map(i => i.id)).toEqual([1891, 2309]);
});

test('Merlin skips cake and chocolate, then stops at the first loaf', async () => {
    const f = fixture(1891, 1901, 2309);
    await collectBakeryBread(f.ctx, 1);
    expect(f.inventory.map(item => item.id)).toEqual([2309]);
    await collectBakeryBread(f.ctx, 1);
    expect(f.operations).toEqual([2561, 2561, 2561]);
});

test('Death Plateau tops up eight existing loaves to ten', async () => {
    const f = fixture(2309, 2309);
    for (let i = 0; i < 8; i++) f.add(2309);
    await collectBakeryBread(f.ctx, 10);
    expect(f.inventory.map(item => item.id)).toEqual(Array(10).fill(2309));
    expect(f.operations).toEqual([2561, 2561]);
});
