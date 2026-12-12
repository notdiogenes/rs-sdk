import { expect, spyOn, test } from 'bun:test';
import * as trace from '../../../sdk/audit-trace';
import { executionContext } from '../../../sdk/execution-context';
import { readResumedHeroesJournal, runHeroesIceRoute } from './heroes-quest';
import { continueHeroesIceGloves } from './heroes-quest-gloves';
import { protectHeroesCavernResume, traverseHeroesIceLair } from './heroes-quest/ice-lair';
import type { QuestContext } from './shared';

const row = (id: number, slot: number) => ({ slot, id, count: 1, name: 'Item ' + id });
const ok = { success: true, message: 'ok' };
const page = '1) An Entranan firebird feather. I should check where I can find an Entrana firebird.';
const found = 'I obtained ice gloves from the Ice Queen within White Wolf Mountain.';
const reverse = [[2859, 9919, 1755], [2857, 3517, 1759], [2827, 9910, 1755],
    [2824, 3507, 1759], [2848, 9913, 1755], [2838, 3517, 2634]];

function fixture() {
    const pack = [1265, 379, 333, 329, 2140, 1893, 1895, 2142, 361, 1579, 2149];
    const equipment: ReturnType<typeof row>[] = [];
    const player = { worldX: 2866, worldZ: 9954, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false,
        animId: -1, combat: { inCombat: false, targetIndex: -1, targetType: 'none' } };
    const npc = { index: 72, id: 795, x: 2866, z: 9957, tileX: 2866, tileZ: 9956, distance: 2,
        reachable: true, hp: 104, inCombat: false, optionsWithIndex: [{ opIndex: 2, text: 'Attack' }] };
    const drop = { id: 1580, x: 2866, z: 9956, distance: 2, reachable: true, count: 1 };
    const actions: number[][] = [], attacks: number[] = [], pickups: number[] = [];
    const data = { tick: 1, maxTicks: 250, prayer: 43, prayerLevel: 43, active: true, visible: true, spawned: false, seq: 0, message: '', dialog: false,
        hit: false, ack: true, claimed: 0, scans: 0, age: 0, journal: 'in-progress', qp: 55, result: found,
        attacked: () => {}, advance: () => {}, scan: () => {}, take: () => pack.push(drop.id), ladder: () => {} };
    const state = () => ({ tick: data.tick, player: { ...player }, inGame: true,
        prayers: { prayerLevel: data.prayerLevel, prayerPoints: data.prayer, activePrayers: [...Array(14).fill(false), data.active] },
        inventory: pack.map(row), equipment: [...equipment], nearbyNpcs: data.visible ? [{ ...npc }] : [],
        dialog: { isOpen: data.dialog }, modalInterface: -1, questPoints: data.qp, questJournal: { 7363: data.journal },
        skills: [{ name: 'Mining', level: 50, baseLevel: 50 }],
        openQuestJournal: { title: "Heroes' Quest", text: pack.includes(1580) || equipment.some(i => i.id === 1580) ? data.result : page },
        gameMessages: data.message ? [{ type: 0, sender: '', text: data.message, tick: data.tick }] : [],
        combatEvents: data.hit ? [{ type: 'damage_dealt', tick: data.tick, sourceType: 'player', targetType: 'npc',
            targetIndex: npc.index, damage: 6 }] : [] });
    function kill(index = npc.index) {
        data.message = '[rs-sdk-combat-v1]' + JSON.stringify([
            ++data.seq, data.tick, 'kill', 'npc', index, 795, 'Ice Queen', 2866, 9956, 0, 104,
        ]);
        data.visible = false;
        data.spawned = true;
    }
    data.attacked = () => kill();
    const listeners = new Set<(s: ReturnType<typeof state>) => void>();
    function advance() {
        if (++data.tick > data.maxTicks) throw new Error('Unexpected extra observation');
        data.advance();
        for (const notify of [...listeners]) notify(state());
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getInventory: () => pack.map(row), isBankOpen: () => false,
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                listeners.add(notify);
                queueMicrotask(advance);
                return () => listeners.delete(notify);
            },
            waitForTicks: async (n: number) => { for (let i = 0; i < n; i++) advance(); },
            sendClickComponent: async () => { advance(); return ok; },
            waitForCondition: async (cond: (s: ReturnType<typeof state>) => boolean) => {
                if (!cond(state())) throw new Error('Unexpected condition');
                return state();
            },
            sendInteractNpc: async (index: number, op: number) => {
                if (index !== npc.index || op !== 2) throw new Error('Wrong Queen packet');
                attacks.push(data.tick);
                data.attacked();
                return { ...ok, success: data.ack };
            },
            scanGroundItems: async () => {
                data.scans++;
                data.scan();
                return data.spawned ? [drop] : [];
            },
            scanNearbyLocs: async () => {
                const { worldX: x, worldZ: z } = player;
                if (x === 2925) return [{ id: 410, x: 2925, z: 3483, level: 0, reachable: true,
                    optionsWithIndex: [{ opIndex: 1, text: 'Pray-at' }] }];
                if ((x === 2840 || x === 2837) && z === 3517) return [{ id: 2634, x: 2838, z, level: 0,
                    optionsWithIndex: [{ text: 'Mine', opIndex: 2 }] }];
                data.ladder();
                return [{ id: z > 6400 ? 1755 : 1759, x: x - 1, z, level: 0, reachable: true,
                    optionsWithIndex: [{ opIndex: 1, text: z > 6400 ? 'Climb-up' : 'Climb-down' }] }];
            },
            sendInteractLoc: async (x: number, z: number, id: number) => {
                actions.push([x, z, id]);
                if (id === 2634) {
                    const west = player.worldX === 2840;
                    player.worldX = west ? 2837 : 2840;
                    player.worldZ = west ? 3518 : 3516;
                } else player.worldZ += id === 1755 ? -6400 : 6400;
                advance();
                return ok;
            },
        },
        bot: {
            pickupItem: async (item: typeof drop) => {
                expect(item).toEqual(drop);
                pickups.push(data.tick);
                data.spawned = false;
                data.take();
                return { ...ok, success: data.ack };
            },
            activatePrayer: async () => { data.active = true; return ok; },
            deactivatePrayer: async () => { data.active = false; return ok; },
            deactivateAllPrayers: async () => { data.active = false; return ok; },
            closeInterface: async () => { data.dialog = false; advance(); return ok; },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                player.worldX = x;
                player.worldZ = z;
                return ok;
            },
            interactLoc: async () => { data.prayer = data.prayerLevel; return ok; },
            walkTo: async (x: number, z: number) => {
                player.worldX = x;
                player.worldZ = z;
                advance();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, player, data, kill, listeners, actions, attacks, pickups, equipment, npc, drop, pack };
}

test('a 43 Prayer cavern resume stays protected through interrupted journal reads and the Queen approach', async () => {
    const f = fixture();
    f.data.active = false;
    f.player.combat.inCombat = true;
    let toggles = 0, reads = 0;
    const activate = f.ctx.bot.activatePrayer;
    f.ctx.bot.activatePrayer = async prayer => { toggles++; return activate(prayer); };
    const wait = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
    f.ctx.sdk.waitForCondition = async (...args) => {
        expect(f.data.active).toBe(true);
        if (++reads <= 2) {
            await f.ctx.sdk.waitForTicks(17);
            f.data.prayer -= 3;
            throw new Error('waitForCondition timed out');
        }
        return wait(...args);
    };
    await protectHeroesCavernResume(f.ctx, f.player.lifeId);
    expect(await readResumedHeroesJournal(f.ctx)).toBe(page);
    expect(await traverseHeroesIceLair(f.ctx)).toMatchObject({ protected: true, prayer: 37, meals: 8 });
    expect(toggles).toBe(1);
    expect(reads).toBe(3);
    expect(f.listeners.size).toBe(0);
    expect(f.actions).toHaveLength(0);
    expect(f.attacks).toHaveLength(0);
});

test('the resume guard ignores calm players, other tunnels, unusable kits and inactive quests', async () => {
    for (const fault of ['calm', 'other-tunnel', 'surface', 'plane', 'depleted', 'active', 'lost', 'full', 'held', 'journal', 'life']) {
        const f = fixture();
        f.player.combat.inCombat = fault !== 'calm';
        f.data.active = fault === 'active';
        if (fault === 'other-tunnel') Object.assign(f.player, { worldX: 2891, worldZ: 9941 });
        if (fault === 'surface') Object.assign(f.player, { worldX: 2840, worldZ: 3517 });
        if (fault === 'plane') f.player.level++;
        if (fault === 'depleted') f.data.prayer = 0;
        if (fault === 'lost') f.pack.shift();
        if (fault === 'full') while (f.pack.length < 28) f.pack.push(1925);
        if (fault === 'held') f.pack.push(1580);
        if (fault === 'journal') f.data.journal = 'complete';
        if (fault === 'life') f.player.lifeId++;
        f.ctx.bot.activatePrayer = async () => { throw new Error('Unexpected toggle for ' + fault); };
        await protectHeroesCavernResume(f.ctx, 1);
        expect(f.actions).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    }
});

test('a cavern resume verifies actual protection and the same active quest after the toggle', async () => {
    for (const fault of ['unchanged', 'life', 'journal', 'points']) {
        const f = fixture();
        f.player.worldZ--;
        f.player.combat.inCombat = true;
        f.data.active = false;
        f.ctx.bot.activatePrayer = async () => {
            f.data.active = fault !== 'unchanged';
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'journal') f.data.journal = 'complete';
            if (fault === 'points') f.data.qp++;
            return ok;
        };
        await expect(protectHeroesCavernResume(f.ctx, 1)).rejects.toThrow();
        expect(f.actions).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    }
});

test('a new life on the mainland without gloves repeats the Queen route and respects the ice-gloves stop', async () => {
    const f = fixture();
    Object.assign(f.player, { lifeId: 2, worldX: 3221, worldZ: 3218 });
    f.data.active = false;
    expect(await runHeroesIceRoute(f.ctx, page, 'ice-gloves')).toMatchObject({
        source: 'queen', next: 'entrana', itemId: 1580, lifeId: 2, position: { x: 2837, z: 3518, level: 0 },
    });
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toHaveLength(1);
    expect(f.actions.slice(-6)).toEqual(reverse);
    expect(f.listeners.size).toBe(0);
});

test('late combat retries only the west glove page and preserves the credited pickup and all return crossings', async () => {
    for (const fault of ['combat', 'life', 'quest', 'points', 'idle']) {
        const f = fixture();
        const wait = f.ctx.sdk.waitForCondition.bind(f.ctx.sdk);
        let reads = 0;
        f.ctx.sdk.waitForCondition = async (...args) => {
            expect([f.player.worldX, f.player.worldZ]).toEqual([2837, 3518]);
            expect(f.pack).toContain(1580);
            if (++reads <= 2) {
                f.player.combat.inCombat = fault !== 'idle';
                await f.ctx.sdk.waitForTicks(17);
                if (fault === 'life') f.player.lifeId++;
                if (fault === 'quest') f.data.journal = 'complete';
                if (fault === 'points') f.data.qp++;
                throw new Error('waitForCondition timed out');
            }
            return wait(...args);
        };
        const result = continueHeroesIceGloves(f.ctx);
        if (fault === 'combat') {
            expect(await result).toMatchObject({ next: 'entrana', count: 1, page: found });
            expect(reads).toBe(3);
        } else {
            await expect(result).rejects.toThrow('waitForCondition timed out');
            expect(reads).toBe(1);
        }
        expect(f.attacks).toHaveLength(1);
        expect(f.pickups).toHaveLength(1);
        expect(f.actions).toEqual(reverse);
        expect(f.listeners.size).toBe(0);
    }
});

test('lost attack and pickup acknowledgements still require a credited drop, five reverse landings, west slide and journal', async () => {
    const f = fixture();
    f.data.ack = false;
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ source: 'queen', next: 'entrana', itemId: 1580,
        position: { x: 2837, z: 3518, level: 0 }, meals: 8, page: found });
    expect(f.actions).toEqual(reverse);
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});

test('a positive hit followed by observed zero HP permits a matching tile without server messages', async () => {
    const f = fixture();
    f.data.attacked = () => { f.data.hit = true; f.npc.hp = 0; f.data.spawned = true; };
    await continueHeroesIceGloves(f.ctx);
    expect(f.pickups[0]).toBeGreaterThanOrEqual(f.attacks[0]! + 5);
    expect(f.listeners.size).toBe(0);
});

test('hold through a disputed spawn and retry a no-effect attack only after a fresh observation', async () => {
    const f = fixture();
    f.npc.inCombat = true;
    f.data.advance = () => { if (f.data.tick === 6) f.npc.inCombat = false; };
    f.data.attacked = () => { if (f.attacks.length === 2) f.kill(); };
    await continueHeroesIceGloves(f.ctx);
    expect(f.attacks[0]).toBe(6);
    expect(f.attacks[1]).toBeGreaterThanOrEqual(12);
    expect(f.pickups).toHaveLength(1);
});

for (const interrupted of [false, true]) {
    test(`an inconclusive pickup followed by a late inventory gain is credited once (dialogue ${interrupted})`, async () => {
        const f = fixture();
        f.data.take = () => { f.data.ack = false; return 0; };
        f.data.advance = () => {
            if (!f.pickups.length || f.pack.includes(1580)) return;
            if (interrupted && f.data.tick === f.pickups[0]! + 1) f.data.dialog = true;
            else f.pack.push(1580);
        };
        const log = spyOn(trace, 'auditEvent');
        try {
            expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana' });
            expect(log.mock.calls.find(([, name]) => name === 'heroes-ice-queen-attack')?.[2])
                .toMatchObject({ success: true, index: f.npc.index });
            const gains = log.mock.calls.filter(([, name, data]) =>
                name === 'heroes-ice-gloves-pickup' && (data as { after?: number }).after === 1);
            expect(gains).toHaveLength(1);
            expect(gains[0]![2]).toMatchObject({ success: false, delayed: true, scanTick: f.pickups[0],
                index: f.npc.index, x: f.drop.x, z: f.drop.z, itemId: 1580, before: 0 });
            expect(log.mock.calls.filter(([, name]) => name === 'heroes-ice-gloves-received')).toHaveLength(1);
            expect(f.pickups).toHaveLength(1);
            expect(f.actions).toEqual(reverse);
            expect(f.listeners.size).toBe(0);
        } finally {
            log.mockRestore();
        }
    });
}

test('a delayed double gain cannot authorize a return', async () => {
    const f = fixture();
    f.data.take = () => 0;
    f.data.advance = () => {
        if (f.pickups.length && !f.pack.includes(1580)) f.pack.push(1580, 1580);
    };
    await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow('Unexpected ice glove balance after pickup.');
    expect(f.pickups).toHaveLength(1);
    expect(f.actions).toHaveLength(0);
    expect(f.listeners.size).toBe(0);
});

test('missing pickup requires another Queen and a fresh drop before the return', async () => {
    const f = fixture();
    f.data.take = () => f.pickups.length === 2 ? f.pack.push(1580) : 0;
    f.data.advance = () => { if (f.data.tick === 12) f.data.visible = true; };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ source: 'queen' });
    expect(f.pickups).toHaveLength(2);
    expect(f.attacks).toHaveLength(2);
    expect(f.actions).toEqual(reverse);
});

test('losing a pair at the first ladder retraces the mountain, rebuilds and verifies a second pickup', async () => {
    const f = fixture();
    f.data.ladder = () => {
        if (f.actions.length === 0 && f.pack.includes(1580)) {
            f.pack.splice(f.pack.indexOf(1580), 1);
            f.data.visible = true;
        }
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ source: 'queen-again', next: 'entrana' });
    expect(f.pickups).toHaveLength(2);
    expect(f.attacks).toHaveLength(2);
    expect(f.actions.slice(0, 6)).toEqual(reverse);
    expect(f.actions.slice(-6)).toEqual(reverse);
});

test('an engaged Queen through forty hitless ticks only gets a second attack after resupply', async () => {
    const f = fixture();
    f.data.prayer = 8;
    f.data.attacked = () => {
        if (f.attacks.length === 1)
            Object.assign(f.player.combat, { inCombat: true, targetType: 'npc', targetIndex: f.npc.index });
        else f.kill();
    };
    f.data.advance = () => {
        if (!f.player.combat.inCombat || (f.data.tick - f.attacks[0]!) % 5) return;
        if (--f.data.prayer === 0) {
            f.data.active = false;
            f.player.combat.inCombat = false;
        }
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', prayer: 43 });
    expect(f.attacks).toHaveLength(2);
    expect(f.attacks[1]).toBeGreaterThan(f.attacks[0]! + 40);
    expect(f.pickups).toHaveLength(1);
    expect(f.actions.slice(0, 6)).toEqual(reverse);
    expect(f.actions.slice(-6)).toEqual(reverse);
    expect(f.listeners.size).toBe(0);
});

test('only repeated minimum-Prayer exhaustion equips the robes and rechecks the kit before a protected third visit', async () => {
    for (const level of [43, 99]) {
        const f = fixture();
        f.data.prayerLevel = f.data.prayer = level;
        f.pack.push(544, 542);
        const worn: number[] = [];
        f.ctx.bot.equipItem = async item => {
            if (typeof item === 'string' || item instanceof RegExp) throw new Error('Need an exact robe.');
            expect(f.attacks).toHaveLength(2);
            expect(f.player.worldX).toBe(2837);
            expect(f.data.prayer).toBe(43);
            worn.push(item.id);
            f.pack.splice(item.slot, 1);
            f.equipment.push(row(item.id, item.id === 544 ? 4 : 7));
            return ok;
        };
        f.data.attacked = () => {
            expect(f.data.active).toBe(true);
            expect(f.data.prayer).toBe(level);
            if (f.attacks.length < 3) {
                expect(worn).toHaveLength(0);
                f.data.active = false;
                f.data.prayer = f.attacks.length === 1 ? 0 : 1;
            } else {
                expect(worn).toEqual(level === 43 ? [544, 542] : []);
                f.kill();
            }
        };
        expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', meals: 8, count: 1 });
        expect(f.attacks).toHaveLength(3);
        expect(f.pickups).toHaveLength(1);
        expect(f.listeners.size).toBe(0);
    }
});

test('require two depleted fights in both robes before equipping a Holy symbol for an unarmed return', async () => {
    for (const mode of ['rebuild', 'already-robed', 'occupied', 'armed', 'partial', 'high']) {
        const f = fixture();
        f.data.maxTicks = 500;
        if (mode === 'high') f.data.prayerLevel = f.data.prayer = 99;
        if (mode === 'rebuild') f.pack.push(544, 542);
        else f.equipment.push(row(544,4), row(mode === 'partial' ? 1077 : 542,7));
        if (mode === 'occupied') f.equipment.push(row(1704,2));
        if (mode === 'armed') f.equipment.push(row(1265,3));
        f.pack.push(1718);
        const wear: number[][] = [];
        f.ctx.bot.equipItem = async item => {
            if (typeof item === 'string' || item instanceof RegExp) throw new Error('Expected an exact item.');
            expect(f.data.prayer).toBe(43);
            expect([f.player.worldX,f.player.worldZ]).toEqual([2837,3517]);
            wear.push([f.attacks.length,item.id]);
            f.pack.splice(item.slot, 1);
            f.equipment.push(row(item.id, item.id === 544 ? 4 : item.id === 542 ? 7 : 2));
            return ok;
        };
        const visits = mode === 'rebuild' ? 5 : 3;
        f.data.attacked = () => {
            expect(f.data.active).toBe(true);
            expect(f.data.prayer).toBe(f.data.prayerLevel);
            if (f.attacks.length < visits) {
                expect(f.pack).toContain(1718);
                f.data.active = false;
                f.data.prayer = 0;
            } else f.kill();
        };
        expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', meals: 8, count: 1 });
        expect(wear).toEqual(mode === 'rebuild' ? [[2,544],[2,542],[4,1718]] : mode === 'already-robed' ? [[2,1718]] : []);
        expect(f.attacks).toHaveLength(visits);
        expect(f.pickups).toHaveLength(1);
        expect(f.listeners.size).toBe(0);
    }
});

test('the last Prayer frame settles before attempting to reactivate on retreat', async () => {
    const f = fixture();
    f.data.prayer = 1;
    f.data.active = false;
    f.player.combat.inCombat = true;
    const activate = f.ctx.bot.activatePrayer;
    f.ctx.bot.activatePrayer = async prayer => {
        expect(f.data.prayer).toBe(43);
        return activate(prayer);
    };
    f.data.advance = () => {
        if (f.data.prayer === 1) f.data.prayer = 0;
        if (f.actions.length) f.player.combat.inCombat = false;
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', prayer: 43 });
    expect(f.actions.slice(0, 6)).toEqual(reverse);
    expect(f.actions.slice(-6)).toEqual(reverse);
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});

test('depletion during a retreat toggle still requires the altar and a fresh protected Queen attack', async () => {
    const f = fixture();
    const activate = f.ctx.bot.activatePrayer;
    let exhausted = false;
    f.data.attacked = () => {
        if (f.attacks.length === 1) {
            f.data.prayer = 1;
            f.data.active = false;
            f.player.hp = 66;
            f.player.combat.inCombat = true;
            f.npc.hp = 30;
        } else {
            expect(exhausted).toBe(true);
            expect(f.data.prayer).toBe(43);
            expect(f.data.active).toBe(true);
            f.kill();
        }
    };
    f.ctx.bot.activatePrayer = async prayer => {
        if (f.data.prayer !== 1) return activate(prayer);
        await f.ctx.sdk.waitForTicks(12);
        f.data.prayer = 0;
        f.player.hp = 56;
        exhausted = true;
        return { success: false, message: 'Prayer activation timed out', reason: 'timeout' as const };
    };
    f.data.advance = () => { if (f.actions.length) f.player.combat.inCombat = false; };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', lifeId: 1, prayer: 43 });
    expect(f.actions.slice(0, 6)).toEqual(reverse);
    expect(f.actions.slice(-6)).toEqual(reverse);
    expect(f.attacks).toHaveLength(2);
    expect(f.pickups).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});

test('an unconfirmed retreat toggle with Prayer remaining still blocks movement', async () => {
    const f = fixture();
    f.data.prayer = 1;
    f.data.active = false;
    f.player.combat.inCombat = true;
    f.ctx.bot.activatePrayer = async () => ok;
    await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow('Unconfirmed Protect from Melee');
    expect(f.actions).toHaveLength(0);
    expect(f.attacks).toHaveLength(0);
    expect(f.pickups).toHaveLength(0);
    expect(f.listeners.size).toBe(0);
});

test('depleted Prayer in combat forces retreat, altar and a second protected visit', async () => {
    const f = fixture();
    f.data.attacked = () => {
        if (f.attacks.length === 1) { f.data.prayer = 0; f.data.active = false; }
        else f.kill();
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', prayer: 43 });
    expect(f.attacks).toHaveLength(2);
    expect(f.actions.slice(0, 6)).toEqual(reverse);
    expect(f.actions.slice(-6)).toEqual(reverse);
});

function returnWithCake() {
    const f = fixture();
    f.pack[1] = 1891;
    f.pack.push(1580);
    Object.assign(f.player, { worldX: 2825, worldZ: 3507, hp: 45 });
    f.player.combat.inCombat = true;
    f.data.active = false;
    f.data.prayer = 0;
    return f;
}

test('protect before eating under attack, but do not wait on a vanishing final point', async () => {
    for (const prayer of [1, 2, 43]) {
        const f = returnWithCake();
        f.player.hp = 46;
        f.data.prayer = prayer;
        f.ctx.bot.eatFood = async () => {
            expect(f.data.active).toBe(prayer > 1);
            expect(f.actions).toHaveLength(0);
            if (prayer === 1) f.data.prayer = 0;
            f.pack[1] = 1893;
            f.player.hp = 50;
            return { ...ok, hpGained: 4 };
        };
        expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', meals: 8, count: 1 });
        expect(f.actions).toEqual(reverse.slice(3));
        expect(f.listeners.size).toBe(0);
    }
});

test('damage observed during a return ladder scan requires healing and a fresh scan before climbing', async () => {
    const f = returnWithCake();
    f.player.hp = 54;
    let scans = 0;
    f.data.ladder = () => { if (++scans === 1) f.player.hp = 49; };
    f.ctx.bot.eatFood = async () => {
        expect(f.actions).toHaveLength(0);
        f.pack[1] = 1893;
        f.player.hp = 53;
        return { ...ok, hpGained: 4 };
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', meals: 8, count: 1 });
    expect(scans).toBe(3);
    expect(f.actions).toEqual(reverse.slice(3));
    expect(f.listeners.size).toBe(0);
});

test('a partial cake keeps eight meals, so wait out residual combat west of the slide before suspending protection', async () => {
    const f = fixture();
    f.pack[1] = 1891;
    f.player.hp = 46;
    f.player.combat.inCombat = true;
    f.data.prayer = 19;
    let westTicks = 0, visits = 0;
    f.ctx.bot.eatFood = async () => {
        f.pack[1] = 1893;
        f.player.hp = 50;
        return { ...ok, hpGained: 4 };
    };
    f.data.advance = () => {
        if (f.player.worldX === 2837 && f.player.combat.inCombat && ++westTicks === 9) f.player.combat.inCombat = false;
    };
    const restore = f.ctx.bot.interactLoc;
    f.ctx.bot.interactLoc = async (...args) => {
        expect(f.player.combat.inCombat).toBe(false);
        expect(f.data.active).toBe(false);
        visits++;
        return restore(...args);
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', prayer: 43, meals: 8 });
    expect(westTicks).toBe(9);
    expect(visits).toBe(1);
    expect(f.attacks).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});

test('a confirmed second cake bite under an incoming hit must recheck HP and eat again before leaving', async () => {
    const f = returnWithCake();
    const eaten: number[] = [];
    f.ctx.bot.eatFood = async () => {
        expect(f.actions).toHaveLength(0);
        eaten.push(f.pack[1]!);
        // The first two HP observations reproduce prayer43d ticks 3545–3555.
        if (eaten.length === 1) { f.pack[1] = 1893; f.player.hp = 49; }
        else if (eaten.length === 2) { f.pack[1] = 1895; f.player.hp = 46; }
        else { f.pack.splice(1, 1); f.player.hp = 50; }
        return { ...ok, success: eaten.length !== 2, hpGained: eaten.length === 2 ? -3 : 4 };
    };
    expect(await continueHeroesIceGloves(f.ctx)).toMatchObject({ next: 'entrana', meals: 7, count: 1 });
    expect(eaten).toEqual([1891, 1893, 1895]);
    expect(f.actions).toEqual(reverse.slice(3));
    expect(f.pack).toContain(1580);
    expect(f.listeners.size).toBe(0);
});

test('HP gain alone, a wrong cake stage or changed life and objectives cannot confirm a meal', async () => {
    for (const fault of ['unchanged', 'skipped', 'life', 'journal', 'protected']) {
        const f = returnWithCake();
        f.ctx.bot.eatFood = async () => {
            if (fault !== 'unchanged') f.pack[1] = fault === 'skipped' ? 1895 : 1893;
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'journal') f.data.journal = 'complete';
            if (fault === 'protected') f.pack.splice(f.pack.indexOf(2149), 1);
            f.player.hp = 56;
            return { ...ok, hpGained: 11 };
        };
        await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow();
        expect(f.actions).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    }
});

test('a repeat approach saves Prayer after combat recedes, with protection restored before the last ladder', async () => {
    for (const situation of ['stale', 'recent', 'nearby', 'low']) {
        const f = fixture();
        Object.assign(f.player, { worldX: 2840, worldZ: 3517, hp: situation === 'low' ? 56 : 70 });
        Object.assign(f.player.combat, { inCombat: true, lastDamageTick: situation === 'recent' ? 1 : -1 });
        f.npc.inCombat = situation === 'nearby';
        f.data.active = false;
        const cover: boolean[] = [];
        f.data.ladder = () => { cover.push(f.data.active); };
        f.data.advance = () => { if (f.data.active && f.data.tick % 5 === 0) f.data.prayer--; };
        const end = await traverseHeroesIceLair(f.ctx, true);
        expect(cover[0]).toBe(situation !== 'stale');
        if (situation === 'stale') expect(cover).toEqual([false,false,false,false,true]);
        if (situation === 'recent') expect(cover[3]).toBe(false);
        expect(cover[4]).toBe(true);
        expect(end.protected).toBe(true);
        expect(f.listeners.size).toBe(0);
    }
});

for (const fault of ['wrong-credit', 'vanished', 'old-pile', 'wrong-tile', 'unreachable', 'zero-without-hit']) {
    test(fault + ' cannot authorize a pickup or a handoff', async () => {
        const f = fixture();
        if (fault === 'old-pile') f.data.spawned = true;
        if (fault === 'wrong-tile') f.drop.z--;
        if (fault === 'unreachable') f.drop.reachable = false;
        f.data.attacked = () => {
            if (fault === 'vanished') { f.data.visible = false; f.data.spawned = true; }
            else if (fault === 'zero-without-hit') { f.npc.hp = 0; f.data.spawned = true; }
            else f.kill(fault === 'wrong-credit' ? 73 : 72);
        };
        f.data.advance = () => { if (f.data.tick === 15) f.player.lifeId++; };
        await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow('changed');
        expect(f.pickups).toHaveLength(0);
        expect(f.actions).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    });
}

test('check player, journal, quest points, reserved items and plane after every drop scan', async () => {
    for (const fault of ['death', 'level', 'points', 'item', 'journal']) {
        const f = fixture();
        f.data.scan = () => {
            if (f.data.scans !== 2) return;
            if (fault === 'death') f.player.isDead = true;
            if (fault === 'level') f.player.level++;
            if (fault === 'points') f.data.qp++;
            if (fault === 'item') f.pack.pop();
            if (fault === 'journal') f.data.journal = 'complete';
        };
        await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow();
        expect(f.pickups).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    }
});

test('reject a stale possession page even when the pack shows ice gloves', async () => {
    const f = fixture();
    f.data.result = page;
    await expect(continueHeroesIceGloves(f.ctx)).rejects.toThrow('journal');
    expect(f.actions).toEqual(reverse);
});

test('cancel while waiting on the Queen and release both combat and observation listeners', async () => {
    const f = fixture(), abort = new AbortController();
    f.data.attacked = () => { abort.abort(new Error('interrupted')); };
    await expect(executionContext.run({ signal: abort.signal }, () => continueHeroesIceGloves(f.ctx)))
        .rejects.toThrow('interrupted');
    expect(f.listeners.size).toBe(0);
});

test('discard stale ground scans on both sides of the fight before acting', async () => {
    const f = fixture();
    f.data.scan = () => { if (f.data.scans === 1 || f.data.scans === 3) f.data.age = 3000; };
    f.data.advance = () => { f.data.age = 0; };
    await continueHeroesIceGloves(f.ctx);
    expect(f.data.scans).toBe(4);
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});
