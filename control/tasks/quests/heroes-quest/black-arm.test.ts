import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { planRoute } from '../../../../sdk/navgrid';
import { planMultiLevel } from '../../../../sdk/navgrid/levels';
import { findLongPath, isTileWalkable, reachedLoc } from '../../../../sdk/navgrid/routing-collision';
import type { QuestContext } from '../shared';
import { continueHeroesBlackArm, leaveHeroesMansion } from './black-arm';
import { prepareHeroesDisguise, wearingBlackArmour } from './black-arm-disguise';
import { collectGripKeyring, cupboardStand, summonGrip } from './black-arm-loot';
import { blackArmRooms, inHideout } from './black-arm-rooms';
import * as trade from './gang-partner';
import * as partner from './gang-partner-sync';
import { continueHeroesGang, gangResume } from './gang-route';
import * as voyage from './gang-travel';

const pages: Record<number, string> = {
    1: 'Katrine (the leader of the Black Arm Gang in south-west Varrock) can help me.',
    7: "I spoke to Katrine about the master thief's armband.",
    8: 'I used the Black Arm password to enter the Brimhaven Black',
    9: 'Trobert, the Brimhaven Black Arm leader, told me that the',
    10: 'I managed to pass myself off as Hartigen the Black',
    11: 'I presented myself to Grip, who has the key to the',
    12: 'With the help of a Phoenix Gang member who killed Grip',
    13: "I gave Scarface Pete's candlestick to Katrine, and in",
};
const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const slot = new Map([[1165, 0], [1125, 4], [1077, 7]]);
const loc = (id: number, x: number, z: number, text = 'Open') =>
    ({ id, x, z, level: 0, reachable: true, optionsWithIndex: [{ opIndex: 1, text }] });
const npc = (id: number, x: number, z: number) =>
    ({ id, index: id + 1, x, z, hp: 10, reachable: true, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] });

function fixture(stage = 1, worldX = 3186, worldZ = 3385) {
    const player = { lifeId: 1, worldX, worldZ, level: 0, isDead: false, hp: 70, maxHp: 70, name: 'katagent',
        animId: -1, combat: { inCombat: false } };
    const data = { stage, tick: 1, defence: 10, coins: 60, override: '', missing: 0, suppressed: 0, lures: 0,
        chest: 2632, grip: 3192, choices: [] as string[], advance: () => {}, loot: 2, signal: '',
        shilo: false, bankOpen: false, bankedCandles: 0 };
    const pack = [1583, 2149, 995];
    const equipment = Array.from(slot, ([id, index]) => row(id, index));
    const calls: string[] = [];
    const move = (x: number, z: number) => { player.worldX = x; player.worldZ = z; return ok; };
    const discard = (id: number) => {
        const index = pack.indexOf(id);
        if (index < 0) throw new Error('Missing test item ' + id);
        pack.splice(index, 1);
    };
    const inventory = () => pack.map((id, i) => ({ ...row(id, i), count: id === 995 ? data.coins : 1 }));
    const dialog = () => ({ isOpen: !!data.choices.length, isWaiting: false,
        options: [{ text: 'Ignore' }, { text: data.choices[0] ?? '' }] });
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(), equipment,
        nearbyNpcs: [npc(642, 3186, 3385), npc(790, 2806, 3174), npc(788, 2776, 3186),
            ...data.grip ? [npc(792, data.grip === 3198 ? 2777 : 2774, data.grip)] : []],
        dialog: dialog(), modalInterface: -1, modalOpen: false, questPoints: 55,
        questJournal: { 7363: 'in-progress', 7376: data.shilo ? 'complete' : 'not-started' },
        openQuestJournal: { title: "Heroes' Quest", text: data.override || pages[data.stage] },
        skills: [{ name: 'Defence', baseLevel: data.defence }], prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: [] } });
    function advance() {
        if (++data.tick > 300) throw new Error('Unexpected Black Arm observation loop');
        data.advance();
    }
    const sdk = {
        getState: state, getStateAge: () => 0, isBankOpen: () => data.bankOpen, getDialog: dialog, getInventory: inventory,
        getBankItems: () => data.bankedCandles ? [{ ...row(1577, 0), count: data.bankedCandles }] : [],
        sendWalk: async (x: number, z: number) => move(x, z),
        waitForTicks: async (n: number) => { while (n-- > 0) advance(); return state(); },
        onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
            advance();
            queueMicrotask(() => notify(state()));
            return () => {};
        },
        waitForCondition: async (test: (s: ReturnType<typeof state>) => boolean) => {
            if (!test(state())) throw new Error('Missing journal result');
            return state();
        },
        sendClickComponent: async (id: number) => { expect(id).toBe(7363); advance(); return ok; },
        clickDialogByText: async (match: RegExp) => {
            const text = data.choices.shift()!;
            expect(match.test(text)).toBe(true);
            calls.push(text);
            if (text.startsWith('Is there')) data.stage = 7;
            if (text.startsWith('Four leaved')) data.stage = 8;
            if (text.startsWith('I volunteer')) { data.stage = 9; pack.push(1584); }
            if (text.startsWith('Anything')) pack.push(1586);
            if (text.startsWith("He won't") && ++data.lures > 1) data.grip = 3198;
            if (text.startsWith('I have a candlestick')) { discard(1577); pack.push(1579); data.stage = 13; }
            return ok;
        },
        scanNearbyLocs: async () => data.missing-- > 0 ? [] : [
            loc(2626, 2811, 3170), loc(2627, 2774, 3187), loc(2621, 2764, 3197),
            loc(data.lures ? 2636 : 2635, 2775, 3196, data.lures ? 'Search' : 'Open'),
            loc(data.chest, 2766, 3199, data.chest === 2632 ? 'Open' : 'Search'),
        ],
        sendInteractLoc: async (_x: number, _z: number, id: number, op: number) => {
            expect(op).toBe(1);
            calls.push('loc-' + id);
            if (data.suppressed-- > 0) return ok;
            if (id === 2626 && data.stage === 7) data.choices = ['Four leaved clover.'];
            else if (id === 2626) move(player.worldX === 2810 ? 2811 : 2810, 3170);
            if (id === 2627) move(2774, player.worldZ === 3187 ? 3188 : 3187);
            if (id === 2621) move(2763, 3197);
            if (id === 2635 || id === 2636) data.choices = ["He won't notice me having a quick look."];
            if (id === 2632) data.chest = 2633;
            if (id === 2633) { data.stage = 12; pack.push(...Array(data.loot).fill(1577)); }
            return ok;
        },
        sendUseItemOnLoc: async (index: number, x: number, z: number, id: number) => {
            expect([pack[index], x, z, id]).toEqual([1588, 2764, 3197, 2621]);
            calls.push('keyring-door');
            return move(2764, 3197);
        },
        scanGroundItems: async () => [{ id: 1588, count: 1, reachable: true, x: 2763, z: 3197 },
            { id: 1588, count: 1, reachable: true, x: 2777, z: 3198 }],
        sendPickup: async (x: number, z: number, id: number) => {
            expect([x, z, id]).toEqual([2777, 3198, 1588]);
            calls.push('pickup');
            if (data.suppressed-- <= 0) pack.push(id);
            return ok;
        },
    };
    const bot = {
        openBank: async () => {
            expect([player.worldX, player.worldZ]).toEqual([2852, 2953]);
            data.bankOpen = true;
            return ok;
        },
        closeBank: async () => { data.bankOpen = false; return ok; },
        withdrawItem: async (item: { id: number }, count: number, options: { asNote: boolean }) => {
            expect([data.bankOpen, item.id, options.asNote]).toEqual([true, 1577, false]);
            expect(count).toBeLessThanOrEqual(data.bankedCandles);
            calls.push('bank-' + count);
            data.bankedCandles -= count;
            pack.push(...Array(count).fill(1577));
            return ok;
        },
        closeInterface: async () => ok, walkTo: async (x: number, z: number) => move(x, z),
        travelTo: async ({ x, z }: { x: number; z: number }) => move(x, z),
        equipItem: async (item: { id: number }) => { discard(item.id); equipment.push(row(item.id, slot.get(item.id)!)); return ok; },
        talkTo: async ({ id }: { id: number }) => {
            calls.push('talk-' + id);
            if (id === 642) data.choices = [data.stage === 1 ? 'Is there any way I can get the rank of master thief?' : 'I have a candlestick now!'];
            if (id === 790 && data.stage >= 9) pack.push(1584);
            else if (id === 790) data.choices = ["So can you help me get Scarface Pete's candlesticks?", 'I volunteer to undertake that mission!'];
            if (id === 788) data.stage = 10;
            if (id === 792 && data.stage === 10) {
                data.stage = 11; discard(1584); data.choices = ["Well, I'd better sort my new room out."];
            } else if (id === 792) data.choices = ['So what do my duties involve?', 'Anything I can do now?'];
            return ok;
        },
    };
    const ctx = { sdk, bot } as unknown as QuestContext;
    spyOn(partner, 'heroesPartner').mockReturnValue('partner');
    spyOn(partner, 'heroesPartnerStatus').mockImplementation(async () =>
        (data.signal ? { signal: data.signal, key: 1 } : undefined) as Awaited<ReturnType<typeof partner.heroesPartnerStatus>>);
    spyOn(partner, 'syncHeroesPartner').mockImplementation(async (_ctx, signal) => { calls.push(signal); return 'ready' as const; });
    return { ctx, data, calls, player, pack, equipment, move, discard };
}

afterEach(() => mock.restore());

test('Black Arm controller proves each solo checkpoint, preserving earlier quest items and the keyring', async () => {
    const { ctx, data, calls, pack, move, discard } = fixture();
    expect(await continueHeroesBlackArm(ctx, 'black-arm')).toMatchObject({ stage: 7, next: 'disguise' });
    expect(await continueHeroesBlackArm(ctx, 'disguise')).toMatchObject({ stage: 7, next: 'black-arm-outbound', coins: 60 });
    move(2810, 3170);
    data.coins = 30;
    expect(await continueHeroesBlackArm(ctx, 'grubor')).toMatchObject({ stage: 8, position: { x: 2811, z: 3170 } });
    expect(await continueHeroesBlackArm(ctx, 'papers')).toMatchObject({ stage: 9, papers: 1, source: 'trobert' });
    expect(await continueHeroesBlackArm(ctx, 'garv')).toMatchObject({ stage: 10, papers: 1, position: { x: 2774, z: 3188 } });
    expect(await continueHeroesBlackArm(ctx, 'present-papers')).toMatchObject({ stage: 11, papers: 0 });
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({ stage: 11, miscKey: 1, next: 'give-key' });
    discard(1586);
    expect(await continueHeroesBlackArm(ctx, 'cupboard')).toMatchObject({ next: 'keyring' });
    expect(calls.filter(c => c === 'cupboard-ready')).toHaveLength(1);
    expect(data.lures).toBe(2);
    data.signal = 'grip-defeated';
    data.grip = 0;
    data.suppressed = 1;
    expect(await continueHeroesBlackArm(ctx, 'keyring')).toMatchObject({ ring: 1, next: 'treasure' });
    expect(calls.filter(c => c === 'pickup')).toHaveLength(2);
    expect(calls.at(-1)).toBe('keyring-ready');
    expect(await continueHeroesBlackArm(ctx, 'treasure')).toMatchObject({ ring: 1, position: { x: 2764, z: 3197 } });
    expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({ ring: 1, candles: 2, stage: 12, next: 'share-candle' });
    expect(calls.slice(-3)).toEqual(['keyring-door', 'loc-2632', 'loc-2633']);
    await leaveHeroesMansion(ctx);
    expect(calls.slice(-2)).toEqual(['loc-2621', 'loc-2627']);
    discard(1577);
    move(3186, 3385);
    expect(await continueHeroesBlackArm(ctx, 'katrine')).toMatchObject({ stage: 13, candles: 0, armband: 1, next: 'reward' });
    expect(pack).toEqual([1583, 2149, 995, 1588, 1579]);
});

test('Black Arm door retry needs the exact destination and a fresh tick after no movement', async () => {
    const { ctx, calls, data } = fixture(8, 2810, 3170);
    data.suppressed = data.missing = 1;
    expect(await continueHeroesBlackArm(ctx, 'grubor')).toMatchObject({ position: { x: 2811, z: 3170 } });
    expect(calls).toEqual(['loc-2626', 'loc-2626']);
    expect(data.tick).toBeGreaterThan(7);
});

test('Grubor unlocks from the courtyard and the north passage connects the two hideout rooms', async () => {
    const { ctx, calls, player, move } = fixture(7, 2810, 3170);
    const route = await blackArmRooms(ctx);
    expect(gangResume(pages[7]!, await route.current())).toBe('grubor');
    expect(inHideout((await route.current()).player)).toBeFalse();
    const send = ctx.sdk.sendWalk;
    ctx.sdk.sendWalk = async (x,z) => {
        calls.push('direct-' + x + ',' + z);
        return send(x,z);
    };
    const click = ctx.sdk.sendInteractLoc;
    ctx.sdk.sendInteractLoc = async (x,z,id,op) => {
        if (id === 2626) {
            expect([x,z]).toEqual([2811,3170]);
            expect([player.worldX,player.worldZ]).toEqual([calls.includes('talk-790') ? 2811 : 2810,3170]);
        }
        return click(x,z,id,op);
    };
    expect(await continueHeroesBlackArm(ctx, 'grubor')).toMatchObject({ stage: 8, position: { x: 2811,z: 3170 } });
    expect(calls).toEqual(['loc-2626','Four leaved clover.','loc-2626']);
    expect(inHideout((await route.current()).player)).toBeTrue();
    expect(await continueHeroesBlackArm(ctx, 'papers')).toMatchObject({ stage: 9, papers: 1 });
    expect(calls.slice(3,5)).toEqual(['direct-2812,3173','talk-790']);
    expect(inHideout((await route.current()).player)).toBeTrue();
    await route.cross('hideout', false);
    expect([player.worldX,player.worldZ]).toEqual([2810,3170]);
    expect(calls.slice(-2)).toEqual(['direct-2811,3170','loc-2626']);
    move(2809,3174);
    expect(inHideout((await route.current()).player)).toBeTrue();
    move(2809,3173);
    expect(inHideout((await route.current()).player)).toBeFalse();
});

test('The post-ferry approach avoids the Grubor door cut on both sides of the crossing', () => {
    const door = { x: 2811, z: 3170 };
    expect(planRoute(2772,3234,2811,3170,{ arrive: 0 })?.doors).toContainEqual(expect.objectContaining(door));
    expect(planRoute(2772,3234,2807,3167,{ arrive: 0 })?.doors).toEqual([]);
    expect(findLongPath(0,2807,3167,2810,3170)).toEqual([{ x: 2810,z: 3170,level: 0 }]);
    expect(planRoute(2812,3173,2806,3174,{ arrive: 0 })?.doors).toEqual([]);
    expect(findLongPath(0,2811,3170,2812,3173)?.at(-1)).toEqual({ x: 2812,z: 3173,level: 0 });
});

test('Black Arm can resume the papers handoff with Trobert’s spare at J10', async () => {
    const { ctx, calls, pack } = fixture(10, 2774, 3192);
    expect(await continueHeroesBlackArm(ctx, 'present-papers')).toMatchObject({ stage: 11, papers: 0 });
    expect(calls).toContain('talk-790');
    expect(calls).not.toContain('talk-788');
    expect(pack).not.toContain(1584);
});

test('J11 replaces a key lost during journal confirmation and verifies the replacement', async () => {
    const { ctx, calls, pack, discard } = fixture(11, 2774, 3192);
    const open = ctx.sdk.sendClickComponent;
    let reads = 0;
    ctx.sdk.sendClickComponent = async id => {
        if (++reads === 2) discard(1586);
        return open(id);
    };
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({
        next: 'give-key', stage: 11, miscKey: 1, source: 'reissue',
    });
    const request = ['talk-792', 'So what do my duties involve?', 'Anything I can do now?'];
    expect(calls).toEqual([...request, ...request]);
    expect(reads).toBe(3);
    expect(pack).toEqual([1583, 2149, 995, 1586]);
});

test('J11 checks the recipient before requesting a replacement for a missing key', async () => {
    const { ctx, calls, data, discard } = fixture(11, 2774, 3192);
    const open = ctx.sdk.sendClickComponent;
    let reads = 0;
    ctx.sdk.sendClickComponent = async id => {
        if (++reads === 2) {
            discard(1586);
            data.signal = 'phoenix-ready';
        }
        return open(id);
    };
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({
        next: 'cupboard', stage: 11, miscKey: 0, source: 'transferred',
    });
    expect(calls).toEqual(['talk-792', 'So what do my duties involve?', 'Anything I can do now?']);
});

test('J11 refuses a duplicated key at the journal boundary', async () => {
    const { ctx, calls, pack } = fixture(11, 2774, 3192);
    pack.push(1586);
    const open = ctx.sdk.sendClickComponent;
    let reads = 0;
    ctx.sdk.sendClickComponent = async id => {
        if (++reads === 2) pack.push(1586);
        return open(id);
    };
    await expect(continueHeroesBlackArm(ctx, 'misc-key')).rejects.toThrow('exactly one miscellaneous key');
    expect(calls).toEqual([]);
});

test('Black Arm reconciles an already-transferred key before moving to the cupboard', async () => {
    const { ctx, data, calls } = fixture(11, 2774, 3192);
    data.signal = 'side-key';
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({ next: 'give-key', source: 'transferred' });
    data.signal = 'phoenix-ready';
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({ next: 'cupboard', source: 'transferred' });
    expect(calls).toEqual([]);
});

test('A late J11 arrival joins the public keyring pickup without a duplicate key offer or lure', async () => {
    const { ctx, data, calls } = fixture(11, 2784, 3185);
    data.signal = 'grip-defeated';
    data.grip = 0;
    expect(await continueHeroesBlackArm(ctx, 'misc-key')).toMatchObject({
        next: 'keyring', source: 'transferred', position: { x: cupboardStand[0], z: cupboardStand[1] },
    });
    expect(await continueHeroesBlackArm(ctx, 'keyring')).toMatchObject({ next: 'treasure', ring: 1 });
    expect(calls).toEqual(['loc-2627', 'pickup', 'keyring-ready']);
});

test('The J12 chest reissue from a failed trade returns through both doors and keeps the keyring', async () => {
    const { ctx, pack, calls } = fixture(12, 2784, 3185);
    pack.push(1588);
    expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({
        next: 'share-candle', stage: 12, ring: 1, candles: 2, source: 'repeat',
    });
    expect(calls).toEqual(['loc-2627', 'keyring-door', 'loc-2632', 'loc-2633']);
});

test('J12 restores only the missing candles from Shilo and closes the bank before the trade handoff', async () => {
    for (const held of [0, 1]) {
        const { ctx, data, calls, pack } = fixture(12, 2852, 2953);
        pack.push(1588, ...Array(held).fill(1577));
        data.shilo = true;
        data.bankedCandles = 2 - held;
        expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({
            next: 'share-candle', stage: 12, ring: 1, candles: 2, source: 'bank',
        });
        expect(calls).toEqual(['bank-' + (2 - held)]);
        expect(data.bankOpen).toBe(false);
        expect(data.bankedCandles).toBe(0);
    }
});

test('A partial bank withdrawal cannot justify another search or a two-candle handoff', async () => {
    const { ctx, data, calls, pack } = fixture(12, 2852, 2953);
    pack.push(1588);
    data.shilo = true;
    data.bankedCandles = 1;
    await expect(continueHeroesBlackArm(ctx, 'chest')).rejects.toThrow('two candlesticks');
    expect(calls).toEqual(['bank-1']);
    expect(data.bankOpen).toBe(false);
});

test('Leaving the chest routes through the corridor and walks directly to both door approaches', async () => {
    const { ctx, calls, data, pack, player } = fixture(12, 2766, 3198);
    pack.push(1588, 1577, 1577);
    const routed = spyOn(ctx.bot, 'walkTo');
    const direct = spyOn(ctx.sdk, 'sendWalk').mockResolvedValueOnce(ok);
    await leaveHeroesMansion(ctx);
    expect(direct.mock.calls).toEqual([[2764, 3197], [2764, 3197], [2774, 3188]]);
    expect(routed.mock.calls).toEqual([[2774, 3191, 0]]);
    expect(data.tick).toBeGreaterThan(8);
    expect(calls).toEqual(['loc-2621', 'loc-2627']);
    expect([player.worldX, player.worldZ]).toEqual([2774, 3187]);
    expect(pack.slice(-3)).toEqual([1588, 1577, 1577]);
});

test('A delayed approach from the mansion corridor cannot open 2627 until standing on its north side', async () => {
    const { ctx, calls, data, pack, player } = fixture(12, 2774, 3190);
    pack.push(1588, 1577, 1577);
    const routed = spyOn(ctx.bot, 'walkTo');
    const direct = spyOn(ctx.sdk, 'sendWalk').mockResolvedValueOnce(ok);
    const open = ctx.sdk.sendInteractLoc.bind(ctx.sdk);
    spyOn(ctx.sdk, 'sendInteractLoc').mockImplementation(async (...args) => {
        expect([player.worldX, player.worldZ, player.level]).toEqual([2774,3188,0]);
        expect(args).toEqual([2774,3187,2627,1]);
        return open(...args);
    });
    await leaveHeroesMansion(ctx);
    expect(data.tick).toBeGreaterThan(8);
    expect(routed).not.toHaveBeenCalled();
    expect(direct.mock.calls).toEqual([[2774,3188], [2774,3188]]);
    expect(calls).toEqual(['loc-2627']);
    expect([player.worldX,player.worldZ]).toEqual([2774,3187]);
    await leaveHeroesMansion(ctx);
    expect(calls).toEqual(['loc-2627']);
});

test('The interior corridor leaves the ordinary door to the walker and keeps Garv’s door out of its route', () => {
    const corridor = planRoute(2763,3197,2774,3191,{ level: 0, arrive: 0 });
    expect(corridor?.doors?.map(door => [door.x,door.z])).toEqual([[2767,3194]]);
    expect(findLongPath(0,2774,3191,2774,3188)).toEqual([{ x: 2774, z: 3188, level: 0 }]);
    expect(planRoute(2774,3191,2774,3188,{ level: 0, arrive: 0 })?.doors).toEqual([]);
});

test('A late exit during the next door scan cannot dispatch a second interaction from the far side', async () => {
    const { ctx, calls, data, move, pack, player } = fixture(12, 2764, 3197);
    pack.push(1588, 1577, 1577);
    data.suppressed = 1;
    const scan = ctx.sdk.scanNearbyLocs.bind(ctx.sdk);
    let scans = 0;
    spyOn(ctx.sdk, 'scanNearbyLocs').mockImplementation(async radius => {
        const locs = await scan(radius);
        if (++scans === 2) move(2763, 3197);
        return locs;
    });
    await leaveHeroesMansion(ctx);
    expect(calls).toEqual(['loc-2621', 'loc-2627']);
    expect([player.worldX, player.worldZ]).toEqual([2774, 3187]);
});

test('A delayed chest search can award both candles after the initial dialogue check', async () => {
    const { ctx, calls, data, pack } = fixture(11, 2766, 3198);
    pack.push(1588);
    data.chest = 2633;
    data.suppressed = 1;
    let delayed = 0;
    data.advance = () => {
        if (calls.includes('loc-2633') && ++delayed === 5) {
            data.stage = 12;
            pack.push(1577, 1577);
        }
    };
    expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({ stage: 12, candles: 2, ring: 1, source: 'search' });
    expect(calls).toEqual(['loc-2633']);
});

test('A suppressed search is retried only if the chest is still open and the pack is unchanged', async () => {
    const { ctx, calls, data, pack } = fixture(11, 2766, 3198);
    pack.push(1588);
    data.chest = 2633;
    data.suppressed = 1;
    expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({ stage: 12, candles: 2, ring: 1, source: 'search' });
    expect(calls).toEqual(['loc-2633', 'loc-2633']);
});

test('A single candle cannot establish a resumed two-candle handoff', async () => {
    const { ctx, pack, calls } = fixture(12, 2766, 3198);
    pack.push(1588, 1577);
    await expect(continueHeroesBlackArm(ctx, 'chest')).rejects.toThrow('two candlesticks');
    expect(calls).toEqual([]);
});

test('Treasure room paths reach the usable face of the chest and the exact door tile', () => {
    // m43_49 places the 1×1 candle chest at angle 2 with forceapproach=north.
    expect(isTileWalkable(0, 2766, 3198)).toBe(true);
    expect(reachedLoc(0, 2766, 3198, 2766, 3199, 1, 1, 2, 10, 14)).toBe(true);
    expect(reachedLoc(0, 2765, 3199, 2766, 3199, 1, 1, 2, 10, 14)).toBe(false);
    expect(findLongPath(0, 2764, 3197, 2766, 3198).at(-1)).toEqual({ x: 2766, z: 3198, level: 0 });
    expect(findLongPath(0, 2766, 3198, 2764, 3197).at(-1)).toEqual({ x: 2764, z: 3197, level: 0 });
});

test('Entering on 2621 walks directly to the chest without auto-opening the exit', async () => {
    const { ctx, calls, pack } = fixture(11, 2764, 3197);
    pack.push(1588);
    const routed = spyOn(ctx.bot, 'walkTo');
    const direct = spyOn(ctx.sdk, 'sendWalk').mockResolvedValueOnce(ok);
    expect(await continueHeroesBlackArm(ctx, 'chest')).toMatchObject({
        position: { x: 2766, z: 3198 }, next: 'share-candle', candles: 2, ring: 1, stage: 12,
    });
    expect(direct.mock.calls).toEqual([[2766, 3198], [2766, 3198]]);
    expect(routed).not.toHaveBeenCalled();
    expect(calls).toEqual(['loc-2632', 'loc-2633']);
});

test('A respawned Grip needs a renewed Phoenix handshake before the next lure', async () => {
    const { ctx, calls, data } = fixture(11, ...cupboardStand);
    data.lures = 1;
    const sync = spyOn(partner, 'syncHeroesPartner').mockResolvedValueOnce('retry').mockResolvedValueOnce('ready');
    await continueHeroesBlackArm(ctx, 'cupboard');
    expect(sync.mock.calls.map(([, signal]) => signal)).toEqual(['cupboard-ready', 'cupboard-ready']);
    expect(calls.filter(c => c === 'loc-2636')).toHaveLength(1);
});

test('Grip can reach the window fourteen ticks after Open without a second cupboard search', async () => {
    const { ctx, data, calls } = fixture(11, ...cupboardStand);
    const route = await blackArmRooms(ctx);
    const open = ctx.sdk.sendInteractLoc.bind(ctx.sdk);
    data.tick = 19;
    // The guard speaks on 21, the player chooses on 23 and continues on 25.
    spyOn(ctx.sdk, 'sendInteractLoc').mockImplementationOnce(async (...args) => {
        const result = await open(...args);
        data.choices = [];
        return result;
    });
    data.advance = () => {
        if (data.tick === 21) data.choices = ['Click here to continue',
            "He won't notice me having a quick look.", 'Click here to continue'];
        if (data.tick === 33) data.grip = 3198;
    };
    expect(await summonGrip(ctx, route)).toMatchObject({ tick: 33, cupboard: 2635, x: 2777, z: 3198 });
    expect(calls).toEqual(['cupboard-ready', 'loc-2635', 'Click here to continue',
        "He won't notice me having a quick look.", 'Click here to continue']);
});

test('A late window arrival after two cupboard choices needs no third search', async () => {
    const { ctx, data, calls } = fixture(11, ...cupboardStand);
    const route = await blackArmRooms(ctx);
    const observe = route.observe;
    let secondEnd: number | undefined;
    route.observe = async tick => {
        if (data.lures === 2) secondEnd ??= tick;
        await observe(tick);
    };
    // Grip stays at (2774,3197) past the ordinary wait, without returning south.
    data.advance = () => {
        if (data.lures) data.grip = secondEnd !== undefined && data.tick >= secondEnd + 18 ? 3198 : 3197;
    };
    const lure = await summonGrip(ctx, route);
    expect(secondEnd).toBeDefined();
    expect(lure).toMatchObject({ tick: secondEnd! + 18, cupboard: 2636, x: 2777, z: 3198 });
    const look = "He won't notice me having a quick look.";
    expect(calls).toEqual(['cupboard-ready', 'loc-2635', look, 'loc-2636', look]);
});

test('The last observed tile of the lured Grip selects the keyring after he steps away', async () => {
    const { ctx, data, calls, pack } = fixture(11, ...cupboardStand);
    const route = await blackArmRooms(ctx);
    data.lures = 1;
    const lure = await summonGrip(ctx, route);
    expect([lure.x, lure.z]).toEqual([2777,3198]);
    const state = ctx.sdk.getState.bind(ctx.sdk);
    spyOn(ctx.sdk, 'getState').mockImplementation(() => {
        const s = state()!;
        const grip = s.nearbyNpcs.find(n => n.index === lure.index);
        if (grip) Object.assign(grip, { tileX: 2776, tileZ: 3197, inCombat: true });
        return s;
    });
    data.advance = () => { data.grip = 0; data.signal = 'grip-defeated'; };
    const decoys = await ctx.sdk.scanGroundItems(10);
    // The old window tile has a reachable keyring, as does a different
    // tile in range. Neither is the observed final tile of this Grip.
    spyOn(ctx.sdk, 'scanGroundItems').mockResolvedValue([...decoys,
        { ...decoys[0]!, x: 2777, z: 3199 }, { ...decoys[0]!, x: 2776, z: 3197 }]);
    const pickup = spyOn(ctx.sdk, 'sendPickup').mockImplementation(async (_x, _z, id) => {
        pack.push(id);
        return ok;
    });
    expect(await collectGripKeyring(ctx, route)).toBe('drop');
    expect(pickup.mock.calls).toEqual([[2776,3197,1588]]);
    expect(calls.at(-1)).toBe('keyring-ready');
    expect(data.lures).toBe(2);
});

test('Black Arm rejects wrong-gang pages, missing protection and a changed life', async () => {
    const { ctx, data, calls, discard, player } = fixture();
    data.override = 'I worked with the Phoenix Gang when I was searching for the Shield of Arrav.';
    await expect(continueHeroesBlackArm(ctx, 'black-arm')).rejects.toThrow('Unexpected');
    const route = await blackArmRooms(ctx);
    discard(2149);
    await expect(route.current()).rejects.toThrow('2149');
    player.lifeId++;
    await expect(route.current()).rejects.toThrow('Player or quest changed');
    expect(calls).toEqual([]);
});

test('Black Arm only accepts the plain disguise in the proper slots', async () => {
    const { ctx, data, pack, equipment } = fixture(7);
    const wrong = equipment.pop()!;
    equipment.push({ ...wrong, id: 1075 });
    expect(wearingBlackArmour(await (await blackArmRooms(ctx)).current())).toBe(false);
    equipment.pop();
    pack.push(wrong.id);
    data.coins = 30;
    const pieces = await prepareHeroesDisguise(ctx, { fares: 30 });
    expect(pieces).toContainEqual({ id: 1077, slot: 7, source: 'held' });
    data.defence = 9;
    await expect(prepareHeroesDisguise(ctx)).rejects.toThrow('Defence 10');
});

test('A J7 restart upstairs at Valaine stays in disguise until the guild exit is confirmed', async () => {
    const { ctx, player, move } = fixture(7, 3193, 3361);
    player.level = 1;
    const state = async () => (await blackArmRooms(ctx)).current();
    expect(gangResume(pages[7]!, await state())).toBe('disguise');
    await expect(prepareHeroesDisguise(ctx)).rejects.toThrow('Champions’ Guild exit');
    move(3193, 3361);
    ctx.bot.travelTo = async ({ x,z,level }) => { player.level = level; return move(x,z); };
    await prepareHeroesDisguise(ctx);
    expect([player.worldX,player.worldZ,player.level]).toEqual([3191,3364,0]);
    expect(gangResume(pages[7]!, await state())).toBe('black-arm-outbound');
    move(2775, 3234);
    player.level = 1;
    expect(gangResume(pages[7]!, await state())).toBe('black-arm-outbound');
    const path = planMultiLevel({ x: 3193, z: 3361, level: 1 }, { x: 3191, z: 3364, level: 0 });
    expect(path?.find(leg => leg.portal)?.portal).toMatchObject({ locId: 1723, x: 3188, z: 3355 });
});

for (const banked of [false, true]) test('Valaine sells the plain helm with both fares reserved from ' +
        (banked ? 'banked' : 'carried') + ' coins', async () => {
    const { ctx, player, data, calls, pack, discard, equipment, move } = fixture(7);
    equipment.splice(0, 1);
    data.coins = banked ? 0 : 1432;
    if (banked) discard(995);
    let cash = banked ? 1432 : 0, open = false;
    const get = ctx.sdk.getState;
    const helm = { ...row(1165, 1), buyPrice: 1372 };
    Object.assign(ctx.sdk, {
        getBankItems: () => cash ? [{ ...row(995,0), count: cash }] : [],
        getState: () => ({ ...get(), shop: { isOpen: open, shopItems: [helm] },
            nearbyNpcs: [{ ...npc(536,3193,3361), name: 'Valaine', optionsWithIndex: [{ opIndex: 3, text: 'Trade' }] }] }),
    });
    Object.assign(ctx.bot, {
        openBank: async () => { data.bankOpen = true; player.level = 0; return move(3253,3420); },
        withdrawItem: async (item: { id: number }, amount: number) => {
            expect([data.bankOpen,open,item.id,amount,cash]).toEqual([true,false,995,1432,1432]);
            calls.push('withdraw');
            cash -= amount;
            data.coins += amount;
            pack.push(995);
            return ok;
        },
        openShop: async () => {
            expect([player.level,data.bankOpen]).toEqual([1,false]);
            calls.push('open');
            open = true;
            return ok;
        },
        closeShop: async () => { open = false; return ok; },
        buyFromShop: async (item: typeof helm, count: number) => {
            expect([item.id,count,open,data.coins]).toEqual([1165,1,true,1432]);
            calls.push('buy');
            data.coins -= item.buyPrice;
            pack.push(item.id);
            return ok;
        },
    });
    ctx.bot.travelTo = async ({ x,z,level }) => { player.level = level; return move(x,z); };
    expect(await continueHeroesBlackArm(ctx, 'disguise')).toMatchObject({
        stage: 7, next: 'black-arm-outbound', coins: 60, position: { x: 3191, z: 3364, level: 0 },
    });
    expect(calls).toEqual(banked ? ['open','withdraw','open','buy'] : ['open','buy']);
    expect(pack).toEqual([1583,2149,995]);
    expect(equipment).toContainEqual(row(1165,0));
});

test('Black Arm checks inventory space and rejects partial chest gains or an unshared pair', async () => {
    const { ctx, data, pack, calls } = fixture(11, 2766, 3198);
    pack.push(1588);
    while (pack.length < 27) pack.push(379);
    await expect(continueHeroesBlackArm(ctx, 'chest')).rejects.toThrow('two free slots');
    expect(calls).toEqual([]);
    pack.pop();
    data.loot = 1;
    await expect(continueHeroesBlackArm(ctx, 'chest')).rejects.toThrow('did not yield two');
    pack.push(1577);
    await expect(continueHeroesBlackArm(ctx, 'katrine')).rejects.toThrow('Share one');
});

test('A missed Grip window across the journal read reuses the authenticated cupboard handoff', async () => {
    const { ctx, data, calls } = fixture(11, ...cupboardStand);
    data.lures = 1;
    await continueHeroesBlackArm(ctx, 'cupboard');
    data.grip = 3192;
    let ticks = 0;
    data.advance = () => {
        if (data.lures > 2 && ++ticks >= 5) {
            data.grip = 0;
            data.signal = 'grip-defeated';
        }
    };
    expect(await continueHeroesBlackArm(ctx, 'keyring')).toMatchObject({ ring: 1, source: 'drop' });
    expect(calls.filter(c => c === 'cupboard-ready')).toHaveLength(1);
    expect(calls.filter(c => c === 'loc-2636')).toHaveLength(2);
    expect(calls).not.toContain('retry-lure');
});

test('An expired public keyring needs a second lure and defeat before the pickup acknowledgement', async () => {
    const { ctx, data, calls, pack } = fixture(11, ...cupboardStand);
    data.lures = 1;
    await continueHeroesBlackArm(ctx, 'cupboard');
    data.grip = 0;
    data.signal = 'grip-defeated';
    const pickup = ctx.sdk.sendPickup;
    ctx.sdk.sendPickup = async (x, z, id) => {
        expect([x, z, id]).toEqual([2777, 3198, 1588]);
        ctx.sdk.sendPickup = pickup;
        data.grip = 3192;
        calls.push('expired');
        return { success: false, message: 'Expired before pickup' };
    };
    let ticks = 0;
    data.advance = () => {
        if (data.lures > 2 && ++ticks >= 5) data.grip = 0;
    };
    expect(await continueHeroesBlackArm(ctx, 'keyring')).toMatchObject({
        ring: 1, source: 'retry', next: 'treasure', stage: 11,
    });
    expect(calls.filter(v => !v.startsWith('He won'))).toEqual([
        'cupboard-ready', 'loc-2636', 'expired', 'retry-lure', 'cupboard-ready', 'loc-2636', 'pickup', 'keyring-ready',
    ]);
    expect(pack).toEqual([1583, 2149, 995, 1588]);
});

test('The cupboard is approached from an accessible tile on the usable face of its rotated footprint', () => {
    const [x, z] = cupboardStand;
    expect(isTileWalkable(0, 2776, 3196)).toBe(false);
    expect(isTileWalkable(0, x, z)).toBe(true);
    // gripcbshut and gripcbopen are both 1×2, shape 10, angle 3, forceapproach=east.
    expect(reachedLoc(0, x, z, 2775, 3196, 1, 2, 3, 10, 13)).toBe(true);
    expect(findLongPath(0, 2774, 3188, x, z).at(-1)).toEqual({ x, z, level: 0 });
});

test('Without a stop, the gang dispatcher takes Black Arm from J1 to J13 across both voyages and trades', async () => {
    const { ctx, data, calls, move, discard, pack, equipment, player } = fixture();
    const handoffs: string[] = [];
    for (const piece of equipment.splice(0)) pack.push(piece.id);
    // Travel and the bilateral trade protocol have separate tests. Keep the
    // actual journal, stage dispatch, doors, dialogues and item checks here.
    spyOn(voyage, 'continueHeroesGangTravel').mockImplementation(async (_ctx, step) => {
        const outbound = step === 'black-arm-outbound';
        expect(step).toBe(outbound ? 'black-arm-outbound' : 'black-arm-return');
        expect(data.stage).toBe(outbound ? 7 : 12);
        expect(equipment.map(i => [i.slot, i.id])).toEqual([[0, 1165], [4, 1125], [7, 1077]]);
        expect(data.coins).toBe(outbound ? 60 : 30);
        if (!outbound) expect(pack.filter(id => id === 1577)).toHaveLength(1);
        data.coins -= 30;
        if (!data.coins) discard(995);
        if (outbound) move(2810, 3170);
        else move(3186, 3385);
        handoffs.push(step);
        return { step, next: outbound ? 'grubor' : 'katrine', stage: outbound ? 7 : 12, route: 'brimhaven',
            cost: 30, coins: data.coins, lifeId: player.lifeId, tick: data.tick } as const;
    });
    spyOn(trade, 'continueHeroesPartner').mockImplementation(async (_ctx, step) => {
        const key = step === 'give-key';
        expect(step).toBe(key ? 'give-key' : 'share-candle');
        const id = key ? 1586 : 1577;
        expect(pack.filter(i => i === id)).toHaveLength(key ? 1 : 2);
        expect(data.stage).toBe(key ? 11 : 12);
        await leaveHeroesMansion(ctx);
        move(2784, 3185);
        discard(id);
        handoffs.push(step);
        return { next: key ? 'cupboard' : 'black-arm-return', source: 'partner', partner: 'partner',
            itemId: id, count: key ? 0 : 1, balances: { mine: key ? 0 : 1, theirs: 1 },
            position: { x: 2784, z: 3185, level: 0 }, lifeId: player.lifeId, tick: data.tick, questPoints: 55 } as const;
    });
    let ticks = 0;
    data.advance = () => {
        if (data.lures === 2 && ++ticks === 5) {
            data.grip = 0;
            data.signal = 'grip-defeated';
        }
    };
    await continueHeroesGang(ctx, pages[1]!);
    expect(handoffs).toEqual(['black-arm-outbound', 'give-key', 'share-candle', 'black-arm-return']);
    expect(data.stage).toBe(13);
    expect(pack).toEqual([1583, 2149, 1588, 1579]);
    const count = calls.length;
    await continueHeroesGang(ctx, pages[13]!);
    expect(calls).toHaveLength(count);
});
