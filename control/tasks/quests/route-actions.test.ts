import { expect, test } from 'bun:test';
import { routeActions } from './route-actions';
import type { QuestContext } from './shared';

function fixture(success: boolean, lifeId = 1, landing = 9894) {
    const player = { worldX: 3405, worldZ: 9906, level: 0, lifeId: 1, isDead: false };
    const ctx = {
        sdk: { getState: () => ({ player }) },
        bot: { travelTo: async () => {
            Object.assign(player, {worldZ: landing, lifeId});
            return { success, message: 'approach stopped' };
        } },
    } as unknown as QuestContext;
    return () => routeActions(ctx).loc(3444, 3405, 9895, () => player.worldZ <= 9894, {stand:[3405,9896]});
}

test.each([true,false])('a confirmed gate crossing during approach finishes the step (walk %s)', async success => {
    await expect(fixture(success)()).resolves.toBeUndefined();
});

test('a failed approach cannot hide an unrelated failure or a changed life', async () => {
    await expect(fixture(false,1,9905)()).rejects.toThrow('approach stopped');
    await expect(fixture(false,2)()).rejects.toThrow('changed life');
    await expect(fixture(true,2)()).rejects.toThrow('changed life');
});

test('an item handoff uses the closest reachable NPC of the requested type', async () => {
    const state = {
        player: {worldX:3358,worldZ:3408,level:0,isDead:false,lifeId:1},
        nearbyNpcs:[
            {id:617,index:1,distance:1,reachable:false},
            {id:616,index:2,distance:1},
            {id:617,index:3,distance:6},
            {id:617,index:4,distance:2},
        ],
    };
    let receiver = 0;
    const ctx = {sdk:{
        getState: () => state,
        getDialog: () => undefined,
        getInventory: () => [{id:673,slot:1,count:1}],
        waitForCondition: async (predicate: (s: typeof state) => boolean) => {
            expect(predicate(state)).toBe(true);
            return state;
        },
        sendUseItemOnNpc: async (_slot: number,index: number) => {
            receiver = index;
            return {success:true};
        },
    }} as unknown as QuestContext;
    await routeActions(ctx).give(673,617,[3358,3408],() => receiver !== 0);
    expect(receiver).toBe(4);
});

test('a scripted movement may keep dialogue pending beyond the normal click window', async () => {
    const run = async (pendingTicks?: number) => {
        let tick = 0;
        const ctx = {sdk:{
            getState: () => ({player:{lifeId:1,isDead:false}}),
            getDialog: () => ({isOpen:tick < 12,isWaiting:true,options:[]}),
            waitForTicks: async (n: number) => { tick += n; },
        }} as unknown as QuestContext;
        await routeActions(ctx).confirm('cave landing', () => tick >= 12,30,[],pendingTicks);
    };
    await expect(run()).rejects.toThrow('pending continue');
    await expect(run(20)).resolves.toBeUndefined();
});

test.each(['moved', 'complete', 'death', 'dispatched', 'missing', 'unavailable'])(
    'an interrupted item route checks the new state before handing over the item (%s)', async mode => {
        const state = { player: { worldX: 3353, worldZ: 3337, level: 0, lifeId: 1 },
            nearbyNpcs: [{ id: 619, index: 10, distance: 4 }] };
        let slot = 0, complete = false;
        const sent: number[][] = [];
        const ctx = { sdk: {
            getState: () => state,
            getDialog: () => undefined,
            getInventory: () => slot && mode === 'missing' ? [] : [{ id: 699, slot, count: 1 }],
            waitForCondition: async () => state,
            waitForTicks: async () => {
                slot = 5;
                state.nearbyNpcs[0]!.index = 23;
                if (mode === 'complete') complete = true;
                if (mode === 'death') state.player.lifeId++;
            },
            sendUseItemOnNpc: async (item: number, npc: number) => {
                sent.push([item, npc]);
                if (sent.length === 2 && mode === 'moved') {
                    complete = true;
                    return { success: true };
                }
                return { success: false, phase: mode === 'dispatched' ? 'dispatch' : 'routing',
                    reason: 'route_search_unavailable', message: 'route failed' };
            },
        } } as unknown as QuestContext;
        const give = routeActions(ctx).give(699, 619, [3354, 3335], () => complete);
        if (mode === 'complete' || mode === 'moved') await expect(give).resolves.toBeUndefined();
        else await expect(give).rejects.toThrow(mode === 'death' ? 'changed life' :
            mode === 'missing' ? 'Missing quest item' : 'route failed');
        expect(sent).toEqual(mode === 'moved' || mode === 'unavailable' ? [[0, 10], [5, 23]] : [[0, 10]]);
    });
