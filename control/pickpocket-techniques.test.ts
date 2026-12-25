import { expect, test } from 'bun:test';
import type { ScriptContext } from '../sdk/runner';
import type { BotWorldState } from '../sdk/types';
import { activityOptionsFor, parseActivityOptions } from './dashboard-task-catalog';
import { taskEnvironment } from './dashboard-task-policy';
import { pocketOptions, pocketCooldown } from './tasks/pickpocket-timing';
import { pocketFormation } from './tasks/pickpocket-position';
import { alchDuringStun, stockPocketYews } from './tasks/pickpocket-alchemy';

test('Fleet Desk opts into positioning and alchemy independently across repeatable targets', () => {
    for (const task of ['pickpocket-men', 'pickpocket-guards', 'pickpocket-paladins', 'pickpocket-knights',
        'pickpocket-heroes', 'train-hp-pickpocket'] as const) {
        for (const stunAlchemy of [true, false]) for (const coordinatePockets of [true, false]) {
            const selected = parseActivityOptions(task, { stunAlchemy, coordinatePockets });
            const env = taskEnvironment(undefined, undefined, selected);
            expect(pocketOptions(env)).toEqual({ stunAlchemy, coordinatePockets });
        }
    }
    expect(pocketOptions(taskEnvironment())).toEqual({ stunAlchemy: false, coordinatePockets: false });
    expect(activityOptionsFor('fish-sharks-guild-cook', { stunAlchemy: true })).toBeUndefined();
});

test('failure ticks account for elapsed recovery and the extra two Hero ticks', () => {
    const r = { success: false, reason: 'stunned', message: 'fail', failureTick: 8 } as const;
    expect(pocketCooldown(r, 'Hero', 8)).toBe(11);
    expect(pocketCooldown(r, 'Man', 8)).toBe(9);
    expect(pocketCooldown(r, 'Paladin', 11)).toBe(6);
    expect(pocketCooldown(r, 'Knight of Ardougne', 20)).toBe(0);
});

function pocketFixture() {
    const npc = { id: 21, index: 10, name: 'Hero', distance: 1, x: 2642, z: 3297 };
    const state = {
        player: { name: 'Beta', worldX: 2642, worldZ: 3298, level: 0, lifeId: 7, hp: 90 },
        nearbyPlayers: [{ name: 'Alpha', x: 2642, z: 3298, animId: 881 }], nearbyNpcs: [npc],
        tick: 20, inGame: true, gameMessages: [{ type: 0, sender: '', tick: 22, text: "You've been stunned!" }],
        inventory: [{ id: 66, slot: 0, count: 1 }, { id: 855, slot: 1, count: 1 }, { id: 561, slot: 2, count: 1 }],
        bank: { items: [] }, equipment: [{ id: 1387 }],
    } as unknown as BotWorldState;
    const walks: number[][] = [], spells: number[][] = [];
    const magic = { level: 55, experience: 100 };
    const ctx = { sdk: {
        getState: () => state, getInventory: () => state.inventory, getEquipment: () => state.equipment,
        getSkill: () => magic,
        waitForTicks: async (n: number) => { state.tick += n; },
        canRouteToTile: async (_: number, x: number, z: number, tx: number) => tx !== x + 1,
        sendWalk: async (x: number, z: number) => { walks.push([x, z]); return { success: true }; },
        sendSpellOnItem: async (slot: number, spell: number) => {
            spells.push([slot, spell, state.tick]);
            state.inventory = state.inventory.filter(item => ![855, 561].includes(item.id));
            state.inventory.push({ id: 995, slot: 2, count: 768 } as any);
            magic.experience += 65;
            return { success: true };
        },
    } } as unknown as ScriptContext;
    return { ctx, state, walks, spells, magic, npc: state.nearbyNpcs[0]! };
}

test('stacked players spread to a walkable free side, then fall back to picking if stuck', async () => {
    const f = pocketFixture();
    const move = pocketFormation(f.ctx);
    for (let i = 0; i < 3; i++) expect(await move(f.npc)).toBeTrue();
    expect(f.walks[0]).toEqual([2642, 3296]);
    expect(await move(f.npc)).toBeFalse();
    f.state.nearbyPlayers = [];
    expect(await move(f.npc)).toBeFalse();
    expect(f.walks).toHaveLength(3);
});

test('avoid moving a solo picker or a player already covering a side', async () => {
    const f = pocketFixture();
    const move = pocketFormation(f.ctx);
    f.state.nearbyPlayers[0]!.animId = -1;
    expect(await move(f.npc)).toBeFalse();
    Object.assign(f.state.nearbyPlayers[0]!, { animId: 881, x: 2641, z: 3297 });
    expect(await move(f.npc)).toBeFalse();
    expect(f.walks).toHaveLength(0);
});

test('cast once on a strung yew at the verified stun and finish inside the original delay', async () => {
    const f = pocketFixture();
    await alchDuringStun(f.ctx, 20, 29, 33);
    expect(f.spells).toEqual([[1, 1178, 23]]);
    expect(f.state.tick).toBe(27);
    expect(f.state.inventory.map(i => i.id)).toEqual([66, 995]);
});

test.each(['low hp', 'bank', 'late', 'missing stun', 'wrong bow', 'no fire', 'level', 'checkpoint', 'death'])(
    'skip optional cast on %s', async why => {
        const f = pocketFixture();
        if (why === 'bank') f.state.bank.isOpen = true;
        if (why === 'late') f.state.tick = 25;
        if (why === 'missing stun') f.state.gameMessages = [];
        if (why === 'wrong bow') f.state.inventory[1]!.id = 856;
        if (why === 'no fire') f.state.equipment = [];
        if (why === 'level') f.magic.level = 54;
        if (why === 'low hp') f.state.player!.hp = 33;
        if (why === 'death') f.ctx.sdk.waitForTicks = async () => {
            f.state.player!.lifeId++;
            f.state.tick = 23;
            return f.state;
        };
        const checkpoint = Object.assign(async () => {}, { isRequested: () => why === 'checkpoint' });
        await alchDuringStun(f.ctx, 20, 29, 33, checkpoint);
        expect(f.spells).toEqual([]);
    });

test('bank supplies use whole casts, credit held runes, and leave food intact', async () => {
    const f = pocketFixture();
    f.state.equipment = [];
    f.state.bank.isOpen = true;
    f.state.inventory = [{ id: 385, count: 1 }, { id: 561, count: 1 }] as typeof f.state.inventory;
    f.state.bank.items = [{ id: 855, count: 12 }, { id: 561, count: 10 }, { id: 554, count: 14 }] as typeof f.state.bank.items;
    const pulls: number[][] = [];
    f.ctx.bot = { withdrawItem: async (item: {id: number}, amount: number) => {
        pulls.push([item.id, amount]);
        f.state.inventory.push({ id: item.id, count: amount } as typeof f.state.inventory[number]);
        f.state.bank.items.find(i => i.id === item.id)!.count -= amount;
    } } as unknown as ScriptContext['bot'];
    await stockPocketYews(f.ctx);
    expect(pulls).toEqual([[561, 1], [554, 10], [855, 2]]);
    expect(f.state.inventory[0]?.id).toBe(385);
    await stockPocketYews(f.ctx);
    expect(pulls.length).toBe(3);
});
