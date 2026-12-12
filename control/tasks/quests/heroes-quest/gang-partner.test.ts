import { randomUUID } from 'node:crypto';
import { expect, test } from 'bun:test';
import type { TradeState } from '../../../../sdk/types';
import type { QuestContext } from '../shared';
import { continueHeroesPartner, heroesPartner, syncHeroesPartner } from './gang-partner';
import { openHeroesPartner } from './gang-partner-sync';

const ok = { success: true, message: 'ok' };
const row = (id: number, slot: number) => ({ id, slot, name: 'Item ' + id, count: 1 });
const config = (run: string, partner: string) => ({ SERVER: '127.0.0.1:8010', GATEWAY_URL: 'ws://127.0.0.1:8011',
    RS_ACTIVITY_HEROES_PARTNER: partner, RS_ACTIVITY_HEROES_RUN: run });

function partners(item: 1586 | 1577 = 1586) {
    const run = randomUUID();
    const names = ['Black Arm', 'Phoenix'];
    const positions = [{ worldX: 2784, worldZ: 3185 }, { worldX: 2785, worldZ: 3185 }];
    const packs = [[995, 1583, 2149, item, ...(item === 1577 ? [item] : [])], [995, 1583, 2149]];
    const calls: string[] = [];
    const accepted = new Set<number>(), requests = new Set<number>();
    const t = { phase: null as TradeState['screen'], offered: 0, wrong: false, extra: false,
        changed: false, declined: 0, completed: 0, released: 0, miss: false, attempts: 0, closing: 0, oldConfirm: false };
    function close() {
        t.phase = null;
        t.offered = 0;
        requests.clear();
        accepted.clear();
    }
    function account(side: number) {
        const give = side === 0;
        const pack = packs[side]!;
        const bank: number[] = [];
        const other = names[1 - side]!;
        const p = positions[side]!;
        const d = { tick: 1, lifeId: 1, age: 0, level: 0, open: false, visible: true, step: () => {}, journal: 'in-progress',
            nameDelay: 0, confirmDelay: 0 };
        const page = give ? item === 1586 ? 'I presented myself to Grip' :
            'With the help of a Phoenix Gang member who killed Grip' :
            item === 1586 ? "Charlie told me about a secret door into Scarface Pete's" :
                'killed Grip and got the Treasure Room key for them';
        const trade = (): TradeState => {
            const gift = t.offered && !(t.phase === 'confirm' && d.confirmDelay > 0)
                ? [{ ...row(t.changed && t.phase === 'confirm' ? 1588 : item, 0), count: t.offered }] : [];
            const extra = t.extra ? [row(995, 0)] : [];
            return { partner: t.wrong ? other + 'x' : d.nameDelay > 0 ? null : other, screen: t.phase, isOpen: !!t.phase,
                myOffer: give ? gift : extra, theirOffer: give ? extra : gift,
                myAccepted: accepted.has(side), partnerAccepted: accepted.has(1 - side) };
        };
        const state = () => ({ inGame: true, tick: d.tick, player: { ...p, name: names[side], hp: 70,
            lifeId: d.lifeId, level: d.level, isDead: false, combat: { inCombat: false } }, inventory: pack.map(row), equipment: [],
            nearbyPlayers: d.visible && d.tick >= t.released ?
                [{ index: 77, name: other.toUpperCase(), distance: 1, reachable: true }] : [],
            questPoints: 55, questJournal: { 7363: d.journal, 7376: 'complete' }, dialog: { isOpen: false }, modalInterface: -1,
            trade: trade(), openQuestJournal: { title: "Heroes' Quest", text: page } });
        const ctx = {
            sdk: {
                getState: state, getStateAge: () => d.age, isBankOpen: () => d.open, getInventory: () => pack.map(row),
                getBankItems: () => bank.length ? [{ ...row(bank[0]!, 0), count: bank.length }] : [],
                sendClickComponent: async (id: number) => {
                    expect(id).toBe(7363);
                    d.tick++;
                    return ok;
                },
                waitForCondition: async (match: (s: ReturnType<typeof state>) => boolean) => {
                    if (!match(state())) throw new Error('Missing journal evidence.');
                    return state();
                },
                onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                    if (++d.tick > 400) throw new Error('Unexpected partner observation loop at ' + t.phase);
                    d.step();
                    if (t.completed && t.closing && --t.closing === 0) close();
                    queueMicrotask(() => notify(state()));
                    return () => {};
                },
                sendTradeRequest: async (index: number) => {
                    expect(d.tick).toBeGreaterThanOrEqual(t.released);
                    expect(index).toBe(77);
                    calls.push('request-' + side);
                    if (t.miss && !t.attempts++) return { ...ok, success: false };
                    requests.add(side);
                    if (requests.size === 2) {
                        t.phase = t.oldConfirm ? 'confirm' : 'offer';
                        if (t.oldConfirm) t.offered = 1;
                    }
                    return ok;
                },
                sendOfferItem: async (slot: number, count: number) => {
                    expect(d.nameDelay).toBe(0);
                    expect([side, pack[slot], count, t.phase]).toEqual([0, item, 1, 'offer']);
                    calls.push('offer');
                    t.offered += count;
                    return ok;
                },
                sendAcceptTrade: async () => {
                    expect(d.nameDelay).toBe(0);
                    if (t.phase === 'confirm') expect(d.confirmDelay).toBe(0);
                    expect(t.wrong || t.extra || (t.changed && t.phase === 'confirm')).toBe(false);
                    expect(t.offered).toBe(1);
                    calls.push('accept-' + t.phase + '-' + side);
                    accepted.add(side);
                    if (accepted.size === 2) {
                        if (t.phase === 'offer') {
                            t.phase = 'confirm';
                            accepted.clear();
                        } else {
                            t.completed++;
                            packs[0]!.splice(packs[0]!.indexOf(item), 1);
                            packs[1]!.push(item);
                            if (t.closing) t.offered = 0;
                            else close();
                        }
                    }
                    return ok;
                },
                sendDeclineTrade: async () => {
                    t.declined++;
                    t.wrong = t.changed = t.extra = t.oldConfirm = false;
                    close();
                    return ok;
                },
            },
            bot: {
                closeInterface: async () => ok,
                openBank: async () => { d.open = true; return ok; },
                closeBank: async () => { d.open = false; return ok; },
                withdrawItem: async (entry: ReturnType<typeof row>, count: number) => {
                    expect([d.open, entry.id]).toEqual([true, 1577]);
                    pack.push(...bank.splice(0, count));
                    return ok;
                },
                walkTo: async (x: number, z: number) => {
                    Object.assign(p, { worldX: x, worldZ: z });
                    return ok;
                },
            },
        } as unknown as QuestContext;
        const link = openHeroesPartner(ctx, give ? 'black-arm' : 'phoenix', config(run, other));
        return { ctx, d, p, pack, bank, link };
    }
    const arm = account(0), phoenix = account(1);
    const exchange = () => Promise.all([
        continueHeroesPartner(arm.ctx, item === 1586 ? 'give-key' : 'share-candle'),
        continueHeroesPartner(phoenix.ctx, item === 1586 ? 'side-key' : 'receive-candle'),
    ]);
    const signal = async () => {
        Object.assign(arm.p, { worldX: 2776, worldZ: 3196 });
        Object.assign(phoenix.p, { worldX: 2780, worldZ: 3198 });
        return Promise.all([syncHeroesPartner(arm.ctx, 'cupboard-ready'),
            syncHeroesPartner(phoenix.ctx, 'phoenix-ready')]);
    };
    return { arm, phoenix, t, exchange, signal, calls, run };
}

test('reject missing, self, mismatched role, and unnamed partner runs', () => {
    const { arm, run } = partners();
    expect(heroesPartner(arm.ctx, 'black-arm')).toBe('phoenix');
    expect(() => heroesPartner(arm.ctx, 'phoenix')).toThrow('role');
    for (const other of ['', 'black arm', 'Black_Arm', 'Phoenix.*'])
        expect(() => openHeroesPartner(arm.ctx, 'black-arm', config(run, other))).toThrow();
    expect(() => openHeroesPartner(arm.ctx, 'black-arm', config('', 'Phoenix'))).toThrow('RS_ACTIVITY_HEROES_RUN');
});

test('world and run isolate both directions of the local exchange, including stale replies', () => {
    const { arm, phoenix, run } = partners();
    const state = arm.ctx.sdk.getState()!;
    if (!state.player) throw new Error('Missing player');
    arm.link.publish({ ...state, player: state.player }, 'give-key', 'request', 'old');
    expect(phoenix.link.read('new')).toBeUndefined();
    expect(phoenix.link.read('old')?.key).toBe(1);
    for (const settings of [config(randomUUID(), 'Black Arm'),
        { ...config(run, 'Black Arm'), SERVER: '127.0.0.1:8020' }, config(run, 'Other')]) {
        const other = openHeroesPartner(phoenix.ctx, 'phoenix', settings);
        expect(other.read('old')).toBeUndefined();
    }
});

test('late partner, rejected request and exact key across both screens with actual opposite inventory deltas', async () => {
    const f = partners();
    f.t.released = 95;
    f.t.miss = true;
    const [giver, receiver] = await f.exchange();
    expect(giver).toMatchObject({ next: 'cupboard', source: 'partner', itemId: 1586, count: 0 });
    expect(receiver).toMatchObject({ next: 'side-room', source: 'partner', itemId: 1586, count: 1,
        position: { x: 2793, z: 3188, level: 0 } });
    expect(f.t.completed).toBe(1);
    expect(f.calls.filter(v => v.startsWith('accept-'))).toHaveLength(4);
    expect(f.calls.filter(v => v === 'offer')).toHaveLength(1);
});

test('renew a missed rendezvous reply after the other client has advanced to trading', async () => {
    for (const item of [1586, 1577] as const) for (const side of ['arm', 'phoenix'] as const) {
        const f = partners(item);
        const { link } = f[side];
        const read = link.read;
        let missed: string | undefined;
        link.read = ack => {
            const message = read(ack);
            if (ack && message) {
                // This client missed the original reply before it expired.
                // Only a later response to its outstanding nonce can unblock it.
                missed ??= message.nonce;
                if (message.nonce === missed) return;
            }
            return message;
        };
        const [a, b] = await f.exchange();
        expect(missed).toBeDefined();
        expect([a.source, b.source]).toEqual(['partner', 'partner']);
        expect(f.t.completed).toBe(1);
        expect(f.t.declined).toBe(0);
        expect(f.calls.filter(v => v === 'offer')).toHaveLength(1);
    }
});

test('never send a key request on a candle signal or a wrong meeting tile', async () => {
    const f = partners();
    const read = f.arm.link.read;
    let hidden = 8;
    f.arm.link.read = ack => {
        const message = read(ack);
        if (!ack && message?.signal === 'trading-side-key' && hidden) {
            expect(f.calls).not.toContain('request-0');
            return --hidden >= 4 ? { ...message, signal: 'trading-receive-candle' } : { ...message, x: 2787 };
        }
        return message;
    };
    await f.exchange();
    expect(hidden).toBe(0);
    expect(f.t.completed).toBe(1);
});

test('neither player leaves before a delayed peer reads the final balance reply', async () => {
    for (const item of [1586, 1577] as const) for (const side of ['arm', 'phoenix'] as const) {
        const f = partners(item);
        const { link } = f[side];
        const read = link.read;
        let missed: number | undefined, renewed = false;
        link.read = ack => {
            const reply = read(ack);
            if (ack && reply && f.t.completed) {
                // Require renewed observations past the first reply's lifetime.
                missed ??= reply.tick;
                if (reply.tick < missed + 8) return;
                renewed = true;
            }
            return reply;
        };
        const [gave, received] = await f.exchange();
        expect(renewed).toBe(true);
        expect([gave.source, received.source]).toEqual(['partner', 'partner']);
        expect(f.t.completed).toBe(1);
        expect(f.calls.filter(v => v === 'offer')).toHaveLength(1);
    }
});

test('decline wrong partner, added payment, stale or substituted confirmation, then split exactly two candles', async () => {
    for (const fault of ['wrong', 'extra', 'changed', 'oldConfirm'] as const) {
        const f = partners(1577);
        f.t[fault] = true;
        const [giver, receiver] = await f.exchange();
        expect(giver).toMatchObject({ next: 'black-arm-return', itemId: 1577, balances: { mine: 1, theirs: 1 } });
        expect(receiver).toMatchObject({ next: 'phoenix-return', itemId: 1577, balances: { mine: 1, theirs: 1 } });
        expect(f.t.declined).toBeGreaterThan(0);
        expect(f.t.completed).toBe(1);
        for (const account of [f.arm, f.phoenix]) expect(account.pack).toEqual([995, 1583, 2149, 1577]);
    }
});

test('do not offer, accept or decline while trade text and confirmation inventories are still arriving', async () => {
    const f = partners();
    for (const { d } of [f.arm, f.phoenix]) {
        d.nameDelay = d.confirmDelay = 2;
        d.step = () => {
            if (f.t.phase === 'offer' && d.nameDelay) d.nameDelay--;
            if (f.t.phase === 'confirm' && d.confirmDelay) d.confirmDelay--;
        };
    }
    await f.exchange();
    expect(f.t.completed).toBe(1);
    expect(f.t.declined).toBe(0);
    expect(f.calls.filter(v => v === 'offer')).toHaveLength(1);
});

test('the server can clear both offers before closing confirm after the exact trade', async () => {
    for (const item of [1586, 1577] as const) {
        const f = partners(item);
        f.t.closing = 10;
        const [sender, receiver] = await f.exchange();
        expect(sender.count).toBe(item === 1586 ? 0 : 1);
        expect(receiver.count).toBe(1);
        expect(f.t.completed).toBe(1);
        expect(f.t.declined).toBe(0);
        expect(f.calls.filter(c => c.startsWith('accept-confirm'))).toHaveLength(2);
    }
});

test('reconcile completed balances after restart without another trade', async () => {
    const f = partners(1577);
    f.phoenix.pack.push(f.arm.pack.pop()!);
    const [a, b] = await f.exchange();
    expect(a).toMatchObject({ count: 1, source: 'held' });
    expect(b).toMatchObject({ count: 1, source: 'held' });
    expect(f.calls).toHaveLength(0);
});

test('a partner waiting at Grip renews the missed post-key reply before a new lure', async () => {
    for (const blackArmAhead of [true, false]) {
        const f = partners();
        f.arm.pack.splice(f.arm.pack.indexOf(1586), 1);
        f.phoenix.pack.push(1586);
        const [ahead, waiting] = blackArmAhead ? [f.arm, f.phoenix] : [f.phoenix, f.arm];
        const cupboard = { worldX: 2775, worldZ: 3197 }, window = { worldX: 2780, worldZ: 3198 };
        Object.assign(ahead.p, blackArmAhead ? cupboard : window);
        ahead.d.visible = waiting.d.visible = false;
        const arrived = syncHeroesPartner(ahead.ctx, blackArmAhead ? 'cupboard-ready' : 'phoenix-ready');
        const handoff = await continueHeroesPartner(waiting.ctx, blackArmAhead ? 'side-key' : 'give-key');
        expect(handoff).toMatchObject({ source: 'held', next: blackArmAhead ? 'side-room' : 'cupboard' });
        expect(f.calls).toEqual([]);
        Object.assign(waiting.p, blackArmAhead ? window : cupboard);
        ahead.d.visible = waiting.d.visible = true;
        expect(await Promise.all([arrived, syncHeroesPartner(waiting.ctx, blackArmAhead ?
            'phoenix-ready' : 'cupboard-ready')])).toEqual(['ready', 'ready']);
    }
});

test('a mismatched key balance, location or old challenge cannot bypass the meeting', async () => {
    for (const reason of ['duplicate', 'missing', 'position', 'stale']) {
        const f = partners();
        if (reason !== 'duplicate') f.arm.pack.splice(f.arm.pack.indexOf(1586), 1);
        if (reason !== 'missing') f.phoenix.pack.push(1586);
        Object.assign(f.phoenix.p, { worldX: reason === 'position' ? 2781 : 2780, worldZ: 3198 });
        f.arm.d.step = () => {
            const peer = f.phoenix.link.read();
            const state = f.phoenix.ctx.sdk.getState()!;
            if (peer && state.player) f.phoenix.link.publish({ ...state, player: state.player }, 'phoenix-ready',
                'new', reason === 'stale' ? 'stale' : peer.nonce);
            if (f.arm.d.tick > 8) f.arm.d.lifeId++;
        };
        await expect(continueHeroesPartner(f.arm.ctx, 'give-key')).rejects.toThrow('Life');
        expect(f.calls).toEqual([]);
    }
});

test('a suppressed stale-trade decline on restart is retried before reading the journal', async () => {
    const f = partners();
    f.t.phase = 'confirm';
    f.t.offered = 1;
    const decline = f.arm.ctx.sdk.sendDeclineTrade;
    let attempts = 0;
    f.arm.ctx.sdk.sendDeclineTrade = async () => ++attempts === 1 ? ok : decline();
    const joining = new Promise<void>(resolve => {
        f.arm.d.step = () => { if (f.arm.d.tick === 12) resolve(); };
    });
    const [a, b] = await Promise.all([continueHeroesPartner(f.arm.ctx, 'give-key'),
        joining.then(() => continueHeroesPartner(f.phoenix.ctx, 'side-key'))]);
    expect(attempts).toBe(2);
    expect([a.source, b.source]).toEqual(['partner', 'partner']);
    expect(f.t.completed).toBe(1);
    expect(f.t.declined).toBe(1);
});

test('J5 waits at the window for J12, then both meet outside for the actual candle transfer', async () => {
    const f = partners(1577);
    Object.assign(f.phoenix.p, { worldX: 2780, worldZ: 3198 });
    f.phoenix.d.visible = f.arm.d.visible = false;
    const receiver = async () => {
        expect(await syncHeroesPartner(f.phoenix.ctx, 'grip-defeated')).toBe('ready');
        expect(f.calls).toHaveLength(0);
        Object.assign(f.phoenix.p, { worldX: 2785, worldZ: 3185 });
        f.phoenix.d.visible = f.arm.d.visible = true;
        return continueHeroesPartner(f.phoenix.ctx, 'receive-candle');
    };
    const [received, shared] = await Promise.all([receiver(), continueHeroesPartner(f.arm.ctx, 'share-candle')]);
    expect(received).toMatchObject({ source: 'partner', itemId: 1577, count: 1, next: 'phoenix-return' });
    expect(shared).toMatchObject({ source: 'partner', itemId: 1577, count: 1, next: 'black-arm-return' });
    expect(f.t.completed).toBe(1);
});

test('restore one or both banked candles on the island and preserve one per account', async () => {
    for (const deposited of [1, 2]) {
        const f = partners(1577);
        f.arm.bank.push(...f.arm.pack.splice(-deposited));
        const [a, b] = await f.exchange();
        expect(a).toMatchObject({ source: 'partner', count: 1 });
        expect(b).toMatchObject({ source: 'partner', count: 1 });
        expect(f.arm.bank).toEqual([]);
        expect(f.arm.d.open || f.phoenix.d.open).toBe(false);
    }
});

test('one remaining candlestick without a replacement authorizes no trade', async () => {
    const f = partners(1577);
    f.arm.pack.pop();
    await expect(f.exchange()).rejects.toThrow('last candlestick');
    expect(f.calls).toEqual([]);
    expect(f.arm.pack).toContain(1577);
});

test('require both current positions, a new lure after contested pickup and actual public keyring possession', async () => {
    const f = partners();
    expect(await f.signal()).toEqual(['ready', 'ready']);
    await expect(syncHeroesPartner(f.arm.ctx, 'keyring-ready')).rejects.toThrow('keyring');
    const miss = await Promise.all([syncHeroesPartner(f.arm.ctx, 'retry-lure'),
        syncHeroesPartner(f.phoenix.ctx, 'grip-defeated')]);
    expect(miss).toEqual(['ready', 'retry']);
    expect(await f.signal()).toEqual(['ready', 'ready']);
    f.arm.pack.push(1588);
    expect(await Promise.all([syncHeroesPartner(f.arm.ctx, 'keyring-ready'),
        syncHeroesPartner(f.phoenix.ctx, 'grip-defeated')])).toEqual(['ready', 'ready']);
});

test('a new life or wrong plane cannot acknowledge the prior scene', async () => {
    const f = partners();
    f.phoenix.d.level = 1;
    await expect(syncHeroesPartner(f.phoenix.ctx, 'phoenix-ready')).rejects.toThrow('position');
    Object.assign(f.arm.p, { worldX: 2775, worldZ: 3196 });
    f.arm.d.step = () => f.arm.d.lifeId++;
    await expect(syncHeroesPartner(f.arm.ctx, 'cupboard-ready')).rejects.toThrow('Life');
});

test('confirm an off-row Grip pickup only with the keyring and a mapped pickup tile', async () => {
    const f = partners();
    Object.assign(f.phoenix.p, { worldX: 2780, worldZ: 3198 });
    Object.assign(f.arm.p, { worldX: 2774, worldZ: 3197 });
    await expect(syncHeroesPartner(f.arm.ctx, 'keyring-ready')).rejects.toThrow('keyring');
    f.arm.pack.push(1588);
    f.arm.p.worldZ = 3196;
    await expect(syncHeroesPartner(f.arm.ctx, 'keyring-ready')).rejects.toThrow('position');
    f.arm.p.worldZ = 3197;
    expect(await Promise.all([syncHeroesPartner(f.arm.ctx, 'keyring-ready'),
        syncHeroesPartner(f.phoenix.ctx, 'grip-defeated')])).toEqual(['ready', 'ready']);
});
