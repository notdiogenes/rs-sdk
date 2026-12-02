import { expect, spyOn, test } from 'bun:test';
import type { BotWorldState, NearbyNpc } from '../../../sdk/types';
import { collectBeads } from './imp-catcher';
import type { QuestContext } from './shared';

function huntFixture({ defeatCount = 1, defeatDelay = 0, noTargets = false, diesOnApproach = false } = {}) {
    const unreachable = { id: 708, index: 1, name: 'Imp', x: 2996, z: 3340, hp: 8, distance: 1 } as NearbyNpc;
    const available = { id: 708, index: 2, name: 'Imp', x: 2997, z: 3341, hp: 8, distance: 2 } as NearbyNpc;
    const state = {
        tick: 1, player: { lifeId: 1, hp: 20, maxHp: 20, isDead: false, combat: { inCombat: false } },
        nearbyNpcs: noTargets ? [] : [unreachable, available], combatEvents: [],
    } as unknown as BotWorldState;
    const inventory = [1470, 1472, 1476].map(id => ({ id }));
    const listeners = new Set<(updated: BotWorldState) => void>();
    const attacks: number[] = [];
    let now = 0;
    let defeats = 0;
    const clock = spyOn(Date, 'now').mockImplementation(() => now);
    const ctx = {
        sdk: {
            getInventory: () => inventory,
            findEquipmentItem: () => ({ name: 'Bronze sword' }),
            findInventoryItem: () => undefined,
            scanGroundItems: async () => defeats >= defeatCount ? [{ id: 1474, name: 'Black bead' }] : [],
            getNearbyNpcs: () => state.nearbyNpcs,
            getState: () => state,
            waitForTicks: async (ticks: number) => {
                state.tick += ticks;
                now += ticks === 3 ? defeatDelay : ticks * 400;
                available.hp = 8;
            },
            onStateUpdate: (observe: (updated: BotWorldState) => void) => {
                listeners.add(observe);
                return () => listeners.delete(observe);
            },
        },
        bot: {
            travelTo: async () => ({ success: true }),
            pickupItem: async (item: { id: number }) => { inventory.push(item); },
            attack: async (npc: NearbyNpc) => {
                attacks.push(npc.index);
                if (npc.index === unreachable.index) {
                    if (diesOnApproach) state.player!.isDead = true;
                    return { success: false, message: 'Cannot reach Imp: Stuck at (2996, 3340): the same route made no lasting progress.' };
                }
                defeats++;
                state.tick++;
                state.combatEvents = [{ type: 'damage_dealt', tick: state.tick, sourceType: 'player', sourceIndex: 0,
                    targetType: 'npc', targetIndex: available.index, damage: 8 }];
                available.hp = 0;
                for (const observe of listeners) observe(state);
                return { success: true };
            },
        },
    } as unknown as QuestContext;
    return { ctx, attacks, elapsed: () => now, close: () => clock.mockRestore() };
}

test('skips the unreachable imp and gathers the missing bead from another target', async () => {
    const run = huntFixture();
    try {
        await collectBeads(run.ctx);
        expect(run.attacks).toEqual([1, 2]);
    } finally {
        run.close();
    }
});

test('continues past 45 minutes when observed defeats keep the hunt active', async () => {
    const run = huntFixture({ defeatCount: 12, defeatDelay: 4 * 60_000 });
    try {
        await collectBeads(run.ctx);
        expect(run.elapsed()).toBeGreaterThan(45 * 60_000);
    } finally {
        run.close();
    }
});

test('ends a stalled hunt with the exact missing bead', async () => {
    const run = huntFixture({ noTargets: true });
    try {
        await expect(collectBeads(run.ctx)).rejects.toThrow('No imp defeats or bead pickups for 5 minutes. Still missing Black bead.');
    } finally {
        run.close();
    }
});

test('stops after a death on approach', async () => {
    const run = huntFixture({ diesOnApproach: true });
    try {
        await expect(collectBeads(run.ctx)).rejects.toThrow('Cannot reach Imp: Stuck at (2996, 3340)');
        expect(run.attacks).toEqual([1]);
    } finally {
        run.close();
    }
});
