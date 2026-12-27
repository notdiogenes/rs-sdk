import { expect, test } from 'bun:test';
import { executionContext, type ExecutionContext } from '../../sdk/execution-context';
import { hasPendingCombatFood } from './combat-food';
import type { ScriptContext } from '../../sdk/runner';
import type { BotWorldState, InventoryItem } from '../../sdk/types';
import { cowCombatActive, observeCowRound, trainCows } from './train-cows';

function fixture(mode: 'normal' | 'stale' | 'timeout' | 'resume' | 'refresh' | 'death') {
    const npc = { kind: 'npc', id: 81, index: 2890, name: 'Cow', inCombat: false, hp: 8 as number | null, maxHp: 8,
        x: 3254, z: 3263, distance: 2, reachable: true, lastCombatTick: null as number | null,
        optionsWithIndex: [{ text: 'Attack', opIndex: 2 }] };
    const bone = { id: 526, name: 'Bones', count: 1, x: 3254, z: 3263, distance: 2, reachable: true };
    const prayer = { name: 'Prayer', baseLevel: 42, experience: 45000, level: 42 };
    const skills = ['Attack', 'Strength', 'Defence', 'Hitpoints'].map(name => ({ name, baseLevel: 99, experience: 200000, level: 99 }));
    const state = {
        inGame: true, tick: 100, revision: 100,
        player: { lifeId: 1, isDead: false, hp: 99, maxHp: 99, level: 0, worldX: 3253, worldZ: 3261,
            combat: { inCombat: false, targetType: 'npc', targetIndex: npc.index } },
        nearbyNpcs: [npc], groundItems: [] as (typeof bone)[], inventory: [] as InventoryItem[], equipment: [],
        skills: [...skills, prayer], combatEvents: [], modalInterface: -1,
        combatStyle: { currentStyle: 0, styles: [{ index: 0, type: 'Accurate', trainsSkills: ['Attack'] }] },
    };
    const calls = { attack: 0, pickup: 0, bury: 0, timeout: 0, respawns: 0 };
    function kill() {
        state.tick += 3;
        npc.hp = 0;
        skills[0]!.experience += 8;
        state.groundItems.push(bone);
        state.player.combat.inCombat = mode !== 'normal';
    }
    if (mode === 'resume') {
        kill();
        state.nearbyNpcs = [];
    }
    const sdk = {
        getState: () => state,
        waitForReady: async () => {},
        getSkill: (name: string) => { const found = state.skills.find(skill => skill.name === name); return found && { ...found }; },
        getInventory: () => state.inventory,
        getGroundItems: () => state.groundItems,
        findInventoryItem: (re: RegExp) => state.inventory.find(i => re.test(i.name)),
        waitForTicks: async () => { state.tick++; return state; },
        waitForCondition: async (predicate: (s: unknown) => boolean) => {
            if (!predicate(state) && state.player.isDead) {
                state.player.lifeId++;
                state.player.hp = 99;
                state.player.isDead = false;
                state.player.combat.inCombat = false;
                calls.respawns++;
            }
            if (!predicate(state) && state.player.combat.inCombat && npc.hp !== 0) {
                if (mode === 'death' && calls.respawns === 0) {
                    state.player.hp = 0;
                    state.player.isDead = true;
                    return state;
                }
                if ((mode === 'timeout' || mode === 'refresh') && calls.timeout++ === 0) {
                    state.tick += 15;
                    if (mode === 'timeout') npc.lastCombatTick = state.tick;
                    throw new Error('waitForCondition timed out');
                }
                kill();
            }
            if (!predicate(state)) throw new Error('waitForCondition timed out');
            return state;
        },
        sendPickup: async () => {
            calls.pickup++;
            expect(npc.hp).toBe(0);
            state.groundItems.length = 0;
            state.inventory.push({ ...bone, slot: 0, optionsWithIndex: [{ text: 'Bury', opIndex: 1 }] });
            return { success: true };
        },
        sendUseItem: async () => {
            calls.bury++;
            state.inventory.length = 0;
            prayer.experience += 5;
            prayer.baseLevel = 43;
            return { success: true };
        },
    };
    const bot = {
        dismissBlockingUI: async () => {},
        attack: async () => {
            calls.attack++;
            state.player.combat.inCombat = true;
            return { success: true, message: 'Attacking Cow' };
        },
    };
    return { ctx: { sdk, bot } as unknown as ScriptContext, state, npc, prayer, calls };
}

for (const [mode, attacks] of [['normal', 1], ['stale', 1], ['timeout', 1], ['resume', 0], ['refresh', 2], ['death', 2]] as const) {
    test('Prayer cow trainer collects and buries bones: ' + mode, async () => {
        const f = fixture(mode);
        await trainCows(f.ctx, undefined, undefined, 43);
        expect(f.calls.attack).toBe(attacks);
        expect(f.calls.pickup).toBe(1);
        expect(f.calls.bury).toBe(1);
        expect(f.prayer.baseLevel).toBe(43);
        expect(f.calls.respawns).toBe(mode === 'death' ? 1 : 0);
    });
}

test('live unknown-HP NPC and player target still block loot', () => {
    const f = fixture('normal');
    f.state.player.combat.inCombat = true;
    const state = f.state as unknown as BotWorldState;
    f.npc.hp = null;
    expect(cowCombatActive(state)).toBe(true);
    f.state.nearbyNpcs = [];
    expect(cowCombatActive(state)).toBe(false);
    f.state.player.combat.targetType = 'player';
    expect(cowCombatActive(state)).toBe(true);
});

test('observation preserves cancellation/other errors', async () => {
    const f = fixture('normal');
    const sdk = Object.assign(f.ctx.sdk, { waitForCondition: async () => { throw new Error('connection closed'); } });
    await expect(observeCowRound(sdk, 1)).rejects.toThrow('connection closed');
});

function scout() {
    const f = fixture('normal');
    const attempts: { index: number; tick: number }[] = [];
    const alternate = { ...f.npc, index: f.npc.index + 1, distance: 3 };
    Object.assign(f.ctx.sdk, {
        getStateAge: () => 0,
        waitForTicks: async (ticks: number) => { f.state.tick += ticks; },
    });
    Object.assign(f.ctx.bot, {
        attack: async (npc: typeof f.npc) => {
            attempts.push({ index: npc.index, tick: f.state.tick });
            if (attempts.length === 2) f.prayer.baseLevel = 43;
            return { success: true, message: 'Already fighting Cow' };
        },
    });
    return { ...f, alternate, attempts };
}

test('an unconfirmed zero-XP engagement cannot immediately select the same cow', async () => {
    const f = scout();
    await trainCows(f.ctx, undefined, undefined, 43);
    expect(f.attempts).toHaveLength(2);
    expect(f.attempts[1]!.tick - f.attempts[0]!.tick).toBeGreaterThanOrEqual(8);
});

test('skip a busy cow and move on from a failed round to a free cow', async () => {
    const f = scout();
    f.state.nearbyNpcs.push(f.alternate, { ...f.npc, index: 500, distance: 1, inCombat: true });
    await trainCows(f.ctx, undefined, undefined, 43);
    expect(f.attempts.map(a => a.index)).toEqual([f.npc.index, f.alternate.index]);
});

function tenant(npcClaims: Map<string, AbortSignal>, env: Record<string, string> = {}) {
    const controller = new AbortController();
    const scope: ExecutionContext = {
        signal: controller.signal,
        fleet: { env: { SERVER: 'world-a', ...env }, npcClaims, send: () => true, subscribe: () => () => {} },
    };
    return { controller, run: <T>(fn: () => T) => executionContext.run(scope, fn) };
}

test('concurrent trainers reserve only their own world and release on abort, error and completion', async () => {
    const claims = new Map<string, AbortSignal>();
    const a = tenant(claims);
    const first = scout();
    const started = Promise.withResolvers<void>();
    const attack = Promise.withResolvers<never>();
    Object.assign(first.ctx.bot, { attack: () => { started.resolve(); return attack.promise; } });
    const pending = a.run(() => trainCows(first.ctx, undefined, undefined, 43));
    await started.promise;
    async function select(env?: Record<string, string>) {
        const f = scout();
        f.state.nearbyNpcs.push(f.alternate);
        await tenant(claims, env).run(() => trainCows(f.ctx, () => {
            if (f.attempts.length) f.prayer.baseLevel = 43;
            return Promise.resolve();
        }, undefined, 43));
        return f.attempts[0]!.index;
    }
    expect(await select()).toBe(first.alternate.index);
    expect(await select({ SERVER: 'world-b' })).toBe(first.npc.index);
    expect(claims.size).toBe(1);
    a.controller.abort();
    expect(claims.size).toBe(0);
    attack.reject(new Error('disconnected'));
    await expect(pending).rejects.toThrow('disconnected');
    expect(await select()).toBe(first.npc.index);
    const broken = scout();
    Object.assign(broken.ctx.bot, { attack: async () => { throw new Error('failed attack'); } });
    await expect(tenant(claims).run(() => trainCows(broken.ctx, undefined, undefined, 43))).rejects.toThrow('failed attack');
    expect(claims.size).toBe(0);
});

test('one pinned module honors per-account goals, planned focus and food reserves', async () => {
    const claims = new Map<string, AbortSignal>();
    const a = tenant(claims, { RS_PLANNED: '1', RS_ACTIVITY_SKILL: 'Strength', RS_ACTIVITY_PENDING_FOOD_RESERVE: '25' });
    const b = tenant(claims, { RS_PLANNED: '1', RS_ACTIVITY_MELEE_GOAL: JSON.stringify({ type: 'melee-levels', levels: { Attack: 99 } }) });
    const active = scout();
    active.state.combatStyle.styles.push({ index: 1, type: 'Aggressive', trainsSkills: ['Strength'] });
    Object.assign(active.ctx.sdk, { sendSetCombatStyle: async (index: number) => {
        active.state.combatStyle.currentStyle = index;
        return { success: true };
    } });
    const finished = scout();
    await Promise.all([
        a.run(async () => {
            await expect(trainCows(active.ctx, async () => { throw new Error('checkpoint'); })).rejects.toThrow('checkpoint');
            expect(active.state.combatStyle.currentStyle).toBe(1);
            expect(hasPendingCombatFood()).toBe(true);
        }),
        b.run(async () => {
            await trainCows(finished.ctx);
            expect(finished.attempts).toEqual([]);
            expect(hasPendingCombatFood()).toBe(false);
        }),
    ]);
});

test('cooldown without a target preserves recent damage but expires', () => {
    const state = fixture('normal').state as unknown as BotWorldState;
    Object.assign(state.player!.combat, { inCombat: true, targetType: 'none', targetIndex: -1, lastDamageTick: 5 });
    state.tick = 13;
    expect(cowCombatActive(state)).toBe(true);
    state.tick++;
    expect(cowCombatActive(state)).toBe(false);
    state.player!.combat.lastDamageTick = -1;
    expect(cowCombatActive(state)).toBe(false);
});
