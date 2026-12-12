import { expect, test } from 'bun:test';
import { executionContext } from '../../../../sdk/execution-context';
import type { QuestContext } from '../shared';
import { continueHeroesSarimReturn, LostFireFeather } from './sarim-return';

const page = '1) An Entranan firebird feather - I now have one!';
const yes = "Yes, I'm ready to go.";
const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
const monk = { id: 658, index: 48, name: 'Monk of Entrana', x: 2835, z: 3336, distance: 2,
    reachable: true, optionsWithIndex: [{ text: 'Talk-to', opIndex: 1 }] };
const plank = { id: 2413, level: 1, x: 3048, z: 3232, reachable: true, optionsWithIndex: [{ text: 'Cross', opIndex: 1 }] };

function fixture(worldX = 2847, worldZ = 3386, level = 0) {
    const player = { lifeId: 1, worldX, worldZ, level, isDead: false, hp: 70, maxHp: 70, animId: -1,
        combat: { inCombat: false } };
    const data = { tick: 1, age: 0, listeners: 0, modal: -1, points: 55, journal: 'in-progress', page,
        dialog: '', hideTab: true, failed: 0, sailing: 0, crossing: 0, scans: 0, ack: true, skip: 0, scan: () => [plank],
        advance: () => {}, dock: () => {}, landing: () => {} };
    const pack = [1577, 1583];
    const equipment = [row(1580, 9)];
    const calls: string[] = [];
    const dialog = () => ({ isOpen: !!data.dialog, isWaiting: false, options: data.dialog === 'menu'
        ? [{ index: 1, text: yes }, { index: 2, text: 'Not just yet.' }] : [] });
    const inventory = () => pack.map(row);
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(), equipment,
        nearbyNpcs: [{ ...monk, index: 7, id: 657 }, { ...monk, index: 9, reachable: false }, monk],
        dialog: dialog(), modalInterface: data.modal, modalOpen: data.modal !== -1,
        questPoints: data.hideTab && data.sailing ? undefined : data.points,
        questJournal: data.hideTab && data.sailing ? undefined : { 7363: data.journal },
        openQuestJournal: { title: "Heroes' Quest", text: data.page },
        skills: [], prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: Array(15).fill(false) } });
    function advance() {
        if (++data.tick > 150) throw new Error('Unexpected observation loop');
        if (data.sailing && --data.sailing === 0) {
            Object.assign(player, { worldX: 3048, worldZ: 3231, level: 1 });
            data.modal = -1;
            data.dialog = 'arrival';
        }
        if (data.crossing && --data.crossing === 0) {
            Object.assign(player, { worldX: 3048, worldZ: 3234, level: 0 });
            data.landing();
        }
        data.advance();
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, isBankOpen: () => false, getDialog: dialog, getInventory: inventory,
            waitForTicks: async (n: number) => { while (n-- > 0) advance(); return state(); },
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                advance();
                queueMicrotask(() => notify(state()));
                return () => data.listeners--;
            },
            waitForCondition: async (test: (s: ReturnType<typeof state>) => boolean) => {
                if (!test(state())) throw new Error('Unverified effect');
                return state();
            },
            sendClickComponent: async (id: number) => { calls.push('journal-' + id); advance(); return ok; },
            sendCloseModal: async () => { calls.push('close'); data.dialog = ''; return ok; },
            sendTalkToNpc: async (index: number) => {
                calls.push('talk-' + index);
                if (data.failed-- > 0) return { success: false, message: 'Monk moved' };
                data.dialog = 'menu';
                return ok;
            },
            clickDialogByText: async (match: RegExp) => {
                const choice = dialog().options.find(o => match.test(o.text));
                calls.push('option-' + choice?.index);
                data.dialog = '';
                data.modal = 3281;
                data.sailing = 24;
                return ok;
            },
            sendClickDialog: async (index: number) => { calls.push('continue-' + index); data.dialog = ''; return ok; },
            scanNearbyLocs: async () => { data.scans++; return data.scan(); },
            sendInteractLoc: async (...args: number[]) => {
                calls.push('cross-' + args.join(','));
                if (data.skip-- <= 0) data.crossing = 3;
                return { ...ok, success: data.ack };
            },
        },
        bot: {
            closeInterface: async () => { data.modal = -1; return ok; },
            travelTo: async ({ x, z, level }: { x: number; z: number; level: number }) => {
                calls.push([x, z, level].join(','));
                Object.assign(player, { worldX: x, worldZ: z, level });
                data.dock();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, calls, player, data, pack, equipment };
}

const cross = 'cross-3048,3232,2413,1';
test('return from the bird with the correct monk, first choice and exact plank despite a hidden quest tab', async () => {
    const { ctx, calls, data, pack } = fixture();
    data.ack = false;
    pack.push(...Array<number>(26).fill(1511));
    expect(await continueHeroesSarimReturn(ctx)).toMatchObject({ source: 'entrana', next: 'eel-kit', itemId: 1583,
        count: 1, lifeId: 1, position: { x: 3048, z: 3234, level: 0 } });
    expect(calls).toEqual(['2834,3336,0', 'talk-48', 'option-1', 'continue-0', cross, 'journal-7363']);
    expect(data.listeners).toBe(0);
});

test('a rejected talk rescans the monk before the next attempt', async () => {
    const { ctx, calls, data } = fixture(2834, 3336);
    data.failed = 1;
    await continueHeroesSarimReturn(ctx);
    expect(calls).toEqual(['talk-48', 'talk-48', 'option-1', 'continue-0', cross, 'journal-7363']);
});

test('a voyage already running must finish without a second request', async () => {
    const { ctx, calls, data } = fixture(2834, 3336);
    data.modal = 3281;
    data.sailing = 14;
    await continueHeroesSarimReturn(ctx);
    expect(calls).toEqual(['continue-0', cross, 'journal-7363']);
});

test('resume aboard, ignoring incorrect planks and retrying a dispatch without a landing', async () => {
    const { ctx, calls, data } = fixture(3048, 3231, 1);
    data.dialog = 'arrival';
    data.skip = 1;
    data.scan = () => data.scans === 1 ? [{ ...plank, id: 2415 }, { ...plank, level: 0 }, { ...plank, z: 3233 },
        { ...plank, reachable: false }, { ...plank, optionsWithIndex: [{ text: 'Cross', opIndex: 2 }] }] : [plank];
    expect((await continueHeroesSarimReturn(ctx)).source).toBe('aboard');
    expect(data.scans).toBe(3);
    expect(calls).toEqual(['continue-0', cross, cross, 'journal-7363']);
});

test('resume on the Port Sarim dock by confirming journal and inventory with no crossing', async () => {
    const { ctx, calls, equipment } = fixture(3048, 3234);
    equipment.length = 0;
    expect((await continueHeroesSarimReturn(ctx)).source).toBe('mainland');
    expect(calls).toEqual(['journal-7363']);
});

test('the return dispatcher can distinguish a missing or newly lost feather', async () => {
    for (const point of ['entry', 'talk', 'landing']) {
        const { ctx, pack, data, calls } = fixture(2834, 3336);
        if (point === 'entry') pack.pop();
        if (point === 'talk') Object.assign(ctx.sdk, { sendTalkToNpc: async () => {
            pack.pop();
            return { success: false, message: 'Suppressed' };
        } });
        if (point === 'landing') data.landing = () => { pack.pop(); };
        await expect(continueHeroesSarimReturn(ctx)).rejects.toBeInstanceOf(LostFireFeather);
        expect(calls).not.toContain('journal-7363');
        if (point !== 'landing') expect(calls).toEqual([]);
    }
});

test('a different ship, a wrong landing tile, and an unconfirmed feather objective all fail', async () => {
    const inbound = fixture(2834, 3331, 1);
    await expect(continueHeroesSarimReturn(inbound.ctx)).rejects.toThrow(/Unexpected location/);
    expect(inbound.calls).toEqual([]);
    const missed = fixture(3048, 3231, 1);
    missed.data.landing = () => { missed.player.worldZ = 3233; };
    await expect(continueHeroesSarimReturn(missed.ctx)).rejects.toThrow(/landing/);
    const landed = fixture(3048, 3234);
    landed.data.page = '1) An Entranan firebird feather. I obtained ice gloves from the Ice Queen.';
    await expect(continueHeroesSarimReturn(landed.ctx)).rejects.toThrow(/journal/);
});

test('check the life, journal and points after travelling to the monk', async () => {
    for (const change of ['life', 'journal', 'points']) {
        const { ctx, data, player, calls } = fixture();
        data.dock = () => {
            if (change === 'life') player.lifeId++;
            if (change === 'journal') data.journal = 'complete';
            if (change === 'points') data.points++;
        };
        await expect(continueHeroesSarimReturn(ctx)).rejects.toThrow();
        expect(calls).toEqual(['2834,3336,0']);
    }
});

test('cancellation while the quest tab is hidden releases listeners', async () => {
    const { ctx, data, calls } = fixture(2834, 3336);
    const controller = new AbortController();
    data.modal = 3281;
    data.sailing = 15;
    data.advance = () => controller.abort(new Error('cancel voyage'));
    await expect(executionContext.run({ signal: controller.signal }, () => continueHeroesSarimReturn(ctx)))
        .rejects.toThrow('cancel voyage');
    expect(data.listeners).toBe(0);
    expect(calls).toEqual([]);
});

test('the quest resumes on the return deck and mainland without repeating the bird', async () => {
    const { runHeroesIceRoute } = await import('../heroes-quest');
    for (const [z, plane, source] of [[3231, 1, 'aboard'], [3234, 0, 'mainland']] as const) {
        const { ctx, calls } = fixture(3048, z, plane);
        expect(await runHeroesIceRoute(ctx, 'An Entranan firebird feather - I now have one!', 'sarim-return'))
            .toMatchObject({ source, next: 'eel-kit', itemId: 1583 });
        expect(calls).toEqual(plane ? [cross, 'journal-7363'] : ['journal-7363']);
    }
});
