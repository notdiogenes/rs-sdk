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
