import { expect, spyOn, test } from 'bun:test';
import { randomUUID } from 'node:crypto';
import type { QuestContext } from '../shared';
import * as sync from './gang-partner-sync';
import { openHeroesPartner } from './gang-partner-sync';
import { atGripWindow, inGripRange } from './grip-window';
import { continueHeroesPhoenix } from './phoenix';
import { leaveHeroesSideRoom, leaveHeroesStraven, reachHeroesSideRoom } from './phoenix-routes';

const journal = ['', 'I worked with the Phoenix Gang when I was searching for the Shield of Arrav.',
    'I spoke to Straven about the Master Thieves Armband.', "Then I told Alfonse the password 'Gherkin'.",
    "Charlie told me about a secret door into Scarface Pete's hideout.",
    'I killed Grip and got the Treasure Room key for them.', "I gave Straven Scarface Pete's candlestick."];
const ok = { success: true, message: 'ok' };

function fixture(stage: number, x: number, z: number) {
    const player = { name: 'pherotest', worldX: x, worldZ: z, level: 0, lifeId: 1,
        hp: 70, maxHp: 70, isDead: false, animId: -1, combat: { inCombat: false } };
    const pack = [1583, 2149, 556, 558, ...Array<number>(8).fill(379)];
    const bank: number[] = [], moves: number[] = [], talks: number[] = [], choices: string[] = [];
    const messages: { type: number; sender: string; text: string; tick: number }[] = [];
    const withdrawals: number[][] = [];
    const data = { withdrawals, shots: 0, splash: true, hit: true, stage, tick: 1, open: false, ack: true, skip: 0, remove: false,
        menu: [] as string[], alternate: false, missingArm: false, listeners: 0, scan: () => {},
        drop: { x: 2777, z: 3198 } };
    const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: [556, 558].includes(id) ? 55 - data.shots : 1 });
    const dialog = () => ({ isOpen: !!data.menu.length, isWaiting: false, options: data.menu.map(text => ({ text })) });
    const state = () => ({ tick: data.tick, player: { ...player }, inGame: true, inventory: pack.map(row), equipment: [],
        questPoints: 55, questJournal: { 7363: 'in-progress' }, modalInterface: -1, dialog: dialog(),
        openQuestJournal: { title: "Heroes' Quest", text: journal[data.stage] },
        skills: [{ name: 'Magic', level: 70 }], gameMessages: [...messages], combatEvents: [],
        nearbyNpcs: [644, 793, 794, 792].map(id => ({ id, index: id, reachable: id !== 792,
            x: 2777, z: 3198, hp: 25, optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' },
                { opIndex: 2, text: 'Attack' }] })) });
    function advance() {
        if (++data.tick > 160) throw new Error('Unexpected repeated action');
    }
    const move = (x: number, z: number) => { player.worldX = x; player.worldZ = z; advance(); };
    const traverse = (id: number) => {
        moves.push(id);
        if (id === data.skip) data.skip = 0;
        else if (id === 1754) move(3244, 9782);
        else if (id === 2405) move(3244, 3382);
        else if (id === 2628) move(2788, player.worldZ === 3189 ? 3190 : 3189);
        else if (id === 2629) move(player.worldX === 2787 ? 2786 : 2787, 3190);
        else if (id === 2622) move(2781, player.worldZ === 3196 ? 3197 : 3196);
        else throw new Error('Unknown crossing');
        return { ...ok, success: data.ack };
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => 0, getInventory: () => pack.map(row),
            getDialog: dialog, isBankOpen: () => data.open, getBankItems: () => bank.map(row),
            sendWalk: async (x: number, z: number) => {
                if (x === 2786 && z === 3190) expect(player.worldX).toBeGreaterThan(2782);
                if (x === 2781 && z === 3196) expect(player.worldX).toBeLessThan(2783);
                move(x, z);
                return ok;
            },
            waitForTicks: async () => advance(),
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                queueMicrotask(() => { advance(); notify(state()); });
                return () => { data.listeners--; };
            },
            sendClickComponent: async (id: number) => { expect(id).toBe(7363); advance(); return ok; },
            waitForCondition: async (pred: (s: ReturnType<typeof state>) => boolean) => {
                if (!pred(state())) throw new Error('Missing journal evidence');
                return state();
            },
            clickDialogByText: async (pattern: RegExp) => {
                const chosen = data.menu.find(i => pattern.test(i));
                if (!chosen) throw new Error('Wrong dialogue');
                choices.push(chosen);
                if (/Gherkins/.test(chosen)) { data.stage = 3; data.menu = []; }
                else if (/candlesticks/.test(chosen)) { data.stage = 4; data.menu = []; }
                else data.menu = ['Sun, sand and the fresh sea air!', "I want to steal Scarface Pete's candlesticks."];
                return ok;
            },
            scanGroundItems: async () => data.stage === 5 ? [{ id: 1588, count: 1, ...data.drop }] : [],
            sendSpellOnNpc: async (index: number, spell: number) => {
                expect([index, spell, player.worldX, player.worldZ]).toEqual([792, 1152, 2780, 3198]);
                advance();
                if (++data.shots > 2) throw new Error('Unexpected cast after Grip defeat');
                if (data.splash && data.shots === 1) return ok;
                for (const event of data.hit ? ['hit', 'kill'] : ['kill']) {
                    const tick = data.tick;
                    messages.push({ type: 0, sender: '', tick, text: '[rs-sdk-combat-v1]' + JSON.stringify([
                        messages.length + 1, tick, event, 'npc', index, 792, 'Grip', data.drop.x, data.drop.z, 0, 2,
                    ]) });
                }
                data.stage = 5;
                return ok;
            },
            scanNearbyLocs: async () => {
                data.scan();
                return [[1754, 3244, 3383], [2405, 3244, 9783], [2628, 2788, 3189],
                    [2629, 2787, 3190], [2622, 2781, 3197]].map(([id, x, z]) =>
                    ({ id, x, z, reachable: true, level: 0, optionsWithIndex: [{ opIndex: 1 }] }));
            },
            sendInteractLoc: async (_x: number, _z: number, id: number) => traverse(id),
            sendUseItemOnLoc: async (slot: number, x: number, z: number, id: number) => {
                expect([pack[slot], x, z, id]).toEqual([1586, 2781, 3197, 2622]);
                if (data.remove) pack.splice(slot, 1);
                return traverse(id);
            },
        },
        bot: {
            closeInterface: async () => ok,
            openBank: async () => { data.open = true; return ok; },
            closeBank: async () => { data.open = false; return ok; },
            withdrawItem: async ({ slot }: { slot: number }, amount: number) => {
                withdrawals.push([bank[slot]!, amount]);
                pack.push(...bank.splice(slot, 1));
                return ok;
            },
            travelTo: async ({ x, z }: { x: number; z: number }) => { move(x, z); return ok; },
            walkTo: async (x: number, z: number) => {
                if (x === 2781 && z === 3197) throw new Error('An automatic Open would recross the side door.');
                move(x, z); return ok;
            },
            talkTo: async ({ id }: { id: number }) => {
                talks.push(id);
                if (id === 644 && data.stage === 1) data.stage = 2;
                else if (id === 644 && [5, 6].includes(data.stage)) {
                    if (data.stage === 5) pack.splice(pack.indexOf(1577), 1);
                    if (!data.missingArm) pack.push(1579);
                    data.stage = 6;
                } else if (id === 793) data.menu = ['Yes please.', 'No thank you.', 'Do you sell Gherkins?'];
                else if (id === 794) data.menu = [data.alternate ?
                    "I'm looking for a gherkin..." : "I'm a fellow member of the Phoenix gang.", 'Just exploring...'];
                else throw new Error('Unexpected dialogue');
                return ok;
            },
        },
    } as unknown as QuestContext;
    openHeroesPartner(ctx, 'phoenix', { SERVER: 'test', RS_ACTIVITY_HEROES_RUN: randomUUID(),
        RS_ACTIVITY_HEROES_PARTNER: 'bherotest' });
    return { ctx, data, player, pack, bank, moves, talks, choices };
}

test('Straven J2 follows one verified cellar crossing and a resumed page skips the dialogue', async () => {
    const f = fixture(1, 3244, 3382);
    expect(await continueHeroesPhoenix(f.ctx, 'phoenix')).toMatchObject({ stage: 2, air: 55, mind: 55 });
    await continueHeroesPhoenix(f.ctx, 'phoenix');
    await leaveHeroesStraven(f.ctx);
    expect(f.moves).toEqual([1754, 2405]);
    expect(f.talks).toEqual([644]);
});

for (const alternate of [false, true]) {
    test('Alfonse ignores the shop and Charlie gives the side-room clue with greeting ' + alternate, async () => {
        const f = fixture(2, 2793, 3188);
        f.data.alternate = alternate;
        expect(await continueHeroesPhoenix(f.ctx, 'alfonse')).toMatchObject({ stage: 3, next: 'charlie' });
        expect(await continueHeroesPhoenix(f.ctx, 'charlie')).toMatchObject({ stage: 4, next: 'side-key' });
        expect(f.talks).toEqual([793, 794]);
        expect(f.choices[0]).toBe('Do you sell Gherkins?');
        expect(f.choices[2]).toBe("I want to steal Scarface Pete's candlesticks.");
        await leaveHeroesSideRoom(f.ctx);
        expect(f.moves).toEqual([2628, 2628]);
    });
}

test('suppressed panel, lost acknowledgements, side-room resume and exit all preserve the key', async () => {
    const f = fixture(4, 2793, 3188);
    f.pack.push(1586);
    f.data.skip = 2629;
    f.data.ack = false;
    expect(await continueHeroesPhoenix(f.ctx, 'side-room')).toMatchObject({ stage: 4, next: 'grip', key: 1 });
    await reachHeroesSideRoom(f.ctx);
    await leaveHeroesSideRoom(f.ctx);
    expect(f.moves).toEqual([2628, 2629, 2629, 2622, 2622, 2629, 2628]);
    expect(f.data.listeners).toBe(0);
});

test('losing key or life cannot advance the side-room stage', async () => {
    const f = fixture(4, 2781, 3196);
    f.pack.push(1586);
    f.data.remove = true;
    await expect(reachHeroesSideRoom(f.ctx)).rejects.toThrow('Lost Phoenix objective');
    const g = fixture(4, 2781, 3196);
    g.pack.push(1586);
    g.data.scan = () => { g.player.lifeId++; };
    await expect(reachHeroesSideRoom(g.ctx)).rejects.toThrow('same life');
    expect(g.moves).toEqual([]);
});

test('a candle before J5 is rejected, then the quest ledger and one-for-one exchange must agree', async () => {
    const f = fixture(4, 3246, 9781);
    f.pack.push(1577);
    await expect(continueHeroesPhoenix(f.ctx, 'straven')).rejects.toThrow('Grip credit');
    expect(f.talks).toEqual([]);
    f.data.stage = 5;
    expect(await continueHeroesPhoenix(f.ctx, 'straven')).toMatchObject({ stage: 6, source: 'exchange', armband: 1, candles: 0 });
    await continueHeroesPhoenix(f.ctx, 'straven');
    expect(f.talks).toEqual([644]);
});

test('J6 recovers a banked armband before requesting a spare', async () => {
    const f = fixture(6, 3244, 3382);
    f.bank.push(1579);
    expect(await continueHeroesPhoenix(f.ctx, 'straven')).toMatchObject({ source: 'bank', armband: 1 });
    f.pack.splice(f.pack.indexOf(1579), 1);
    expect(await continueHeroesPhoenix(f.ctx, 'straven')).toMatchObject({ source: 'spare', armband: 1 });
    expect(f.talks).toEqual([644]);
});

test('an unconfirmed exchange cannot spend another candle', async () => {
    const f = fixture(5, 3246, 9781);
    f.pack.push(1577, 1577);
    f.data.missingArm = true;
    await expect(continueHeroesPhoenix(f.ctx, 'straven')).rejects.toThrow('Unverified Straven');
    expect(f.talks).toEqual([644]);
    expect(f.pack.filter(id => id === 1577)).toHaveLength(1);
});

for (const hit of [true, false]) {
    test('Grip credit needs positive damage after a splash, hit=' + hit, async () => {
        const f = fixture(4, 2780, 3198);
        f.pack.push(1586);
        f.data.hit = hit;
        const rendezvous = spyOn(sync, 'syncHeroesPartner').mockResolvedValue('ready');
        try {
            const run = continueHeroesPhoenix(f.ctx, 'grip');
            if (!hit) await expect(run).rejects.toThrow('positive Wind Strike');
            else expect(await run).toMatchObject({ stage: 5, next: 'receive-candle', air: 53, mind: 53 });
            expect(f.data.shots).toBe(2);
            expect(rendezvous.mock.calls.map(([, signal]) => signal)).toEqual(hit ?
                ['phoenix-ready', 'grip-defeated'] : ['phoenix-ready']);
            expect(f.data.listeners).toBe(0);
        } finally { rendezvous.mockRestore(); }
    });
}

test('Grip at the window follows the route tile through a delayed lure and a stale sprite', async () => {
    const f = fixture(4, 2780, 3198);
    f.pack.push(1586);
    const rendezvous = spyOn(sync, 'syncHeroesPartner').mockResolvedValue('ready');
    const { sdk } = f.ctx;
    const read = sdk.getState;
    const cast = sdk.sendSpellOnNpc;
    const shots: number[] = [];
    sdk.getState = () => {
        const s = read()!;
        const grip = s.nearbyNpcs.find(n => n.id === 792)!;
        const atWindow = s.tick === 21 || s.tick === 42;
        grip.tileX = 2777;
        grip.tileZ = atWindow ? 3198 : 3196;
        grip.z = atWindow ? 3197 : 3198;
        return s;
    };
    sdk.sendSpellOnNpc = async (index, spell) => {
        shots.push(f.data.tick);
        return cast(index, spell);
    };
    try {
        expect(await continueHeroesPhoenix(f.ctx, 'grip')).toMatchObject({ stage: 5, next: 'receive-candle' });
        expect(shots).toEqual([21, 42]);
        expect(f.data.listeners).toBe(0);
    } finally { rendezvous.mockRestore(); }
});

test('follow the same lured Grip to the cupboard, but never start there or accept a kill behind the wall', async () => {
    for (const valid of [true, false]) {
        const f = fixture(4, 2780, 3198);
        f.pack.push(1586);
        f.data.drop = { x: valid ? 2774 : 2778, z: 3197 };
        const rendezvous = spyOn(sync, 'syncHeroesPartner').mockResolvedValue('ready');
        const { sdk } = f.ctx;
        const read = sdk.getState;
        const cast = sdk.sendSpellOnNpc;
        const shots: number[] = [];
        sdk.getState = () => {
            const s = read()!;
            const grip = s.nearbyNpcs.find(n => n.id === 792)!;
            if (s.tick !== 21) Object.assign(grip, { x: 2774, z: 3197 });
            if (s.tick > 21 && s.tick < 32) grip.index = 888;
            return s;
        };
        sdk.sendSpellOnNpc = async (index, spell) => {
            shots.push(f.data.tick);
            return cast(index, spell);
        };
        try {
            const run = continueHeroesPhoenix(f.ctx, 'grip');
            if (valid) expect(await run).toMatchObject({ stage: 5, next: 'receive-candle' });
            else await expect(run).rejects.toThrow('positive Wind Strike');
            expect(shots).toEqual([21, 32]);
            expect(f.data.listeners).toBe(0);
        } finally { rendezvous.mockRestore(); }
    }
});

test('only a subset of the mapped follow-up tiles starts the Grip encounter', () => {
    const approach = [], range = [];
    for (let z = 3192; z <= 3199; z++) for (let x = 2772; x <= 2779; x++) {
        if (atGripWindow(x, z)) approach.push([x, z]);
        if (inGripRange(x, z)) range.push([x, z]);
    }
    expect(approach).toEqual([[2776, 3198], [2777, 3198], [2778, 3198], [2779, 3198]]);
    expect(range).toEqual([[2774, 3197], [2775, 3197], [2776, 3197], [2777, 3197],
        [2774, 3198], [2775, 3198], ...approach, [2777, 3199], [2778, 3199]]);
});

test('one missing rune stack withdraws only its deficit before returning to Straven', async () => {
    const f = fixture(1, 3246, 9781);
    f.pack.splice(f.pack.indexOf(558), 1);
    f.bank.push(556, 558);
    expect(await continueHeroesPhoenix(f.ctx, 'phoenix')).toMatchObject({ stage: 2, air: 55, mind: 55 });
    expect(f.data.withdrawals).toEqual([[558, 55]]);
    expect(f.moves).toEqual([2405, 1754]);
    expect(f.bank).toEqual([556]);
});

test('a partial bank delivery uses the verified remainder before going to a shop', async () => {
    for (const id of [556, 558]) {
        const f = fixture(1, 3253, 3420);
        f.pack.splice(f.pack.indexOf(id), 1);
        const read = f.ctx.sdk.getState.bind(f.ctx.sdk);
        let held = 0, banked = 55;
        const row = (slot: number, count: number) => ({ id, slot, count, name: 'Rune', optionsWithIndex: [] });
        f.ctx.sdk.getState = () => {
            const state = read()!;
            return { ...state, inventory: held ? [...state.inventory, row(20, held)] : state.inventory };
        };
        f.ctx.sdk.getBankItems = () => banked ? [row(1, banked)] : [];
        f.ctx.bot.withdrawItem = async (_item, requested) => {
            const amount = held ? 45 : 10;
            expect(requested).toBe(55-held);
            f.data.withdrawals.push([id, requested!]);
            held += amount;
            banked -= amount;
            f.data.tick++;
            return { ...ok, success: banked === 0, partial: banked > 0, amountWithdrawn: amount };
        };
        expect(await continueHeroesPhoenix(f.ctx, 'phoenix')).toMatchObject({ stage: 2, air: 55, mind: 55 });
        expect(f.data.withdrawals).toEqual([[id,55],[id,45]]);
        expect([held, banked]).toEqual([55,0]);
        expect(f.moves).toEqual([1754]);
        expect(f.talks).toEqual([644]);
    }
});

test('a changed bank balance without the corresponding stack cannot authorize another withdrawal', async () => {
    const f = fixture(1, 3253, 3420);
    f.pack.splice(f.pack.indexOf(558), 1);
    let attempts = 0;
    f.ctx.sdk.getBankItems = () => [{ id: 558, slot: 1, count: attempts ? 45 : 55, name: 'Mind rune' }];
    f.ctx.bot.withdrawItem = async () => { attempts++; return ok; };
    await expect(continueHeroesPhoenix(f.ctx, 'phoenix')).rejects.toThrow(/Unconfirmed Phoenix rune withdrawal/);
    expect(attempts).toBe(1);
    expect(f.talks).toEqual([]);
    expect(f.data.open).toBe(false);
});

test('an empty Aubury row sends Phoenix to Betty before entering the hideout', async () => {
    for (const itemId of [556, 558]) {
        const f = fixture(1, 3253, 3420);
        f.pack.splice(f.pack.indexOf(itemId), 1);
        const read = f.ctx.sdk.getState.bind(f.ctx.sdk);
        const shops: number[] = [];
        let vendor = 0, coins = 1000;
        const inventory = () => [...read()!.inventory, { id: 995, count: coins, slot: 20, name: 'Coins' }];
        Object.assign(f.ctx.sdk, {
            getInventory: inventory,
            getState: () => {
                const state = read()!;
                const id = f.player.worldX === 3253 ? 553 : 583;
                const npc = { id, name: id === 553 ? 'Aubury' : 'Betty', reachable: true, hp: 10,
                    optionsWithIndex: [{ opIndex: 3, text: 'Trade' }] };
                return { ...state, inventory: inventory(), nearbyNpcs: [...state.nearbyNpcs, npc],
                    shop: { isOpen: !!vendor, shopItems: [{ id: itemId, count: vendor === 553 ? 0 : 1000, buyPrice: 3 }] } };
            },
        });
        Object.assign(f.ctx.bot, {
            openShop: async ({ id }: { id: number }) => {
                expect(vendor).toBe(0);
                vendor = id;
                shops.push(id);
                return ok;
            },
            closeShop: async () => { vendor = 0; return ok; },
            buyFromShop: async ({ id }: { id: number }, quantity: number) => {
                expect([vendor, id, quantity]).toEqual([583, itemId, 55]);
                f.pack.push(id);
                coins -= quantity * 3;
                return ok;
            },
        });
        expect(await continueHeroesPhoenix(f.ctx, 'phoenix')).toMatchObject({ stage: 2, air: 55, mind: 55 });
        expect(shops).toEqual([553, 583]);
        expect(f.data.withdrawals).toEqual([]);
        expect([coins, vendor]).toEqual([835, 0]);
        expect(f.moves).toEqual([1754]);
    }
});
