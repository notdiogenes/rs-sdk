import { expect, spyOn, test } from 'bun:test';
import * as trace from '../../../../sdk/audit-trace';
import { executionContext } from '../../../../sdk/execution-context';
import type { QuestContext } from '../shared';
import { continueHeroesFireFeather, onHeroesEntrana } from './fire-feather';

const ok = { success: true, message: 'ok' };
const page = '1) An Entranan firebird feather - I now have one!';
const row = (id: number, slot: number) => ({ slot, id, count: 1, name: 'Item ' + id });

function fixture() {
    const player = { worldX: 2846, worldZ: 3386, level: 0, lifeId: 1, hp: 70, isDead: false,
        combat: { inCombat: false, targetIndex: -1, targetType: 'none' } };
    const npc = { id: 139, index: 61, x: 2847, z: 3387, tileX: 2847, tileZ: 3386, hp: 5,
        reachable: true, inCombat: false, optionsWithIndex: [{ opIndex: 2, text: 'Attack' }] };
    const drop = { id: 1583, count: 1, x: 2847, z: 3386, reachable: true, distance: 1 };
    const pack = [2149, 1584], equipment = [row(1580, 9)];
    const attacks: number[] = [], pickups: number[] = [], walks: number[][] = [];
    const data = { tick: 1, age: 0, visible: true, ground: false, hit: false, message: '', sequence: 0,
        points: 55, journal: 'in-progress', page, dialog: false, ack: true, scans: 0, pages: 0,
        advance: () => {}, scan: () => {}, attacked: () => {}, take: () => pack.push(1583), read: () => {} };
    const state = () => ({ tick: data.tick, inGame: true, player: { ...player }, inventory: pack.map(row), equipment,
        questPoints: data.points, questJournal: { 7363: data.journal }, dialog: { isOpen: data.dialog },
        modalInterface: -1, openQuestJournal: { title: "Heroes' Quest", text: data.page },
        nearbyNpcs: data.visible ? [{ ...npc, distance: Math.max(Math.abs(player.worldX - npc.x),
            Math.abs(player.worldZ - npc.z)) }] : [],
        gameMessages: data.message ? [{ type: 0, sender: '', text: data.message, tick: data.tick }] : [],
        combatEvents: data.hit ? [{ type: 'damage_dealt', targetType: 'npc', targetIndex: npc.index,
            sourceType: 'player', damage: 5, tick: data.tick }] : [] });
    function kill(index = npc.index) {
        data.message = '[rs-sdk-combat-v1]' + JSON.stringify([++data.sequence, data.tick, 'kill',
            'npc', index, 139, 'Entrana Fire Bird', 2847, 3386, 0, 5]);
        data.visible = false;
        data.ground = true;
    }
    data.attacked = () => kill();
    const listeners = new Set<(s: ReturnType<typeof state>) => void>();
    function advance() {
        if (++data.tick > 500) throw new Error('Unexpected observation loop');
        data.advance();
        for (const notify of [...listeners]) notify(state());
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, isBankOpen: () => false,
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                listeners.add(notify);
                queueMicrotask(advance);
                return () => listeners.delete(notify);
            },
            sendInteractNpc: async (index: number, option: number) => {
                expect([index, option]).toEqual([61, 2]);
                attacks.push(data.tick);
                data.attacked();
                return { ...ok, success: data.ack };
            },
            scanGroundItems: async () => {
                data.scans++;
                data.scan();
                return data.ground ? [drop] : [];
            },
            sendPickup: async (x: number, z: number, id: number) => {
                expect([x, z, id]).toEqual([2847, 3386, 1583]);
                pickups.push(data.tick);
                data.ground = false;
                data.take();
                return { ...ok, success: data.ack };
            },
            sendClickComponent: async (id: number) => {
                expect(id).toBe(7363);
                data.pages++;
                data.read();
                advance();
                return ok;
            },
            waitForCondition: async (check: (s: ReturnType<typeof state>) => boolean) => {
                if (!check(state())) throw new Error('Unverified observation');
                return state();
            },
        },
        bot: {
            closeInterface: async () => { data.dialog = false; return ok; },
            walkTo: async (x: number, z: number, tolerance: number) => {
                walks.push([x, z, tolerance]);
                Object.assign(player, { worldX: x, worldZ: z });
                advance();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, player, npc, pack, equipment, drop, data, attacks, pickups, walks, listeners, kill };
}

test('walk from the ferry, then credit the right bird and take one feather despite lost acknowledgements', async () => {
    const f = fixture();
    Object.assign(f.player, { worldX: 2834, worldZ: 3335 });
    f.data.ack = false;
    f.pack.push(...Array(25).fill(379));
    expect(await continueHeroesFireFeather(f.ctx)).toMatchObject({ next: 'sarim-return', source: 'fire-bird',
        count: 1, itemId: 1583, gloves: 1580, freeSlots: 0, lifeId: 1, page });
    expect(f.walks).toEqual([[2847, 3386, 2]]);
    expect(f.attacks).toHaveLength(1);
    expect(f.pickups).toHaveLength(1);
    expect(f.listeners.size).toBe(0);
});

test('a hit and zero HP on the same bird support clients without native credit messages', async () => {
    const f = fixture();
    f.data.attacked = () => { f.data.hit = true; f.npc.hp = 0; f.data.ground = true; };
    await continueHeroesFireFeather(f.ctx);
    expect(f.pickups[0]).toBeGreaterThanOrEqual(f.attacks[0]! + 5);
});

test('avoid a pre-existing pile and contested bird, retry one attack without an effect', async () => {
    const f = fixture();
    f.npc.inCombat = true;
    f.data.ground = true;
    f.data.advance = () => {
        if (f.data.tick === 4) f.npc.inCombat = false;
        if (f.data.tick === 10) f.data.ground = false;
    };
    f.data.attacked = () => { if (f.attacks.length === 2) f.kill(); };
    await continueHeroesFireFeather(f.ctx);
    expect(f.attacks[0]).toBe(10);
    expect(f.attacks[1]).toBeGreaterThanOrEqual(16);
    expect(f.pickups).toHaveLength(1);
});

test('discard a stale scan and wait for a late inventory gain after the pile disappears', async () => {
    const f = fixture();
    f.data.scan = () => { if (f.data.scans === 2) f.data.age = 3000; };
    f.data.take = () => 0;
    f.data.advance = () => {
        f.data.age = 0;
        if (f.data.tick === f.pickups[0]! + 10) f.pack.push(1583);
    };
    await continueHeroesFireFeather(f.ctx);
    expect(f.data.scans).toBeGreaterThan(3);
    expect(f.pickups).toHaveLength(1);
    expect(f.data.tick).toBeGreaterThan(f.pickups[0]! + 10);
    expect(f.listeners.size).toBe(0);
});

test('lose the first feather, miss the replacement drop, then confirm a third credited bird', async () => {
    const f = fixture();
    f.data.read = () => {
        if (f.data.pages === 1) {
            f.pack.pop();
            f.data.ground = true;
            f.data.visible = true;
        }
    };
    f.data.take = () => f.pickups.length === 2 ? 0 : f.pack.push(1583);
    f.data.advance = () => {
        if (f.data.pages === 1 && f.attacks.length === 1) f.data.ground = false;
        if (f.data.tick === f.pickups[1]! + 100) f.data.visible = true;
    };
    const log = spyOn(trace, 'auditEvent');
    try {
        expect(await continueHeroesFireFeather(f.ctx)).toMatchObject({ source: 'replace-feather', count: 1 });
        expect(f.attacks).toHaveLength(3);
        expect(f.pickups).toHaveLength(3);
        for (const [event, count] of [['bird-defeat', 3], ['feather-lost', 1], ['feather-missing', 1],
            ['feather-received', 2], ['feather-ready', 1]] as const)
            expect(log.mock.calls.filter(([, name]) => name === 'heroes-fire-' + event)).toHaveLength(count);
    } finally {
        log.mockRestore();
    }
});

test('require equipped gloves, room, a living player on Entrana and a matching journal', async () => {
    for (const fault of ['gloves', 'full', 'dead', 'plane', 'mainland', 'journal']) {
        const f = fixture();
        if (fault === 'gloves') { f.equipment.length = 0; f.pack.push(1580); }
        if (fault === 'full') f.pack.push(...Array(26).fill(379));
        if (fault === 'dead') f.player.isDead = true;
        if (fault === 'plane') f.player.level = 1;
        if (fault === 'mainland') f.player.worldX = 3047;
        if (fault === 'journal') f.data.journal = 'complete';
        await expect(continueHeroesFireFeather(f.ctx)).rejects.toThrow(/ice gloves|free slot|Life ended|island or quest/);
        expect(f.attacks).toHaveLength(0);
        expect(f.pickups).toHaveLength(0);
    }
});

test('same-life and glove checks run again after a valid ground scan', async () => {
    for (const change of ['gloves', 'life', 'points', 'item']) {
        const f = fixture();
        f.data.scan = () => {
            if (f.data.scans !== 2) return;
            if (change === 'gloves') f.equipment.length = 0;
            if (change === 'life') f.player.lifeId++;
            if (change === 'points') f.data.points++;
            if (change === 'item') f.pack.pop();
        };
        await expect(continueHeroesFireFeather(f.ctx)).rejects.toThrow(/gloves|changed|protected/);
        expect(f.pickups).toHaveLength(0);
        expect(f.listeners.size).toBe(0);
    }
});

test('a restart with the feather needs fresh possession text and no further attack', async () => {
    const f = fixture();
    f.pack.push(1583);
    expect(await continueHeroesFireFeather(f.ctx)).toMatchObject({ source: 'held', count: 1, page });
    expect(f.attacks).toHaveLength(0);
    expect(f.pickups).toHaveLength(0);
    f.data.page = 'An Entranan firebird feather. I obtained ice gloves from the Ice Queen.';
    await expect(continueHeroesFireFeather(f.ctx)).rejects.toThrow(/journal/);
});

test('ignore a different NPC credit and cancel the wait without a pickup or lingering listener', async () => {
    const f = fixture();
    expect(onHeroesEntrana(f.ctx.sdk.getState()!.player!)).toBe(true);
    const controller = new AbortController();
    f.data.attacked = () => f.kill(73);
    f.data.advance = () => { if (f.data.tick === 15) controller.abort(new Error('stop waiting')); };
    await expect(executionContext.run({ signal: controller.signal }, () => continueHeroesFireFeather(f.ctx)))
        .rejects.toThrow('stop waiting');
    expect(f.pickups).toHaveLength(0);
    expect(f.listeners.size).toBe(0);
});

test('the quest resumes an interrupted pickup on the island without repeating the outbound ferry', async () => {
    const f = fixture();
    f.pack.push(1583);
    const { runHeroesIceRoute } = await import('../heroes-quest');
    expect(await runHeroesIceRoute(f.ctx, page, 'fire-feather')).toMatchObject({ source: 'held', count: 1 });
    expect(f.attacks).toHaveLength(0);
    expect(f.walks).toHaveLength(0);
});
