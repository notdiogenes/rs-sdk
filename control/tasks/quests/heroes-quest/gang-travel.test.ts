import { test, expect } from 'bun:test';
import { randomUUID } from 'node:crypto';
import type { QuestContext } from '../shared';
import { continueHeroesGangTravel, crossHeroesFerry, openHeroesGangBank, MissingHeroesCandle, type HeroesGangTravelStep } from './gang-travel';
import { openHeroesPartner } from './gang-partner-sync';
import { continueHeroesPhoenix } from './phoenix';

const pages = {
    'phoenix-outbound': 'I spoke to Straven about the Master Thieves Armband.',
    'phoenix-return': 'I killed Grip and got the Treasure Room key for them.',
    'black-arm-outbound': "I spoke to Katrine about the master thief's armband.",
    'black-arm-return': 'With the help of a Phoenix Gang member who killed Grip',
};
const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number, count = 1) => ({ id, slot, name: 'Item ' + id, count });
const sailor = (id: number) => ({ id, index: id + 1000, name: 'Sailor', x: 0, z: 0, distance: 2, reachable: true,
    optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] });
const plank = (id: number, x: number, z: number) => ({ id, level: 1, x, z, reachable: true,
    optionsWithIndex: [{ opIndex: 1, text: 'Cross' }] });

function fixture(step: HeroesGangTravelStep = 'black-arm-outbound') {
    const returning = step.endsWith('return');
    const player = { name: 'herotest', worldX: returning ? 2772 : 2683, worldZ: returning ? 3232 : 3272, level: 0,
        hp: 70, maxHp: 70, lifeId: 1, isDead: false, animId: -1, combat: { inCombat: false } };
    const set = (worldX: number, worldZ: number, level = 0) => Object.assign(player, { worldX, worldZ, level });
    const calls: string[] = [];
    const worn = [row(1165,0), row(1125,4), row(1077,7)];
    const money = row(995,0,returning ? 30 : 60);
    const pack = [money, row(1583,1), row(2149,2), ...(returning ? [row(1577,3)] :
        [row(556,3,55),row(558,4,55),...Array.from({length:8},(_,i) => row(379,i+5))])];
    const bank: typeof pack = [];
    const data = { tick: 1, page: pages[step], qp: 55, sailing: 0, crossing: 0, dialog: '', listeners: 0,
        reject: 0, cost: 30, skip: 0, hidePrimary: false, hideAll: false, bankOpen: false, shilo: false,
        planted: false, fallback: false, update: () => {}, onTalk: () => {}, onLand: () => {}, scans: 0 };
    const dialog = () => ({ isOpen: !!data.dialog, isWaiting: false,
        options: (data.dialog === 'outbound' ? ["I'd rather go to Crandor Isle.", 'Yes please.'] :
            data.dialog === 'journey' ? ['Can I journey on this ship?', 'Does Karamja have unusual customs then?'] :
            data.dialog === 'search' ? ['Why?', 'Search away, I have nothing to hide.'] :
            data.dialog === 'pay' ? ['Ok.', "Oh, I'll not bother then."] : []).map((text,index) => ({ index, text })) });
    const inventory = () => pack.filter(i => i.count).map(i => ({ ...i }));
    const state = () => ({ inGame: true, player: { ...player }, tick: data.tick, inventory: inventory(), equipment: worn,
        nearbyNpcs: data.hideAll || data.hidePrimary && !data.fallback ? [] :
            (player.worldZ === 3190 ? [794] : returning ? [380] : data.fallback ? [376,377,378] : [381]).map(sailor),
        questJournal: data.sailing ? undefined : { 7363: 'in-progress', 7376: data.shilo ? 'complete' : 'not-started' },
        questPoints: data.sailing ? undefined : data.qp, dialog: dialog(), modalOpen: !!data.sailing,
        modalInterface: data.sailing ? 3281 : -1, openQuestJournal: { title: "Heroes' Quest", text: data.page },
        skills: [], prayers: { prayerLevel: 43, prayerPoints: 43, activePrayers: Array(15).fill(false) } });
    function advance() {
        if (++data.tick > 180) throw new Error('Unexpected observation loop');
        if (data.sailing && --data.sailing === 0) {
            if (returning) data.fallback ? set(3032,3217,1) : set(2683,3268,1);
            else data.fallback ? set(2956,3143,1) : set(2775,3234,1);
            data.dialog = 'arrival';
        }
        if (data.crossing && --data.crossing === 0) {
            if (returning) data.fallback ? set(3029,3217) : set(2683,3271);
            else data.fallback ? set(2956,3146) : set(2772,3234);
            data.onLand();
        }
        data.update();
    }
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: inventory, getDialog: dialog,
            isBankOpen: () => data.bankOpen, getBankItems: () => bank.filter(i => i.count),
            waitForTicks: async (n: number) => { while (n-- > 0) advance(); return state(); },
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                advance();
                queueMicrotask(() => notify(state()));
                return () => data.listeners--;
            },
            sendWalk: async (x: number, z: number) => { set(x, z); advance(); return ok; },
            sendClickComponent: async () => { advance(); return ok; },
            waitForCondition: async (predicate: (s: ReturnType<typeof state>) => boolean) => {
                if (!predicate(state())) throw new Error('Unverified effect');
                return state();
            },
            sendTalkToNpc: async (index: number) => {
                calls.push('talk-' + index);
                data.onTalk();
                if (data.reject-- > 0) return { success: false, message: 'interrupt' };
                data.dialog = returning ? 'journey' : 'outbound';
                return ok;
            },
            clickDialogByText: async (re: RegExp) => {
                calls.push('choose-' + dialog().options.find(o => re.test(o.text))?.text);
                if (data.dialog === 'journey') data.dialog = data.planted ? 'pay' : 'search';
                else if (data.dialog === 'search') data.dialog = 'pay';
                else {
                    data.dialog = '';
                    data.sailing = 18;
                    money.count -= data.cost;
                }
                return ok;
            },
            sendClickDialog: async () => { data.dialog = ''; return ok; },
            scanNearbyLocs: async () => {
                data.scans++;
                return [plank(2086,2683,3269),plank(2088,2774,3234),plank(2082,2956,3144),plank(2084,3031,3217),
                    { ...plank(1754,3244,3383), level: 0 }, { ...plank(2405,3244,9783), level: 0 },
                    { ...plank(2628,2788,3189), level: 0 }];
            },
            sendInteractLoc: async (...args: number[]) => {
                calls.push('cross-' + args.join(','));
                if (args[2] === 1754) { advance(); set(3244,9782); return ok; }
                if (args[2] === 2405) { advance(); set(3244,3382); return ok; }
                if (args[2] === 2628) { advance(); set(2788,3190); return ok; }
                if (data.skip-- <= 0) data.crossing = 3;
                return { success: false, message: 'delayed' };
            },
        },
        bot: {
            closeInterface: async () => ok,
            talkTo: async ({ id }: { id: number }) => {
                if (id !== 794 || player.worldZ !== 3190) throw new Error('Unexpected NPC before Charlie');
                calls.push('charlie');
                data.page = "Charlie told me about a secret door into Scarface Pete's hideout.";
                advance();
                return ok;
            },
            walkTo: async (x: number, z: number) => {
                calls.push('walk-' + [x,z].join(','));
                if (x === 3029 || x === 2954) data.fallback = true;
                set(x,z);
                return ok;
            },
            travelTo: async ({ x,z }: { x: number; z: number }) => { set(x,z); return ok; },
            openBank: async () => { data.bankOpen = true; return ok; },
            closeBank: async () => { data.bankOpen = false; return ok; },
            depositItem: async (item: typeof money) => {
                bank.push(item);
                pack.splice(pack.findIndex(i => i.id === item.id), 1);
                calls.push('deposit-' + item.id);
                return ok;
            },
            withdrawItem: async (item: typeof money, amount: number) => {
                item.count -= amount;
                const held = pack.find(i => i.id === item.id);
                if (item.id === 379) {
                    for (let n = 0; n < amount; n++) pack.push(row(379,pack.length));
                } else if (held) held.count += amount;
                else pack.push(row(item.id, pack.length, amount));
                calls.push('withdraw-' + item.id);
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, data, calls, player, pack, money, bank, worn, set, run: () => continueHeroesGangTravel(ctx,step) };
}

test('Barnaby pays once despite interrupted talk and an unacknowledged plank, with both fares reserved', async () => {
    const { data, calls, run, money, bank } = fixture();
    data.reject = 1;
    data.skip = 1;
    money.count = 25;
    bank.push(row(995,0,100));
    expect(await run()).toMatchObject({ route: 'brimhaven', cost: 30, coins: 30, next: 'grubor' });
    expect(calls).toEqual(['withdraw-995','talk-1381','talk-1381','choose-Yes please.',
        'cross-2774,3234,2088,1','cross-2774,3234,2088,1','walk-2807,3167']);
    expect(bank[0]!.count).toBe(65);
    expect(data.listeners).toBe(0);
});

test('Port Sarim fallback uses a seaman with the competing Tobias clue and verifies Musa Point', async () => {
    const { data, calls, run, pack } = fixture('phoenix-outbound');
    data.hidePrimary = true;
    pack.push(row(3496,14));
    expect(await run()).toMatchObject({ next: 'alfonse', route: 'karamja', cost: 30, coins: 30 });
    expect(calls).toEqual(['walk-3029,3217','talk-1377','choose-Yes please.',
        'cross-2956,3144,2082,1','walk-2793,3188']);
});

test('J2 after a death rebuilds both rune stacks and eight meals before reserving the two fares', async () => {
    const f = fixture('phoenix-outbound');
    f.set(3221,3218);
    f.player.lifeId = 2;
    f.pack.splice(1);
    f.worn.length = 0;
    f.money.count = 0;
    f.bank.push(row(379,0,8),row(556,1,55),row(558,2,55),row(995,3,60));
    expect(f.ctx.sdk.getInventory()).toHaveLength(0);
    expect(await f.run()).toMatchObject({ stage: 2, lifeId: 2, next: 'alfonse', coins: 30, cost: 30 });
    expect(f.calls.filter(c => c.startsWith('withdraw-') || c.startsWith('talk-'))).toEqual([
        'withdraw-379', 'withdraw-556', 'withdraw-558', 'withdraw-995', 'talk-1381',
    ]);
    expect(f.ctx.sdk.getInventory().filter(i => i.id === 379)).toHaveLength(8);
    expect(f.bank.every(i => i.count === 0)).toBe(true);
    expect(f.data.bankOpen).toBe(false);
});

test('J2 preserves held coins, partial rune stacks and quest items while restocking only the deficits', async () => {
    const f = fixture('phoenix-outbound');
    f.set(3246,9781);
    f.pack.pop();
    f.pack[3]!.count = 54;
    f.bank.push(row(379,0,10),row(556,1,50),row(558,2,10));
    expect(await f.run()).toMatchObject({ next: 'alfonse', coins: 30 });
    expect(f.calls.filter(c => c.startsWith('withdraw-'))).toEqual(['withdraw-379','withdraw-556']);
    expect(f.bank.map(i => i.count)).toEqual([9,49,10]);
    expect(f.calls.filter(c => c.includes('2405'))).toHaveLength(1);
    expect(f.ctx.sdk.getInventory().map(i => i.id)).toEqual(expect.arrayContaining([1583,2149]));
});

test('J3 after a mainland death restores stock and reaches Charlie without repeating Alfonse or Straven', async () => {
    const f = fixture('phoenix-outbound');
    f.set(3221,3218);
    f.player.lifeId = 2;
    f.data.page = "Then I told Alfonse the password 'Gherkin'.";
    f.pack.splice(1);
    f.worn.length = 0;
    f.money.count = 0;
    f.bank.push(row(379,0,8),row(556,1,55),row(558,2,55),row(995,3,60));
    openHeroesPartner(f.ctx, 'phoenix', { SERVER: 'test', RS_ACTIVITY_HEROES_RUN: randomUUID(),
        RS_ACTIVITY_HEROES_PARTNER: 'bherotest' });
    expect(await continueHeroesPhoenix(f.ctx,'charlie')).toMatchObject({ stage: 4, lifeId: 2, next: 'side-key',
        air: 55, mind: 55, meals: 8 });
    expect(f.calls.filter(c => c.startsWith('talk-'))).toEqual(['talk-1381']);
    expect(f.calls.slice(-2)).toEqual(['cross-2788,3189,2628,1','charlie']);
    expect(f.money.count).toBe(30);
    expect(f.data.bankOpen).toBe(false);
});

test('a changed life, journal, quest item or false withdrawal blocks J2 departure during restock', async () => {
    for (const fault of ['life','journal','item','balance']) {
        const f = fixture('phoenix-outbound');
        f.pack[3]!.count = 54;
        f.bank.push(row(556,0,1));
        const withdraw = f.ctx.bot.withdrawItem.bind(f.ctx.bot);
        f.ctx.bot.withdrawItem = async (...args) => {
            const result = await withdraw(...args);
            if (fault === 'life') f.player.lifeId++;
            if (fault === 'journal') f.data.page = pages['black-arm-outbound'];
            if (fault === 'item') f.pack.splice(1,1);
            if (fault === 'balance') f.bank[0]!.count++;
            return result;
        };
        await expect(f.run()).rejects.toThrow();
        expect(f.calls).toEqual(['withdraw-556']);
        expect(f.money.count).toBe(60);
    }
});

test('return via Brimhaven Customs, with exact candlestick, rum deposits and optional search', async () => {
    for (const planted of [true,false]) {
        const { data, calls, run, pack, bank } = fixture('black-arm-return');
        data.planted = planted;
        data.shilo = true;
        bank.push(pack.pop()!);
        pack.push(row(431,3),row(3164,4));
        expect(await run()).toMatchObject({ next: 'katrine', route: 'brimhaven', cost: 30, coins: 0 });
        expect(calls).toEqual(['walk-2852,2953','deposit-431','deposit-3164','withdraw-1577','walk-2772,3232',
            'talk-1380','choose-Can I journey on this ship?',...(planted ? [] : ['choose-Search away, I have nothing to hide.']),
            'choose-Ok.','cross-2683,3269,2086,1','walk-3186,3385']);
        expect(pack.find(i => i.id === 1577)?.count).toBe(1);
    }
});

test('Phoenix restock before a trade can use the Musa Point return but does not claim Straven', async () => {
    const { ctx, data, pack, calls } = fixture('phoenix-return');
    pack.pop();
    data.hidePrimary = true;
    expect(await crossHeroesFerry(ctx,'return','phoenix')).toEqual({ route: 'karamja', cost: 30 });
    expect(calls.at(-1)).toBe('cross-3031,3217,2084,1');
});

test('J7 stops outside Grubor after a suppressed final approach and resumes without another click', async () => {
    const { ctx, set, calls, player, data, money, run } = fixture();
    set(2772,3234);
    money.count = 90;
    const sent: number[] = [];
    const walk = ctx.sdk.sendWalk;
    ctx.sdk.sendWalk = async (x,z) => {
        expect([player.worldX,player.worldZ,x,z]).toEqual([2807,3167,2810,3170]);
        sent.push(data.tick);
        return sent.length === 1 ? ok : walk(x,z);
    };
    expect(await run()).toMatchObject({ next: 'grubor',stage: 7,cost: 0,coins: 90 });
    expect([player.worldX,player.worldZ,player.level]).toEqual([2810,3170,0]);
    expect(sent).toHaveLength(2);
    expect(sent[1]! - sent[0]!).toBeGreaterThanOrEqual(8);
    expect(await run()).toMatchObject({ next: 'grubor',cost: 0,coins: 90 });
    expect(calls).toEqual(['walk-2807,3167']);
    expect(sent).toHaveLength(2);
});

test('resume in flight, on deck or already ashore without purchasing a second fare', async () => {
    for (const mode of ['flight','deck','shore']) {
        const { set, calls, money, run, data } = fixture();
        money.count = 30;
        if (mode === 'flight') data.sailing = 7;
        if (mode === 'deck') set(2775,3234,1);
        if (mode === 'shore') set(2772,3234);
        expect(await run()).toMatchObject({ next: 'grubor', cost: 0, coins: 30 });
        expect(calls).toEqual([...(mode === 'shore' ? [] : ['cross-2774,3234,2088,1']),'walk-2807,3167']);
        expect(data.listeners).toBe(0);
    }
});

test('reject substitutes, missing prerequisites and wrong gang or plane before travel', async () => {
    for (const fault of ['trim','journal','deck','extra','note','rum']) {
        const f = fixture(['trim','journal','deck'].includes(fault) ? 'black-arm-outbound' : 'black-arm-return');
        if (fault === 'trim') f.worn[0]!.id = 2587;
        if (fault === 'journal') f.data.page = pages['phoenix-outbound'];
        if (fault === 'deck') f.set(2775,3235,1);
        if (fault === 'extra') f.pack.push(row(1577,4));
        if (fault === 'note') f.pack[3]!.id = 1578;
        if (fault === 'rum') f.pack.push(row(431,4));
        await expect(f.run()).rejects.toThrow();
        expect(f.calls).toEqual([]);
    }
});

test('missing candle reports verified empty bank separately from inaccessible bank', async () => {
    for (const shilo of [true,false]) {
        const f = fixture('phoenix-return');
        f.pack.pop();
        f.data.shilo = shilo;
        const e = await f.run().catch(error => error);
        expect(e).toBeInstanceOf(MissingHeroesCandle);
        expect(e.bankChecked).toBe(shilo);
        expect(f.calls).toEqual(shilo ? ['walk-2852,2953'] : []);
        expect(f.data.bankOpen).toBe(false);
    }
});

test('no second fare or false handoff after bad debit, lost candle, wrong shore, death or changed quest', async () => {
    for (const fault of ['fare','candle','life','points','shore','stage']) {
        const f = fixture('black-arm-return');
        if (fault === 'fare') f.data.cost = 29;
        if (fault === 'candle') f.data.onTalk = () => { f.pack.pop(); };
        if (fault === 'life') f.data.onTalk = () => { f.player.lifeId++; };
        if (fault === 'points') f.data.onTalk = () => { f.data.qp++; };
        if (fault === 'shore') f.data.onLand = () => { f.set(2683,3270); };
        if (fault === 'stage') f.data.onLand = () => { f.data.page = pages['black-arm-outbound']; };
        await expect(f.run()).rejects.toThrow();
        expect(f.calls.filter(x => x.startsWith('talk-'))).toEqual(['talk-1380']);
        expect(f.data.listeners).toBe(0);
    }
});

test('leave and return to Straven through the Phoenix hideout, including resume inside', async () => {
    const outbound = fixture('phoenix-outbound');
    outbound.set(3246,9781);
    expect(await outbound.run()).toMatchObject({ next: 'alfonse', route: 'brimhaven' });
    expect(outbound.calls).toContain('cross-3244,9783,2405,1');
    const back = fixture('phoenix-return');
    back.data.hidePrimary = true;
    expect(await back.run()).toMatchObject({ next: 'straven', route: 'karamja', coins: 0 });
    expect(back.calls).toContain('cross-3244,3383,1754,1');
    expect(back.player).toMatchObject({ worldX: 3246, worldZ: 9781, level: 0 });
    back.calls.length = 0;
    expect(await back.run()).toMatchObject({ next: 'straven', route: 'ashore', cost: 0 });
    expect(back.calls).toEqual(['walk-3246,9781']);
});

test('stay on Karamja for banked return fare and reuse an open bank for partner checks', async () => {
    const f = fixture('black-arm-return');
    f.money.count = 0;
    f.bank.push(row(995,0,70));
    await expect(openHeroesGangBank(f.ctx)).rejects.toThrow('Shilo Village bank access required.');
    expect(f.calls).toEqual([]);
    f.data.shilo = true;
    await openHeroesGangBank(f.ctx);
    await openHeroesGangBank(f.ctx);
    expect(f.calls).toEqual(['walk-2852,2953']);
    expect(f.data.bankOpen).toBe(true);
    await f.ctx.bot.closeBank();
    expect(await f.run()).toMatchObject({ next: 'katrine', coins: 0, cost: 30 });
    expect(f.calls).toContain('withdraw-995');
    expect(f.bank[0]!.count).toBe(40);
    expect(f.data.bankOpen).toBe(false);
});
