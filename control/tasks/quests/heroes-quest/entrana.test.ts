import { expect, spyOn, test } from 'bun:test';
import * as trace from '../../../../sdk/audit-trace';
import { executionContext } from '../../../../sdk/execution-context';
import { runHeroesIceRoute } from '../heroes-quest';
import type { QuestContext } from '../shared';
import { continueHeroesEntrana } from './entrana';

const page = '1) An Entranan firebird feather. I obtained ice gloves from the Ice Queen.';
const yes = "Yes, okay, I'm ready to go.";
const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
const monk = { id: 657, index: 48, name: 'Monk of Entrana', x: 3046, z: 3234, distance: 2,
    reachable: true, optionsWithIndex: [{ text: 'Talk-to', opIndex: 1 }] };
const plank = { id: 2415, level: 1, x: 2834, z: 3333, reachable: true, optionsWithIndex: [{ text: 'Cross', opIndex: 1 }] };

function fixture(worldX = 2837, worldZ = 3518, level = 0) {
    const player = { lifeId: 1, worldX, worldZ, level, isDead: false, hp: 70, maxHp: 70, animId: -1,
        combat: { inCombat: false } };
    const data = { tick: 1, age: 0, listeners: 0, modal: -1, hideTabs: false, points: 55, journal: 'in-progress', page,
        dialog: '', sailing: 0, crossing: 0, scans: 0, ack: true, skip: 0, scan: () => [plank],
        advance: () => {}, dock: () => {}, landing: () => {} };
    const pack = [1577];
    const equipment = [row(1580, 9)];
    const calls: string[] = [];
    const dialog = () => ({ isOpen: !!data.dialog, isWaiting: false, options: data.dialog === 'menu'
        ? [{ index: 1, text: 'No, not right now.' }, { index: 2, text: yes }] : [] });
    const inventory = () => pack.map(row);
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(), equipment,
        nearbyNpcs: [{ ...monk, index: 7, id: 658 }, { ...monk, index: 9, reachable: false }, monk],
        dialog: dialog(), modalInterface: data.modal, modalOpen: data.modal !== -1,
        questPoints: data.hideTabs && data.modal === 3281 ? undefined : data.points,
        questJournal: data.hideTabs && data.modal === 3281 ? undefined : { 7363: data.journal }, openQuestJournal: { title: "Heroes' Quest", text: data.page },
        skills: [], prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: Array(15).fill(false) } });
    function advance() {
        if (++data.tick > 150) throw new Error('Unexpected observation loop');
        if (data.sailing && --data.sailing === 0) {
            Object.assign(player, { worldX: 2834, worldZ: 3331, level: 1 });
            data.modal = -1;
            data.dialog = 'arrival';
        }
        if (data.crossing && --data.crossing === 0) {
            Object.assign(player, { worldX: 2834, worldZ: 3335, level: 0 });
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
            sendTalkToNpc: async (index: number) => { calls.push('talk-' + index); data.dialog = 'menu'; return ok; },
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
            walkTo: async (x: number, z: number, tolerance: number) => {
                expect(tolerance).toBe(x === 2833 && z === 3435 ? 0 : 3);
                const level = player.level;
                calls.push([x, z, level].join(','));
                Object.assign(player, { worldX: x, worldZ: z, level });
                data.dock();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, calls, player, data, pack, equipment };
}

const cross = 'cross-2834,3333,2415,1';
test('uses the reachable monk, affirmative dialogue and exact plank after the delayed voyage', async () => {
    const { ctx, calls, data } = fixture();
    data.ack = false;
    const result = await continueHeroesEntrana(ctx);
    expect(result).toMatchObject({ source: 'mainland', next: 'fire-feather', gloves: 1580, freeSlots: 27, lifeId: 1,
        position: { x: 2834, z: 3335, level: 0 } });
    expect(calls).toEqual(['3047,3235,0', 'talk-48', 'option-2', 'continue-0', cross, 'journal-7363']);
    expect(data.listeners).toBe(0);
});

test('waits for the journal tab to return, then verifies the same life and points before acting', async () => {
    for (const change of ['none', 'life', 'points', 'journal']) {
        const { ctx, calls, data, player } = fixture(3047, 3235);
        data.hideTabs = true;
        data.advance = () => {
            if (data.modal !== 3281) return;
            if (change === 'life') player.lifeId++;
            if (change === 'points') data.points++;
            if (change === 'journal') data.journal = 'complete';
        };
        if (change === 'none') {
            await continueHeroesEntrana(ctx);
            expect(calls).toEqual(['talk-48', 'option-2', 'continue-0', cross, 'journal-7363']);
        } else {
            await expect(continueHeroesEntrana(ctx)).rejects.toThrow(/changed/);
            expect(calls).toEqual(['talk-48', 'option-2']);
        }
        expect(data.listeners).toBe(0);
    }
});

test('reconciles a pending journey without closing it or boarding twice', async () => {
    const { ctx, calls, data } = fixture(3047, 3235);
    data.modal = 3281;
    data.sailing = 9;
    await continueHeroesEntrana(ctx);
    expect(calls).toEqual(['continue-0', cross, 'journal-7363']);
});

test('resumes aboard and rescans stale, unreachable or incorrect planks before a rejected click', async () => {
    const { ctx, calls, data } = fixture(2834, 3331, 1);
    data.dialog = 'arrival';
    data.skip = 1;
    data.scan = () => data.scans === 1 ? [{ ...plank, id: 2414 }, { ...plank, level: 0 }, { ...plank, z: 3334 },
        { ...plank, reachable: false }, { ...plank, optionsWithIndex: [{ text: 'Cross', opIndex: 2 }] }] : [plank];
    expect((await continueHeroesEntrana(ctx)).source).toBe('aboard');
    expect(data.scans).toBe(3);
    expect(calls).toEqual(['close', cross, cross, 'journal-7363']);
});

test('the normal route resumes ashore without a second crossing', async () => {
    const { ctx, calls } = fixture(2834, 3335);
    expect(await runHeroesIceRoute(ctx, page, 'entrana')).toMatchObject({ source: 'ashore', next: 'fire-feather' });
    expect(calls).toEqual(['journal-7363']);
});

function departure(x: number, z: number, source: 'worn' | 'pack' | 'bank') {
    const { ctx, calls, equipment, pack } = fixture(x, z);
    const stock = source === 'bank' ? equipment.splice(0) : [];
    if (source === 'pack') pack.push(equipment.pop()!.id);
    let open = false;
    Object.assign(ctx.sdk, { isBankOpen: () => open, getBankItems: () => stock });
    Object.assign(ctx.bot, {
        openBank: async () => { open = true; calls.push('bank'); return ok; },
        closeBank: async () => { open = false; calls.push('close-bank'); return ok; },
        withdrawItem: async ({ id }: { id: number }) => {
            calls.push('withdraw-' + id);
            pack.push(stock.pop()!.id);
            return ok;
        },
        equipItem: async ({ slot }: { slot: number }) => {
            const id = pack.splice(slot, 1)[0]!;
            calls.push('equip-' + id);
            equipment.push(row(id, 9));
            return ok;
        },
    });
    return { ctx, calls };
}

for (const [x, z, source] of [[2904, 3510, 'bank'], [2904, 3510, 'pack'], [2904, 3510, 'worn'],
    [2837, 3518, 'bank']] as const) {
    test(`verified ${source} gloves from ${x},${z} hand off once before boarding`, async () => {
        const { ctx, calls } = departure(x, z, source);
        const log = spyOn(trace, 'auditEvent');
        try {
            expect(await runHeroesIceRoute(ctx, page, 'entrana')).toMatchObject({
                source: 'mainland', next: 'fire-feather',
            });
            const ready = log.mock.calls.filter(([, name]) =>
                name === 'heroes-ice-kit-ready' || name === 'heroes-entrana-kit-ready');
            if (x === 2904) {
                expect(ready.map(([, name]) => name)).toEqual(['heroes-ice-kit-ready', 'heroes-entrana-kit-ready']);
                expect(ready[0]![2]).toMatchObject({ source, itemId: 1580, next: 'entrana' });
                expect(ready[1]![2]).toMatchObject({ source: source === 'bank' ? 'pack' : source, withdrawn: 0 });
            } else {
                expect(ready.map(([, name]) => name)).toEqual(['heroes-entrana-kit-ready']);
                expect(ready[0]![2]).toMatchObject({ source: 'bank', withdrawn: 1 });
            }
            expect(calls).toEqual([
                ...(source === 'bank' ? ['bank', 'withdraw-1580', 'close-bank'] : []),
                ...(source !== 'worn' ? ['equip-1580'] : []),
                '3047,3235,0', 'talk-48', 'option-2', 'continue-0', cross, 'journal-7363',
            ]);
        } finally {
            log.mockRestore();
        }
    });
}

test('requires the right deck, a real landing, and the journal without a feather', async () => {
    const mainland = fixture(3047, 3235, 1);
    await expect(continueHeroesEntrana(mainland.ctx)).rejects.toThrow(/plane/);
    expect(mainland.calls).toEqual([]);
    const wrong = fixture(2834, 3331, 1);
    wrong.data.landing = () => { wrong.player.worldZ = 3337; };
    await expect(continueHeroesEntrana(wrong.ctx)).rejects.toThrow(/landing/);
    const ashore = fixture(2834, 3335);
    ashore.data.page = '1) An Entranan firebird feather - I now have one!';
    await expect(continueHeroesEntrana(ashore.ctx)).rejects.toThrow(/journal/);
    const held = fixture();
    held.pack.push(1583);
    await expect(continueHeroesEntrana(held.ctx)).rejects.toThrow(/feather/);
    expect(held.calls).toEqual([]);
});

test('checks life, journal, equipment, restricted items and space again after travel', async () => {
    for (const change of ['life', 'points', 'journal', 'gloves', 'pick', 'space']) {
        const { ctx, player, data, equipment, pack, calls } = fixture();
        data.dock = () => {
            if (change === 'life') player.lifeId++;
            if (change === 'points') data.points++;
            if (change === 'journal') data.journal = 'complete';
            if (change === 'gloves') equipment.length = 0;
            if (change === 'pick') pack.push(1265);
            if (change === 'space') pack.push(...Array(27).fill(333));
        };
        await expect(continueHeroesEntrana(ctx)).rejects.toThrow(/changed|verified Entrana kit/);
        expect(calls).toEqual(['3047,3235,0']);
    }
});

test('cancelling a pending voyage releases its listener without a plank click', async () => {
    const { ctx, data, calls } = fixture(3047, 3235);
    const controller = new AbortController();
    data.modal = 3281;
    data.sailing = 15;
    data.advance = () => controller.abort(new Error('cancel crossing'));
    await expect(executionContext.run({ signal: controller.signal }, () => continueHeroesEntrana(ctx)))
        .rejects.toThrow('cancel crossing');
    expect(data.listeners).toBe(0);
    expect(calls).toEqual([]);
});

test('the walk must actually reach the dock before the first monk interaction', async () => {
    const { ctx, player, data, calls } = fixture();
    data.dock = () => { player.worldX = 2846; player.worldZ = 3498; };
    await expect(continueHeroesEntrana(ctx)).rejects.toThrow('Could not reach the Port Sarim dock');
    expect(calls).toEqual(['3047,3235,0']);
});

test('leave Catherby through the bank approach passage before heading to Port Sarim', async () => {
    const { ctx, calls } = fixture(2828, 3438);
    const result = await continueHeroesEntrana(ctx);
    expect(result).toMatchObject({ next: 'fire-feather', position: { x: 2834, z: 3335, level: 0 } });
    expect(calls).toEqual(['2833,3435,0', '3047,3235,0', 'talk-48', 'option-2', 'continue-0', cross, 'journal-7363']);
});
