import { expect, test } from 'bun:test';
import type { QuestContext } from '../shared';
import { continueHeroesReward, hasHeroesReward, MissingHeroesReward } from './reward';

const phoenix = "I gave Straven Scarface Pete's candlestick, and in reward he gave me a Master Thieves Armband.";
const black = "I gave Scarface Pete's candlestick to Katrine, and in reward she gave me a master thief's armband.";
const complete = 'I have @dre@all required items@dbl@. I should give them to @dre@Achietties@dbl@ at the guild.';
const ok = { success: true, message: 'ok' };
const required = [1583, 2149, 1579];

function fixture() {
    const inventory = [...required], bank: number[] = [], calls: string[] = [];
    const player = { lifeId: 1, worldX: 2904, worldZ: 3510, level: 0, isDead: false, hp: 70, maxHp: 70,
        combat: { inCombat: false } };
    const npc = { id: 796, name: 'Achietties', index: 11, x: 2903, z: 3510, reachable: true, distance: 1,
        optionsWithIndex: [{ opIndex: 1, text: 'Talk-to' }] };
    const data = { tick: 1, age: 0, journal: 'in-progress', points: 55, skillXp: 1030, prefix: phoenix, dialog: false,
        modal: -1, late: false, bankOpen: false, ignore: 0, rejected: false, ignoreWithdraw: false, hidden: false,
        creditAt: 0, after: () => {}, onTalk: () => {}, onPayment: () => {}, onTravel: () => {}, listeners: 0 };
    const row = (id: number, slot: number) => ({ id, slot, count: 1, name: 'Item ' + id });
    const state = () => ({
        inGame: true, player: { ...player }, tick: data.tick, questPoints: data.points, questJournal: { 7363: data.journal },
        skills: [{ name: 'Fishing', experience: data.skillXp, level: 53, baseLevel: 53 }], equipment: [],
        inventory: inventory.map(row), dialog: { isOpen: data.dialog, isWaiting: false, options: [] },
        modalInterface: data.modal, modalOpen: data.modal !== -1,
        nearbyNpcs: [{ ...npc, index: 4, id: 795 }, { ...npc, index: 6, reachable: false }, ...(data.hidden ? [] : [npc])],
        openQuestJournal: { title: "Heroes' Quest", text: data.prefix + ' ' +
            (required.every(id => inventory.includes(id) || bank.includes(id)) ? complete : '') },
    });
    const advance = () => {
        if (++data.tick > 100) throw new Error('Unexpected observation loop');
        if (data.tick === data.creditAt) {
            data.points++;
            data.journal = 'complete';
            data.modal = 297;
            data.skillXp += 2725;
        }
        data.after();
        return state();
    };
    const ctx = {
        sdk: {
            getState: state, getStateAge: () => data.age, getDialog: () => state().dialog,
            getInventory: () => inventory.map(row), isBankOpen: () => data.bankOpen, getBankItems: () => bank.map(row),
            onStateUpdate: (notify: (s: ReturnType<typeof state>) => void) => {
                data.listeners++;
                queueMicrotask(() => notify(advance()));
                return () => data.listeners--;
            },
            waitForTicks: async (n: number) => { while (n-- > 0) advance(); return state(); },
            waitForCondition: async (predicate: (s: ReturnType<typeof state>) => boolean) => {
                if (!predicate(state())) throw new Error('Missing observed effect');
                return state();
            },
            sendClickComponent: async (id: number) => { calls.push('journal-'+id); advance(); return ok; },
            sendCloseModal: async () => {
                calls.push('close-'+data.modal);
                data.dialog = data.late && data.modal === 297;
                data.modal = -1;
                data.bankOpen = false;
                return ok;
            },
            sendTalkToNpc: async (index: number) => {
                calls.push('talk-'+index);
                data.onTalk();
                if (data.ignore-- > 0) return { ...ok, success: !data.rejected };
                data.dialog = true;
                return ok;
            },
            sendClickDialog: async (index: number) => {
                calls.push('continue-'+index);
                data.dialog = false;
                for (const id of required) inventory.splice(inventory.indexOf(id), 1);
                data.creditAt = data.tick + 8;
                data.onPayment();
                return ok;
            },
        },
        bot: {
            closeInterface: async () => { data.modal = -1; return ok; },
            openBank: async () => { calls.push('bank'); data.bankOpen = true; return ok; },
            closeBank: async () => { data.bankOpen = false; return ok; },
            withdrawItem: async (item: ReturnType<typeof row>, count: number, options: { asNote: boolean }) => {
                calls.push('take-'+item.id+'-'+count+'-'+options.asNote);
                if (data.ignoreWithdraw) { data.ignoreWithdraw = false; return ok; }
                inventory.push(...bank.splice(item.slot, count));
                advance();
                return ok;
            },
            depositItem: async (item: ReturnType<typeof row>) => {
                calls.push('deposit-'+item.id);
                bank.push(...inventory.splice(item.slot,1));
                advance();
                return ok;
            },
            travelTo: async (tile: { x: number; z: number; level: number }) => {
                calls.push('visit-'+tile.x+'-'+tile.z);
                Object.assign(player, { worldX: tile.x, worldZ: tile.z, level: tile.level });
                data.onTravel();
                return ok;
            },
        },
    } as unknown as QuestContext;
    return { ctx, calls, inventory, bank, data, player };
}

test('journal needs the gang handoff and the current possession line', () => {
    expect(hasHeroesReward(phoenix)).toBe(false);
    expect(hasHeroesReward(complete)).toBe(false);
    for (const page of [phoenix, black]) expect(hasHeroesReward(page + ' ' + complete)).toBe(true);
});

for (const prefix of [phoenix, black]) {
    test('the exchange consumes exactly one of each despite delayed credit and a late dialogue, ' + prefix.slice(7, 19), async () => {
        const { ctx, data, calls, inventory } = fixture();
        data.prefix = prefix;
        data.late = true;
        inventory.push(...required, 995);
        const result = await continueHeroesReward(ctx);
        expect(result).toMatchObject({ source: 'claim', next: 'complete', questPoints: 56, delta: 1,
            before: [2,2,2], counts: [1,1,1], journal: 'complete', closedScroll: true });
        expect(inventory).toEqual([...required,995]);
        expect(calls).toEqual(['journal-7363','talk-11','continue-0','close-297','close--1']);
        expect(data.listeners).toBe(0);
    });
}

test('after Straven, climb out with all three items before travel to Achietties', async () => {
    const { ctx, player, inventory, calls, data } = fixture();
    Object.assign(player, { worldX: 3246, worldZ: 9781 });
    Object.assign(ctx.bot, {
        walkTo: async (x: number, z: number) => {
            expect([x, z]).toEqual([3244, 9782]);
            Object.assign(player, { worldX: x, worldZ: z });
            return ok;
        },
    });
    Object.assign(ctx.sdk, {
        scanNearbyLocs: async () => [{ id: 2405, x: 3244, z: 9783, level: 0, optionsWithIndex: [{ opIndex: 1 }] }],
        sendInteractLoc: async (...args: number[]) => {
            expect(args).toEqual([3244, 9783, 2405, 1]);
            expect(inventory).toEqual(required);
            calls.push('climb-out');
            Object.assign(player, { worldX: 3244, worldZ: 3382 });
            data.tick++;
            return ok;
        },
    });
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'claim', delta: 1 });
    expect(calls).toEqual(['journal-7363', 'climb-out', 'visit-2904-3510', 'talk-11',
        'continue-0', 'close-297']);
});

test('a completed rerun only closes outstanding UI and never reads or submits the objectives', async () => {
    const { ctx, data, calls, inventory } = fixture();
    Object.assign(data, { journal: 'complete', points: 56, modal: 297, late: true });
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'rerun', delta: 0, questPoints: 56 });
    expect(calls).toEqual(['close-297','close--1']);
    expect(inventory).toEqual(required);
    calls.length = 0;
    await continueHeroesReward(ctx);
    expect(calls).toEqual([]);
});

test('an exchange already in the completion queue never triggers a bank trip or a second payment', async () => {
    const { ctx, data, calls, inventory } = fixture();
    inventory.length = 0;
    data.creditAt = 2;
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'resume', delta: 1 });
    expect(calls).toEqual(['close-297']);
});

test('withdraw only missing items unnoted, retry a zero effect and bank clutter to make room', async () => {
    const { ctx, data, inventory, bank, calls, player } = fixture();
    player.worldX = 3200;
    bank.push(...inventory.splice(1,2));
    inventory.push(...Array<number>(27).fill(1511));
    data.ignoreWithdraw = true;
    await continueHeroesReward(ctx);
    expect(calls.filter(c => c.startsWith('take-'))).toEqual(['take-2149-1-false','take-2149-1-false','take-1579-1-false']);
    expect(calls.filter(c => c.startsWith('deposit-'))).toEqual(['deposit-1511','deposit-1511']);
    expect(calls).toContain('visit-2904-3510');
    expect(inventory).toEqual(Array<number>(25).fill(1511));
});

test('missing unbanked supplies route through the saved gang stage and are rechecked before submission', async () => {
    for (const [prefix, gang] of [[phoenix,'straven'],[black,'katrine']] as const) {
        const { ctx, data, calls, inventory } = fixture();
        inventory.length = 0;
        data.prefix = prefix;
        const routes: string[] = [];
        await continueHeroesReward(ctx, async step => {
            routes.push(step);
            inventory.push(required[routes.length-1]!);
        });
        expect(routes).toEqual(['fire-feather','eel-cook',gang]);
        expect(calls.filter(c => c==='journal-7363')).toHaveLength(2);
        expect(inventory).toEqual([]);
    }
    const { ctx, inventory, calls } = fixture();
    inventory.pop();
    await expect(continueHeroesReward(ctx)).rejects.toBeInstanceOf(MissingHeroesReward);
    expect(calls).not.toContain('talk-11');
});

test('wait through stale arrival, absent NPC and zero-effect or rejected talk', async () => {
    for (const rejected of [true,false]) {
        const { ctx, data, calls, player } = fixture();
        player.worldX = 3200;
        data.ignore = 1;
        data.rejected = rejected;
        data.onTravel = () => { data.age = 3000; data.hidden = true; };
        data.after = () => {
            if (data.tick >= 5) data.age = 0;
            if (data.tick >= 7) data.hidden = false;
        };
        data.onTalk = () => { expect(data.tick).toBeGreaterThanOrEqual(7); };
        await continueHeroesReward(ctx);
        expect(calls.filter(c => c.startsWith('talk-'))).toEqual(['talk-11','talk-11']);
        expect(calls.filter(c => c==='continue-0')).toHaveLength(1);
    }
});

test('an earlier gang objective and a changed life are both rejected before submitting', async () => {
    const early = fixture();
    early.data.prefix = 'I spoke to Straven about the Master Thieves Armband.';
    await expect(continueHeroesReward(early.ctx)).rejects.toThrow('Obtain the master');
    expect(early.calls).not.toContain('talk-11');
    const dead = fixture();
    dead.player.worldX = 3200;
    dead.data.onTravel = () => { dead.player.lifeId = 2; };
    await expect(continueHeroesReward(dead.ctx)).rejects.toThrow('Life changed');
    expect(dead.calls).not.toContain('talk-11');
});

test('partial removal, wrong point delta and receipt loss cannot create duplicate submissions', async () => {
    for (const error of ['items','points','receipt']) {
        const { ctx, data, calls, inventory } = fixture();
        data.onPayment = () => {
            if (error === 'items') inventory.push(1583);
            if (error === 'points') data.points++;
            if (error === 'receipt') throw new Error('Delayed receipt');
        };
        if (error === 'receipt') expect(await continueHeroesReward(ctx)).toMatchObject({ delta: 1 });
        else await expect(continueHeroesReward(ctx)).rejects.toThrow();
        expect(calls.filter(c => c==='talk-11')).toHaveLength(1);
    }
});

test('rerun rejects hidden XP or item changes even if journal and points stay fixed', async () => {
    for (const kind of ['xp','item']) {
        const { ctx, data, inventory, calls } = fixture();
        data.journal = 'complete';
        data.points = 56;
        data.after = () => { if (kind === 'xp') data.skillXp++; else inventory.pop(); };
        await expect(continueHeroesReward(ctx)).rejects.toThrow('Items or XP');
        expect(calls).toEqual([]);
    }
});

test('completion, points and final inventory may arrive on separate updates without another talk', async () => {
    const { ctx, data, calls, inventory } = fixture();
    data.onPayment = () => {
        data.creditAt = 0;
        inventory.push(1579);
        const tick = data.tick;
        data.after = () => {
            if (data.tick === tick + 4) data.journal = 'complete';
            if (data.tick === tick + 5) data.points++;
            if (data.tick === tick + 6) inventory.pop();
        };
    };
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'claim', delta: 1, counts: [0,0,0] });
    expect(calls.filter(c => c==='talk-11')).toHaveLength(1);
});

test('completion arriving during a stale journal read is reconciled before seeking replacements', async () => {
    const { ctx, data, calls, inventory } = fixture();
    data.creditAt = 3;
    inventory.length = 0;
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'resume', delta: 1 });
    expect(calls).toEqual(['journal-7363']);
});

test('a new life after credit reconciles the outstanding scroll without another submission', async () => {
    const { ctx, calls, data, player, inventory } = fixture();
    data.onPayment = () => {
        data.creditAt = data.tick + 1;
        data.after = () => {
            if (data.journal === 'complete') player.lifeId = 2;
        };
    };
    await expect(continueHeroesReward(ctx)).rejects.toThrow('Life changed');
    expect(data.journal).toBe('complete');
    expect(inventory).toBeEmpty();
    expect(await continueHeroesReward(ctx)).toMatchObject({ source: 'rerun', lifeId: 2, questPoints: 56, delta: 0 });
    expect(calls).toEqual(['journal-7363','talk-11','continue-0','close-297']);
});
