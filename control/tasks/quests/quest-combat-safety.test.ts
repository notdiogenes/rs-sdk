import { expect, test } from 'bun:test';
import { fightQuestNpc, QuestFightRetreated } from './quest-combat';
import type { QuestContext } from './shared';
import type { NearbyNpc } from '../../../sdk/types';

const general = { name: 'Troll General', hitpoints: 140, incomingHit: 38, meleeLevel: 35, minimumFood: 4 };
function fixture(hp: number, inCombat: boolean) {
    const target = { name: 'Troll General', id: 1115, index: 2, hp: 140 } as NearbyNpc;
    const player = { hp, maxHp: 99, lifeId: 1, isDead: false, combat: { inCombat } };
    const state = { player, nearbyNpcs: [target], combatEvents: [], tick: 100 };
    const calls = { eats: 0, attacks: 0, retreats: 0 };
    const hooks = { eat: () => ({ success: true, message: 'Ate Shark' }) };
    const ctx = {
        sdk: {
            getState: () => state, findInventoryItem: () => ({ name: 'Shark' }),
            waitForTicks: async () => { state.tick++; },
            getSkill: () => ({ baseLevel: 99 }),
        },
        bot: {
            eatFood: async () => { calls.eats++; return hooks.eat(); },
            attack: async () => { calls.attacks++; target.hp = 0; return { success: true, message: 'Attacked' }; },
        },
    } as unknown as QuestContext;
    const retreat = async () => { calls.retreats++; player.combat.inCombat = false; };
    return { target, player, calls, hooks, ctx, retreat };
}

test('an exposed General fight at 33 HP retreats before any food or attack wait', async () => {
    const f = fixture(33, true);
    await expect(fightQuestNpc(f.ctx, f.target, general, { style: 'melee' }, {
        urgentFood: true, retreat: f.retreat,
    })).rejects.toBeInstanceOf(QuestFightRetreated);
    expect(f.calls).toEqual({ eats: 0, attacks: 0, retreats: 1 });
});

test('a successful food receipt with HP below reserve triggers retreat without another eat', async () => {
    const f = fixture(90, true);
    f.hooks.eat = () => {
        f.player.hp = 60;
        return { success: true, message: 'Ate Shark' };
    };
    await expect(fightQuestNpc(f.ctx, f.target, general, { style: 'melee' }, {
        urgentFood: true, retreat: f.retreat,
    })).rejects.toBeInstanceOf(QuestFightRetreated);
    expect(f.calls).toEqual({ eats: 1, attacks: 0, retreats: 1 });
});

test('a healthy protected General fight can complete', async () => {
    const f = fixture(99, false);
    await fightQuestNpc(f.ctx, f.target, { ...general, incomingHit: 0 }, { style: 'melee' }, {
        urgentFood: true, retreat: f.retreat, protectedFromDamage: () => true,
    });
    expect(f.calls).toEqual({ eats: 0, attacks: 1, retreats: 0 });
});

test('protection depletion during a successful eat retreats immediately', async () => {
    const f = fixture(50, true);
    let protectedNow = true;
    f.hooks.eat = () => {
        protectedNow = false;
        f.player.hp = 70;
        return { success: true, message: 'Ate Shark' };
    };
    await expect(fightQuestNpc(f.ctx, f.target, { ...general, incomingHit: 0 }, { style: 'melee' }, {
        urgentFood: true, retreat: f.retreat, protectedFromDamage: () => protectedNow,
    })).rejects.toBeInstanceOf(QuestFightRetreated);
    expect(f.calls).toEqual({ eats: 1, attacks: 0, retreats: 1 });
});

for (const mode of ['surrender', 'no damage', 'constant damage', 'lost protection'] as const) {
    test('shared fight progress and hard bounds with ' + mode, async () => {
        const f = fixture(99, true);
        const state = f.ctx.sdk.getState()!;
        let elapsed = 0;
        Object.assign(f.ctx.bot, { attack: async () => {
            f.calls.attacks++;
            return { success: true, message: 'Re-engaged' };
        } });
        Object.assign(f.ctx.sdk, { waitForTicks: async () => {
            elapsed++;
            state.tick++;
            if (mode !== 'no damage') f.target.hp = 140 - elapsed;
            f.target.distance = elapsed === 4 ? 7 : 1;
        } });
        const fight = fightQuestNpc(f.ctx, f.target, general, { style: 'melee' }, {
            maxAttempts: 4, extendOnDamage: true, reengageDistance: 3, retreat: f.retreat,
            won: () => mode === 'surrender' && elapsed === 6,
            protectedFromDamage: () => mode !== 'lost protection' || elapsed < 5,
        });
        if (mode === 'surrender') {
            await fight;
            expect(elapsed).toBe(6);
            expect(f.calls.attacks).toBe(2);
            expect(f.calls.retreats).toBe(0);
        } else {
            await expect(fight).rejects.toBeInstanceOf(QuestFightRetreated);
            expect(elapsed).toBe(mode === 'no damage' ? 4 : mode === 'lost protection' ? 5 : 8);
            expect(f.calls.retreats).toBe(1);
        }
    });
}
