import { expect, test } from 'bun:test';
import type { QuestContext } from '../shared';
import { heroesGangRoute, prepareHeroesEelKit, resolveEelBank } from './eel-kit';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, count: 1, slot, name: 'Same name' });
const yes = 'I want to find out how to catch a lava eel.';
const citizen = { id: 1024, index: 6, reachable: true, optionsWithIndex: [{ opIndex: 2, text: 'Attack' }] };
const gerrant = { id: 558, name: 'Gerrant', index: 7, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] };
function fixture(pack: number[] = [1583], bank: number[] = []) {
    const player = { worldX: 3048, worldZ: 3234, level: 0, lifeId: 1, hp: 70, maxHp: 70, isDead: false };
    const calls: string[] = [];
    const d = { tick: 1, open: false, menu: false, herblore: 25, priest: false, missed: false, late: false,
        wolfbane: false, selected: false, restore: () => {}, read: () => {}, afterTravel: () => {} };
    function page() {
        const has = (id: number) => pack.includes(id) || bank.includes(id);
        return '1) An Entranan firebird feather - I now have one! ' + (has(2149)
            ? '2) A cooked lava eel - I now have one!' : has(2148) ? 'I now have a raw lava eel, but I need to cook it.'
            : has(1585) ? 'I can catch a lava eel with my oily fishing rod.' : has(1582) || has(1581)
                ? "I can make an oily fishing rod with Gerrant's slime." : 'I should speak to a fishing expert.') +
            ' I worked with the Phoenix Gang when I was searching for the Shield of Arrav.';
    }
    const dialog = () => ({ isOpen: d.menu, isWaiting: false,
        options: d.menu ? [{ text: 'Shop' }, { text: yes }] : [] });
    const state = () => ({ inGame: true, player: { ...player }, tick: d.tick, questPoints: 55,
        inventory: pack.map(row), equipment: d.wolfbane ? [row(2952, 3)] : [], modalInterface: d.open ? 5292 : -1,
        dialog: dialog(), openQuestJournal: { title: "Heroes' Quest", text: page() },
        questJournal: { 7363: 'in-progress', 8115: d.priest ? 'complete' : 'not-started' },
        skills: [{ name: 'Herblore', level: d.herblore }], nearbyNpcs: [gerrant, citizen] });
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: () => pack.map(row), getDialog: dialog,
            isBankOpen: () => d.open, getBankItems: () => bank.map(row),
            waitForTicks: async (ticks: number) => { d.tick += ticks; d.restore(); return state(); },
            waitForCondition: async (fn: (s: ReturnType<typeof state>) => boolean) => {
                if (!fn(state())) throw new Error('Missing effect');
                return state();
            },
            sendClickComponent: async (id: number) => {
                if (id !== 7363) throw new Error('Wrong journal');
                d.tick++;
                d.read();
                return ok;
            },
            clickDialogByText: async (pattern: RegExp) => {
                if (!d.menu || !pattern.test(yes) || pack.length >= 28 || pack.includes(2778))
                    throw new Error('Wrong Gerrant menu');
                d.menu = false;
                d.selected = true;
                pack.push(1581);
                return ok;
            },
        },
        bot: {
            closeInterface: async () => ok,
            openBank: async () => { calls.push('bank'); d.open = true; return ok; },
            closeBank: async () => { d.open = false; return ok; },
            depositItem: async (item: ReturnType<typeof row>) => {
                if (!d.open) throw new Error('Bank closed');
                calls.push('deposit-' + item.id);
                bank.push(...pack.splice(item.slot, 1));
                return ok;
            },
            withdrawItem: async (item: ReturnType<typeof row>, amount: number, options: { asNote: boolean }) => {
                if (!d.open || amount !== 1 || options.asNote || pack.length >= 28) throw new Error('Wrong withdrawal');
                calls.push('take-' + item.id);
                const transfer = () => { pack.push(...bank.splice(item.slot, 1)); d.restore = () => {}; };
                if (d.late) d.restore = transfer;
                else if (!d.missed) transfer();
                d.missed = false;
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => {
                calls.push('travel-' + x);
                Object.assign(player, { worldX: x, worldZ: z });
                d.afterTravel();
                return ok;
            },
            talkTo: async ({ id }: { id: number }) => {
                calls.push('talk-' + id);
                d.menu = true;
                return ok;
            },
            equipItem: async (item: ReturnType<typeof row>) => {
                if (item.id !== 2952) throw new Error('Wrong item');
                pack.splice(item.slot, 1);
                d.wolfbane = true;
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, d, pack, bank, player, calls };
}

test('select the most advanced objective across pack and bank with exact IDs', async () => {
    for (const [id, next] of [[2149, 'phoenix'], [2148, 'eel-cook'], [1585, 'eel-entry'], [1582, 'eel-rod']] as const) {
        const f = fixture([1583, 1581, 313], [id]);
        expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ itemId: id, count: 1, source: 'bank', next });
        expect(f.calls).toEqual(['bank', 'take-' + id]);
        expect(f.pack).toContain(1581);
    }
    expect(heroesGangRoute('Katrine (the leader of the Black Arm Gang in south-west Varrock)')).toBe('black-arm');
    expect(heroesGangRoute('3) A master thief\'s armband.')).toBe('gang');
});

test('held progress and missing bait do not trigger another Gerrant handout', async () => {
    for (const [id, next] of [[1581, 'eel-oil'], [1582, 'eel-rod'], [1585, 'eel-rod'], [2148, 'eel-cook']] as const) {
        const f = fixture([1583, id]);
        expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ itemId: id, count: 1, source: 'held', next });
        expect(f.calls).toEqual(id === 1581 ? ['bank'] : []);
    }
});

test('distinguish a suppressed withdrawal from a delayed inventory update', async () => {
    for (const late of [true, false]) {
        const f = fixture([1583], [1581]);
        f.d.missed = true;
        f.d.late = late;
        expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ source: 'bank', count: 1, next: 'eel-oil' });
        expect(f.calls.filter(c => c === 'take-1581')).toHaveLength(late ? 1 : 2);
        expect(f.d.open).toBe(false);
    }
});

test('preserve the hard clue at the bank and select only the lava eel dialogue', async () => {
    const f = fixture([1583, 2778, ...Array<number>(26).fill(1511)]);
    expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ itemId: 1581, count: 1, source: 'gerrant' });
    expect(f.calls).toEqual(['bank', 'deposit-2778', 'travel-3013', 'talk-558']);
    expect(f.pack).toHaveLength(28);
    expect(f.bank).toEqual([2778]);
});

test('a lost confirmed slime prompts one reissue after verifying the journal again', async () => {
    const f = fixture();
    f.d.read = () => {
        if (f.d.selected) {
            f.pack.splice(f.pack.indexOf(1581), 1);
            f.d.read = () => {};
        }
    };
    expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ itemId: 1581, source: 'gerrant-reissue' });
    expect(f.calls.filter(c => c === 'talk-558')).toHaveLength(2);
});

test('reserve space without banking quest supplies and fail closed when all slots are protected', async () => {
    const safe = fixture([1511, 1583, 1584, 205, 229, 97, ...Array<number>(22).fill(313)]);
    await resolveEelBank(safe.ctx, [], 1);
    expect(safe.bank).toEqual([1511]);
    const unsafe = fixture([1583, ...Array<number>(27).fill(2149)], [307]);
    await expect(resolveEelBank(unsafe.ctx, [307])).rejects.toThrow(/free inventory slots/);
    expect(unsafe.calls).toEqual(['bank']);
    expect(unsafe.d.open).toBe(false);
});

test('low Herblore needs Canifis access and a verified worn Wolfbane before claiming a route', async () => {
    const denied = fixture();
    denied.d.herblore = 24;
    await expect(prepareHeroesEelKit(denied.ctx)).rejects.toThrow(/Herblore 25/);
    expect(denied.calls).toEqual([]);
    const f = fixture([1583], [2952]);
    f.d.herblore = 24;
    f.d.priest = true;
    expect(await prepareHeroesEelKit(f.ctx)).toMatchObject({ next: 'eel-oil', source: 'canifis', itemId: 1582, count: 0 });
    expect(f.calls).toEqual(['bank', 'take-2952', 'travel-3497']);
    expect(f.d.wolfbane).toBe(true);
});

test('a missing feather or changed life blocks the handoff before any Gerrant click', async () => {
    const empty = fixture([]);
    await expect(prepareHeroesEelKit(empty.ctx)).rejects.toThrow(/fire feather/);
    const changed = fixture();
    changed.d.afterTravel = () => { changed.player.lifeId++; };
    await expect(prepareHeroesEelKit(changed.ctx)).rejects.toThrow(/changed/);
    expect(changed.calls).toEqual(['travel-3013']);
});

test('quest dispatch verifies held and banked intermediates without repeating the earlier objectives', async () => {
    const { runHeroesObjectives } = await import('../heroes-quest');
    for (const [id, boundary, next] of [[1582, 'eel-oil', 'eel-rod'], [1585, 'eel-rod', 'eel-entry']] as const) {
        for (const banked of [false, true]) {
            const f = fixture([1583, 313, ...banked ? [] : [id]], banked ? [id] : []);
            const result = await runHeroesObjectives(f.ctx, 'An Entranan firebird feather - I now have one!', boundary);
            expect(result).toMatchObject({ next, itemId: id });
            expect(f.calls).toEqual(banked ? ['bank', 'take-' + id] : []);
            expect(f.pack).toContain(1583);
            expect(f.pack.filter(i => i === id)).toHaveLength(1);
        }
    }
});
