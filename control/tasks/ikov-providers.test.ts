import { expect, test } from 'bun:test';
import { acquireLimpwurtRoots, rootSites } from './limpwurt-roots';
import { ensureLightSource } from './light-source';
import { ensureGroundGear, equipQuestGear } from './quest-gear';
import type { QuestContext } from './quests/shared';

function scene(ids: number[]) {
    const make = (id: number, slot: number) => ({ id, slot, count: 1, name: String(id) });
    const inventory = ids.map(make);
    const equipment = [make(89, 10)];
    const player = { lifeId: 8, isDead: false, level: 0, hp: 99, maxHp: 99, worldX: 2908, worldZ: 3291 };
    let tick = 1;
    const state = () => ({ inGame: true, player, equipment, inventory, tick });
    const routes: number[] = [];
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 1, getInventory: () => inventory, getEquipment: () => equipment,
            getSkill: () => ({ baseLevel: 99 }), isBankOpen: () => false, getNearbyNpcs: () => [],
            scanGroundItems: async () => [],
            waitForTicks: async (n: number) => { tick += n; return state(); },
            waitForCondition: async (f: (s: unknown) => boolean) => {
                tick += 3;
                if (!f(state())) throw new Error('waitForCondition timed out');
                return state();
            },
        },
        bot: {
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                routes.push(x);
                player.worldX = x;
                player.worldZ = z;
                return { success: true };
            },
            walkTo: async () => ({ success: true }),
            pickupItem: async ({ id }: { id: number }) => {
                inventory.push(make(id, inventory.length));
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, inventory, player, routes };
}

test('roots resume with nineteen held and use the second camp when the first is empty', async () => {
    const f = scene(Array(19).fill(225));
    Object.assign(f.ctx.sdk, { scanGroundItems: async () =>
        f.routes.length === 2 ? [{ id: 225, x: 2445, z: 3359 }] : [] });
    const result = await acquireLimpwurtRoots(f.ctx, 20);
    expect(f.routes).toEqual(rootSites.map(site => site[0]));
    expect(result.count).toBe(20);
    expect(result.source).toBe('hobgoblins-2445-3359');
    await acquireLimpwurtRoots(f.ctx, 20);
    expect(f.routes.length).toBe(2);
});

test('a lost life prevents trying a second root camp', async () => {
    const f = scene([]);
    await expect(acquireLimpwurtRoots(f.ctx, 1, async () => { f.player.lifeId++; }))
        .rejects.toThrow('same living player');
    expect(f.routes).toHaveLength(1);
});

test('prelit lights and worn aliases need no tools or equipment action', async () => {
    const f = scene([594]);
    await ensureLightSource(f.ctx, /.*/);
    await equipQuestGear(f.ctx, [88], [89]);
    expect(f.inventory.map(i => i.id)).toEqual([594]);
});

test('a tinderbox and torch must turn into the matching lit item', async () => {
    const f = scene([590, 38]);
    Object.assign(f.ctx.sdk, { sendUseItemOnItem: async (box: number, source: number) => {
        expect([box, source]).toEqual([0, 1]);
        f.inventory[source]!.id = 32;
        return { success: true };
    } });
    await ensureLightSource(f.ctx, /.*/);
    expect(f.inventory.map(i => i.id)).toEqual([590, 32]);
});

test('a lighting acknowledgement without inventory change cannot satisfy the goal', async () => {
    const f = scene([590, 36]);
    Object.assign(f.ctx.sdk, { sendUseItemOnItem: async () => ({ success: true }) });
    await expect(ensureLightSource(f.ctx, /.*/)).rejects.toThrow('timed out');
});

test('ground gear observes the exact tile and ignores a matching drop elsewhere', async () => {
    const f = scene([]);
    let scans = 0;
    Object.assign(f.ctx.sdk, { scanGroundItems: async () => [{ id: 83, x: 2637, z: ++scans === 1 ? 9818 : 9819 }] });
    await ensureGroundGear(f.ctx, 83, [2637, 9819]);
    await ensureGroundGear(f.ctx, 83, [2637, 9819]);
    expect(scans).toBe(2);
    expect(f.inventory.map(i => i.id)).toEqual([83]);
});
